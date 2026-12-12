# NOX Archive calendar

Web and Android 0.3.24 have matching calendar import, export and subscription controls. Both retain project navigation, show a NOX month view and selected-day agenda, and use account task due dates and sprint schedules.

## Import and export

Use Calendar → Import / Import .ics. Export an `.ics` file from Google Calendar, Outlook, Apple Calendar or another compatible app. Review supported events and dated to-dos before saving. New records become unassigned backlog tasks with no invented story-point estimates. Plan import-byte limits apply; a batch supports 500 items. Recurring series, cancelled items, missing UIDs, invalid dates and unsupported records are explicitly reported and skipped. This version does not expand recurring series.

An external UID links repeated imports. Reimport updates title, description and due date only when the previous imported content has not been locally edited. Workflow, estimates, assignee, comments and sprint assignment stay intact. Local edits and completed-sprint records are protected. Importing a NOX export back into its source project does not duplicate its own tasks/sprints. Original supported time properties remain attached to imported tasks for file export; the NOX task UI schedules their civil due date, rather than providing a full meeting editor.

Export creates an RFC 5545 calendar with stable UIDs, escaped content, UTF-8 line folding, all-day due tasks and exclusive sprint end dates. It excludes notes, chat messages, secrets, attachments and team details. A downloaded file is a snapshot, not an ongoing subscription.

## Private subscriptions: Google, Outlook, Apple and other apps

Calendar → Calendar sync offers all four provider choices with their respective subscription instructions. It publishes a read-only private HTTPS `.ics` link. Provider OAuth is not needed for URL subscriptions. A verified NOX account is required to manage a feed. Anyone holding the URL can read its published task titles/descriptions and sprint dates; treat it as a private sharing link. Use Revoke link to stop future access. Copies already downloaded by another app cannot be remotely erased.

The Node server verifies the Firebase ID token with Google's identity service, binds each feed to that verified user plus project ID, stores no Firebase tokens, and serializes publication/revocation. Feed files live outside the static root under ignored `.tooling/calendar-feeds`. URLs use 256-bit random tokens. Reads expose only calendar content and support ETag revalidation. Keep this directory private and backed up; moving the server without its feed files invalidates existing subscriptions. This is a local-server implementation, not a deployed managed calendar service.

A stable public HTTPS hostname is required. Localhost is not reachable from Google, Outlook or iCloud. Temporary tunnels stop working when their hostname/session changes, so a permanent hostname is needed for durable subscriptions. Web blocks link activation on plain localhost, while file import/export remains available.

Configured web clients publish changed calendar payloads while open/visible/online. Android publishes while its authenticated workspace is running, retries interrupted publication, and requires explicit device-local approval of the trusted HTTPS website origin before sending account authorization. The approved origin itself is not inherited from imported/synced data. Endpoint preferences and external event metadata round-trip through the account workspace, but device consent does not. Other calendar apps decide how often to fetch the feed; updates are not instant. Edits in an external calendar do not flow back automatically: reimport an updated `.ics` file. This is outgoing read-only subscription sync, not two-way CalDAV or provider OAuth sync.

## Verification boundaries

Unit tests exercise file escaping/folding, dates, duplicate prevention, protected edits, ownership isolation, durable restart, conditional fetch and revocation. Browser checks exercise provider controls, reviewed upload, idempotent import and downloaded ICS in light/dark at phone/desktop widths with automated WCAG checks. Android unit tests cover the portable parser/exporter/transaction rules. No connected Android device or live Google/Outlook/iCloud subscription refresh has been verified in this run.
