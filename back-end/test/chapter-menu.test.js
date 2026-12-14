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

const config = readConfig({
  MONGODB_URI: "mongodb://fixture.invalid/test",
  JWT_SECRET: "j".repeat(64),
});

const user = {
  id: "0123456789abcdef01234567",
  _id: "0123456789abcdef01234567",
  authVersion: 0,
};

const chapterPath = "/api/game/chapters/ancient-gold-coin";
const firstId = "ancient-gold-coin";
const secondId = "the-white-bench";

function fixture(profile = { chapterProgress: [], inventory: [] }) {
  const reads = [];
  const models = {
    User: { findById: () => ({ select: async () => user }) },
    Session: { findOne: async () => ({}) },
    PlayerProfile: {
      db: { readyState: 1 },
      findOne(filter) {
        reads.push(filter);
        return { lean: async () => profile };
      },
      findOneAndUpdate() {
        throw new Error("Unexpected profile write");
      },
    },
  };

  return {
    profile,
    reads,
    client: request(createApp({ config, models })),
    cookie: `${config.cookieName}=${issueSession(user, config).token}`,
  };
}

function completedFirstChapter() {
  return {
    chapterId: firstId,
    lastEntryId: 1004,
    furthestEntryId: getChapter(firstId).entryIds.at(-1),
    completedAt: "2026-12-01T00:00:00.000Z",
  };
}

function secondChapterProgress() {
  return {
    chapterId: secondId,
    lastEntryId: 2041,
    furthestEntryId: 2002,
    completedAt: null,
  };
}

function partialFirstChapter() {
  return {
    chapterId: firstId,
    lastEntryId: 1002,
    furthestEntryId: 1005,
    completedAt: null,
  };
}

async function readMenu(resumeChapterId, chapterProgress) {
  const profile = {
    resumeChapterId,
    chapterProgress,
    inventory: [],
  };

  const before = structuredClone(profile);
  const { client, cookie } = fixture(profile);

  const response = await client
    .get("/api/game/chapters")
    .set("Cookie", cookie)
    .expect(200);

  expect(profile).to.deep.equal(before);

  return response.body;
}

