"use strict";

const { expect } = require("chai");
const request = require("supertest");
const mongoose = require("mongoose");
const { createApp } = require("../src/app");
const { createModels } = require("../src/database");
const { readConfig } = require("../src/config");
const { issueSession } = require("../src/security");

const path = "/api/game/onboarding";
const config = readConfig({ MONGODB_URI: "mongodb://localhost/test", JWT_SECRET: "g".repeat(64) });
const users = ["0123456789abcdef01234567", "1123456789abcdef01234567"]
  .map((id) => ({ id, _id: id, authVersion: 0 }));
const cookie = (user = users[0]) => `${config.cookieName}=${issueSession(user, config).token}`;

function fixture() {
  const profiles = new Map(users.map((user) => [user.id, {
    userId: user.id, gameRevision: 7, chapterProgress: [{ chapterId: "ancient-gold-coin", lastEntryId: 1004 }],
    inventory: [{ itemId: "ancient-coin", count: 1 }], saveSlots: [{ id: "slot-1", entryId: 1002 }],
    storyUnlocks: [], characterProgress: [], updatedAt: "2026-12-01T00:00:00.000Z",
  }]));
  const writes = [];
  const models = {
    User: { findById: (id) => ({ select: async () => users.find((user) => user.id === id) }) },
    Session: { findOne: async () => ({}) },
    PlayerProfile: {
      db: { readyState: 1 },
      findOneAndUpdate(filter, update, options) {
        const profile = profiles.get(filter.userId);
        if (update.$set) {
          writes.push({ filter, update, options });
          Object.assign(profile, update.$set);
        }
        return { lean: async () => structuredClone(profile) };
      },
    },
  };
  return { profiles, writes, client: request(createApp({ config, models })) };
}

describe("Player onboarding", () => {
  it("defaults new profiles to unseen and reads older profiles without the field as unseen", async () => {
    const connection = mongoose.createConnection();
    try {
      const { PlayerProfile } = createModels(connection);
      const profile = new PlayerProfile({ userId: users[0].id });
      expect(profile.storyGuideSeen).to.equal(false);
      expect(profile.mainMenuGuideSeen).to.equal(false);
      expect(profile.collectionsGuideSeen).to.equal(false);
    } finally { await connection.close(); }
    const { client, writes } = fixture();
    const result = await client.get(path).set("Cookie", cookie()).expect(200, { storyGuideSeen: false, mainMenuGuideSeen: false, collectionsGuideSeen: false });
    expect(result.headers["cache-control"]).to.equal("no-store");
    expect(writes).to.have.length(0);
  });

  it("requires an account and accepts only an explicit true completion flag", async () => {
    const { client, writes } = fixture();
    await client.get(path).expect(401);
    await client.patch(path).send({ storyGuideSeen: true }).expect(401);
    await client.patch(path).set("Cookie", cookie()).type("form").send({ storyGuideSeen: true }).expect(415);
    for (const body of [{}, [], { storyGuideSeen: false }, { storyGuideSeen: "true" },
      { storyGuideSeen: null }, { storyGuideSeen: true, userId: users[1].id },
      { mainMenuGuideSeen: false }, { mainMenuGuideSeen: "true" }, { collectionsGuideSeen: false }, { mainMenuGuideSeen: true, storyGuideSeen: false }]) {
      await client.patch(path).set("Cookie", cookie()).send(body).expect(400);
    }
    expect(writes).to.have.length(0);
  });

  it("persists only the signed-in account's flag and leaves game progress unchanged", async () => {
    const { client, profiles, writes } = fixture();
    const before = structuredClone(profiles.get(users[0].id));
    const other = structuredClone(profiles.get(users[1].id));
    await client.patch(`${path}?userId=${users[1].id}`).set("Cookie", cookie())
      .send({ storyGuideSeen: true }).expect(200, { storyGuideSeen: true, mainMenuGuideSeen: false, collectionsGuideSeen: false });
    expect(profiles.get(users[0].id)).to.deep.equal({ ...before, storyGuideSeen: true });
    expect(profiles.get(users[1].id)).to.deep.equal(other);
    expect(writes).to.deep.equal([{
      filter: { userId: users[0].id }, update: { $set: { storyGuideSeen: true } },
      options: { returnDocument: "after", runValidators: true, timestamps: false },
    }]);
    await client.get(path).set("Cookie", cookie()).expect(200, { storyGuideSeen: true, mainMenuGuideSeen: false, collectionsGuideSeen: false });
    await client.get(path).set("Cookie", cookie(users[1])).expect(200, { storyGuideSeen: false, mainMenuGuideSeen: false, collectionsGuideSeen: false });
    await client.patch(path).set("Cookie", cookie()).send({ storyGuideSeen: true }).expect(200, { storyGuideSeen: true, mainMenuGuideSeen: false, collectionsGuideSeen: false });
    expect(writes).to.have.length(1);
  });

  it("tracks the menu independently and completes both guides atomically without repeat updates", async () => {
    const { client, profiles, writes } = fixture();
    await client.patch(path).set("Cookie", cookie()).send({ mainMenuGuideSeen: true })
      .expect(200, { storyGuideSeen: false, mainMenuGuideSeen: true, collectionsGuideSeen: false });
    expect(writes[0].update).to.deep.equal({ $set: { mainMenuGuideSeen: true } });
    const both = { storyGuideSeen: true, mainMenuGuideSeen: true };
    const bothResponse = { ...both, collectionsGuideSeen: false };
    await client.patch(path).set("Cookie", cookie()).send(both).expect(200, bothResponse);
    expect(writes[1].update).to.deep.equal({ $set: { storyGuideSeen: true } });
    await client.patch(path).set("Cookie", cookie()).send(both).expect(200, bothResponse);
    expect(writes).to.have.length(2);
    const before = structuredClone(profiles.get(users[1].id));
    await client.patch(path).set("Cookie", cookie(users[1])).send(both).expect(200, bothResponse);
    expect(writes).to.have.length(3);
    expect(writes[2].update).to.deep.equal({ $set: both });
    expect(profiles.get(users[1].id)).to.deep.equal({ ...before, ...both });
  });

  it("saves the collections guide independently", async () => {
    const { client, writes } = fixture();
    const seen = { storyGuideSeen: false, mainMenuGuideSeen: false, collectionsGuideSeen: true };
    await client.patch(path).set("Cookie", cookie()).send({ collectionsGuideSeen: true }).expect(200, seen);
    expect(writes[0].update).to.deep.equal({ $set: { collectionsGuideSeen: true } });
    await client.get(path).set("Cookie", cookie()).expect(200, seen);
  });
});
