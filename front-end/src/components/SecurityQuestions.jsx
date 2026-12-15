import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getSecurityQuestions, saveSecurityQuestion } from "../lib/security-questions-api";
import "./SecurityQuestions.css";

export default function SecurityQuestions() {
  const navigate = useNavigate();
  const [questions, setQuestions] = useState([]);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    getSecurityQuestions({ signal: controller.signal })
      .then(setQuestions)
      .catch((error) => { if (!controller.signal.aborted) setLoadError(error.message); });
    return () => controller.abort();
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true); setError(""); setStatus("");
    try {
      const { message } = await saveSecurityQuestion({
        questionId: form.get("questionId"),
        answer: form.get("answer"),
        password: form.get("password"),
      });
      setStatus(message || "Your security question is saved.");
      setTimeout(() => navigate("/starting", { replace: true }), 1200);
    } catch (error) {
      setError(error.message);
      setBusy(false);
    }
  }

  return (
    <main className="security-questions">
      <form className="security-questions__card" onSubmit={submit} aria-busy={busy}>
        <h1>Security question</h1>
        <p className="security-questions__intro">
          Choose one question and answer it. If you forget your password, you can answer it to reset your password.
        </p>

        {loadError ? <p className="security-questions__error" role="alert">{loadError}</p> : <>
          <label htmlFor="security-question">Question</label>
          <select id="security-question" name="questionId" required defaultValue="" disabled={busy || !questions.length}>
            <option value="" disabled>{questions.length ? "Choose a question" : "Loading questions…"}</option>
            {questions.map(({ id, text }) => <option key={id} value={id}>{text}</option>)}
          </select>

          <label htmlFor="security-answer">Answer</label>
          <input id="security-answer" name="answer" type="text" autoComplete="off" maxLength={100} required disabled={busy} />
          <p className="security-questions__help">Capital letters and extra spaces don't matter.</p>

          <label htmlFor="security-password">Current password</label>
          <input id="security-password" name="password" type="password" autoComplete="current-password"
            maxLength={128} required disabled={busy} />

          <button type="submit" disabled={busy || !questions.length}>{busy && !status ? "Saving…" : "Save"}</button>
        </>}

        {error && <p className="security-questions__error" role="alert">{error}</p>}
        {status && <p className="security-questions__status" role="status">{status}</p>}

        <nav className="security-questions__footer" aria-label="Account navigation">
          <Link to="/starting">Skip for now</Link>
        </nav>
      </form>
    </main>
  );
}
