import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { gameRequest, updateSettings } from "../lib/game-api";
import { readGuestSettings, writeGuestSettings } from "./guest-settings.js";

const GameSettingsContext = createContext(null);

export function GameSettingsProvider({ children }) {
  const { user, loading: checkingSession } = useAuth();
  const ownerId = user?.id ?? null;
  const [state, setState] = useState({ ownerId: null, data: null, loading: true, error: "" });
  const [attempt, setAttempt] = useState(0);
  const request = useRef(null);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    if (checkingSession) return;
    const controller = new AbortController();
    request.current = { ownerId, controller };
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, 10000);
    setState({ ownerId, data: null, loading: true, error: "" });
    gameRequest(ownerId ? "settings" : "settings/defaults", { signal: controller.signal })
      .then((data) => {
        if (!ownerId) data = { ...data, settings: readGuestSettings() ?? data.settings };
        if (request.current?.controller === controller && !controller.signal.aborted) setState({ ownerId, data, loading: false, error: "" });
      })
      .catch((failure) => {
        if (request.current?.controller === controller && (!controller.signal.aborted || timedOut)) {
          setState({ ownerId, data: null, loading: false,
            error: timedOut ? "Loading settings is taking too long. Please try again." : failure.message });
        }
      })
      .finally(() => clearTimeout(timer));
    return () => { clearTimeout(timer); controller.abort(); request.current = null; };
  }, [ownerId, checkingSession, attempt]);

  async function saveSettings(settings, { signal } = {}) {
    const data = ownerId
      ? await updateSettings(settings, { signal })
      : { ...state.data, settings };
    if (signal?.aborted || !request.current || request.current.ownerId !== ownerId) {
      throw new DOMException("Settings were cancelled.", "AbortError");
    }
    const persisted = ownerId || writeGuestSettings(settings);
    // An older settings read must not overwrite a successful Apply.
    request.current.controller?.abort();
    request.current = { ownerId, controller: null };
    setState({ ownerId, data, loading: false, error: "" });
    return ownerId ? data.labels.en.saved : persisted
      ? "Settings applied. Saved in this browser for 7 days."
      : "Settings applied for this visit only. Browser storage is unavailable.";
  }

  const current = state.ownerId === ownerId;
  const data = current ? state.data : null;
  return (
    <GameSettingsContext.Provider value={{
      data, language: data?.settings.language ?? "en",
      loading: checkingSession || !current || state.loading,
      error: !checkingSession && current ? state.error : "",
      retry, saveSettings,
    }}>
      {children}
    </GameSettingsContext.Provider>
  );
}

export const useGameSettings = () => useContext(GameSettingsContext);
