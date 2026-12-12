import {captureSprintHistory} from "./features/sprint-history.js";
import {guestWorkspace} from "./features/plans.js";
import { profilePhoto } from "./features/profile.js";
import {workspaceStorageKey} from "./features/cloud/account-session.js";
export const statuses = ["Not started", "In progress", "In review", "Done"];
export const initial = {
  version: 1,
  theme: "light",
  profilePhoto: null,
  projects: [
    {
      id: "p1",
      name: "Website launch",
      color: "violet",
      description: "A new home for everything we’re building.",
      members: ["You", "Maya Chen", "Alex Morgan"],
      icon: "✳",
    },
    {
      id: "p2",
      name: "Mobile experience",
      color: "blue",
      description: "Small screens. Thoughtful details.",
      members: ["You", "Maya Chen"],
      icon: "◈",
    },
    {
      id: "p3",
      name: "Brand & storytelling",
      color: "peach",
      description: "Make every touchpoint feel like us.",
      members: ["You", "Alex Morgan"],
      icon: "◒",
    },
  ],
  tasks: [
    {
      id: "t1",
      project: "p1",
      title: "Design the new landing page",
      status: "In progress",
      points: 5,
      assignee: "You",
      type: "Story",
    },
    {
      id: "t2",
      project: "p1",
      title: "Write the product story",
      status: "In review",
      points: 3,
      assignee: "Maya Chen",
      type: "Story",
    },
    {
      id: "t3",
      project: "p2",
      title: "Polish the message composer",
      status: "Not started",
      points: 5,
      assignee: "You",
      type: "Story",
    },
    {
      id: "t4",
      project: "p1",
      title: "Set up the component library",
      status: "Done",
      points: 8,
      assignee: "Alex Morgan",
      type: "Story",
    },
    {
      id: "t5",
      project: "p3",
      title: "Explore a warmer visual direction",
      status: "In progress",
      points: 3,
      assignee: "Alex Morgan",
      type: "Story",
    },
    {
      id: "t6",
      project: "p2",
      title: "Check large-text layouts",
      status: "In review",
      points: 2,
      assignee: "Maya Chen",
      type: "Bug",
    },
    {
      id: "t7",
      project: "p1",
      title: "Review accessibility checklist",
      status: "Not started",
      points: 3,
      assignee: "You",
      type: "Bug",
    },
    {
      id: "t8",
      project: "p2",
      title: "Improve navigation transitions",
      status: "Done",
      points: 5,
      assignee: "You",
      type: "Story",
    },
  ],
  notes: [
    {
      id: "n1",
      project: "p1",
      author: "Maya Chen",
      body: "A simpler place to land\n\nWe’re making the website feel like a conversation, not a catalogue. Start with a clear story, give every section room to breathe, and let the product do the talking.\n\nWhat matters most\n• A clear first impression\n• A useful glimpse of the workspace\n• One obvious next step\n\nLet’s keep the language warm, the interface quiet, and the important details easy to find.",
    },
    {
      id: "n2",
      project: "p2",
      author: "Alex Morgan",
      body: "The details make the experience\n\nMake the message composer feel light and immediate. Keep the primary navigation predictable, respect the keyboard, and make every tap target comfortable.\n\nCheck both themes and try the whole flow with larger text before we call it done.",
    },
  ],
  messages: [
    {
      id: "m1",
      channel: "p1",
      sender: "Maya Chen",
      body: "The first pass of the landing page is ready for a look. I kept the opening a little quieter this time.",
      time: "09:41",
    },
    {
      id: "m2",
      channel: "p1",
      sender: "Alex Morgan",
      body: "Love the direction. The extra space makes the product feel so much clearer.",
      time: "09:43",
    },
    {
      id: "m3",
      channel: "p1",
      sender: "You",
      body: "Agreed. Let’s bring that same rhythm into the mobile screens.",
      time: "09:46",
    },
    {
      id: "m4",
      channel: "p1",
      sender: "Maya Chen",
      body: "Perfect. I’ll add the updated notes to the project so everything stays together.",
      time: "09:47",
    },
    {
      id: "m5",
      channel: "p2",
      sender: "Maya Chen",
      body: "Ready to review the mobile experience together?",
      time: "10:12",
    },
    {
      id: "m6",
      channel: "dm-maya",
      sender: "Maya Chen",
      body: "Hey! Could you take a look at the product story when you get a moment?",
      time: "10:24",
    },
    {
      id: "m7",
      channel: "dm-alex",
      sender: "Alex Morgan",
      body: "The component library is ready. Happy to walk you through it.",
      time: "Yesterday",
    },
  ],
  directs: [
    {
      id: "dm-maya",
      name: "Maya Chen",
      role: "Product designer",
      color: "peach",
    },
    { id: "dm-alex", name: "Alex Morgan", role: "Engineer", color: "blue" },
  ],
};
const LEGACY_TYPES = { Quality: "Bug", Feature: "Story", Design: "Story", Content: "Story" };
/** Renames pre-classification types to Bug, Story and Task so saved workspaces match the type icons. @param {object[]} tasks Work items. @returns {object[]} Work items. */
const modernTypes = (tasks) => tasks.map((task) => (LEGACY_TYPES[task.type] ? { ...task, type: LEGACY_TYPES[task.type] } : task.type === "Task" && !task.parent ? { ...task, type: "Story" } : task));
/** Puts every task in the same sprint as its story, repairing tasks that were saved before they inherited it. @param {object[]} tasks Work items. @returns {object[]} Work items. */
const withStorySprints = (tasks) => { const byId = new Map(tasks.map((task) => [task.id, task])); return tasks.map((task) => { const story = task.parent && byId.get(task.parent); return story && (story.sprintId || "") !== (task.sprintId || "") ? { ...task, sprintId: story.sprintId || "" } : task; }); };
/** Reads local demo data safely, retaining a usable workspace when storage is unavailable. @returns {object} Workspace state. */
export function load() {
  try {
    const data = JSON.parse(localStorage.getItem(workspaceStorageKey()));
    return data?.version === 1 &&
      Array.isArray(data.projects) &&
      Array.isArray(data.tasks) &&
      Array.isArray(data.notes) &&
      Array.isArray(data.messages) &&
      Array.isArray(data.directs)
      ? { ...data, tasks: withStorySprints(modernTypes(data.tasks)), profilePhoto: profilePhoto(data.profilePhoto) }
      : guestWorkspace(initial);
  } catch {
    return guestWorkspace(initial);
  }
}
/** Persists a demo workspace. @param {object} state Workspace state. @returns {boolean} Whether the save succeeded. */
export function save(state) {
  try {
    const sprints=Array.isArray(state.sprints)?captureSprintHistory(state):undefined;
    localStorage.setItem(workspaceStorageKey(), JSON.stringify(sprints?{...state,sprints}:state));
    if(sprints)state.sprints=sprints;
    return true;
  } catch {
    return false;
  }
}
/** Escapes untrusted values before HTML rendering. @param {unknown} value Plain text. @returns {string} Safe text. */
export function esc(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
}
/** Calculates completed and remaining estimated effort. @param {Array} tasks Sprint tasks. @returns {object} Point totals. */
export function totals(tasks) {
  const total = tasks.reduce((sum, t) => sum + (Number(t.points) || 0), 0);
  const done = tasks
    .filter((t) => t.status === "Done")
    .reduce((sum, t) => sum + (Number(t.points) || 0), 0);
  return {
    total,
    done,
    remaining: total - done,
    percent: total ? Math.round((done / total) * 100) : 0,
  };
}
/** Derives short initials for an identity badge. @param {string} name Display name. @returns {string} Initials. */
export function initials(name) {
  return name
    .split(" ")
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
/** Returns a safe unique identifier. @returns {string} Random ID. */
export function id() {
  return crypto.randomUUID();
}

/**
 * Lists only people who belong to the selected project.
 * @param {object} state Workspace data.
 * @param {string} projectId Selected project ID.
 * @returns {Array<string>} Deduplicated membership names, preceded by Unassigned.
 */
export function projectAssignees(state, projectId) {
  const project=state.projects.find((p)=>p.id===projectId);
  return [
    "Unassigned",
    ...new Set([...(project?.owner?[project.owner]:[]),...(project?.members||[])].filter(name=>name&&name!=="Unassigned")),
  ];
}

/**
 * Prevents stale or cross-project assignments when project membership changes.
 * @param {object} state Workspace data.
 * @param {string} projectId Selected project ID.
 * @param {string} assignee Requested name.
 * @returns {string} An authorized name or Unassigned.
 */
export function normalizeAssignee(state, projectId, assignee) {
  return projectAssignees(state, projectId).includes(assignee)
    ? assignee
    : "Unassigned";
}

