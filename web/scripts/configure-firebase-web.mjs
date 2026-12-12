import { createRequire } from "node:module";
import { resolve } from "node:path";
import { writeFile } from "node:fs/promises";

const args = process.argv.slice(2),
  cliRoot = args[args.indexOf("--cli-root") + 1];
if (!args.includes("--cli-root") || !cliRoot)
  throw Error(
    "Pass --cli-root with the installed Firebase CLI package directory.",
  );
const require = createRequire(resolve(cliRoot, "package.json")),
  auth = require("./lib/auth.js"),
  account = auth.getGlobalDefaultAccount();
if (!account) throw Error("Sign in with the Firebase CLI first.");
const credentials = await auth.getAccessToken(account.tokens.refresh_token, [
  "https://www.googleapis.com/auth/cloud-platform",
  "https://www.googleapis.com/auth/firebase",
]);
/** Performs an authorized management request using the existing CLI session without exposing credentials. @param {string} url API URL. @param {object} options Fetch options. @returns {Promise<object>} API response. */
async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${credentials.access_token}`,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok)
    throw Error(`Firebase management request failed (${response.status}).`);
  return response.json();
}
const endpoint =
    "https://identitytoolkit.googleapis.com/admin/v2/projects/context-haveitall/config",
  config = await api(endpoint);
const domain = args.includes("--domain")
  ? args[args.indexOf("--domain") + 1]
  : null;
if (domain && !/^[a-z0-9.-]+$/.test(domain))
  throw Error("Pass a hostname, not a URL.");
const domains = [
  ...new Set([
    ...(config.authorizedDomains || []),
    "localhost",
    "127.0.0.1",
    ...(domain ? [domain] : []),
  ]),
];
if (domains.length !== (config.authorizedDomains || []).length)
  await api(`${endpoint}?updateMask=authorizedDomains`, {
    method: "PATCH",
    body: JSON.stringify({ authorizedDomains: domains }),
  });
const google = await api(
  "https://identitytoolkit.googleapis.com/admin/v2/projects/context-haveitall/defaultSupportedIdpConfigs/google.com",
);
const release = await api(
    "https://firebaserules.googleapis.com/v1/projects/context-haveitall/releases/cloud.firestore",
  ),
  ruleset = await api(
    `https://firebaserules.googleapis.com/v1/${release.rulesetName}`,
  );
await writeFile(
  new URL("../audits/deployed-firestore.rules", import.meta.url),
  ruleset.source.files.find((file) => file.name.endsWith(".rules"))?.content ||
    ruleset.source.files[0].content,
);
console.log(
  JSON.stringify({
    project: "context-haveitall",
    emailSignIn: config.signIn?.email?.enabled,
    googleSignIn: google.enabled,
    authorizedDomains: domains,
    firestoreRulesSaved: true,
  }),
);
