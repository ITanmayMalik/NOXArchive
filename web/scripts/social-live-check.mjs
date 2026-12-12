import { createRequire } from "node:module";
import { resolve } from "node:path";
import { readFile, writeFile } from "node:fs/promises";
import { gzipSync, gunzipSync } from "node:zlib";
import { randomUUID, randomBytes, createHmac } from "node:crypto";
import assert from "node:assert/strict";
import { chromium } from "playwright";

if (process.env.LIVE_FIREBASE_TEST !== "1")
  throw Error(
    "Set LIVE_FIREBASE_TEST=1 to run with disposable Firebase test accounts.",
  );
const root = process.env.FIREBASE_CLI_ROOT;
if (!root)
  throw Error(
    "Set FIREBASE_CLI_ROOT to the installed Firebase CLI package directory.",
  );
const require = createRequire(resolve(root, "package.json")),
  auth = require("./lib/auth.js"),
  account = auth.getGlobalDefaultAccount();
const credentials = await auth.getAccessToken(account.tokens.refresh_token, [
    "https://www.googleapis.com/auth/cloud-platform",
    "https://www.googleapis.com/auth/firebase",
  ]),
  config = JSON.parse(
    await readFile(new URL("../firebase-config.json", import.meta.url), "utf8"),
  ),
  project = config.projectId;
