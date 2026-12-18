import { esc } from "../../store.js";
import { icon } from "../../icons.js";
import { signedInAccount, syncPhase } from "./account-session.js";

/** Renders email/Google login without mixing authentication operations into markup. @param {string} mode Login or signup. @returns {string} Account form. */
export function signInView(mode = "login") {
  const signup = mode === "signup";
  const tab = (key, label) => `<button type="button" role="tab" aria-selected="${(key === "signup") === signup}" data-cloud-action="${key}">${label}</button>`;
  return `<section class="cloud-auth cloud-auth-screen" data-auth-screen>
    <aside class="auth-aside"><div class="nox-auth-brand"><img src="/brand/nox-compact-sage.svg" alt="" width="116" height="48"><div><span>by The NOX Projects</span></div></div>
      <div class="auth-pitch"><p class="auth-eyebrow">Projects · Docs · Chat</p><h2>A clear place for the work ahead.</h2><p>Tasks, documents and conversations in one calm workspace that stays in sync with the Android app.</p>
      <div class="auth-preview" aria-hidden="true"><div class="auth-preview-bar"><i></i><i></i><i></i><span>Website relaunch · Sprint 2</span></div>
        <div class="auth-preview-board"><div><b>Not started</b><span class="ap-card"><em class="ap-bug"></em>Fix mobile nav</span><span class="ap-card"><em class="ap-story"></em>Pricing page</span></div><div><b>In progress</b><span class="ap-card ap-hot"><em class="ap-story"></em>Landing page</span><span class="ap-card"><em class="ap-task"></em>Write the story</span></div><div><b>Done</b><span class="ap-card ap-done"><em class="ap-task"></em>Audit content</span></div></div>
        <div class="auth-preview-foot"><span>Sprint progress</span><span class="ap-bar"><i></i></span><strong>64%</strong></div></div>
      <ul><li><span aria-hidden="true">✓</span>Boards, sprints, epics and insights</li><li><span aria-hidden="true">✓</span>Notes and docs that stay in context</li><li><span aria-hidden="true">✓</span>An encrypted vault for secrets</li><li><span aria-hidden="true">✓</span>One account on every device</li></ul></div>
      <small class="auth-aside-foot">Free to start. No card needed.</small></aside>
    <div class="auth-panel"><div class="auth-card">
      <div class="auth-tabs" role="tablist" aria-label="Account">${tab("login", "Sign in")}${tab("signup", "Create account")}</div>
      <h3>${signup ? "Create your account" : "Welcome back"}</h3>
      <p class="auth-sub">${signup ? "Start free and sync across all your devices." : "Sign in to pick up where you left off."}</p>
      <button class="button secondary cloud-google" type="button" data-cloud-action="google"><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.2 5.5-4.7 7.2l7.6 5.9c4.4-4.1 6.9-10.1 6.9-17.6z"/><path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>Continue with Google</button>
      <div class="cloud-divider"><span>or use email</span></div>
      <form id="cloud-auth-form" data-mode="${mode}">${signup ? '<label>Username<input name="username" autocomplete="username" pattern="[a-z0-9][a-z0-9_]{2,23}" minlength="3" maxlength="24" required aria-describedby="cloud-username-help" placeholder="yourname"><small id="cloud-username-help" class="muted">3 to 24 lowercase letters, numbers or underscores. Unique and permanent.</small></label>' : ""}<label>Email<input name="email" type="email" autocomplete="email" maxlength="254" required placeholder="you@example.com"></label><label><span class="auth-label-row">Password${signup ? "" : '<button type="button" class="auth-link" data-cloud-action="reset">Forgot password?</button>'}</span><span class="auth-password"><input name="password" type="password" autocomplete="${signup ? "new-password" : "current-password"}" ${signup ? 'minlength="12"' : ""} maxlength="1024" required placeholder="${signup ? "At least 12 characters" : "Your password"}"><button type="button" class="auth-reveal" data-auth-reveal aria-label="Show password" aria-pressed="false">Show</button></span>${signup ? '<small class="muted">Use at least 12 characters.</small>' : ""}</label><p id="cloud-auth-error" role="alert"></p><button class="button primary auth-submit" type="submit">${signup ? "Create free account" : "Sign in"}</button></form>
      <p class="auth-switch">${signup ? "Already have an account?" : "New to NOX Archive?"} <button type="button" class="auth-link" data-cloud-action="${signup ? "login" : "signup"}">${signup ? "Sign in" : "Create an account"}</button></p>
      <p class="auth-trust"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>Encrypted in transit. Your work stays yours.</p><p class="cloud-policy-notice">By continuing you agree to our <a href="/legal/terms.html" target="_blank" rel="noopener">Terms</a> and <a href="/legal/privacy.html" target="_blank" rel="noopener">Privacy Policy</a>.</p>
      <p class="auth-guest muted">Your guest workspace stays separate. You can import it after signing in. <button type="button" class="auth-link" data-auth-close>Continue as guest</button></p>
    </div></div></section>`;
}
/** Renders a split 3·3 six-digit verification input backed by one accessible text field. @param {boolean} autofocus Focus the code input when opened. @returns {string} OTP field markup. */
export function otpFieldMarkup(autofocus = true) {
  const slot = '<span class="otp-slot"></span>';
  return `<div class="otp-field" data-otp-field><input class="otp-input" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" minlength="6" maxlength="6" required ${autofocus ? "autofocus" : ""} aria-label="Six-digit verification code" spellcheck="false"><div class="otp-slots" aria-hidden="true">${slot}${slot}${slot}<span class="otp-dash"></span>${slot}${slot}${slot}</div></div>`;
}

