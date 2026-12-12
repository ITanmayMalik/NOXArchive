# GitHub integration plan

Goal: a user connects GitHub, grants access to specific repositories only, links one repository to a project, and sees it under that project's **Development** tab: pull requests, issues, branches, commits, and a left-to-right commit graph (who pushed where, pushes to `main`) that grows as people commit.

## 1. Approach: a GitHub App (not an OAuth App)

A GitHub App is the only option that lets the user pick *specific repositories* during install, and it uses short-lived tokens and fine-grained, read-only permissions.

**Permissions (all read-only):** Metadata, Contents, Pull requests, Issues. Add Webhooks for `push`, `pull_request`, `issues`, `create`, `delete` later (phase 4) so the graph updates live.

**Why a server is required:** the app's private key / client secret must never reach the browser, and GitHub's token endpoints do not allow browser CORS. So a tiny server-side piece is needed. The web app is already deployed on Vercel, so the cheapest fit is Vercel serverless functions in the same deployment (`/api/github/*`). No existing backend would be touched (Firebase auth/payments stay as they are).

## 2. What you (the owner) must do once

1. Register a GitHub App (GitHub > Settings > Developer settings > GitHub Apps > New).
   - Callback URL: `https://nox-archive-two.vercel.app/api/github/callback`
   - Setup URL (after install): `https://nox-archive-two.vercel.app/api/github/setup`, "Redirect on update" on.
   - Webhook URL (phase 4): `https://nox-archive-two.vercel.app/api/github/webhook` plus a webhook secret.
   - Permissions as above; "Request user authorization (OAuth) during installation" on; "Expire user authorization tokens" on.
2. Generate a private key (`.pem`), note the App ID, Client ID and Client secret.
3. Add these as Vercel environment variables (never in the repo): `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_WEBHOOK_SECRET`, `SESSION_SECRET`.

I never see or handle those secrets; I only reference the variable names.

## 3. Server (Vercel functions, `web/api/github/`)

| Route | Purpose |
|---|---|
| `GET /api/github/connect` | Redirects to the GitHub App install page (user chooses repositories). Sets a signed `state` cookie. |
| `GET /api/github/callback` | Verifies `state`, exchanges the `code`, stores the connection, redirects back to the app. |
| `GET /api/github/repos` | Lists repositories the installation can access (for the picker). |
| `GET /api/github/repo/:owner/:name/{pulls,issues,branches,commits,graph}` | Proxies read-only data with the installation token (server-minted, ~1 hour, cached). |
| `POST /api/github/disconnect` | Removes the link. |
| `POST /api/github/webhook` (phase 4) | Verifies HMAC, stores/fans out events. |

- The browser only ever holds an httpOnly, signed session cookie. Tokens stay server-side.
- Link between a NOX project and a repository is stored with the project (`project.github = { installationId, owner, repo }`). The server re-checks on each call that the signed-in NOX account owns that project and that the installation can still see the repo.
- Rate limits: per-installation ETag caching, 30–60 s response cache, pagination caps (e.g. 100 commits per page, 300 for the graph).
- Linking requires the signed-in account (Firebase ID token verified on the function); guests see a "Sign in to connect GitHub" prompt.

## 4. Web UI

- **Connections** (new settings section / page): "Connect GitHub" button, connected account, installed repositories, Disconnect.
- **Project settings > Workspace tab**: "Repository" row with a picker of the repositories the user allowed, Link / Unlink (owner only).
- **Development tab** gets sub-tabs next to the existing links: **Pull requests** (open/closed/merged, author, checks status), **Issues** (open/closed, labels, assignee), **Branches** (default marked, ahead/behind, last commit), **Commits** (author, message, time, link out), **Graph**.
- Empty states: not connected, no repository linked, repository has no commits, GitHub unavailable (with retry).

### Commit graph ("git tree")

- Horizontal timeline, oldest on the left, newest on the right, one horizontal lane per branch, `main` as the top lane, merge commits drawn as curves joining lanes.
- Each commit is a dot coloured by author (avatar on hover/tap with message, sha, time); pushes directly to `main` are highlighted so direct pushes stand out from merged PRs.
- Scroll/drag horizontally to pan; "Jump to latest"; zoom steps (day / week / all). Virtualised rendering (canvas or SVG with windowing) so long histories stay smooth.
- Grows live: phase 1 polls every 60 s while the tab is open; phase 4 uses webhooks plus a lightweight stream.
- Accessible: a text list view equivalent of the graph, keyboard navigation, reduced-motion respects.

## 5. Android

Phase 5, optional: same data via the same `/api` routes, opened in a read-only Development screen. Not required for the web feature.

## 6. Security and privacy

- Read-only permissions; no write scopes requested.
- Tokens never in localStorage, URLs, logs, or the client; `state` + PKCE-style nonce on the install flow.
- Webhook payloads verified with HMAC and replay-protected.
- Only metadata the user already allows is read; disconnect deletes stored installation links; document this in the privacy policy page (legal pages are generated by `web/scripts/build-legal.mjs`).
- Does not touch the existing payment or login backends.

## 7. Phases

1. **Server + connect flow** (needs your GitHub App and Vercel env vars): connect, repo list, link/unlink, session cookie.
2. **Development tab data views**: PRs, issues, branches, commits, with caching and empty/error states.
3. **Commit graph**: layout algorithm (lane assignment), horizontal timeline, pan/zoom, list fallback, author colours, `main` push highlighting.
4. **Live updates**: webhooks and incremental graph growth.
5. **Android** read-only screen (optional).

Tests: unit tests for lane assignment and API response shaping, a mocked-GitHub integration test for the server routes, a11y audit extended to the new tab, and the existing suites kept green. The demo workspace gets a bundled sample repository so the Development tab can be shown without a real connection.

## 8. Open questions for the owner

1. Is `nox-archive-two.vercel.app` the permanent address, or will there be a custom domain before registering the GitHub App?
2. Should GitHub linking be allowed on the Free plan, or only Premium/Business?
3. One repository per project, or several?
4. Private repositories supported from day one (default yes, via the install permissions)?
