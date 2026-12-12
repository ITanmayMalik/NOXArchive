# Web and Android account sync

Sign in on the website using the same Firebase account as the Android app. Email/password and Google sign-in use the existing `context-haveitall` project. Existing authenticator factors are verified through Firebase's real TOTP challenge. New verified accounts must claim a unique, permanent username through the same atomic registry as Android.

The header reports Connecting, Syncing, Synced, or Saved here / sync pending. Only a successful server commit followed by a successful local checkpoint save produces Synced. Changes made offline retry on reconnection. Listener-based revision notifications and debounced writes avoid polling.

## Account data and guest isolation

Owned projects, note bodies and selected-text comments/replies, tasks and estimates, sprint assignments/history, attribution, and encrypted vault envelopes use Android's account workspace. Native-only fields, draft conversations and attachment references survive web edits. Photos use Android's canonical profile record and own membership thumbnails. Group chats and DMs use the existing live collections, including sender-only unsend and participant read markers.

Guest data stays in `bulletin.workspace.v1`. Verified users get separate `bulletin.account.<uid>.v1` caches. Sign-in does not upload the guest workspace. Account settings offers an explicit **Import guest workspace** confirmation; it validates plan limits, retains the guest original and keeps existing account records. Signing out restores the guest workspace and clears active editor, vault and conversation drafts. Theme/layout and browser-only profile bio remain local preferences.

These are owner-private workspace snapshots. Signing into another account cannot read them, even when both users belong to a shared project chat. Joining a chat does not copy the owner's private notes. Android's separate shared-work board collections are not part of this private snapshot protocol; their web editing integration remains separate work. Native attachments are preserved in the snapshot and cloud blobs, but a web attachment viewer is not implemented.

## Compatible transport

The authoritative pointer is `contextAccounts/<uid>/workspace/current`, with UUID `revision`, integer `conflicts`, and optional Firestore `Bytes` field `inline`. It contains GZIP-compressed UTF-8 JSON `{projects: [...], displayName: "..."}`. Larger payloads use immutable `blobs/w-<revision>/parts/<index>` documents, 512 KiB per part, with a completed `{bytes, parts}` descriptor. Expansion is bounded to 128 MiB, matching Android. Blob batches stay below Firestore's request-size limit.

Publication checks the expected head inside a transaction. A changed head causes reconciliation and retry. A three-way field/record merge matches Android: distinct edits combine, stable IDs identify records, project/note/task/sprint deletion wins over a competing edit, and vault ciphertext is indivisible. Competing remote versions are retained under `blobs/c-<revision>` before local conflict resolution. The UI marks a preserved conflict rather than silently claiming there was none. A recovery browser for these archives is not implemented.

Web rich HTML lives in a project note extension alongside canonical plain text. Editing that body on Android invalidates stale HTML on web without overwriting the new body. Comment offsets remain UTF-16 offsets into the canonical text. Sprint observations project into Android's daily point-history fields. Unknown native data is retained rather than rebuilding a reduced document from screen fields.

Browser caches currently use localStorage. If browser quota is exhausted, a received checkpoint is not acknowledged and local saves visibly fail; existing cloud data is kept. Large-account offline caching needs an IndexedDB migration. This change does not claim unlimited browser storage or full offline availability for every attachment.

## Chats and vault

Group messages use `contextChatSpaces/<space>/groupMessages`; direct messages use `direct/<sorted-uid-pair>/directMessages`. Roster/link pages respect deployed query limits. Only the visible thread maintains message/presence listeners. A keyed creation barrier waits for actual group creation before the first send. Message UUIDs make ambiguous retries idempotent. Confirmed reads derive from participant presence records; server acknowledgement is not a fabricated delivery receipt. Reactions and message editing are not supported by the native backend protocol yet; local-only flags are not represented as shared mutations.

Vault ciphertext syncs in `project.vault`, preserving Android's cryptographic format. Vault passwords, derived keys and plaintext are not part of sync. Opening requires a verified Premium/Business grant read from owner-readable, client-unwritable `billingAccounts/<uid>`, plus recent Firebase authenticator verification. A second device still needs the vault password. Plaintext export remains disabled pending real device verification. See [VAULT.md](VAULT.md).

## Setup and verification

The website Firebase app is `1:1058417884841:web:235615bceaec96e68b33b8`. Public SDK configuration comes from `/api/firebase-config`; service credentials never enter the website bundle. The official Firebase SDK is pinned and bundled locally with `npm run build:sdk`. The Node-only gRPC transitive dependency is pinned to its patched compatible release; `npm audit` reports no vulnerabilities.

For a replacement tunnel hostname, run `scripts/configure-firebase-web.mjs --cli-root <installed firebase-tools package> --domain <hostname>` using the existing Firebase CLI session. This adds the exact authorized hostname while preserving existing ones. It does not disable App Check or relax workspace ownership rules. Firestore rules also protect username invitations and atomic, recipient-approved membership. Billing client writes remain denied. Stripe checkout fulfillment still requires its existing server configuration.

Run `npm test`, `npm run test:account`, `npm run test:vault`, and `npm run test:a11y`. The isolated browser checks use headless Chrome and do not control the user's browser. Live checks require explicit `LIVE_FIREBASE_TEST=1` and `FIREBASE_CLI_ROOT`, then `npm run test:sync:live`. They create disposable accounts without sending emails, seed an independently gzipped Android-style fixture, exercise separate devices, offline retry and privacy boundaries, and remove test users/documents afterward. Test enrollment secrets and passwords are never logged or saved to artifacts. Physical Android-device testing and an interactive Google consent flow are not claimed by those checks.

## Personal docs and project-independent conversations

Docs → New document creates a personal document without creating a project or using a project slot. Imports default to Personal docs; project assignment is optional for documents and required for imported work items. Canonical account JSON retains these notes, formatting and passage anchors in the reserved `personal-documents` record with `kind: "personal-documents"`. The web project directory excludes this storage bucket. Android 0.3.23 exposes these documents through Docs and excludes the storage record from the project directory and project limits. Older APKs may display it as a project.

Chats → + offers exact permanent-username search and named group creation. Standalone groups use `kind: "group"` chat links and never appear in Projects. Global DMs use a member-protected `kind: "direct"` space plus the existing native direct-message schema. Their chat links are excluded from the web group list. Existing project chats and native per-project DMs retain their paths.

`contextConversationRequests` holds recipient-specific pending requests. Only the sender and recipient can read them. Recipients accept/decline; senders cancel. Acceptance grants memberships and both DM links atomically under Firestore rules. No membership is granted merely by sending an invitation. Requests expire after six days, below the server's seven-day ceiling to tolerate clock skew. `contextDirectConnections/<sorted-uid-pair>` prevents duplicate global connections and retains the current request/chat pointer. Client retries use stable UUIDs. Group request failures report each username separately without rolling back an acknowledged group.

The mailbox displays real incoming/outgoing username requests alongside existing local project-email drafts. These are in-app invitations; no new email provider is implied. Personal notes remain private to their account; this feature does not introduce standalone shared-document editing.

Run `node scripts/social-rules-check.mjs` under the Firestore emulator using `firebase-emulator.json` (copy the current root rules to `.tooling/firestore.rules` first). `node scripts/social-live-check.mjs` uses the same explicit live-test environment as the sync test, exercises disposable accounts across separate browser sessions, checks the new light/dark dialogs with axe, and removes its own records afterward.
