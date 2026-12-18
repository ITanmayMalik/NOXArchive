import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { activityActors, collectActivity } from "../../core/activity-feed.js";

const PAGE = 10;
const formatWhen = (at) => new Date(at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** Filterable cross-project workspace activity feed on Home. */
export default function ActivityFeed({ state }) {
  const [projectFilter, setProjectFilter] = useState("all");
  const [actorFilter, setActorFilter] = useState("all");
  const [limit, setLimit] = useState(PAGE);

  const allItems = useMemo(() => collectActivity(state), [state]);
  const actors = useMemo(() => activityActors(allItems), [allItems]);
  const filtered = useMemo(
    () => collectActivity(state, { projectId: projectFilter, actor: actorFilter }),
    [state, projectFilter, actorFilter],
  );
  const shown = filtered.slice(0, limit);
  const remaining = Math.max(0, filtered.length - shown.length);

  return (
    <section className="panel nox-activity-section" aria-labelledby="activity-feed-title">
      <div className="nox-activity-head">
        <div>
          <h2 id="activity-feed-title">Recent activity</h2>
          <p className="muted" style={{ margin: "2px 0 0", fontSize: "13px" }}>Updates across your projects, docs, mentions, and sprints.</p>
        </div>
        <div className="nox-activity-filters">
          <label className="sr-only" htmlFor="activity-project-filter">Filter activity by project</label>
          <select id="activity-project-filter" value={projectFilter} onChange={(e) => { setProjectFilter(e.target.value); setLimit(PAGE); }}>
            <option value="all">All projects</option>
            {(state.projects || []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <label className="sr-only" htmlFor="activity-actor-filter">Filter activity by person</label>
          <select id="activity-actor-filter" value={actorFilter} onChange={(e) => { setActorFilter(e.target.value); setLimit(PAGE); }}>
            <option value="all">Everyone</option>
            {actors.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </div>
      </div>

      {shown.length ? (
        <ul className="nox-activity-list">
          {shown.map((item) => (
            <li key={item.id}>
              <Link to={item.href} className="nox-activity-row">
                <div className="nox-activity-main">
                  <strong>{item.title}</strong>
                  {item.detail ? <span>{item.detail}</span> : null}
                </div>
                <div className="nox-activity-meta">
                  <span>{item.projectName} · {item.actor}</span>
                  <time dateTime={new Date(item.at).toISOString()}>{formatWhen(item.at)}</time>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty-small">No matching activity yet.</p>
      )}

      {remaining > 0 && (
        <div className="nox-activity-more">
          <button type="button" className="button secondary" onClick={() => setLimit((n) => n + PAGE)}>
            Load more ({remaining} left)
          </button>
        </div>
      )}
    </section>
  );
}
