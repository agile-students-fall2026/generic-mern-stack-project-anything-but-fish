// Never fall back to another player's settings while a session is changing.
export function savedVolume(session, settings, field) {
  if (session.loading || session.error || settings.loading || settings.error) return 0;
  const percent = settings.data?.settings?.[field];
  return Number.isInteger(percent) && percent >= 0 && percent <= 100 ? percent / 100 : 0;
}

export function playEffect(audio, volume) {
  if (!audio || !volume) return;
  audio.volume = volume;
  audio.currentTime = 0;
  // A blocked or interrupted effect should never be replayed on the next tap.
  audio.play().catch(() => {});
  return () => audio.pause();
}
