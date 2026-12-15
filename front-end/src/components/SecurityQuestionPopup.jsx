import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getSecurityQuestions } from "../lib/security-questions-api";
import "./SecurityQuestionPopup.css";

// Lets the user pick one security question and answer it. It only hands the choice back through onSave;
// the caller decides when to send it to the server. Rendered into <body> so it never nests inside another form.
export default function SecurityQuestionPopup({
  open, initial, onSave, onClose, intro = "Choose one question. You'll answer it if you forget your password.",
}) {
  const dialog = useRef(null);
  const [questions, setQuestions] = useState([]);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (!open || questions.length) return undefined;
    const controller = new AbortController();
    setLoadError("");
    getSecurityQuestions({ signal: controller.signal })
      .then(setQuestions)
      .catch((error) => { if (!controller.signal.aborted) setLoadError(error.message); });
    return () => controller.abort();
  }, [open, questions.length]);

  useEffect(() => {
    const node = dialog.current;
    if (!node) return undefined;
    const previousFocus = document.activeElement;
    if (open && !node.open) node.showModal();
    if (!open && node.open) node.close();
    return () => {
      if (open && previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, [open]);

  function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const answer = form.get("answer").trim();
    if (!answer) {
      event.currentTarget.elements.namedItem("answer").setCustomValidity("Enter an answer.");
      event.currentTarget.reportValidity();
      return;
    }
    onSave({ questionId: form.get("questionId"), answer });
  }

  return createPortal(
    <dialog
      ref={dialog}
      className="security-popup"
      aria-labelledby="security-popup-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
    >
      {open && (
        <form className="security-popup__form" onSubmit={submit}
          onInput={(event) => event.target.setCustomValidity?.("")}>
          <header className="security-popup__header">
            <h2 id="security-popup-title">Security question</h2>
            <button type="button" className="security-popup__close" aria-label="Close" onClick={onClose}>×</button>
          </header>
          <p className="security-popup__intro">{intro}</p>

          {loadError ? <p className="security-popup__error" role="alert">{loadError}</p> : <>
            <label htmlFor="security-popup-question">Question</label>
            <select id="security-popup-question" name="questionId" required
              defaultValue={initial?.questionId ?? ""} disabled={!questions.length}>
              <option value="" disabled>{questions.length ? "Choose a question" : "Loading questions…"}</option>
              {questions.map(({ id, text }) => <option key={id} value={id}>{text}</option>)}
            </select>

            <label htmlFor="security-popup-answer">Answer</label>
            <input id="security-popup-answer" name="answer" type="text" autoComplete="off" maxLength={100} required
              defaultValue={initial?.answer ?? ""} />

            <button type="submit" className="security-popup__save" disabled={!questions.length}>Save</button>
          </>}
        </form>
      )}
    </dialog>,
    document.body,
  );
}
