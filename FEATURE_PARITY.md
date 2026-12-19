- Version history (web documents and sheets): none for guests, the last 3 versions on Free, up to 10 versions for up to 7 weeks on paid plans. Android has no version history screen.
- Text colour, highlight, strikethrough, indent and line spacing in documents, and the colour wheel in sheets, are web-only. Android shows documents as plain text.
- Web sheets shared with a project can be edited by several members at once, with their selections shown. Android does not join: it shows a shared sheet read-only (in the source; needs a new APK release). The released app can still edit its local copy, which the website then keeps as a separate copy.
# Web and Android feature parity

Both clients must provide the same user-facing capabilities and account limits. Native controls may differ. Drag and drop is optional on Android; selecting files and moving tasks through controls must remain available. A feature is not complete solely because its data survives a round trip.

## Delivered in Android 0.3.23

| Capability | Web | Android |
| --- | --- | --- |
| Personal documents without a project | Docs library | Docs library; same synced personal-document record |
| Project calendar | Month grid, day agenda, due-date task creation | Month grid, day agenda, native date picker and dated task creation |
| Device import | File chooser and drop zone | Android Files chooser |
| Google Drive import | Existing connected Drive picker | Installed, signed-in Drive document provider in Android Files |
| OneDrive import | Synced OneDrive files through OS file chooser | Installed, signed-in OneDrive document provider in Android Files |
| Import review | Destination, validation, progress and failures | Destination, validation, progress and failures |
| Task CSV import | Bounded parsing, status and story points | Bounded parsing, status and story points; unknown assignees stay unassigned |
| Import Undo | Imported records only | Imported records only; changed records block reversal |
| Calendar sync | Writes native task due field | Reads/writes the same field |

Cloud-provider file access still depends on provider installation/sign-in on Android. Direct Microsoft OAuth browsing is not configured on web. Imported Word/HTML content becomes text on Android; full rich-format fidelity is not promised.

## Calendar interoperability in 0.3.24

Both clients offer NOX-themed calendars, reviewed `.ics` import, file export and provider-independent private subscription links with Google, Outlook, Apple and Other instructions. Subscriptions require the hosted Node server on a stable public HTTPS hostname, a verified account, and an open configured client to publish changes. External apps fetch on their own schedule. This is outgoing read-only sync; incoming changes use reviewed reimport. Recurring series are reported and skipped. See [web/CALENDAR.md](web/CALENDAR.md).

## UI/UX production pass

| Capability | Web | Android |
| --- | --- | --- |
| Terminology | "Work item" everywhere | "Work item" in all visible text; stored activity strings keep their original wording for compatibility |
| Project management | Owner settings: name, description, icon, color, exact-name delete; members are told to ask the owner | Owner rename (long-press a project) and exact-name delete; icon, color and description are web-only fields today |
| Unlimited Solo | Every feature, no member cap | Same entitlement through the shared plan grant |
| Open a project | Lands on Summary | Lands on Notes (native tab order differs) |
| Responsive audit | 320, 375, 768, 1024, 1440 and 1920 px, light and dark, no horizontal overflow or console errors | Not covered by this pass |

## Plan limits and onboarding

Android plan limits now match the website catalogue: guest 1 project, Free 5 projects and 5 people, Premium 15 and 15, Business and Solo unlimited projects with 50 people, and the same note, upload and storage sizes. Android username rules match the web: 4 to 24 characters, capitals saved as lowercase, reserved and abusive names refused. Android onboarding is three steps (username, appearance, tips); date of birth, display name and survey steps are web-only until Android has somewhere to store them.

## Remaining parity gaps

These are implementation gaps, not platform exemptions:

- Android guest mode and explicit guest-to-account migration are not equivalent to web's local guest experience.
- The website has the richer plan comparison and Business seat calculator. Purchased seat assignment/removal and paid access fulfillment remain incomplete; checkout stays disabled.
- Android now has username invitations, standalone groups and global DMs in the Chats tab (Message by username, New group, and an Invitations card with Accept, Decline and Cancel), writing the same records as the website. It is in the source only: it needs a new APK release, and it has not been tried on a device or against the live Firestore rules. Group info does not yet offer inviting more people after creation, and Android uses the paid-plan check for every part of it (the website lets Free accounts accept invitations).
- Web has global Starred, notifications and invitation mailbox controls; native needs equivalent access and state behavior.
- Web task tables expose sorting, multi-selection and bulk edits; native planning controls need equivalent actions without requiring drag and drop.
- Native and web document formatting controls differ. Rich HTML is preserved opaquely until native text changes; matching all formatting/edit operations requires a shared document model.
- Native documents need the same cross-project/personal move actions as web.
- Android supports biometric vault unlock and biometric-confirmed plaintext export. Web plaintext export stays disabled until equivalent real device verification is implemented.
- Android currently center-crops profile images; the website's adjustable crop controls need a native equivalent.
- Match note-size enforcement on every edit, not only file import, and verify quota behavior on both clients after downgrades.
- Web voice typing shows words while they are spoken and runs until Stop; Android dictation has not had the same pass.
- Web document and sheet editors tuck navigation away by default; Android editors are unchanged.
- Web sheets have multiple tabs and column filters. Web formulas can read other tabs (Name!A1); Android leaves those references untouched but shows an error for them. Android shows only the first tab and every row; it keeps the other tabs and the filter when it saves, but does not move the filter when rows or columns change.
- Web sheets import and export Excel (.xlsx) files and print or save as PDF. Android has neither.
- Android sheets show and edit tabs, filter a column, and draw, add and remove charts (in the source; needs a new APK release). Formulas that point at another tab still work only on the web.
- Web sheets also have dropdowns, checkboxes, conditional colours, frozen panes, hidden rows and columns, wrapped and merged cells, comments, named ranges, remove duplicates, split to columns, FILTER/UNIQUE/SORT/PIVOT/TEXT, more number formats and date filling. Android keeps these settings and moves them with their rows and columns, but does not draw colour rules, dropdowns, checkboxes, merged or wrapped cells or comments, and shows an error for the new functions.
- Web sheets have charts, formula suggestions, about 150 functions, fill, find and replace, and extra cell styles. Android keeps charts and styles when it saves but does not show them, computes only the basic functions, and does not move charts or web-only styles when rows or columns change.

## Verification

- Web: 170 unit tests, plus eight import/calendar browser accessibility states across phone/desktop and light/dark. File upload, drop, destination selection, due-date creation, persistence and keyboard date navigation are exercised.
- Android: Kotlin compilation, unit tests and Android lint are run for this change. No connected device is available, so physical-device, TalkBack and in-place APK upgrade behavior are not verified by this run.
- Sync adapter tests verify due-date round trips and preservation of opaque native fields. These tests do not establish end-to-end parity of all UI flows.
- Firestore policy changes are local source changes until explicitly deployed. The rules for editing sheets together were deployed to the live project on 2026-12-16.

For every feature change, update both clients, add meaningful compatibility tests, and update this list. Do not present unimplemented parity as shipped.
