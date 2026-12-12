# Bulletin feature and accessibility audit

Audit date: December 7, 2026. Scope: the current Bulletin website, its local data workflows, responsive layouts, dialogs and shared components. Android colors were checked for brand consistency; this is not an Android device audit or a native-app conformance claim.

The website is a capable local workspace, but account registration, collaboration and paid activation are not connected. Those are the largest product gaps. This pass fixes verified UI and accessibility defects while preserving the compact green design and existing workspace data.

## Verification results

- 87 automated screen and state checks across light and dark themes: **zero detected WCAG 2.1 A or AA violations**, zero page-width overflows and zero browser runtime errors in the recorded run.
- Routes checked: Home, Projects, Docs, All Works board/list/backlog, Insights, Chats guest gate, Plans, Starred, Recent, all six project sections and the document editor.
- Interactive states checked: Free/Premium review dialogs; all four account tabs; task and sprint creation; search; Starred/Recent popovers; comments; all four bulk actions; guest project creation.
- Account-gated project chats, DMs, message options and reactions were scanned as **render-only test fixtures**. This does not validate remote delivery or grant an account entitlement.
- Keyboard checks: skip link without route loss, modified create-task shortcut, dialog Tab containment and Escape, inline validation, toolbar arrows and selected-passage commenting.
- Reading and resizing checks: persistent Undo, 24 route/theme/viewport combinations with WCAG text spacing, 320 CSS-pixel reflow, and 200% text resizing with table-header clipping assertions. Wide data tables scroll inside labeled keyboard-focusable regions.
- 127 unit tests pass. Dependency audit reports zero vulnerabilities.
- Additional regression checks pass for outside-click dismissal, bulk updates/Undo and green branding across primary routes in both themes.

Automated results are **not a WCAG conformance certificate**. The scanner still marks content requiring human judgment, including some contrast checks, symbolic controls and ARIA relationships. Screen-reader output, reading order and complete third-party processes must be checked manually. These checks cover current website UI, not future signup, checkout, cloud-sync or Android flows.

Evidence: [final automated results](accessibility-final.json), [initial automated results](accessibility-baseline.json), [200% text resize screenshot](text-resize-200.png), [audit runner](../scripts/accessibility-audit.mjs), [interaction checks](../scripts/accessibility-interactions.mjs).

## Fixed findings

