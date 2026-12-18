/**
 * Seeds a brand-new account workspace once with one starter spreadsheet, one starter document,
 * and one interactive walkthrough covering NOX Archive features (never adds duplicates or touches existing work).
 * @param {object} state Mutable workspace state.
 * @returns {boolean} True when starter items were added.
 */
export function seedStarterWorkspace(state) {
  if (!state || state.starterSeeded) return false;
  state.starterSeeded = true;
  const hasProjects = Array.isArray(state.projects) && state.projects.some((p) => !p.cloudChatOnly);
  const hasNotes = Array.isArray(state.notes) && state.notes.length > 0;
  if (hasProjects || hasNotes) return false;

  const now = Date.now();
  const localDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const startDay = localDay(new Date(now));
  const endDay = localDay(new Date(now + 14 * 86_400_000));
  const author = String(state.profile?.displayName || "You").trim() || "You";
  const projectId = crypto.randomUUID();
  const sprintId = crypto.randomUUID();
  const sheetId = crypto.randomUUID();
  const docId = crypto.randomUUID();
  const tourId = crypto.randomUUID();

  state.projects = state.projects || [];
  state.projects.push({
    id: projectId,
    name: "Getting Started",
    color: "green",
    description: "Sample project with an interactive walkthrough, sprint, note template, and budget spreadsheet.",
    members: [author],
    owner: author,
    icon: "✳",
    docFolders: ["Templates"],
    isSample: true,
  });

  state.sprints = state.sprints || [];
  state.sprints.push({
    id: sprintId,
    project: projectId,
    title: "Sprint 1",
    start: startDay,
    end: endDay,
    status: "active",
    startingPoints: 8,
    startedAt: now,
  });

  state.tasks = state.tasks || [];
  state.tasks.push(
    { id: crypto.randomUUID(), project: projectId, sprintId, title: "Explore the interactive walkthrough doc", status: "Done", points: 2, assignee: author, type: "Task" },
    { id: crypto.randomUUID(), project: projectId, sprintId, title: "Try formulas in Budget Tracker", status: "In progress", points: 3, assignee: author, type: "Story" },
    { id: crypto.randomUUID(), project: projectId, sprintId, title: "Link a document in Chat using #", status: "Not started", points: 3, assignee: author, type: "Task" },
  );

  const sheetRows = [
    ["Category", "Planned", "Actual", "Remaining"],
    ["Hosting & domain", "180", "145", "=B2-C2"],
    ["Design assets", "120", "90", "=B3-C3"],
    ["Cloud storage", "60", "42", "=B4-C4"],
    ["Device testing", "200", "0", "=B5-C5"],
    ["Total", "=SUM(B2:B5)", "=SUM(C2:C5)", "=SUM(D2:D5)"],
  ];
  const sheetMeta = {
    v: 1,
    nRows: 100,
    nCols: 26,
    widths: { 0: 180, 1: 120, 2: 120, 3: 120 },
    fmt: {
      "0,0": { b: 1 }, "0,1": { b: 1, a: "r" }, "0,2": { b: 1, a: "r" }, "0,3": { b: 1, a: "r" },
      "1,1": { a: "r", n: "c" }, "1,2": { a: "r", n: "c" }, "1,3": { a: "r", n: "c" },
      "2,1": { a: "r", n: "c" }, "2,2": { a: "r", n: "c" }, "2,3": { a: "r", n: "c" },
      "3,1": { a: "r", n: "c" }, "3,2": { a: "r", n: "c" }, "3,3": { a: "r", n: "c" },
      "4,1": { a: "r", n: "c" }, "4,2": { a: "r", n: "c" }, "4,3": { a: "r", n: "c" },
      "5,0": { b: 1 }, "5,1": { b: 1, a: "r", n: "c" }, "5,2": { b: 1, a: "r", n: "c" }, "5,3": { b: 1, a: "r", n: "c" },
    },
    frozenRows: 1,
    frozenCols: 0,
    frozen: true,
    charts: [],
  };

  const docHtml = [
    "<h1>Project brief &amp; notes</h1>",
    "<p>Use this template to capture goals, decisions, and next steps for your project.</p>",
    "<h2>Goals</h2>",
    "<ul><li>Define scope and timeline</li><li>Assign tasks on the Kanban board</li><li>Track key files inside Docs &amp; Folders</li></ul>",
    "<h2>Action items</h2>",
    '<ul class="doc-todo"><li>Share brief with teammates</li><li>Finalize milestones for Sprint 1</li></ul>',
  ].join("");
  const docBody = "Project brief & notes\nUse this template to capture goals, decisions, and next steps for your project.\nGoals\n• Define scope and timeline\n• Assign tasks on the Kanban board\n• Track key files inside Docs & Folders\nAction items\n• Share brief with teammates\n• Finalize milestones for Sprint 1";

  const tourHtml = [
    "<h1>Welcome to NOX Archive</h1>",
    '<blockquote class="doc-callout">Your workspace syncs across web and Android in real time. Check off steps below as you explore!</blockquote>',
    "<h2>What you can do here</h2>",
    "<ul>",
    "<li><strong>Projects, Boards &amp; Sprints:</strong> Organize work items, track story points, and view progress insights.</li>",
    "<li><strong>Docs, Folders &amp; Spreadsheets:</strong> Type <code>/</code> on any blank line for headings, callouts, checklists, or code blocks — or create spreadsheets with live formulas.</li>",
    "<li><strong>Project Chat &amp; #Document Links:</strong> Type <code>#</code> or <code>/</code> inside project chat to link a project document directly — clicking opens it in a new tab.</li>",
    "<li><strong>Encrypted Vault:</strong> Protect API keys and <code>.env</code> secrets with AES-256-GCM encryption and your vault password across web and mobile.</li>",
    "<li><strong>Appearance &amp; Password Control:</strong> Switch Light/Dark mode or manage your independent email password and resets under Account &amp; settings.</li>",
    "</ul>",
    "<h2>Interactive checklist</h2>",
    '<ul class="doc-todo">',
    "<li>Open the Budget Tracker spreadsheet and update any cell to watch formulas recalculate</li>",
    "<li>Check off this box right here inside the editor</li>",
    "<li>Open Getting Started in Chat and mention #Feature Walkthrough</li>",
    "</ul>",
  ].join("");
  const tourBody = "Welcome to NOX Archive\nYour workspace syncs across web and Android in real time. Check off steps below as you explore!\nWhat you can do here\n• Projects, Boards & Sprints: Organize work items, track story points, and view progress insights.\n• Docs, Folders & Spreadsheets: Type / on any blank line for headings, callouts, checklists, or code blocks — or create spreadsheets with live formulas.\n• Project Chat & #Document Links: Type # or / inside project chat to link a project document directly — clicking opens it in a new tab.\n• Encrypted Vault: Protect API keys and .env secrets with AES-256-GCM encryption and your vault password across web and mobile.\n• Appearance & Password Control: Switch Light/Dark mode or manage your independent email password and resets under Account & settings.\nInteractive checklist\n• Open the Budget Tracker spreadsheet and update any cell to watch formulas recalculate\n• Check off this box right here inside the editor\n• Open Getting Started in Chat and mention #Feature Walkthrough";

  state.notes = state.notes || [];
  state.notes.push(
    {
      id: tourId,
      clientMutationId: tourId,
      project: projectId,
      folder: "",
      author,
      title: "Feature Walkthrough",
      body: tourBody,
      html: tourHtml,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: docId,
      clientMutationId: docId,
      project: projectId,
      folder: "Templates",
      author,
      title: "Project Brief",
      body: docBody,
      html: docHtml,
      createdAt: now - 1000,
      updatedAt: now - 1000,
    },
    {
      id: sheetId,
      clientMutationId: sheetId,
      project: projectId,
      folder: "Templates",
      author,
      title: "Budget Tracker",
      body: "",
      kind: "sheet",
      rows: sheetRows,
      sheet: sheetMeta,
      createdAt: now - 2000,
      updatedAt: now - 2000,
    },
  );
  return true;
}

/** Deletes the seeded sample project and its tasks, sprints, and docs in one click. */
export function removeSampleProject(state) {
  if (!state || !Array.isArray(state.projects)) return false;
  const sampleIds = new Set(
    state.projects
      .filter((p) => p?.isSample || p?.name === "Getting Started")
      .map((p) => p.id),
  );
  if (!sampleIds.size) return false;
  state.projects = state.projects.filter((p) => !sampleIds.has(p.id));
  state.tasks = (state.tasks || []).filter((t) => !sampleIds.has(t.project));
  state.sprints = (state.sprints || []).filter((s) => !sampleIds.has(s.project));
  state.notes = (state.notes || []).filter((n) => !sampleIds.has(n.project));
  return true;
}

/** Seeds the local sample project for a guest workspace without touching any server. */
export function loadGuestSampleWorkspace(state) {
  if (!state) return false;
  state.starterSeeded = false;
  return seedStarterWorkspace(state);
}
