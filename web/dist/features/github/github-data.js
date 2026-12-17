import { demoActive } from "../cloud/account-session.js";

/** Normalised repository snapshot: { repo, pulls, issues, branches, commits }. Commits carry parents so the graph can be drawn. */
const DAY = 86400000;

/** Adds sample line counts and changed files to each commit, seeded from its id so the rest of the sample does not move. "previous" is who changed the file before. */
function addSampleChanges(commits) {
  const paths = ["src/app.js", "src/routes.js", "src/billing/checkout.js", "src/billing/invoice.js", "src/sync/engine.js", "src/sync/queue.js", "src/search/index.js", "src/ui/Sidebar.jsx", "src/ui/TaskBoard.jsx", "src/ui/Calendar.jsx", "src/auth/session.js", "src/vault/crypto.js", "styles/theme.css", "styles/layout.css", "docs/api.md", "tests/sync.test.js", "tests/billing.test.js", "package.json"];
  const files = new Map();
  for (const c of [...commits].sort((a, b) => a.date - b.date)) {
    let seed = parseInt(c.sha.slice(0, 8), 16); const next = (n) => (seed = (seed * 1664525 + 1013904223) >>> 0, Math.floor(seed / 4294967296 * n));
    const picked = new Set(), count = 1 + next(next(8) === 0 ? 12 : 4);
    while (picked.size < count) picked.add(paths[next(paths.length)]);
    c.files = [...picked].map((path) => {
      const before = files.get(path), additions = 1 + next(before ? 60 : 180), deletions = before ? Math.min(next(30), before.lines) : 0;
      const lines = (before?.lines ?? 0) + additions - deletions;
      files.set(path, { lines, author: c.author.name });
      return { path, status: before ? "modified" : "added", additions, deletions, lines, previous: before?.author ?? "" };
    });
    c.stats = c.files.reduce((t, f) => ({ additions: t.additions + f.additions, deletions: t.deletions + f.deletions }), { additions: 0, deletions: 0 });
  }
}

