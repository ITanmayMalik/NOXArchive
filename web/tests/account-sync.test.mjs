import test from "node:test";
import assert from "node:assert/strict";
import { gzipSync, gunzipSync } from "node:zlib";
import {
  mergeWorkspace,
  sameData,
} from "../dist/features/cloud/workspace-merge.js";
import {
  fromNative,
  toNative,
  importGuestWorkspace,
} from "../dist/features/cloud/workspace-adapter.js";
import {
  compressWorkspace,
  decompressWorkspace,
  validRevision,
} from "../dist/features/cloud/workspace-codec.js";
import { createWorkspaceSync } from "../dist/features/cloud/workspace-sync.js";
import { cloudMessage } from "../dist/features/cloud/cloud-chat-data.js";
import {
  setAccountSession,
  setAccountPlan,
  workspaceStorageKey,
} from "../dist/features/cloud/account-session.js";
import { currentPlan, guestWorkspace } from "../dist/features/plans.js";
import { initial } from "../dist/store.js";
import { createSpaceBarrier } from "../dist/features/cloud/space-ready.js";
import { canManageLocalProject } from "../dist/features/cloud/project-ownership.js";

const fixture = {
  displayName: "Writer",
  projects: [
    {
      id: "067b3d29-547d-41d8-89cb-a05a8b5b6080",
      name: "Android project",
      future: { preserve: true },
      vault: "opaque-ciphertext",
      group: {
        id: "draft-group",
        messages: [{ id: "draft", name: "Native draft" }],
      },
      notes: [
        {
          id: "note",
          name: "Writer",
          addedBy: "Writer",
          body: "Selected passage and text",
          comments: [
            {
              id: "comment",
              name: "Discuss this",
              quote: "Selected passage",
              start: 0,
              author: "Writer",
              createdAt: "2026-12-01T00:00:00Z",
              replies: [{ id: "reply", name: "Agreed", author: "Teammate" }],
            },
          ],
        },
      ],
      tasks: [
        {
          id: "task",
          name: "Native task",
          status: "In progress",
          type: "Bug",
          sprint: "sprint",
          issueNumber: 1,
          storyPoints: 5,
          attachment: {
            id: "3de7eb1d-aa26-4072-a30e-7b4f2136ac0e",
            name: "bug.png",
            mime: "image/png",
          },
          labels: "android,release",
        },
      ],
      sprints: [
        {
          id: "sprint",
          name: "Sprint one",
          start: "2026-12-01",
          end: "2026-12-14",
          pointOpeningScope: 8,
          pointHistory: { "2026-12-01": 8, "2026-12-04": 5 },
        },
      ],
    },
  ],
};
const empty = () => guestWorkspace(initial);
test("signed-in ownership uses private workspace scope while joined projects remain protected", () => {
  try {
    setAccountSession(null);
    assert.equal(canManageLocalProject({ owner: "Another person" }), false);
    setAccountSession({ uid: "owner", email: "owner@example.invalid" });
    assert.equal(
      canManageLocalProject({ owner: "Previous display name" }),
      true,
    );
    assert.equal(
      canManageLocalProject({ owner: "You", cloudChatOnly: true }),
      false,
    );
  } finally {
    setAccountSession(null);
  }
});
test("first-message creation waits for the same acknowledged space promise", async () => {
  let calls = 0,
    release;
  const barrier = createSpaceBarrier(),
    initialize = () => {
      calls++;
      return new Promise((resolve) => (release = resolve));
    },
    first = barrier("space", initialize),
    second = barrier("space", initialize);
  await Promise.resolve();
  assert.equal(calls, 1);
  release();
  await Promise.all([first, second]);
  await assert.rejects(() =>
    barrier("bad", () => Promise.reject(Error("Denied"))),
  );
  await barrier("bad", async () => {});
});

