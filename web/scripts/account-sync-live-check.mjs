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
    if (message.text().includes("NOX Archive chat send failed"))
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
  await page.locator("#cloud-factor-form").waitFor({ timeout: 20000 });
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
  const document = {
    displayName: "Sync QA",
    projects: [
      {
        id: projectId,
        name: "Cross-device QA",
        unknownNativeField: { keep: true },
        notes: [
          {
            id: randomUUID(),
            name: "Sync QA",
            addedBy: "Sync QA",
            writerNamed: true,
            body: "Native phone note",
            comments: [],
          },
        ],
        tasks: [
          {
            id: randomUUID(),
            name: "Native phone task",
            status: "Not started",
            type: "Task",
            issueNumber: 1,
            storyPoints: 5,
            sprint: "",
          },
        ],
        sprints: [],
      },
    ],
  };
  await put(`contextAccounts/${user.uid}/workspace/current`, {
    revision: { stringValue: randomUUID() },
    conflicts: { integerValue: "0" },
    inline: {
      bytesValue: gzipSync(JSON.stringify(document)).toString("base64"),
    },
  });
  browser = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ||
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true,
  });
  const one = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
    }),
    two = await browser.newContext({ viewport: { width: 390, height: 844 } }),
    three = await browser.newContext();
  await one.addInitScript(() =>
    localStorage.setItem(
      "bulletin.workspace.v1",
      JSON.stringify({
        version: 1,
        theme: "light",
        profile: { displayName: "Guest" },
        projects: [
          {
            id: "guest-project",
            name: "Guest stays private",
            members: ["Guest"],
          },
        ],
        notes: [],
        tasks: [],
        messages: [],
        directs: [],
        sprints: [],
      }),
    ),
  );
  stage = "sign-in";
  const a = await login(one, user),
    b = await login(two, user);
  console.log("PASS real sign-in and initial Android workspace restore");
  assert(
    await a
      .locator("body")
      .innerText()
      .then((text) => text.includes("Cross-device QA")),
  );
  assert(
    !(await a.locator("body").innerText()).includes("Guest stays private"),
  );
  await a.goto(`${base}/#note/${document.projects[0].notes[0].id}`);
  await a
    .locator('[contenteditable="true"]')
    .fill("Written on the web, visible on phone");
  await until(
    async () =>
      (await native(user)).document.projects[0].notes[0].body ===
      "Written on the web, visible on phone",
  );
  await b.goto(`${base}/#note/${document.projects[0].notes[0].id}`);
  await b.waitForFunction(
    () =>
      document.querySelector('[contenteditable="true"]')?.textContent ===
      "Written on the web, visible on phone",
    {},
    { timeout: 30000 },
  );
  const phone = await native(user);
  phone.document.projects[0].notes[0].body = "Phone edit after web edit";
  phone.document.projects[0].tasks[0].storyPoints = 13;
  await put(`contextAccounts/${user.uid}/workspace/current`, {
    revision: { stringValue: randomUUID() },
    conflicts: { integerValue: "0" },
    inline: {
      bytesValue: gzipSync(JSON.stringify(phone.document)).toString("base64"),
    },
  });
  await a.waitForFunction(
    () =>
      document.querySelector('[contenteditable="true"]')?.textContent ===
      "Phone edit after web edit",
    {},
    { timeout: 30000 },
  );
  await b.waitForFunction(
    () =>
      document.querySelector('[contenteditable="true"]')?.textContent ===
      "Phone edit after web edit",
    {},
    { timeout: 30000 },
  );
  assert.deepEqual(
    (await native(user)).document.projects[0].unknownNativeField,
    { keep: true },
  );
  console.log("PASS web-to-web and Android-protocol bidirectional updates");
  stage = "offline";
  await one.setOffline(true);
  await a
    .locator('[contenteditable="true"]')
    .fill("Offline web change survives reconnect");
  await a.waitForTimeout(1100);
  await one.setOffline(false);
  await until(
    async () =>
      (await native(user)).document.projects[0].notes[0].body ===
      "Offline web change survives reconnect",
  );
  console.log("PASS offline retry");
  stage = "chat";
  const spaceId = `${user.uid}_${projectId}`;
  spaces.push(spaceId);
  await a.goto(`${base}/#chats/${projectId}`);
  await b.goto(`${base}/#chats/${projectId}`);
  await a.locator("#message-body").fill("Cross-device group message");
  await a.locator("#message-form").evaluate((form) => form.requestSubmit());
  await b
    .locator(".message-bubble")
    .filter({ hasText: "Cross-device group message" })
    .waitFor({ timeout: 30000 });
  console.log("PASS real group message delivery");
  await a.locator(".message-more-button").last().click();
  await a.locator('[data-message-action="unsend"]').click();
  await a.locator("[data-cloud-unsend]").click();
  await b.waitForFunction(
    () => document.querySelector(".message-tombstone") !== null,
    {},
    { timeout: 30000 },
  );
  stage = "direct messages";
  await admin(`${db}/contextChatSpaces/${spaceId}/members/${other.uid}`, {
    method: "PATCH",
    body: JSON.stringify({
      fields: {
        name: { stringValue: "Peer QA" },
        owner: { booleanValue: false },
        inviteCode: { stringValue: randomUUID() },
        joinedAt: { timestampValue: new Date().toISOString() },
        photo: { nullValue: null },
      },
    }),
  });
  await put(`contextAccounts/${other.uid}/chatLinks/${spaceId}`, {
    title: { stringValue: "Cross-device QA" },
    owner: { booleanValue: false },
    joinedAt: { timestampValue: new Date().toISOString() },
  });
  const c = await login(three, other);
  assert.equal(
    (await native(other)).document.projects.length,
    0,
    "Joining a chat must not copy another account's private workspace",
  );
  // Seed the legacy native direct directory through its normal participant-authorized SDK path.
  await a.evaluate(async peer=>{const {firebaseClient}=await import('/features/cloud/firebase-client.js');const {sdk,db,auth}=await firebaseClient();const space=document.querySelector('#message-form input[name="channel"]').value;const pair=[auth.currentUser.uid,peer].sort();await sdk.setDoc(sdk.doc(db,'contextChatSpaces',auth.currentUser.uid+'_'+space,'direct',pair.join('~')),{participants:pair,createdAt:sdk.serverTimestamp()});},other.uid);
  const directId = [user.uid, other.uid].sort().join("~"),
    directChannel = `${spaceId}::${directId}`;
  await a.goto(`${base}/#chats/${encodeURIComponent(directChannel)}`);
  await a.waitForFunction(
    (channel) =>
      document.querySelector('#message-form input[name="channel"]')?.value ===
        channel && !document.querySelector("#modal").open,
    directChannel,
    { timeout: 30000 },
  );
  await b.goto(`${base}/#chats/${encodeURIComponent(directChannel)}`);
  await c.goto(`${base}/#chats/${encodeURIComponent(directChannel)}`);
  for (const page of [b, c])
    await page.waitForFunction(
      (channel) =>
        document.querySelector('#message-form input[name="channel"]')?.value ===
        channel,
      directChannel,
      { timeout: 30000 },
    );
  await a.locator("#message-body").fill("Private cross-device DM");
  await a.locator("#message-form").evaluate((form) => form.requestSubmit());
  await b
    .locator(".message-bubble")
    .filter({ hasText: "Private cross-device DM" })
    .waitFor({ timeout: 30000 });
  await c
    .locator(".message-bubble")
    .filter({ hasText: "Private cross-device DM" })
    .waitFor({ timeout: 30000 });
  await c.bringToFront();
  await a
    .locator(".message-receipt")
    .filter({ hasText: "Read" })
    .waitFor({ timeout: 30000 });
  console.log(
    "PASS Android-compatible DMs across accounts/devices and real peer read receipts",
  );
  const denied = await c.evaluate(async (uid) => {
    const { firebaseClient } =
        await import("/features/cloud/firebase-client.js"),
      { sdk, db } = await firebaseClient();
    try {
      await sdk.getDocFromServer(
        sdk.doc(db, "contextAccounts", uid, "workspace", "current"),
      );
      return false;
    } catch (error) {
      return error.code === "permission-denied";
    }
  }, user.uid);
  assert(denied, "Other users must not read this account");
  stage = "authenticator and vault";
  const secret = await c.evaluate(async () => {
    const { firebaseClient } =
        await import("/features/cloud/firebase-client.js"),
      { sdk, auth } = await firebaseClient();
    globalThis.qaTotpSecret = await sdk.TotpMultiFactorGenerator.generateSecret(
      await sdk.multiFactor(auth.currentUser).getSession(),
    );
    return globalThis.qaTotpSecret.secretKey;
  });
  await c.evaluate(async (code) => {
    const { firebaseClient } =
        await import("/features/cloud/firebase-client.js"),
      { sdk, auth } = await firebaseClient();
    await sdk
      .multiFactor(auth.currentUser)
      .enroll(
        sdk.TotpMultiFactorGenerator.assertionForEnrollment(
          globalThis.qaTotpSecret,
          code,
        ),
        "QA authenticator",
      );
    delete globalThis.qaTotpSecret;
  }, totp(secret));
  usedTotpCounters.set(other.uid, Math.floor(Date.now() / 30000));
  await c.locator("#account-sync-status").click();
  await c.locator('[data-cloud-action="signout"]').click();
  await c.waitForFunction(
    () =>
      document.querySelector("#account-sync-status")?.textContent === "Sign in",
  );
  await c.close();
  const mfa = await loginMfa(three, other, secret),
    vaultProject = randomUUID(),
    vaultDoc = {
      displayName: "Vault QA",
      projects: [
        {
          id: vaultProject,
          name: "Vault sync QA",
          notes: [],
          tasks: [],
          sprints: [],
        },
      ],
    };
  await put(`contextAccounts/${other.uid}/workspace/current`, {
    revision: { stringValue: randomUUID() },
    conflicts: { integerValue: "0" },
    inline: {
      bytesValue: gzipSync(JSON.stringify(vaultDoc)).toString("base64"),
    },
  });
  createdPaths.push(`billingAccounts/${other.uid}`);
  await admin(`${db}/billingAccounts/${other.uid}`, {
    method: "PATCH",
    body: JSON.stringify({
      fields: {
        uid: { stringValue: other.uid },
        plan: { stringValue: "premium" },
        status: { stringValue: "active" },
      },
    }),
  });
  await mfa.waitForFunction(
    () => document.body.textContent.includes("Vault sync QA"),
    {},
    { timeout: 30000 },
  );
  await mfa.goto(`${base}/#project/${vaultProject}/vault`);
  await mfa.locator("#vault-unlock-form").waitFor({ timeout: 30000 });
  const vaultPassword = randomBytes(18).toString("base64url");
  await mfa.locator('#vault-unlock-form [name="password"]').fill(vaultPassword);
  await mfa
    .locator('#vault-unlock-form [name="confirmation"]')
    .fill(vaultPassword);
  await mfa.locator('#vault-unlock-form [type="submit"]').click();
  await mfa.locator('[data-vault-action="add"]').click();
  await mfa.locator('#vault-add-form [name="name"]').fill("CROSS_DEVICE_TEST");
  await mfa
    .locator('#vault-add-form [name="value"]')
    .fill("QA-only-encrypted-value");
  await mfa.locator('#vault-add-form [type="submit"]').click();
  await until(async () => !!(await native(other)).document.projects[0].vault);
  assert(
    !JSON.stringify((await native(other)).document).includes(
      "QA-only-encrypted-value",
    ),
  );
  const four = await browser.newContext(),
    vaultDevice = await loginMfa(four, other, secret);
  await vaultDevice.goto(`${base}/#project/${vaultProject}/vault`);
  await vaultDevice
    .locator('#vault-unlock-form [name="password"]')
    .fill(vaultPassword);
  await vaultDevice.locator('#vault-unlock-form [type="submit"]').click();
  await vaultDevice
    .getByRole("heading", { name: "CROSS_DEVICE_TEST", exact: true })
    .waitFor({ timeout: 30000 });
  console.log(
    "PASS real authenticator MFA and encrypted vault cross-device unlock",
  );
  await a.locator("#account-sync-status").click();
  await a.locator('[data-cloud-action="signout"]').click();
  await a.waitForFunction(
    () => document.body.textContent.includes("Guest stays private"),
    {},
    { timeout: 15000 },
  );
  assert(!(await a.locator("body").innerText()).includes("Cross-device QA"));
  assert.equal(errors.length, 0, errors.join("\n"));
  await a.screenshot({
    path: new URL(
      "../audits/account-sync-guest.png",
      import.meta.url,
    ).pathname.replace(/^\/(?=[A-Za-z]:)/, ""),
  });
  console.log(
    "PASS real Firebase email login, two isolated devices, Android GZIP read/write compatibility, realtime bidirectional note/task updates, offline retry, real group chat/unsend, account isolation and guest restoration",
  );
} catch (error) {
  console.log("Failure stage:", stage);
  for (const [index, context] of (browser?.contexts() || []).entries())
    for (const page of context.pages()) {
      console.log(
        JSON.stringify({
          device: index,
          route: new URL(page.url()).hash,
          toast: await page
            .locator("#toast")
            .textContent()
            .catch(() => ""),
          status: await page
            .locator("#account-sync-status")
            .textContent()
            .catch(() => ""),
          messages: await page
            .locator(".message-bubble")
            .allTextContents()
            .catch(() => []),
        }),
      );
      await page
        .locator('input[type="password"],input[name="code"]')
        .evaluateAll((fields) =>
          fields.forEach((field) => {
            field.value = "";
            field.defaultValue = "";
          }),
        )
        .catch(() => {});
      await page
        .screenshot({
          path: resolve(`audits/account-sync-failure-${index}.png`),
        })
        .catch(() => {});
    }
  console.log("Page errors:", errors);
  throw error;
} finally {
  await browser?.close();
  const cleanup = [];
  for (const space of spaces)
    try {
      await removeTree(`contextChatSpaces/${space}`);
    } catch (error) {
      cleanup.push(error.message);
    }
  for (const user of users) {
    try {
      await removeTree(`contextAccounts/${user.uid}`);
      await removeTree(`contextUsernames/${user.username}`);
      await admin(`${db}/billingAccounts/${user.uid}`, { method: "DELETE" });
      await admin(
        `https://identitytoolkit.googleapis.com/v1/projects/${project}/accounts:delete`,
        { method: "POST", body: JSON.stringify({ localId: user.uid }) },
      );
    } catch (error) {
      cleanup.push(error.message);
    }
  }
  if (cleanup.length) {
    await writeFile(
      new URL("../audits/account-sync-cleanup.json", import.meta.url),
      JSON.stringify(
        {
          users: users.map((user) => ({
            uid: user.uid,
            username: user.username,
          })),
          spaces,
          errors: cleanup,
        },
        null,
        2,
      ),
    );
    throw Error(
      "Disposable test cleanup needs attention; see account-sync-cleanup.json.",
    );
  }
}