/** Renders a real enrolled authenticator challenge. @param {Array} factors Firebase TOTP factors. @returns {string} Verification form. */
export function factorView(factors) {
  const single = factors.length === 1;
  const device = single ? `<div class="cloud-factor-device"><i aria-hidden="true"></i><span>${esc(factors[0].displayName || "Authenticator")}</span></div>` : "";
  const factorField = single
    ? `<input type="hidden" name="factor" value="${esc(factors[0].uid)}">`
    : `<label class="cloud-factor-select">Authenticator<select name="factor">${factors.map((factor) => `<option value="${esc(factor.uid)}">${esc(factor.displayName || "Authenticator")}</option>`).join("")}</select></label>`;
  return `<section class="cloud-auth cloud-factor"><div class="cloud-factor-badge" aria-hidden="true">${icon("lock")}</div><h3>Enter verification code</h3><p>Enter the 6-digit code from your authenticator app.</p>${device}<form id="cloud-factor-form">${otpFieldMarkup(true)}${factorField}<p id="cloud-auth-error" role="alert"></p><button class="button primary" type="submit">Verify and sign in</button></form><p class="cloud-factor-hint">Codes refresh every 30 seconds.</p></section>`;
}
/** Explains email verification without opening an unverified workspace. @param {string} email Account email. @returns {string} Verification controls. */
export function verifyView(email) {
  return `<section class="cloud-auth"><h3>Verify your email</h3><p>We sent a verification link to <strong>${esc(email)}</strong>. Verify your address, then return here.</p><p id="cloud-auth-error" role="alert"></p><button class="button primary" type="button" data-cloud-action="verified">I have verified my email</button><button class="button secondary" type="button" data-cloud-action="resend">Resend verification email</button><button class="button secondary" type="button" data-cloud-action="signout">Use a different account</button></section>`;
}
const SURVEY_PROFESSIONS = [
  ["", "Prefer not to say"],
  ["developer", "Software developer"],
  ["student", "Student"],
  ["designer", "Designer"],
  ["pm", "Product / project manager"],
  ["founder", "Founder / business owner"],
  ["researcher", "Researcher / academic"],
  ["operations", "Operations / finance"],
  ["other", "Other"],
];
const SURVEY_INDUSTRIES = [
  ["", "Prefer not to say"],
  ["tech", "Technology & software"],
  ["education", "Education"],
  ["creative", "Creative & media"],
  ["retail", "Retail & e-commerce"],
  ["finance", "Finance & consulting"],
  ["healthcare", "Healthcare"],
  ["trades", "Construction & trades"],
  ["nonprofit", "Non-profit"],
  ["other", "Other"],
];
const SURVEY_USE_CASES = [
  ["", "Prefer not to say"],
  ["personal", "Personal projects"],
  ["commercial", "Work / commercial"],
  ["student", "School / student"],
  ["startup", "Startup / small team"],
  ["freelance", "Freelance / client work"],
  ["other", "Other"],
];

