import coinEntries, { chapterId as coinId, chapterTitle as coinTitle } from "./ancient-gold-coin.js";
import benchEntries, { chapterId as benchId, chapterTitle as benchTitle } from "./the-white-bench.js";
import ripple from "../../assets/audio/ripple.wav";
import mine from "../../assets/audio/mine.mp3";
import run from "../../assets/audio/run.mp3";
import ruin from "../../assets/audio/ruin.mp3";
import fight from "../../assets/audio/fight.mp3";
import blade from "../../assets/audio/blade.mp3";
import bodyFall from "../../assets/audio/body-fall.mp3";
import coin from "../../assets/audio/coin.wav";
import boom from "../../assets/audio/boom.mp3";

function effect(page, src, gain) {
  return { from: page, to: page, src, gain, loop: false, volumeKey: "soundVolume" };
}

export const storyChapters = [
  {
    id: coinId, title: coinTitle, path: `/${coinId}`, entries: coinEntries,
    music: [
      effect(6, ripple, 1),
      { from: 8, to: 22, src: mine, gain: 0.35 },
      { from: 23, to: 28, src: run, gain: 0.6, delayMs: 500, fadeOutMs: 1000 },
      { from: 28, to: 37, src: ruin, seamless: true, gain: 0.35, fadeOutMs: 1000 },
      { from: 38, to: 42, src: fight, seamless: true, gain: 0.5, delayMs: 1000 },
      effect(40, blade, 0.7),
      effect(41, bodyFall, 0.7),
      effect(47, coin, 0.5),
      effect(coinEntries.length, boom, 0.5),
    ],
  },
  { id: benchId, title: benchTitle, path: `/${benchId}`, entries: benchEntries },
];
