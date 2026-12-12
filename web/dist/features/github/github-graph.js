import { esc } from "../../store.js";

const COL = 46, ROW = 42, PAD_X = 150, PAD_TOP = 32, PAD_BOTTOM = 32, R = 10;
const seenAuthors = new Map();
/** Stable author colour class (a0..a7), assigned in order of first appearance. @param {string} login Author login. @returns {string} Class name. */
export function authorClass(login) { const key = String(login); if (!seenAuthors.has(key)) seenAuthors.set(key, seenAuthors.size % 8); return `a${seenAuthors.get(key)}`; }
const initials = name => String(name).split(/[\s._-]+/).filter(Boolean).map(w => w[0]).join("").slice(0, 2).toUpperCase() || "?";
const short = ms => new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" });

/** Lays commits out left to right (oldest first), one lane per branch with the default branch on top. @param {object} data Repository snapshot. @returns {object} Layout. */
export function layoutGraph(data) {
  const main = data.repo.defaultBranch, commits = [...data.commits].sort((a, b) => a.date - b.date);
  const lanes = [main]; for (const c of commits) if (!lanes.includes(c.branch)) lanes.push(c.branch);
  const pos = new Map(commits.map((c, i) => [c.sha, { x: PAD_X + i * COL, y: PAD_TOP + lanes.indexOf(c.branch) * ROW }]));
  const edges = []; for (const c of commits) for (const p of c.parents) if (pos.has(p)) edges.push({ from: pos.get(p), to: pos.get(c.sha), child: c.sha, branch: c.branch, merge: c.parents.length > 1 && p !== c.parents[0] });
  return { commits, lanes, pos, edges, width: PAD_X + 60 + Math.max(0, commits.length - 1) * COL, height: PAD_TOP + PAD_BOTTOM + (lanes.length - 1) * ROW };
}

/** Renders the commit graph as scrollable SVG. @param {object} data Repository snapshot. @returns {string} Markup. */
export function renderGraph(data) {
  if (!data.commits.length) return '<p class="gh-empty">This repository has no commits yet.</p>';
  const g = layoutGraph(data), main = data.repo.defaultBranch;
  const bands = g.lanes.map((name, i) => `<rect class="gh-band${i % 2 ? " gh-band-alt" : ""}" x="0" y="${PAD_TOP + i * ROW - ROW / 2}" width="${g.width}" height="${ROW}"/>`).join("");
  const lines = g.lanes.map((_, i) => `<line class="gh-laneline" x1="132" x2="${g.width - 20}" y1="${PAD_TOP + i * ROW}" y2="${PAD_TOP + i * ROW}"/>`).join("");
  const edges = g.edges.map(e => { const mid = (e.from.x + e.to.x) / 2; return `<path class="gh-edge ${authorClass(g.commits.find(c => c.sha === e.child).author.login)}${e.merge ? " gh-edge-merge" : ""}" data-gh-edge="${esc(e.child)}" pathLength="1" d="M${e.from.x} ${e.from.y}${e.from.y === e.to.y ? ` H${e.to.x}` : ` C${mid} ${e.from.y} ${mid} ${e.to.y} ${e.to.x} ${e.to.y}`}"/>`; }).join("");
  const dots = g.commits.map((c, i) => { const p = g.pos.get(c.sha), direct = c.branch === main && c.direct, label = i % 2 === 0 ? `<text class="gh-date" x="${p.x}" y="${g.height - 9}" text-anchor="middle">${esc(short(c.date))}</text>` : "";
    return `${label}<g class="gh-commit ${authorClass(c.author.login)}${direct ? " gh-direct" : ""}${c.merge ? " gh-merge" : ""}" data-gh-commit="${esc(c.sha)}" tabindex="0" role="button" aria-label="${esc(c.message)} by ${esc(c.author.name)}, ${esc(short(c.date))}${direct ? ", pushed directly to " + esc(main) : ""}">${direct ? `<circle class="gh-ring" cx="${p.x}" cy="${p.y}" r="${R + 4}"/>` : ""}<circle class="gh-dot" cx="${p.x}" cy="${p.y}" r="${R}"/><text class="gh-initials" x="${p.x}" y="${p.y + 3.2}" text-anchor="middle">${esc(initials(c.author.name))}</text><title>${esc(c.message)} · ${esc(c.author.name)}</title></g>`; }).join("");
  const names = g.lanes.map((name, i) => `<div class="gh-lane-name${i === 0 ? " gh-lane-main" : ""}" data-lane="${i}">${esc(name)}</div>`).join("");
  const authors = [...new Map(g.commits.map(c => [c.author.login, c.author])).values()];
  const legend = `<ul class="gh-legend">${authors.map(a => `<li class="${authorClass(a.login)}"><i></i>${esc(a.name)}</li>`).join("")}<li class="gh-legend-direct"><i></i>Pushed directly to ${esc(main)}</li></ul>`;
  return `<div class="gh-graph-tools"><button type="button" class="button secondary" data-gh-latest>Jump to latest</button>${legend}</div>
    <div class="gh-graph-frame"><div class="gh-graph-scroll" tabindex="0" aria-label="Commit graph, oldest on the left, newest on the right"><svg class="gh-graph" width="${g.width}" height="${g.height}" viewBox="0 0 ${g.width} ${g.height}" role="img" aria-label="Commit graph with ${g.commits.length} commits across ${g.lanes.length} branches">${bands}${lines}${edges}${dots}</svg></div><div class="gh-lane-names" aria-hidden="true">${g.lanes.map((name, i) => `<span class="gh-lane-pill${i === 0 ? " gh-lane-main" : ""}" data-gh-lane-y="${PAD_TOP + i * ROW}">${esc(name)}</span>`).join("")}</div></div>
    <div class="gh-commit-detail" data-gh-detail role="status" aria-live="polite">Select a commit to see who made it.</div>`;
}

