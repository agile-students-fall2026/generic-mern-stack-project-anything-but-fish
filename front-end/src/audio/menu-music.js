const menuPath = /^\/(?:starting|play(?:\/chapters|\/inventory)?)\/?$/i;

export function menuMusicVolume(pathname, session, settings) {
  // A failed session check can still return guest defaults for a signed-in player.
  if (!menuPath.test(pathname) || session.loading || session.error || settings.loading || settings.error) {
    return 0;
  }

  const percent = settings.data?.settings?.ambientVolume;
  return Number.isInteger(percent) && percent >= 0 && percent <= 100 ? percent / 100 : 0;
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
