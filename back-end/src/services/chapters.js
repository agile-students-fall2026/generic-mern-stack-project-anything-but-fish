"use strict";

const { chapters, getChapter } = require("../data/chapters");
const { getStoryFact } = require("../data/storyFacts");
const { HttpError } = require("../routes/auth");
const {
  updatePlayerProfile,
  applyProfileUnlocks,
  getUnlockedFactIds,
  listUnlockedCharacters,
} = require("./playerProfiles");
const { applyItemReward, inventoryFor } = require("./inventory");

function requireChapter(chapterId) {
  const chapter = getChapter(chapterId);
  if (!chapter) throw new HttpError(404, "Chapter not found.");
  return chapter;
}

function chapterIsUnlocked(profile, chapter) {
  return !chapter.prerequisiteId || (profile.chapterProgress || []).some(
    (entry) => entry.chapterId === chapter.prerequisiteId && entry.completedAt,
  );
}

function requireChapterAccess(profile, chapter) {
  if (!chapterIsUnlocked(profile, chapter)) {
    const prerequisite = getChapter(chapter.prerequisiteId);
    throw new HttpError(403, `Complete ${prerequisite.title} to unlock this chapter.`);
  }
}

function entryIndex(chapter, entryId) {
  if (!Number.isSafeInteger(entryId))
    throw new HttpError(400, "Provide a numeric story entry ID.");
  const index = chapter.entryIds.indexOf(entryId);
  if (index < 0)
    throw new HttpError(
      400,
      "This story entry does not belong to the chapter.",
    );
  return index;
}

function progressFor(profile, chapterId) {
  requireChapterAccess(profile, requireChapter(chapterId));
  const entry = (profile.chapterProgress || []).find(
    (item) => item.chapterId === chapterId,
  );
  return {
    chapterId,
    entryId: entry?.lastEntryId ?? null,
    furthestEntryId: entry?.furthestEntryId ?? null,
    completedAt: entry?.completedAt ?? null,
  };
}

function chapterMenuFor(profile) {
  const unlocked = chapters.filter((chapter) => chapterIsUnlocked(profile, chapter));
  const summaries = unlocked.map((chapter) => {
    const { chapterId, ...progress } = progressFor(profile, chapter.id);
    return { id: chapterId, title: chapter.title, ...progress };
  });

  // Resume only from an unlocked chapter and a previously reached entry.
  const resume = summaries.find((chapter) => chapter.id === profile.resumeChapterId);

  if (resume) {
    const { entryIds } = getChapter(resume.id);
    const lastIndex = entryIds.indexOf(resume.entryId);
    const furthestIndex = entryIds.indexOf(resume.furthestEntryId);

    if (lastIndex >= 0 && lastIndex <= furthestIndex) {
      return {
        chapters: summaries,
        continue: {
          chapterId: resume.id,
          entryId: resume.entryId,
        },
      };
    }
  }

  // Older profiles may not have a saved reading position.
  const latest = summaries.at(-1);
  const { entryIds } = unlocked.at(-1);

  return {
    chapters: summaries,
    continue: {
      chapterId: latest.id,
      entryId: entryIds.includes(latest.furthestEntryId)
        ? latest.furthestEntryId
        : entryIds[0],
    },
  };
}

function applyChapterUnlocks(profile, chapter, reachedIndex, complete = false) {
  const previousCharacterIds = new Set((profile.characterProgress || []).map((entry) => entry.characterId));
  const characterIds = chapter.characterUnlocks
    .filter((event) => {
      const index = chapter.entryIds.indexOf(event.entryId);
      return index >= 0 && index <= reachedIndex;
    })
    .map((event) => event.characterId);
  const factIds = chapter.factIds.filter((factId) => {
    const fact = getStoryFact(factId);
    if (!fact || fact.chapterId !== chapter.id) return false;
    if (fact.completionOnly) return complete;
    const index = chapter.entryIds.indexOf(fact.unlockEntryId);
    return index >= 0 && index <= reachedIndex;
  });
  applyProfileUnlocks(profile, { characterIds, factIds });
  return listUnlockedCharacters(profile)
    .filter(({ name }) => !previousCharacterIds.has(name))
    .map(({ name, displayName }) => ({ name, displayName }));
}

function applyEntryRewards(profile, chapter, reachedIndex) {
  const events = (chapter.itemRewards || []).map((event) => {
    const index = chapter.entryIds.indexOf(event.entryId);
    const rewardId = event.rewardId ?? `entry-${chapter.id}-${event.entryId}-${event.itemId}`;
    if (index < 0 || typeof rewardId !== "string" || !rewardId.trim() || rewardId.length > 120) {
      throw new Error("Invalid story item reward configuration.");
    }
    return { ...event, index, rewardId };
  });
  return events.filter(({ index }) => index <= reachedIndex)
    .sort((a, b) => a.index - b.index)
    .flatMap(({ rewardId, itemId, count = 1 }) => applyItemReward(profile, rewardId, [{ itemId, count }]));
}

