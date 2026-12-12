import test from "node:test";
import assert from "node:assert/strict";
import { ensureMessageIds, messageLink, toggleMessageReaction, createChatMutations } from "../dist/features/chat-interactions.js";
import { chats } from "../dist/features/chats.js";
import { initial } from "../dist/store.js";

test("legacy message IDs migrate once without changing content or existing stable links", () => {
  const state = { messages: [{ id: "stable", body: "One" }, { id: "stable", body: "Two" }, { body: "Three" }] };
  assert.equal(ensureMessageIds(state), true);
  const ids = state.messages.map(message => message.id);
  assert.equal(ids[0], "stable");
  assert.equal(new Set(ids).size, 3);
  assert.equal(ensureMessageIds(state), false);
  assert.deepEqual(state.messages.map(message => message.body), ["One", "Two", "Three"]);
});

test("message permalinks preserve the origin and identify conversation plus message", () => {
  assert.equal(messageLink("http://127.0.0.1:4173/?local=1#home", "channel one", "m1"),
    "http://127.0.0.1:4173/?local=1#chats/channel%20one/m1");
});

test("reactions toggle only the current actor and reject arbitrary reaction vocabulary", () => {
  const message = { body: "A thought", reactions: { "👍": ["Maya", "You"], "👀": ["Alex"] } };
  const reactions = toggleMessageReaction(message, "👍");
  assert.deepEqual(reactions, { "👍": ["Maya"], "👀": ["Alex"] });
  assert.deepEqual(message.reactions["👍"], ["Maya", "You"]);
  assert.deepEqual(toggleMessageReaction({ reactions }, "👍")["👍"], ["Maya", "You"]);
  assert.throws(() => toggleMessageReaction(message, "arbitrary text"));
});

test("optimistic state renders before save completes and rapid repeats do not duplicate a pending operation", async () => {
  const state = { messages: [] }; const frames = []; let complete;
  const run = createChatMutations({ getState: () => state, save: () => new Promise(resolve => { complete = resolve; }),
    onChange: () => frames.push(state.messages.length) });
  const operation = { key: "thread:one", mutationId: "stable-operation",
    apply: () => state.messages.push({ id: "m1", clientMutationId: "stable-operation" }),
    rollback: () => { state.messages = []; } };
  const first = run(operation);
  assert.deepEqual(frames, [1]);
  assert.equal(await run(operation), false);
  assert.equal(state.messages.length, 1);
  complete(true); assert.equal(await first, true);
  assert.equal(await run(operation), false);
  assert.equal(state.messages.length, 1);
});

test("failed mutation rolls back its own record while retaining another conversation's successful mutation", async () => {
  const state = { messages: [] }; const saves = []; const notices = [];
  const run = createChatMutations({ getState: () => state,
    save: () => new Promise((resolve, reject) => saves.push({ resolve, reject })),
    onChange: () => {}, onNotice: message => notices.push(message) });
  const create = (id, key) => ({ key, mutationId: id,
    apply: current => current.messages.push({ id, clientMutationId: id }),
    rollback: current => { current.messages = current.messages.filter(message => message.clientMutationId !== id); } });
  const first = run(create("one", "thread:one"));
  const second = run(create("two", "thread:two"));
  saves[1].resolve(true); assert.equal(await second, true);
  saves[0].reject(Error("Storage unavailable")); assert.equal(await first, false);
  assert.deepEqual(state.messages.map(message => message.id), ["two"]);
  assert.equal(notices.length, 1);
});

test("message markup exposes accessible actions and escapes reply previews and message bodies", () => {
  const state = structuredClone(initial);
  state.messages = [{ id: "m1", channel: "p1", sender: "You", body: "<script>bad</script>", time: "Now",
    replyTo: { id: "m0", sender: "Maya", body: "<iframe>unsafe" }, reactions: { "👍": ["You"] } }];
  const html = chats(state, { chatTab: "project", channel: "p1", chatMenuId: "m1" });
  assert(html.includes('id="message-m1"'));
  assert(html.includes('aria-label="Edit message"'));
  assert(html.includes('aria-label="Copy message link"'));
  assert(html.includes('aria-pressed="true"'));
  assert(!html.includes("<script>bad")); assert(!html.includes("<iframe>unsafe"));
});
