/** Turns on authenticator-app (TOTP) two-factor for the noxarchive Firebase project. It stays optional for every account.
 * Usage: node scripts/enable-totp.mjs --cli-root <firebase-tools directory>. Uses the existing CLI sign-in; prints no credentials. */
import { createRequire } from "node:module";
import { resolve } from "node:path";

const args = process.argv.slice(2), cliRoot = args[args.indexOf("--cli-root") + 1];
if (!args.includes("--cli-root") || !cliRoot) throw Error("Pass --cli-root with the installed Firebase CLI package directory.");
const require = createRequire(resolve(cliRoot, "package.json")), auth = require("./lib/auth.js"), account = auth.getGlobalDefaultAccount();
if (!account) throw Error("Sign in with the Firebase CLI first.");
const credentials = await auth.getAccessToken(account.tokens.refresh_token, ["https://www.googleapis.com/auth/cloud-platform"]);
const endpoint = "https://identitytoolkit.googleapis.com/admin/v2/projects/noxarchive/config";
/** One management request. @param {string} url API address. @param {object} options Fetch options. @returns {Promise<object>} Reply. */
async function api(url, options = {}) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(20000),
    headers: { Authorization: `Bearer ${credentials.access_token}`, "Content-Type": "application/json", "X-Goog-User-Project": "noxarchive" } });
  const body = await response.json();
  if (!response.ok) throw Error(`Firebase refused (${response.status}): ${body.error?.message || "unknown"}`);
  return body;
}
const before = await api(endpoint);
console.log("plan:", before.subtype, "| two-factor before:", JSON.stringify(before.mfa || {}));
if (before.mfa?.providerConfigs?.some((p) => p.totpProviderConfig && p.state === "ENABLED")) console.log("Already on.");
else {
  const others = (before.mfa?.providerConfigs || []).filter((p) => !p.totpProviderConfig);
  await api(`${endpoint}?updateMask=mfa.providerConfigs`, { method: "PATCH", body: JSON.stringify({ mfa: { providerConfigs: [...others, { state: "ENABLED", totpProviderConfig: { adjacentIntervals: 1 } }] } }) });
}
console.log("two-factor now:", JSON.stringify((await api(endpoint)).mfa || {}));
