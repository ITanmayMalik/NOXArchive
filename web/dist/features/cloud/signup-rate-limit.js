const KEY = "nox.signup.rate.v1";

export const SIGNUP_LIMIT = Object.freeze({
  maxPerWindow: 3,
  windowMs: 24 * 60 * 60 * 1000,
  cooldownMs: 60 * 1000,
});

function readTimestamps(now, storage) {
  if (!storage) return [];
  try {
    const raw = storage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    const cutoff = now - SIGNUP_LIMIT.windowMs;
    return parsed.filter((ts) => Number.isFinite(ts) && ts > cutoff && ts <= now + 60_000).sort((a, b) => a - b);
  } catch {
    return [];
  }
}

/** Checks anti-abuse cooldown and 24-hour cap for creating new free accounts/workspaces on this browser. */
export function checkSignupRateLimit(now = Date.now(), storage = globalThis.localStorage) {
  const recent = readTimestamps(now, storage);
  if (!recent.length) return { ok: true, retryAfterMs: 0, reason: "" };
  const last = recent[recent.length - 1];
  const sinceLast = now - last;
  if (sinceLast < SIGNUP_LIMIT.cooldownMs) {
    const waitSeconds = Math.max(1, Math.ceil((SIGNUP_LIMIT.cooldownMs - sinceLast) / 1000));
    return {
      ok: false,
      retryAfterMs: SIGNUP_LIMIT.cooldownMs - sinceLast,
      reason: `Please wait ${waitSeconds}s before creating another account.`,
    };
  }
  if (recent.length >= SIGNUP_LIMIT.maxPerWindow) {
    const oldest = recent[0];
    const retryAfterMs = Math.max(1000, oldest + SIGNUP_LIMIT.windowMs - now);
    const waitHours = Math.max(1, Math.ceil(retryAfterMs / 3_600_000));
    return {
      ok: false,
      retryAfterMs,
      reason: `Too many free accounts created from this browser. Try again in about ${waitHours}h, or sign in to an existing account.`,
    };
  }
  return { ok: true, retryAfterMs: 0, reason: "" };
}

/** Records a completed account creation timestamp for rate limiting. */
export function recordSignupAttempt(now = Date.now(), storage = globalThis.localStorage) {
  if (!storage) return;
  try {
    const recent = readTimestamps(now, storage);
    recent.push(now);
    storage.setItem(KEY, JSON.stringify(recent.slice(-SIGNUP_LIMIT.maxPerWindow)));
  } catch {
    /* private browsing */
  }
}
