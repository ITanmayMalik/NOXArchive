import { useState } from "react";
import { githubUrl } from "../../../../../dist/features/github/github-data.js";
import { authorClass } from "../../../../../dist/features/github/github-graph.js";
import { ago } from "./repository.js";

const FIRST = 10, STEP = 20;
function usePaged(items) { const [n, setN] = useState(FIRST), rest = items.length - n; return { list: items.slice(0, n), more: rest > 0 ? <button type="button" className="button secondary gh-more" onClick={() => setN(n + STEP)}>See {Math.min(rest, STEP)} more <span>({rest} left)</span></button> : null }; }
export const Person = ({ login }) => <span className={`gh-person ${authorClass(login)}`}><i aria-hidden="true"></i>{login}</span>;
const Ext = ({ url, children, cls = "button secondary" }) => { const u = githubUrl(url); return u ? <a className={cls} href={u} target="_blank" rel="noopener noreferrer">{children}<span className="sr-only"> (opens GitHub in a new tab)</span></a> : null; };
const SubTabs = ({ value, items, onChange }) => <div className="gh-subtabs" role="tablist" aria-label="Filter" onKeyDown={(e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const i = items.findIndex(([id]) => id === value), n = items[(i + d + items.length) % items.length][0]; onChange(n); requestAnimationFrame(() => document.querySelector(`[data-gh-sub="${n}"]`)?.focus()); }}>{items.map(([id, label, n]) => <button key={id} type="button" role="tab" aria-selected={id === value} tabIndex={id === value ? 0 : -1} data-gh-sub={id} onClick={() => onChange(id)}>{label}<span>{n}</span></button>)}</div>;

function Pulls({ d }) {
  const [sub, setSub] = useState("open"), open = d.pulls.filter((p) => p.state === "open"), done = d.pulls.filter((p) => p.state !== "open"), { list, more } = usePaged(sub === "open" ? open : done);
  return <><SubTabs value={sub} onChange={setSub} items={[["open", "Open", open.length], ["merged", "Merged and closed", done.length]]} />
    {list.length ? <><ul className="gh-list gh-compact">{list.map((p) => <li key={p.number}><div className="gh-item-main"><strong>#{p.number} {p.title}</strong><small><Person login={p.author} /> · {p.head} → {p.base} · {ago(p.updated)}</small></div><span className={`gh-badge gh-${p.state}${p.draft ? " gh-draft" : ""}`}>{p.draft ? "Draft" : p.state === "merged" ? "Merged" : p.state === "open" ? "Open" : "Closed"}</span>{p.state === "open" ? <span className={`gh-checks gh-checks-${p.checks}`}>Checks {p.checks}</span> : null}<Ext url={p.url} cls={p.state === "open" ? "button primary" : "button secondary"}>{p.state === "open" ? "Review and merge on GitHub" : "View on GitHub"}</Ext></li>)}</ul>{more}</> : <p className="gh-empty">{sub === "open" ? "No open pull requests." : "Nothing merged or closed yet."}</p>}</>;
}
function Issues({ d }) {
  const [sub, setSub] = useState("open"), open = d.issues.filter((i) => i.state === "open"), done = d.issues.filter((i) => i.state !== "open"), { list, more } = usePaged(sub === "open" ? open : done);
  return <><SubTabs value={sub} onChange={setSub} items={[["open", "Open", open.length], ["closed", "Resolved", done.length]]} />
    {list.length ? <><ul className="gh-list gh-compact">{list.map((i) => <li key={i.number}><div className="gh-item-main"><strong>#{i.number} {i.title}</strong><small><Person login={i.author} />{i.assignee ? ` · assigned to ${i.assignee}` : " · unassigned"} · {ago(i.updated)}</small>{i.labels.length ? <span className="gh-labels">{i.labels.map((l) => <em key={l}>{l}</em>)}</span> : null}</div><span className={`gh-badge gh-${i.state}`}>{i.state === "open" ? "Open" : "Resolved"}</span><Ext url={i.url} cls={i.state === "open" ? "button primary" : "button secondary"}>{i.state === "open" ? "Resolve on GitHub" : "View on GitHub"}</Ext></li>)}</ul>{more}</> : <p className="gh-empty">{sub === "open" ? "No open issues." : "No resolved issues yet."}</p>}</>;
}
function Branches({ d }) {
  const [sub, setSub] = useState("recent");
  const sorted = sub === "author" ? [...d.branches].sort((a, b) => a.author.name.localeCompare(b.author.name) || b.date - a.date) : [...d.branches].sort(sub === "name" ? (a, b) => a.name.localeCompare(b.name) : (a, b) => b.date - a.date);
  const { list, more } = usePaged(sorted);
  const row = (b) => <li key={b.name}><div className="gh-item-main"><strong>{b.name}{b.default ? <> <span className="gh-badge gh-default">Default</span></> : null}</strong><small><Person login={b.author.login} /> · {ago(b.date)}{b.default ? "" : ` · ${b.ahead} ${b.ahead === 1 ? "commit" : "commits"} ahead`}</small></div><code>{b.sha.slice(0, 7)}</code></li>;
  const sorter = <div className="gh-sort"><label>Sort by <select aria-label="Sort branches" value={sub} onChange={(e) => setSub(e.target.value)}>{[["recent", "Most recent"], ["name", "Name"], ["author", "Author"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label></div>;
  if (sub === "author") { const by = new Map(); for (const b of list) (by.get(b.author.name) || by.set(b.author.name, []).get(b.author.name)).push(b); return <>{sorter}{[...by].map(([name, items]) => <section key={name} className="gh-group"><h4><Person login={items[0].author.login} /> <span>{name} · {items.length} {items.length === 1 ? "branch" : "branches"}</span></h4><ul className="gh-list gh-compact">{items.map(row)}</ul></section>)}{more}</>; }
  return <>{sorter}<ul className="gh-list gh-compact">{list.map(row)}</ul>{more}</>;
}
function Commits({ d }) {
  const { list, more } = usePaged([...d.commits].sort((a, b) => b.date - a.date));
  return d.commits.length ? <><ul className="gh-list gh-compact">{list.map((c) => <li key={c.sha}><div className="gh-item-main"><strong>{c.message}</strong><small><Person login={c.author.login} /> · {c.branch} · {ago(c.date)}{c.direct && c.branch === d.repo.defaultBranch ? <> · <b className="gh-direct-note">pushed directly</b></> : null}</small></div><code>{c.sha.slice(0, 7)}</code></li>)}</ul>{more}</> : <p className="gh-empty">No commits yet.</p>;
}
const VIEWS = { pulls: Pulls, issues: Issues, branches: Branches, commits: Commits };
export default function Lists({ kind, data }) { const View = VIEWS[kind]; return <View d={data} key={kind} />; }
