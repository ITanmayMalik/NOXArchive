import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import http from "node:http";
const port = 4174;
/** Requests a raw URL path without client-side normalization. @param {string} path Raw path. @param {string} method HTTP method. @returns {Promise<object>} Response status and body. */
function request(path, method = "GET") {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { hostname: "127.0.0.1", port, path, method },
      (res) => {
        let body = "";
        res.on("data", (c) => (body += c));
        res.on("end", () =>
          resolve({ status: res.statusCode, headers: res.headers, body }),
        );
      },
    );
    req.on("error", reject);
    req.end();
  });
}
test("local server serves assets and rejects traversal and mutations", async () => {
  const server = spawn(process.execPath, ["server.mjs"], {
    cwd: new URL("..", import.meta.url),
    env: { ...process.env, PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  try {
    await new Promise((resolve, reject) => {
      server.stdout.once("data", resolve);
      server.once("error", reject);
      server.once("exit", (code) => reject(Error(`Server exit ${code}`)));
    });
    for (const path of [
      "/",
      "/overview",
      "/login",
      "/signup",
      "/for-developers",
      "/features/api-key-vault",
      "/app.js",
      "/workspace.css",
      "/jira.css",
      "/messaging.css",
      "/docs.css",
      "/features/documents.js",
      "/features/documents-sanitize.js",
      "/features/chats.js",
      "/features/resizable-panels.js",
      "/features/panel-sizes.js",
      "/api/drive-config",
      "/features/profile-crop.js",
      "/features/drive-client.js",
      "/account-settings.css",
      "/drive.css",
      "/craft.css",
      "/interaction-craft.css",
      "/features/interaction-craft.js",
      "/features/chat-interactions.js",
      "/features/command-palette.js",
      "/features/document-commands.js",
    ]) {
      const result = await request(path);
      assert.equal(result.status, 200, path);
      assert.match(
        result.headers["content-security-policy"],
        /script-src 'self'/,
      );
    }
    const first=await request("/"),second=await request("/");
    const nonce=first.body.match(/<style nonce="([^"]+)">/)?.[1];
    assert(nonce);assert(first.headers["content-security-policy"].includes(`'nonce-${nonce}'`));
    assert(!second.body.includes(`nonce="${nonce}"`));
    assert(!first.headers["content-security-policy"].includes("unsafe-inline"));
    assert.deepEqual(Object.keys(JSON.parse((await request("/api/drive-config")).body)).sort(),["apiKey","appId","clientId"]);
    assert.equal((await request("/%2e%2e%5cpackage.json")).status, 404);
    assert.equal((await request("/../package.json")).status, 404);
    assert.equal((await request("/%")).status, 404);
    assert.equal((await request("/", "POST")).status, 405);
    assert.equal((await request("/", "HEAD")).body, "");
    assert.equal((await request("/.env")).status, 404);
    assert.equal((await request("/missing.txt")).status, 404);
    assert.equal((await request("/missing.xml")).status, 404);
    assert.equal((await request("/not-a-route")).status, 404);
    const oldHome = await request("/home?tab=recent");
    assert.equal(oldHome.status, 308);
    assert.equal(oldHome.headers.location, "/?tab=recent");
    const workspace = await request("/");
    assert(!workspace.body.includes('marketing.js'));
    assert(first.body.includes('/assets/workspace-'));
    const overview = await request('/overview');
    assert(overview.body.includes('marketing.js'));
    assert(!overview.body.includes('/assets/workspace-'));
  } finally {
    server.kill();
    await new Promise((resolve) => server.once("exit", resolve));
  }
});
