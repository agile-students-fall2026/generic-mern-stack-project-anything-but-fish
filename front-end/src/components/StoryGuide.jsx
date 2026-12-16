import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "../auth/AuthContext";
import { completeGuide, gameRequest } from "../lib/game-api";
import { readGuestGuide, writeGuestGuide } from "../lib/guest-guides.js";
import "./StoryGuide.css";

const steps = [
  { target: "scene", title: "The investigation", text: "See the investigation through Cislo's eyes. She has a personality and perspective of her own. Follow her as she pieces together the past of two investigators from the belongings they left behind." },
  { target: "radio", title: "The radio", text: "Read the dialogue on the radio. Tap the radio to move forward, or use the small arrow on its left to revisit the previous line." },
  { target: "inventory", title: "The inventory", text: "Open the backpack to inspect the objects you have collected. Select an item to read its description." },
  { target: "settings", title: "Adjust settings", text: "The gear opens your sound and language settings. Choose your preferences, then press Apply." },
  { target: "saves", title: "Save/Load", text: "The fishhook opens Save / Load. Save your current page to a slot, or load a saved bookmark. Signed-in story progress is also recorded automatically." },
];
const replaySteps = steps.filter(({ target }) => target !== "saves");
// Keep dismissal for this visit even when browser storage is unavailable.
const guestGuidesSeen = new Set();

export default function StoryGuide(props) {
  return <OnboardingGuide {...props} steps={props.replay ? replaySteps : steps} />;
}

export function OnboardingGuide({ ready, onOpen, replay = false, canvasRef, steps, seenKey = "storyGuideSeen", triggerClassName = "game__tool", label = "How to play" }) {
  const { user } = useAuth();
  const [seen, setSeen] = useState(() => user ? null : readGuestGuide(seenKey) || guestGuidesSeen.has(seenKey));
  const [dismissed, setDismissed] = useState(false);
  const [requested, setRequested] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const trigger = useRef(null);
  const statusRequest = useRef(null);
  const saveRequest = useRef(null);
  const open = ready && (requested || (!replay && seen === false && !dismissed));

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    statusRequest.current = controller;
    const timer = setTimeout(() => controller.abort(), 10000);
    gameRequest("onboarding", { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setSeen(data[seenKey]); })
      // Help remains available if this optional check fails; the story can still be read.
      .catch(() => {})
      .finally(() => clearTimeout(timer));
    return () => { clearTimeout(timer); controller.abort(); };
  }, [user?.id, seenKey]);

  useEffect(() => () => { saveRequest.current?.abort(); saveRequest.current = null; }, []);

  function dismiss() {
    if (!user && !replay) {
      if (writeGuestGuide(seenKey)) guestGuidesSeen.delete(seenKey);
      else guestGuidesSeen.add(seenKey);
      setSeen(true);
    }
    setRequested(false);
    setDismissed(true);
    setError("");
  }

  async function finish() {
    if (saveRequest.current) return;
    if (!user || replay || seen) { dismiss(); return; }
    statusRequest.current?.abort();
    const controller = new AbortController();
    saveRequest.current = controller;
    const timer = setTimeout(() => controller.abort(), 10000);
    setSaving(true);
    setError("");
    try {
      const data = await completeGuide(seenKey, { signal: controller.signal });
      if (!controller.signal.aborted) { setSeen(data[seenKey]); dismiss(); }
    } catch {
      if (saveRequest.current === controller) setError("Your guide preference could not be saved. Please try again.");
    } finally {
      clearTimeout(timer);
      if (saveRequest.current === controller) { saveRequest.current = null; setSaving(false); }
    }
  }

  return (
    <>
      <button ref={trigger} className={`${triggerClassName} story-guide__trigger`} type="button" disabled={!ready}
        aria-label={label} aria-haspopup="dialog" title={label} onClick={() => { onOpen?.(); setRequested(true); }}>?</button>
      {open && createPortal(
        <GuideDialog steps={steps} canvasRef={canvasRef} trigger={trigger}
          saving={saving} error={error} onClose={finish} onDismiss={dismiss} />,
        document.body,
      )}
    </>
  );
}

