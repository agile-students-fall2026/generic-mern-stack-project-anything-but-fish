import { useEffect } from "react";
import { useGameSettings } from "../settings/GameSettingsContext";

const actionSelector = 'button, input:is([type="button"], [type="submit"], [type="reset"], [type="image"]), a[href], [role="button"]';
const disabledSelector = ':disabled, [aria-disabled="true"], [inert]';

export default function InterfaceSounds() {
  const { data } = useGameSettings();
  const volume = (data?.settings.soundVolume ?? 70) / 100;

  useEffect(() => {
    let audio;

    function playClick(event) {
      if (!volume || event.button !== 0 || !(event.target instanceof Element)) return;
      const action = event.target.closest(actionSelector);
      if (!action || action.closest(disabledSelector)) return;

      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return;

      try {
        audio ??= new AudioContext();
        if (audio.state !== "running") void audio.resume().catch(() => {});

        const turnPage = action.dataset.sound === "page-turn";
        const start = audio.currentTime;
        const duration = turnPage ? 0.18 : 0.055;
        const tone = audio.createOscillator();
        const gain = audio.createGain();

        tone.type = turnPage ? "sine" : "triangle";
        tone.frequency.setValueAtTime(turnPage ? 420 : 740, start);
        tone.frequency.exponentialRampToValueAtTime(turnPage ? 660 : 410, start + duration);
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(volume * 0.06, start + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        tone.connect(gain);
        gain.connect(audio.destination);
        tone.onended = () => {
          tone.disconnect();
          gain.disconnect();
        };
        tone.start(start);
        tone.stop(start + duration);
      } catch {
        // Audio availability should never interfere with a game action.
      }
    }

    document.addEventListener("click", playClick, true);
    return () => {
      document.removeEventListener("click", playClick, true);
      if (audio) void audio.close().catch(() => {});
    };
  }, [volume]);

  return null;
}
