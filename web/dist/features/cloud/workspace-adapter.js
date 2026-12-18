import { passageAnchor } from "../note-anchors.js";
import { sameData } from "./workspace-merge.js";
import {
  PERSONAL_DOCUMENTS_ID,
  isPersonalDocuments,
} from "../personal-documents.js";

/** Reads a collection without mutating native data. @param {unknown} value Stored array. @returns {Array} Records. */
function list(value) {
  return Array.isArray(value) ? value : [];
}
/** Keeps Android-only and future fields when overlaying web edits. @param {object} original Native object. @param {object} fields Edited fields. @returns {object} Complete record. */
function overlay(original, fields) {
  return { ...structuredClone(original || {}), ...fields };
}
/** Joins two copies of the work feed by id, oldest first, keeping the newest 100. */
function mergeActivity(a, b) {
  return [...new Map([...list(a), ...list(b)].map((item) => [item.id, item])).values()].sort((x, y) => x.at - y.at).slice(-100);
}
/** Finds the original native record by stable ID. @param {Array} records Native collection. @param {string} id Stable ID. @returns {object} Original record. */
function original(records, id) {
  return list(records).find((item) => item.id === id) || {};
}
/** Selects synchronized screen fields without browser-only navigation or chat caches. @param {object} state Website state. @returns {object} Comparable projection. */
function projection(state) {
  return {
    projects: state.projects
      .filter((item) => !item.cloudChatOnly)
      .map(({ cloudMembers, ...project }) => project),
    notes: state.notes,
    tasks: state.tasks,
    sprints: list(state.sprints),
    displayName: state.profile?.displayName || "",
    ...(state.webTheme ? { webTheme: state.webTheme } : {}),
    ...(state.profile?.birthDate ? { birthDate: state.profile.birthDate } : {}),
    ...(state.profile?.onboardingSurvey ? { onboardingSurvey: state.profile.onboardingSurvey } : {}),
    ...(state.onboarding ? { onboarding: state.onboarding } : {}),
    ...(state.starterSeeded ? { starterSeeded: true } : {}),
    ...(state.docFolders?.length ? { docFolders: state.docFolders } : {}),
  };
}
/** Restores Android comments with precise UTF-16 anchors and retained replies. @param {object} item Native comment. @param {string} body Note text. @returns {object} Web thread. */
function fromComment(item, body) {
  const anchor =
    item.start >= 0 &&
    body.slice(item.start, item.start + String(item.quote || "").length) ===
      item.quote
      ? passageAnchor(body, item.start, item.start + item.quote.length)
      : null;
  return {
    ...item,
    body: item.name || "",
    anchor,
    replies: list(item.replies).map((reply) => ({
      ...reply,
      body: reply.name || "",
    })),
  };
}
/** Converts a thread back to Android's stored names and offsets. @param {object} item Web thread. @param {object} prior Native thread. @returns {object} Native thread. */
function toComment(item, prior) {
  return overlay(prior, {
    ...item,
    name: item.body || "",
    quote: item.anchor?.quote || item.quote || "",
    start: item.anchor?.start ?? item.start ?? -1,
    replies: list(item.replies).map((reply) =>
      overlay(original(prior?.replies, reply.id), {
        ...reply,
        name: reply.body || "",
      }),
    ),
  });
}
/** Converts a personal or project document without discarding native-only metadata. @param {object} note Web document. @param {object} old Prior native document. @returns {object} Portable document record. */
function toNativeNote(note, old) {
  return overlay(old, {
    id: note.id,
    name: note.author || "You",
    addedBy: note.author || "You",
    writerNamed: true,
    body: note.body || "",
    folder: note.folder || "",
    comments: list(note.comments).map((item) =>
      toComment(item, original(old.comments, item.id)),
    ),
    web: { ...old.web, ...note, htmlBody: note.body || "" },
  });
}
/** Projects the native account document into the existing website screens. @param {object} document Android document. @param {object} local Browser preferences and cache. @returns {object} Website state retaining unknown fields in nativeDocument. */
export function fromNative(document, local) {
  const joined = list(local.projects).filter((item) => item.cloudChatOnly),
    joinedIds = new Set(joined.map((item) => item.id));
  const state = {
    ...local,
    projects: joined,
    notes: list(local.notes).filter((item) => joinedIds.has(item.project)),
    tasks: list(local.tasks).filter((item) => joinedIds.has(item.project)),
    sprints: list(local.sprints).filter((item) => joinedIds.has(item.project)),
    nativeDocument: structuredClone(document),
    profile: {
      ...local.profile,
      displayName: document.displayName || local.profile?.displayName || "You",
    },
  };
  for (const record of document.projects) {
    const personal = isPersonalDocuments(record);
    if (personal) {
      const pw = record.web || {};
      if (pw.webTheme === "dark" || pw.webTheme === "light") {
        state.theme = pw.webTheme;
        state.webTheme = pw.webTheme;
      }
      if (typeof pw.birthDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(pw.birthDate)) {
        state.profile.birthDate = pw.birthDate;
      }
      if (pw.onboardingSurvey && typeof pw.onboardingSurvey === "object") {
        state.profile.onboardingSurvey = structuredClone(pw.onboardingSurvey);
      }
      if (pw.onboarding && typeof pw.onboarding === "object") {
        state.onboarding = structuredClone(pw.onboarding);
      }
      if (pw.starterSeeded) state.starterSeeded = true;
      if (Array.isArray(pw.docFolders) && pw.docFolders.length) state.docFolders = [...pw.docFolders];
    }
    const web = record.web || {},
      project = {
        ...web,
        id: record.id,
        name: record.name || "Untitled project",
        calendarEndpoint: Object.hasOwn(record,"calendarEndpoint") ? record.calendarEndpoint : web.calendarEndpoint || "",
        description: record.description || web.description || "",
        color: web.color || "green",
        icon: web.icon || "◈",
        members: web.members || [state.profile.displayName],
        owner: web.owner || state.profile.displayName,
      };
    if (record.vault) project.vault = record.vault;
    if (record.workActivity || web.workActivity) project.workActivity = mergeActivity(web.workActivity, record.workActivity);
    const cached = local.projects?.find((item) => item.id === record.id);
    if (cached?.cloudSpaceId) project.cloudSpaceId = cached.cloudSpaceId;
    if (cached?.cloudMembers) {
      project.cloudMembers = cached.cloudMembers;
      project.members = cached.cloudMembers.map((item) => item.name);
      project.owner =
        cached.cloudMembers.find((item) => item.owner)?.name || project.owner;
    }
    if (!personal) state.projects.push(project);
    for (const note of list(record.notes)) {
      const body = String(note.body || ""),
        view = {
          ...note.web,
          id: note.id,
          project: personal ? "" : record.id,
          author: note.addedBy || note.name || "Unknown author",
          body,
          folder: note.folder || "",
          comments: list(note.comments).map((item) => fromComment(item, body)),
        };
      if (note.web?.htmlBody !== body) delete view.html;
      state.notes.push(view);
    }
    for (const [index, task] of list(record.tasks).entries())
      state.tasks.push({
        ...task.web,
        id: task.id,
        project: record.id,
        title: task.name || "Untitled work item",
        description: task.description || "",
        type: task.type || "Task",
        status: ["Not started", "In progress", "In review", "Done"].includes(
          task.status,
        )
          ? task.status
          : "Not started",
        points: Number.isInteger(task.storyPoints) ? task.storyPoints : 0,
        assignee: task.assignee || "Unassigned",
        assigneeUid: task.assigneeUid || "",
        ...(task.calendar?{calendar:task.calendar}:{}),
        ...(typeof task.due==="string"?{due:task.due}:{}),
        sprintId: task.sprint || "",
        key: task.web?.key || `BLT-${task.issueNumber || index + 1}`,
        completedOn: task.completedOn || "",
        // Fields the Android app writes at the top level of a task.
        ...(typeof task.priority === "string" ? { priority: task.priority } : {}),
        ...(typeof task.labels === "string" ? { labels: task.labels.split(",").map((l) => l.trim()).filter(Boolean) } : {}),
        ...(task.issueComments ? { issueComments: task.issueComments } : {}),
      });
    for (const sprint of list(record.sprints)) {
      const start = Date.parse(`${sprint.start}T00:00:00Z`),
        now = Date.now(),
        status =
          sprint.web?.status ||
          (Date.parse(`${sprint.end}T23:59:59Z`) < now
            ? "completed"
            : start <= now
              ? "active"
              : "planned"),
        tasks = state.tasks.filter(
          (task) => task.project === record.id && task.sprintId === sprint.id,
        ),
        scope = tasks.reduce((sum, task) => sum + task.points, 0);
      const observations = Object.entries(sprint.pointHistory || {}).map(
        ([day, remaining]) => ({
          at: Date.parse(`${day}T12:00:00Z`),
          remaining,
          scope: Math.max(scope, remaining),
          completed: Math.max(0, scope - remaining),
          status,
        }),
      );
      const webHistory = list(sprint.web?.effortHistory);
      state.sprints.push({
        ...sprint.web,
        id: sprint.id,
        project: record.id,
        title: sprint.name || "Sprint",
        start: sprint.start,
        end: sprint.end,
        status,
        startingPoints:
          sprint.pointOpeningScope ?? sprint.web?.startingPoints ?? scope,
        startedAt: sprint.web?.startedAt ?? start,
        effortHistory: [...observations, ...webHistory].sort(
          (a, b) => a.at - b.at,
        ),
      });
    }
  }
  return state;
}
/** Maps website edits into the same nested records used by Android, preserving native-only data. @param {object} state Saved website state. @returns {object} Canonical Android document. */
export function toNative(state) {
  const base = state.nativeDocument || { projects: [], displayName: "" };
  if (
    state.nativeDocument &&
    sameData(projection(state), projection(fromNative(base, state)))
  )
    return structuredClone(base);
  const nativeNotes = new Map(
    base.projects
      .flatMap((project) => list(project.notes))
      .map((note) => [note.id, note]),
  );
  const projects = state.projects
    .filter((project) => !project.cloudChatOnly)
    .map((project) => {
      const prior = original(base.projects, project.id),
        tasks = state.tasks.filter((item) => item.project === project.id),
        notes = state.notes.filter((item) => item.project === project.id),
        sprints = list(state.sprints).filter(
          (item) => item.project === project.id,
        );
      const record = overlay(prior, {
        id: project.id,
        name: project.name,
        calendarEndpoint: project.calendarEndpoint || "",
        description: project.description || "",
        web: { ...prior.web, ...project, calendarEndpoint: project.calendarEndpoint || "" },
      });
      delete record.web.vault;
      delete record.web.webVaultDevice;
      delete record.web.cloudMembers;
      if (project.workActivity) record.workActivity = mergeActivity(prior.workActivity, project.workActivity);
      if (project.vault) record.vault = project.vault;
      else delete record.vault;
      record.notes = notes.map((note) => {
        const old =
          list(prior.notes).find((item) => item.id === note.id) ||
          nativeNotes.get(note.id) ||
          {};
        return overlay(old, {
          id: note.id,
          name: note.author || "You",
          addedBy: note.author || "You",
          writerNamed: true,
          body: note.body || "",
          folder: note.folder || "",
          comments: list(note.comments).map((item) =>
            toComment(item, original(old.comments, item.id)),
          ),
          web: { ...old.web, ...note, htmlBody: note.body || "" },
        });
      });
      record.tasks = tasks.map((task, index) => {
        const old = original(prior.tasks, task.id),
          updated = overlay(old, {
            id: task.id,
            name: task.title,
            description: task.description || "",
            type: task.type || "Task",
            status: task.status,
            sprint: task.sprintId || "",
            issueNumber:
              old.issueNumber ||
              Number(/\d+$/.exec(task.key || "")?.[0]) ||
              index + 1,
            assignee: task.assignee === "Unassigned" ? "" : task.assignee,
            web: { ...old.web, ...task },
          });
        // optional web-only keys: clearing one must not bring back the copy synced earlier
        for (const key of ["epic", "parent", "blockedBy"])
          if (!Object.hasOwn(task, key)) delete updated.web[key];
        if(Object.hasOwn(task,"due"))updated.due=task.due||"";
        if (task.priority) updated.priority = task.priority;
        if (task.labels) updated.labels = task.labels.join(",");
        if (task.issueComments) updated.issueComments = task.issueComments;
        if(task.calendar)updated.calendar=task.calendar;
        if (task.assigneeUid) updated.assigneeUid = task.assigneeUid;
        else delete updated.assigneeUid;
        if (task.points > 0) updated.storyPoints = task.points;
        else delete updated.storyPoints;
        if (task.completedOn) updated.completedOn = task.completedOn;
        else if (task.status !== "Done") delete updated.completedOn;
        return updated;
      });
      record.sprints = sprints.map((sprint) => {
        const old = original(prior.sprints, sprint.id),
          history = { ...old.pointHistory };
        for (const observation of list(sprint.effortHistory))
          if (
            Number.isFinite(observation.at) &&
            Number.isFinite(observation.remaining)
          )
            history[new Date(observation.at).toISOString().slice(0, 10)] =
              observation.remaining;
        return overlay(old, {
          id: sprint.id,
          name: sprint.title,
          start: sprint.start,
          end: sprint.end,
          pointHistory: history,
          pointOpeningScope:
            sprint.startingPoints ?? old.pointOpeningScope ?? 0,
          web: { ...old.web, ...sprint },
        });
      });
      return record;
    });
  const personal = base.projects.find(isPersonalDocuments),
    loose = state.notes.filter((note) => !note.project);
  const personalMeta = {
    ...(state.webTheme ? { webTheme: state.webTheme } : {}),
    ...(state.profile?.birthDate ? { birthDate: state.profile.birthDate } : {}),
    ...(state.profile?.onboardingSurvey ? { onboardingSurvey: state.profile.onboardingSurvey } : {}),
    ...(state.onboarding ? { onboarding: state.onboarding } : {}),
    ...(state.starterSeeded ? { starterSeeded: true } : {}),
    ...(state.docFolders?.length ? { docFolders: state.docFolders } : {}),
  };
  const hasPersonalMeta = Object.keys(personalMeta).length > 0 || (personal?.web && Object.keys(personal.web).length > 0);
  if (personal || loose.length || hasPersonalMeta)
    projects.push(
      overlay(personal, {
        id: PERSONAL_DOCUMENTS_ID,
        name: "Personal documents",
        kind: "personal-documents",
        ...(hasPersonalMeta ? { web: { ...personal?.web, ...personalMeta } } : {}),
        notes: loose.map((note) =>
          toNativeNote(
            note,
            list(personal?.notes).find((item) => item.id === note.id) ||
              nativeNotes.get(note.id) ||
              {},
          ),
        ),
      }),
    );
  return { projects, displayName: state.profile?.displayName || "" };
}
/** Avoids duplicating guest projects that are already present on the signed-in account. @param {object} account Current account state. @param {object} guest Explicitly selected local workspace. @returns {object} Combined state. */
export function importGuestWorkspace(account, guest) {
  const next = structuredClone(account),
    existing = new Set(next.projects.map((item) => item.id));
  for (const note of list(guest.notes).filter((item) => !item.project)) {
    const prior = next.notes.find((item) => item.id === note.id);
    if (prior && !sameData(prior, note))
      throw Error(
        "A document with this identifier already exists. Its account copy was kept.",
      );
    if (!prior) next.notes.push(structuredClone(note));
  }
  for (const project of guest.projects) {
    if (existing.has(project.id)) {
      if (
        !sameData(
          project,
          next.projects.find((item) => item.id === project.id),
        )
      )
        throw Error(
          "A project with this identifier already exists. Its account copy was kept.",
        );
      continue;
    }
    next.projects.push(structuredClone(project));
    for (const key of ["notes", "tasks", "sprints"])
      next[key] = [
        ...list(next[key]),
        ...list(guest[key])
          .filter((item) => item.project === project.id)
          .map((item) => structuredClone(item)),
      ];
  }
  return next;
}
