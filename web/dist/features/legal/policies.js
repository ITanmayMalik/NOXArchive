import { terms } from "./terms-content.js";
import { privacy } from "./privacy-content.js";
import { cookies } from "./cookies-content.js";
import { billing } from "./billing-content.js";
import { acceptableUse } from "./acceptable-use-content.js";
import { security } from "./security-content.js";

/** Policy content is authored source; user-supplied HTML must never enter these records. */
export const POLICIES = Object.freeze([terms, privacy, cookies, billing, acceptableUse, security]);
