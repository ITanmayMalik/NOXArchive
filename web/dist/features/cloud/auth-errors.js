/** Maps Firebase failures to safe, useful messages without exposing tokens or raw backend payloads. @param {unknown} error Firebase error. @returns {string} Public message. */
export function authError(error) {
  return (
    {
      "auth/invalid-credential": "Email or password is incorrect.",
      "auth/wrong-password": "Email or password is incorrect.",
      "auth/user-not-found": "Email or password is incorrect.",
      "auth/email-already-in-use":
        "An account already uses this email. Sign in instead.",
      "auth/weak-password":
        "Choose a stronger password with at least 12 characters.",
      "auth/password-does-not-meet-requirements":
        "This password does not meet the account's security requirements.",
      "auth/too-many-requests":
        "Too many attempts. Wait a little before trying again.",
      "auth/network-request-failed":
        "Could not connect. Check your connection and try again.",
      "auth/popup-closed-by-user": "Sign-in was closed. You can try again.",
      "auth/popup-blocked": "Allow the Google sign-in popup, then try again.",
      "auth/unauthorized-domain":
        "This address is not authorized for Google sign-in. Use email sign-in or the configured NOX Archive address.",
      "auth/operation-not-allowed":
        "Authenticator apps are not turned on for this service yet.",
      "auth/user-token-expired": "Your sign-in expired. Sign out, sign in again, then retry.",
      "auth/requires-recent-login":
        "Sign in again to change two-factor settings.",
      "auth/invalid-verification-code":
        "That authenticator code is incorrect or has expired.",
      "auth/missing-multi-factor-session":
        "This verification session expired. Sign in again.",
      "auth/invalid-action-code":
        "This verification link is invalid or has expired.",
      "permission-denied": "This account cannot access the requested data.",
      unavailable:
        "The account service is unavailable. Your local data is kept.",
      "bulletin/username-taken":
        "That username is already taken. Choose another.",
      "bulletin/username-invalid":
        "Use 3 to 24 lowercase letters, numbers or underscores.",
    }[error?.code] ||
    // Say which failure it was, so it can be reported and fixed. Firebase codes and error names carry no secrets.
    `The account operation could not be completed (${String(error?.code || error?.name || "unknown").slice(0, 80)}). Please try again.`
  );
}
