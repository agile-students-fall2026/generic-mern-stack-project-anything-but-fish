"use strict";

const { randomBytes } = require("node:crypto");
const { expect } = require("chai");
const request = require("supertest");
const { createApp } = require("../src/app");
const { connectDatabase } = require("../src/database");
const { readConfig } = require("../src/config");
const { dummyPasswordHash, issueSession } = require("../src/security");

const path = "/api/game/settings";
const defaults = { soundVolume: 70, ambientVolume: 50, language: "en" };

describe("Game storage availability", () => {
  it("serves guest defaults while protecting account settings", async () => {
    const { body } = await request(createApp()).get(`${path}/defaults`).expect(200);
    expect(body.settings).to.deep.equal(defaults);
    expect(body.labels.en.title).to.equal("Settings");
    expect(body.languages.map(({ value }) => value)).to.deep.equal(["en", "zh"]);
    const app = createApp({ models: { PlayerProfile: { db: { readyState: 1 } } } });
    await request(app).get(`${path}/defaults`).expect(200);
    await request(app).get(path).expect(401);
    await request(app).patch(path).send(defaults).expect(401);
  });

  it("requires MongoDB for settings and save slots", async () => {
    await request(createApp()).get(path).expect(503);
    await request(createApp()).get("/api/game/saves").expect(503);
  });

  it("allows credentialed PUT preflights for save slots", async () => {
    const response = await request(createApp()).options("/api/game/saves/slot-1")
      .set("Origin", "http://localhost:5173")
      .set("Access-Control-Request-Method", "PUT")
      .set("Access-Control-Request-Headers", "content-type").expect(204);
    expect(response.headers["access-control-allow-methods"].split(",")).to.include("PUT");
    expect(response.headers["access-control-allow-credentials"]).to.equal("true");
  });
});

describe("MongoDB settings API", function () {
  let database, models, config, app;
  const dbName = `abf_settings_test_${randomBytes(8).toString("hex")}`;
  const logger = { error() {} };

  before(async function () {
    if (!process.env.TEST_MONGODB_URI) return this.skip();
    config = readConfig({
      MONGODB_URI: process.env.TEST_MONGODB_URI,
      MONGODB_DB_NAME: dbName,
      JWT_SECRET: "s".repeat(64),
    });
    database = await connectDatabase(config);
    models = database.models;
    app = createApp({ config, models, logger });
  });

  afterEach(async () => {
    if (models) await Promise.all(Object.values(models).map((model) => model.deleteMany({})));
  });

  after(async () => {
    if (!database) return;
    try {
      expect(database.connection.name).to.equal(dbName);
      expect(dbName).to.match(/^abf_settings_test_[a-f0-9]{16}$/);
      await database.connection.dropDatabase();
    } finally {
      await database.connection.close();
    }
  });

  async function account(email) {
    const user = await models.User.create({ email, passwordHash: dummyPasswordHash });
    const session = issueSession(user, config);
    await models.Session.create({ userId: user._id, tokenHash: session.tokenHash, expiresAt: session.expiresAt });
    return `${config.cookieName}=${session.token}`;
  }

  const get = (cookie, targetApp = app) => request(targetApp).get(path).set("Cookie", cookie);
  const patchSettings = (cookie, settings, targetApp = app) =>
    request(targetApp).patch(path).set("Cookie", cookie).send(settings);

  it("returns defaults and both sets of UI text", async () => {
    const cookie = await account("alice@example.com");
    const { body } = await get(cookie).expect(200);
    expect(body.settings).to.deep.equal(defaults);
    expect(body.labels.en.title).to.equal("Settings");
    expect(body.labels.zh.title).to.equal("设置");
    expect(body.languages).to.deep.equal([
      { value: "en", label: "English" },
      { value: "zh", label: "Chinese" },
    ]);
  });

  it("persists across app recreation and isolates accounts", async () => {
    const alice = await account("alice@example.com");
    const bob = await account("bob@example.com");
    const changed = { soundVolume: 0, ambientVolume: 100, language: "zh" };
    expect((await patchSettings(alice, changed).expect(200)).body.settings).to.deep.equal(changed);
    const recreated = createApp({ config, models, logger });
    expect((await get(alice, recreated).expect(200)).body.settings).to.deep.equal(changed);
    expect((await get(bob, recreated).expect(200)).body.settings).to.deep.equal(defaults);
    const stored = await models.PlayerProfile.findOne({ userId: (await models.User.findOne({ email: "alice@example.com" }))._id }).lean();
    expect(stored.settings).to.deep.equal(changed);
  });

  it("rejects invalid fields without overwriting settings", async () => {
    const cookie = await account("alice@example.com");
    const changed = { soundVolume: 20, ambientVolume: 30, language: "zh" };
    await patchSettings(cookie, changed).expect(200);
    for (const body of [
      [], {}, { soundVolume: 70, language: "en" },
      { ...defaults, soundVolume: -1 }, { ...defaults, ambientVolume: 101 },
      { ...defaults, soundVolume: 1.5 }, { ...defaults, soundVolume: "70" },
      { ...defaults, language: "fr" }, { ...defaults, userId: "bob" },
    ]) await patchSettings(cookie, body).expect(400);
    await request(app).patch(path).set("Cookie", cookie).set("Content-Type", "application/json").send("{").expect(400);
    await request(app).patch(path).set("Cookie", cookie).type("text").send("settings").expect(415);
    expect((await get(cookie).expect(200)).body.settings).to.deep.equal(changed);
  });

  it("requires an account and accepts credentialed PATCH preflight", async () => {
    await request(app).get(path).expect(401);
    await request(app).patch(path).send(defaults).expect(401);
    const response = await request(app).options(path)
      .set("Origin", "http://localhost:5173")
      .set("Access-Control-Request-Method", "PATCH")
      .set("Access-Control-Request-Headers", "content-type").expect(204);
    expect(response.headers["access-control-allow-methods"].split(",")).to.include("PATCH");
  });
});
