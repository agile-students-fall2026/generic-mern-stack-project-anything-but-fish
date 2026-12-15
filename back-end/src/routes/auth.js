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
const RECOVERY_FAILED = "That answer doesn't match our records, or there were too many attempts. Try again later.";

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

// The user picks one of the questions and answers it.
const questionIdField = () => body("questionId").isIn(securityQuestionIds)
  .withMessage("Choose one of the security questions.");
const answerField = () => body("answer").isString().withMessage("Enter an answer of at most 100 characters.").bail()
  .customSanitizer(normalizeAnswer)
  .isLength({ min: 1, max: 100 }).withMessage("Enter an answer of at most 100 characters.");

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

  // Every new account chooses its security question up front, so recovery is always possible.
  router.post("/register", limiter, emailField(), passwordField(), questionIdField(), answerField(), validate,
    async (req, res) => {
      const [passwordHash, answerHash] = await Promise.all([
        hashPassword(req.body.password), hashPassword(req.body.answer),
      ]);
      const securityAnswer = { questionId: req.body.questionId, answerHash };
      try { await User.create({ email: req.body.email, passwordHash, securityAnswer }); }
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
    const securityQuestionsSet = Boolean(await User.exists({ _id: user._id, securityAnswer: { $exists: true } }));
    res.json({ user: { ...publicUser(user), securityQuestionsSet } });
  });

  router.get("/security-questions", (_req, res) => {
    res.json({ questions: securityQuestions });
  });

  // Saving answers needs the current password, so a stolen session alone cannot plant a recovery answer.
  router.put("/security-questions", limiter, passwordField(1), questionIdField(), answerField(), validate, async (req, res) => {
    const account = await readAccount(req, { config, models });
    if (!account) throw new HttpError(401, "Please log in to continue.");
    const user = await User.findById(account._id).select("+passwordHash");
    if (!user || !await verifyPassword(req.body.password, user.passwordHash)) {
      throw new HttpError(401, "Your password is incorrect.");
    }
    const securityAnswer = { questionId: req.body.questionId, answerHash: await hashPassword(req.body.answer) };
    await User.updateOne({ _id: user._id }, {
      $set: { securityAnswer, securityRecovery: { failedAttempts: 0, lockedUntil: null } },
    }, { runValidators: true });
    // A reset link issued before the change must not outlive the old answer.
    await PasswordResetToken.deleteMany({ userId: user._id });
    res.json({ message: "Your security question is saved." });
  });

  router.post("/recover-with-security-questions", limiter, emailField(), questionIdField(), answerField(), validate,
    async (req, res) => {
      const user = await User.findOne({ email: req.body.email }).select("+securityAnswer +securityRecovery");
      const stored = user?.securityAnswer;
      const locked = user?.securityRecovery?.lockedUntil > new Date();
      // The hash check runs even for unknown, locked or wrong-question cases, so timing does not reveal which applied.
      const rightQuestion = stored?.questionId === req.body.questionId;
      const ok = await verifyPassword(req.body.answer, rightQuestion ? stored.answerHash : dummyPasswordHash);
      const matches = Boolean(user) && rightQuestion && !locked && ok;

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
