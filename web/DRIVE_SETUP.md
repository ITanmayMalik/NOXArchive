# Google Drive connection

NOX Archive uses Google Identity Services and Google Picker with the recommended per-file `drive.file` permission. Access tokens stay in memory, not localStorage, files or the Node server. Reloading requires reconnecting; this is a manual import/export connection rather than background workspace synchronization.

The local server reads the existing **web** OAuth client, project number and public browser API key from the ignored `app/google-services.json` when available. To use a separate web key or OAuth client, start it with `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_API_KEY` and `GOOGLE_DRIVE_APP_ID` environment variables. Client IDs and browser API keys are public identifiers; never provide a client secret or service-account key. Only these three identifiers are exposed at `/api/drive-config`.

Before live consent works, the Google Cloud project administrator must:

1. Enable **Google Drive API** and **Google Picker API** in the same Cloud project.
2. Configure the OAuth consent screen and its test audience or publishing status.
3. Add the actual origin used by the site to the web OAuth client's authorized JavaScript origins. For this preview, configure `http://127.0.0.1:4173` and/or `http://localhost:4173`, and visit that exact origin. Google may require a localhost origin for your client configuration; use the configured localhost URL in that case.
4. Use a browser API key allowed to call Google Picker, with website restrictions covering the local origin and `https://docs.google.com/*` as required by Picker. An Android-restricted Firebase API key will not work as a Picker browser key; set `GOOGLE_DRIVE_API_KEY` to a properly restricted browser key instead.

Open **Account settings → Connections → Connect Google Drive**, complete Google's account/consent window, then choose **Import from Drive**. The native Google picker grants access to the selected files. Google Docs become plain text; Google Sheets export their first sheet as CSV and must have the task CSV headers. TXT, Markdown, HTML, DOCX and CSV use the existing bounded import parser. Review destination and any partial failures before importing.

Export a saved note as a new `.txt` file or a project's task list as `.csv`. The UI previews the filename. Exports reserve a Drive file ID and create a new copy; they never overwrite an existing document and have no automatic retry. After an interrupted upload, check My Drive before sending another copy. Rich formatting, note comments, photos and vault secrets are not exported by this feature.

**Disconnect** clears the local token immediately and asks Google to revoke the grant. If revocation cannot be confirmed, the UI explains how to remove it from the Google account's third-party connections. Disconnecting and token expiration never delete already imported or exported files.

The integration code is tested with mocked Google SDK/API responses. Real account consent, OAuth origin configuration, API enablement and the production key restrictions must be verified against the Google Cloud project; automated tests do not constitute a live Google account connection.

Official references: [Google token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model), [per-file Drive permissions](https://developers.google.com/workspace/drive/api/guides/api-specific-auth), [Picker setup](https://developers.google.com/workspace/drive/picker/guides/web-picker), [Drive export](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/export).
