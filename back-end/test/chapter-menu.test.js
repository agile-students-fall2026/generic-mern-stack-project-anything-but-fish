"use strict";

const { expect } = require("chai");
const request = require("supertest");
const mongoose = require("mongoose");
const { createApp } = require("../src/app");
const { createModels } = require("../src/database");
const { getChapter } = require("../src/data/chapters");
const { plotsFor } = require("../src/services/archives");
const { readConfig } = require("../src/config");
const { issueSession } = require("../src/security");

const config = readConfig({ MONGODB_URI: "mongodb://localhost/test", JWT_SECRET: "j".repeat(64) });
const user = { id: "0123456789abcdef01234567", _id: "0123456789abcdef01234567", authVersion: 0 };
const chapterPath = "/api/game/chapters/ancient-gold-coin";

function fixture(profile = { chapterProgress: [], inventory: [] }) {
  const reads = [];
  const models = {
    User: { findById: () => ({ select: async () => user }) },
    Session: { findOne: async () => ({}) },
    PlayerProfile: {
      db: { readyState: 1 },
      findOne(filter) { reads.push(filter); return { lean: async () => profile }; },
      findOneAndUpdate() { throw new Error("Unexpected profile write"); },
    },
  };
  return {
    profile, reads, client: request(createApp({ config, models })),
    cookie: `${config.cookieName}=${issueSession(user, config).token}`,
  };
}

describe("Read-only chapter menu", () => {
  it("reads chapters and inventory without creating or updating a new account profile", async () => {
    const { client, cookie, reads } = fixture(null);
    await client.get("/api/game/chapters").expect(401);
    expect(reads).to.have.length(0);
    const menu = await client.get("/api/game/chapters?userId=another-player").set("Cookie", cookie).expect(200);
    expect(menu.body).to.deep.equal({
      chapters: [{ id: "ancient-gold-coin", title: "An Ancient Gold Coin", entryId: null, furthestEntryId: null, completedAt: null }],
      continue: { chapterId: "ancient-gold-coin", entryId: 1001 },
    });
    await client.get(`${chapterPath}/progress`).set("Cookie", cookie).expect(200, {
      chapterId: "ancient-gold-coin", entryId: null, furthestEntryId: null, completedAt: null,
    });
    await client.get("/api/game/inventory").set("Cookie", cookie).expect(200, { capacity: 20, items: [] });
    await client.get("/api/game/chapters/the-white-bench/progress").set("Cookie", cookie).expect(403);
    expect(reads).to.have.length(4);
    for (const filter of reads) expect(filter).to.deep.equal({ userId: user._id });
  });

  it("continues from the furthest entry of the latest unlocked chapter without changing stored progress", async () => {
    const { profile, client, cookie } = fixture();
    const first = { chapterId: "ancient-gold-coin", lastEntryId: 1001, furthestEntryId: 1004, completedAt: null };
    const completedFirst = { ...first, furthestEntryId: 1047, completedAt: "2026-12-01T00:00:00.000Z" };
    const second = { chapterId: "the-white-bench", lastEntryId: 2001, furthestEntryId: 2004, completedAt: null };
    const lastEntry = getChapter(second.chapterId).entryIds.at(-1);
    for (const [progress, target] of [
      [[first], { chapterId: first.chapterId, entryId: 1004 }],
      [[completedFirst], { chapterId: second.chapterId, entryId: 2001 }],
      [[completedFirst, second], { chapterId: second.chapterId, entryId: 2004 }],
      [[completedFirst, { ...second, furthestEntryId: lastEntry, completedAt: completedFirst.completedAt }], { chapterId: second.chapterId, entryId: lastEntry }],
    ]) {
      profile.chapterProgress = progress;
      const before = structuredClone(profile);
      const menu = await client.get("/api/game/chapters").set("Cookie", cookie).expect(200);
      expect(menu.body.continue).to.deep.equal(target);
      expect(menu.body.chapters.map((chapter) => chapter.id)).to.deep.equal(
        progress[0].completedAt ? [first.chapterId, second.chapterId] : [first.chapterId],
      );
      await client.get(`${chapterPath}/progress`).set("Cookie", cookie).expect(200);
      await client.get("/api/game/inventory").set("Cookie", cookie).expect(200);
      expect(profile).to.deep.equal(before);
    }
  });

  it("preserves retired story records without inheriting their progress or archive", async () => {
    const connection = mongoose.createConnection();
    try {
      const { PlayerProfile } = createModels(connection);
      const completedAt = "2026-12-01T00:00:00.000Z";
      const profile = { userId: user.id, inventory: [], chapterProgress: [
        { chapterId: "ancient-gold-coin", lastEntryId: 1047, furthestEntryId: 1047, completedAt },
        { chapterId: "the-quiet-shore", lastEntryId: 2006, furthestEntryId: 2006, completedAt },
      ], saveSlots: [{ id: "slot-1", chapterId: "the-quiet-shore", entryId: 2006, savedAt: completedAt }] };
      await new PlayerProfile(profile).validate();
      const { client, cookie } = fixture(profile);
      const before = structuredClone(profile);
      const menu = await client.get("/api/game/chapters").set("Cookie", cookie).expect(200);
      expect(menu.body.chapters.map((entry) => entry.id)).to.deep.equal(["ancient-gold-coin", "the-white-bench"]);
      expect(menu.body.continue).to.deep.equal({ chapterId: "the-white-bench", entryId: 2001 });
      await client.get("/api/game/chapters/the-white-bench/progress").set("Cookie", cookie).expect(200, {
        chapterId: "the-white-bench", entryId: null, furthestEntryId: null, completedAt: null,
      });
      const archive = plotsFor(profile);
      expect(archive.categories.find((entry) => entry.id === "chapters").entries.map((entry) => entry.id)).to.deep.equal(["ancient-gold-coin"]);
      expect(profile).to.deep.equal(before);
    } finally { await connection.close(); }
  });
});
