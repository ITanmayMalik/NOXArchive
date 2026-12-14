import test from "node:test";
import assert from "node:assert/strict";
import { hashRoute, routePath } from "../dist/features/route-path.js";

test("old hash links become paths and other fragments are left alone", () => {
  assert.equal(hashRoute("#/project/p1/board"), "/project/p1/board");
  assert.equal(hashRoute("#project/p1"), "/project/p1");
  assert.equal(hashRoute("#/docs?note=n1"), "/docs?note=n1");
  assert.equal(hashRoute("#home"), "/home");
  for (const hash of ["", "#", "#content", "#access_token=abc", undefined]) assert.equal(hashRoute(hash), null);
  assert.equal(routePath({ pathname: "/chats/x", search: "", hash: "" }), "/chats/x");
  assert.equal(routePath({ pathname: "/home", search: "", hash: "#chats" }), "/chats");
});
