"use strict";

const { Router } = require("express");
const { chapters, getChapter } = require("../data/chapters");
const { updatePlayerProfile } = require("../services/playerProfiles");
const { HttpError } = require("./auth");
const { gameBody } = require("./gameInput");

const router = Router();
const slotIds = ["slot-1", "slot-2", "slot-3"];

function validSlot(req, _res, next) {
  if (!slotIds.includes(req.params.id)) throw new HttpError(404, "Save slot not found.");
  next();
}

function slotsFor(profile) {
  return slotIds.map((id) => {
    const stored = (profile.saveSlots || []).find((slot) => slot.id === id);
    const chapter = stored && getChapter(stored.chapterId);
    const pageIndex = chapter?.entryIds.indexOf(stored.entryId) ?? -1;
    return {
      id,
      save: stored && chapter && pageIndex >= 0 ? {
        chapterTitle: chapter.title,
        page: pageIndex + 1,
        savedAt: new Date(stored.savedAt).toISOString(),
      } : null,
    };
  });
}

router.get("/", (req, res) => {
  res.json({ slots: slotsFor(res.locals.playerProfile) });
});

router.put("/:id", validSlot, ...gameBody(["chapterTitle", "page"]), async (req, res) => {
  const { chapterTitle, page } = req.body;
  if (typeof chapterTitle !== "string" || chapterTitle.length > 120 ||
      !Number.isSafeInteger(page) || page < 1) {
    throw new HttpError(400, "Provide a chapter title and a positive integer page.");
  }
  const chapter = chapters.find((item) => item.title === chapterTitle);
  if (!chapter || page > chapter.entryIds.length) {
    throw new HttpError(400, "Choose a page from an available chapter.");
  }
  const entryId = chapter.entryIds[page - 1];
  const { profile } = await updatePlayerProfile(req.app.locals.models, req.user.id, (draft) => {
    const progress = draft.chapterProgress.find((item) => item.chapterId === chapter.id);
    if (!progress || chapter.entryIds.indexOf(progress.furthestEntryId) < page - 1) {
      throw new HttpError(403, "Read this page before saving it.");
    }
    const current = draft.saveSlots.find((slot) => slot.id === req.params.id);
    const save = { id: req.params.id, chapterId: chapter.id, entryId, savedAt: new Date() };
    if (current) Object.assign(current, save);
    else draft.saveSlots.push(save);
  });
  res.json({ slots: slotsFor(profile) });
});

router.post("/:id/load", validSlot, (req, res) => {
  const slot = (res.locals.playerProfile.saveSlots || []).find((entry) => entry.id === req.params.id);
  if (!slot) throw new HttpError(409, "This save slot is empty.");
  const chapter = getChapter(slot.chapterId);
  const pageIndex = chapter?.entryIds.indexOf(slot.entryId) ?? -1;
  if (!chapter || pageIndex < 0) throw new HttpError(409, "This saved story entry is unavailable.");
  const progress = (res.locals.playerProfile.chapterProgress || [])
    .find((entry) => entry.chapterId === chapter.id);
  if (!progress || chapter.entryIds.indexOf(progress.furthestEntryId) < pageIndex) {
    throw new HttpError(403, "This saved page is not unlocked for your account.");
  }
  res.json({ page: pageIndex + 1, chapterTitle: chapter.title });
});

module.exports = router;
