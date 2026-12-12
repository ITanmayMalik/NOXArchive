# Web project vault

Each project has a Vault tab. The implementation supports Dev/Prod groups, key-name search, adding and editing keys, masked values, password-confirmed reveal/copy/delete, atomic `.env` file import, and Android-compatible encrypted single-secret transfer files.

## Access and deployment status

The user's existing policy reserves Vault for Premium/Business and requires account MFA for setup, sharing and new-device access. Website authentication and authenticator challenges now use the real Firebase account. Access requires a server-read Premium/Business grant and recent successful Firebase TOTP sign-in; a browser-storage plan field cannot grant it. Local testing remains disabled. Paid checkout fulfillment still needs its existing Stripe configuration. The project tab offers sign-in / identity verification and plan information.

`npm run test:vault` checks the actual access gate, then enables local testing only through an intercepted module in an isolated Playwright context. It never changes the served entitlement. Testing mode is visibly labeled and does not claim account 2FA, cloud sync or production account authorization. Use disposable test keys in this mode.

Plaintext `.env` export remains disabled until real device verification is connected. A browser password prompt is not a biometric verification substitute. Encrypted transfer downloads are local files, not delivery to teammates.

## Encryption and compatibility

The encrypted `project.vault` field preserves Android's format: version byte 1, a 16-byte salt, a 12-byte nonce, then AES-256-GCM ciphertext and its 128-bit authentication tag, encoded as standard Base64. PBKDF2-HMAC-SHA256 uses 600,000 iterations. Additional authenticated data is UTF-8 `TLDR/1/<project ID>`. Transfer files use `TLDR-VAULT-1:` and the `secret-transfer` scope, with a separately chosen transfer password.

New vaults and transfers use fresh random salts. Each revision uses a fresh nonce. Session keys are non-extractable Web Crypto keys. Only ciphertext is persisted; passwords, decrypted values and derived keys are excluded from workspace state, activity notifications and logs. Key names are decrypted session metadata and are not persisted outside the envelope.

An unlocked session locks on backgrounding, window blur, route/project leave, page exit, two minutes of inactivity, or a changed stored revision. Pending crypto results cannot reopen a locked session. Reveal dialogs clear their text on close and after 15 seconds. Clipboard contents are controlled by the operating system; copying does not promise automatic clipboard erasure.

Atomic persistence publishes changes only after a successful write. Failed saves retain the previous envelope. Cross-tab reconciliation preserves untouched remote ciphertext and rejects conflicting writes or resurrection of a deleted encrypted project.

## Import and recovery boundaries

`.env` import accepts a file, never evaluates variable expressions, reports invalid/duplicate names, and rejects a faulty batch without partial writes. Files are limited to 64 KiB; encrypted vault plaintext has a 1 MiB technical bound and 1,000-record cap. Imported legacy Staging entries map to Dev. Importing a duplicate key/environment requires resolving it rather than silently overwriting it.

Keep the vault password: there is no password recovery. Clearing browser data removes the local vault. Signed-in encrypted envelopes sync with the same account on Android and web. Vault passwords and decrypted values are never synchronized. Secret strings exist temporarily in browser memory; JavaScript cannot guarantee their erasure. Client encryption does not protect an unlocked session from compromised same-origin code, extensions or a compromised device.

## Verification

`npm test` includes the existing Android compatibility fixture, independent Node decryption, wrong-password/scope/tamper rejection, import parsing, session locking, failed-write rollback, edits/deletion, encrypted transfers and cross-tab conflicts. `npm run test:vault` covers the corresponding browser interactions and automated WCAG A/AA checks in both themes at 320, 768 and 1440 pixels. Automated checks do not certify full accessibility conformance or production security.
