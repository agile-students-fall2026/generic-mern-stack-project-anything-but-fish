import { savedVolume } from "./playback.js";

const menuMusicGain = 0.7;
const menuPath = /^\/(?:starting|play(?:\/chapters|\/inventory)?|collections|plots(?:\/[^/]+){0,2})\/?$/i;

export function menuMusicVolume(pathname, session, settings) {
  return menuPath.test(pathname) ? savedVolume(session, settings, "ambientVolume") * menuMusicGain : 0;
}

export function syncMenuMusic(audio, volume) {
  audio.volume = volume;
  if (volume === 0) {
    audio.pause();
    return;
  }

  const page = audio.ownerDocument;
  const options = { capture: true };
  let disposed = false;

  function removeRetry() {
    page.removeEventListener("click", play, options);
    page.removeEventListener("keydown", play, options);
  }

  async function play() {
    removeRetry();
    try {
      await audio.play();
    } catch (error) {
      // Only a browser autoplay restriction can be resolved by the next gesture.
      if (disposed || error?.name !== "NotAllowedError") return;
      page.addEventListener("click", play, options);
      page.addEventListener("keydown", play, options);
    }
  }

  play();
  return () => {
    disposed = true;
    removeRetry();
    audio.pause();
  };
}
