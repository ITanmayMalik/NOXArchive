import { esc } from "../../store.js";

/** Field limits shared by the markup and the input guard. */
export const AUTH_LIMITS = Object.freeze({ email: 254, username: 32, password: 128, displayName: 60 });
/** One checklist rule per line; `test` runs on the typed value. */
export const USERNAME_RULES = Object.freeze([
  { id: "len", text: "3 to 24 characters", test: v => v.length >= 3 && v.length <= 24 },
  { id: "chars", text: "Lowercase letters, numbers and underscores only", test: v => v.length > 0 && /^[a-z0-9_]+$/.test(v) },
  { id: "start", text: "Starts with a letter or number", test: v => /^[a-z0-9]/.test(v) },
]);
export const PASSWORD_RULES = Object.freeze([{ id: "len", text: "At least 12 characters", test: v => v.length >= 12 }]);

const GOOGLE = '<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.2 5.5-4.7 7.2l7.6 5.9c4.4-4.1 6.9-10.1 6.9-17.6z"/><path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>';

function rules(list, id, label) {
  return `<ul class="auth-rules" id="${id}" aria-label="${esc(label)}">${list.map(r => `<li data-rule="${r.id}" data-met="false"><span class="auth-tick" aria-hidden="true"></span><span>${esc(r.text)}</span><span class="auth-sr"> (not met)</span></li>`).join("")}</ul>`;
}
/* The brand side from the original site: name, pitch, product preview and card pattern. */
const ASIDE = `<aside class="auth-aside"><div class="nox-auth-brand"><img src="./brand/nox-compact-sage.svg" alt="NOX Archive" width="116" height="48"><span>by The NOX Projects</span></div>
  <div class="auth-pitch"><p class="auth-eyebrow">Projects · Docs · Chat</p><h2>A clear place for the work ahead.</h2><p>Tasks, documents and conversations in one calm workspace that stays in sync with the Android app.</p>
  <div class="auth-preview" aria-hidden="true"><div class="auth-preview-bar"><i></i><i></i><i></i><span>Website relaunch · Sprint 2</span></div>
    <div class="auth-preview-board"><div><b>Not started</b><span class="ap-card"><em class="ap-bug"></em>Fix mobile nav</span><span class="ap-card"><em class="ap-story"></em>Pricing page</span></div><div><b>In progress</b><span class="ap-card ap-hot"><em class="ap-story"></em>Landing page</span><span class="ap-card"><em class="ap-task"></em>Write the story</span></div><div><b>Done</b><span class="ap-card ap-done"><em class="ap-task"></em>Audit content</span></div></div>
    <div class="auth-preview-foot"><span>Sprint progress</span><span class="ap-bar"><i></i></span><strong>64%</strong></div></div>
  <ul><li><span aria-hidden="true">✓</span>Boards, sprints, epics and insights</li><li><span aria-hidden="true">✓</span>Notes and docs that stay in context</li><li><span aria-hidden="true">✓</span>An encrypted vault for secrets</li><li><span aria-hidden="true">✓</span>One account on every device</li></ul></div>
  <small class="auth-aside-foot">Free to start. No card needed.</small></aside>`;
/** Renders the clean sign-in / create-account screen. All strings are static; nothing user-supplied is interpolated. */
export function authScreen(mode = "login") {
  const signup = mode === "signup", L = AUTH_LIMITS;
  const username = signup ? `<label for="auth-username">Username</label><input id="auth-username" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" pattern="[a-z0-9][a-z0-9_]{2,23}" minlength="3" maxlength="${L.username}" required aria-describedby="auth-username-rules" placeholder="yourname">${rules(USERNAME_RULES, "auth-username-rules", "Username requirements")}` : "";
  const password = `<div class="auth-label-row"><label for="auth-password">Password</label>${signup ? "" : '<button type="button" class="auth-link" data-cloud-action="reset">Forgot password?</button>'}</div><span class="auth-password"><input id="auth-password" name="password" type="password" autocomplete="${signup ? "new-password" : "current-password"}" ${signup ? 'minlength="12" aria-describedby="auth-password-rules"' : ""} maxlength="${L.password}" required placeholder="${signup ? "At least 12 characters" : "Your password"}"><button type="button" class="auth-reveal" data-auth-reveal aria-label="Show password" aria-pressed="false">Show</button></span>${signup ? rules(PASSWORD_RULES, "auth-password-rules", "Password requirements") : ""}`;
  return `<section class="cloud-auth cloud-auth-screen auth-clean" data-auth-screen data-auth-mode="${mode}">
    ${ASIDE}
    <div class="auth-panel"><div class="auth-card">
      <h3 class="auth-title" tabindex="-1">${signup ? "Create your account" : "Sign in"}</h3>
      <button class="button secondary cloud-google" type="button" data-cloud-action="google">${GOOGLE}${signup ? "Sign up with Google" : "Sign in with Google"}</button>
      <div class="cloud-divider"><span>or</span></div>
      <form id="cloud-auth-form" data-mode="${mode}">
        <div class="auth-field">${username}</div>
        <div class="auth-field"><label for="auth-email">Email</label><input id="auth-email" name="email" type="email" autocomplete="email" autocapitalize="none" spellcheck="false" maxlength="${L.email}" required placeholder="you@example.com"></div>
        <div class="auth-field">${password}</div>
        <p id="cloud-auth-error" role="alert" aria-live="assertive"></p>
        <button class="button primary auth-submit" type="submit">${signup ? "Create account" : "Sign in"}</button>
      </form>
      <button type="button" class="button secondary auth-guest-button" data-auth-close>Continue as guest</button>
      <div class="auth-foot">
        <p class="auth-switch auth-tabs">${signup ? "Already have an account? " : ""}<button type="button" class="auth-link" data-cloud-action="${signup ? "login" : "signup"}">${signup ? "Sign in" : "Create an account"}</button></p>
        <p class="cloud-policy-notice">By continuing, you agree to the <a href="/legal/terms.html" target="_blank" rel="noopener">Terms</a> and <a href="/legal/privacy.html" target="_blank" rel="noopener">Privacy Policy</a></p>
      </div>
    </div></div></section>`;
}
