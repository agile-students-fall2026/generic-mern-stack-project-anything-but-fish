import { useSoundEffects } from "./SoundEffects";
import { useEffect, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { storyChapters } from "../content/story/chapters.js";
import { getChapterMenu, getEntryPage } from "../lib/chapter-api";
import MainMenuLayout from "./MainMenuLayout";
import GameDataStatus from "./GameDataStatus";

const gameCamera = { scale: 1.22, x: 66, y: 44, duration: 1200 };
const chapterCamera = { scale: 1.55, x: 90, y: 92, duration: 1200 };

export default function GameMenu({ chapterSelect = false }) {
  const { user, loading, error, retry } = useAuth();
  const location = useLocation();
  const play = useSoundEffects();
  const heading = chapterSelect ? "Chapter Select" : "Start Game";
  const camera = chapterSelect ? chapterCamera : gameCamera;
  const footer = (
    <Link to={chapterSelect ? "/play" : "/starting"} onClick={() => play("menuBack")}>Back</Link>
  );

  if (loading || !user) {
    return (
      <MainMenuLayout menuItems={[]} label={heading} heading={heading} footer={footer} camera={camera} className={chapterSelect ? "main-screen--chapters" : ""} status={(
        <>
          <GameDataStatus loading={loading} error={error} onRetry={retry} emptyMessage="Log in to continue your story." />
          {!loading && !error && <Link to="/login" state={{ from: location.pathname }}>Log in</Link>}
        </>
      )} />
    );
  }

  return <GameMenuContents key={`${user.id}:${chapterSelect}`} chapterSelect={chapterSelect} heading={heading} footer={footer} camera={camera} />;
}

function GameMenuContents({ chapterSelect, heading, footer, camera }) {
  const navigate = useNavigate();
  const play = useSoundEffects();
  const click = () => play("click");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, 10000);
    setData(null);
    setLoading(true);
    setError("");
    getChapterMenu({ signal: controller.signal })
      .then((result) => { if (active && !controller.signal.aborted) setData(result); })
      .catch((failure) => {
        if (!active) return;
        if (timedOut) setError("This is taking too long. Please try again.");
        else if (!controller.signal.aborted) setError(failure.message);
      })
      .finally(() => { clearTimeout(timer); if (active) setLoading(false); });
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [attempt]);

  const resumeStory = storyChapters.find((story) => story.id === data?.continue.chapterId);
  const resumePage = resumeStory && getEntryPage(resumeStory.entries, data.continue.entryId);
  const unavailable = data && !resumePage;
  const menuItems = chapterSelect
    ? (data?.chapters ?? []).map((chapter) => {
      const story = storyChapters.find((item) => item.id === chapter.id);
      return { label: chapter.title, path: story && `${story.path}/1?from=chapters`, disabled: !story };
    })
    : [
      { label: "Continue", path: resumePage ? `${resumeStory.path}/${resumePage}` : null, disabled: !resumePage, onSelect: click },
      { label: "Chapter Select", path: "/play/chapters", onSelect: click },
      { label: "Inventory", path: "/play/inventory" },
    ];

  return (
    <MainMenuLayout
      label={heading} heading={heading} footer={footer} menuItems={menuItems} camera={camera}
      className={chapterSelect ? "main-screen--chapters" : ""}
      status={<GameDataStatus loading={loading} error={error || (unavailable ? "Your saved chapter is unavailable in this version." : "")} onRetry={() => setAttempt((value) => value + 1)} />}
    >
      <Outlet context={{ closeModal: () => navigate("/play", { replace: true }) }} />
    </MainMenuLayout>
  );
}
