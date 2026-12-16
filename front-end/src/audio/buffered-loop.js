// Decode once so the audio engine can wrap at the exact end of the buffer.
export function createBufferedLoop(src, delayMs, onFailure) {
  const context = new AudioContext();
  const source = context.createBufferSource();
  const output = context.createGain();
  const request = new AbortController();
  const { signal } = request;
  const startAt = context.currentTime + delayMs / 1000;
  const fail = () => { if (!signal.aborted) onFailure(); };

  source.loop = true;
  source.connect(output).connect(context.destination);
  fetch(src, { signal })
    .then((response) => response.arrayBuffer())
    .then((data) => context.decodeAudioData(data))
    .then((buffer) => {
      if (signal.aborted) return;
      source.buffer = buffer;
      source.start(Math.max(context.currentTime, startAt));
    })
    .catch(fail);

  return {
    setVolume(volume, fadeOutMs) {
      const now = context.currentTime;
      const gain = output.gain;
      gain.cancelScheduledValues(now);
      if (!volume || (fadeOutMs && (!source.buffer || context.state !== "running"))) {
        gain.setValueAtTime(0, now);
        context.suspend().catch(fail);
        return;
      }
      gain.setValueAtTime(volume, now);
      if (fadeOutMs) {
        gain.linearRampToValueAtTime(0, now + fadeOutMs / 1000);
        const timer = setTimeout(() => context.suspend().catch(fail), fadeOutMs);
        return () => clearTimeout(timer);
      }

      // A direct page load may need a gesture to unlock playback.
      const resume = () => {
        if (context.state !== "running") context.resume().catch(fail);
      };
      resume();
      document.addEventListener("click", resume, true);
      document.addEventListener("keydown", resume, true);
      return () => {
        document.removeEventListener("click", resume, true);
        document.removeEventListener("keydown", resume, true);
      };
    },
    close() {
      request.abort();
      source.disconnect();
      context.close().catch(() => {});
    },
  };
}
