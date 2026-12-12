import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useWorkspace } from "../../core/workspace.js";
import { audience } from "./plan.js";

const WEEK = 7 * 24 * 60 * 60 * 1000;
/** [guest message, free-plan message] per page. Every claim matches the plan table in plans.js. */
const MESSAGES = {
  home: ["Your work only lives in this browser. A free account backs it up and syncs it with Android.", "Keep secrets with your work: the encrypted vault comes with Premium."],
  projects: ["Guests get 1 project. A free account gives you 3.", "Free stops at 3 projects. Premium gives you 10, with 25 people."],
  docs: ["Sync your documents to your phone with a free account.", "Writing something big? Premium documents can be 4× larger."],
  chats: ["Chat with your team by creating a free account.", "Message people directly and send invitations with Premium."],
};

/** A small, dismissible nudge about what the person doesn't have yet. Hidden for paid plans and the demo. */
export default function Upsell({ page }) {
  const navigate = useNavigate();
  useWorkspace((w) => w.projects.length); // re-check when the account changes the workspace
  const [, setClosed] = useState(0);
  const who = audience(), text = MESSAGES[page]?.[who === "guest" ? 0 : 1], key = `nox.upsell.${page}`;
  let until = 0;
  try { until = Number(localStorage.getItem(key)) || 0; } catch {}
  if (!text || (who !== "guest" && who !== "free") || until > Date.now()) return null;
  return (
    <aside className="nox-upsell" aria-label="Upgrade suggestion">
      <span>{text}</span>
      <button type="button" className="button primary" onClick={() => navigate(who === "guest" ? "/signup" : "/plans")}>{who === "guest" ? "Create free account" : "See Premium"}</button>
      <button type="button" className="nox-upsell-x" aria-label="Dismiss for a week" onClick={() => { try { localStorage.setItem(key, String(Date.now() + WEEK)); } catch {} setClosed((n) => n + 1); }}>×</button>
    </aside>
  );
}
