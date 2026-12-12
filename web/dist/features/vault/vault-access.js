import {currentPlan} from "../plans.js";
import {signedInAccount} from "../cloud/account-session.js";

// Local testing is off until the user explicitly permits an exception to their tier/MFA rules.
export const LOCAL_VAULT_TESTING=false;

/** Keeps local testing separate from an authenticated subscription or account MFA grant. @returns {object} Honest website vault capabilities. */
export function webVaultAccess(){const account=signedInAccount(),plan=currentPlan(),accountMfa=!!account?.mfa&&Date.now()-account.authTime<300_000;return {allowed:LOCAL_VAULT_TESTING||!!account&&plan.vault&&accountMfa,testing:LOCAL_VAULT_TESTING,plan:plan.id,accountMfa,plaintextExport:false};}
