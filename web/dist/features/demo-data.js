/** Local demo content: a populated workspace for trying every feature without a backend. Dates are relative to today. */
const DAY = 86_400_000;
const PEOPLE = ["You", "Maya Chen", "Alex Morgan", "Sam Rivera", "Priya Patel"];

/** Formats a day offset from today as a local ISO date. @param {number} offset Days from now. @returns {string} YYYY-MM-DD. */
function day(offset) {
  const date = new Date(Date.now() + offset * DAY);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Builds the complete demo workspace (projects, sprints, work items, notes, chats). @returns {object} Workspace state version 1. */
export function demoWorkspace() {
  const now = Date.now();
  const projects = [
    { id: "d-web", name: "Website relaunch", color: "violet", icon: "rocket", description: "New marketing site, pricing and docs.", owner: "You", members: PEOPLE.slice(0, 4), githubRepo: { fullName: "nox-demo/website-relaunch", visibility: "public", linkedBy: "You", linkedAt: 1_700_000_000_000 } },
    { id: "d-app", name: "Mobile app 2.0", color: "blue", icon: "bolt", description: "Redesigned mobile experience and offline mode.", owner: "You", members: [PEOPLE[0], PEOPLE[1], PEOPLE[4]] },
    { id: "d-brand", name: "Brand refresh", color: "peach", icon: "pen", description: "Voice, visuals and launch assets.", owner: "You", members: [PEOPLE[0], PEOPLE[2], PEOPLE[3]] },
    { id: "d-growth", name: "Growth experiments", color: "green", icon: "chart", description: "Onboarding, referrals and pricing tests.", owner: "You", members: PEOPLE },
    { id: "d-ops", name: "Support & operations", color: "teal", icon: "code", description: "Help centre, SLAs and internal tooling.", owner: "You", members: [PEOPLE[0], PEOPLE[3]] },
    { id: "d-home", name: "Personal planner", color: "rose", icon: "folder", description: "Errands, trips and side projects.", owner: "You", members: [PEOPLE[0]] },
  ];

  let number = 0;
  const tasks = [];
  /** Adds one work item with a stable BLT key. */
  const add = (project, title, status, points, assignee, type, extra = {}) => {
    number += 1;
    tasks.push({ id: `dt${number}`, key: `BLT-${number}`, project, title, status, points, assignee, type, due: "", ...extra });
  };

  // Website relaunch: completed sprint, active sprint, planned sprint and backlog.
  const done = (n) => day(-n);
  add("d-web", "Audit current site content", "Done", 3, "Maya Chen", "Story", { sprintId: "ds-web-1", completedOn: done(18), due: done(20) });
  add("d-web", "Define new information architecture", "Done", 5, "You", "Story", { sprintId: "ds-web-1", completedOn: done(16), due: done(17) });
  add("d-web", "Set up component library", "Done", 8, "Alex Morgan", "Story", { sprintId: "ds-web-1", completedOn: done(12), due: done(13) });
  add("d-web", "Design the new landing page", "In progress", 5, "You", "Story", { sprintId: "ds-web-2", due: day(2), description: "Hero, social proof, feature grid and pricing teaser. Keep the opening quiet." });
  add("d-web", "Write the product story", "In review", 3, "Maya Chen", "Story", { sprintId: "ds-web-2", due: day(1) });
  add("d-web", "Build pricing page", "In progress", 5, "Alex Morgan", "Story", { sprintId: "ds-web-2", due: day(4) });
  add("d-web", "Review accessibility checklist", "Not started", 3, "You", "Bug", { sprintId: "ds-web-2", due: day(5) });
  add("d-web", "Fix mobile navigation overflow", "Not started", 2, "Sam Rivera", "Bug", { sprintId: "ds-web-2", due: day(-1), description: "Overdue on purpose so the overdue styling is visible." });
  add("d-web", "Migrate blog posts", "Not started", 5, "Sam Rivera", "Story", { sprintId: "ds-web-3", due: day(12) });
  add("d-web", "Add cookie preferences banner", "Not started", 2, "Alex Morgan", "Story", { sprintId: "ds-web-3", due: day(14) });
  add("d-web", "Set up redirects from the old site", "Not started", 3, "You", "Story");
  add("d-web", "Localise the footer", "Not started", 1, "", "Story");

  // Mobile app 2.0.
  add("d-app", "Polish the message composer", "In progress", 5, "You", "Story", { sprintId: "ds-app-1", due: day(3) });
  add("d-app", "Check large-text layouts", "In review", 2, "Maya Chen", "Bug", { sprintId: "ds-app-1", due: day(2) });
  add("d-app", "Improve navigation transitions", "Done", 5, "You", "Story", { sprintId: "ds-app-1", completedOn: day(-2) });
  add("d-app", "Offline sync for notes", "In progress", 8, "Priya Patel", "Story", { sprintId: "ds-app-1", due: day(6) });
  add("d-app", "Crash on rotating the calendar", "Not started", 3, "Priya Patel", "Bug", { sprintId: "ds-app-1", due: day(1) });
  add("d-app", "Widget for today's tasks", "Not started", 5, "", "Story");
  add("d-app", "Dark theme contrast pass", "Not started", 2, "Maya Chen", "Bug");

  // Brand refresh.
  add("d-brand", "Explore a warmer visual direction", "In progress", 3, "Alex Morgan", "Story", { due: day(3) });
  add("d-brand", "Write the voice and tone guide", "In review", 3, "Sam Rivera", "Story", { due: day(2) });
  add("d-brand", "Launch announcement video", "Not started", 8, "You", "Story", { due: day(20) });
  add("d-brand", "Update social profiles", "Done", 1, "Sam Rivera", "Story", { completedOn: day(-3) });

  // Growth experiments.
  add("d-growth", "Referral programme prototype", "In progress", 5, "Priya Patel", "Story", { due: day(7) });
  add("d-growth", "Onboarding checklist A/B test", "Not started", 3, "You", "Story", { due: day(9) });
  add("d-growth", "Pricing page copy test", "In review", 2, "Maya Chen", "Story", { due: day(4) });
  add("d-growth", "Weekly metrics digest", "Done", 2, "You", "Story", { completedOn: day(-1) });
  add("d-growth", "Churn survey analysis", "Not started", 3, "Alex Morgan", "Story");

  // Support & operations.
  add("d-ops", "Rewrite top 10 help articles", "In progress", 5, "Sam Rivera", "Story", { due: day(5) });
  add("d-ops", "Define support response times", "Done", 2, "You", "Story", { completedOn: day(-6) });
  add("d-ops", "Set up status page", "Not started", 3, "You", "Story", { due: day(10) });

  // Personal planner.
  add("d-home", "Book flights for the conference", "Not started", 1, "You", "Story", { due: day(8) });
  add("d-home", "Renew passport", "In progress", 2, "You", "Story", { due: day(15) });
  add("d-home", "Plan the weekend trip", "Done", 2, "You", "Story", { completedOn: day(-4) });

  // Types: Story/Task/Bug are built in; anything else becomes a project-specific custom type.
  const BUILT_IN = ["Story", "Task", "Bug"];
  for (const project of projects) project.workTypes = [...new Set(tasks.filter((t) => t.project === project.id && !BUILT_IN.includes(t.type)).map((t) => t.type))];

  // Epics group related work; they are not work items. Assign by title so the demo reads naturally.
  const epicDefs = {
    "d-web": [["e-web-launch", "Public launch", "violet", ["Design the new landing page", "Build pricing page", "Set up redirects from the old site", "Add cookie preferences banner", "Review accessibility checklist"]], ["e-web-content", "Content migration", "amber", ["Write the product story", "Migrate blog posts", "Audit current site content", "Localise the footer"]]],
    "d-app": [["e-app-offline", "Offline mode", "teal", ["Offline sync for notes", "Crash on rotating the calendar"]], ["e-app-polish", "Polish", "rose", ["Polish the message composer", "Check large-text layouts", "Improve navigation transitions", "Dark theme contrast pass"]]],
    "d-brand": [["e-brand-assets", "Launch assets", "peach", ["Launch announcement video", "Update social profiles", "Explore a warmer visual direction"]]],
    "d-growth": [["e-growth-activation", "Activation", "green", ["Onboarding checklist A/B test", "Referral programme prototype", "Pricing page copy test"]]],
  };
  // Tasks sit under a story; everything else stays a story or bug.
  const childOf = { "Write the product story": "Design the new landing page", "Set up redirects from the old site": "Migrate blog posts", "Localise the footer": "Add cookie preferences banner", "Update social profiles": "Launch announcement video", "Write the voice and tone guide": "Explore a warmer visual direction", "Pricing page copy test": "Onboarding checklist A/B test", "Churn survey analysis": "Weekly metrics digest", "Define support response times": "Rewrite top 10 help articles", "Set up status page": "Rewrite top 10 help articles" };
  for (const project of projects) {
    project.epics = (epicDefs[project.id] || []).map(([epicId, name, color]) => ({ id: epicId, name, color }));
    for (const [epicId, , , titles] of epicDefs[project.id] || []) for (const task of tasks) if (task.project === project.id && titles.includes(task.title)) task.epic = epicId;
  }
  for (const task of tasks) {
    const parent = childOf[task.title] && tasks.find((item) => item.project === task.project && item.title === childOf[task.title]);
    if (parent) { task.type = "Task"; task.parent = parent.id; if (parent.epic) task.epic = parent.epic; else delete task.epic; }
  }

  const sprints = [
    { id: "ds-web-1", project: "d-web", title: "Sprint 1 · Foundations", start: day(-28), end: day(-14), status: "completed", startedAt: now - 28 * DAY, completedAt: now - 14 * DAY, startingPoints: 16, completedPoints: 16, unfinishedPoints: 0 },
    { id: "ds-web-2", project: "d-web", title: "Sprint 2 · Landing and pricing", start: day(-7), end: day(7), status: "active", startedAt: now - 7 * DAY, startingPoints: 18 },
    { id: "ds-web-3", project: "d-web", title: "Sprint 3 · Content and polish", start: day(8), end: day(22), status: "planned" },
    { id: "ds-app-1", project: "d-app", title: "Sprint 12", start: day(-5), end: day(9), status: "active", startedAt: now - 5 * DAY, startingPoints: 23 },
  ];

  const body = (title, ...paragraphs) => [title, ...paragraphs].join("\n\n");
  const notes = [
    { id: "dn1", project: "d-web", author: "Maya Chen", body: body("A simpler place to land", "We’re making the website feel like a conversation, not a catalogue. Start with a clear story, give every section room to breathe, and let the product do the talking.", "What matters most\n- One clear message above the fold\n- Real screenshots, not stock imagery\n- A pricing section people can read in ten seconds"), comments: [] },
    { id: "dn2", project: "d-web", author: "You", body: body("Launch checklist", "Before we go live:\n- Redirects from the old site are tested\n- Accessibility checklist signed off\n- Analytics events reviewed\n- Cookie preferences banner shipped", "Owner: You · Target: end of Sprint 3"), comments: [] },
    { id: "dn3", project: "d-app", author: "Alex Morgan", body: body("The details make the experience", "Make the message composer feel light and immediate. Keep the primary navigation predictable, respect the keyboard, and make every tap target comfortable.", "Check both themes and try the largest text size before every release."), comments: [] },
    { id: "dn4", project: "d-brand", author: "Sam Rivera", body: body("Voice and tone", "We sound like a thoughtful colleague: warm, direct and a little dry. Never shouty. Never vague.", "Do: short sentences, concrete examples.\nDon’t: jargon, exclamation marks, filler."), comments: [] },
    { id: "dn5", project: "d-growth", author: "Priya Patel", body: body("Experiment log", "Referral prototype: 3 of 10 test users shared a link unprompted.\nChecklist A/B: variant B finished onboarding 18% more often (small sample).", "Next: widen the test to 200 users."), comments: [] },
    { id: "dn6", project: "d-ops", author: "You", body: body("Support playbook", "First response in 4 business hours. Escalate anything involving billing or data loss to a human the same day.", "Templates live in the help centre drafts."), comments: [] },
    { id: "dn7", project: "d-home", author: "You", body: body("Trip ideas", "Lisbon in the spring, Kyoto in the autumn. Look at train options before flights."), comments: [] },
  ];

  const time = (hour, minute) => `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  let mid = 0;
  const say = (channel, sender, text, at) => ({ id: `dm${++mid}`, channel, sender, body: text, time: at });
  const messages = [
    say("d-web", "Maya Chen", "The first pass of the landing page is ready for a look. I kept the opening a little quieter this time.", time(9, 41)),
    say("d-web", "Alex Morgan", "Love the direction. The extra space makes the product feel so much clearer.", time(9, 43)),
    say("d-web", "You", "Agreed. Let’s bring that same rhythm into the mobile screens.", time(9, 46)),
    say("d-web", "Sam Rivera", "I’ll migrate the blog posts once the pricing page is merged.", time(9, 52)),
    say("d-web", "Maya Chen", "Perfect. I’ll add the updated notes to the project so everything stays together.", time(9, 55)),
    say("d-app", "Priya Patel", "Offline sync is working for notes. Conflicts on comments still need a rule.", time(10, 12)),
    say("d-app", "You", "Last write wins for now, and we show a small “updated elsewhere” marker.", time(10, 15)),
    say("d-brand", "Alex Morgan", "Two warm palettes are up for review in the project notes.", time(11, 2)),
    say("d-growth", "Priya Patel", "Referral prototype is live for the internal group.", time(14, 20)),
    say("dm-maya", "Maya Chen", "Hey! Could you take a look at the product story when you get a moment?", time(10, 24)),
    say("dm-maya", "You", "On it. I’ll leave comments in the note.", time(10, 30)),
    say("dm-alex", "Alex Morgan", "The component library is ready. Happy to walk you through it.", "Yesterday"),
    say("dm-sam", "Sam Rivera", "Can you review the help article drafts tomorrow?", "Yesterday"),
  ];
  const directs = [
    { id: "dm-maya", name: "Maya Chen", role: "Product designer", color: "peach" },
    { id: "dm-alex", name: "Alex Morgan", role: "Engineer", color: "blue" },
    { id: "dm-sam", name: "Sam Rivera", role: "Content lead", color: "green" },
    { id: "dm-priya", name: "Priya Patel", role: "Growth analyst", color: "violet" },
  ];

  return {
    version: 1,
    theme: "light",
    profilePhoto: null,
    projects,
    tasks,
    notes,
    messages,
    directs,
    sprints,
    nextTaskNumber: number + 1,
    starred: [{ kind: "project", id: "d-web" }, { kind: "note", id: "dn1" }],
    recent: [
      { kind: "project", id: "d-web", openedAt: now - 3_600_000 },
      { kind: "project", id: "d-app", openedAt: now - 7_200_000 },
      { kind: "note", id: "dn2", openedAt: now - 10_800_000 },
    ],
    profile: { displayName: "You", bio: "Exploring the NOX Archive demo workspace." },
  };
}
