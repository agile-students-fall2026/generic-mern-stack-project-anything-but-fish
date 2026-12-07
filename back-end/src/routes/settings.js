"use strict";

const { Router } = require("express");
const { HttpError } = require("./auth");
const { gameBody } = require("./gameInput");
const { defaultSettings, labels, languages } = require("../data/settings");

function createSettingsRouter() {
  const router = Router();
  const volume = (value) => Number.isInteger(value) && value >= 0 && value <= 100;

  router.get("/", (_req, res) => {
    res.json({
      settings: res.locals.playerProfile.settings || defaultSettings,
      labels,
      languages,
    });
  });

  router.patch("/", gameBody(["soundVolume", "ambientVolume", "language"]), async (req, res) => {
    const { soundVolume, ambientVolume, language } = req.body;
    if (!volume(soundVolume) || !volume(ambientVolume)
      || !languages.some((option) => option.value === language)) {
      throw new HttpError(400, "Provide soundVolume and ambientVolume as integers from 0 to 100, and language as en or zh.");
    }

    const settings = { soundVolume, ambientVolume, language };
    const profile = await req.app.locals.models.PlayerProfile.findOneAndUpdate(
      { userId: req.user.id },
      { $set: { settings } },
      { returnDocument: "after", runValidators: true },
    ).lean();
    if (!profile) throw new HttpError(503, "Player settings are unavailable.");
    res.json({ settings: profile.settings, labels, languages });
  });

  return router;
}

module.exports = { createSettingsRouter };
