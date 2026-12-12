import { esc } from "../../store.js";
import { loadRepository, githubUrl } from "./github-data.js";
import { renderGraph, authorClass, growNewCommits } from "./github-graph.js";

const TABS = [["graph", "Graph"], ["pulls", "Pull requests"], ["issues", "Issues"], ["branches", "Branches"], ["commits", "Commits"], ["links", "Links"]];
const cache = new Map(), tabByProject = new Map(), subByKey = new Map();
const ago = ms => { const m = (Date.now() - ms) / 60000; if (m < 60) return `${Math.max(1, Math.round(m))} min ago`; if (m < 1440) return `${Math.round(m / 60)} h ago`; const d = Math.round(m / 1440); return d === 1 ? "yesterday" : `${d} days ago`; };
const link = (url, label, cls = "button secondary") => { const u = githubUrl(url); return u ? `<a class="${cls}" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(label)}<span class="sr-only"> (opens GitHub in a new tab)</span></a>` : ""; };
const person = login => `<span class="gh-person ${authorClass(login)}"><i aria-hidden="true"></i>${esc(login)}</span>`;
const shown = new Map(), FIRST = 10, STEP = 20;
/** Shows the first 10 rows, then 20 more each time "See more" is pressed. @param {string} key Paging key. @param {Array} items Rows. @returns {[Array, string]} Visible rows and the button markup. */
const page = (key, items) => { const n = shown.get(key) || FIRST, rest = items.length - n; return [items.slice(0, n), rest > 0 ? `<button type="button" class="button secondary gh-more" data-gh-more="${key}">See ${Math.min(rest, STEP)} more <span>(${rest} left)</span></button>` : ""]; };
const subTabs = (key, current, items) => `<div class="gh-subtabs" role="tablist" aria-label="Filter">${items.map(([id, label, n]) => `<button type="button" role="tab" aria-selected="${id === current}" data-gh-sub="${key}:${id}">${label}<span>${n}</span></button>`).join("")}</div>`;

