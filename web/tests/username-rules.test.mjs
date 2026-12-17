import test from "node:test";
import assert from "node:assert/strict";
import { cleanUsername, usernameProblem } from "../dist/features/cloud/username-rules.js";

test("typed names are turned into allowed ones", () => {
  assert.equal(cleanUsername("Tanmay"), "tanmay");
  assert.equal(cleanUsername("_Jo Ann-Lee!"), "jo_ann_lee");
  assert.equal(usernameProblem("ab"), "At least 3 characters");
  assert.equal(usernameProblem("tanmay"), "");
});
