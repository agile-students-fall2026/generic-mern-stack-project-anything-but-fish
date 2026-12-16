import { useLayoutEffect, useRef, useState } from "react";
import { useLocation, useMatch } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { useGameSettings } from "../settings/GameSettingsContext";
import { menuMusicVolume, syncMenuMusic } from "../audio/menu-music.js";
import { createBufferedLoop } from "../audio/buffered-loop.js";
import { savedVolume } from "../audio/playback.js";
import menuMusic from "../assets/audio/main-menu.mp3";
import chatMusic from "../assets/audio/chat.mp3";

export default function MainMenuMusic() {
  const { pathname } = useLocation();
  const inChat = useMatch("/chat/*");
  const session = useAuth();
  const settings = useGameSettings();
  const volume = menuMusicVolume(pathname, session, settings);
  return (
    <>
      <MusicLoop src={menuMusic} volume={volume} />
      {inChat && (
        <MusicLoop src={chatMusic} volume={savedVolume(session, settings, "ambientVolume") * 0.13} fadeInMs={2000} />
      )}
    </>
  );
}

export function MusicLoop({ seamless, ...props }) {
  const [fallback, setFallback] = useState(false);
  if (seamless && !fallback && typeof AudioContext !== "undefined") {
    return <BufferedLoop {...props} onFailure={setFallback} />;
  }
  return <MediaTrack {...props} />;
}

function BufferedLoop({ src, volume, delayMs = 0, fadeOutMs = 0, onFailure }) {
  const track = useRef(null);
  const delay = useRef(delayMs);

  useLayoutEffect(() => () => {
    track.current?.close();
    track.current = null;
  }, [src]);

  useLayoutEffect(() => {
    if (!track.current && volume && !fadeOutMs) {
      try {
        track.current = createBufferedLoop(src, delay.current, () => onFailure(true));
      } catch {
        onFailure(true);
        return;
      }
    }
    return track.current?.setVolume(volume, fadeOutMs);
  }, [src, volume, fadeOutMs, onFailure]);

  return null;
}

function MediaTrack({ src, volume, loop = true, delayMs = 0, fadeInMs = 0, fadeOutMs = 0 }) {
  const player = useRef(null);
  const delay = useRef(delayMs);
  const stop = useRef(null);

  // Keep the current playback alive when the last page starts fading.
  useLayoutEffect(() => () => stop.current?.(), []);
  useLayoutEffect(() => {
    const audio = player.current;
    if (volume && !audio.paused) {
      if (!fadeOutMs) {
        audio.volume = volume;
        return;
      }
      const start = performance.now();
      const level = audio.volume;
      const timer = setInterval(() => {
        const left = Math.max(0, 1 - (performance.now() - start) / fadeOutMs);
        audio.volume = level * left;
        if (!left) {
          clearInterval(timer);
          stop.current?.();
        }
      }, 50);
      return () => clearInterval(timer);
    }

    stop.current?.();
    if (!volume || fadeOutMs || (!loop && audio.ended)) return;
    function start() {
      delay.current = 0;
      stop.current = syncMenuMusic(audio, volume, fadeInMs);
    }
    if (!delay.current) return start();
    const timer = setTimeout(start, delay.current);
    return () => clearTimeout(timer);
  }, [src, volume, loop, fadeInMs, fadeOutMs]);

  return <audio ref={player} src={src} muted={volume === 0} preload={delayMs ? "auto" : "none"} loop={loop} />;
}
