"use strict";

const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { getCharacterProfile } = require("../../characters");
const { generateChatReply } = require("../services/openaiChat");
const { getUnlockedChatContext } = require("../services/playerProfiles");

const router = express.Router();
const pending = new Set();

const MAX_MESSAGES = 12;
const GUEST_HISTORY_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_MESSAGE_LENGTH = 2000;

const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { detail: "Too many chat messages. Please try again shortly." },
});

router.use(express.json({ limit: "8kb" }));

function identifyPlayer(req, res, next) {
  const playerId = res.locals.chatPlayerId;

  if (!playerId || !res.locals.playerProfile) {
    return res.status(401).json({ detail: "A player session is required to chat." });
  }

  res.locals.chatPlayerId = playerId;
  next();
}

function validateSelection(req, res, next) {
  if (!getCharacterProfile(req.params.characterId)) {
    return res.status(404).json({ detail: "Character not found." });
  }

  const context = getUnlockedChatContext(
    res.locals.playerProfile,
    req.params.characterId
  );

  if (!context) {
    return res.status(403).json({ detail: "This character has not been unlocked yet." });
  }

  res.locals.chatContext = context;
  next();
}

function requireChatStorage(req, res, next) {
  const ChatConversation = req.app.locals.models?.ChatConversation;
  if (!ChatConversation || ChatConversation.db.readyState !== 1) {
    return res.status(503).json({ detail: "Chat history is unavailable. Check the server's database configuration." });
  }

  res.locals.ChatConversation = ChatConversation;
  next();
}

function conversationKey(req, res) {
  return {
    ownerKey: res.locals.chatPlayerId,
    characterId: req.params.characterId,
  };
}

function visibleHistory(saved) {
  return saved && (!saved.expiresAt || new Date(saved.expiresAt) > new Date())
    ? saved.messages.map(({ role, content }) => ({ role, content }))
    : [];
}

function conflict() {
  const error = new Error("The conversation changed. Please try again.");
  error.status = 409;
  return error;
}

router.get("/:characterId", identifyPlayer, validateSelection, requireChatStorage, async (req, res) => {
  const saved = await res.locals.ChatConversation.findOne(conversationKey(req, res)).lean();
  res.json({ messages: visibleHistory(saved) });
});

router.post(
  "/:characterId",
  identifyPlayer,
  validateSelection,
  requireChatStorage,
  chatLimiter,
  async (req, res) => {
    const validBody = req.body && typeof req.body === "object" && !Array.isArray(req.body)
      && Object.keys(req.body).length === 1 && Object.hasOwn(req.body, "message");
    const message = validBody && typeof req.body.message === "string"
      ? req.body.message.trim()
      : "";

    if (!message || message.length > MAX_MESSAGE_LENGTH) {
      return res.status(400).json({ detail: "Enter a message between 1 and 2000 characters." });
    }

    const key = conversationKey(req, res);
    const pendingKey = JSON.stringify([key.ownerKey, key.characterId]);
    if (pending.has(pendingKey)) {
      return res.status(409).json({ detail: "Wait for the previous reply." });
    }

    pending.add(pendingKey);
    try {
      const ChatConversation = res.locals.ChatConversation;
      const saved = await ChatConversation.findOne(key).lean();
      const history = visibleHistory(saved);
      const generateReply = req.app.locals.generateChatReply ?? generateChatReply;
      const reply = await generateReply({
        characterId: key.characterId,
        message,
        history,
        trustedContext: res.locals.chatContext,
      });

      if (typeof reply !== "string" || !reply.trim()) {
        const error = new Error("The chat server returned an invalid reply.");
        error.status = 502;
        throw error;
      }

      const answer = reply.trim();
      const changes = {
        messages: [
          ...history,
          { role: "user", content: message },
          { role: "assistant", content: answer },
        ].slice(-MAX_MESSAGES),
        ...(key.ownerKey.startsWith("guest:")
          ? { expiresAt: new Date(Date.now() + GUEST_HISTORY_TTL_MS) }
          : {}),
      };

      if (saved) {
        const updated = await ChatConversation.findOneAndUpdate(
          { _id: saved._id, revision: saved.revision },
          { $set: changes, $inc: { revision: 1 } },
          { returnDocument: "after", runValidators: true },
        );
        if (!updated) throw conflict();
      } else {
        await ChatConversation.create({ ...key, ...changes, revision: 1 });
      }

      res.json({ reply: answer });
    } catch (error) {
      const status = error.code === 11000 ? 409
        : [400, 404, 409, 502, 503].includes(error.status) ? error.status : 500;
      res.status(status).json({
        detail: status === 409
          ? "The conversation changed. Please try again."
          : status === 500
            ? "Chat is temporarily unavailable. Please try again."
            : error.message,
      });
    } finally {
      pending.delete(pendingKey);
    }
  }
);

module.exports = router;