function surveySelect(name, label, options) {
  return `<label class="cloud-field"><span>${esc(label)}</span><select name="${esc(name)}" data-survey-select="${esc(name)}">${options.map(([value, text]) => `<option value="${esc(value)}">${esc(text)}</option>`).join("")}</select><input class="cloud-survey-other" name="${esc(name)}Other" data-survey-other="${esc(name)}" type="text" maxlength="80" hidden placeholder="Specify (optional)"></label>`;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** Month, day and year pickers that compose one YYYY-MM-DD value, far quicker than scrolling a calendar. @param {string} value Existing date. @returns {string} Selects markup. */
function dobSelects(value) {
  const [y, m, d] = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split("-") : ["", "", ""];
  const year = new Date().getFullYear(), pick = (a, b) => (String(Number(a)) === String(Number(b)) && a ? " selected" : "");
  const months = MONTHS.map((n, i) => `<option value="${i + 1}"${pick(m, i + 1)}>${n}</option>`).join("");
  const days = Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}"${pick(d, i + 1)}>${i + 1}</option>`).join("");
  const years = Array.from({ length: year - 1899 }, (_, i) => year - i).map((n) => `<option value="${n}"${pick(y, n)}>${n}</option>`).join("");
  return `<div class="cloud-dob-row"><select data-dob-part="month" aria-label="Month"><option value="">Month</option>${months}</select><select data-dob-part="day" aria-label="Day"><option value="">Day</option>${days}</select><select data-dob-part="year" aria-label="Year"><option value="">Year</option>${years}</select></div>`;
}
export const WIZARD_TIPS = [
  ["Boards that move", "Drag work items across your Kanban board, or plan a sprint from the backlog."],
  ["An encrypted vault", "Keep API keys and secrets in a project vault that only opens with your password."],
  ["Docs and sheets", "Write documents and build spreadsheets right next to your tasks."],
  ["Chat with context", "Mention @teammates and link #project documents straight from a message."],
  ["Insights at a glance", "See story point progress and cycle charts across all your projects."],
  ["Take your work with you", "Export a project archive any time. Your work is never locked in."],
  ["Resize your workspace", "Drag the line beside the sidebar to make it as wide as you like."],
  ["Find anything fast", "Open the command palette to jump to projects, docs and actions."],
];
const wizardChips = (name, options, type) => options.filter(([value]) => value).map(([value, text]) => `<label class="cloud-chip"><input type="${type}" name="${esc(name)}" value="${esc(value)}" data-survey-select="${esc(name)}"><span>${esc(text)}</span></label>`).join("");
const wizardOther = (name) => `<input class="cloud-survey-other" name="${esc(name)}Other" data-survey-other="${esc(name)}" type="text" maxlength="80" hidden placeholder="Tell us more (optional)">`;

