"use strict";

const { expect } = require("chai");
const request = require("supertest");
const { createApp } = require("../src/app");
const { readConfig } = require("../src/config");
const { hashPassword, hashToken, issueSession, verifyPassword } = require("../src/security");
const { normalizeAnswer, securityQuestions } = require("../src/data/securityQuestions");

const config = readConfig({ MONGODB_URI: "mongodb://localhost/test", JWT_SECRET: "q".repeat(64) });
const chosen = { questionId: "first-pet", answer: "Biscuit" };

// Holds just enough of the User, Session and PasswordResetToken models for the auth routes.
async function fixture({ withAnswer = true } = {}) {
  const user = {
    id: "0123456789abcdef01234567", _id: "0123456789abcdef01234567", email: "reader@example.com",
    authVersion: 0, passwordHash: await hashPassword("correct-password"),
    securityAnswer: withAnswer
      ? { questionId: chosen.questionId, answerHash: await hashPassword(normalizeAnswer(chosen.answer)) }
      : undefined,
    securityRecovery: { failedAttempts: 0, lockedUntil: null },
  };
  const resets = new Map();
  const created = [];
  const find = (id) => (id === user._id ? user : null);
  const models = {
    User: {
      findById: (id) => ({ select: async () => find(id) }),
      findOne: ({ email }) => ({ select: async () => (email === user.email ? user : null) }),
      create: async (doc) => { created.push(doc); return doc; },
      exists: async () => (user.securityAnswer ? { _id: user._id } : null),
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
  return { user, resets, created, cookie, client: request(createApp({ config, models, logger: { error() {} } })) };
}

describe("security questions", () => {
  it("lists the three questions to choose from", async () => {
    const { client } = await fixture();
    const response = await client.get("/api/auth/security-questions").expect(200);
    expect(response.body.questions).to.deep.equal(securityQuestions);
    expect(response.body.questions.map(({ text }) => text)).to.deep.equal([
      "What was the name of your first teacher?",
      "What was the name of your childhood best friend?",
      "What was the name of your first pet?",
    ]);
  });

  it("reports in /me whether a question is set", async () => {
    const { client, cookie } = await fixture({ withAnswer: false });
    const response = await client.get("/api/auth/me").set("Cookie", cookie).expect(200);
    expect(response.body.user).to.include({ email: "reader@example.com", securityQuestionsSet: false });
  });

  describe("POST /api/auth/register", () => {
    const path = "/api/auth/register";
    const account = { email: "New@Example.com", password: "a-good-password" };

    it("creates the account with the chosen question and a hashed, normalized answer", async () => {
      const { client, created } = await fixture();
      await client.post(path).send({ ...account, questionId: "first-teacher", answer: " Mrs. SMITH " }).expect(201);
      expect(created).to.have.length(1);
      expect(created[0].email).to.equal("new@example.com");
      expect(created[0].securityAnswer.questionId).to.equal("first-teacher");
      expect(await verifyPassword("mrs. smith", created[0].securityAnswer.answerHash)).to.equal(true);
    });

    it("refuses to register without a valid question and answer", async () => {
      const { client, created } = await fixture();
      for (const extra of [{}, { questionId: "first-pet" }, { answer: "Biscuit" },
        { questionId: "favourite-colour", answer: "Blue" }, { questionId: "first-pet", answer: "  " }]) {
        await client.post(path).send({ ...account, ...extra }).expect(400);
      }
      expect(created).to.have.length(0);
    });
  });

  describe("PUT /api/auth/security-questions", () => {
    it("stores the chosen question with a hashed, normalized answer", async () => {
      const { client, cookie, user, resets } = await fixture({ withAnswer: false });
      resets.set(user._id, { tokenHash: "old" });
      await client.put("/api/auth/security-questions").set("Cookie", cookie)
        .send({ password: "correct-password", questionId: "first-teacher", answer: "  Mrs.   SMITH " })
        .expect(200);
      expect(user.securityAnswer.questionId).to.equal("first-teacher");
      expect(user.securityAnswer.answerHash).to.not.include("mith");
      expect(await verifyPassword("mrs. smith", user.securityAnswer.answerHash)).to.equal(true);
      expect(resets.has(user._id)).to.equal(false);
    });

    it("replaces an earlier choice", async () => {
      const { client, cookie, user } = await fixture();
      await client.put("/api/auth/security-questions").set("Cookie", cookie)
        .send({ password: "correct-password", questionId: "childhood-best-friend", answer: "Alex" })
        .expect(200);
      expect(user.securityAnswer.questionId).to.equal("childhood-best-friend");
    });

    it("requires a session and the current password", async () => {
      const { client, cookie, user } = await fixture({ withAnswer: false });
      await client.put("/api/auth/security-questions")
        .send({ password: "correct-password", ...chosen }).expect(401);
      await client.put("/api/auth/security-questions").set("Cookie", cookie)
        .send({ password: "wrong-password", ...chosen }).expect(401);
      expect(user.securityAnswer).to.equal(undefined);
    });

    it("rejects an unknown question or a missing, blank or long answer", async () => {
      const { client, cookie } = await fixture({ withAnswer: false });
      const bad = [
        { questionId: "favourite-colour", answer: "Blue" },
        { answer: "Biscuit" },
        { questionId: "first-pet" },
        { questionId: "first-pet", answer: "   " },
        { questionId: "first-pet", answer: "x".repeat(101) },
        { questionId: "first-pet", answer: ["Biscuit"] },
      ];
      for (const payload of bad) {
        await client.put("/api/auth/security-questions").set("Cookie", cookie)
          .send({ password: "correct-password", ...payload }).expect(400);
      }
    });
  });

  describe("POST /api/auth/recover-with-security-questions", () => {
    const path = "/api/auth/recover-with-security-questions";

    it("issues a reset token for the right question and answer, ignoring case and spacing", async () => {
      const { client, user, resets } = await fixture();
      const response = await client.post(path)
        .send({ email: "Reader@Example.com", questionId: "first-pet", answer: "  biscuit " })
        .expect(200);
      expect(response.body.resetToken).to.match(/^[a-f0-9]{64}$/);
      expect(resets.get(user._id).tokenHash).to.equal(hashToken(response.body.resetToken));
      expect(resets.get(user._id).expiresAt.getTime()).to.be.greaterThan(Date.now());
    });

    it("gives the same answer for a wrong answer, wrong question, unknown email or no question set", async () => {
      const cases = [
        [await fixture(), { email: "reader@example.com", questionId: "first-pet", answer: "Rex" }],
        [await fixture(), { email: "reader@example.com", questionId: "first-teacher", answer: "Biscuit" }],
        [await fixture(), { email: "nobody@example.com", ...chosen }],
        [await fixture({ withAnswer: false }), { email: "reader@example.com", ...chosen }],
      ];
      const bodies = [];
      for (const [{ client, resets }, payload] of cases) {
        const response = await client.post(path).send(payload).expect(400);
        expect(resets.size).to.equal(0);
        bodies.push(response.body);
      }
      for (const body of bodies) expect(body).to.deep.equal(bodies[0]);
    });

    it("locks recovery after five failures, even for the correct answer", async () => {
      const { client, user, resets } = await fixture();
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await client.post(path).send({ email: user.email, questionId: "first-pet", answer: "Rex" }).expect(400);
      }
      expect(user.securityRecovery.lockedUntil.getTime()).to.be.greaterThan(Date.now());
      await client.post(path).send({ email: user.email, ...chosen }).expect(400);
      expect(resets.size).to.equal(0);

      user.securityRecovery.lockedUntil = new Date(Date.now() - 1000);
      await client.post(path).send({ email: user.email, ...chosen }).expect(200);
      expect(user.securityRecovery).to.deep.equal({ failedAttempts: 0, lockedUntil: null });
    });
  });
});
