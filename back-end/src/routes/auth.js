"use strict";

const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { body, validationResult } = require("express-validator");
const {
  dummyPasswordHash, hashPassword, verifyPassword, randomToken, hashToken, issueSession, readSession,
} = require("../security");
const { securityQuestions, securityQuestionIds, normalizeAnswer } = require("../data/securityQuestions");

const RECOVERY_MAX_FAILURES = 5;
const RECOVERY_LOCK_MS = 15 * 60 * 1000;
const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;
const RECOVERY_FAILED = "Those answers don't match our records, or there were too many attempts. Try again later.";

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const publicUser = (user) => ({ id: user.id, email: user.email });
const emailField = () => body("email").isString().withMessage("Enter a valid email address.").bail()
  .trim().isLength({ max: 254 }).isEmail().withMessage("Enter a valid email address.").bail()
  .customSanitizer((email) => email.toLowerCase());
const passwordField = (min = 8) => body("password").isString().withMessage("Enter a valid password.").bail()
  .custom((password) => password.length >= min && password.length <= 128)
  .withMessage(min === 8 ? "Password must be 8–128 characters." : "Enter a password of at most 128 characters.");

// Expects [{ questionId, answer }] covering every question once; answers are normalized in place.
const answersField = () => body("answers").custom((answers) => {
  if (!Array.isArray(answers) || answers.length !== securityQuestionIds.length) return false;
  const seen = new Set();
  for (const entry of answers) {
    if (!entry || typeof entry !== "object" || !securityQuestionIds.includes(entry.questionId)) return false;
    if (typeof entry.answer !== "string" || seen.has(entry.questionId)) return false;
    const answer = normalizeAnswer(entry.answer);
    if (answer.length < 1 || answer.length > 100) return false;
    seen.add(entry.questionId);
  }
  return true;
}).withMessage("Answer each security question once, using at most 100 characters.").bail()
  .customSanitizer((answers) => answers.map(({ questionId, answer }) => ({
    questionId, answer: normalizeAnswer(answer),
  })));

function validate(req, _res, next) {
  const result = validationResult(req);
  if (!result.isEmpty()) return next(new HttpError(400, result.array()[0].msg));
  next();
}

async function readAccount(req, { config, models }) {
  if (!models) return null;
  const claims = readSession(req.cookies?.[config.cookieName], config);
  if (!claims) return null;
  const session = await models.Session.findOne({
    userId: claims.sub, tokenHash: hashToken(claims.jti), expiresAt: { $gt: new Date() },
  });
  const user = session && await models.User.findById(claims.sub).select("+authVersion");
  return user && user.authVersion === claims.v ? user : null;
}

