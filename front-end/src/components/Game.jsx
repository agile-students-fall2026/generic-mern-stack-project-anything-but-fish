import { useSoundEffects } from "./SoundEffects";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, Outlet, useLocation, useMatch, useNavigate, useParams } from "react-router-dom";
import { MusicLoop } from "./MainMenuMusic";
import { savedVolume } from "../audio/playback.js";
import StoryScene from "./StoryScene.jsx";
import StoryGuide from "./StoryGuide.jsx";
import { CharacterUnlocked, ItemRewardNotifications, itemAcquiredImages } from "./ItemAcquired.jsx";
import useTypewriter from "../hooks/useTypewriter.js";
import usePreloadedImages from "../hooks/usePreloadedImages.js";
import useChapterProgress from "../hooks/useChapterProgress.js";
import { useAuth } from "../auth/AuthContext";
import { getEntryPage } from "../lib/chapter-api.js";
import { useGameSettings } from "../settings/GameSettingsContext";
import { getStoryText } from "../content/story/text.js";
import { storyChapters } from "../content/story/chapters.js";

import deskBackground from "../assets/game/desk-background.png";
import folderBackground from "../assets/game/folder-background.png";
import clipboardClip from "../assets/game/clipboard-clip.png";
import documentBackground from "../assets/game/document-background.png";
import map from "../assets/game/map.png";
import note from "../assets/game/note.png";
import pen from "../assets/game/pen.png";
import badge from "../assets/game/badge.png";
import portrait from "../assets/game/portrait.png";
import ivanPortrait from "../assets/game/ivan-portrait.png";
import onaPortrait from "../assets/game/ona-portrait.png";
import ivanAvatar from "../assets/characters/ivan-avatar.png";
import onaAvatar from "../assets/characters/ona-avatar.png";
import radio from "../assets/game/radio.png";
import fishingHook from "../assets/game/fishing-hook.png";
import paperclip from "../assets/game/paperclip.png";
import homeIcon from "../assets/game/home-icon.png";
import inventoryIcon from "../assets/game/inventory-icon.png";
import settingsIcon from "../assets/game/settings-icon.png";
import storyMask from "../assets/game/story-illustration.png";
import "./Game.css";

// Back to front, matching the supplied layer stack. Every PNG retains its canvas.
const backgroundLayers = [
  deskBackground,
  folderBackground,
  documentBackground,
];

const foregroundLayers = [
  map,
  note,
  pen,
  badge,
];

const speakerPortraits = {
  ivan: ivanPortrait,
  ona: onaPortrait,
};

const unlockAvatars = { ivan: ivanAvatar, ona: onaAvatar };

const sharedImages = [...new Set([
  ...backgroundLayers,
  ...foregroundLayers,
  ...Object.values(speakerPortraits),
  ...Object.values(unlockAvatars),
  clipboardClip, fishingHook, paperclip, portrait, radio,
  homeIcon, inventoryIcon, settingsIcon, storyMask,
  ...itemAcquiredImages,
])];

function StoryLoading({ completed, error, retry, total, exitPath, exitLabel }) {
  return (
    <div className="game__loading">
      {error ? (
        <>
          <p role="alert">The story images couldn’t load.</p>
          <button type="button" onClick={retry}>Try again</button>
        </>
      ) : (
        <div role="status">
          <p>Preparing your story…</p>
          <progress aria-label="Story images loaded" value={completed} max={total} />
          <p className="game__loading-count">{completed} / {total}</p>
        </div>
      )}
      <Link to={exitPath} replace>{exitLabel}</Link>
    </div>
  );
}

const ArtworkLayer = memo(function ArtworkLayer({ src, className = "" }) {
  return (
    <img
      className={`game__layer ${className}`}
      src={src}
      alt=""
      width="1760"
      height="3808"
      draggable={false}
    />
  );
});

function StoryDialogue({ text, speaker, ready }) {
  const colon = speaker ? text.search(/[:：]/) : -1;
  const prefix = colon < 0 ? text : text.slice(0, colon + 1);
  const { visibleText, remaining, isTyping } = useTypewriter(text.slice(prefix.length), ready);
  const play = useSoundEffects();

  // Keep the static running through the pauses between words and sentences.
  useEffect(() => {
    if (isTyping) return play("radioNoise");
  }, [isTyping, play]);

  // Reserve the full line breaks so the centered dialogue stays in place.
  const line = (
    <>
      {prefix}{visibleText}
      <span style={{ visibility: "hidden" }}>{remaining}</span>
    </>
  );

  return (
    <>
      <span className="game__dialogue-shadow" aria-hidden="true">{line}</span>
      <span className="game__dialogue-text" aria-busy={isTyping}>{line}</span>
    </>
  );
}

