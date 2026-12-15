"use strict";

const mongoose = require("mongoose");
const { characters } = require("../characters/profiles");
const { inventoryCapacity, itemCatalog } = require("./data/items");
const { chapters } = require("./data/chapters");
const { defaultSettings, languages } = require("./data/settings");
const { securityQuestionIds } = require("./data/securityQuestions");

function createModels(connection) {
  const { Schema } = mongoose;
  // Retired placeholder records remain valid without counting as new story progress.
  const storedChapterIds = [...chapters.map((chapter) => chapter.id), "the-quiet-shore"];
  const securityAnswerSchema = new Schema({
    questionId: { type: String, required: true, enum: securityQuestionIds },
    // Answers are hashed like passwords: they unlock a password reset.
    answerHash: { type: String, required: true },
  }, { _id: false });

  const userSchema = new Schema({
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254, unique: true },
    passwordHash: { type: String, required: true, select: false },
    authVersion: { type: Number, default: 0, select: false },
    securityAnswers: {
      type: [securityAnswerSchema],
      default: undefined,
      select: false,
      validate: {
        validator: (answers) => answers.length === securityQuestionIds.length
          && new Set(answers.map((answer) => answer.questionId)).size === answers.length,
        message: "Answer every security question exactly once.",
      },
    },
    securityRecovery: {
      type: new Schema({
        failedAttempts: { type: Number, default: 0, min: 0 },
        lockedUntil: { type: Date, default: null },
      }, { _id: false }),
      default: () => ({}),
      select: false,
    },
  }, { timestamps: true, versionKey: false });

  const sessionSchema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true, expires: 0 },
  }, { timestamps: { createdAt: true, updatedAt: false }, versionKey: false });

  const resetSchema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true, expires: 0 },
  }, { timestamps: true, versionKey: false });

  const characterProgressSchema = new Schema({
    characterId: { type: String, required: true, enum: Object.keys(characters) },
    unlockedAt: { type: Date, required: true },
    relationshipTier: { type: String, enum: ["reserved", "more_open"], default: "reserved", required: true },
  }, { _id: false });

  const storyUnlockSchema = new Schema({
    factId: { type: String, required: true, match: /^[a-zA-Z0-9_-]+$/, maxlength: 120 },
    unlockedAt: { type: Date, required: true },
  }, { _id: false });

  const inventoryItemSchema = new Schema({
    itemId: { type: String, required: true, enum: itemCatalog.map((item) => item.id) },
    count: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    acquiredAt: { type: Date, required: true, default: Date.now },
  }, { _id: false });

  const chapterProgressSchema = new Schema({
    chapterId: { type: String, required: true, enum: storedChapterIds },
    lastEntryId: { type: Number, required: true, validate: Number.isSafeInteger },
    furthestEntryId: { type: Number, required: true, validate: Number.isSafeInteger },
    completedAt: { type: Date, default: null },
  }, { _id: false });

  const rewardClaimSchema = new Schema({
    rewardId: { type: String, required: true, maxlength: 120 },
    claimedAt: { type: Date, required: true },
  }, { _id: false });

  const settingsSchema = new Schema({
    soundVolume: { type: Number, required: true, min: 0, max: 100, validate: Number.isInteger },
    ambientVolume: { type: Number, required: true, min: 0, max: 100, validate: Number.isInteger },
    language: { type: String, required: true, enum: languages.map(({ value }) => value) },
  }, { _id: false });

  const saveSlotSchema = new Schema({
    id: { type: String, required: true, enum: ["slot-1", "slot-2", "slot-3"] },
    chapterId: { type: String, required: true, enum: storedChapterIds },
    entryId: { type: Number, required: true, validate: Number.isSafeInteger },
    savedAt: { type: Date, required: true },
  }, { _id: false });

  const chatMessageSchema = new Schema({
    role: { type: String, required: true, enum: ["user", "assistant"] },
    content: { type: String, required: true, maxlength: 8000 },
  }, { _id: false });

  const chatConversationSchema = new Schema({
    ownerKey: { type: String, required: true, match: /^(?:user:[a-f0-9]{24}|guest:[a-f0-9]{64})$/ },
    characterId: { type: String, required: true, enum: Object.keys(characters) },
    messages: { type: [chatMessageSchema], default: [], validate: (messages) => messages.length <= 12 },
    revision: { type: Number, required: true, default: 0, min: 0, validate: Number.isSafeInteger },
    expiresAt: { type: Date },
  }, { timestamps: true, versionKey: false });
  chatConversationSchema.index({ ownerKey: 1, characterId: 1 }, { unique: true });
  chatConversationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

  const playerProfileSchema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    characterProgress: { type: [characterProgressSchema], default: [] },
    storyUnlocks: { type: [storyUnlockSchema], default: [] },
    chapterProgress: { type: [chapterProgressSchema], default: [] },
    resumeChapterId: { type: String, enum: [...storedChapterIds, null], default: null },
    rewardClaims: { type: [rewardClaimSchema], default: [] },
    settings: { type: settingsSchema, default: () => ({ ...defaultSettings }) },
    storyGuideSeen: { type: Boolean, default: false },
    mainMenuGuideSeen: { type: Boolean, default: false },
    saveSlots: {
      type: [saveSlotSchema],
      default: [],
      validate: {
        validator: (slots) => slots.length <= 3
          && new Set(slots.map((slot) => slot.id)).size === slots.length,
        message: "Save slots must be unique and no more than three.",
      },
    },
    gameRevision: { type: Number, default: 0, min: 0, validate: Number.isSafeInteger },
    inventory: {
      type: [inventoryItemSchema],
      default: [],
      validate: {
        validator: (items) => items.length <= inventoryCapacity
          && new Set(items.map((item) => item.itemId)).size === items.length,
        message: "Inventory must fit the backpack and contain one entry per item.",
      },
    },
  }, { timestamps: true, versionKey: false });

  return {
    User: connection.model("User", userSchema, "users"),
    Session: connection.model("Session", sessionSchema, "sessions"),
    PasswordResetToken: connection.model("PasswordResetToken", resetSchema, "passwordResetTokens"),
    PlayerProfile: connection.model("PlayerProfile", playerProfileSchema, "playerProfiles"),
    ChatConversation: connection.model("ChatConversation", chatConversationSchema, "chatConversations"),
  };
}

async function connectDatabase({ mongodbUri, dbName }) {
  const connection = mongoose.createConnection(mongodbUri, {
    dbName, serverSelectionTimeoutMS: 10000, maxPoolSize: 10, bufferCommands: false,
  });
  try {
    await connection.asPromise();
    const models = createModels(connection);
    // Uniqueness must be enforced before accepting registration requests.
    await Promise.all(Object.values(models).map((model) => model.init()));
    return { connection, models };
  } catch (error) {
    await connection.close().catch(() => {});
    throw error;
  }
}

module.exports = { createModels, connectDatabase };