assert.equal(project, "context-haveitall");
const base = process.env.AUDIT_URL || "http://127.0.0.1:4173",
  db = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`,
  users = [],
  spaces = [],
  createdPaths = [],
  errors = [],
  testId = randomUUID(),
  projectId = randomUUID(),
  name = `sync_qa_${testId.replaceAll("-", "").slice(0, 12)}`;
let browser;
let stage = "setup";
const usedTotpCounters = new Map();
/** Uses the CLI management session only for disposable fixtures, never logging credentials. @param {string} url Management URL. @param {object} options Request. @returns {Promise<object|null>} Decoded result. */
async function admin(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${credentials.access_token}`,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(20000),
  });
  if (response.status === 404) return null;
  if (!response.ok)
    throw Error(
      `Test management request failed (${response.status}) at ${new URL(url).pathname}.`,
    );
  return response.status === 204 ? null : response.json();
}
/** Creates an isolated verified QA identity without sending any email. @returns {Promise<object>} Disposable credentials. */
async function createUser() {
  const email = `bulletin-sync-${randomUUID()}@example.invalid`,
    password = randomBytes(24).toString("base64url"),
    response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${config.apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
      },
    ),
    result = await response.json();
  if (!response.ok)
    throw Error(
      `Test account creation failed (${response.status}, ${result.error?.message || "unknown"}).`,
    );
  const user = {
    uid: result.localId,
    email,
    password,
    username: `qa_${randomBytes(10).toString("hex")}`,
  };
  users.push(user);
  await admin(
    `https://identitytoolkit.googleapis.com/v1/projects/${project}/accounts:update`,
    {
      method: "POST",
      body: JSON.stringify({ localId: user.uid, emailVerified: true }),
    },
  );
  await put(`contextAccounts/${user.uid}/identity/username`, {
    username: { stringValue: user.username },
    claimedAt: { timestampValue: new Date().toISOString() },
  });
  await put(`contextUsernames/${user.username}`, {
    ownerUid: { stringValue: user.uid },
    claimedAt: { timestampValue: new Date().toISOString() },
  });
  return user;
}
/** Writes only a fixture path whose owning test account was created by this run. @param {string} path Document path. @param {object} fields REST fields. @returns {Promise<object>} Saved document. */
async function put(path, fields) {
  if (
    !users.some(
      (user) =>
        path.startsWith(`contextAccounts/${user.uid}/`) ||
        path === `contextUsernames/${user.username}`,
    ) ||
    path.includes("..")
  )
    throw Error("Refused a non-test fixture path.");
  createdPaths.push(path);
  return admin(`${db}/${path}`, {
    method: "PATCH",
    body: JSON.stringify({ fields }),
  });
}
/** Reads a server workspace independently of browser code. @param {object} user Test identity. @returns {Promise<object>} Head and native document. */
async function native(user) {
  const head = await admin(
    `${db}/contextAccounts/${user.uid}/workspace/current`,
  );
  const inline = head?.fields?.inline?.bytesValue;
  if (!inline) throw Error("Expected an inline QA workspace.");
  return {
    head,
    document: JSON.parse(
      gunzipSync(Buffer.from(inline, "base64")).toString("utf8"),
    ),
  };
}
/** Logs into a separate device through the actual website form. @param {object} context Isolated browser. @param {object} user Test identity. @returns {Promise<object>} Page. */
async function login(context, user) {
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.text().startsWith("NOX Archive invitation"))
      console.log(message.text());
  });
  await page.goto(base);
  await page.locator("#account-sync-status").click();
  await page.locator('#cloud-auth-form [name="email"]').fill(user.email);
  await page.locator('#cloud-auth-form [name="password"]').fill(user.password);
  await page.locator('#cloud-auth-form [type="submit"]').click();
  await page.waitForFunction(
    () =>
      document
        .querySelector("#account-sync-status")
        ?.textContent.startsWith("Synced"),
    {},
    { timeout: 45000 },
  );
  return page;
}
/** Waits for a desired independent server state. @param {Function} check Async predicate. @returns {Promise<void>} Condition reached. */
async function until(check) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw Error("Timed out waiting for cross-device sync.");
}
/** Computes a QA-only authenticator code without logging or persisting the enrollment secret. @param {string} secret Base32 secret. @returns {string} Current six-digit TOTP. */
function totp(secret) {
  let bits = "",
    bytes = [];
  for (const character of secret.replace(/=/g, ""))
    bits += "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
      .indexOf(character)
      .toString(2)
      .padStart(5, "0");
  for (let offset = 0; offset + 8 <= bits.length; offset += 8)
    bytes.push(parseInt(bits.slice(offset, offset + 8), 2));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const hash = createHmac("sha1", Buffer.from(bytes)).update(counter).digest(),
    offset = hash.at(-1) & 15;
  return ((hash.readUInt32BE(offset) & 0x7fffffff) % 1000000)
    .toString()
    .padStart(6, "0");
}
/** Signs in through the actual TOTP challenge already enrolled by this test. @param {object} context Isolated device. @param {object} user QA account. @param {string} secret QA-only secret. @returns {Promise<object>} Signed-in page. */
async function loginMfa(context, user, secret) {
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(base);
  await page.locator("#account-sync-status").click();
  await page.locator('#cloud-auth-form [name="email"]').fill(user.email);
  await page.locator('#cloud-auth-form [name="password"]').fill(user.password);
  await page.locator('#cloud-auth-form [type="submit"]').click();
  await page.locator("#cloud-factor-form").waitFor({ timeout: 30000 });
  const counter = Math.floor(Date.now() / 30000);
  if (usedTotpCounters.get(user.uid) === counter)
    await new Promise((resolve) =>
      setTimeout(resolve, 30000 - (Date.now() % 30000) + 1000),
    );
  usedTotpCounters.set(user.uid, Math.floor(Date.now() / 30000));
  await page.locator('#cloud-factor-form [name="code"]').fill(totp(secret));
  await page.locator('#cloud-factor-form [type="submit"]').click();
  await page.waitForFunction(
    () =>
      document
        .querySelector("#account-sync-status")
        ?.textContent.startsWith("Synced"),
    {},
    { timeout: 45000 },
  );
  return page;
}
/** Deletes only documents beneath a recorded test account or test-owned chat space. @param {string} path Exact document path. @returns {Promise<void>} Cleanup. */
async function removeTree(path) {
  if (
    !users.some(
      (user) =>
        path === `contextAccounts/${user.uid}` ||
        path.startsWith(`contextAccounts/${user.uid}/`) ||
        path === `contextUsernames/${user.username}`,
    ) &&
    !spaces.some(
      (space) =>
        path === `contextChatSpaces/${space}` ||
        path.startsWith(`contextChatSpaces/${space}/`),
    )
  )
    throw Error("Refused non-test cleanup.");
  const collections = await admin(`${db}/${path}:listCollectionIds`, {
    method: "POST",
    body: JSON.stringify({ pageSize: 1000 }),
  });
  for (const collection of collections?.collectionIds || []) {
    let token = "";
    do {
      const result = await admin(
        `${db}/${path}/${collection}?pageSize=1000${token ? `&pageToken=${encodeURIComponent(token)}` : ""}`,
      );
      for (const document of result?.documents || [])
        await removeTree(document.name.split("/documents/")[1]);
      token = result?.nextPageToken || "";
    } while (token);
  }
  await admin(`${db}/${path}`, { method: "DELETE" });
}

