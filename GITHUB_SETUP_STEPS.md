# GitHub setup steps (do this once, later)

NOX only reads from GitHub. You register NOX with GitHub once; each user then connects their own account and chooses which repositories to allow. Takes about 10 minutes.

## Part 1: Register NOX with GitHub

1. Sign in to github.com with the account that should own the app (your personal account, or an organisation you use for NOX).
2. Open https://github.com/settings/apps/new (for an organisation: Organisation Settings > Developer settings > GitHub Apps > New GitHub App).
3. Fill in the form:

| Field | Value |
|---|---|
| GitHub App name | `NOX Archive` (must be unique on GitHub; add a word if it is taken) |
| Homepage URL | `https://nox-archive-two.vercel.app` |
| Callback URL | `https://nox-archive-two.vercel.app/api/github/callback` |
| Expire user authorization tokens | tick |
| Request user authorization (OAuth) during installation | tick |
| Setup URL | `https://nox-archive-two.vercel.app/api/github/setup` |
| Redirect on update | tick |
| Webhook > Active | untick for now (live updates come later) |

4. Repository permissions: set only these, leave everything else "No access".
   - Contents: Read-only
   - Pull requests: Read-only
   - Issues: Read-only
   - Checks: Read-only (shows whether pull request checks pass)
   - Metadata: Read-only (set automatically)
5. Leave Account permissions and Organization permissions empty.
6. "Where can this GitHub App be installed?": **Any account**.
7. Click **Create GitHub App**.

## Part 2: Collect the keys (on the new app's settings page)

8. Copy the **App ID** (number at the top).
9. Copy the **Client ID** (starts with `Iv`).
10. Click **Generate a new client secret** and copy it immediately (shown once).
11. Under **Private keys** click **Generate a private key**. A `.pem` file downloads. Keep it private.
12. Copy the **App slug**: the lowercase name in `github.com/apps/<slug>`.

## Part 3: Add the keys to Vercel

13. Open https://vercel.com > project **nox-archive** > Settings > Environment Variables.
14. Add each as **Production** and tick **Sensitive** for the secrets:

| Name | Value |
|---|---|
| `GITHUB_APP_ID` | the App ID |
| `GITHUB_APP_SLUG` | the slug |
| `GITHUB_CLIENT_ID` | the Client ID |
| `GITHUB_CLIENT_SECRET` | the client secret |
| `GITHUB_APP_PRIVATE_KEY` | the whole text of the `.pem` file, including the BEGIN and END lines |
| `SESSION_SECRET` | any random string of 40+ characters (a password manager can generate one) |

15. Save. Never paste these into chat, a file in the repo, or an email.

## Part 4: Tell Claude "done"

Claude then writes the server files, connects them to the Development tab, deploys, and you click through GitHub's approval page once to test.

## If the website address changes later

Edit only the Homepage, Callback and Setup URLs on the app's GitHub settings page. No code changes needed.