describe("Read-only chapter menu", () => {
  it("reads chapters and inventory without creating or updating a new account profile", async () => {
    const { client, cookie, reads } = fixture(null);

    await client.get("/api/game/chapters").expect(401);

    expect(reads).to.have.length(0);

    const menu = await client
      .get("/api/game/chapters?userId=another-player")
      .set("Cookie", cookie)
      .expect(200);

    expect(menu.body).to.deep.equal({
      chapters: [
        {
          id: "ancient-gold-coin",
          title: "An Ancient Gold Coin",
          entryId: null,
          furthestEntryId: null,
          completedAt: null,
        },
      ],
      continue: {
        chapterId: "ancient-gold-coin",
        entryId: 1001,
      },
    });

    await client
      .get(`${chapterPath}/progress`)
      .set("Cookie", cookie)
      .expect(200, {
        chapterId: "ancient-gold-coin",
        entryId: null,
        furthestEntryId: null,
        completedAt: null,
      });

    await client
      .get("/api/game/inventory")
      .set("Cookie", cookie)
      .expect(200, { capacity: 20, items: [] });

    await client
      .get("/api/game/chapters/the-white-bench/progress")
      .set("Cookie", cookie)
      .expect(403);

    expect(reads).to.have.length(4);

    for (const filter of reads) {
      expect(filter).to.deep.equal({ userId: user._id });
    }
  });

  it("uses the furthest entry of the latest unlocked chapter for older profiles", async () => {
    const { profile, client, cookie } = fixture();

    const first = {
      chapterId: firstId,
      lastEntryId: 1001,
      furthestEntryId: 1004,
      completedAt: null,
    };

    const completedFirst = {
      ...first,
      furthestEntryId: 1047,
      completedAt: "2026-12-01T00:00:00.000Z",
    };

    const second = {
      chapterId: secondId,
      lastEntryId: 2001,
      furthestEntryId: 2004,
      completedAt: null,
    };

    const lastEntry = getChapter(second.chapterId).entryIds.at(-1);

    for (const [progress, target] of [
      [
        [first],
        { chapterId: first.chapterId, entryId: 1004 },
      ],
      [
        [completedFirst],
        { chapterId: second.chapterId, entryId: 2001 },
      ],
      [
        [completedFirst, second],
        { chapterId: second.chapterId, entryId: 2004 },
      ],
      [
        [
          completedFirst,
          {
            ...second,
            furthestEntryId: lastEntry,
            completedAt: completedFirst.completedAt,
          },
        ],
        { chapterId: second.chapterId, entryId: lastEntry },
      ],
    ]) {
      profile.chapterProgress = progress;

      const before = structuredClone(profile);

      const menu = await client
        .get("/api/game/chapters")
        .set("Cookie", cookie)
        .expect(200);

      expect(menu.body.continue).to.deep.equal(target);

      expect(menu.body.chapters.map((chapter) => chapter.id)).to.deep.equal(
        progress[0].completedAt
          ? [first.chapterId, second.chapterId]
          : [first.chapterId],
      );

      await client
        .get(`${chapterPath}/progress`)
        .set("Cookie", cookie)
        .expect(200);

      await client
        .get("/api/game/inventory")
        .set("Cookie", cookie)
        .expect(200);

      expect(profile).to.deep.equal(before);
    }
  });

  it("resumes the first chapter at page four after the second chapter is unlocked", async () => {
    const first = completedFirstChapter();
    const second = secondChapterProgress();

    const menu = await readMenu(firstId, [first, second]);

    expect(menu.continue).to.deep.equal({
      chapterId: firstId,
      entryId: 1004,
    });

    expect(menu.chapters.map((chapter) => chapter.id)).to.deep.equal([
      firstId,
      secondId,
    ]);

    expect(menu.chapters[0].entryId).to.equal(1004);
    expect(menu.chapters[0].furthestEntryId).to.equal(first.furthestEntryId);
    expect(menu.chapters[0].completedAt).to.equal(first.completedAt);

    expect(menu.chapters[1].entryId).to.equal(second.lastEntryId);
    expect(menu.chapters[1].furthestEntryId).to.equal(second.furthestEntryId);
  });

  it("resumes an earlier page without reducing the furthest reading progress", async () => {
    const first = partialFirstChapter();

    const menu = await readMenu(firstId, [first]);

    expect(menu.continue).to.deep.equal({
      chapterId: firstId,
      entryId: 1002,
    });

    expect(menu.chapters[0].entryId).to.equal(1002);
    expect(menu.chapters[0].furthestEntryId).to.equal(1005);
    expect(menu.chapters[0].completedAt).to.equal(null);
  });

  it("uses the chapter reading order when entry IDs are not sequential", async () => {
    const first = completedFirstChapter();
    const second = secondChapterProgress();

    const menu = await readMenu(secondId, [first, second]);

    expect(menu.continue).to.deep.equal({
      chapterId: secondId,
      entryId: 2041,
    });

    expect(menu.chapters[1].furthestEntryId).to.equal(2002);
  });

  it("ignores a saved reading position that points to a locked chapter", async () => {
    const first = partialFirstChapter();
    const second = secondChapterProgress();

    const menu = await readMenu(secondId, [first, second]);

    expect(menu.continue).to.deep.equal({
      chapterId: firstId,
      entryId: 1005,
    });

    expect(menu.chapters.map((chapter) => chapter.id)).to.deep.equal([
      firstId,
    ]);
  });

  it("rejects a saved position beyond the furthest reached entry", async () => {
    const first = completedFirstChapter();

    const second = {
      ...secondChapterProgress(),
      lastEntryId: 2002,
      furthestEntryId: 2041,
    };

    const menu = await readMenu(secondId, [first, second]);

    expect(menu.continue).to.deep.equal({
      chapterId: secondId,
      entryId: 2041,
    });
  });

  it("falls back to the latest unlocked chapter when the saved entry is invalid", async () => {
    const first = {
      ...completedFirstChapter(),
      lastEntryId: 9999,
    };

    const second = secondChapterProgress();

    const menu = await readMenu(firstId, [first, second]);

    expect(menu.continue).to.deep.equal({
      chapterId: secondId,
      entryId: 2002,
    });
  });

  it("falls back to the first entry when the furthest entry is invalid", async () => {
    const first = completedFirstChapter();

    const second = {
      ...secondChapterProgress(),
      furthestEntryId: 9999,
    };

    const menu = await readMenu(secondId, [first, second]);

    expect(menu.continue).to.deep.equal({
      chapterId: secondId,
      entryId: 2001,
    });
  });

  it("opens the next chapter after first-time completion clears the reading position", async () => {
    const first = completedFirstChapter();

    const menu = await readMenu(null, [first]);

    expect(menu.continue).to.deep.equal({
      chapterId: secondId,
      entryId: 2001,
    });

    expect(menu.chapters).to.have.length(2);
    expect(menu.chapters[0].completedAt).to.equal(first.completedAt);
  });

  it("preserves retired story records without inheriting their progress or archive", async () => {
    const connection = mongoose.createConnection();

    try {
      const { PlayerProfile } = createModels(connection);
      const completedAt = "2026-12-01T00:00:00.000Z";

      const profile = {
        userId: user.id,
        inventory: [],
        chapterProgress: [
          {
            chapterId: "ancient-gold-coin",
            lastEntryId: 1047,
            furthestEntryId: 1047,
            completedAt,
          },
          {
            chapterId: "the-quiet-shore",
            lastEntryId: 2006,
            furthestEntryId: 2006,
            completedAt,
          },
        ],
        saveSlots: [
          {
            id: "slot-1",
            chapterId: "the-quiet-shore",
            entryId: 2006,
            savedAt: completedAt,
          },
        ],
      };

      await new PlayerProfile(profile).validate();

      const { client, cookie } = fixture(profile);
      const before = structuredClone(profile);

      const menu = await client
        .get("/api/game/chapters")
        .set("Cookie", cookie)
        .expect(200);

      expect(menu.body.chapters.map((entry) => entry.id)).to.deep.equal([
        "ancient-gold-coin",
        "the-white-bench",
      ]);

      expect(menu.body.continue).to.deep.equal({
        chapterId: "the-white-bench",
        entryId: 2001,
      });

      await client
        .get("/api/game/chapters/the-white-bench/progress")
        .set("Cookie", cookie)
        .expect(200, {
          chapterId: "the-white-bench",
          entryId: null,
          furthestEntryId: null,
          completedAt: null,
        });

      const archive = plotsFor(profile);

      expect(
        archive.categories
          .find((entry) => entry.id === "chapters")
          .entries.map((entry) => entry.id),
      ).to.deep.equal(["ancient-gold-coin"]);

      expect(profile).to.deep.equal(before);
    } finally {
      await connection.close();
    }
  });
});