test("Android projection is lossless until an edit, preserving opaque vault, drafts, attachments and future fields", () => {
  const view = fromNative(fixture, empty());
  assert.deepEqual(toNative(view), fixture);
  assert.equal(view.notes[0].comments[0].anchor.quote, "Selected passage");
  assert.equal(view.notes[0].comments[0].replies[0].body, "Agreed");
  assert.equal(view.tasks[0].points, 5);
  view.tasks[0].points = 8;
  view.notes[0].comments[0].body = "Updated comment";
  const result = toNative(view);
  assert.equal(result.projects[0].tasks[0].storyPoints, 8);
  assert.equal(result.projects[0].notes[0].comments[0].name, "Updated comment");
  assert.deepEqual(
    result.projects[0].tasks[0].attachment,
    fixture.projects[0].tasks[0].attachment,
  );
  assert.deepEqual(result.projects[0].future, { preserve: true });
  assert.deepEqual(result.projects[0].group, fixture.projects[0].group);
  assert.equal(result.projects[0].vault, "opaque-ciphertext");
  assert.equal(result.projects[0].tasks[0].labels, "android,release");
});
test("Android body edits invalidate stale web HTML and rebuild selected-text anchors", () => {
  const document = structuredClone(fixture);
  document.projects[0].notes[0].web = {
    html: "<p>Old text</p>",
    htmlBody: "Old text",
  };
  const view = fromNative(document, empty());
  assert.equal(view.notes[0].html, undefined);
  assert.equal(view.notes[0].body, "Selected passage and text");
  assert.equal(view.notes[0].comments[0].anchor.start, 0);
});
test("three-way merging matches Android field edits, protected deletions, duplicate issue repair and opaque vault conflicts", () => {
  const local = structuredClone(fixture),
    remote = structuredClone(fixture);
  local.projects[0].notes[0].body = "Local note";
  remote.projects[0].tasks[0].storyPoints = 13;
  const merged = mergeWorkspace(fixture, local, remote);
  assert.equal(merged.conflicts, 0);
  assert.equal(merged.document.projects[0].notes[0].body, "Local note");
  assert.equal(merged.document.projects[0].tasks[0].storyPoints, 13);
  assert.equal(merged.document.projects[0].notes[0].comments[0].start, -1);
  local.projects[0].vault = "web-cipher";
  remote.projects[0].vault = "phone-cipher";
  const conflict = mergeWorkspace(fixture, local, remote);
  assert.equal(conflict.conflicts, 1);
  assert.equal(conflict.document.projects[0].vault, "web-cipher");
  local.projects = [];
  assert.deepEqual(
    mergeWorkspace(fixture, local, remote).document.projects,
    [],
  );
});
test("workspace gzip interoperates with independent native-style gzip and rejects corrupt payloads", async () => {
  const bytes = await compressWorkspace(fixture);
  assert.deepEqual(JSON.parse(gunzipSync(bytes).toString("utf8")), fixture);
  assert.deepEqual(
    await decompressWorkspace(gzipSync(Buffer.from(JSON.stringify(fixture)))),
    fixture,
  );
  await assert.rejects(() => decompressWorkspace(new Uint8Array([1, 2, 3])));
  assert.throws(() => validRevision("../another-account"));
  assert.equal(validRevision(fixture.projects[0].id), fixture.projects[0].id);
});
test("sync retries competing commits and never loses edits made during an awaited publication", async () => {
  let current = structuredClone(fixture),
    baseline = null,
    server = null,
    publishes = 0;
  const remote = {
    async read() {
      return server;
    },
    async publish(previous, document) {
      publishes++;
      if (publishes === 1) {
        current.projects[0].notes[0].body = "Typed during upload";
      }
      server = {
        revision: crypto.randomUUID(),
        document: structuredClone(document),
        conflicts: 0,
      };
      return server;
    },
    listen() {
      return () => {};
    },
  };
  const engine = createWorkspaceSync({
    remote,
    capture: () => ({ document: structuredClone(current), baseline }),
    apply(expected, frame) {
      assert(sameData(expected, current));
      current = structuredClone(frame.document);
      baseline = frame;
      return true;
    },
  });
  await engine.run();
  engine.stop();
  assert.equal(
    server.document.projects[0].notes[0].body,
    "Typed during upload",
  );
  assert.equal(current.projects[0].notes[0].body, "Typed during upload");
  assert.equal(publishes, 2);
});
test("failed local checkpoint writes stay pending and stopped sessions cannot publish awaited reads", async () => {
  const phases = [];
  let applied = 0,
    release;
  const remote = {
    read: () => new Promise((resolve) => (release = resolve)),
    publish: async () => {
      throw Error("Should not publish after stop");
    },
    listen: () => () => {},
  };
  const engine = createWorkspaceSync({
    remote,
    capture: () => ({ document: fixture, baseline: null }),
    apply: () => {
      applied++;
    },
    onStatus: (phase) => phases.push(phase),
  });
  const running = engine.run();
  engine.stop();
  release(null);
  await running;
  assert.equal(applied, 0);
  const failed = createWorkspaceSync({
    remote: {
      read: async () => ({ revision: crypto.randomUUID(), document: fixture }),
      listen: () => () => {},
    },
    capture: () => ({ document: fixture, baseline: null }),
    apply: () => false,
    onStatus: (phase) => phases.push(phase),
  });
  await failed.run();
  failed.stop();
  assert.equal(phases.at(-1), "pending");
});
test("guest import is explicit, preserves account records, and rejects colliding identifiers", () => {
  const account = empty(),
    guest = empty();
  account.projects = [{ id: "account", name: "Account" }];
  guest.projects = [{ id: "guest", name: "Guest" }];
  guest.notes = [{ id: "gn", project: "guest", body: "Local" }];
  const merged = importGuestWorkspace(account, guest);
  assert.equal(account.projects.length, 1);
  assert.equal(merged.projects.length, 2);
  assert.equal(merged.notes[0].body, "Local");
  guest.projects = [{ id: "account", name: "Different" }];
  assert.throws(() => importGuestWorkspace(account, guest));
});
test("verified in-memory accounts use isolated caches and only server grants enable paid plans", () => {
  try {
    setAccountSession(null);
    assert.equal(currentPlan().id, "guest");
    assert.equal(workspaceStorageKey(), "bulletin.workspace.v1");
    setAccountSession({ uid: "first", email: "one@example.invalid" });
    assert.equal(currentPlan().id, "free");
    assert.equal(workspaceStorageKey(), "bulletin.account.first.v1");
    setAccountPlan("business");
    assert.equal(currentPlan().id, "business");
    setAccountSession({ uid: "second", email: "two@example.invalid" });
    assert.equal(currentPlan().id, "free");
    assert.equal(workspaceStorageKey(), "bulletin.account.second.v1");
  } finally {
    setAccountSession(null);
  }
});
test("chat projection uses real read markers and removes all text from unsent messages", () => {
  const data = {
      sender: "self",
      body: "A real message",
      sentAt: { toMillis: () => 1000 },
    },
    doc = {
      id: "m",
      data: () => data,
      metadata: { hasPendingWrites: false, fromCache: false },
    },
    members = [
      { uid: "self", name: "Me" },
      { uid: "peer", name: "Peer" },
    ];
  const unread = cloudMessage(doc, "group", "self", members, [
    { uid: "peer", readAt: { toMillis: () => 999 } },
  ]);
  assert.deepEqual(unread.readBy, []);
  assert.equal(unread.serverSaved, true);
  assert.deepEqual(
    cloudMessage(doc, "group", "self", members, [
      { uid: "peer", readAt: { toMillis: () => 1000 } },
    ]).readBy,
    ["Peer"],
  );
  data.unsent = true;
  assert.equal(cloudMessage(doc, "group", "self", members).body, "");
});

