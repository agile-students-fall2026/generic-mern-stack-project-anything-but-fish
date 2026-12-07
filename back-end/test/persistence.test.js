"use strict";

const { randomBytes } = require("node:crypto");
const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, "../.env"), quiet: true });
const { expect } = require("chai");
const request = require("supertest");
const { createApp } = require("../src/app");
const { connectDatabase } = require("../src/database");
const { readConfig } = require("../src/config");
const { dummyPasswordHash, issueSession } = require("../src/security");

describe("Atlas player data persistence", function () {
  const dbName = `abf_persistence_test_${randomBytes(8).toString("hex")}`;
  const logger = { error() {} };
  const generateChatReply = async ({ message }) => `Reply to ${message}`;
  let database, config, models, app;

  before(async function () {
    if (!process.env.TEST_MONGODB_URI) return this.skip();
    config = readConfig({
      MONGODB_URI: process.env.TEST_MONGODB_URI,
      MONGODB_DB_NAME: dbName,
      JWT_SECRET: "t".repeat(64),
    });
    database = await connectDatabase(config);
    models = database.models;
    app = createApp({ config, models, logger, generateChatReply });
  });

  afterEach(async () => {
    if (models) await Promise.all(Object.values(models).map((model) => model.deleteMany({})));
  });

  after(async () => {
    if (!database) return;
    try {
      expect(database.connection.name).to.equal(dbName);
      expect(dbName).to.match(/^abf_persistence_test_[a-f0-9]{16}$/);
      await database.connection.dropDatabase();
    } finally {
      await database.connection.close();
    }
  });

  async function player(email) {
    const user = await models.User.create({ email, passwordHash: dummyPasswordHash });
    const session = issueSession(user, config);
    await models.Session.create({
      userId: user._id, tokenHash: session.tokenHash, expiresAt: session.expiresAt,
    });
    return { user, cookie: `${config.cookieName}=${session.token}` };
  }

  function newApp() {
    return createApp({ config, models, logger, generateChatReply });
  }

  it("keeps a guest's chat after recreating the app and isolates another guest", async () => {
    const first = await request(app)
      .post("/api/game/chat/cislo")
      .send({ message: "Hello" })
      .expect(200);
    const signedCookie = first.headers["set-cookie"][0].split(";")[0];
    expect(signedCookie).to.match(/^abf_chat_guest=s%3A/);
    const stored = await models.ChatConversation.findOne({ characterId: "cislo" }).lean();
    expect(stored.ownerKey).to.match(/^guest:[a-f0-9]{64}$/);
    expect(stored.messages.map(({ content }) => content)).to.deep.equal([
      "Hello", "Reply to Hello",
    ]);
    const restored = await request(newApp())
      .get("/api/game/chat/cislo")
      .set("Cookie", signedCookie)
      .expect(200);
    expect(restored.body.messages.map(({ content }) => content)).to.deep.equal([
      "Hello", "Reply to Hello",
    ]);
    const second = await request(newApp()).get("/api/game/chat/cislo").expect(200);
    expect(second.body.messages).to.deep.equal([]);
  });

  it("does not expose expired guest history while TTL cleanup is pending", async () => {
    const response = await request(app).post("/api/game/chat/cislo")
      .send({ message: "Temporary" }).expect(200);
    const cookie = response.headers["set-cookie"][0].split(";")[0];
    await models.ChatConversation.updateOne(
      { characterId: "cislo" }, { $set: { expiresAt: new Date(0) } },
    );
    const history = await request(newApp()).get("/api/game/chat/cislo")
      .set("Cookie", cookie).expect(200);
    expect(history.body.messages).to.deep.equal([]);
  });

  it("keeps an account's chat across app recreation and separates users", async () => {
    const first = await player("first@example.com");
    const second = await player("second@example.com");
    await request(app).post("/api/game/chat/cislo")
      .set("Cookie", first.cookie).send({ message: "A secret" }).expect(200);
    expect(await models.ChatConversation.countDocuments({ ownerKey: `user:${first.user.id}` })).to.equal(1);
    const restored = await request(newApp()).get("/api/game/chat/cislo")
      .set("Cookie", first.cookie).expect(200);
    expect(restored.body.messages).to.have.length(2);
    expect((await request(newApp()).get("/api/game/chat/cislo")
      .set("Cookie", second.cookie).expect(200)).body.messages).to.deep.equal([]);
  });

  it("rejects a stale chat write instead of replacing newer history", async () => {
    const { user, cookie } = await player("concurrent@example.com");
    const endpoint = "/api/game/chat/cislo";
    await request(app).post(endpoint).set("Cookie", cookie)
      .send({ message: "First" }).expect(200);
    const competingApp = createApp({ config, models, logger, generateChatReply: async () => {
      await models.ChatConversation.updateOne(
        { ownerKey: `user:${user.id}`, characterId: "cislo" },
        { $inc: { revision: 1 } },
      );
      return "Stale reply";
    } });
    await request(competingApp).post(endpoint).set("Cookie", cookie)
      .send({ message: "Second" }).expect(409);
    const stored = await models.ChatConversation.findOne({ ownerKey: `user:${user.id}`, characterId: "cislo" }).lean();
    expect(stored.messages.map(({ content }) => content)).to.deep.equal(["First", "Reply to First"]);
  });

  it("rejects invalid chat input and locked characters without database writes", async () => {
    const guest = request.agent(app);
    await guest.post("/api/game/chat/cislo").send({ message: " " }).expect(400);
    await guest.post("/api/game/chat/cislo")
      .send({ message: "Hello", ownerKey: "user:other" }).expect(400);
    await guest.post("/api/game/chat/ona").send({ message: "Hello" }).expect(403);
    await guest.get("/api/game/chat/unknown").expect(404);
    expect(await models.ChatConversation.countDocuments()).to.equal(0);
  });

  it("persists settings across app recreation and isolates accounts", async () => {
    const first = await player("settings-one@example.com");
    const second = await player("settings-two@example.com");
    const endpoint = "/api/game/settings";
    const input = { soundVolume: 12, ambientVolume: 34, language: "en" };
    await request(app).patch(endpoint).set("Cookie", first.cookie)
      .send({ ...input, extra: true }).expect(400);
    await request(app).patch(endpoint).set("Cookie", first.cookie)
      .send(input).expect(200);
    expect((await request(newApp()).get(endpoint).set("Cookie", first.cookie)
      .expect(200)).body.settings).to.deep.equal(input);
    expect((await request(newApp()).get(endpoint).set("Cookie", second.cookie)
      .expect(200)).body.settings).not.to.deep.equal(input);
  });

  it("stores only a reached story page and restores the owner's save", async () => {
    const first = await player("saver-one@example.com");
    const second = await player("saver-two@example.com");
    const endpoint = "/api/game/saves/slot-1";
    const payload = { chapterTitle: "An Ancient Gold Coin", page: 1 };
    await request(app).put(endpoint).set("Cookie", first.cookie)
      .send({ chapterTitle: payload.chapterTitle, page: 2 }).expect(403);
    await request(app).post("/api/game/chapters/ancient-gold-coin/progress")
      .set("Cookie", first.cookie).send({ entryId: 1001 }).expect(200);
    const saved = await request(app).put(endpoint).set("Cookie", first.cookie)
      .send(payload).expect(200);
    expect(saved.body.slots.find(({ id }) => id === "slot-1").save).to.include(payload);
    const restored = await request(newApp()).get("/api/game/saves")
      .set("Cookie", first.cookie).expect(200);
    expect(restored.body.slots.find(({ id }) => id === "slot-1").save).to.include(payload);
    const loaded = await request(newApp()).post(`${endpoint}/load`)
      .set("Cookie", first.cookie).expect(200);
    expect(loaded.body).to.deep.equal(payload);
    expect((await request(newApp()).get("/api/game/saves")
      .set("Cookie", second.cookie).expect(200)).body.slots
      .find(({ id }) => id === "slot-1").save).to.equal(null);
  });

  it("rejects forged or invalid save requests", async () => {
    const first = await player("saver-valid@example.com");
    const endpoint = "/api/game/saves/slot-1";
    await request(app).put("/api/game/saves/no-such-slot")
      .set("Cookie", first.cookie).send({ chapterTitle: "An Ancient Gold Coin", page: 1 }).expect(404);
    await request(app).put(endpoint).set("Cookie", first.cookie)
      .send({ chapterTitle: "Forged", page: 999 }).expect(400);
    await request(app).put(endpoint).set("Cookie", first.cookie)
      .send({ chapterTitle: "An Ancient Gold Coin", page: "1" }).expect(400);
    await request(app).post(`${endpoint}/load`).set("Cookie", first.cookie).expect(409);
  });
});