try {
  const user = await createUser(),
    other = await createUser();
  browser = await chromium.launch({
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true,
  });
  const one = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      reducedMotion: "reduce",
    }),
    two = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
  const a = await login(one, user),
    b = await login(two, other);
  stage = "personal document";
  await a.evaluate(() => (location.hash = "docs"));
  await a.locator('[data-action="new-note"]').first().click();
  await a.locator("#note-body").fill("Standalone personal document");
  await a.locator(".doc-save-button").click();
  await until(async () => {
    const state = await native(user);
    return state.document.projects.some(
      (project) =>
        project.kind === "personal-documents" &&
        project.notes.some(
          (note) => note.body.trim() === "Standalone personal document",
        ),
    );
  });
  stage = "username lookup";
  await a.evaluate(() => (location.hash = "chats"));
  await a.locator('[data-action="new-message"]').first().click();
  await a.locator('#social-form [name="username"]').fill("@" + other.username);
  await a.locator('#social-form [type="submit"]').click();
  await a.locator("[data-social-direct]").waitFor();
  await a.locator("[data-social-direct]").click();
  stage = "accept direct request";
  await b.locator("#invitations-toggle").click();
  await b.locator("[data-social-accept]").waitFor({ timeout: 30000 });
  await b.locator("[data-social-accept]").click();
  await b.locator("#message-body").waitFor();
  const pair = [user.uid, other.uid].sort().join("~"),
    space = user.uid + "_dm-" + pair;
  spaces.push(space);
  await a.evaluate(() => (location.hash = "chats"));
  await a.locator('[data-action="chat-tab"][data-id="direct"]').click();
  await a.locator(".conversation").first().click();
  stage = "direct delivery";
  await a.locator("#message-body").waitFor({ state: "visible" });

  await a.locator("#message-body").fill("Standalone direct delivery");
  await a.locator("#message-form").evaluate((form) => form.requestSubmit());
  await b
    .locator(".message-bubble")
    .filter({ hasText: "Standalone direct delivery" })
    .waitFor({ timeout: 30000 });
  assert.equal(
    await a.evaluate(
      (uid) =>
        JSON.parse(localStorage.getItem(`bulletin.account.${uid}.v1`)).projects
          .length,
      user.uid,
    ),
    0,
  );
  stage = "standalone group";
  await a.locator('[data-action="new-message"]').first().click();
  await a.locator('[data-social-mode="group"]').click();
  await a.locator('#social-form [name="title"]').fill("Standalone QA group");
  await a.locator('#social-form [name="handles"]').fill(other.username);
  await a.locator('#social-form [type="submit"]').click();
  await a
    .locator(".thread-title-text")
    .filter({ hasText: "Standalone QA group" })
    .waitFor({ timeout: 30000 });
  const groupId = await a.evaluate(
    () => document.querySelector('#message-form input[name="channel"]').value,
  );
  spaces.push(groupId);
  stage = "accept group request";
  await b.locator("#invitations-toggle").click();
  await b.locator("[data-social-accept]").waitFor({ timeout: 30000 });
  await b.locator("[data-social-accept]").click();
  await b
    .locator(".thread-title-text")
    .filter({ hasText: "Standalone QA group" })
    .waitFor({ timeout: 30000 });
  stage = "group delivery";
  await a.locator("#message-body").fill("Independent group delivery");
  await a.locator("#message-form").evaluate((form) => form.requestSubmit());
  await b
    .locator(".message-bubble")
    .filter({ hasText: "Independent group delivery" })
    .waitFor({ timeout: 30000 });
  const axe = await readFile(
      new URL("../node_modules/axe-core/axe.min.js", import.meta.url),
      "utf8",
    ),
    scans = [];
  for (const page of [a, b])
    for (const theme of ["light", "dark"]) {
      if (
        (await page.evaluate(
          () =>
            JSON.parse(
              localStorage.getItem(
                [...Object.keys(localStorage)].find((key) =>
                  key.startsWith("bulletin.account."),
                ),
              ),
            ).theme,
        )) !== theme
      )
        await page.locator("#theme-toggle").evaluate(button=>button.click());
      if (await page.locator(".mobile-back").isVisible())
        await page.locator(".mobile-back").click();
      await page.evaluate(axe);
      for (const mode of ["direct", "group"]) {
        await page.locator('[data-action="new-message"]').first().click();
        if (mode === "group")
          await page.locator('[data-social-mode="group"]').click();
        await page.locator("#modal").evaluate(async (modal) => {
          getComputedStyle(modal).opacity;
          await Promise.all(
            modal
              .getAnimations({ subtree: true })
              .map((animation) => animation.finished.catch(() => {})),
          );
        });
        const result = await page.evaluate(() =>
          axe.run(document, {
            runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
          }),
        );
        scans.push({
          width: page.viewportSize().width,
          theme,
          mode,
          violations: result.violations.map((item) => ({
            id: item.id,
            nodes: item.nodes.map((node) => node.target),
          })),
        });
        await writeFile(
          "audits/standalone-accessibility.json",
          JSON.stringify(scans, null, 2),
        );
        if (result.violations.length)
          console.log(
            "Accessibility findings",
            JSON.stringify(
              result.violations.map((item) => ({
                id: item.id,
                nodes: item.nodes.map((node) => ({
                  target: node.target,
                  summary: node.failureSummary,
                })),
              })),
            ),
          );
        assert.deepEqual(
          result.violations.map((item) => item.id),
          [],
        );
        await page.locator("#modal").evaluate((dialog) => dialog.close());
      }
    }
  await writeFile(
    "audits/standalone-accessibility.json",
    JSON.stringify(scans, null, 2),
  );
  await a.screenshot({ path: "audits/standalone-group-desktop.png" });
  await b.screenshot({ path: "audits/standalone-group-mobile.png" });
  assert.deepEqual(errors, []);
  console.log(
    "PASS: real username lookup/invite/accept, personal native document sync, independent DM and group delivery, no phantom projects, 8 light/dark phone/desktop AA dialog checks",
  );
} catch (error) {
  console.log("Failure stage:", stage, error.message);
  for (const page of browser
    ?.contexts()
    .flatMap((context) => context.pages()) || [])
    console.log({
      url: page.url(),
      ...(await page.evaluate(() => ({
        error: document.querySelector("#social-error")?.textContent,
        toast: document.querySelector("#toast")?.textContent,
      }))),
    });
  throw error;
} finally {
  await browser?.close();
  // These query results are constrained to accounts created by this test; no other records are removed.
  for (const user of users) {
    const response = await admin(`${db}:runQuery`, {
      method: "POST",
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: "contextConversationRequests" }],
          where: {
            fieldFilter: {
              field: { fieldPath: "fromUid" },
              op: "EQUAL",
              value: { stringValue: user.uid },
            },
          },
        },
      }),
    });
    for (const row of response || [])
      if (row.document?.fields.fromUid.stringValue === user.uid)
        await admin(
          row.document.name
            .replace("https://firestore.googleapis.com/v1/", "")
            .startsWith("projects/")
            ? "https://firestore.googleapis.com/v1/" + row.document.name
            : row.document.name,
          { method: "DELETE" },
        );
  }
  for (let i = 0; i < users.length; i++)
    for (let j = i + 1; j < users.length; j++) {
      const pair = [users[i].uid, users[j].uid].sort().join("~");
      await admin(`${db}/contextDirectConnections/${pair}`, {
        method: "DELETE",
      });
    }
  for (const space of spaces) await removeTree(`contextChatSpaces/${space}`);
  // Also discover test-owned groups if an assertion failed before recording their IDs.
  for (const user of users) {
    const result = await admin(`${db}:runQuery`, {
      method: "POST",
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: "contextChatSpaces" }],
          where: {
            fieldFilter: {
              field: { fieldPath: "ownerUid" },
              op: "EQUAL",
              value: { stringValue: user.uid },
            },
          },
        },
      }),
    });
    for (const row of result || [])
      if (row.document?.fields.ownerUid.stringValue === user.uid) {
        const id = row.document.name.split("/").at(-1);
        if (!spaces.includes(id)) spaces.push(id);
        await removeTree(`contextChatSpaces/${id}`);
      }
    await removeTree(`contextAccounts/${user.uid}`);
    await removeTree(`contextUsernames/${user.username}`);
    await admin(
      `https://identitytoolkit.googleapis.com/v1/projects/${project}/accounts:delete`,
      { method: "POST", body: JSON.stringify({ localId: user.uid }) },
    );
  }
}
