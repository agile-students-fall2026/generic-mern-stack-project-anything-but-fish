import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { recoverWithSecurityQuestion } from "../lib/security-questions-api";
import AuthPage from "./AuthPage";
import SecurityQuestionPopup from "./SecurityQuestionPopup";

const fields = [
  { name: "email", label: "Email", type: "email", autoComplete: "username", autoCapitalize: "none", spellCheck: false, maxLength: 254, required: true },
];

export default function PasswordRecovery() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [securityChoice, setSecurityChoice] = useState(null);
  const [popupOpen, setPopupOpen] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (!securityChoice) { setError("Answer your security question first."); return; }
    const email = new FormData(event.currentTarget).get("email").trim();
    setBusy(true); setError("");
    try {
      const token = await recoverWithSecurityQuestion({ email, ...securityChoice });
      navigate(`/reset-password?token=${encodeURIComponent(token)}`, { replace: true });
    } catch (error) {
      setError(error.message);
      setBusy(false);
    }
  }

  return (
    <>
      <AuthPage
        variant="recovery"
        title="Password Recovery"
        fields={fields}
        onSubmit={submit}
        onInput={() => setError("")}
        busy={busy}
        error={error}
        buttonLabel="Reset password"
        busyLabel="Checking your answer…"
        footer={(
          <>
            <Link to="/login">Login</Link>
            <Link to="/register">Register</Link>
            <Link to="/">Home</Link>
          </>
        )}
      >
        <button
          type="button"
          className="auth-page__security-question"
          aria-haspopup="dialog"
          disabled={busy}
          onClick={() => setPopupOpen(true)}
        >
          {securityChoice ? "Security question answered ✓ (change)" : "Answer your security question *"}
        </button>
      </AuthPage>
      <SecurityQuestionPopup
        open={popupOpen}
        initial={securityChoice}
        intro="Choose the question you picked when you registered, and answer it."
        onClose={() => setPopupOpen(false)}
        onSave={(choice) => { setSecurityChoice(choice); setPopupOpen(false); setError(""); }}
      />
    </>
  );
}
