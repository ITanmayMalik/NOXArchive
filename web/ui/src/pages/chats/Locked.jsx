import { useNavigate } from "react-router-dom";

/** Shown instead of chats to guests: nothing of the chat screen is rendered and no Firebase chat requests run. */
export default function Locked() {
  const navigate = useNavigate();
  return (
    <section className="nox-locked" aria-labelledby="chats-locked-title">
      <span className="nox-locked-icon" aria-hidden="true"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="11" width="16" height="10" rx="2.5" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg></span>
      <h1 id="chats-locked-title">Chats require an account</h1>
      <p>Guest mode runs locally with no server chats. Create a <strong>free account</strong> for project chats, or upgrade to <strong>Premium</strong> for direct messages and standalone group chats.</p>
      <div>
        <button type="button" className="button primary" onClick={() => navigate("/signup")}>Create free account</button>
        <button type="button" className="button secondary" onClick={() => navigate("/plans")}>View plans</button>
        <button type="button" className="button secondary" onClick={() => navigate("/login")}>Sign in</button>
      </div>
    </section>
  );
}
