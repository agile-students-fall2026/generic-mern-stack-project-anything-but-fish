import { createContext, useCallback, useContext, useLayoutEffect, useRef } from "react";
import { useAuth } from "../auth/AuthContext";
import { useGameSettings } from "../settings/GameSettingsContext";
import { playEffect, savedVolume } from "../audio/playback.js";
import click from "../assets/audio/main-click.wav";
import zoom from "../assets/audio/zoom.wav";
import menuBack from "../assets/audio/back.wav";
import doorClose from "../assets/audio/door-close.wav";
import loading from "../assets/audio/story-loading.mp3";
import paper from "../assets/audio/paper.mp3";
import item from "../assets/audio/item.wav";
import radioClick from "../assets/audio/radio-click.wav";
import radioNoise from "../assets/audio/radio-noise.mp3";
import radioBeep from "../assets/audio/radio-beep.wav";
import unlock from "../assets/audio/unlock.wav";

const clips = { click, zoom, menuBack, doorClose, loading, paper, item, radioClick, radioNoise, radioBeep, unlock };
const EffectsContext = createContext(null);

export function SoundEffectsProvider({ children }) {
  const players = useRef({});
  const session = useAuth();
  const settings = useGameSettings();
  const volume = savedVolume(session, settings, "soundVolume");
  const play = useCallback((name, rate = 1) => {
    const track = players.current[name];
    if (name === "radioBeep") {
      if (!track?.paused) return;
      track.playbackRate = rate;
    }
    return playEffect(track, volume);
  }, [volume]);

  // Keep one player per recording across routes so a Back tap can overlap a zoom.
  useLayoutEffect(() => {
    const tracks = Object.values(players.current);
    return () => tracks.forEach((track) => track.pause());
  }, [volume]);

  return (
    <EffectsContext.Provider value={play}>
      {Object.entries(clips).map(([name, src]) => (
        <audio key={name} ref={(node) => { players.current[name] = node; }}
          src={src} preload="auto" loop={name === "loading" || name === "radioNoise"} />
      ))}
      {children}
    </EffectsContext.Provider>
  );
}

export const useSoundEffects = () => useContext(EffectsContext);
