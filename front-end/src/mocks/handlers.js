import { http, HttpResponse } from "msw/http";
import { delay } from "msw/utils/delay";
import { chapterPreview, chapterCharacters, chapterCollection, initialChapterProgress } from "./fixtures/chapter.js";
import { inventoryPreview } from "./fixtures/inventory.js";
import { saveSlotsPreview } from "./fixtures/saves.js";

const exactFields = (data, fields) => data && typeof data === "object" && !Array.isArray(data)
  && Object.keys(data).length === fields.length && fields.every((field) => Object.hasOwn(data, field));

export function createGameHandlers({ baseUrl = "/api", scenario = "demo", delayMs = 250, mockProgress = false } = {}) {
  if (typeof baseUrl !== "string" || !baseUrl.trim()) {
    throw new Error("Game mock baseUrl must be a nonempty string.");
  }
  if (!["demo", "empty", "error"].includes(scenario)) {
    throw new Error("Game mock scenario must be demo, empty, or error.");
  }
  if (!Number.isInteger(delayMs) || delayMs < 0 || delayMs > 60000) {
    throw new Error("Game mock delayMs must be an integer between 0 and 60000.");
  }
  const apiBase = baseUrl.replace(/\/+$/, "");
  const followUp = {
    id: "the-white-bench",
    title: "The White Bench",
    entryIds: [
      2001, 2041, 2002, 2003, 2042, 2004, 2043, 2005, 2006, 2007,
      2044, 2008, 2045, 2009, 2046, 2010, 2011, 2047, 2012, 2013,
      2014, 2048, 2015, 2049, 2016, 2050, 2017, 2018, 2051, 2019,
      2052, 2020, 2021, 2053, 2022, 2054, 2023, 2024, 2055, 2025,
      2056, 2026, 2057, 2027, 2058, 2028, 2029, 2059, 2030, 2031,
      2060, 2032, 2061, 2033, 2034, 2062, 2035, 2063, 2036, 2064,
      2037, 2038, 2065, 2039, 2040, 2066,
    ],
    characterUnlocks: [],
  };
  const chapters = [chapterPreview, followUp];
  const chapterProgress = new Map(chapters.map(({ id }) => [id, { ...initialChapterProgress, chapterId: id }]));
  const firstProgress = chapterProgress.get(chapterPreview.id);
  const withChapter = (handler) => respond((info) => {
    const chapter = chapters.find(({ id }) => id === info.params.chapterId);
    if (!chapter) return fail("Chapter not found.", 404);
    if (chapter === followUp && !firstProgress.completedAt) {
      return fail(`Complete ${chapterPreview.title} to unlock this chapter.`, 403);
    }
    return handler(info, chapter, chapterProgress.get(chapter.id));
  });
  const unlockedCharacters = new Set(scenario === "empty" ? [] : ["cislo"]);
  const inventoryItems = [];
  function awardItem(itemId) {
    if (inventoryItems.some(({ id }) => id === itemId)) return [];
    const reward = inventoryPreview.items.find(({ id }) => id === itemId);
    inventoryItems.push({ ...reward });
    return [{ itemId, count: reward.count }];
  }
  const slots = structuredClone(saveSlotsPreview).map((slot) => scenario === "empty" ? { ...slot, save: null } : slot);
  const headers = { "Cache-Control": "no-store", "X-Mock-Data": "shared-preview" };
  const fail = (detail, status) => HttpResponse.json({ detail }, { status, headers });
  const respond = (getData) => async (info) => {
    if (delayMs > 0) await delay(delayMs);
    if (scenario === "error") {
      return HttpResponse.json(
        { detail: "The game preview is unavailable in the error scenario." },
        { status: 503, headers },
      );
    }
    const data = await getData(info);
    return data instanceof Response ? data : HttpResponse.json(data, { headers });
  };

  const characterList = () => chapterCharacters.filter((character) => unlockedCharacters.has(character.name));
  const plots = () => ({ categories: [
    { id: "characters", title: "Characters", entries: characterList().map((character) => ({
      id: character.name, title: character.displayName, total: 1, collected: 1, description: [character.description],
    })) },
    { id: "chapters", title: "Chapters", entries: chapters
      .filter(({ id }) => chapterProgress.get(id).completedAt)
      .map(({ id, title }) => ({ id, title, total: 1, collected: 1, description: [] })) },
    { id: "objects", title: "Objects", entries: inventoryItems.map((item) => ({
      id: item.id, title: item.name, total: 1, collected: 1, description: [item.description],
    })) },
  ] });

  // Preview requests are intercepted only in the standalone demo.
  return [
    ...(mockProgress ? [
      http.get(`${apiBase}/game/plots`, respond(plots)),
      http.get(`${apiBase}/game/characters`, respond(() => ({
        characters: characterList().map(({ name, displayName }) => ({ name, displayName })),
      }))),
      http.get(`${apiBase}/game/collections`, respond(() => ({ items: firstProgress.completedAt ? [chapterCollection] : [] }))),
      http.get(`${apiBase}/game/inventory`, respond(() => ({ capacity: inventoryPreview.capacity, items: inventoryItems }))),
      http.get(`${apiBase}/game/chapters/:chapterId/progress`, withChapter((_info, _chapter, progress) => ({ ...progress }))),
      http.post(`${apiBase}/game/chapters/:chapterId/progress`, withChapter(async ({ request }, chapter, progress) => {
        const data = await request.json().catch(() => null);
        if (!exactFields(data, ["entryId"]) || !Number.isSafeInteger(data.entryId)) {
          return fail("Provide a numeric entryId.", 400);
        }
        const index = chapter.entryIds.indexOf(data.entryId);
        if (index === -1) return fail("Story entry not found.", 400);
        const furthestIndex = chapter.entryIds.indexOf(progress.furthestEntryId);
        if (index > furthestIndex + 1) return fail("Continue from your saved progress before skipping ahead.", 409);
        progress.entryId = data.entryId;
        if (index > furthestIndex) progress.furthestEntryId = data.entryId;
        for (const unlock of chapter.characterUnlocks) {
          if (unlock.entryId === data.entryId) unlockedCharacters.add(unlock.characterId);
        }
        const awardedItems = chapter === followUp && progress.furthestEntryId === followUp.entryIds.at(-1)
          ? awardItem("butterfly-specimen") : [];
        return { ...progress, ...(awardedItems.length ? { awardedItems } : {}) };
      })),
      http.post(`${apiBase}/game/chapters/:chapterId/complete`, withChapter(async ({ request }, chapter, progress) => {
        const data = await request.json().catch(() => null);
        if (!exactFields(data, [])) return fail("Send an empty JSON object to complete the chapter.", 400);
        if (progress.furthestEntryId !== chapter.entryIds.at(-1)) {
          return fail("Read to the end of the chapter first.", 409);
        }
        const alreadyCompleted = Boolean(progress.completedAt);
        if (!alreadyCompleted) {
          progress.completedAt = new Date().toISOString();
          for (const unlock of chapter.characterUnlocks) unlockedCharacters.add(unlock.characterId);
        }
        return {
          progress: { ...progress }, alreadyCompleted,
          awardedItems: chapter === chapterPreview ? awardItem("ancient-coin") : awardItem("butterfly-specimen"),
        };
      })),
      http.get(`${apiBase}/game/saves`, respond(() => ({ slots }))),
      http.put(`${apiBase}/game/saves/:id`, respond(async ({ request, params }) => {
        const slot = slots.find((entry) => entry.id === params.id);
        if (!slot) return fail("Save slot not found.", 404);
        const data = await request.json().catch(() => null);
        if (!exactFields(data, ["chapterTitle", "page"])
          || typeof data.chapterTitle !== "string" || !data.chapterTitle.trim()
          || !Number.isSafeInteger(data.page) || data.page < 1) {
          return fail("Provide a chapter title and a positive integer page.", 400);
        }
        slot.save = { chapterTitle: data.chapterTitle.trim(), page: data.page, savedAt: new Date().toISOString() };
        return { slots };
      })),
      http.post(`${apiBase}/game/saves/:id/load`, respond(({ params }) => {
        const slot = slots.find((entry) => entry.id === params.id);
        if (!slot) return fail("Save slot not found.", 404);
        if (!slot.save) return fail("This save slot is empty.", 409);
        return { page: slot.save.page, chapterTitle: slot.save.chapterTitle };
      })),
    ] : []),
  ];
}