const panels = {
  pulls: (d, sub = "open") => { const open = d.pulls.filter(p => p.state === "open"), done = d.pulls.filter(p => p.state !== "open"), all = sub === "open" ? open : done, [list, more] = page(`pulls:${sub}`, all);
    return subTabs("pulls", sub, [["open", "Open", open.length], ["merged", "Merged and closed", done.length]]) + (list.length ? `<ul class="gh-list gh-compact">${list.map(p => `<li><div class="gh-item-main"><strong>#${p.number} ${esc(p.title)}</strong><small>${person(p.author)} · ${esc(p.head)} → ${esc(p.base)} · ${ago(p.updated)}</small></div><span class="gh-badge gh-${p.state}${p.draft ? " gh-draft" : ""}">${p.draft ? "Draft" : p.state === "merged" ? "Merged" : p.state === "open" ? "Open" : "Closed"}</span>${p.state === "open" ? `<span class="gh-checks gh-checks-${esc(p.checks)}">Checks ${esc(p.checks)}</span>` : ""}${link(p.url, p.state === "open" ? "Review and merge on GitHub" : "View on GitHub", p.state === "open" ? "button primary" : "button secondary")}</li>`).join("")}</ul>${more}` : `<p class="gh-empty">${sub === "open" ? "No open pull requests." : "Nothing merged or closed yet."}</p>`); },
  issues: (d, sub = "open") => { const open = d.issues.filter(i => i.state === "open"), done = d.issues.filter(i => i.state !== "open"), all = sub === "open" ? open : done, [list, more] = page(`issues:${sub}`, all);
    return subTabs("issues", sub, [["open", "Open", open.length], ["closed", "Resolved", done.length]]) + (list.length ? `<ul class="gh-list gh-compact">${list.map(i => `<li><div class="gh-item-main"><strong>#${i.number} ${esc(i.title)}</strong><small>${person(i.author)}${i.assignee ? ` · assigned to ${esc(i.assignee)}` : " · unassigned"} · ${ago(i.updated)}</small>${i.labels.length ? `<span class="gh-labels">${i.labels.map(l => `<em>${esc(l)}</em>`).join("")}</span>` : ""}</div><span class="gh-badge gh-${i.state}">${i.state === "open" ? "Open" : "Resolved"}</span>${link(i.url, i.state === "open" ? "Resolve on GitHub" : "View on GitHub", i.state === "open" ? "button primary" : "button secondary")}</li>`).join("")}</ul>${more}` : `<p class="gh-empty">${sub === "open" ? "No open issues." : "No resolved issues yet."}</p>`); },
  branches: (d, sub = "recent") => { const row = b => `<li><div class="gh-item-main"><strong>${esc(b.name)}${b.default ? ' <span class="gh-badge gh-default">Default</span>' : ""}</strong><small>${person(b.author.login)} · ${ago(b.date)}${b.default ? "" : ` · ${b.ahead} ${b.ahead === 1 ? "commit" : "commits"} ahead`}</small></div><code>${esc(b.sha.slice(0, 7))}</code></li>`;
    const sorter = `<div class="gh-sort"><label>Sort by <select data-gh-branch-sort aria-label="Sort branches">${[["recent", "Most recent"], ["name", "Name"], ["author", "Author"]].map(([v, l]) => `<option value="${v}"${v === sub ? " selected" : ""}>${l}</option>`).join("")}</select></label></div>`;
    const sorted = sub === "author" ? [...d.branches].sort((a, b) => a.author.name.localeCompare(b.author.name) || b.date - a.date) : [...d.branches].sort(sub === "name" ? (a, b) => a.name.localeCompare(b.name) : (a, b) => b.date - a.date);
    const [list, more] = page(`branches:${sub}`, sorted);
    if (sub === "author") { const by = new Map(); for (const b of list) { const k = b.author.name; (by.get(k) || by.set(k, []).get(k)).push(b); }
      return sorter + [...by].map(([name, items]) => `<section class="gh-group"><h4>${person(items[0].author.login)} <span>${esc(name)} · ${items.length} ${items.length === 1 ? "branch" : "branches"}</span></h4><ul class="gh-list gh-compact">${items.map(row).join("")}</ul></section>`).join("") + more; }
    return sorter + `<ul class="gh-list gh-compact">${list.map(row).join("")}</ul>${more}`; },
  commits: d => { const [list, more] = page("commits", [...d.commits].sort((a, b) => b.date - a.date)); return d.commits.length ? `<ul class="gh-list gh-compact">${list.map(c => `<li><div class="gh-item-main"><strong>${esc(c.message)}</strong><small>${person(c.author.login)} · ${esc(c.branch)} · ${ago(c.date)}${c.direct && c.branch === d.repo.defaultBranch ? ' · <b class="gh-direct-note">pushed directly</b>' : ""}</small></div><code>${esc(c.sha.slice(0, 7))}</code></li>`).join("")}</ul>${more}` : '<p class="gh-empty">No commits yet.</p>'; },
  graph: d => renderGraph(d),
};

const statusPanel = (state, owner) => ({
  signin: '<section class="gh-connect"><h3>Sign in to connect GitHub</h3><p>Connecting a repository needs a NOX account.</p></section>',
  unavailable: owner ? '<section class="gh-connect"><h3>Connect a GitHub repository</h3><p>NOX only asks for read access to the one repository you choose. You and your team will see the commit graph, pull requests, issues and branches here. Nothing can be changed from NOX.</p><button type="button" class="button primary" disabled>Connect GitHub (coming soon)</button><p class="muted">GitHub sign-in is not switched on for this deployment yet. Open the demo workspace to see how it will look.</p></section>' : '<section class="gh-connect"><h3>No repository connected</h3><p>The project owner can connect a GitHub repository. Once they do, everyone on the project can see it here.</p></section>',
  unlinked: owner ? '<section class="gh-connect"><h3>Link a repository</h3><p>Choose one repository for this project. Read-only access, public or private. Everyone on the project will be able to view it.</p><a class="button primary" href="/api/github/connect">Connect GitHub</a></section>' : '<section class="gh-connect"><h3>No repository connected</h3><p>Only the project owner can connect GitHub. Ask them to link a repository and it will appear here for everyone.</p></section>',
  error: '<section class="gh-connect"><h3>GitHub could not be reached</h3><button type="button" class="button secondary" data-gh-retry>Try again</button></section>',
}[state] || "");

async function hydrate(root) {
  const projectId = root.dataset.ghProject; if (!projectId || root.dataset.ghReady) return;
  root.dataset.ghReady = "1";
  const owner = root.dataset.ghOwner === "1", links = root.querySelector("[data-gh-links]"), bar = document.createElement("div"), body = document.createElement("div");
  bar.className = "gh-tabs"; bar.setAttribute("role", "tablist"); bar.setAttribute("aria-label", "Development views"); body.className = "gh-body";
  links.before(bar); links.after(body);
  let result = cache.get(projectId), loading = false;
  const count = key => result?.status !== "ready" ? "" : key === "pulls" ? result.data.pulls.filter(p => p.state === "open").length : key === "issues" ? result.data.issues.filter(i => i.state === "open").length : key === "branches" ? result.data.branches.length : key === "commits" ? result.data.commits.length : "";
  const show = (tab, animate = false) => {
    tabByProject.set(projectId, tab);
    bar.innerHTML = TABS.map(([key, label]) => { const n = count(key); return `<button type="button" role="tab" aria-selected="${key === tab}" data-gh-tab="${key}">${label}${n !== "" ? `<span>${n}</span>` : ""}</button>`; }).join("");
    links.hidden = tab !== "links";
    if (tab === "links") { pageLinks(); return; }
    if (!result || loading) { body.innerHTML = '<p class="gh-empty" role="status">Loading repository…</p>'; return; }
    if (result.status !== "ready") { body.innerHTML = statusPanel(result.status, owner); return; }
    const d = result.data, sub = subByKey.get(`${projectId}:${tab}`);
    body.innerHTML = `<p class="gh-repo-line">${d.sample ? '<span class="gh-badge gh-default">Sample repository</span> ' : ""}<strong>${esc(d.repo.owner)}/${esc(d.repo.name)}</strong> · ${d.repo.private ? "private" : "public"} · read-only</p>${panels[tab](d, sub)}`;
    if (tab === "graph") {
      const sc = body.querySelector(".gh-graph-scroll"), y = el => parseFloat(el.dataset.ghLaneY);
      body.querySelectorAll("[data-gh-lane-y]").forEach(el => { el.style.top = `${y(el) - 13}px`; });
      growNewCommits(body, projectId, d); if (sc && !animate) sc.scrollLeft = sc.scrollWidth;
    }
  };
  const pageLinks = () => {
    body.innerHTML = ""; const items = [...links.querySelectorAll(".project-development-links > article")], n = shown.get(`links:${projectId}`) || FIRST;
    items.forEach((el, i) => { el.hidden = i >= n; });
    if (items.length > n) body.innerHTML = `<button type="button" class="button secondary gh-more" data-gh-more="links:${projectId}">See ${Math.min(items.length - n, STEP)} more <span>(${items.length - n} left)</span></button>`;
  };
  const fetchIt = async () => { loading = true; show(tabByProject.get(projectId) || "graph"); result = await loadRepository({ id: projectId }); cache.set(projectId, result); loading = false; show(tabByProject.get(projectId) || "graph"); };
  root.addEventListener("click", e => {
    const t = e.target.closest("[data-gh-tab]"); if (t) { show(t.dataset.ghTab); return; }
    const s = e.target.closest("[data-gh-sub]"); if (s) { const [k, v] = s.dataset.ghSub.split(":"); subByKey.set(`${projectId}:${k}`, v); show(k); return; }
    if (e.target.closest("[data-gh-retry]")) { cache.delete(projectId); fetchIt(); return; }
    if (e.target.closest("[data-gh-latest]")) { body.querySelector(".gh-graph-scroll")?.scrollTo({ left: 1e6, behavior: "smooth" }); return; }
    const more = e.target.closest("[data-gh-more]"); if (more) { const k = more.dataset.ghMore; shown.set(k, (shown.get(k) || FIRST) + STEP); const tab = tabByProject.get(projectId); const keep = body.scrollTop; show(tab); return; }
    const c = e.target.closest("[data-gh-commit]"); if (c && result?.data) pick(c);
  });
  root.addEventListener("change", e => { const sel = e.target.closest("[data-gh-branch-sort]"); if (sel) { subByKey.set(`${projectId}:branches`, sel.value); show("branches"); body.querySelector("[data-gh-branch-sort]")?.focus(); } });
  root.addEventListener("keydown", e => { const c = e.target.closest?.("[data-gh-commit]"); if (c && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); pick(c); } });
  const pick = el => {
    const commit = result.data.commits.find(x => x.sha === el.dataset.ghCommit); if (!commit) return;
    body.querySelectorAll(".gh-commit.is-selected").forEach(n => n.classList.remove("is-selected")); el.classList.add("is-selected");
    body.querySelector("[data-gh-detail]").innerHTML = `<strong>${esc(commit.message)}</strong><br>${person(commit.author.login)} (${esc(commit.author.name)}) · ${esc(commit.branch)} · ${ago(commit.date)} · <code>${esc(commit.sha.slice(0, 7))}</code>${commit.direct && commit.branch === result.data.repo.defaultBranch ? ' · <b class="gh-direct-note">pushed directly to ' + esc(result.data.repo.defaultBranch) + "</b>" : ""}`;
  };
  if (!result) fetchIt(); else show(tabByProject.get(projectId) || "graph");
  const poll = setInterval(async () => { if (!root.isConnected) { clearInterval(poll); return; } if (tabByProject.get(projectId) === "graph" && result?.status === "ready" && !result.data.sample) { result = await loadRepository({ id: projectId }); cache.set(projectId, result); show("graph", true); } }, 60000);
}

/** Watches for Development views and adds the GitHub tabs to them. */
export function bindGithubView() {
  const scan = () => document.querySelectorAll("[data-gh-project]:not([data-gh-ready])").forEach(hydrate);
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true }); scan();
}
