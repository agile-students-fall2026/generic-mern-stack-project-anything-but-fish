import { Link } from "react-router-dom";
import AuthPage from "./AuthPage";

export default function ResetConfirmation() {
  return (
    <AuthPage variant="confirmation" title="Password Reset" hideControls>
      <div className="auth-page__confirmation" role="status">
        <h1>Password Reset</h1>
        Your password has been reset. Log in with your new password.
      </div>
      <Link className="auth-page__note-link" to="/login">Login</Link>
    </AuthPage>
  );
}
