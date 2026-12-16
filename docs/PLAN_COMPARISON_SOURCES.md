# Plan comparison sources and calculation rules

Checked 15 December 2026. New comparison page: `/plans/compare`.

## Canadian dollars

The owner requested Canadian-dollar display for NOX Archive's existing published amounts. Prices were not increased or converted from an assumed previous currency: Premium CAD 9.99/month or CAD 104.99/year; Business CAD 24.99/seat/month or CAD 274.99/seat/year; Unlimited Solo CAD 29.99/month, CAD 299.99 first year, then CAD 325.99/year. Free is CAD 0. Business requires 2–99 seats and discounts the invoice subtotal 10% from 11 seats. Paid plans remain coming soon.

USD competitor prices are converted using the [Bank of Canada FXUSDCAD series](https://www.bankofcanada.ca/valet/observations/FXUSDCAD/json?start_date=2026-12-15&end_date=2026-12-15): 1 USD = 1.4412 CAD, observation dated 2026-12-15. The application stores that rate and date explicitly; it does not silently call it a live rate. Update the data when prices or rates change. Taxes, payment-provider conversion fees, promotions and add-ons are excluded.

## Competitor list prices in USD

| Product | Plan | Monthly per user | Annual monthly equivalent per user |
|---|---|---:|---:|
| Slack | Pro | 8.75 | 7.25 |
| Slack | Business+ | 18.00 | 15.00 |
| Trello | Standard | 6.00 | 5.00 |
| Trello | Premium | 12.50 | 10.00 |
| Notion | Plus | 12.00 | 10.00 |
| Notion | Business | 24.00 | 20.00 |
| Jira | Standard | 9.70 | Annual user bands, below |
| Jira | Premium | 19.60 | Annual user bands, below |

Sources:

- [Slack pricing](https://slack.com/pricing): regular prices, excluding the temporary 50% promotion.
- [Trello pricing](https://trello.com/pricing).
- [Notion pricing](https://www.notion.com/pricing): verified both billing toggles on the live page.
- [Atlassian Cloud pricing table](https://wac-cdn-a.atlassian.com/licensing/future-pricing/cloud/list/pricing-tables): new list prices effective 13 October 2026, first 100 monthly users.

Jira Standard annual totals for bands of 10/15/25/50/100 users: USD 950 / 1,450 / 2,450 / 4,850 / 9,700. Jira Premium: USD 1,950 / 2,950 / 4,900 / 9,800 / 19,500. Annual calculation rounds user count up to the published band rather than multiplying a made-up per-person annual rate.

## Savings model

Users select which tools and plans they would replace, the number of paid accounts/users and a billing period. Competitor USD invoices are converted and rounded once per vendor. Savings are the selected competitor total less the Archive invoice for the same period. Negative differences are shown as an extra cost; free against free shows zero cash saving. A free Jira/Trello selection over 10 users is marked unavailable and no savings total is shown.

Premium is modelled as one paid account per person, so it is not presented as one subscription granting a whole team paid access. Solo is restricted to one person, with its first-year annual and renewal prices disclosed. Business uses the existing shared invoice/discount code. Project member and feature limits remain separate from this cost estimate.

## Feature checklist

The feature categories originate in the [NOX Projects Archive comparison](https://thenoxprojects.com/ventures/archive/#compare). The Archive page now evaluates each selected subscription independently, instead of showing a product-wide checklist. All five selectors default to Free. Changing Slack to Pro leaves Jira, Trello and Notion on their own selected tiers. The generic "Free plan" row is omitted because the column heading already states the tier.

The separate side-by-side price table was removed at the owner's request. CAD totals remain in the subscription calculator. A tool's cost checkbox excludes that tool from the expense total without resetting its feature selection. The checklist shows features available in at least one selected plan by default; an optional control also reveals unavailable and upcoming features.

The cost breakdown and billing assumptions are collapsed by default to keep the page compact, particularly on phones. Savings and the two total amounts remain visible. Solo annual renewal pricing stays visible outside the disclosure. The symbol guide is also expandable. Generic cell labels are available to screen readers and in cell tooltips; plan-specific conditions remain visible in the table.

Plan gates and limits are held in `web/ui/src/pages/plans/competitorFeatures.js`. Sources checked 15 December 2026:

- [Slack plans and features](https://slack.com/help/articles/115003205446-Slack-plans-and-features-by-plan): Lists, canvases, huddles, clips, workflows, integration limits and the Salesforce-linked SSO exception. The Audit Logs API is not confused with paid-plan access logs.
- [Jira Cloud plans](https://support.atlassian.com/jira-cloud-administration/docs/explore-jira-cloud-plans/): planning, automation allowances and audit access. SAML requires a separate Atlassian Guard subscription for the tiers compared here.
- [Trello pricing](https://trello.com/pricing): Free/Standard/Premium checklist, custom-field, view and automation allowances. Dependencies through Power-Ups are not represented as a native included feature.
- [Notion pricing](https://www.notion.com/pricing) and [database automations](https://www.notion.com/help/database-automations): version history, custom automations, SAML, Enterprise-only audit logs and AI trials/credits.
- [Notion tool sync](https://www.notion.com/help/sync-data-from-other-tools-to-notion): GitHub sync requires Business, with connection and sync limits.

Archive uses its existing plan catalog for chat, direct-message, group-chat and vault entitlements. Unreleased features remain "Coming soon" even on a paid plan; paid Archive column headings also say "Coming soon". Limits, trials, separate services and unclear documentation have distinct labels rather than unrestricted checkmarks. No feature advantage is inferred from the calculated subscription total.

## Local notification testing

On localhost, five clearly labelled sample notifications are added once per browser. The bell panel offers Send demo notifications to add another batch. Samples use the local notification feed only: they do not send email/chat/invitations or mutate projects, and do not create cloud records. Opening the bell no longer marks every item read; explicit Mark all read and opening individual items control read state. Clear all remains cleared after reload.

## Firebase configuration check

The browser configuration points to `noxarchive` and registered Web app `1:272881457789:web:f3769c9d43e3793b672f14`. The CLI confirmed that app is active and the Standard `(default)` Firestore database exists in Montréal (`northamerica-northeast1`). This was a read-only configuration check, not an end-to-end signed-in sync test. No Firebase configuration or cloud data was changed for these UI updates.
