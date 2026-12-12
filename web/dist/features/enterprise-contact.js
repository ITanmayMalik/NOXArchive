const address="info@noxstdio.com";
const subject=encodeURIComponent("NOX Archive Enterprise enquiry");
const body=encodeURIComponent("Hi The NOX Projects,\n\nI’m interested in NOX Archive Enterprise.\n\nTeam size:\nCompany:\nRequirements or partnership ideas:\n");
export const ENTERPRISE_CONTACT=`mailto:${address}?subject=${subject}&body=${body}`;

/** Presents an explicit contact route for larger teams without claiming an available checkout plan. @returns {string} Enterprise enquiry panel. */
export function enterpriseContact(){return `<section class="enterprise-contact" aria-labelledby="enterprise-contact-title"><div><h2 id="enterprise-contact-title">More than 99 seats?</h2><p>Talk to us about Enterprise, custom pricing and partnerships.</p></div><a class="button secondary" href="${ENTERPRISE_CONTACT}">Contact Enterprise</a></section>`;}