/** Builds a believable sample repository (about 400 commits, a dozen branches, six people) used in demo mode. @returns {object} Snapshot. */
export function sampleRepository() {
  const now = Date.now(), people = [["maya", "Maya Chen"], ["alex", "Alex Morgan"], ["sam", "Sam Rivera"], ["priya", "Priya Patel"], ["jordan", "Jordan Lee"], ["noor", "Noor Haddad"]];
  let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296, pick = a => a[Math.floor(rnd() * a.length)];
  const verbs = ["Add", "Fix", "Update", "Refactor", "Polish", "Improve", "Document", "Test"], things = ["billing page", "sync engine", "onboarding", "search index", "sidebar", "task board", "invite flow", "notifications", "export", "dark theme", "keyboard shortcuts", "calendar", "vault dialog", "chat composer", "image upload", "analytics", "settings", "mobile layout", "a11y labels", "build script"];
  const names = ["feature/billing", "feature/sync", "fix/mobile-nav", "feature/search", "docs/api", "feature/onboarding", "fix/invite-bug", "feature/calendar", "chore/deps", "feature/vault", "fix/a11y", "feature/export"];
  const commits = [], total = 400, span = 130; let n = 0, t = now - span * DAY;
  const make = (branch, who, message, date, parents, extra = {}) => { const sha = (0x2b7e151 + (++n) * 104729).toString(16).padStart(8, "0").slice(-8) + "c".repeat(32); commits.push({ sha, message, author: { login: people[who][0], name: people[who][1] }, date, parents: parents.map(i => commits[i].sha), branch, ...extra }); return commits.length - 1; };
  let mainTip = make("main", 0, "Initial project setup", t, []);
  const open = []; let nextBranch = 0, prNumber = 20; const pulls = [], issues = [];
  while (commits.length < total) {
    t += (span * DAY / total) * (0.4 + rnd() * 1.2); if (t > now - 0.1 * DAY) t = now - 0.1 * DAY - (total - commits.length) * 1000;
    const r = rnd();
    if (r < 0.1 && nextBranch < names.length) { const b = names[nextBranch++], who = Math.floor(rnd() * people.length); open.push({ name: b, who, tip: make(b, who, `${pick(verbs)} ${pick(things)}`, t, [mainTip]), left: 8 + Math.floor(rnd() * 14) }); }
    else if (open.length && r < 0.62) { const o = pick(open); o.tip = make(o.name, rnd() < .8 ? o.who : Math.floor(rnd() * people.length), `${pick(verbs)} ${pick(things)}`, t, [o.tip]); if (--o.left <= 0 && (open.length > 3 || nextBranch < names.length)) { const m = make("main", Math.floor(rnd() * people.length), `Merge pull request #${++prNumber} from ${o.name}`, t + 3600000, [mainTip, o.tip], { merge: true }); mainTip = m; pulls.push({ number: prNumber, title: `${pick(verbs)} ${pick(things)}`, state: "merged", draft: false, author: people[o.who][0], head: o.name, base: "main", checks: "passing", updated: t, url: "https://github.com/" }); open.splice(open.indexOf(o), 1); } }
    else { mainTip = make("main", Math.floor(rnd() * people.length), `${pick(verbs)} ${pick(things)}`, t, [mainTip], { direct: true }); }
  }
  for (const o of open.slice(0, 3)) pulls.unshift({ number: ++prNumber, title: `${pick(verbs)} ${pick(things)}`, state: "open", draft: rnd() < .3, author: people[o.who][0], head: o.name, base: "main", checks: pick(["passing", "pending", "passing"]), updated: now - rnd() * 3 * DAY, url: "https://github.com/" });
  for (let i = 0; i < 14; i++) issues.push({ number: 100 + i, title: `${pick(["Crash when", "Slow while", "Confusing text in", "Missing option for", "Wrong colour in"])} ${pick(things)}`, state: i < 6 ? "open" : "closed", author: people[i % people.length][0], labels: [pick(["bug", "enhancement", "question", "design"])], assignee: i % 3 ? people[(i + 2) % people.length][0] : "", updated: now - (i + 1) * 2.3 * DAY, url: "https://github.com/" });
  addSampleChanges(commits);
  const tipOf = new Map(); for (const c of commits) tipOf.set(c.branch, c);
  const branches = [...tipOf].map(([name, c]) => ({ name, sha: c.sha, default: name === "main", author: c.author, date: c.date, ahead: name === "main" ? 0 : commits.filter(x => x.branch === name).length }));
  return { sample: true, repo: { owner: "nox-demo", name: "website-relaunch", url: "https://github.com/", defaultBranch: "main", private: false }, branches, commits, pulls, issues };
}

/** Loads the repository linked to a project. Demo mode uses the sample; otherwise the NOX GitHub service is asked. @param {object} project Project record. @returns {Promise<object>} { status, data?, message? }. */
export async function loadRepository(project) {
  if (demoActive()) return { status: "ready", data: sampleRepository() };
  try {
    const response = await fetch(`/api/github/project/${encodeURIComponent(project.id)}`, { credentials: "same-origin", headers: { Accept: "application/json" } });
    if (response.status === 401) return { status: "signin" };
    if (response.status === 404 || response.status === 501) return { status: "unavailable" };
    if (response.status === 204) return { status: "unlinked" };
    if (!response.ok) return { status: "error", message: "GitHub could not be reached. Try again in a moment." };
    return { status: "ready", data: await response.json() };
  } catch { return { status: "unavailable" }; }
}

/** Allows only genuine GitHub web addresses for outward links. @param {string} url Candidate URL. @returns {string} Safe URL or "". */
export function githubUrl(url) { try { const u = new URL(url); return u.protocol === "https:" && u.hostname === "github.com" && !u.username ? u.href : ""; } catch { return ""; } }
