/** Authenticator-app two-factor for the website. The setup key stays in this module's memory only. */
import qrcode from "../../vendor/qrcode.js";
import { esc } from "../../store.js";
import { otpFieldMarkup } from "./auth-view.js";

const ISSUER = "NOX Archive";

/** Draws the setup link as a QR code here in the browser, so the key is never sent anywhere. @param {string} text otpauth link. @returns {string} Inline SVG. */
export function qrSvg(text) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const size = qr.getModuleCount(), quiet = 4;
  let path = "";
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) if (qr.isDark(y, x)) path += `M${x + quiet} ${y + quiet}h1v1h-1z`;
  const box = size + quiet * 2;
  return `<svg class="cloud-qr" viewBox="0 0 ${box} ${box}" role="img" aria-label="QR code for your authenticator app" shape-rendering="crispEdges"><rect width="${box}" height="${box}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
}

const setupView = (uri, key) => `<section class="cloud-auth cloud-factor-setup"><h3>Set up your authenticator</h3><p>Scan this with Google Authenticator, Microsoft Authenticator, 1Password or any authenticator app.</p>${qrSvg(uri)}<p class="cloud-qr-open"><a href="${esc(uri)}">Open in an authenticator app on this device</a></p><details><summary>Can't scan it? Enter the key by hand</summary><code class="cloud-qr-key">${esc(key.replace(/(.{4})/g, "$1 ").trim())}</code></details><form id="cloud-enroll-form"><div class="cloud-otp-group"><span class="cloud-otp-label">6-digit code from the app</span>${otpFieldMarkup(false)}</div><p id="cloud-auth-error" role="alert"></p><button class="button primary" type="submit">Turn on two-factor</button></form></section>`;

const confirmView = (password) => `<section class="cloud-auth"><h3>Confirm it's you</h3><p>${password ? "Enter your password to continue with two-factor." : "Sign in with Google again to continue with two-factor."}</p>${password ? '<form id="cloud-reauth-form"><label>Password<input name="password" type="password" autocomplete="current-password" maxlength="1024" required autofocus></label><p id="cloud-auth-error" role="alert"></p><button class="button primary" type="submit">Continue</button></form>' : '<p id="cloud-auth-error" role="alert"></p><button class="button primary" type="button" data-cloud-action="two-factor-google">Continue with Google</button>'}</section>`;

const doneView = () => `<section class="cloud-auth"><h3>Two-factor is on</h3><p>To open your vault, confirm once more with a new code from your app. Wait for the code to change first.</p><p id="cloud-auth-error" role="alert"></p><button class="button primary" type="button" data-cloud-action="two-factor">Verify now</button></section>`;

/**
 * Setup and re-verification for one browser session.
 * @param {object} host client(): Firebase handles; dialog(title, html); authorize(operation): runs a credential
 * operation and shows the code challenge when Firebase asks for it; refreshed(user): updates the account session.
 */
export function createTwoFactor(host) {
  let enrollment = null; // { uid, secret }
  const user = () => {
    const current = host.client().auth.currentUser;
    if (!current?.emailVerified) throw Error("Sign in with a verified account first.");
    return current;
  };
  const enrolled = () => host.client().sdk.multiFactor(user()).enrolledFactors.some((f) => f.factorId === "totp");
  const confirmIdentity = () =>
    host.dialog("Confirm it's you", confirmView(user().providerData.some((p) => p.providerId === "password")));

  /** Shows the QR code, asking for a fresh sign-in first when Firebase requires one. */
  async function setup() {
    const { sdk } = host.client(), current = user();
    try {
      const session = await sdk.multiFactor(current).getSession();
      const secret = await sdk.TotpMultiFactorGenerator.generateSecret(session);
      enrollment = { uid: current.uid, secret };
      host.dialog("Two-factor authentication", setupView(secret.generateQrCodeUrl(current.email, ISSUER), secret.secretKey));
    } catch (error) {
      // An old or expired sign-in is fixed the same way: by signing in again here.
      if (!["auth/requires-recent-login", "auth/user-token-expired"].includes(error.code)) throw error;
      confirmIdentity();
    }
  }
  /** An account with an authenticator proves it again; one without sets it up. */
  async function begin() {
    if (enrolled()) confirmIdentity();
    else await setup();
  }
  /** Signs the same user in again. With an authenticator, Firebase then asks for its code. */
  async function reauthenticate(operation) {
    const had = enrolled();
    let finished = false;
    await host.authorize(async () => {
      await operation(user());
      finished = true;
    });
    if (!finished) return; // the code challenge is on screen
    if (had) await host.refreshed(user());
    else await setup();
  }
  const password = (value) =>
    reauthenticate((current) => {
      const { sdk } = host.client();
      return sdk.reauthenticateWithCredential(current, sdk.EmailAuthProvider.credential(current.email, value));
    });
  const google = () =>
    reauthenticate((current) => {
      const { sdk } = host.client();
      return sdk.reauthenticateWithPopup(current, new sdk.GoogleAuthProvider());
    });
  /** Adds the authenticator after its first code checks out. */
  async function enroll(code) {
    const { sdk } = host.client(), current = user();
    if (enrollment?.uid !== current.uid) throw Error("This setup expired. Close this and start again.");
    const assertion = sdk.TotpMultiFactorGenerator.assertionForEnrollment(enrollment.secret, code);
    try {
      await sdk.multiFactor(current).enroll(assertion, `${ISSUER} authenticator`);
    } catch (error) {
      if (error.code !== "auth/requires-recent-login") throw error;
      enrollment = null;
      confirmIdentity();
      return;
    }
    enrollment = null;
    await sdk.reload(current);
    await current.getIdToken(true);
    host.dialog("Two-factor authentication", doneView());
  }
  return { begin, password, google, enroll, forget: () => { enrollment = null; } };
}
