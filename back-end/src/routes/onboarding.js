"use strict";

const { Router, json } = require("express");
const { HttpError } = require("./auth");

const router = Router();
const guideFields = ["storyGuideSeen", "mainMenuGuideSeen", "collectionsGuideSeen"];
const guideState = (profile) => Object.fromEntries(guideFields.map((field) => [field, profile[field] === true]));

router.get("/", (_req, res) => {
  res.json(guideState(res.locals.playerProfile));
});

router.patch("/", (req, _res, next) => {
  if (!req.is("application/json")) throw new HttpError(415, "Send requests as application/json.");
  next();
}, json({ limit: "4kb" }), async (req, res) => {
  const fields = Object.keys(req.body || {});
  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body) || !fields.length
    || fields.some((field) => !guideFields.includes(field) || req.body[field] !== true)) {
    throw new HttpError(400, "Provide storyGuideSeen, mainMenuGuideSeen or collectionsGuideSeen set to true.");
  }
  let profile = res.locals.playerProfile;
  const updates = Object.fromEntries(fields.filter((field) => profile[field] !== true).map((field) => [field, true]));
  if (Object.keys(updates).length) {
    profile = await req.app.locals.models.PlayerProfile.findOneAndUpdate(
      { userId: req.user.id },
      { $set: updates },
      { returnDocument: "after", runValidators: true, timestamps: false },
    ).lean();
    if (!profile) throw new HttpError(503, "Player guide preferences are unavailable.");
  }
  res.json(guideState(profile));
});

module.exports = router;
