import { useState } from "react";
import { Link } from "react-router-dom";
import { update } from "../../core/workspace.js";
import { removeSampleProject } from "../../../../dist/features/cloud/starter-workspace.js";
import "./onboarding.css";

const TOUR_STOPS = [
  { key: "home", title: "Home", href: "/", body: "Your overview of active projects, assigned tasks, onboarding checklist, and activity feed." },
  { key: "projects", title: "Projects", href: "/projects", body: "Manage backlogs, sprints, Kanban boards, encrypted vaults, and team permissions." },
  { key: "insights", title: "Insights", href: "/insights", body: "Review story point progress, charts, and cycle metrics across your projects." },
  { key: "chats", title: "Chats", href: "/chats", body: "Discuss work with your team, mention @teammates, and link #project documents directly." },
];

/** Dismissible first-run checklist, guided navigation tour, and one-click sample project cleanup. */
export default function OnboardingCard({ state }) {
  const [tourStep, setTourStep] = useState(0);
  const onboarding = state.onboarding || {};
  const checklistDismissed = !!onboarding.checklistDismissed;
  const tourDismissed = !!onboarding.tourDismissed;
  const sampleProject = (state.projects || []).find((p) => p?.isSample || p?.name === "Getting Started");
  if (checklistDismissed && tourDismissed && !sampleProject) return null;

  const realProjects = (state.projects || []).filter((p) => !p.cloudChatOnly && !p.isSample && p.name !== "Getting Started");
  const primaryProject = realProjects[0] || sampleProject || state.projects?.[0];
  const primaryId = primaryProject?.id ? encodeURIComponent(primaryProject.id) : "";
  const invitedSomeone = (state.projects || []).some((p) => (p.members || []).length > 1 || (p.pendingInvites || []).length > 0);
  const stepsDone = onboarding.steps || {};

  const steps = [
    { id: "project", label: "Create a project", href: "/projects?new=1", done: !!stepsDone.project || realProjects.length > 0 },
    { id: "task", label: "Add a task", href: primaryId ? `/project/${primaryId}/backlog` : "/projects", done: !!stepsDone.task || (state.tasks || []).some((t) => !sampleProject || t.project !== sampleProject.id) },
    { id: "invite", label: "Invite a teammate", href: primaryId ? `/project/${primaryId}/summary` : "/projects", done: !!stepsDone.invite || invitedSomeone },
    { id: "board", label: "Try the board", href: primaryId ? `/project/${primaryId}/board` : "/projects", done: !!stepsDone.board },
    { id: "docs", label: "Open Docs", href: "/docs", done: !!stepsDone.docs },
  ];
  const completedCount = steps.filter((s) => s.done).length;
  const percent = Math.round((completedCount / steps.length) * 100);

  const toggleStep = (id, nextVal) => update((d) => {
    d.onboarding ||= {};
    d.onboarding.steps ||= {};
    d.onboarding.steps[id] = nextVal;
  });
  const dismissChecklist = () => update((d) => {
    d.onboarding ||= {};
    d.onboarding.checklistDismissed = true;
  });
  const dismissTour = () => update((d) => {
    d.onboarding ||= {};
    d.onboarding.tourDismissed = true;
  });
  const dropSample = () => update((d) => {
    removeSampleProject(d);
  });

  const stop = TOUR_STOPS[tourStep];
  return (
    <section className="nox-onboarding-card" aria-label="Getting started">
      {!checklistDismissed && (
        <>
          <div className="nox-onboarding-top">
            <div>
              <h2>Getting started ({completedCount}/{steps.length})</h2>
              <p>Complete these quick steps at your own pace. Progress saves automatically.</p>
            </div>
            <div className="nox-onboarding-controls">
              {sampleProject && <button type="button" className="button secondary" onClick={dropSample}>Remove sample project</button>}
              <button type="button" className="button secondary" onClick={dismissChecklist}>Dismiss checklist</button>
            </div>
          </div>
          <div className="nox-onboarding-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="Onboarding progress">
            <i style={{ width: `${percent}%` }} />
          </div>
          <ul className="nox-onboarding-steps">
            {steps.map((s) => (
              <li key={s.id} className={`nox-onboarding-step${s.done ? " is-done" : ""}`}>
                <button type="button" className="nox-onboarding-check" aria-pressed={s.done} aria-label={`Mark "${s.label}" ${s.done ? "incomplete" : "complete"}`} onClick={() => toggleStep(s.id, !s.done)}>
                  {s.done ? "✓" : ""}
                </button>
                <Link className="nox-onboarding-step-link" to={s.href}>{s.label}</Link>
              </li>
            ))}
          </ul>
        </>
      )}

      {checklistDismissed && sampleProject && (
        <div className="nox-onboarding-top">
          <div>
            <h2>Sample project active</h2>
            <p>You can remove the pre-filled “Getting Started” sample project anytime in one click.</p>
          </div>
          <button type="button" className="button secondary" onClick={dropSample}>Remove sample project</button>
        </div>
      )}

      {!tourDismissed && (
        <div className="nox-tour-banner" role="region" aria-label="Quick workspace tour">
          <div className="nox-tour-copy">
            <strong>Tour {tourStep + 1}/{TOUR_STOPS.length} · <Link to={stop.href}>{stop.title}</Link></strong>
            <span>{stop.body}</span>
          </div>
          <div className="nox-tour-actions">
            {tourStep > 0 && <button type="button" className="button secondary" onClick={() => setTourStep((n) => n - 1)}>Back</button>}
            {tourStep < TOUR_STOPS.length - 1
              ? <button type="button" className="button primary" onClick={() => setTourStep((n) => n + 1)}>Next: {TOUR_STOPS[tourStep + 1].title}</button>
              : <button type="button" className="button primary" onClick={dismissTour}>Done</button>}
            <button type="button" className="button secondary" onClick={dismissTour}>Skip tour</button>
          </div>
        </div>
      )}
    </section>
  );
}
