# UAOS Music site v1 (aeplatform.app)
- Language registry: `site-v1/i18n/languages.json` (40 locales: Tier A = `ar`, `en`, `de`; Tier B = 37 locales with visible machine-translation footer note; schema supports Tier C up to 100).
- Preview build (keeps `noindex` and `Disallow: /`, no `sitemap.xml`): `node site-v1/build.mjs` → `site-v1/out/`.
- Production build (removes `noindex`, emits `robots.txt` + `sitemap.xml`, keeps CSP): `node site-v1/build.mjs --prod` → `site-v1/out/`.
- Download page links the trial installer to the public GitHub Release (`https://github.com/aeplatform-app/uaos-music-downloads/releases/tag/v1.0.8-trial`).
- Buy button gating: hidden (shows localized "Coming soon" / «قريبًا») unless BOTH `PADDLE_LIVE=true` and a valid `https://*.paddle.com/...` `PADDLE_CHECKOUT_URL` are set at build time.
- Legal gate check: `node site-v1/build.mjs --check-legal` (blocks deployment while any `site-v1/legal/de/*.html` contains `[OWNER`).
- Test: `node --test site-v1/site.test.mjs`.
- Deploy prep: root `netlify.toml` targets `site-v1/out` with 301 redirect `aeplatform.online` → `aeplatform.app`; `public/` and `main` preserve the coming-soon fallback.
- Open before launch (owner): fill `OWNER_LEGAL_FIELDS.md` to clear `[OWNER` placeholders in `legal/de/*.html`, Paddle checkout link (buy button stays disabled), signed Windows installer link (download stays disabled).
