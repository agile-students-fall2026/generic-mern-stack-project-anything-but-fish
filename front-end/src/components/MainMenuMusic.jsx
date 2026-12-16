import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { useGameSettings } from "../settings/GameSettingsContext";
import menuMusic from "../assets/audio/main-menu.mp3";

export default function MainMenuMusic() {
  const { pathname } = useLocation();
  const { data, loading } = useGameSettings();
  const player = useRef(null);
  const onMenu = /^\/(?:starting|play(?:\/chapters|\/inventory)?)\/?$/i.test(pathname);
  const volume = loading ? 0 : (data?.settings.ambientVolume ?? 50) / 100;

  useEffect(() => {
    const audio = player.current;
    audio.volume = volume;
    if (!onMenu || volume === 0) {
      audio.pause();
      return;
    }

    // Browsers may require a click or key press before allowing audible playback.
    function removeListeners() {
      document.removeEventListener("click", play, true);
      document.removeEventListener("keydown", play, true);
    }

    function play() {
      audio.play().then(removeListeners).catch(() => {});
    }

    document.addEventListener("click", play, true);
    document.addEventListener("keydown", play, true);
    play();
    return removeListeners;
  }, [onMenu, volume]);

  useEffect(() => {
    const audio = player.current;
    return () => audio.pause();
  }, []);

  return <audio ref={player} src={menuMusic} preload="none" loop />;
}
