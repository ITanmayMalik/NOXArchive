import test from "node:test";
import assert from "node:assert/strict";
import {
  fromNative,
  toNative,
  importGuestWorkspace,
} from "../dist/features/cloud/workspace-adapter.js";
import {
  normalizeUsername,
  directPair,
  groupDraft,
  pendingInvitation,
} from "../dist/features/social/social-data.js";
import {
  conversationDialog,
  usernameResult,
  socialInvitationRows,
} from "../dist/features/social/social-view.js";
import { resolveShortcut } from "../dist/features/workspace-shortcuts.js";
import { initial } from "../dist/store.js";

/** Supplies an empty local cache. @returns {object} Isolated workspace. */
function empty() {
  return {
    ...structuredClone(initial),
    projects: [],
    notes: [],
    tasks: [],
    sprints: [],
    directs: [],
    messages: [],
    profile: { displayName: "Alice" },
  };
}
test("personal docs roundtrip with passage anchors and future native fields, without consuming a project", () => {
  const document = {
    displayName: "Alice",
    projects: [
      {
        id: "personal-documents",
        kind: "personal-documents",
        name: "Personal documents",
        future: "kept",
        notes: [
          {
            id: "n1",
            name: "Alice",
            addedBy: "Alice",
            body: "Hello world",
            comments: [
              {
                id: "c1",
                start: 0,
                end: 5,
                quote: "Hello",
                name: "Review",
                author: "Alice",
              },
            ],
            futureField: "preserved",
          },
        ],
      },
    ],
  };
  const state = fromNative(document, empty());
  assert.equal(state.projects.length, 0);
  assert.equal(state.notes[0].project, "");
  state.notes[0].body = "Hello earth";
  const native = toNative(state);
  assert.equal(native.projects.length, 1);
  assert.equal(native.projects[0].future, "kept");
  assert.equal(native.projects[0].notes[0].futureField, "preserved");
  assert.equal(native.projects[0].notes[0].body, "Hello earth");
  assert.equal(native.projects[0].notes[0].comments[0].quote, "Hello");
  assert.equal(
    resolveShortcut(state, { kind: "note", id: "n1" }).project,
    "Personal docs",
  );
  state.notes = [];
  assert.equal(toNative(state).projects[0].notes.length, 0);
});
test("new standalone docs serialize and explicitly imported guest docs remain personal", () => {
  const state = empty();
  state.notes.push({
    id: "n1",
    project: "",
    author: "Alice",
    body: "Personal",
    comments: [],
  });
  const native = toNative(state);
  assert.equal(native.projects[0].kind, "personal-documents");
  const received = fromNative(native, empty());
  assert.equal(received.projects.length, 0);
  assert.equal(received.notes[0].body, "Personal");
  const imported = importGuestWorkspace(empty(), state);
  assert.equal(imported.notes[0].project, "");
  assert.equal(imported.projects.length, 0);
});
test("global username invitations normalize exact handles and reject self or malformed values", () => {
  assert.equal(normalizeUsername(" @AlIce_1 "), "alice_1");
  assert.throws(() => normalizeUsername("a@b.com"));
  assert.throws(() => normalizeUsername("ab"));
  assert.equal(directPair("b", "a"), "a~b");
  assert.throws(() => directPair("a", "a"));
  assert.deepEqual(groupDraft(" Design ", "@alice, alice @bobby").usernames, [
    "alice",
    "bobby",
  ]);
  assert.equal(
    pendingInvitation({ status: "pending", expiresAt: 9 }, 10),
    false,
  );
});
test("conversation creation has no project dependency and escapes public names", () => {
  assert.match(conversationDialog("group"), /Group name/);
  assert.doesNotMatch(conversationDialog("group"), /select.*project/i);
  assert.match(
    usernameResult({ username: "<script>", pairId: "a~b" }, "a"),
    /&lt;script&gt;/,
  );
  const rows = socialInvitationRows(
    {
      socialInvites: {
        incoming: [
          {
            id: "r",
            kind: "group",
            title: "<Team>",
            fromUsername: "alice",
            status: "pending",
            expiresAt: Date.now() + 10000,
          },
        ],
      },
    },
    "incoming",
  );
  assert.match(rows, /data-social-accept="r"/);
  assert.match(rows, /&lt;Team&gt;/);
});
