Apply the new NOX Archive brand identity to this project (app and website).

Brand kit location: C:\Users\Tan\Downloads\nox-archive-logo\brand-kit (copy it into the repo, e.g. as brand-kit/, if this session cannot reach that path). Read guidelines/NOX-Archive-Brand-Guidelines.html first and follow it.

Colours (also in tokens/nox-tokens.css and tokens/palette.json; import these as the single source of truth):
- Forest #203e2c (primary), Night Forest #142a1d (dark mode background), Sage #b6d8a8 (secondary, text on dark)
- Leaf #6fa35f (large graphics only, never body text), Mist #f5f7f4 (page background), Ink #202923 (body text), Stone #5d6b61 (secondary text), Lantern #e6c36a (sparing accent, under 2%)
- Keep WCAG AA for text. Radii 8 / 16 / 28 px. Flat colours, no gradients or shadows on brand art.

Fonts:
- UI and body: keep the system sans stack.
- Ahsing (display, logo and very large headlines only) and MoonTime (one accent word only, never UI or body). Both are lowercase. Font files are in the Downloads folder; check licences before bundling.

Do:
1. Replace the existing logo, favicon and app icons with the kit files: icons/web/* (favicon.ico, favicon.svg, apple-touch-icon, icon-192/512, maskable-512, site.webmanifest, head-snippet.html), icons/android/* (adaptive foreground, background, monochrome) and the Play icon icons/png/icon-512.png.
2. Use logos/nox-archive-lockup-on-light.svg on light surfaces and nox-archive-lockup-sage.svg on dark ones. Use logos/nox-compact-*.svg for tight headers. Never recolour, stretch, rotate or add effects to the logo.
3. Update the website and app theme (CSS variables, Android colours.xml and themes, Material colour scheme) to the palette above, in light and dark mode.
4. Add the social images from social/ (og-image-1200x630.png for og:image and twitter:image) and set the splash screen to social/splash-1080x1920.png style (centred icon on Night Forest).
5. Use the card pattern from patterns/ only as a subtle background on hero or empty states.
6. Write copy in the brand voice: plain, calm, direct. Tagline: "A clear place for the work ahead."

Rules: don't change app behaviour; keep changes to branding assets, theme and copy; list every file you changed; run the build and tests and report anything that fails; don't commit until I confirm.
