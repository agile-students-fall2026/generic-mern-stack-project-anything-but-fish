"use strict";

const assert = require("node:assert/strict");
const { expect } = require("chai");
const { chapters, getChapter } = require("../src/data/chapters");
const { getStoryFact } = require("../src/data/storyFacts");
const { getCharacterSummary } = require("../characters");
const { ensurePlayerProfile, applyProfileUnlocks } = require("../src/services/playerProfiles");
const { applyItemReward } = require("../src/services/inventory");
const { progressFor, recordProgress, completeChapter, claimChapterReward } = require("../src/services/chapters");
const { collectionsFor, plotsFor } = require("../src/services/archives");

const chapterId = "ancient-gold-coin";
const chapter = getChapter(chapterId);

describe("Chapter events", () => {
  let story;
  beforeEach(() => {
    story = { id: "item-reward-test", title: "Item rewards", entryIds: [9001, 9003, 9002],
      characterUnlocks: [], factIds: [], collectionIds: ["photo-1"],
      itemRewards: [{ entryId: 9002, itemId: "ancient-coin", count: 2 }, { entryId: 9003, itemId: "ancient-coin" }],
      rewards: [{ itemId: "ancient-coin", count: 1 }] };
    chapters.push(story);
  });
  afterEach(() => { chapters.splice(chapters.indexOf(story), 1); });

  function fixture() {
    const profiles = new Map();
    let conflicts = 0;
    const query = (value) => { const snapshot = structuredClone(value); return { lean: async () => snapshot }; };
    const models = { PlayerProfile: {
      findOneAndUpdate(filter, update) {
        if (update.$setOnInsert) {
          if (!profiles.has(filter.userId)) profiles.set(filter.userId, { _id: filter.userId, ...structuredClone(update.$setOnInsert) });
          return query(profiles.get(filter.userId));
        }
        const profile = profiles.get(filter._id);
        if (profile.gameRevision !== (filter.gameRevision ?? 0)) { conflicts += 1; return query(null); }
        Object.assign(profile, structuredClone(update.$set));
        profile.gameRevision += update.$inc.gameRevision;
        return query(profile);
      },
      findOne: ({ userId }) => query(profiles.get(userId)),
    } };
    return { models, profiles, conflictCount: () => conflicts };
  }

  it("requires the appended ending before completing and granting the coin, archives, and final facts", async () => {
    const { models, profiles } = fixture();
    for (const entryId of chapter.entryIds.filter((id) => id !== 1048)) {
      await recordProgress(models, "reader", chapterId, entryId);
    }
    const profile = profiles.get("reader");
    const finalFacts = chapter.factIds.filter((id) => getStoryFact(id).completionOnly);
    const assertUnfinished = () => {
      expect(profile.chapterProgress[0].completedAt).to.equal(null);
      expect(profile.inventory).to.deep.equal([]);
      expect(collectionsFor(profile).items).to.deep.equal([]);
      expect(plotsFor(profile).categories.find(({ id }) => id === "chapters").entries).to.deep.equal([]);
      expect(profile.storyUnlocks.some(({ factId }) => finalFacts.includes(factId))).to.equal(false);
    };
    expect(profile.chapterProgress[0].furthestEntryId).to.equal(1047);
    await assert.rejects(() => completeChapter(models, "reader", chapterId), { status: 409 });
    await assert.rejects(() => claimChapterReward(models, "reader", chapterId), { status: 409 });
    assertUnfinished();
    expect((await recordProgress(models, "reader", chapterId, 1048)).awardedItems).to.equal(undefined);
    assertUnfinished();
    const completed = await completeChapter(models, "reader", chapterId);
    expect(completed.awardedItems).to.deep.equal([{ itemId: "ancient-coin", count: 1 }]);
    expect(completed.progress).to.include({ furthestEntryId: 1048 });
    expect(completed.progress.completedAt).to.be.instanceOf(Date);
    expect(collectionsFor(profile).items.map(({ id }) => id)).to.deep.equal(["photo-1"]);
    expect(plotsFor(profile).categories.find(({ id }) => id === "chapters").entries.map(({ id }) => id)).to.deep.equal([chapterId]);
    expect(profile.storyUnlocks.filter(({ factId }) => finalFacts.includes(factId)).map(({ factId }) => factId)).to.deep.equal(finalFacts);
    expect((await completeChapter(models, "reader", chapterId)).awardedItems).to.deep.equal([]);
    expect(profile.inventory[0].count).to.equal(1);
  });

  it("preserves completion and claimed rewards from the previous 1047 ending", async () => {
    const { models, profiles } = fixture();
    await ensurePlayerProfile(models, "returning");
    const profile = profiles.get("returning");
    const completedAt = new Date("2026-12-01T00:00:00Z");
    profile.chapterProgress.push({ chapterId, lastEntryId: 1047, furthestEntryId: 1047, completedAt });
    applyProfileUnlocks(profile, { characterIds: ["ivan", "ona"], factIds: chapter.factIds }, completedAt);
    applyItemReward(profile, `chapter-${chapterId}`, chapter.rewards, completedAt);
    const inventory = structuredClone(profile.inventory);
    const claims = structuredClone(profile.rewardClaims);
    expect(progressFor(profile, chapterId).completedAt).to.deep.equal(completedAt);
    expect(progressFor(profile, "the-white-bench").entryId).to.equal(null);
    const ending = await recordProgress(models, "returning", chapterId, 1048);
    expect(ending).to.deep.equal({ chapterId, entryId: 1048, furthestEntryId: 1048, completedAt });
    const repeated = await completeChapter(models, "returning", chapterId);
    expect(repeated).to.include({ alreadyCompleted: true });
    expect(repeated.awardedItems).to.deep.equal([]);
    expect(repeated.progress.completedAt).to.deep.equal(completedAt);
    expect(profile.inventory).to.deep.equal(inventory);
    expect(profile.rewardClaims).to.deep.equal(claims);
  });

  it("awards the specimen at the final page and honors earlier completion claims", async () => {
    const { models, profiles } = fixture();
    const bench = getChapter("the-white-bench");
    const ending = bench.entryIds.at(-1);
    const preceding = bench.entryIds.at(-2);
    const specimen = [{ itemId: "butterfly-specimen", count: 1 }];
    for (const alreadyAwarded of [false, true]) {
      const reader = String(alreadyAwarded);
      await ensurePlayerProfile(models, reader);
      const profile = profiles.get(reader);
      const completedAt = new Date("2026-12-14T00:00:00Z");
      profile.chapterProgress.push(
        { chapterId, lastEntryId: 1048, furthestEntryId: 1048, completedAt },
        { chapterId: bench.id, lastEntryId: preceding, furthestEntryId: alreadyAwarded ? ending : preceding,
          completedAt: alreadyAwarded ? completedAt : null },
      );
      if (alreadyAwarded) applyItemReward(profile, "chapter-the-white-bench", specimen, completedAt);
      expect((await recordProgress(models, reader, bench.id, preceding)).awardedItems).to.equal(undefined);
      const reached = await recordProgress(models, reader, bench.id, ending);
      expect(reached.awardedItems).to.deep.equal(alreadyAwarded ? undefined : specimen);
      expect(reached.completedAt).to.deep.equal(alreadyAwarded ? completedAt : null);
      expect((await recordProgress(models, reader, bench.id, ending)).awardedItems).to.equal(undefined);
      expect((await completeChapter(models, reader, bench.id)).awardedItems).to.deep.equal([]);
      expect(profile.inventory.map(({ itemId, count }) => ({ itemId, count }))).to.deep.equal(specimen);
    }
  });

  it("reports each newly encountered NPC once per account, including concurrent retries", async () => {
    const { models, profiles, conflictCount } = fixture();
    for (const user of ["first", "second"]) {
      expect((await recordProgress(models, user, chapterId, 1001)).unlockedCharacters).to.equal(undefined);
    }
    const results = await Promise.all([1, 2].map(() => recordProgress(models, "first", chapterId, 1002)));
    expect(results.flatMap((result) => result.unlockedCharacters || [])).to.deep.equal([getCharacterSummary("ivan")]);
    expect(conflictCount()).to.equal(1);
    const ivan = structuredClone(profiles.get("first").characterProgress.find(({ characterId }) => characterId === "ivan"));
    expect(ivan.relationshipTier).to.equal("reserved");
    expect((await recordProgress(models, "first", chapterId, 1003)).unlockedCharacters).to.deep.equal([getCharacterSummary("ona")]);
    for (const entryId of [1001, 1002, 1003]) {
      expect((await recordProgress(models, "first", chapterId, entryId)).unlockedCharacters).to.equal(undefined);
    }
    expect(profiles.get("first").characterProgress.find(({ characterId }) => characterId === "ivan")).to.deep.equal(ivan);
    expect(progressFor(profiles.get("first"), chapterId).unlockedCharacters).to.equal(undefined);
    expect((await recordProgress(models, "second", chapterId, 1002)).unlockedCharacters).to.deep.equal([getCharacterSummary("ivan")]);
  });

  it("reports catch-up unlocks at completion without repeating existing characters or changing relationships", async () => {
    const { models, profiles } = fixture();
    await recordProgress(models, "reader", chapterId, 1001);
    const profile = profiles.get("reader");
    const ivan = { characterId: "ivan", unlockedAt: new Date("2026-01-01T00:00:00Z"), relationshipTier: "more_open" };
    profile.characterProgress.push(ivan);
    profile.chapterProgress[0].furthestEntryId = chapter.entryIds.at(-1);
    const results = await Promise.all([1, 2].map(() => completeChapter(models, "reader", chapterId)));
    expect(results.flatMap((result) => result.unlockedCharacters || [])).to.deep.equal([getCharacterSummary("ona")]);
    expect(profile.characterProgress.find(({ characterId }) => characterId === "ivan")).to.deep.equal(ivan);
    expect((await completeChapter(models, "reader", chapterId)).unlockedCharacters).to.equal(undefined);
  });

  it("grants mid-story items atomically once per account, including concurrent retries", async () => {
    const { models, profiles, conflictCount } = fixture();
    for (const user of ["first", "second"]) {
      expect((await recordProgress(models, user, story.id, 9001)).awardedItems).to.equal(undefined);
    }
    const results = await Promise.all([1, 2].map(() => recordProgress(models, "first", story.id, 9003)));
    expect(results.map((result) => result.awardedItems?.length ?? 0).sort()).to.deep.equal([0, 1]);
    expect(conflictCount()).to.equal(1);
    const first = profiles.get("first");
    expect(first.inventory[0].count).to.equal(1);
    expect(first.rewardClaims).to.have.length(1);
    expect(first.chapterProgress[0].completedAt).to.equal(null);
    expect(collectionsFor(first).items).to.deep.equal([]);
    expect(plotsFor(first).categories.find(({ id }) => id === "chapters").entries).to.deep.equal([]);
    await recordProgress(models, "first", story.id, 9001);
    expect((await recordProgress(models, "first", story.id, 9003)).awardedItems).to.equal(undefined);
    expect(profiles.get("second").inventory).to.deep.equal([]);
    expect((await recordProgress(models, "second", story.id, 9003)).awardedItems).to.deep.equal([{ itemId: "ancient-coin", count: 1 }]);
    await recordProgress(models, "first", story.id, 9002);
    expect((await completeChapter(models, "first", story.id)).awardedItems).to.deep.equal([{ itemId: "ancient-coin", count: 1 }]);
    expect((await completeChapter(models, "first", story.id)).awardedItems).to.deep.equal([]);
    expect(profiles.get("first").inventory[0].count).to.equal(4);
  });

  it("catches up reached events in reading order and can preserve an existing reward claim", async () => {
    const { models, profiles } = fixture();
    await recordProgress(models, "reader", story.id, 9001);
    const profile = profiles.get("reader");
    profile.chapterProgress[0].furthestEntryId = 9002;
    const completed = await completeChapter(models, "reader", story.id);
    expect(completed.awardedItems.map(({ count }) => count)).to.deep.equal([1, 2, 1]);
    expect((await recordProgress(models, "reader", story.id, 9001)).awardedItems).to.equal(undefined);
    story.itemRewards = [{ entryId: 9001, itemId: "ancient-coin", rewardId: `chapter-${story.id}` }];
    expect((await recordProgress(models, "reader", story.id, 9002)).awardedItems).to.equal(undefined);
    expect(profile.inventory[0].count).to.equal(4);
  });

  it("rejects skipped nodes and invalid event configurations without changing the stored profile", async () => {
    const { models, profiles } = fixture();
    await recordProgress(models, "reader", story.id, 9001);
    const before = structuredClone(profiles.get("reader"));
    await assert.rejects(() => recordProgress(models, "reader", story.id, 9002), { status: 409 });
    for (const event of [
      { entryId: 9999, itemId: "ancient-coin" },
      { entryId: 9003, itemId: "unknown" },
      { entryId: 9003, itemId: "ancient-coin", count: 0 },
      { entryId: 9003, itemId: "ancient-coin", rewardId: "" },
    ]) {
      story.itemRewards = [event];
      await assert.rejects(() => recordProgress(models, "reader", story.id, 9003));
      expect(profiles.get("reader")).to.deep.equal(before);
    }
  });
});