const SEEN = "nox.gh.seen.v1";
const readSeen = () => { try { return JSON.parse(localStorage.getItem(SEEN)) || {}; } catch { return {}; } };
/** Animates only the commits this person has not seen before, then remembers everything shown. Per person and browser, so each collaborator sees new work grow in the first time they load it. @param {Element} root Graph container. @param {string} projectId Project id. @param {object} data Snapshot. */
export function growNewCommits(root, projectId, data) {
  const seen = new Set(readSeen()[projectId] || []), fresh = data.commits.filter(c => !seen.has(c.sha));
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (fresh.length && !reduce) {
    const ordered = [...fresh].sort((a, b) => a.date - b.date), step = Math.min(110, 1800 / ordered.length);
    ordered.forEach((c, i) => {
      const delay = 150 + i * step;
      root.querySelectorAll(`[data-gh-edge="${CSS.escape(c.sha)}"]`).forEach(e => e.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 520, delay, easing: "cubic-bezier(.22,1,.36,1)", fill: "backwards" }));
      const dot = root.querySelector(`[data-gh-commit="${CSS.escape(c.sha)}"]`);
      dot?.animate([{ opacity: 0, transform: "scale(.2)" }, { opacity: 1, transform: "scale(1.18)", offset: .7 }, { opacity: 1, transform: "scale(1)" }], { duration: 520, delay: delay + 220, easing: "cubic-bezier(.22,1,.36,1)", fill: "backwards" });
    });
    const scroller = root.querySelector(".gh-graph-scroll");
    if (scroller) { scroller.scrollLeft = 0; scroller.scrollTo({ left: scroller.scrollWidth, behavior: "smooth" }); }
  }
  try { const all = readSeen(); all[projectId] = data.commits.map(c => c.sha).slice(-600); localStorage.setItem(SEEN, JSON.stringify(all)); } catch { /* storage unavailable */ }
}
