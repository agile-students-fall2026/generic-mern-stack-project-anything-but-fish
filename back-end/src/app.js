"use strict";

const { createHmac, randomBytes } = require("node:crypto");
const express = require("express");
const cookieParser = require("cookie-parser");
const cors = require("cors");
const helmet = require("helmet");
const { readConfig } = require("./config");
const { createAuthRouter, readAccount, HttpError } = require("./routes/auth");
const collectionsRouter = require("./routes/collections");
const charactersRouter = require("./routes/characters");
const inventoryRouter = require("./routes/inventory");
const chaptersRouter = require("./routes/chapters");
const unlocksRouter = require("./routes/unlocks");
const plotsRouter = require("./routes/plots");
const chatRouter = require("./routes/chat");
const savesRouter = require("./routes/saves");
const onboardingRouter = require("./routes/onboarding");
const { createSettingsRouter } = require("./routes/settings");
const { defaultSettings, labels, languages } = require("./data/settings");
const { ensurePlayerProfile } = require("./services/playerProfiles");

const GUEST_COOKIE_NAME = "abf_chat_guest";
const GUEST_COOKIE_SECRET = randomBytes(32).toString("hex");
const GUEST_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function createApp({ config = readConfig({}, { requireDatabase: false }), models, logger = console, generateChatReply } = {}) {
  const app = express();
  app.locals.generateChatReply = generateChatReply;
  app.locals.models = models;
  const frontendOrigins = config.frontendOrigins ?? [config.frontendOrigin];
  const guestCookieSecret = config.jwtSecret
    ? createHmac("sha256", config.jwtSecret).update("abf-chat-guest").digest("hex")
    : GUEST_COOKIE_SECRET;

  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxy);
  app.use(helmet());
  app.use(cors({
    origin: frontendOrigins,
    credentials: true,
    methods: ["GET", "POST", "PATCH", "PUT"],
    allowedHeaders: ["Content-Type", "Accept"],
  }));
  app.use(cookieParser(guestCookieSecret));
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (req.get("origin") && !frontendOrigins.includes(req.get("origin"))) {
      return next(new HttpError(403, "This request origin is not allowed."));
    }
    next();
  });

  app.get("/api/health", (_req, res) => {
    if (!models) return res.json({ status: "ok", authentication: "unavailable" });
    const ready = models.User.db.readyState === 1;
    res.status(ready ? 200 : 503).json({ status: ready ? "ok" : "unavailable" });
  });

  if (models) {
    app.use("/api/auth", createAuthRouter({ config, models }));
  } else {
    app.use("/api/auth", (_req, res) => {
      res.status(503).json({ detail: "Authentication is not configured. Set MONGODB_URI and JWT_SECRET on the server." });
    });
  }

  async function loadPlayerProfile(req, readOnly = false) {
    if (!models?.PlayerProfile || models.PlayerProfile.db.readyState !== 1) {
      throw new HttpError(503, "Player progress is unavailable. Check the server's database configuration.");
    }
    const user = await readAccount(req, { config, models });
    if (!user) throw new HttpError(401, "Please log in to access your game progress.");
    req.user = { id: user.id };
    if (readOnly) {
      return await models.PlayerProfile.findOne({ userId: user._id }).lean()
        || { chapterProgress: [], inventory: [] };
    }
    return ensurePlayerProfile(models, user._id);
  }

  async function requirePlayerProfile(req, res, next) {
    res.locals.playerProfile = await loadPlayerProfile(req);
    next();
  }

  async function readPlayerProfile(req, res, next) {
    // Browsing chapters and inventory must not create a new player's profile.
    res.locals.playerProfile = await loadPlayerProfile(req, req.method === "GET" || req.method === "HEAD");
    next();
  }

  async function resolveChatPlayer(req, res, next) {
    if (models) {
      if (!models.PlayerProfile || models.PlayerProfile.db.readyState !== 1) {
        throw new HttpError(503, "Player progress is unavailable. Check the server's database configuration.");
      }
      const user = await readAccount(req, { config, models });
      if (user) {
        req.user = { id: user.id };
        res.locals.playerProfile = await ensurePlayerProfile(models, user._id);
        res.locals.chatPlayerId = `user:${user.id}`;
        return next();
      }
    }

    let guestId = req.signedCookies?.[GUEST_COOKIE_NAME];
    if (typeof guestId !== "string" || !/^[a-f0-9]{64}$/.test(guestId)) {
      guestId = randomBytes(32).toString("hex");
      res.cookie(GUEST_COOKIE_NAME, guestId, {
        signed: true,
        httpOnly: true,
        secure: config.secureCookies,
        sameSite: config.sameSite,
        path: "/api/game",
        maxAge: GUEST_COOKIE_MAX_AGE_MS,
      });
    }

    res.locals.chatPlayerId = `guest:${guestId}`;
    res.locals.playerProfile = {
      characterProgress: [
        { characterId: "cislo", relationshipTier: "reserved", unlockedAt: null },
      ],
      storyUnlocks: [],
    };
    next();
  }

  app.use("/api/game/characters", resolveChatPlayer, charactersRouter);
  app.use("/api/game/collections", requirePlayerProfile, collectionsRouter);
  app.use("/api/game/plots", requirePlayerProfile, plotsRouter);
  app.use("/api/game/chapters", readPlayerProfile, chaptersRouter);
  app.use("/api/game/unlocks", requirePlayerProfile, unlocksRouter);
  app.use("/api/game/inventory", readPlayerProfile, inventoryRouter);
  app.use("/api/game/chat", resolveChatPlayer, chatRouter);
  app.get("/api/game/settings/defaults", (_req, res) => {
    res.json({ settings: defaultSettings, labels, languages });
  });
  app.use("/api/game/settings", requirePlayerProfile, createSettingsRouter());
  app.use("/api/game/saves", requirePlayerProfile, savesRouter);
  app.use("/api/game/onboarding", requirePlayerProfile, onboardingRouter);

  app.use((_req, res) => res.status(404).json({ detail: "Not found" }));
  app.use((error, _req, res, _next) => {
    if (error instanceof HttpError) return res.status(error.status).json({ detail: error.message });
    if (error.type === "entity.parse.failed") return res.status(400).json({ detail: "Send a valid JSON object." });
    if (error.type === "entity.too.large") return res.status(413).json({ detail: "The request is too large." });
    logger.error("API request failed.", { name: error.name });
    res.status(500).json({ detail: "The server could not complete your request. Please try again." });
  });
  return app;
}

module.exports = createApp();
module.exports.createApp = createApp;
