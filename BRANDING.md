# NOX Archive

**A clear place for the work ahead.**

A product by **The NOX Projects**. Product name: NOX Archive; conversational shorthand: NOX.

The identity (brand kit v1.0, `brand-kit/`) pairs a document-and-board mark whose chat bubble carries the letter n with a lowercase "ox archive" wordmark. Tagline: **A clear place for the work ahead.** Voice: plain, calm, direct. Follow `brand-kit/guidelines/NOX-Archive-Brand-Guidelines.html` for logo use.

## Shared color tokens

Source of truth: `brand-kit/tokens/nox-tokens.css` and `palette.json` (copied to `web/dist/brand/nox-tokens.css`, `res/values/colors.xml` and `Design.kt`).

| Role | Light | Dark |
| --- | --- | --- |
| Accent / primary | Forest `#203E2C` | Sage `#B6D8A8` |
| Accent surface | `#E4ECDF` | `#232A25` |
| Background | Mist `#F5F7F4` | Green-black `#121513` (Night Forest `#142A1D` stays the splash colour) |
| Card surface | White | Charcoal `#1A1E1B` |
| Primary text | Ink `#202923` | Mist `#F5F7F4` |
| Secondary text | `#4A574E` (darker than Stone for contrast, 7:1) | `#D0E0C8` |

Leaf `#6FA35F` is for large graphics only and Lantern `#E6C36A` is a sparing accent (under 2%). Fonts: system sans for UI and body; Ahsing and MoonTime are reserved for the logo and one accent word and are not bundled until their licences are confirmed.

Web tokens live in `web/dist/brand-theme.css`; identity-specific layout lives in `web/dist/nox-identity.css`. Android tokens live in `core/design/Design.kt` and `res/values*/colors.xml`. Web logos are in `web/dist/brand/`, Android launcher art in `res/drawable/nox_mark.xml` (adaptive foreground) and `res/drawable-nodpi/ic_launcher_monochrome.png`, and Play listing art in `store-listing/`.

## Upgrade compatibility

The Android application ID is `ca.noxarchive`; the code namespace stays `com.tldr.workspace`. Firebase project identifiers, deep links, signatures, account ownership, serialized workspace formats and encrypted vault envelopes stay compatible. Browser storage keys, event names and Stripe metadata retain their legacy internal identifiers intentionally so existing accounts and local data continue to work.

Build `app` to produce version **0.3.21**, version code **33**. The website download metadata and staged APK must be updated together, including byte length and SHA-256. Never relabel an older APK as a new build.

Public Firebase-hosted return pages in `hosting/` are updated in source. Updating the live hosted pages and OAuth/email sender branding is a separate deployment step.
