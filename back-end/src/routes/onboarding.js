"use strict";

const { Router } = require("express");
const { HttpError } = require("./auth");
const { gameBody } = require("./gameInput");

const router = Router();

router.get("/", (_req, res) => {
  res.json({ storyGuideSeen: res.locals.playerProfile.storyGuideSeen === true });
});

router.patch("/", gameBody(["storyGuideSeen"]), async (req, res) => {
  if (req.body.storyGuideSeen !== true) throw new HttpError(400, "Set storyGuideSeen to true.");
  if (res.locals.playerProfile.storyGuideSeen !== true) {
    const profile = await req.app.locals.models.PlayerProfile.findOneAndUpdate(
      { userId: req.user.id },
      { $set: { storyGuideSeen: true } },
      { returnDocument: "after", runValidators: true, timestamps: false },
    ).lean();
    if (!profile) throw new HttpError(503, "Player guide preferences are unavailable.");
  }
  res.json({ storyGuideSeen: true });
});

module.exports = router;
