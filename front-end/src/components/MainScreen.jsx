import { useRef, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { useNavigate } from "react-router-dom";
import { storyChapters } from "../content/story/chapters.js";
import MainMenuLayout from "./MainMenuLayout";
import MainMenuGuide from "./MainMenuGuide";

export default function MainScreen() {
  const navigate = useNavigate();
  const { user, loading, logout } = useAuth();
  const menuItems = [
    { label: "Start Game", path: user ? "/play" : `${storyChapters[0].path}/1`, guideTarget: "start", disabled: loading },
    { label: "Chat with NPCs", path: "/chat", guideTarget: "chat" },
    { label: "Collections", path: "/collections", guideTarget: "collections" },
    { label: "Plots", path: "/plots", guideTarget: "plots" },
  ];
  const canvasRef = useRef(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function handleLogout() {
    if (busy) return;
    setBusy(true); setError("");
    try { await logout(); navigate("/login", { replace: true }); }
    catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }

  const authButton = !loading && (
    <div className="main-screen__auth">
      {error && <p role="alert">{error}</p>}
      <button type="button" disabled={busy} onClick={user ? handleLogout : () => navigate("/login")}>
        {user ? (busy ? "Logging out…" : "Log Out") : "Log In"}
      </button>
    </div>
  );

  return (
    <MainMenuLayout menuItems={menuItems} canvasRef={canvasRef}
      guide={<>
        <MainMenuGuide key={user?.id ?? "guest"} ready={!loading} canvasRef={canvasRef} />
        {authButton}
      </>} />
  );
}