function GuideDialog({ steps, canvasRef, trigger, saving, error, onClose, onDismiss }) {
  const [index, setIndex] = useState(0);
  const [layout, setLayout] = useState(null);
  const dialog = useRef(null);
  const note = useRef(null);
  const title = useRef(null);
  const id = useId();
  const step = steps[index];

  useEffect(() => {
    const element = dialog.current;
    return () => {
      element.close();
      if (trigger.current?.isConnected) trigger.current.focus({ preventScroll: true });
    };
  }, [trigger]);

  useEffect(() => {
    // Parent canvas refs are attached after child layout effects on a fresh route.
    const canvas = canvasRef.current;
    const target = canvas?.querySelector(`[data-guide="${step.target}"]`);
    if (!target) return;
    if (!dialog.current.open) dialog.current.showModal();
    function measure() {
      const frame = canvas.getBoundingClientRect();
      const rect = target.getBoundingClientRect();
      const paper = note.current.getBoundingClientRect();
      const bounds = { left: Math.max(8, frame.left + 10), right: Math.min(innerWidth - 8, frame.right - 10), top: 12, bottom: innerHeight - 12 };
      const focus = {
        left: Math.max(bounds.left, rect.left - 6), top: Math.max(8, rect.top - 6),
        right: Math.min(bounds.right, rect.right + 6), bottom: Math.min(innerHeight - 8, rect.bottom + 6),
      };
      const centerX = (focus.left + focus.right) / 2;
      const centerY = (focus.top + focus.bottom) / 2;
      const gap = 20;
      const sides = [
        { side: "right", fits: bounds.right - focus.right >= paper.width + gap, x: focus.right + gap, y: centerY - paper.height / 2 },
        { side: "above", fits: focus.top - bounds.top >= paper.height + gap, x: centerX - paper.width / 2, y: focus.top - paper.height - gap },
        { side: "below", fits: bounds.bottom - focus.bottom >= paper.height + gap, x: centerX - paper.width / 2, y: focus.bottom + gap },
      ];
      const position = sides.find(({ fits }) => fits)
        || sides[focus.top - bounds.top >= bounds.bottom - focus.bottom ? 1 : 2];
      const x = Math.max(bounds.left, Math.min(position.x, bounds.right - paper.width));
      const y = Math.max(bounds.top, Math.min(position.y, bounds.bottom - paper.height));
      const from = position.side === "right" ? [x, Math.max(y + 24, Math.min(centerY, y + paper.height - 24))]
        : [x + paper.width / 2, position.side === "above" ? y + paper.height : y];
      const to = position.side === "right" ? [focus.right + 2, centerY]
        : [centerX, position.side === "above"
          ? Math.max(focus.top - 2, Math.min(focus.bottom - 2, y + paper.height + 18))
          : Math.min(focus.bottom + 2, Math.max(focus.top + 2, y - 18))];
      setLayout({ focus, x, y, from, to });
    }
    measure();
    const observer = new ResizeObserver(measure);
    [canvas, target, note.current].forEach((element) => observer.observe(element));
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
    };
  }, [step, canvasRef]);

  const positioned = layout !== null;
  useEffect(() => { if (positioned) title.current?.focus({ preventScroll: true }); }, [index, positioned]);

  return (
    <dialog ref={dialog} className="story-guide" aria-labelledby={`${id}-title`} aria-describedby={`${id}-copy`}
      onCancel={(event) => { event.preventDefault(); onClose(); }}>
      {layout && <>
        <div className="story-guide__spotlight" aria-hidden="true" style={{
          left: layout.focus.left, top: layout.focus.top,
          width: Math.max(0, layout.focus.right - layout.focus.left), height: Math.max(0, layout.focus.bottom - layout.focus.top),
        }} />
        <svg className="story-guide__arrow" aria-hidden="true">
          <defs><marker id={`${id}-arrow`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 1 1 L 9 5 L 1 9" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </marker></defs>
          <path d={`M ${layout.from.join(" ")} L ${layout.to.join(" ")}`} markerEnd={`url(#${id}-arrow)`} />
        </svg>
      </>}
      <section ref={note} className="story-guide__note" style={{ left: layout?.x ?? 0, top: layout?.y ?? 0, visibility: layout ? "visible" : "hidden" }}>
        <div className="story-guide__paper">
          <header className="story-guide__eyebrow"><span>Field notes</span><span>{index + 1} / {steps.length}</span></header>
          <h2 ref={title} tabIndex={-1} id={`${id}-title`}>{step.title}</h2>
          <p id={`${id}-copy`}>{step.text}</p>
          {saving && <p className="story-guide__feedback" role="status">Saving…</p>}
          {error && <div className="story-guide__feedback">
            <p role="alert">{error}</p>
            <button type="button" onClick={onClose}>Retry</button>
            <button type="button" onClick={onDismiss}>Close for now</button>
          </div>}
          <footer className="story-guide__actions">
            <button type="button" className="story-guide__skip" disabled={saving} onClick={onClose}>Skip</button>
            {index > 0 && <button type="button" disabled={saving} onClick={() => setIndex((value) => value - 1)}>Back</button>}
            <button type="button" className="story-guide__next" disabled={saving} onClick={() => index === steps.length - 1 ? onClose() : setIndex((value) => value + 1)}>
              {index === steps.length - 1 ? "Got it" : "Next →"}
            </button>
          </footer>
        </div>
      </section>
    </dialog>
  );
}
