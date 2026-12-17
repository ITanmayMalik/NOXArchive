import test from "node:test";
import assert from "node:assert/strict";
import { createGithubService } from "../github-service.mjs";

const sha = "a".repeat(40), path = `/api/github/project/p1/commits/${sha}`;
async function call(service, pathname = path) {
  const out = {};
  const handled = await service.handle({ method: "GET" }, { writeHead: (status) => { out.status = status; }, end: (body) => { out.body = JSON.parse(body); } }, new URL(pathname, "http://x"));
  return { handled, ...out };
}

test("reads nothing until an access check is supplied", async () => {
  let asked = 0;
  const off = createGithubService({ fetcher: async () => { asked++; } });
  assert.equal((await call(off)).status, 501);
  assert.equal((await call(createGithubService({ authorize: async () => null }))).status, 403);
  assert.equal(asked, 0);
  assert.equal((await call(off, "/app")).handled, false);
});

test("returns names and counts without the changed lines, and keeps them", async () => {
  let asked = 0;
  const service = createGithubService({
    authorize: async () => ({ owner: "o", repo: "r", token: "t" }),
    fetcher: async () => { asked++; return { ok: true, json: async () => ({ stats: { additions: 3, deletions: 1 }, files: [{ filename: "a.js", status: "modified", additions: 3, deletions: 1, patch: "secret" }] }) }; },
  });
  const first = await call(service); await call(service);
  assert.deepEqual(first.body, { stats: { additions: 3, deletions: 1 }, files: [{ path: "a.js", status: "modified", additions: 3, deletions: 1 }], moreFiles: 0 });
  assert.equal(asked, 1);
});