export default function Game({ story, nextStory }) {
  const { user, loading } = useAuth();
  const { search } = useLocation();
  const replay = new URLSearchParams(search).get("replay") === "1";

  return (
    <GameReader
      key={`${story.id}:${user?.id ?? "guest"}:${replay}`}
      story={story}
      nextStory={nextStory}
      checkingSession={loading}
      progressEnabled={!loading && !!user}
      replay={replay}
    />
  );
}

function GameReader({ story, nextStory, checkingSession, progressEnabled, replay }) {
  const { id: chapterId, title: chapterTitle, path: gamePath, entries: storyEntries } = story;
  const firstStory = storyChapters[0];
  const session = useAuth();
  const settings = useGameSettings();
  const { language } = settings;
  const play = useSoundEffects();
  const { page } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const savesRoute = useMatch(`${gamePath}/:page?/save-load`);
  const settingsRoute = useMatch(`${gamePath}/:page/settings`);
  const storyRoute = useMatch({ path: `${gamePath}/:page`, end: true });
  const canvasRef = useRef(null);
  const pageNumber = Number(page);
  const entry = storyEntries[pageNumber - 1];

  const fromChapters = !replay &&
    new URLSearchParams(location.search).get("from") === "chapters";

  const returnToChapters = replay || fromChapters;
  const modeSearch = replay ? "?replay=1" : fromChapters ? "?from=chapters" : "";
  const exitPath = returnToChapters ? "/play/chapters" : "/starting";
  const exitLabel = returnToChapters ? "Back to chapter select" : "Back to home";

  const pagePath = (number) => `${gamePath}/${number}${modeSearch}`;

  const gameImages = useMemo(() => [...new Set([
    ...storyEntries.map(({ background }) => background.src),
    ...sharedImages,
  ])], [storyEntries]);

  const preload = usePreloadedImages(gameImages);
  const chapter = useChapterProgress(chapterId, progressEnabled, { readOnly: replay });
  const rewardNotification = chapter.rewardNotifications[0];

  const [sceneReady, setSceneReady] = useState(false);
  const [displayedScene, setDisplayedScene] = useState(null);
  const [sceneError, setSceneError] = useState(false);
  const [sceneAttempt, setSceneAttempt] = useState(0);
  const [exitKey, setExitKey] = useState(null);

  const handleSceneReady = useCallback(() => {
    setSceneReady(true);
    setDisplayedScene(entry?.background.src);
    setSceneError(false);
  }, [entry?.background.src]);

  const handleSceneError = useCallback(() => setSceneError(true), []);

  const savedPage = getEntryPage(storyEntries, chapter.progress?.entryId ?? null);

  const furthestPage = chapter.progress?.furthestEntryId == null
    ? 0
    : getEntryPage(storyEntries, chapter.progress.furthestEntryId);

  const unavailableEntry = !replay && progressEnabled && chapter.progress &&
    (savedPage === null || furthestPage === null);

  const lockedPage = !replay && progressEnabled && chapter.progress &&
    !unavailableEntry && pageNumber > furthestPage + 1;

  const guestLocked = (replay || chapterId !== firstStory.id) && !progressEnabled;
  const updating = chapter.saving || chapter.completing;
  const reading = Boolean(storyRoute) && !replay && progressEnabled;

  const progressPending = reading && (
    chapter.loading ||
    updating ||
    !!chapter.firstSavePending ||
    !!chapter.error ||
    chapter.progress?.entryId !== entry?.id
  );

  const waitingToExit = reading &&
    exitKey === location.key &&
    !chapter.error &&
    !sceneError;

  useEffect(() => {
    if (!entry || checkingSession || chapter.loading || lockedPage || unavailableEntry) {
      setDisplayedScene(null);
    }
  }, [entry?.id, checkingSession, chapter.loading, lockedPage, unavailableEntry]);

  // Record only the visible story page.
  useEffect(() => {
    if (
      reading &&
      entry &&
      displayedScene === entry.background.src &&
      !sceneError &&
      preload.ready &&
      !checkingSession &&
      !chapter.loading &&
      !chapter.error &&
      !lockedPage &&
      !unavailableEntry &&
      !guestLocked
    ) {
      chapter.recordEntry(entry.id);
    }
  }, [
    reading,
    entry,
    displayedScene,
    sceneError,
    preload.ready,
    checkingSession,
    chapter.loading,
    chapter.error,
    chapter.recordEntry,
    lockedPage,
    unavailableEntry,
    guestLocked,
  ]);

  // Cancel a pending exit if navigation or a failed save changes the context.
  useEffect(() => {
    if (
      exitKey !== null &&
      (
        exitKey !== location.key ||
        chapter.error ||
        sceneError ||
        !reading
      )
    ) {
      setExitKey(null);
    }
  }, [exitKey, location.key, chapter.error, sceneError, reading]);

  function requestExit() {
    if (chapter.error) {
      const leave = window.confirm(
        "Your latest progress could not be saved. Leave anyway?",
      );

      if (!leave) {
        setExitKey(null);
        return;
      }
    }

    play("doorClose");
    if (!chapter.error && progressPending) {
      setExitKey(location.key);
      return;
    }

    navigate(exitPath, { replace: returnToChapters });
  }

  function resumeProgress() {
    setExitKey(null);
    chapter.resume();
    navigate(pagePath(savedPage ?? 1), { replace: true });
  }

  const chapterLocked = guestLocked || chapter.error?.status === 403;

  const checkingProgress = checkingSession || chapter.loading;
  const blocked = chapterLocked || unavailableEntry || lockedPage || chapter.error?.action === "read";
  const loadingStory = checkingProgress || (
    !blocked && !preload.error && !sceneError && (!preload.ready || !sceneReady)
  );

  // One uninterrupted recording through progress, preloading and first-frame decode.
  useEffect(() => {
    if (!loadingStory) return;
    let stop;
    const frame = requestAnimationFrame(() => { stop = play("loading"); });
    return () => {
      cancelAnimationFrame(frame);
      stop?.();
    };
  }, [loadingStory, play]);

  if (checkingProgress || blocked) {
    return (
      <main className="game" aria-label="Story">
        <div className="game__loading">
          {checkingProgress ? (
            <p role="status">Loading your chapter progress…</p>
          ) : (
            <>
              <p role="alert">
                {chapter.error?.message || (
                  guestLocked
                    ? replay
                      ? "Log in to replay your unlocked chapters."
                      : "Log in and complete An Ancient Gold Coin to unlock this chapter."
                    : unavailableEntry
                      ? "Your saved story entry is unavailable in this version."
                      : "Continue from your saved progress before opening this part of the chapter."
                )}
              </p>

              {chapter.error && !chapterLocked && (
                <button type="button" onClick={chapter.retry}>
                  Retry
                </button>
              )}

              {guestLocked && (
                <Link
                  to="/login"
                  state={{ from: location.pathname + modeSearch }}
                >
                  Log in
                </Link>
              )}

              {chapterLocked && !returnToChapters && (
                <Link to={firstStory.path}>
                  Open the first chapter
                </Link>
              )}

              {lockedPage && (
                <button type="button" onClick={resumeProgress}>
                  Resume saved progress
                </button>
              )}
            </>
          )}

          <Link to={exitPath} replace>
            {exitLabel}
          </Link>
        </div>
      </main>
    );
  }

  if (
    !replay &&
    !fromChapters &&
    page === undefined &&
    nextStory &&
    chapter.progress?.completedAt &&
    !location.state?.openInventory
  ) {
    return <Navigate to={nextStory.path} replace />;
  }

  if (page === undefined) {
    const startPage = returnToChapters ? 1 : savedPage ?? 1;
    const inventoryPath = location.state?.openInventory ? "/inventory" : "";

    return (
      <Navigate
        to={`${gamePath}/${startPage}${inventoryPath}${modeSearch}`}
        replace
      />
    );
  }

  if (!/^[1-9]\d*$/.test(page ?? "") || pageNumber > storyEntries.length) {
    return (
      <Navigate
        to={returnToChapters ? pagePath(1) : gamePath}
        replace
      />
    );
  }

  // Archive replays remain read-only.
  if (replay && savesRoute) {
    return <Navigate to={pagePath(pageNumber)} replace />;
  }

  const { background, camera, speaker } = entry;
  const dialogue = getStoryText(chapterId, entry, language);
  const dialogueText = dialogue?.trim() ? dialogue : "...";

  const speakerPortrait = Object.hasOwn(speakerPortraits, speaker)
    ? speakerPortraits[speaker]
    : null;

  function turnPage(number) {
    play("radioClick");
    navigate(pagePath(number), { replace: fromChapters });
  }

  function closeModal() {
    if (location.state?.overlay) navigate(-1);
    else navigate(pagePath(pageNumber), { replace: true });
  }

  function retryScene() {
    setSceneError(false);
    setSceneAttempt((value) => value + 1);
  }

  if (!preload.ready) {
    return (
      <main className="game" aria-label="Story" aria-busy={!preload.error}>
        <StoryLoading
          {...preload}
          total={gameImages.length}
          exitPath={exitPath}
          exitLabel={exitLabel}
        />
      </main>
    );
  }

  if (waitingToExit && !progressPending) {
    return <Navigate to={exitPath} replace />;
  }

  const canvasBlocked = !sceneReady || sceneError || waitingToExit;
  const tracks = story.music?.filter(({ from, to }) => from <= pageNumber && pageNumber <= to);
  const trackVolume = (field = "ambientVolume") => {
    const audible = storyRoute || (settingsRoute && field === "ambientVolume");
    return audible && !canvasBlocked ? savedVolume(session, settings, field) : 0;
  };

  return (
    <main
      className="game"
      aria-label="Story"
      aria-busy={!sceneReady || waitingToExit}
    >
      {tracks?.map((music) => (
        <MusicLoop
          key={music.src}
          src={music.src}
          loop={music.loop}
          seamless={music.seamless}
          volume={trackVolume(music.volumeKey) * music.gain}
          delayMs={pageNumber === music.from ? music.delayMs : 0}
          fadeOutMs={pageNumber === music.to ? music.fadeOutMs : 0}
        />
      ))}

      {(!sceneReady || sceneError) && (
        <StoryLoading
          {...preload}
          total={gameImages.length}
          error={sceneError}
          retry={retryScene}
          exitPath={exitPath}
          exitLabel={exitLabel}
        />
      )}

      {waitingToExit && (
        <div className="game__loading">
          <p role="status">Saving progress…</p>
          <button type="button" onClick={() => setExitKey(null)}>
            Stay here
          </button>
        </div>
      )}

      <div
        ref={canvasRef}
        className="game__canvas"
        inert={canvasBlocked}
        aria-hidden={canvasBlocked}
      >
        {backgroundLayers.map((src) => (
          <ArtworkLayer key={src} src={src} />
        ))}

        <div
          className="game__scene-mask"
          data-guide="scene"
          aria-hidden="true"
        >
          <StoryScene
            background={background}
            camera={camera}
            onReady={handleSceneReady}
            onError={handleSceneError}
            attempt={sceneAttempt}
          />
        </div>

        <div className="game__top-art" aria-hidden="true">
          <ArtworkLayer src={clipboardClip} />
          <ArtworkLayer
            src={fishingHook}
            className="game__line-top"
          />
          <ArtworkLayer src={paperclip} />
        </div>

        <div className="game__bottom-art">
          {foregroundLayers.map((src) => (
            <ArtworkLayer key={src} src={src} />
          ))}

          {speakerPortrait ? (
            <img
              className="game__portrait"
              src={speakerPortrait}
              alt=""
              width="561"
              height="517"
              draggable={false}
            />
          ) : (
            <ArtworkLayer src={portrait} />
          )}

          <ArtworkLayer src={radio} />

          <p
            className="game__dialogue"
            aria-live="polite"
            aria-atomic="true"
          >
            <StoryDialogue
              key={`${entry.id}:${language}`}
              text={dialogueText}
              speaker={speaker}
              ready={displayedScene === background.src && !canvasBlocked && !!storyRoute}
            />
          </p>

          <ArtworkLayer
            src={fishingHook}
            className="game__line-bottom"
          />

          {!replay && (
            <>
              <Link
                className="game__hook"
                data-guide="saves"
                to={{ pathname: "save-load", search: modeSearch }}
                state={{ overlay: true }}
                aria-label="Save and load"
                aria-haspopup="dialog"
                title="Save / Load"
              />
              <span className="game__hook-highlight" aria-hidden="true" />
            </>
          )}

          <button
            className="game__page-button game__page-button--previous"
            type="button"
            aria-label="Previous dialogue"
            disabled={pageNumber === 1 || progressPending}
            onClick={() => turnPage(pageNumber - 1)}
          />

          <button
            className="game__page-button game__page-button--next"
            data-guide="radio"
            type="button"
            aria-label="Next dialogue"
            disabled={pageNumber === storyEntries.length || progressPending}
            onClick={() => turnPage(pageNumber + 1)}
          />
        </div>

        <nav className="game__tools" aria-label="Story options">
          <button
            className="game__tool"
            type="button"
            onClick={requestExit}
            aria-label={exitLabel}
          >
            <img
              src={homeIcon}
              alt=""
              width="152"
              height="152"
              draggable={false}
            />
          </button>

          <Link
            className="game__tool"
            data-guide="inventory"
            to={{ pathname: "inventory", search: modeSearch }}
            state={{ overlay: true }}
            aria-label="Inventory"
            aria-haspopup="dialog"
          >
            <img
              src={inventoryIcon}
              alt=""
              width="152"
              height="152"
              draggable={false}
            />
          </Link>

          <Link
            className="game__tool"
            data-guide="settings"
            to={{ pathname: "settings", search: modeSearch }}
            state={{ overlay: true }}
            aria-label="Settings"
            aria-haspopup="dialog"
          >
            <img
              src={settingsIcon}
              alt=""
              width="152"
              height="152"
              draggable={false}
            />
          </Link>

          <StoryGuide
            ready={sceneReady && !sceneError && !!storyRoute && !waitingToExit}
            replay={replay}
            canvasRef={canvasRef}
          />
        </nav>

        {!replay && rewardNotification && (
          rewardNotification.character ? (
            <CharacterUnlocked
              key={rewardNotification.id}
              characterId={rewardNotification.character.name}
              name={rewardNotification.character.displayName}
              avatar={unlockAvatars[rewardNotification.character.name]}
              onDismiss={chapter.dismissReward}
            />
          ) : (
            <ItemRewardNotifications
              key={rewardNotification.id}
              rewards={rewardNotification.items}
              onComplete={chapter.dismissReward}
            />
          )
        )}

        <aside className="game__progress" aria-label="Chapter progress">
          <p className="game__chapter-title">{chapterTitle}</p>

          <p className="game__page-count">
            Page {pageNumber} of {storyEntries.length}
          </p>

          <div aria-live="polite">
            {chapter.error ? (
              <>
                <p role="alert">{chapter.error.message}</p>

                <button type="button" onClick={chapter.retry}>
                  Retry
                </button>

                {chapter.error.status === 409 && (
                  <button type="button" onClick={resumeProgress}>
                    Resume saved progress
                  </button>
                )}

                {chapter.error.status === 401 && (
                  <Link
                    to="/login"
                    state={{ from: location.pathname + modeSearch }}
                  >
                    Log in
                  </Link>
                )}
              </>
            ) : replay ? (
              pageNumber === storyEntries.length && (
                <Link className="game__continue" to="/play/chapters">
                  Back to chapter select
                </Link>
              )
            ) : updating ? (
              <p>
                {chapter.completing
                  ? "Completing chapter…"
                  : "Saving progress…"}
              </p>
            ) : pageNumber === storyEntries.length && (
              progressEnabled ? (
                chapter.progress?.completedAt ? (
                  <>
                    <p>
                      {chapter.completion?.awardedItems.length
                        ? "Chapter complete. Your reward is in your inventory."
                        : "Chapter completed."}
                    </p>

                    {nextStory && !progressPending && (
                      <Link className="game__continue" to={nextStory.path}>
                        Continue to next chapter
                      </Link>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={progressPending}
                    onClick={chapter.finish}
                  >
                    Finish chapter
                  </button>
                )
              ) : (
                <p>
                  <Link
                    to="/login"
                    state={{ from: location.pathname + modeSearch }}
                  >
                    Log in
                  </Link>{" "}
                  to complete the chapter and receive its reward.
                </p>
              )
            )}
          </div>
        </aside>
      </div>

      <Outlet context={{ closeModal, page: pageNumber, chapterTitle }} />
    </main>
  );
}
