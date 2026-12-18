import { activityRecords } from "../../../dist/features/workspace-updates.js";
import { messageMentionsUser, selfMentionNames } from "../pages/chats/logic.js";

/**
 * Aggregates cross-project workspace activity strictly scoped to projects present in `state.projects`:
 * task creates/status changes, comments, chat @mentions, invites accepted, doc edits/comments, sprint changes.
 */
export function collectActivity(state, { projectId = "all", actor = "all" } = {}) {
  const s = state || {};
  const list = (v) => (Array.isArray(v) ? v : []);
  const projectMap = new Map(list(s.projects).map((p) => [p.id, p]));
  const items = [];
  const seen = new Set();
  const push = (row) => {
    if (!row || !row.id || seen.has(row.id) || !Number.isFinite(row.at)) return;
    if (row.projectId && !projectMap.has(row.projectId)) return;
    seen.add(row.id);
    items.push({
      ...row,
      projectName: row.projectId ? projectMap.get(row.projectId)?.name || "Project" : "Personal",
      actor: String(row.actor || "You").trim() || "You",
    });
  };

  for (const ev of activityRecords(s)) {
    const href = ev.kind === "task" && s.tasks?.some((t) => t.id === ev.subjectId)
      ? `/project/${encodeURIComponent(ev.projectId || "")}/backlog`
      : ev.kind === "note" && s.notes?.some((n) => n.id === ev.subjectId)
        ? `/docs?note=${encodeURIComponent(ev.subjectId)}`
        : ev.kind === "sprint" && ev.projectId
          ? `/project/${encodeURIComponent(ev.projectId)}/sprint`
          : ev.projectId
            ? `/project/${encodeURIComponent(ev.projectId)}/summary`
            : "/projects";
    push({
      id: ev.id,
      at: ev.at,
      actor: ev.actor || "You",
      projectId: ev.projectId || "",
      kind: ev.kind || "project",
      title: ev.title || "Workspace update",
      detail: ev.detail || "",
      href,
    });
  }

  for (const p of projectMap.values()) {
    for (const act of list(p.workActivity)) {
      push({
        id: `wa:${act.id}`,
        at: act.at || Date.now(),
        actor: act.actor || "You",
        projectId: p.id,
        kind: "task",
        title: `${act.actor || "Someone"} ${act.name || "updated a task"}`,
        detail: p.name,
        href: `/project/${encodeURIComponent(p.id)}/board`,
      });
    }
    for (const inv of list(p.pendingInvites)) {
      if (inv?.status === "accepted") {
        push({
          id: `inv:${p.id}:${inv.id}`,
          at: inv.acceptedAt || inv.createdAt || Date.now(),
          actor: inv.email || "Teammate",
          projectId: p.id,
          kind: "invite",
          title: `Invitation accepted`,
          detail: `${inv.email} joined ${p.name}`,
          href: `/project/${encodeURIComponent(p.id)}/summary`,
        });
      }
    }
  }

  for (const task of list(s.tasks)) {
    if (!projectMap.has(task.project)) continue;
    for (const c of list(task.issueComments)) {
      push({
        id: `tc:${c.id}`,
        at: c.at || Date.now(),
        actor: c.author || "You",
        projectId: task.project,
        kind: "comment",
        title: `Commented on ${task.key || task.title}`,
        detail: String(c.name || "").slice(0, 120),
        href: `/project/${encodeURIComponent(task.project)}/board`,
      });
    }
  }

  for (const note of list(s.notes)) {
    if (note.project && !projectMap.has(note.project)) continue;
    const href = `/docs?${note.kind === "sheet" ? "sheet" : "note"}=${encodeURIComponent(note.id)}`;
    if (note.updatedAt) {
      push({
        id: `ne:${note.id}:${note.updatedAt}`,
        at: note.updatedAt,
        actor: note.editedBy || note.author || "You",
        projectId: note.project || "",
        kind: "note",
        title: `Edited ${note.title || (note.kind === "sheet" ? "Untitled sheet" : "Untitled document")}`,
        detail: note.folder ? `Folder: ${note.folder}` : "",
        href,
      });
    }
    for (const c of list(note.comments)) {
      push({
        id: `nc:${c.id}`,
        at: c.createdAt || Date.now(),
        actor: c.author || "You",
        projectId: note.project || "",
        kind: "comment",
        title: `Commented in ${note.title || "document"}`,
        detail: String(c.body || c.name || "").slice(0, 120),
        href,
      });
    }
  }

  const selfNames = selfMentionNames(s, null);
  for (const m of list(s.messages)) {
    if (!m || m.unsentAt || m.hiddenForYou || !projectMap.has(m.channel)) continue;
    if (messageMentionsUser(m.body, selfNames, { allowEveryone: true })) {
      push({
        id: `cm:${m.id}`,
        at: m.createdAt ? Date.parse(m.createdAt) || Date.now() : Date.now(),
        actor: m.sender || "Teammate",
        projectId: m.channel,
        kind: "mention",
        title: `${m.sender || "Teammate"} mentioned someone in chat`,
        detail: String(m.body || "").slice(0, 120),
        href: `/chats/${encodeURIComponent(m.channel)}/${encodeURIComponent(m.id)}`,
      });
    }
  }

  const sorted = items.sort((a, b) => b.at - a.at);
  return sorted.filter((item) => {
    if (projectId !== "all" && item.projectId !== projectId) return false;
    if (actor !== "all" && item.actor !== actor) return false;
    return true;
  });
}

/** Collects sorted unique actor names present in an activity slice. */
export function activityActors(items = []) {
  return [...new Set((items || []).map((i) => i.actor).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
