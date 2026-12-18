import { useState } from "react";
import { Link } from "react-router-dom";
import { CARD_PLANS, price, planStorageLabel } from "./plans/planData.js";
import { useWorkspace } from "../core/workspace.js";
import { downloadWorkspaceExport } from "../core/workspace-export.js";
import "./help.css";

const FEEDBACK_KEY = "nox.feedback.v1";
const BROKEN_KEY = "nox.brokenRoutes.v1";
const SUPPORT_EMAIL = "info@noxstdio.com";

const CHANGELOG = [
  {
    date: "2026-12-17",
    title: "Guided welcome, stricter names & project logos",
    detail: "New accounts now set up in five short steps with a progress bar, a month/day/year date of birth picker and tap-to-choose survey answers. Usernames and display names need 4 or more characters and reserved or abusive names are refused. Projects can use your own uploaded logo instead of a symbol, and the sidebar can be resized by dragging its edge on every page.",
  },
  {
    date: "2026-12-17",
    title: "Calmer settings, safer vault & spreadsheet help",
    detail: "Account & settings has separate Profile, Account, Security, Preferences, Plan and Connections tabs, and project settings group each topic in its own card with icon and color menus. Unsaved changes now ask in their own popup. The vault locks for 5, 10 then 15 minutes after repeated wrong passwords. Formulas colour each cell or range they point at while you type, chat sends with Enter (Shift + Enter for a new line), and board corners are no longer clipped.",
  },
  {
    date: "2026-12-17",
    title: "5-tier CAD plans & project limits",
    detail: "Guest keeps one local project, Free allows 5, Premium 15, and Business and Unlimited Solo have unlimited projects with the same features (Business adds more storage). Storage and vault key limits are pooled per workspace, never multiplied by extra accounts.",
  },
  {
    date: "2026-12-17",
    title: "@mentions, #document links & Mobile Docs",
    detail: "Added @member autocomplete with highlighted chips and jump-to-message alerts across chats, task comments, and doc comments, plus Docs in mobile bottom navigation.",
  },
  {
    date: "2026-12-17",
    title: "Portable exports, recurring tasks & onboarding guide",
    detail: "Added one-click JSON workspace/project exports on every plan, recurring daily/weekly/monthly tasks with due-date reminders, activity feed, and full-image profile re-cropping.",
  },
];

