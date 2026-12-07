"use strict";

const { expect } = require("chai");
const request = require("supertest");
const { createApp } = require("../src/app");
const { buildChatContext } = require("../src/services/buildChatContext");
const { getUnlockedChatContext } = require("../src/services/playerProfiles");

describe("Chat access and story context", () => {
  it("signs a guest cookie without an account", async () => {
    const agent = request.agent(createApp());
    const selection = await agent.get("/api/game/characters").expect(200);
    expect(selection.body.characters.map(({ name }) => name)).to.deep.equal(["cislo"]);
    expect(selection.headers["set-cookie"][0]).to.match(/^abf_chat_guest=s%3A/);
    expect(selection.headers["set-cookie"][0]).to.include("HttpOnly");
  });

  it("requires database storage before returning or accepting chat history", async () => {
    const app = createApp({ generateChatReply: async () => "Hello" });
    await request(app).get("/api/game/chat/cislo").expect(503);
    await request(app).post("/api/game/chat/cislo")
      .send({ message: "Hello" }).expect(503);
  });

  it("does not expose later events to an earlier-timeline character", () => {
    const factIds = ["ancient-gold-coin-first-assignment", "ancient-gold-coin-outcome"];
    const profile = {
      characterProgress: ["cislo", "ona"].map((characterId) => ({
        characterId, relationshipTier: "reserved", unlockedAt: new Date(),
      })),
      storyUnlocks: factIds.map((factId) => ({ factId, unlockedAt: new Date() })),
    };
    const cislo = getUnlockedChatContext(profile, "cislo");
    const ona = getUnlockedChatContext(profile, "ona");
    expect(cislo.unlockedFacts).to.have.length(2);
    expect(ona.unlockedFacts).to.have.length(1);
    expect(ona.unlockedFacts.join(" ")).not.to.include("Ivan dies");
    const instructions = buildChatContext({
      characterId: "ona", message: "What happened?", history: [], trustedContext: ona,
    }).instructions;
    expect(instructions).not.to.include("Ivan dies");
    expect(instructions).not.to.include("Chat mode:");
  });
});