/** Requests handle, display name, date of birth, and optional survey during first-time account onboarding, one step at a time. @returns {string} Onboarding wizard. */
export function usernameView({ displayName = "", username = "", birthDate = "", needsPassword = false } = {}) {
  const today = new Date().toISOString().slice(0, 10);
  const tip = WIZARD_TIPS[Math.floor(Math.random() * WIZARD_TIPS.length)];
  return `<section class="cloud-auth cloud-username cloud-onboarding cloud-wizard">
    <div class="cloud-wizard-main">
      <div class="cloud-wizard-progress"><div class="cloud-wizard-meter" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="20" aria-label="Setup progress"><i style="width:20%"></i></div><p class="cloud-wizard-count" aria-live="polite"><strong data-wizard-percent>20% done</strong><span data-wizard-count>Step 1 of 5</span></p></div>
      <form id="cloud-username-form" data-step="1" data-steps="5" novalidate>
        <div class="cloud-wizard-step" data-wizard-step="1">
          <h3>Pick your username</h3><p>This is how teammates will find and mention you.</p>
          <label class="cloud-field"><span>Username</span><span class="cloud-handle"><span class="cloud-at" aria-hidden="true">@</span><input name="username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="24" value="${esc(username)}" required autofocus placeholder="yourname" aria-describedby="cloud-username-state"></span></label>
          <p id="cloud-username-state" class="cloud-username-state" aria-live="polite">4 to 24 letters, numbers or underscores. Capitals are saved as lowercase.</p>
        </div>
        <div class="cloud-wizard-step" data-wizard-step="2" hidden>
          <h3>A little about you</h3><p>We use this to personalize your workspace.</p>
          <label class="cloud-field"><span>Display name</span><input name="displayName" autocomplete="name" minlength="4" maxlength="40" value="${esc(displayName)}" required placeholder="Your name"></label>
          <fieldset class="cloud-dob"><legend>Date of birth</legend>${dobSelects(birthDate)}<input type="hidden" name="birthDate" value="${esc(birthDate)}"></fieldset>
        </div>
        <div class="cloud-wizard-step" data-wizard-step="3" hidden>
          <h3>What do you do?</h3><p>Select one. You can skip this.</p>
          <div class="cloud-chips" role="radiogroup" aria-label="Profession">${wizardChips("surveyProfession", SURVEY_PROFESSIONS, "radio")}</div>${wizardOther("surveyProfession")}
        </div>
        <div class="cloud-wizard-step" data-wizard-step="4" hidden>
          <h3>Which industry?</h3><p>Select one. You can skip this.</p>
          <div class="cloud-chips" role="radiogroup" aria-label="Industry">${wizardChips("surveyIndustry", SURVEY_INDUSTRIES, "radio")}</div>${wizardOther("surveyIndustry")}
        </div>
        <div class="cloud-wizard-step" data-wizard-step="5" hidden>
          <h3>How will you use NOX Archive?</h3><p>Select all that apply. This helps us decide what to build next.</p>
          <div class="cloud-chips" role="group" aria-label="Primary use">${wizardChips("surveyUseCase", SURVEY_USE_CASES, "checkbox")}</div>${wizardOther("surveyUseCase")}
        </div>
        <p id="cloud-auth-error" role="alert"></p>
        <div class="cloud-wizard-actions">
          <button class="button secondary" type="button" data-onboard-back hidden>Back</button>
          <button class="button secondary" type="button" data-onboard-skip hidden>Skip</button>
          <button class="button primary" type="submit" data-final-label="${needsPassword ? "Continue" : "Finish setup"}">Next</button>
        </div>
      </form>
      <button class="auth-link cloud-signout" type="button" data-cloud-action="signout">Sign out</button>
    </div>
    <aside class="cloud-wizard-tip" aria-label="Did you know"><span class="cloud-wizard-tip-kicker">Did you know?</span><strong data-tip-title>${esc(tip[0])}</strong><p data-tip-body>${esc(tip[1])}</p></aside>
  </section>`;
}
/** Offers a separate email password for accounts that first signed in via Google. @param {string} email Account email. @param {string} context onboarding or settings. @returns {string} Password setup form. */
export function setPasswordView(email, context = "onboarding") {
  const isOnboarding = context === "onboarding";
  return `<section class="cloud-auth cloud-onboarding cloud-set-password">
    ${isOnboarding ? '<ol class="cloud-steps" aria-label="Account setup"><li class="done">Account</li><li class="done">Your profile</li><li aria-current="step">Password</li></ol>' : ""}
    <h3>Set a sign-in password</h3><p>Add a password for <strong>${esc(email)}</strong> so you can sign in with your email directly without needing Google every time.</p>
    <form id="cloud-link-password-form" data-context="${esc(context)}">
      <label class="cloud-field"><span>New password</span><span class="auth-password"><input name="password" type="password" autocomplete="new-password" minlength="12" maxlength="1024" required autofocus placeholder="At least 12 characters"><button type="button" class="auth-reveal" data-auth-reveal aria-label="Show password" aria-pressed="false">Show</button></span></label>
      <label class="cloud-field"><span>Confirm password</span><input name="confirmPassword" type="password" autocomplete="new-password" minlength="12" maxlength="1024" required placeholder="Type it again"></label>
      <p id="cloud-auth-error" role="alert"></p>
      <button class="button primary" type="submit">Save password</button>
    </form>
    ${isOnboarding ? '<button class="button secondary cloud-skip-password" type="button" data-cloud-action="skip-onboarding-password">Skip for now</button>' : ""}
  </section>`;
}
/** Renders actual identity and sync status for settings. @returns {string} Public account summary. */
export function accountConnectionView(part = "all") {
  const account = signedInAccount();
  const html = account
    ? `<section class="cloud-account-card cloud-account-connected">
        <div class="cloud-account-head">
          <div class="cloud-account-summary"><strong>${esc(account.email)}</strong><span>@${esc(account.username || "NOX Archive user")}</span></div>
          <div class="cloud-account-head-meta">
            <span class="cloud-account-sync-pill" data-account-sync-label>${esc(syncLabel())}</span>
            <button class="button secondary" type="button" data-cloud-action="signout">Sign out</button>
          </div>
        </div>
      </section>
      <section class="settings-group" aria-labelledby="settings-sync-title">
        <h4 id="settings-sync-title">Sync and backup</h4>
        <ul class="settings-rows">
          <li class="settings-row"><div class="settings-row-copy"><strong>Sync now</strong><span>Send this device's changes and fetch the latest from your account.</span></div><button class="button secondary" type="button" data-cloud-action="retry">Sync now</button></li>
          <li class="settings-row"><div class="settings-row-copy"><strong>Import guest work</strong><span>Bring in projects and documents you made before signing in.</span></div><button class="button secondary" type="button" data-cloud-action="import-guest">Import</button></li>
          <li class="settings-row"><div class="settings-row-copy"><strong>Export archive</strong><span>Download your workspace as a portable file. Vault keys are never included.</span></div><button class="button secondary" type="button" data-action="export-workspace">Export</button></li>
        </ul>
      </section>
<!--split-->      <section class="settings-group" aria-labelledby="settings-security-title">
        <h4 id="settings-security-title">Security</h4>
        <ul class="settings-rows">
          <li class="settings-row"><div class="settings-row-copy"><strong>Two-factor authentication</strong><span>Protect your account and vault with an authenticator app.</span></div><button class="button secondary" type="button" data-cloud-action="two-factor">Manage</button></li>
          ${account.hasPassword === false ? '<li class="settings-row"><div class="settings-row-copy"><strong>Email password</strong><span>Add a password so you can also sign in with your email.</span></div><button class="button secondary" type="button" data-cloud-action="set-password">Set password</button></li>' : ""}
          <li class="settings-row"><div class="settings-row-copy"><strong>Reset password</strong><span>We email you a link to choose a new password.</span></div><button class="button secondary" type="button" data-cloud-action="reset-password">Send link</button></li>
        </ul>
      </section>`
    : `<section class="cloud-account-card cloud-account-invitation"><div class="cloud-account-summary"><strong>Sync across your devices</strong><p>Use your Android account, or get started free.</p></div><div class="cloud-account-actions"><button class="button primary" type="button" data-cloud-action="login">Sign in</button><button class="button secondary" type="button" data-cloud-action="signup">Create account</button></div></section>
      <section class="settings-group" aria-labelledby="settings-guest-title"><h4 id="settings-guest-title">Your data</h4><ul class="settings-rows"><li class="settings-row"><div class="settings-row-copy"><strong>Export archive</strong><span>Download your work as a portable file. Guest work only lives in this browser.</span></div><button class="button secondary" type="button" data-action="export-workspace">Export</button></li></ul></section>`;
  if (part === "all") return html.replace("<!--split-->", "");
  const [first, second] = html.split("<!--split-->");
  if (part === "security") return second ? `<section class="settings-group">${second.slice(second.indexOf("<h4")).replace(/\s*<\/section>\s*$/, "")}</section>` : `<section class="cloud-account-card"><div class="cloud-account-summary"><strong>Sign in to manage security</strong><p>Two-factor authentication and password options need an account.</p></div></section>`;
  return first;
}
/** Describes a real network phase without implying delivery while offline. @returns {string} Status label. */
export function syncLabel() {
  return (
    {
      guest: "Saved on this browser",
      connecting: "Connecting to your account…",
      syncing: "Syncing…",
      synced: "Synced with your account",
      "synced-conflicts": "Synced · conflicting versions preserved",
      pending: "Saved here · sync pending",
      error: "Account connection unavailable",
    }[syncPhase()] || "Sync pending"
  );
}

/** Renders an explicit import confirmation before any guest data reaches an account. @param {number} count Guest project count. @param {string} email Verified destination email. @returns {string} Confirmation. */
export function guestImportView(count, email) {
  return `<section class="cloud-auth"><h3>Bring your local work into this account?</h3><p>${count} ${count === 1 ? "project" : "projects"} will be added to <strong>${esc(email)}</strong> and synced to your signed-in devices. Existing account data stays intact.</p><p>The original guest copy stays on this browser.</p><p id="cloud-auth-error" role="alert"></p><button class="button primary" type="button" data-cloud-action="confirm-import">Import and sync</button></section>`;
}