async function recordProgress(models, userId, chapterId, entryId) {
  const chapter = requireChapter(chapterId);
  const index = entryIndex(chapter, entryId);
  const { profile, result } = await updatePlayerProfile(models, userId, (draft) => {
    requireChapterAccess(draft, chapter);
    let progress = draft.chapterProgress.find(
      (entry) => entry.chapterId === chapterId,
    );
    const previousIndex = progress
      ? chapter.entryIds.indexOf(progress.furthestEntryId)
      : -1;
    if (index > previousIndex + 1)
      throw new HttpError(
        409,
        "Continue from your saved progress before opening this part of the story.",
      );
    if (!progress) {
      progress = {
        chapterId,
        lastEntryId: entryId,
        furthestEntryId: entryId,
        completedAt: null,
      };
      draft.chapterProgress.push(progress);
    } else {
      progress.lastEntryId = entryId;
      if (index > previousIndex) progress.furthestEntryId = entryId;
    }

    draft.resumeChapterId = chapterId;

    const unlockedCharacters = applyChapterUnlocks(
      draft,
      chapter,
      Math.max(previousIndex, index),
      Boolean(progress.completedAt),
    );
    const awardedItems = applyEntryRewards(draft, chapter, Math.max(previousIndex, index));
    return {
      ...(awardedItems.length ? { awardedItems } : {}),
      ...(unlockedCharacters.length ? { unlockedCharacters } : {}),
    };
  });
  return { ...progressFor(profile, chapterId), ...result };
}

async function completeChapter(models, userId, chapterId) {
  const chapter = requireChapter(chapterId);
  const { profile, result } = await updatePlayerProfile(
    models,
    userId,
    (draft) => {
      requireChapterAccess(draft, chapter);
      const progress = draft.chapterProgress.find(
        (entry) => entry.chapterId === chapterId,
      );
      if (!progress || progress.furthestEntryId !== chapter.entryIds.at(-1)) {
        throw new HttpError(
          409,
          "Reach the end of this chapter before completing it.",
        );
      }
      const alreadyCompleted = Boolean(progress.completedAt);
      progress.completedAt ||= new Date();

      // First-time completion allows Continue to open the next chapter.
      if (!alreadyCompleted && chapters.some((item) => item.prerequisiteId === chapterId)) {
        draft.resumeChapterId = null;
      }

      const unlockedCharacters = applyChapterUnlocks(draft, chapter, chapter.entryIds.length - 1, true);
      const awardedItems = [
        ...applyEntryRewards(draft, chapter, chapter.entryIds.length - 1),
        ...(chapter.rewards.length ? applyItemReward(draft, `chapter-${chapterId}`, chapter.rewards) : []),
      ];
      return { alreadyCompleted, awardedItems, ...(unlockedCharacters.length ? { unlockedCharacters } : {}) };
    },
  );
  return { progress: progressFor(profile, chapterId), ...result };
}

async function unlockReachedEntry(models, userId, chapterId, entryId) {
  const chapter = requireChapter(chapterId);
  const index = entryIndex(chapter, entryId);
  const { profile } = await updatePlayerProfile(models, userId, (draft) => {
    requireChapterAccess(draft, chapter);
    const progress = draft.chapterProgress.find(
      (entry) => entry.chapterId === chapterId,
    );
    if (
      !progress ||
      index > chapter.entryIds.indexOf(progress.furthestEntryId)
    ) {
      throw new HttpError(
        409,
        "Read this part of the story before unlocking its discoveries.",
      );
    }
    applyChapterUnlocks(draft, chapter, index, Boolean(progress.completedAt));
  });
  return {
    unlockedCharacterIds: listUnlockedCharacters(profile).map(
      (entry) => entry.name,
    ),
    unlockedFactIds: getUnlockedFactIds(profile),
  };
}

async function claimChapterReward(models, userId, chapterId) {
  const chapter = requireChapter(chapterId);
  const { profile, result: awardedItems } = await updatePlayerProfile(
    models,
    userId,
    (draft) => {
      requireChapterAccess(draft, chapter);
      if (
        !draft.chapterProgress.some(
          (entry) => entry.chapterId === chapterId && entry.completedAt,
        )
      ) {
        throw new HttpError(
          409,
          "Complete this chapter before collecting its reward.",
        );
      }
      return chapter.rewards.length
        ? applyItemReward(draft, `chapter-${chapterId}`, chapter.rewards)
        : [];
    },
  );
  return { ...inventoryFor(profile), awardedItems };
}

module.exports = {
  chapterMenuFor,
  progressFor,
  recordProgress,
  completeChapter,
  unlockReachedEntry,
  claimChapterReward,
};
