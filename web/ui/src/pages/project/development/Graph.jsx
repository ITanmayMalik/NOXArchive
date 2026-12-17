import { useEffect, useMemo, useRef, useState } from "react";
import { layoutGraph, authorClass, growNewCommits } from "../../../../../dist/features/github/github-graph.js";
import CommitCard from "./CommitCard.jsx";
import CommitDetail from "./CommitDetail.jsx";

const ROW = 22, PAD_TOP = 18, R = 7; // same constants as layoutGraph
const initials = (n) => String(n).split(/[\s._-]+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "?";
const short = (ms) => new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" });

/** Legacy renderGraph() as JSX, including the grow-in animation for commits not seen before (WAAPI, via growNewCommits). */
export default function Graph({ data, projectId }) {
  const g = useMemo(() => (data.commits.length ? layoutGraph(data) : null), [data]);
  const root = useRef(null);
  const [picked, setPicked] = useState(null), [hover, setHover] = useState(null);
  const show = (sha, e) => setHover({ sha, box: e.currentTarget.getBoundingClientRect() }), hide = () => setHover(null);
  useEffect(() => {
    if (!hover) return;
    const esc = (e) => { if (e.key === "Escape") hide(); };
    window.addEventListener("scroll", hide, true); window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("scroll", hide, true); window.removeEventListener("keydown", esc); };
  }, [hover]);
  useEffect(() => {
    if (!g || !root.current) return;
    const sc = root.current.querySelector(".gh-graph-scroll");
    growNewCommits(root.current, projectId, data);   // WAAPI grow-in for commits this browser has not seen
    if (sc) sc.scrollLeft = sc.scrollWidth;          // same as legacy: start at the newest commit
  }, [g, data, projectId]);
  if (!g) return <p className="gh-empty">This repository has no commits yet.</p>;
  const main = data.repo.defaultBranch, byCommit = new Map(g.commits.map((c) => [c.sha, c])), commit = picked && byCommit.get(picked);
  const authors = [...new Map(g.commits.map((c) => [c.author.login, c.author])).values()];
  const pick = (sha) => setPicked(sha);
  return (
    <div ref={root}>
      {hover ? <CommitCard commit={byCommit.get(hover.sha)} box={hover.box} /> : null}
      <div className="gh-graph-tools"><button type="button" className="button secondary" onClick={() => root.current.querySelector(".gh-graph-scroll")?.scrollTo({ left: 1e6, behavior: "smooth" })}>Jump to latest</button>
        <ul className="gh-legend">{authors.map((a) => <li key={a.login} className={authorClass(a.login)}><i></i>{a.name}</li>)}<li className="gh-legend-direct"><i></i>Pushed directly to {main}</li></ul></div>
      <div className="gh-graph-frame"><div className="gh-graph-scroll" tabIndex={0} aria-label="Commit graph, oldest on the left, newest on the right">
        <svg className="gh-graph" width={g.width} height={g.height} viewBox={`0 0 ${g.width} ${g.height}`} role="img" aria-label={`Commit graph with ${g.commits.length} commits across ${g.lanes.length} branches`}>
          {g.lanes.map((n, i) => <rect key={`b${n}`} className={`gh-band${i % 2 ? " gh-band-alt" : ""}`} x="0" y={PAD_TOP + i * ROW - ROW / 2} width={g.width} height={ROW} />)}
          {g.lanes.map((n, i) => <line key={`l${n}`} className="gh-laneline" x1="132" x2={g.width - 20} y1={PAD_TOP + i * ROW} y2={PAD_TOP + i * ROW} />)}
          {g.edges.map((e) => { const mid = (e.from.x + e.to.x) / 2; return <path key={`${e.child}-${e.from.x}`} className={`gh-edge ${authorClass(byCommit.get(e.child).author.login)}${e.merge ? " gh-edge-merge" : ""}`} data-gh-edge={e.child} pathLength="1" d={`M${e.from.x} ${e.from.y}${e.from.y === e.to.y ? ` H${e.to.x}` : ` C${mid} ${e.from.y} ${mid} ${e.to.y} ${e.to.x} ${e.to.y}`}`} />; })}
          {g.commits.map((c, i) => { const p = g.pos.get(c.sha), direct = c.branch === main && c.direct; return <g key={c.sha}>
            {i % 2 === 0 ? <text className="gh-date" x={p.x} y={g.height - 9} textAnchor="middle">{short(c.date)}</text> : null}
            <g className={`gh-commit ${authorClass(c.author.login)}${direct ? " gh-direct" : ""}${c.merge ? " gh-merge" : ""}${picked === c.sha ? " is-selected" : ""}`} data-gh-commit={c.sha} tabIndex={0} role="button" aria-label={`${c.message} by ${c.author.name}, ${short(c.date)}${direct ? ", pushed directly to " + main : ""}`}
              onClick={() => pick(c.sha)} onPointerEnter={(e) => show(c.sha, e)} onPointerLeave={hide} onFocus={(e) => show(c.sha, e)} onBlur={hide} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(c.sha); } }}>
              {direct ? <circle className="gh-ring" cx={p.x} cy={p.y} r={R + 3} /> : null}<circle className="gh-dot" cx={p.x} cy={p.y} r={R} /><text className="gh-initials" x={p.x} y={p.y + 2.4} textAnchor="middle">{initials(c.author.name)}</text></g></g>; })}
        </svg></div>
        <div className="gh-lane-names" aria-hidden="true">{g.lanes.map((n, i) => <span key={n} className={`gh-lane-pill${i === 0 ? " gh-lane-main" : ""}`} data-gh-lane-y={PAD_TOP + i * ROW} style={{ top: `${PAD_TOP + i * ROW - 9}px` }}>{n}</span>)}</div></div>
      <CommitDetail commit={commit} main={main} projectId={projectId} />
    </div>
  );
}