function readJsonList(key) {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

/** In-app Help, Plans & Limits guide, What's New changelog, and Feedback composer. */
export default function Help() {
  const workspace = useWorkspace();
  const [topic, setTopic] = useState("Feature request");
  const [replyEmail, setReplyEmail] = useState("");
  const [message, setMessage] = useState("");
  const [receipt, setReceipt] = useState(() => readJsonList(FEEDBACK_KEY)[0] || null);
  const [copied, setCopied] = useState(false);
  const [broken, setBroken] = useState(() => readJsonList(BROKEN_KEY));

  const submitFeedback = (e) => {
    e.preventDefault();
    const clean = message.trim();
    if (!clean) return;
    const entry = {
      id: `fb-${Date.now().toString(36)}`,
      at: Date.now(),
      topic,
      email: replyEmail.trim(),
      message: clean,
    };
    const prev = readJsonList(FEEDBACK_KEY);
    try { localStorage.setItem(FEEDBACK_KEY, JSON.stringify([entry, ...prev].slice(0, 20))); } catch { /* ignore */ }
    setReceipt(entry);
    setCopied(false);
    setMessage("");
    const subject = encodeURIComponent(`[NOX Archive · ${entry.topic}] ${entry.id}`);
    const body = encodeURIComponent(
      `Reference: ${entry.id}\nTopic: ${entry.topic}\n${entry.email ? `Reply email: ${entry.email}\n` : ""}Message:\n${clean}`,
    );
    window.location.href = `mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`;
  };

  const copyReceipt = async () => {
    if (!receipt) return;
    const text = `[NOX Archive Feedback ${receipt.id}]\nTopic: ${receipt.topic}\n${receipt.email ? `Email: ${receipt.email}\n` : ""}Date: ${new Date(receipt.at).toISOString()}\n\n${receipt.message}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const clearBroken = () => {
    try { localStorage.removeItem(BROKEN_KEY); } catch { /* ignore */ }
    setBroken([]);
  };

  return (
    <div className="nox-help-page">
      <section className="page-heading">
        <nav className="eyebrow functional-breadcrumbs" aria-label="Breadcrumb">
          <ol>
            <li><Link to="/">Home</Link></li>
            <li><span aria-hidden="true">/</span><span aria-current="page">Help &amp; feedback</span></li>
          </ol>
        </nav>
        <div className="heading-row">
          <div>
            <h1>Help, changelog &amp; feedback</h1>
            <p>Plain-language guides, workspace limits, recent updates, and direct support.</p>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            <button type="button" className="button secondary" onClick={() => downloadWorkspaceExport(workspace)}>Export my data</button>
            <Link className="button primary" to="/plans">View plans</Link>
          </div>
        </div>
      </section>

      <div className="nox-help-grid">
        <article className="nox-help-card">
          <h2>Getting started</h2>
          <ul>
            <li><strong>Projects &amp; sprints:</strong> Plan backlog items, assign story points, and drag work across your Kanban board.</li>
            <li><strong>Docs &amp; sheets:</strong> Use Docs on desktop or mobile for rich notes, checklists, folders, and formula spreadsheets.</li>
            <li><strong>Formulas:</strong> Type <code>=SUM(</code> then click or drag cells. Each cell or range you point at is outlined in its own colour.</li>
            <li><strong>Quick linking:</strong> Type <code>#</code> or <code>/</code> in project chat to link a doc; type <code>@</code> to notify teammates.</li>
          </ul>
        </article>
        <article className="nox-help-card">
          <h2>Security, vault &amp; calendar</h2>
          <ul>
            <li><strong>Encrypted vault:</strong> Store environment secrets (`.env`) on Paid plans with 2FA enabled and AES-256-GCM encryption.</li>
            <li><strong>Manual calendar export:</strong> Export or import <code>.ics</code> files whenever you choose — NOX never pollutes teammates’ personal calendars.</li>
            <li><strong>Data portability:</strong> Export your tasks, docs, sheets, and messages anytime — never locked behind a paid tier.</li>
          </ul>
        </article>
        <article className="nox-help-card">
          <h2>Keyboard shortcuts</h2>
          <ul>
            <li><code>Ctrl / Cmd + K</code> — Command search across projects and docs</li>
            <li><code>Enter</code> — Send message in Chats (<code>Shift + Enter</code> for a new line)</li>
            <li><code>/</code> inside Docs — Insert heading, callout, code block, or checklist</li>
            <li><code>@</code> in chat or comments — Mention a teammate</li>
          </ul>
        </article>
      </div>

      <section className="nox-help-section" aria-labelledby="help-plans-heading">
        <div className="nox-help-section-head">
          <div>
            <h2 id="help-plans-heading">Plans &amp; limits in plain language</h2>
            <p className="muted" style={{ margin: "4px 0 0" }}>Storage and project vault key caps are pooled per workspace and project, never multiplied by creating extra accounts.</p>
          </div>
          <Link className="button secondary" to="/plans">Compare all 5 tiers</Link>
        </div>
        <div className="nox-help-plans">
          {CARD_PLANS.map((plan) => (
            <div key={plan.id} className="nox-help-plan-tile">
              <strong>{plan.name}</strong>
              <span>{plan.id === "guest" ? "CA$0 · local only" : `${price(plan.monthlyCents)}/mo`}</span>
              <small>
                {plan.projects === null ? "Unlimited projects" : `${plan.projects} projects`} · {plan.members === null ? "No invites" : `Up to ${plan.members}/project`} · {planStorageLabel(plan)}
                {plan.vaultKeys > 0 ? ` · ${plan.vaultKeys} vault keys/project` : ""}
              </small>
            </div>
          ))}
        </div>
      </section>

      <section className="nox-help-section" aria-labelledby="help-changelog-heading">
        <h2 id="help-changelog-heading">What’s new (Changelog)</h2>
        <ul className="nox-changelog-list">
          {CHANGELOG.map((item) => (
            <li key={item.title}>
              <time dateTime={item.date}>{item.date}</time>
              <strong>{item.title}</strong>
              <p>{item.detail}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="nox-help-section" aria-labelledby="help-feedback-heading">
        <div className="nox-help-section-head">
          <div>
            <h2 id="help-feedback-heading">Send feedback or contact support</h2>
            <p className="muted" style={{ margin: "4px 0 0" }}>Opens a pre-filled email to <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> and saves a local receipt you can copy.</p>
          </div>
        </div>
        <form className="nox-feedback-form" onSubmit={submitFeedback}>
          <div className="nox-help-grid">
            <label>
              Topic
              <select value={topic} onChange={(e) => setTopic(e.target.value)}>
                <option value="Feature request">Feature request</option>
                <option value="Bug report">Bug report</option>
                <option value="Plan / billing">Plan or billing question</option>
                <option value="General">General feedback</option>
              </select>
            </label>
            <label>
              Reply email (optional)
              <input type="email" maxLength={254} placeholder="you@example.com" value={replyEmail} onChange={(e) => setReplyEmail(e.target.value)} />
            </label>
          </div>
          <label>
            What can we improve or fix?
            <textarea rows={4} maxLength={2000} required placeholder="Describe what happened or what you'd like to see next…" value={message} onChange={(e) => setMessage(e.target.value)} />
          </label>
          <div className="nox-feedback-actions">
            <button type="submit" className="button primary" disabled={!message.trim()}>Send feedback via email</button>
            <a className="button secondary" href={`mailto:${SUPPORT_EMAIL}`}>Email support directly</a>
          </div>
        </form>
        {receipt && (
          <div className="nox-feedback-receipt" role="status">
            <p><strong>Receipt saved ({receipt.id})</strong> — Prepared for <strong>{SUPPORT_EMAIL}</strong> on {new Date(receipt.at).toLocaleString()}.</p>
            <div className="nox-feedback-actions">
              <button type="button" className="button secondary" onClick={() => void copyReceipt()}>
                {copied ? "Copied summary" : "Copy feedback summary"}
              </button>
            </div>
          </div>
        )}
        <details className="nox-help-diagnostics">
          <summary>Broken route log ({broken.length})</summary>
          {broken.length ? (
            <>
              <ul>{broken.map((b) => <li key={b.path}><code>{b.path}</code> · {new Date(b.at).toLocaleString()}</li>)}</ul>
              <button type="button" className="button secondary" onClick={clearBroken}>Clear log</button>
            </>
          ) : (
            <p className="muted" style={{ marginTop: "8px" }}>No broken routes recorded in this browser.</p>
          )}
        </details>
      </section>
    </div>
  );
}
