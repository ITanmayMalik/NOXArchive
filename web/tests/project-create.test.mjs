import test from "node:test";
import assert from "node:assert/strict";
import { projectTeammates, projectInviteEmails, projectDraft as createDraft, projectIcon, PROJECT_ICONS, PROJECT_COLORS } from "../dist/features/project-create-data.js";

import {PLANS} from "../dist/features/plans.js";
/** Validates legacy form fixtures under the Free account policy. @param {object} draft Form values. @param {object} state Workspace fixture. @returns {object} Validated draft. */
function projectDraft(draft,state){return createDraft(draft,{projects:[],...state},PLANS.premium);}
test("project creation only selects actual deduplicated local teammates", () => {
  const state = { directs: [{ name: "Maya" }, { name: "Maya" }, { name: "You" }, { name: "Alex" }, {}] };
  assert.deepEqual(projectTeammates(state), ["Maya", "Alex"]);
  assert.deepEqual(projectDraft({ name: " Launch ", members: ["Maya", "Maya"] }, state).members, ["You", "Maya"]);
  assert.throws(() => projectDraft({ name: "Launch", members: ["Stranger"] }, state), /workspace/);
});
test("invites normalize and deduplicate without pretending email delivery exists", () => {
  assert.deepEqual(projectInviteEmails("A@example.com; a@example.com\nB@example.org"), ["a@example.com", "b@example.org"]);
  for (const bad of ["missing-at", "a@example", "a@ex..ample.com", "<a@example.com>", "a@example.com,bad"]) assert.throws(() => projectInviteEmails(bad), /Check this email/);
  assert.throws(() => projectInviteEmails(Array.from({ length: 1001 }, (_, i) => `p${i}@example.com`).join(",")), /1,000/);
});
test("project draft validates content and restricts icon and color to presets", () => {
  assert.throws(() => projectDraft({ name: "  " }, {}), /project name/);
  assert.throws(() => projectDraft({ name: "x".repeat(81) }, {}), /80/);
  assert.throws(() => projectDraft({ name: "OK", description: "x".repeat(241) }, {}), /240/);
  const result = projectDraft({ name: "Hello", icon: "<script>", color: "red style=x", emails: "team@example.com" }, {});
  assert.equal(result.owner, "You"); assert.equal(result.icon, PROJECT_ICONS[0]); assert.equal(result.color, PROJECT_COLORS[0]);
  assert.deepEqual(result.emails, ["team@example.com"]); assert.equal(result.iconPhoto, null);
});
test("project badges reject external or active image markup", () => {
  const html = projectIcon({ icon: '<img src=x onerror="bad()">', color: 'blue" onclick="bad()', iconPhoto: "javascript:bad()" });
  assert.equal(html.includes("onerror"), false); assert.equal(html.includes("javascript:"), false); assert.equal(html.includes("onclick"), false);
  assert.match(html, /aria-hidden="true"/); assert.match(html, /violet/);
  assert.equal(projectIcon({ icon: "◈", color: "blue" }).includes("◈"), true);
});

