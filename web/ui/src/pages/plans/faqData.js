// FAQ copy mirrors dist/features/legal/plan-faq.js. Answers are arrays of text and {href, label} links
// so React can render them without dangerouslySetInnerHTML.
import { PLANS, annualCents, price } from "./planData.js";

const billing = { href: "/legal/billing.html", label: "Subscription & Refund Policy" };
const support = { href: "mailto:info@noxstdio.com?subject=NOX%20Archive%20help", label: "info@noxstdio.com" };

export const FAQ_GROUPS = [
  { title: "Getting started", questions: [
    ["Is Free actually free?", [`Yes. Create an account to get ${PLANS.free.projects} projects total, including owned and joined projects, project chats and account sync. You do not need a payment card. Free does not include DMs, sending invitations, standalone groups or vault access. Joining a paid project does not upgrade your plan.`]],
    ["Can I try it without an account?", ["Guest mode gives you one private project stored on the current device. It has no chats, encrypted vault or cross-device sync. You can create a free account later and choose to import your guest work."]],
    ["Can I use the same account on web and Android?", ["Yes. Sign in with the same verified account to sync supported account documents, projects, tasks, sprint data and encrypted vault envelopes. Some collaboration actions, attachments and formatting still differ between clients."]],
  ] },
  { title: "Plans & pricing", questions: [
    ["What are the monthly prices?", [`Premium is ${price(PLANS.premium.monthlyCents)}/month, Business is ${price(PLANS.business.monthlyCents)}/person/month, and Unlimited Solo is ${price(PLANS.solo.monthlyCents)}/month. These are the published monthly amounts, without an additional launch discount.`]],
    ["What do I pay with annual billing?", [`Premium is ${price(annualCents(PLANS.premium))}/year and Business is ${price(annualCents(PLANS.business))}/person/year. Unlimited Solo is ${price(annualCents(PLANS.solo))} for the first 12 months, then ${price(PLANS.solo.annualRenewalCents)}/year. Annual totals are paid upfront; monthly equivalents are comparisons, not installments. Solo includes every feature, unlimited projects and an 8 MB per-note/import limit. The first-year price saves about two monthly payments compared with paying monthly; the term remains 12 months.`]],
    ["Are paid subscriptions available now?", ["Not yet. You can compare and review the paid plans, but you will not be charged or gain paid access by reviewing one. Free signup is available now. Currency, taxes and final terms will be shown before paid checkout becomes available."]],
    ["Is pricing per person or per account?", ["Business is priced per paid seat, with one seat per person including the owner. Choose 2–99 seats; 11+ paid seats receive 10% off the whole subtotal, including on annual billing. Choose the number of seats in the plan review to see the total. Premium and Unlimited Solo are flat-rate account subscriptions. Solo is for independent users not affiliated with a company. Project allowances are separate from purchased Business capacity. Seat assignment and subscription-management controls are not live yet."]],
  ] },
  { title: "Your work & your team", questions: [
    ["Are file limits per note or for everything combined?", [`The limits are per note and per imported file: ${PLANS.free.noteBytes / 1_000_000} MB on Free, ${PLANS.premium.noteBytes / 1_000_000} MB on Premium, and ${PLANS.business.noteBytes / 1_000_000} MB on Business. A note’s formatting and comments count toward its size. They are not one combined allowance for all your notes. Vault imports have separate safety limits.`]],
    ["What does Business / Unlimited mean?", ["Business supports unlimited projects, with a purchased seat required for each team member. Unlimited Solo has every feature, including invitations and group chats, for independent users who are not affiliated with a company. Both retain the 8 MB note/import limit and technical storage, security and anti-abuse checks. Unlimited does not mean unlimited file size."]],
    ["Can I invite people or message someone without a project?", ["Premium and Business accounts can send invitations and create standalone group chats. Direct messages require both people to have a supported paid plan. Free accounts may join project chats but cannot use DMs or send invitations. Recipients accept before membership is granted. Project invitations follow the project’s membership and seat rules; the mailbox shows incoming and outgoing requests."]],
    ["Will I lose my work if I change plans?", ["Existing projects and notes are preserved. A lower allowance can block adding projects, people or growing oversized notes until you are within the limit. Paid-only features may become unavailable when paid access ends. Keep independent backups and export needed information where supported."]],
  ] },
  { title: "Security & subscriptions", questions: [
    ["Which plans include the vault?", ["Premium, Business and Unlimited Solo include vault eligibility. Account authenticator verification is required, with additional checks for setup, sharing and new-device access. Supported Android devices can use biometric unlock after setup. Web plaintext .env export is not yet enabled."]],
    ["Are all documents and messages end-to-end encrypted?", ["No. Ordinary documents, tasks and chats use account and sharing controls but are not end-to-end encrypted by NOX Archive. The project vault encrypts secret content on the client before sync. Device compromise, unlocked sessions and recipient copies remain risks."]],
    ["Will you remind me before renewal?", ["Paid plans will include an email reminder two days before each renewal, with the date, expected charge and a billing link. Paid checkout and reminder delivery are not live yet."]],
    ["How will cancellation and refunds work?", ["Paid subscriptions are not live yet. The intended policy is that cancellation stops future renewal while access continues through the paid period. Unused time is not automatically prorated, except where law or an explicit offer requires otherwise. Read the ", billing, " for the full proposed terms and your mandatory rights."]],
    ["Who operates NOX Archive, and how can I get help?", ["NOX Archive is a software branch of The NOX Projects, based in Calgary, Alberta, Canada. Contact ", support, " and identify NOX Archive. Never email passwords, authenticator codes, card numbers or live secrets."]],
  ] },
];
