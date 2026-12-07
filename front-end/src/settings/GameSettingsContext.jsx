import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { gameRequest } from "../lib/game-api";

const GameSettingsContext = createContext(null);

export function GameSettingsProvider({ children }) {
  const { user, loading: checkingSession } = useAuth();
  const ownerId = user?.id ?? null;
  const [state, setState] = useState({ ownerId: null, data: null, loading: false, error: "" });
  const [attempt, setAttempt] = useState(0);
  const request = useRef(null);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    if (!ownerId) return;
    const controller = new AbortController();
    request.current = { ownerId, controller };
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, 10000);
    setState({ ownerId, data: null, loading: true, error: "" });
    gameRequest("settings", { signal: controller.signal })
      .then((data) => {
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
  }, [ownerId, attempt]);

  const acceptSaved = useCallback((data) => {
    if (request.current?.ownerId !== ownerId) return;
    // An older settings read must not overwrite a successful Apply.
    request.current.controller?.abort();
    request.current = { ownerId, controller: null };
    setState({ ownerId, data, loading: false, error: "" });
  }, [ownerId]);

  const current = state.ownerId === ownerId;
  const data = ownerId && current ? state.data : null;
  return (
    <GameSettingsContext.Provider value={{
      data, language: data?.settings.language ?? "en",
      loading: checkingSession || (!!ownerId && (!current || state.loading)),
      error: checkingSession ? "" : !ownerId ? "Please log in to change settings." : current ? state.error : "",
      retry, acceptSaved,
    }}>
      {children}
    </GameSettingsContext.Provider>
  );
}

export const useGameSettings = () => useContext(GameSettingsContext);
