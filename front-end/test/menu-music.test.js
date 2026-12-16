import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import test from "node:test";
import { menuMusicVolume, syncMenuMusic } from "../src/audio/menu-music.js";

const guest = { user: null, loading: false, error: "" };
const account = { ...guest, user: { id: "reader" } };
const ready = (ambientVolume) => ({
  loading: false, error: "", data: { settings: { soundVolume: 70, ambientVolume } },
});

test("menu music scales the saved ambient volume for guests and accounts", () => {
  for (const path of ["/starting", "/play", "/play/chapters", "/play/inventory/"]) {
    assert.equal(menuMusicVolume(path, guest, ready(50)), 0.35);
    assert.equal(menuMusicVolume(path, account, ready(100)), 0.7);
    assert.equal(menuMusicVolume(path, guest, ready(0)), 0);
  }
  for (const path of ["/", "/login", "/chat/ona", "/the-white-bench/1", "/plots-old", "/collections-old"]) {
    assert.equal(menuMusicVolume(path, account, ready(100)), 0);
  }
});

test("collection photos, plot categories and text share the current menu music level", () => {
  const volume = menuMusicVolume("/starting", account, ready(50));
  for (const path of [
    "/collections", "/plots", "/plots/characters", "/plots/characters/ona",
    "/plots/chapters/ancient-gold-coin", "/plots/objects/", "/plots/objects/coin",
  ]) {
    assert.equal(menuMusicVolume(path, account, ready(50)), volume);
    assert.equal(menuMusicVolume(path, account, ready(0)), 0);
  }
});

test("an unresolved session cannot use guest defaults or stale account settings", () => {
  assert.equal(menuMusicVolume("/starting", { ...guest, error: "Offline" }, ready(50)), 0);
  assert.equal(menuMusicVolume("/starting", { ...account, loading: true }, ready(70)), 0);
  assert.equal(menuMusicVolume("/starting", account, { ...ready(70), loading: true }), 0);
  assert.equal(menuMusicVolume("/starting", account, { ...ready(70), error: "Timeout" }), 0);
  assert.equal(menuMusicVolume("/starting", account, { data: null }), 0);
  for (const value of [undefined, null, -1, 101, "50", NaN]) {
    assert.equal(menuMusicVolume("/starting", account, ready(value)), 0);
  }
});

function player(t, play) {
  return { ownerDocument: new EventTarget(), play: t.mock.fn(play), pause: t.mock.fn() };
}

const blocked = () => new DOMException("Gesture required", "NotAllowedError");

test("mute pauses playback and no input can start it until settings recover", (t) => {
  const audio = player(t);
  syncMenuMusic(audio, 0);
  audio.ownerDocument.dispatchEvent(new Event("click"));
  assert.equal(audio.pause.mock.callCount(), 1);
  assert.equal(audio.play.mock.callCount(), 0);
  const dispose = syncMenuMusic(audio, 0.35);
  assert.equal(audio.volume, 0.35);
  assert.equal(audio.play.mock.callCount(), 1);
  dispose();
});

test("a blocked menu retries once on a gesture and stops listening after success", async (t) => {
  const audio = player(t);
  audio.play.mock.mockImplementationOnce(async () => { throw blocked(); });
  const dispose = syncMenuMusic(audio, 0.5);
  await setImmediate();
  audio.ownerDocument.dispatchEvent(new Event("keydown"));
  await setImmediate();
  audio.ownerDocument.dispatchEvent(new Event("click"));
  assert.equal(audio.play.mock.callCount(), 2);
  dispose();
});

test("leaving the menu or switching users removes pending playback retries", async (t) => {
  const audio = player(t, async () => { throw blocked(); });
  const dispose = syncMenuMusic(audio, 0.5);
  await setImmediate();
  dispose();
  syncMenuMusic(audio, 0);
  audio.ownerDocument.dispatchEvent(new Event("click"));
  audio.ownerDocument.dispatchEvent(new Event("keydown"));
  assert.equal(audio.play.mock.callCount(), 1);
});

test("a late rejection cannot restore a previous user's gesture listeners", async (t) => {
  const audio = player(t, async () => { throw blocked(); });
  const dispose = syncMenuMusic(audio, 0.5);
  dispose();
  await setImmediate();
  audio.ownerDocument.dispatchEvent(new Event("click"));
  assert.equal(audio.play.mock.callCount(), 1);
});

test("an unavailable recording does not attach a retry to every button", async (t) => {
  const audio = player(t, async () => { throw new DOMException("Unavailable", "NotSupportedError"); });
  const dispose = syncMenuMusic(audio, 0.6);
  await setImmediate();
  audio.ownerDocument.dispatchEvent(new Event("click"));
  audio.ownerDocument.dispatchEvent(new Event("keydown"));
  assert.equal(audio.play.mock.callCount(), 1);
  dispose();
});
