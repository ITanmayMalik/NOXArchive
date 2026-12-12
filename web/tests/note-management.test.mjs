import { setAccountSession } from "../dist/features/cloud/account-session.js";
import test from "node:test";
import assert from "node:assert/strict";
import {
  managedNote,
  relocateNote,
  removeNote,
  restoreNote,
} from "../dist/features/notes/note-management-data.js";
import {
  fromNative,
  toNative,
} from "../dist/features/cloud/workspace-adapter.js";
import {
  guestWorkspace,
  assertPlanTransition,
} from "../dist/features/plans.js";
import { initial } from "../dist/store.js";

/** Creates writable projects and one richly formatted personal note. @returns {object} Isolated workspace. */
function fixture() {
  const state = guestWorkspace(initial);
  state.projects = [
    { id: "p1", name: "First", owner: "You" },
    { id: "p2", name: "Second", owner: "You" },
    { id: "shared", name: "Joined chat", cloudChatOnly: true },
  ];
  state.notes = [
    {
      id: "note",
      project: "",
      author: "Writer",
      body: "Passage text",
      html: "<p><strong>Passage</strong> text</p>",
      folder: "drafts",
      comments: [
        {
          id: "comment",
          body: "Review this",
          anchor: { start: 0, end: 7, quote: "Passage" },
          replies: [{ id: "reply", body: "Agreed" }],
        },
      ],
    },
  ];
  state.starred = [{ kind: "note", id: "note" }];
  state.recent = [{ kind: "note", id: "note", openedAt: 123 }];
  return state;
}
test("moving a note preserves identity, formatting, attribution and comments without consuming another project", () => {
  const state = fixture(),
    before = structuredClone(state),
    note = state.notes[0];
  assert.deepEqual(relocateNote(state, "note", "p1"), {
    project: "",
    folder: "drafts",
  });
  assert.equal(state.notes.length, 1);
  assert.equal(note.folder, "");
  for (const field of ["id", "body", "html", "author", "comments"])
    assert.deepEqual(note[field], before.notes[0][field]);
  assert.equal(relocateNote(state, "note", "p1"), null);
  relocateNote(state, "note", "");
  assert.equal(note.project, "");
  assertPlanTransition(before, state);
});
test("moving into a missing/read-only project or managing a joined-project note is rejected", () => {
  const state = fixture(),
    before = structuredClone(state);
  for (const target of ["missing", "shared"])
    assert.throws(() => relocateNote(state, "note", target));
  assert.deepEqual(state, before);
  state.notes[0].project = "shared";
  assert.throws(() => managedNote(state, "note"));
  assert.throws(() => removeNote(state, "note"));
});
test("delete and restore retain comments and shortcuts without overwriting a replacement", () => {
  const state = fixture(),
    before = structuredClone(state),
    snapshot = removeNote(state, "note");
  assert.equal(state.notes.length, 0);
  assert.equal(state.starred.length, 0);
  assert.equal(state.recent.length, 0);
  restoreNote(state, snapshot);
  assert.deepEqual(state, before);
  assert.throws(() => restoreNote(state, snapshot));
  assert.equal(state.notes.length, 1);
});
test("native-only document and comment fields survive moves and a synced delete/restore cycle", () => {
  setAccountSession({ uid: "test-account" });
  try {
    let state = fixture();
    const document = {
      displayName: "Writer",
      projects: [
        { id: "p1", name: "First", notes: [] },
        {
          id: "personal-documents",
          name: "Personal documents",
          kind: "personal-documents",
          notes: [
            {
              id: "note",
              name: "Writer",
              addedBy: "Writer",
              body: "Passage text",
              future: { retained: true },
              comments: [
                {
                  id: "comment",
                  name: "Review",
                  quote: "Passage",
                  start: 0,
                  futureComment: 42,
                },
              ],
            },
          ],
        },
      ],
    };
    state = fromNative(document, state);
    relocateNote(state, "note", "p1");
    let native = toNative(state),
      moved = native.projects.find((project) => project.id === "p1").notes[0];
    assert.deepEqual(moved.future, { retained: true });
    assert.equal(moved.comments[0].futureComment, 42);
    assert.equal(
      native.projects.find((project) => project.kind === "personal-documents")
        .notes.length,
      0,
    );
    state = fromNative(native, state);
    const snapshot = removeNote(state, "note");
    state = fromNative(toNative(state), state);
    restoreNote(state, snapshot);
    native = toNative(state);
    assert.deepEqual(
      native.projects.find((project) => project.id === "p1").notes[0].future,
      { retained: true },
    );
    assert.equal(
      native.projects.find((project) => project.id === "p1").notes[0]
        .comments[0].futureComment,
      42,
    );
  } finally {
    setAccountSession(null);
  }
});