test("calendar due dates round-trip with the native Android due field",()=>{
 const document=structuredClone(fixture);document.projects[0].tasks[0].due="2028-02-29";
 const state=fromNative(document,empty());assert.equal(state.tasks[0].due,"2028-02-29");
 state.tasks[0].due="2028-03-01";
 const saved=toNative(state);assert.equal(saved.projects[0].tasks[0].due,"2028-03-01");
 saved.projects[0].tasks[0].due="2028-03-02";
 assert.equal(fromNative(saved,state).tasks[0].due,"2028-03-02");
});

test("workspace sync clears stale conflict status on clean syncs and skips adopted revisions", async () => {
  const rev1 = crypto.randomUUID(), rev2 = crypto.randomUUID();
  const serverDoc = structuredClone(fixture);
  let reads = 0, pushRev = null, phases = [];
  const engine = createWorkspaceSync({
    remote: {
      read: async () => {
        reads++;
        return { revision: rev1, conflicts: 3, document: serverDoc };
      },
      listen: (onRev) => {
        pushRev = onRev;
        return () => {};
      },
    },
    capture: () => ({ document: structuredClone(serverDoc), baseline: { revision: rev1, document: serverDoc } }),
    apply: () => true,
    onStatus: (phase) => phases.push(phase),
    delay: 0,
  });
  engine.start();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(phases.at(-1), "synced");
  assert.ok(!phases.includes("synced-conflicts"));
  const beforeAdopted = reads;
  engine.noteRevision(rev2);
  pushRev(rev2);
  await new Promise((r) => setTimeout(r, 20));
  engine.stop();
  assert.equal(reads, beforeAdopted);
});
