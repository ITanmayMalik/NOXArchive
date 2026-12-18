// FAQ copy mirrors dist/features/legal/plan-faq.js. Answers are arrays of text and {href, label} links
// so React can render them without dangerouslySetInnerHTML.
import { PLANS, annualCents, price } from "./planData.js";

const billing = { href: "/legal/billing.html", label: "Subscription & Refund Policy" };
const support = { href: "mailto:info@noxstdio.com?subject=NOX%20Archive%20help", label: "info@noxstdio.com" };

export const FAQ_GROUPS = [
  { title: "Getting started", questions: [
    ["Is Free actually free?", [`Yes. Create an account for CA$0/month (free forever, no card needed) to get ${PLANS.free.projects} projects total (owned and joined), up to ${PLANS.free.members} people per project, 200 MB pooled workspace storage, project chats, project invitations, and Web + Android sync. Direct messages, standalone group chats, and the encrypted vault require a paid plan. Joining someone else’s paid project does not upgrade your account.`]],
    ["Can I try it without an account?", ["Yes. Guest mode is CA$0 with no account and costs the server zero storage or sync. You get one local project, plus documents, tasks, sprints, sheets, board, and calendar stored only in this browser/device — with no chats, DMs, invitations, vault, sync, or cloud backup. Clearing browser storage removes local guest data."]],
    ["Can I use the same account on web and Android?", ["Yes. Sign in with the same verified account to sync documents, sheets, projects, tasks, sprints, and encrypted vault secrets between web and Android. Some collaboration controls are still rolling out across clients."]],
  ] },
  { title: "Plans & pricing", questions: [
    ["What are the monthly prices?", [`All prices are in CAD. Free is CA$0/month forever. Premium is ${price(PLANS.premium.monthlyCents)}/month, Business is ${price(PLANS.business.monthlyCents)}/person/month (minimum 2 seats), and Unlimited Solo is ${price(PLANS.solo.monthlyCents)}/month.`]],
    ["What do I pay with annual billing?", [`Premium is ${price(annualCents(PLANS.premium))}/year, Business is ${price(annualCents(PLANS.business))}/person/year, and Unlimited Solo is ${price(annualCents(PLANS.solo))}/year. Annual totals are billed once upfront; displayed monthly equivalents are comparisons, not installments.`]],
    ["Are paid subscriptions available now?", ["Not yet. You can review the paid tiers today, and items marked coming soon (such as Automations and Business admin controls) are clearly labeled. Paid billing will only charge after checkout launches and you explicitly subscribe."]],
    ["How are Business and Unlimited Solo different?", ["Business is for companies buying 2 to 99 seats for their team (with 10% off at 11+ seats), includes 10 GB pooled workspace storage, and adds Business-only admin features (owner seat assignment, custom roles, client guests, audit log, and enforced 2FA — coming soon). Unlimited Solo has the same features, including 50 people per project, 50 vault keys per project, custom roles, client guests, audit log and enforced 2FA. The difference is who pays: Business buys seats for a whole team, while Unlimited Solo is one person paying for themselves, with 5 GB of pooled workspace storage."]],
  ] },
  { title: "Your work & your team", questions: [
    ["How do pooled storage and note limits work?", [`Per-note limits are 1 MB on Guest/Free, 4 MB on Premium, and 8 MB on Business and Unlimited Solo. Per-upload limits are 10 MB on Guest/Free, 25 MB on Premium, and 50 MB on Business and Unlimited Solo. Workspace storage is pooled across your workspace (never multiplied per member or seat): 200 MB on Free, 2 GB on Premium, 10 GB on Business, and 5 GB on Unlimited Solo. NOX Archive does not offer unlimited server storage.`]],
    ["How do you prevent free limit farming?", ["Storage and project vault limits are pooled per workspace and per project rather than multiplied by teammate count, free workspace creation is rate-limited, and there are no free vault keys to farm across throwaway accounts. Upgrading keeps all existing projects, documents, and chat history in one workspace."]],
    ["Can I invite people or message someone?", ["Free accounts can use project chats and send project invitations (up to 5 people per project). Direct messages and standalone group chats require Premium, Business, or Unlimited Solo. Recipients accept before joining."]],
    ["Will I lose my work if I change plans?", ["Existing projects, notes, and vault keys are preserved. If you are over a lower tier’s quota, adding new projects, members, files, or vault keys is blocked until you are back within the limit or upgrade."]],
  ] },
  { title: "Security & subscriptions", questions: [
    ["Which plans include the encrypted vault?", [`Premium, Business, and Unlimited Solo include the client-encrypted vault with account 2FA: up to ${PLANS.premium.vaultKeys} keys/project total across all environments on Premium, and up to ${PLANS.business.vaultKeys} keys/project on Business and Unlimited Solo (contact us for higher limits). Plaintext .env export is available inside the unlocked vault.`]],
    ["Are all documents and messages end-to-end encrypted?", ["No. Ordinary documents, tasks, and chats use account access controls and transport encryption, not E2EE. Only the project secrets vault encrypts contents client-side with AES-256-GCM before sync."]],
    ["Will you remind me before renewal?", ["Paid plans will send an email reminder before annual renewal once paid billing launches. Reminder delivery and paid checkout are coming soon."]],
    ["How will cancellation and refunds work?", ['Paid subscriptions are not live yet. When launched, cancellation stops future renewal while keeping access through the paid period. Read the ', billing, ' for full terms and mandatory rights.']],
    ["Who operates NOX Archive, and how can I get help?", ["NOX Archive is a software branch of The NOX Projects in Calgary, Alberta, Canada. Contact ", support, " and never email passwords, authenticator codes, or live vault keys."]],
  ] },
];
