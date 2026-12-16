import { useLayoutEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { useGameSettings } from "../settings/GameSettingsContext";
import { menuMusicVolume, syncMenuMusic } from "../audio/menu-music.js";
import menuMusic from "../assets/audio/main-menu.mp3";

export default function MainMenuMusic() {
  const { pathname } = useLocation();
  const session = useAuth();
  const settings = useGameSettings();
  const player = useRef(null);
  const volume = menuMusicVolume(pathname, session, settings);

  useLayoutEffect(() => syncMenuMusic(player.current, volume), [volume]);

  return <audio ref={player} src={menuMusic} muted={volume === 0} preload="none" loop />;
}
