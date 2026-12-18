import { Icon as Glyph } from "../shell/ShellParts.jsx";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useWorkspace } from "../../core/workspace.js";
import { audience } from "./plan.js";

const WEEK = 7 * 24 * 60 * 60 * 1000;
/** [guest message, free-plan message] per page. Every claim matches the plan table in plans.js. */
const MESSAGES = {
  home: ["Your work only lives in this browser. A free account backs it up (200 MB pooled) and syncs with Android.", "Keep secrets safe: Premium adds the encrypted vault (10 keys/project), DMs, and 2 GB pooled storage."],
  projects: ["Guests save locally only with no sync or backup. Create a free account for 5 synced projects and project chats.", "Free includes 5 projects (up to 5 people each). Upgrade to Premium for unlimited projects and 15 people each."],
  docs: ["Sync your documents and spreadsheets to your phone with a free account.", "Writing something big? Premium notes hold 4× more (4 MB) with 2 GB pooled storage."],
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
      <button type="button" className="nox-upsell-x" aria-label="Dismiss for a week" onClick={() => { try { localStorage.setItem(key, String(Date.now() + WEEK)); } catch {} setClosed((n) => n + 1); }}><Glyph name="close" /></button>
    </aside>
  );
}
