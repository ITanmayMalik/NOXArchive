import test from "node:test";
import assert from "node:assert/strict";
import { availableRolesForPlan, canDefineCustomRoles, memberRole, canPerform } from "../dist/features/project-roles.js";

test("role tiers map cleanly per plan", () => {
  assert.deepEqual(availableRolesForPlan("free"), ["owner", "member"]);
  assert.deepEqual(availableRolesForPlan("premium"), ["owner", "admin", "member", "viewer"]);
  assert.deepEqual(availableRolesForPlan("solo"), ["owner", "admin", "member", "viewer"]);
  assert.deepEqual(availableRolesForPlan("business"), ["owner", "admin", "member", "viewer", "client_guest"]);
  assert.equal(canDefineCustomRoles("business"), true);
  assert.equal(canDefineCustomRoles("solo"), false);
});

test("permission checks respect owner, admin, member, and viewer roles", () => {
  const project = {
    id: "p1",
    owner: "Tan",
    members: ["Tan", "Alex", "Pat"],
    memberRoles: { Alex: "admin", Pat: "viewer" },
  };
  assert.equal(memberRole(project, "Tan"), "owner");
  assert.equal(canPerform(project, "Tan", "delete"), true);
  assert.equal(canPerform(project, "Alex", "mentionEveryone"), true);
  assert.equal(canPerform(project, "Pat", "edit"), false);
  assert.equal(canPerform(project, "Pat", "view"), true);
});
