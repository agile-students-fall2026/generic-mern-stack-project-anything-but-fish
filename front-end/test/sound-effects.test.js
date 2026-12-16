import assert from "node:assert/strict";
import test from "node:test";
import { playEffect, savedVolume } from "../src/audio/playback.js";

const ready = { loading: false, error: "" };
const settings = { data: { settings: { soundVolume: 35, ambientVolume: 80 } } };

function player(t) {
  return { currentTime: 1, play: t.mock.fn(async () => {}), pause: t.mock.fn() };
}

test("effects use the sound setting independently of ambient music", () => {
  assert.equal(savedVolume(ready, settings, "soundVolume"), 0.35);
  assert.equal(savedVolume(ready, settings, "ambientVolume"), 0.8);
  assert.equal(savedVolume({ loading: true }, settings, "soundVolume"), 0);
  assert.equal(savedVolume(ready, { ...settings, error: "offline" }, "soundVolume"), 0);
  assert.equal(savedVolume(ready, { data: null }, "soundVolume"), 0);
});

test("muted effects do not start or seek a recording", (t) => {
  const audio = player(t);
  playEffect(audio, 0);
  assert.equal(audio.play.mock.callCount(), 0);
  assert.equal(audio.currentTime, 1);
});

test("repeated zooms restart one recording without cutting off Back", (t) => {
  const zoom = player(t);
  const back = player(t);
  playEffect(back, 0.35);
  playEffect(zoom, 0.35);
  zoom.currentTime = 0.8;
  playEffect(zoom, 0.35);
  assert.equal(zoom.currentTime, 0);
  assert.equal(zoom.volume, 0.35);
  assert.equal(zoom.play.mock.callCount(), 2);
  assert.equal(back.pause.mock.callCount(), 0);
});

test("leaving a loading screen stops only the radio and the next load starts fresh", (t) => {
  const radio = player(t);
  const back = player(t);
  const stop = playEffect(radio, 0.7);
  radio.currentTime = 3;
  playEffect(back, 0.7);
  stop();
  assert.equal(radio.pause.mock.callCount(), 1);
  assert.equal(back.pause.mock.callCount(), 0);
  playEffect(radio, 0.7);
  assert.equal(radio.currentTime, 0);
});

test("autoplay rejection does not block navigation or schedule a late sound", async (t) => {
  const audio = player(t);
  audio.play.mock.mockImplementation(async () => { throw new DOMException("Blocked", "NotAllowedError"); });
  const stop = playEffect(audio, 0.7);
  await Promise.resolve();
  stop();
  assert.equal(audio.play.mock.callCount(), 1);
});