function createAuthRouter({ config, models }) {
  const { User, Session, PasswordResetToken } = models;
  const router = express.Router();
  router.use((req, _res, next) => {
    if ((req.method === "POST" || req.method === "PUT") && !req.is("application/json")) {
      return next(new HttpError(415, "Send requests as application/json."));
    }
    next();
  });
  router.use(express.json({ limit: "16kb" }));

  const cookieOptions = { httpOnly: true, secure: config.secureCookies, sameSite: config.sameSite, path: "/" };
  const clearCookie = (res) => res.clearCookie(config.cookieName, cookieOptions);
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, limit: config.authRateLimit,
    standardHeaders: "draft-8", legacyHeaders: false,
    message: { detail: "Too many authentication attempts. Please try again later." },
  });

  router.post("/register", limiter, emailField(), passwordField(), validate, async (req, res) => {
    const passwordHash = await hashPassword(req.body.password);
    try { await User.create({ email: req.body.email, passwordHash }); }
    catch (error) {
      if (error.code === 11000) throw new HttpError(409, "An account with this email already exists.");
      throw error;
    }
    res.status(201).json({ message: "Your account is ready. Log in to continue." });
  });

  router.post("/login", limiter, emailField(), passwordField(1), validate, async (req, res) => {
    const user = await User.findOne({ email: req.body.email }).select("+passwordHash +authVersion");
    const matches = await verifyPassword(req.body.password, user?.passwordHash || dummyPasswordHash);
    if (!user || !matches) throw new HttpError(401, "Email or password is incorrect.");
    const session = issueSession(user, config);
    await Session.create({ userId: user._id, tokenHash: session.tokenHash, expiresAt: session.expiresAt });
    res.cookie(config.cookieName, session.token, { ...cookieOptions, maxAge: config.sessionTtlSeconds * 1000 });
    res.json({ user: publicUser(user) });
  });

  router.get("/me", async (req, res) => {
    const user = await readAccount(req, { config, models });
    if (!user) { clearCookie(res); throw new HttpError(401, "Please log in to continue."); }
    const securityQuestionsSet = Boolean(await User.exists({ _id: user._id, "securityAnswers.0": { $exists: true } }));
    res.json({ user: { ...publicUser(user), securityQuestionsSet } });
  });

  router.get("/security-questions", (_req, res) => {
    res.json({ questions: securityQuestions });
  });

  // Saving answers needs the current password, so a stolen session alone cannot plant recovery answers.
  router.put("/security-questions", limiter, passwordField(1), answersField(), validate, async (req, res) => {
    const account = await readAccount(req, { config, models });
    if (!account) throw new HttpError(401, "Please log in to continue.");
    const user = await User.findById(account._id).select("+passwordHash");
    if (!user || !await verifyPassword(req.body.password, user.passwordHash)) {
      throw new HttpError(401, "Your password is incorrect.");
    }
    const securityAnswers = [];
    for (const { questionId, answer } of req.body.answers) {
      securityAnswers.push({ questionId, answerHash: await hashPassword(answer) });
    }
    await User.updateOne({ _id: user._id }, {
      $set: { securityAnswers, securityRecovery: { failedAttempts: 0, lockedUntil: null } },
    }, { runValidators: true });
    // A reset link issued before the change must not outlive the old answers.
    await PasswordResetToken.deleteMany({ userId: user._id });
    res.json({ message: "Your security questions are saved." });
  });

  router.post("/recover-with-security-questions", limiter, emailField(), answersField(), validate, async (req, res) => {
    const user = await User.findOne({ email: req.body.email }).select("+securityAnswers +securityRecovery");
    const stored = new Map((user?.securityAnswers ?? []).map((entry) => [entry.questionId, entry.answerHash]));
    const locked = user?.securityRecovery?.lockedUntil > new Date();
    // Every answer is checked, even for unknown or locked accounts, so timing does not reveal which case applied.
    let matches = Boolean(user) && stored.size === securityQuestionIds.length && !locked;
    for (const { questionId, answer } of req.body.answers) {
      const ok = await verifyPassword(answer, stored.get(questionId) || dummyPasswordHash);
      matches = matches && ok;
    }

    if (!matches) {
      if (user && !locked) {
        const updated = await User.findByIdAndUpdate(user._id, {
          $inc: { "securityRecovery.failedAttempts": 1 },
        }, { returnDocument: "after" }).select("+securityRecovery");
        if (updated?.securityRecovery?.failedAttempts >= RECOVERY_MAX_FAILURES) {
          await User.updateOne({ _id: user._id }, {
            $set: { securityRecovery: { failedAttempts: 0, lockedUntil: new Date(Date.now() + RECOVERY_LOCK_MS) } },
          });
        }
      }
      throw new HttpError(400, RECOVERY_FAILED);
    }

    const resetToken = randomToken();
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
    await PasswordResetToken.findOneAndUpdate(
      { userId: user._id },
      { $set: { tokenHash: hashToken(resetToken), expiresAt } },
      { upsert: true },
    );
    await User.updateOne({ _id: user._id }, {
      $set: { securityRecovery: { failedAttempts: 0, lockedUntil: null } },
    });
    // The client sends this token to POST /reset-password with the new password.
    res.json({ resetToken, expiresAt });
  });

  router.post("/logout", async (req, res) => {
    const claims = readSession(req.cookies[config.cookieName], config);
    if (claims) await Session.deleteOne({ userId: claims.sub, tokenHash: hashToken(claims.jti) });
    clearCookie(res);
    res.status(204).end();
  });

  router.post("/forgot-password", limiter, emailField(), validate, (_req, _res) => {
    throw new HttpError(503, "Password recovery is currently unavailable.");
  });

  router.post("/reset-password", limiter,
    body("token").isString().bail().matches(/^[a-f0-9]{64}$/).withMessage("This reset link is invalid or expired."),
    passwordField(), validate, async (req, res) => {
      const passwordHash = await hashPassword(req.body.password);
      await User.db.transaction(async (session) => {
        const reset = await PasswordResetToken.findOneAndDelete({
          tokenHash: hashToken(req.body.token), expiresAt: { $gt: new Date() },
        }).session(session);
        if (!reset) throw new HttpError(400, "This reset link is invalid or expired.");
        const user = await User.findByIdAndUpdate(reset.userId, {
          $set: { passwordHash }, $inc: { authVersion: 1 },
        }, { session });
        if (!user) throw new HttpError(400, "This reset link is invalid or expired.");
        await Session.deleteMany({ userId: reset.userId }).session(session);
      });
      clearCookie(res);
      res.json({ message: "Your password has been reset. Log in with your new password." });
    });

  return router;
}

module.exports = { createAuthRouter, readAccount, HttpError };
