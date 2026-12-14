import { routePath } from "../../../../dist/features/route-path.js";
import { loadRepository } from "../../../../dist/features/github/github-data.js";
import { diffRepository, readSnapshot, writeSnapshot } from "../../../../dist/features/notification-data.js";
import { demoActive } from "../../../../dist/features/cloud/account-session.js";
import { userKey, myNames } from "./identity.js";

/** Applies fabricated changes (made by someone else) on top of the sample repository so the normal diff path can be tested. @param {object} data Sample repository. @param {object} extra Overlay. @returns {object} Repository. */
export function withOverlay(data, extra) {
  if (!extra) return data;
  const pulls = [...(extra.pulls || []), ...data.pulls].map((p) => (extra.pullState?.[p.number] ? { ...p, ...extra.pullState[p.number] } : p));
  const issues = [...(extra.issues || []), ...data.issues].map((i) => (extra.issueState?.[i.number] ? { ...i, ...extra.issueState[i.number] } : i));
  return { ...data, commits: [...data.commits, ...(extra.commits || [])], pulls, issues };
}

/** Diffs each project's repository against the last-seen snapshot, on start and every minute for real (non-sample) data. @returns {Function} Stop. */
export function startGithubWatcher({ getWorkspace, subscribe, notify, interval = 60000 }) {
  const overlays = new Map(), known = new Set();
  let stopped = false;
  async function check(project) {
    let result; try { result = await loadRepository(project); } catch { return; }
    if (stopped || result.status !== "ready") return;
    const data = result.data.sample ? withOverlay(result.data, overlays.get(project.id)) : result.data, user = userKey();
    const { snapshot, events } = diffRepository(readSnapshot(user, project.id), data, { projectId: project.id, projectName: project.name, me: myNames() });
    writeSnapshot(user, project.id, snapshot);
    for (const e of events) notify(e);
  }
  const sweep = (onlyNew) => { for (const p of getWorkspace().projects || []) { if (onlyNew && known.has(p.id)) continue; known.add(p.id); check(p); } };
  sweep(false);
  const timer = setInterval(() => { if (!document.hidden && !demoActive()) sweep(false); }, interval), off = subscribe(() => sweep(true));

  /** Dev helper: fabricates an event by another person in the sample repository. */
  async function simulate(kind = "commit") {
    const ws = getWorkspace(), id = routePath().match(/^\/project\/([^/?]+)/)?.[1], project = ws.projects.find((p) => p.id === id) || ws.projects[0];
    if (!project) return;
    const base = await loadRepository(project); if (base.status !== "ready") return;
    const o = overlays.get(project.id) || overlays.set(project.id, { commits: [], pulls: [], issues: [], pullState: {}, issueState: {} }).get(project.id);
    const data = withOverlay(base.data, o), now = Date.now(), stamp = (Math.random() * 1e6) | 0, person = { login: "maya", name: "Maya Chen" };
    const openPull = data.pulls.find((p) => p.state === "open"), openIssue = data.issues.find((i) => i.state === "open");
    const newPull = () => { const n = Math.max(...data.pulls.map((p) => p.number), 0) + 1; o.pulls.unshift({ number: n, title: `Try ${["a new layout", "faster sync", "cleaner copy"][stamp % 3]}`, state: "open", draft: false, author: person.login, head: "feature/demo", base: "main", checks: "passing", updated: now, url: "https://github.com/" }); };
    const newIssue = () => { const n = Math.max(...data.issues.map((i) => i.number), 0) + 1; o.issues.unshift({ number: n, title: `Wrong colour in ${["sidebar", "calendar", "chat"][stamp % 3]}`, state: "open", author: person.login, labels: ["bug"], assignee: "", updated: now, url: "https://github.com/" }); };
    if (kind === "commit") o.commits.push({ sha: `sim${stamp.toString(16)}${now.toString(16)}`.padEnd(40, "0"), message: `Fix ${["billing page", "sync engine", "onboarding"][stamp % 3]}`, author: person, date: now, parents: [data.commits.at(-1).sha], branch: "main", direct: true });
    else if (kind === "pull-request" || kind === "pr") newPull();
    else if (kind === "issue") newIssue();
    else if (kind === "merged" || kind === "closed") { if (openPull) o.pullState[openPull.number] = { state: kind, updated: now }; else newPull(); }
    else if (kind === "resolved") { if (openIssue) o.issueState[openIssue.number] = { state: "closed", updated: now }; else newIssue(); }
    await check(project);
  }
  if (demoActive() || /[?&]demo=1\b/.test(location.search + location.hash)) window.noxSimulateGithubEvent = simulate;
  return () => { stopped = true; clearInterval(timer); off(); if (window.noxSimulateGithubEvent === simulate) delete window.noxSimulateGithubEvent; };
}
