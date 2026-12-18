import test from "node:test";
import assert from "node:assert/strict";
import { cleanUsername, usernameProblem, displayNameProblem, nameBlocked } from "../dist/features/cloud/username-rules.js";

test("typed names are turned into allowed ones", () => {
  assert.equal(cleanUsername("Tanmay"), "tanmay");
  assert.equal(cleanUsername("_Jo Ann-Lee!"), "jo_ann_lee");
  assert.equal(usernameProblem("abc"), "At least 4 characters");
  assert.equal(usernameProblem("tanmay"), "");
});

test("reserved, look-alike and abusive names are refused", () => {
  for (const bad of ["admin", "Admin", "4dmin", "noxarchive", "support", "xxfuckxx"]) assert.ok(nameBlocked(bad), bad);
  assert.equal(usernameProblem("admin"), "Please choose a different name");
  assert.equal(nameBlocked("tanmay_malik"), false);
});

test("display names need 4 to 40 plain characters", () => {
  assert.match(displayNameProblem("Tan"), /at least 4/);
  assert.equal(displayNameProblem("Tanmay Malik"), "");
  assert.match(displayNameProblem("<b>bold</b>"), /letters/);
  assert.match(displayNameProblem("Admin"), /different/);
});
