"use strict";

const { expect } = require("chai");
const request = require("supertest");
const { createApp } = require("../src/app");
const { readConfig } = require("../src/config");
const { hashPassword, hashToken, issueSession, verifyPassword } = require("../src/security");
const { normalizeAnswer, securityQuestions } = require("../src/data/securityQuestions");

const config = readConfig({ MONGODB_URI: "mongodb://localhost/test", JWT_SECRET: "q".repeat(64) });
const answers = [
  { questionId: "first-teacher", answer: "Mrs. Smith" },
  { questionId: "childhood-best-friend", answer: "Alex" },
  { questionId: "first-pet", answer: "Biscuit" },
];

// Holds just enough of the User, Session and PasswordResetToken models for the auth routes.
async function fixture({ withAnswers = true } = {}) {
  const user = {
    id: "0123456789abcdef01234567", _id: "0123456789abcdef01234567", email: "reader@example.com",
    authVersion: 0, passwordHash: await hashPassword("correct-password"),
    securityAnswers: withAnswers
      ? await Promise.all(answers.map(async ({ questionId, answer }) => ({
        questionId, answerHash: await hashPassword(normalizeAnswer(answer)),
      })))
      : undefined,
    securityRecovery: { failedAttempts: 0, lockedUntil: null },
  };
  const resets = new Map();
  const find = (id) => (id === user._id ? user : null);
  const models = {
    User: {
      findById: (id) => ({ select: async () => find(id) }),
      findOne: ({ email }) => ({ select: async () => (email === user.email ? user : null) }),
      exists: async () => (user.securityAnswers?.length ? { _id: user._id } : null),
      updateOne: async ({ _id }, { $set }) => { if (find(_id)) Object.assign(user, structuredClone($set)); },
      findByIdAndUpdate: (id, { $inc }) => ({
        select: async () => {
          if (!find(id)) return null;
          user.securityRecovery.failedAttempts += $inc["securityRecovery.failedAttempts"];
          return user;
        },
      }),
    },
    Session: { findOne: async () => ({}) },
    PasswordResetToken: {
      deleteMany: async ({ userId }) => { resets.delete(userId); },
      findOneAndUpdate: async ({ userId }, { $set }) => { resets.set(userId, { ...$set }); },
    },
  };
  const cookie = `${config.cookieName}=${issueSession(user, config).token}`;
  return { user, resets, cookie, client: request(createApp({ config, models, logger: { error() {} } })) };
}

describe("security questions", () => {
  it("lists the three recovery questions", async () => {
    const { client } = await fixture();
    const response = await client.get("/api/auth/security-questions").expect(200);
    expect(response.body.questions).to.deep.equal(securityQuestions);
    expect(response.body.questions.map(({ text }) => text)).to.deep.equal([
      "What was the name of your first teacher?",
      "What was the name of your childhood best friend?",
      "What was the name of your first pet?",
    ]);
  });

  it("reports in /me whether the questions are set", async () => {
    const { client, cookie } = await fixture({ withAnswers: false });
    const response = await client.get("/api/auth/me").set("Cookie", cookie).expect(200);
    expect(response.body.user).to.include({ email: "reader@example.com", securityQuestionsSet: false });
  });

  describe("PUT /api/auth/security-questions", () => {
    it("stores hashed, normalized answers for a logged-in user", async () => {
      const { client, cookie, user, resets } = await fixture({ withAnswers: false });
      resets.set(user._id, { tokenHash: "old" });
      await client.put("/api/auth/security-questions").set("Cookie", cookie)
        .send({ password: "correct-password", answers: [
          { questionId: "first-pet", answer: "  BISCUIT " }, ...answers.slice(0, 2),
        ] })
        .expect(200);
      expect(user.securityAnswers).to.have.length(3);
      const pet = user.securityAnswers.find(({ questionId }) => questionId === "first-pet");
      expect(pet.answerHash).to.not.include("iscuit");
      expect(await verifyPassword("biscuit", pet.answerHash)).to.equal(true);
      expect(resets.has(user._id)).to.equal(false);
    });

    it("requires a session and the current password", async () => {
      const { client, cookie, user } = await fixture({ withAnswers: false });
      await client.put("/api/auth/security-questions")
        .send({ password: "correct-password", answers }).expect(401);
      await client.put("/api/auth/security-questions").set("Cookie", cookie)
        .send({ password: "wrong-password", answers }).expect(401);
      expect(user.securityAnswers).to.equal(undefined);
    });

    it("rejects missing, duplicate, unknown or blank answers", async () => {
      const { client, cookie } = await fixture({ withAnswers: false });
      const bad = [
        answers.slice(0, 2),
        [answers[0], answers[0], answers[1]],
        [...answers.slice(0, 2), { questionId: "favourite-colour", answer: "Blue" }],
        [...answers.slice(0, 2), { questionId: "first-pet", answer: "   " }],
        [...answers.slice(0, 2), { questionId: "first-pet", answer: "x".repeat(101) }],
        "not-a-list",
      ];
      for (const list of bad) {
        await client.put("/api/auth/security-questions").set("Cookie", cookie)
          .send({ password: "correct-password", answers: list }).expect(400);
      }
    });
  });

  describe("POST /api/auth/recover-with-security-questions", () => {
    const path = "/api/auth/recover-with-security-questions";

    it("issues a reset token when every answer matches, ignoring case and spacing", async () => {
      const { client, user, resets } = await fixture();
      const response = await client.post(path).send({
        email: "Reader@Example.com",
        answers: [
          { questionId: "first-teacher", answer: "  mrs.   SMITH" },
          { questionId: "childhood-best-friend", answer: "alex" },
          { questionId: "first-pet", answer: "biscuit " },
        ],
      }).expect(200);
      expect(response.body.resetToken).to.match(/^[a-f0-9]{64}$/);
      expect(resets.get(user._id).tokenHash).to.equal(hashToken(response.body.resetToken));
      expect(resets.get(user._id).expiresAt.getTime()).to.be.greaterThan(Date.now());
    });

    it("gives the same answer for a wrong answer, an unknown email and an account without questions", async () => {
      const wrong = [...answers.slice(0, 2), { questionId: "first-pet", answer: "Rex" }];
      const cases = [
        [await fixture(), { email: "reader@example.com", answers: wrong }],
        [await fixture(), { email: "nobody@example.com", answers }],
        [await fixture({ withAnswers: false }), { email: "reader@example.com", answers }],
      ];
      const bodies = [];
      for (const [{ client, resets }, payload] of cases) {
        const response = await client.post(path).send(payload).expect(400);
        expect(resets.size).to.equal(0);
        bodies.push(response.body);
      }
      expect(bodies[1]).to.deep.equal(bodies[0]);
      expect(bodies[2]).to.deep.equal(bodies[0]);
    });

    it("locks recovery after five failures, even for correct answers", async () => {
      const { client, user, resets } = await fixture();
      const wrong = [...answers.slice(0, 2), { questionId: "first-pet", answer: "Rex" }];
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await client.post(path).send({ email: user.email, answers: wrong }).expect(400);
      }
      expect(user.securityRecovery.lockedUntil.getTime()).to.be.greaterThan(Date.now());
      await client.post(path).send({ email: user.email, answers }).expect(400);
      expect(resets.size).to.equal(0);

      user.securityRecovery.lockedUntil = new Date(Date.now() - 1000);
      await client.post(path).send({ email: user.email, answers }).expect(200);
      expect(user.securityRecovery).to.deep.equal({ failedAttempts: 0, lockedUntil: null });
    });
  });
});