| ID | Issue and user impact | Resolution | Relevant WCAG criteria |
| --- | --- | --- | --- |
| F01 | Sidebar and search accessible names did not contain their visible labels, interfering with voice control. | Aligned workspace, plans, profile and search names with visible text. | 2.5.3, 4.1.2 |
| F02 | Chat title and saved-receipt names differed from visible text. | Included the conversation name and visible saved state in their accessible names. | 2.5.3, 4.1.2 |
| F03 | Skip navigation changed the hash used by the application router. | Focuses the current workspace without changing its route. | 2.4.1, 2.4.3 |
| F04 | A bare C shortcut could trigger while using speech input or assistive technology. | Create-task shortcut now requires Alt+Shift+C; palette instructions updated. | 2.1.4 |
| F05 | Tab could escape the native dialog into browser chrome in the tested browser. | Added explicit focus wrapping at the active dialog boundary; Escape and outside click still work. | 2.1.1, 2.4.3 |
| F06 | Closing a dialog after its opener was replaced could leave focus on the body. | Falls back to the workspace when the native return target no longer exists. | 2.4.3 |
| F07 | Invalid controls lacked persistent field-linked error descriptions. | Adds validation text, aria-invalid and aria-describedby, clearing errors after correction. | 3.3.1, 3.3.2, 3.3.3 |
| F08 | Pale borders were insufficient as the identifying boundary of some form controls. | Added shared high-contrast control borders in both themes. | 1.4.11 |
| F09 | Composite search fields could have inconsistent keyboard focus styling. | Retains one strong outer focus ring; suppresses the redundant inner input ring. | 2.4.7 |
| F10 | Background gradients made text contrast unpredictable and difficult to verify. | Uses solid content surfaces and removes gradients behind key text; floating chrome retains restrained translucency. | 1.4.3 |
| F11 | Reduced-motion mode still faded entire screens and dialogs. | Removes entry fades under reduced motion and uses instant comment-panel scrolling. | Supports user motion preferences; 2.2.2 where applicable |
| F12 | Undo actions expired after 6.5 seconds. | Actionable Undo notifications persist until dismissed, used or replaced by a later notification. | 2.2.1 |
| F13 | An invisible expired toast could retain keyboard-focusable buttons. | Hidden notifications are not visible or keyboard reachable; persistent ones have an explicit dismiss control. | 2.4.3, 2.4.7 |
| F14 | Wide task and chart tables were not explicit keyboard scroll targets. | Adds named, focusable scrolling regions. | 2.1.1, 1.4.10 |
| F15 | Formatting toolbar lacked consistent arrow-key movement. | Adds Left/Right/Home/End navigation without intercepting native select or text-editing keys. | 2.1.1 |
| F16 | Fixed table dimensions overlapped headers and controls with 200% enlarged text. | Relative table/column widths and flexible control heights expand with text. | 1.4.4 |
| F17 | Dense controls and headings needed safer wrapping with custom text spacing. | Allows wrapped actions, bounded sheets and wrapping project names; tested at 320/640/1280 widths. | 1.4.10, 1.4.12 |
| F18 | Mobile bulk actions could occupy too much of the viewport. | Bounded the floating bar and made its content scrollable above bottom navigation. | 1.4.10, 2.1.1 |
| F19 | Sticky billing controls consumed narrow-screen reading space. | Billing selector stays in normal flow on small screens. | 1.4.10 |
| F20 | Guests saw Chats in the desktop sidebar but not mobile navigation. | Both show Chats; the same account gate applies. | 3.2.3 |
| F21 | Some completed-sprint tasks still exposed mutable controls or could move through alternate entry points. | Disabled selection/status/assignment controls, protected form saves and movement, and retained read-only task details. | Product/history consistency |
| F22 | Task deletion lacked an owner check in the website. | Hides task deletion for another local owner and checks ownership before deleting. This is a local safeguard, not authenticated server authorization. | Product/data safeguards |
| F23 | Comment empty-state instructions referred to a toolbar button that no longer exists. | Instructions now describe the selection + button and keyboard shortcut. | 3.3.2 |
| F24 | Inactive account tabs referenced panels absent from the DOM. | aria-controls now points only to the mounted panel. | 4.1.2 |
| F25 | Changing disabled state could briefly fade an enabled control below readable contrast. | Disabled controls use explicit colors instead of opacity fading. | 1.4.3 |

### Checked color pairs

| Pair | Ratio |
| --- | --- |
| Olive primary #425b14 with white text | 7.67:1 |
| Lime primary #c9eb84 with dark text #243207 | 10.23:1 |
| Muted text #535c69 on light background #f8f9fb | 6.43:1 |
| Muted text #c2c3c8 on dark surface #1b1c1f | 9.68:1 |
| Light control border #737d89 against white | 4.18:1 |
| Dark control border #8c8f97 against #1b1c1f | 5.27:1 |

