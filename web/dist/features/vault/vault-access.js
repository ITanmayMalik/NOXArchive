import {currentPlan} from "../plans.js";
import {signedInAccount} from "../cloud/account-session.js";

// Local testing is off until the user explicitly permits an exception to their tier/MFA rules.
export const LOCAL_VAULT_TESTING=false;

/** Keeps local testing separate from an authenticated subscription or account MFA grant. @returns {object} Honest website vault capabilities. */
export function webVaultAccess(){const account=signedInAccount(),plan=currentPlan(),accountMfa=!!account?.mfa&&Date.now()-account.authTime<300_000;const entitled=LOCAL_VAULT_TESTING||!!account&&!!plan.vault;return {allowed:LOCAL_VAULT_TESTING||entitled&&accountMfa,entitled,uid:account?.uid||"",testing:LOCAL_VAULT_TESTING,plan:plan.id,accountMfa,plaintextExport:false};}

/** A recent two-factor code is needed to open the vault. Once open it stays open for that same account and plan. @param {object} access Current capabilities. @param {boolean} unlocked Whether this vault is open. @param {string} owner Account that opened it. @returns {boolean} May use the vault. */
export function vaultPermitted(access,unlocked,owner){return access.allowed||unlocked&&access.entitled&&access.uid===owner;}
