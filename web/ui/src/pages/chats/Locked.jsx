import { useNavigate } from "react-router-dom";
import { audience } from "../../components/welcome/plan.js";

/** Shown instead of chats to guests and free accounts: nothing of the chat screen is rendered. */
export default function Locked() {
  const navigate = useNavigate(), guest = audience() === "guest";
  return (
    <section className="nox-locked" aria-labelledby="chats-locked-title">
      <span className="nox-locked-icon" aria-hidden="true"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="11" width="16" height="10" rx="2.5" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg></span>
      <h1 id="chats-locked-title">Chats are locked</h1>
      <p>Team chats and messages are for <strong>Premium and above</strong>.{guest ? " Sign in if you already have a paid plan." : ""}</p>
      <div>
        <button type="button" className="button primary" onClick={() => navigate("/plans")}>View plans for messages</button>
        {guest && <button type="button" className="button secondary" onClick={() => navigate("/login")}>Sign in</button>}
      </div>
    </section>
  );
}