These are specified color-pair calculations. They do not certify every user-supplied image, imported document or translucent overlap. WCAG AA requires 4.5:1 for normal text and 3:1 for qualifying large text and required non-text UI boundaries. See the [W3C WCAG 2.1 recommendation](https://www.w3.org/TR/WCAG21/).

## Remaining product and UX findings

P0 means a release blocker for the advertised online product. P1 is important to complete before broad use. P2 is a worthwhile usability improvement.

| ID | Priority | Finding | Required improvement |
| --- | --- | --- | --- |
| O01 | P0 | Free account creation is a disabled website flow, despite the visible Create account action. | Implement email/Google registration, verification, unique immutable usernames, recovery and accessible error handling. |
| O02 | P0 | Website data and photos remain in browser storage, not under a verified account. Clearing storage loses them. | Add verified guest migration, account-owned storage, cross-device sync, conflict handling and recovery. |
| O03 | P0 | Paid-plan review works, but real checkout/activation is disabled. | Connect verified accounts, Stripe configuration and webhook fulfillment; exercise accessible successful, canceled and failed checkout processes. |
| O04 | P0 | Project chats/DMs are gated and are not live multiuser messaging. | Connect membership-authorized messaging; make queued, offline, failed and delivered states explicit. |
| O05 | P0 | Owner checks are local display-name safeguards, not secure authorization. | Enforce project roles and deletion permissions with authenticated user IDs and backend rules. |
| O06 | P1 | The web vault remains an explanatory placeholder. | Build actual encrypted vault access, MFA enrollment and step-up, device trust, secure reveal/copy/export and audit flows. Do not imply zero compromise risk. |
| O07 | P1 | Invitations can be represented as pending, but delivery and acceptance are not connected. | Add email delivery, secure expiring single-use joins, app links, membership acceptance, resend and revoke states. |
| O08 | P1 | Remote read receipts, forwarding, pinning and unsending cannot be verified in a local preview. | Make these server-backed with authorization and delivery evidence; retain local-only labels until then. |
| O09 | P1 | Website project/note/folder management does not expose the full Android delete/share/invite workflow. | Add owner-aware project deletion with exact-name confirmation, clear note/folder actions and reversible local operations. |
| O10 | P1 | There is no complete local workspace backup/restore flow. | Add a reviewed export and restore process with versioning, validation, quota reporting and conflict choices. |
| O11 | P1 | Imports do not cover all original source goals; DOCX/HTML become plain text. | Clearly preview conversion losses and unsupported types; add requested source adapters and round-trip formatting/comments where feasible. |
| O12 | P1 | Google Drive transfer requires external OAuth/Picker configuration and does not automatically sync the workspace. | Configure allowed origins, test consent/access denial/token expiry and complete import/export with a real test account. |
| O13 | P1 | Multi-tab edits and future concurrent users need conflict-safe record persistence. Current local saves serialize the workspace together. | Add versioned storage-change handling, per-record conflict recovery and server concurrency tests before advertising collaboration. |
| O14 | P1 | Author and owner identity are display-name based in local records. | Preserve stable authenticated user IDs alongside display names/photos and a trusted activity history. |
| O15 | P2 | Notes use a body excerpt as their list label, which can be ambiguous for similar opening lines. | Add consistent author, project, modified time and snippet metadata without reintroducing mandatory titles. |
| O16 | P2 | Sort choices are transient and there is no explicit Restore manual order control. | Persist view preferences separately and expose a clear sort reset; avoid implying that visual sort changes saved drag order. |
| O17 | P2 | Small text and many historical CSS overrides make density and component appearance harder to maintain. | Consolidate duplicated rules into shared components/tokens and prefer relative typography; keep the requested compact density. |
| O18 | P2 | System light/dark matching is not a first-class account preference. | Add System as an explicit appearance option with a clear override. |
| O19 | P2 | Attachment handling, mentions and richer message composition are absent from the current plain-text composer. | Add these only after account/member authorization and real storage/delivery are available. |
| O20 | P1 | Native Android accessibility and app/site feature parity are not validated by this website pass. | Audit the installed APK with TalkBack, Switch Access, large fonts, display scaling, rotation and real biometric/MFA/upgrade flows. |

## Manual accessibility release checks

1. NVDA with Chrome/Firefox: headings, landmarks, names, table headers, sort announcements, live notifications and full keyboard reading/editing order.
2. VoiceOver with Safari and TalkBack with Chrome: virtual-cursor navigation, touch exploration, selected-text comments, dialogs, native selects and bottom navigation.
3. Windows High Contrast and forced colors: required boundaries, selected states, charts and focus indicators. The automated harness checks that plans remain operable in forced colors; visual inspection still matters.
4. Actual browser zoom at 200% and 400% on supported browsers, landscape phones, virtual keyboards and increased OS font sizes. The harness simulates narrow CSS viewports and enlarged text; it is not every device/browser combination.
5. Human evaluation of charts and symbolic icons: distinguish series without color alone and confirm that visible summaries/data tables convey equivalent information.
6. Google consent/Picker and Stripe checkout: complete external processes with assistive technology once configured. Current local scans cannot establish their complete-process conformance.
7. User-generated content: meaningful headings, descriptive links, image alternatives and language changes need authoring guidance and future tools. Application chrome cannot automatically guarantee accessible imported content.
8. Re-run the audit after signup, migration, checkout or collaboration is enabled. Do not describe inaccessible or unavailable future flows as certified.

## Reproduction

Run the local server, then use:

```text
npm test
npm run audit:a11y
npm run test:a11y
npm audit
```

The browser checks use installed Chrome on Windows by default. Set CHROME_PATH on other machines; AUDIT_URL selects a different origin and AUDIT_PHASE names the JSON report. No real personal workspace, payment method or account credentials are used by the test fixtures.
