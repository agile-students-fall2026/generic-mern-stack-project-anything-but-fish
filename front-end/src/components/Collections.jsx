import BackLink from "./BackLink";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import CollectionsGuide from "./CollectionsGuide";
import { useSoundEffects } from "./SoundEffects";
import { useAuth } from "../auth/AuthContext";
import { useGameData } from "../hooks/useGameData";
import GameDataStatus from "./GameDataStatus";
import background from "../assets/collections/background.png";
import photoOne from "../assets/collections/photo-1.png";
import photoTwo from "../assets/collections/photo-2.png";
import photoThree from "../assets/collections/photo-3.png";
import redThread from "../assets/collections/red-thread.png";
import backIcon from "../assets/game/home-icon.png";
import "./Collections.css";

const photoArtwork = {
  "photo-1": photoOne,
  "photo-2": photoTwo,
  "photo-3": photoThree,
};

export default function Collections() {
  const { user, loading, error, retry } = useAuth();
  const location = useLocation();
  const preview = import.meta.env.MODE === "demo" && import.meta.env.VITE_ENABLE_MOCKS !== "false";
  if (!preview && (loading || !user)) {
    return (
      <main className="collections" aria-label="Collections">
        <CollectionsCanvas />
        <div className="collections__status">
          <GameDataStatus loading={loading} error={error} onRetry={retry} emptyMessage="Please log in to view your collections." />
          {!loading && !error && <Link to="/login" state={{ from: location.pathname + location.search }}>Log in</Link>}
        </div>
      </main>
    );
  }
  return <CollectionsContents key={preview ? "demo" : user.id} />;   // <-- restored
}

function CollectionsCanvas({ items = [], onSelect, canvasRef, guideReady }) {   // <-- new props
  return (
    <div className="collections__canvas" ref={canvasRef}>
      <div className="collections__artwork" aria-hidden="true">
        {[background, ...items.map((item) => photoArtwork[item.id]), redThread].map((image) => (
          <img key={image} className="collections__layer" src={image} alt="" width="1500" height="3249" draggable={false} />
        ))}
      </div>
      {items.map((item, index) => (
        <button key={item.id} className={`collections__photo collections__photo--${item.id}`} type="button"
          data-guide={index === 0 ? "photo" : undefined}
          aria-label={`View ${item.title}`} aria-haspopup="dialog" onClick={() => onSelect(item.id)} />
      ))}
      <BackLink className="collections__back" to="/starting" aria-label="Back to home">
        <img src={backIcon} alt="" width="152" height="152" draggable={false} />
      </BackLink>
      {canvasRef && <CollectionsGuide ready={guideReady} canvasRef={canvasRef} />}
    </div>
  );
}

function CollectionsContents() {
  const play = useSoundEffects();
  const { data, loading, error, retry } = useGameData("collections");
  const collectionItems = loading || error ? [] : (data?.items ?? []).filter((item) => Object.hasOwn(photoArtwork, item.id));
  const [selectedId, setSelectedId] = useState(null);
  const selectedItem = collectionItems.find((item) => item.id === selectedId);
  const dialogRef = useRef(null);
  const canvasRef = useRef(null);
  const guideReady = !loading && !error && collectionItems.length > 0;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (selectedItem && !dialog.open) dialog.showModal();
    else if (!selectedItem && dialog.open) dialog.close();
  }, [selectedItem]);

  function openDetails(id) {
    play("paper");
    setSelectedId(id);
  }

  function closeDetails() {
    dialogRef.current.close();
    setSelectedId(null);
  }

  return (
    <main className="collections" aria-label="Collections">
      <CollectionsCanvas items={collectionItems} onSelect={openDetails} canvasRef={canvasRef} guideReady={guideReady} />

      {(loading || error || collectionItems.length === 0) && (
        <div className="collections__status">
          <GameDataStatus loading={loading} error={error} onRetry={retry} emptyMessage="No collections unlocked yet." />
        </div>
      )}

      <dialog
        ref={dialogRef}
        className="collections__overlay"
        aria-labelledby="collection-detail-title"
        aria-describedby="collection-detail-description"
        onClose={() => setSelectedId(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeDetails();
        }}
      >
        <section className="collections__details">
          <button
            className="collections__close"
            type="button"
            aria-label="Close collection details"
            onClick={closeDetails}
            autoFocus
          >
            ×
          </button>
          <h1 id="collection-detail-title">{selectedItem?.title}</h1>
          <p id="collection-detail-description">{selectedItem?.description}</p>
        </section>
      </dialog>
    </main>
  );
}
