// UAOS Music product site v1 (aeplatform.app) — static, no scripts, registry-driven locales (40 locales).
// Preview build (noindex):    node site-v1/build.mjs        → site-v1/out/
// Production build (indexed): node site-v1/build.mjs --prod → site-v1/out/
// Legal gate check:           node site-v1/build.mjs --check-legal
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, 'out');
export const SITE_URL = 'https://aeplatform.app';
export const TRIAL_RELEASE_TAG = 'v1.0.8-trial';
export const TRIAL_RELEASE_URL = `https://github.com/aeplatform-app/uaos-music-downloads/releases/tag/${TRIAL_RELEASE_TAG}`;
export const PAGES = ['index', 'pricing', 'download', 'credits', 'privacy', 'terms', 'imprint', 'refund'];

export function isValidPaddleCheckoutUrl(url) {
  if (typeof url !== 'string' || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    const isPaddleHost = host === 'paddle.com' || host.endsWith('.paddle.com');
    return isPaddleHost && parsed.pathname.length > 1;
  } catch {
    return false;
  }
}

export function resolveBuyConfig(options = {}) {
  const rawLive = options.paddleLive !== undefined ? options.paddleLive : process.env.PADDLE_LIVE;
  const paddleLive = rawLive === true || rawLive === 'true';
  const rawUrl = options.paddleCheckoutUrl !== undefined ? options.paddleCheckoutUrl : (process.env.PADDLE_CHECKOUT_URL || '');
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  const active = paddleLive && isValidPaddleCheckoutUrl(trimmed);
  return { paddleLive, paddleCheckoutUrl: active ? trimmed : '', active };
}
export const LEGAL_PAGES = ['privacy', 'terms', 'imprint', 'refund'];
const LEGAL = new Set(LEGAL_PAGES);
const LEGAL_DE_TITLE = { privacy: 'Datenschutzerklärung', terms: 'Nutzungsbedingungen', imprint: 'Impressum', refund: 'Widerruf und Erstattung' };
const VALID_TIERS = new Set(['A', 'B', 'C']);
const VALID_DIRS = new Set(['ltr', 'rtl']);

// German legal text is authoritative for all locales; drafts are marked [OWNER: ...] and must be completed before publishing.
export function legalHtml(page) { const f = path.join(ROOT, 'legal', 'de', page + '.html'); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; }
const legalTitle = (s, page) => s[page + '_title'] || LEGAL_DE_TITLE[page];

export function checkLegalGate() {
  const blocked = [];
  for (const page of LEGAL_PAGES) {
    const rel = `legal/de/${page}.html`;
    const html = legalHtml(page);
    if (!html || /\[OWNER/.test(html)) blocked.push(rel);
  }
  return { passed: blocked.length === 0, status: blocked.length === 0 ? 'OPEN' : 'BLOCKED_LEGAL', blocked };
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

export function loadRegistry() {
  const regPath = path.join(ROOT, 'i18n', 'languages.json');
  const reg = readJson(regPath);
  if (!Array.isArray(reg) || reg.length === 0) throw new Error('INVALID_LANGUAGE_REGISTRY');
  const seen = new Set();
  for (const entry of reg) {
    if (!entry || typeof entry.code !== 'string' || !entry.code) throw new Error('INVALID_LOCALE_CODE');
    if (seen.has(entry.code)) throw new Error(`DUPLICATE_LOCALE:${entry.code}`);
    seen.add(entry.code);
    if (typeof entry.name !== 'string' || !entry.name) throw new Error(`INVALID_NAME:${entry.code}`);
    if (typeof entry.nativeName !== 'string' || !entry.nativeName) throw new Error(`INVALID_NATIVE_NAME:${entry.code}`);
    if (!VALID_DIRS.has(entry.dir)) throw new Error(`INVALID_DIR:${entry.code}`);
    if (!VALID_TIERS.has(entry.tier)) throw new Error(`INVALID_TIER:${entry.code}`);
  }
  return reg;
}

export function loadLocales() {
  const core = path.join(ROOT, 'i18n', 'core'), pages = path.join(ROOT, 'i18n', 'pages');
  return loadRegistry().map((entry) => {
    const c = readJson(path.join(core, `${entry.code}.json`));
    const p = readJson(path.join(pages, `${entry.code}.json`));
    if (c.locale !== entry.code || p.locale !== entry.code) throw new Error(`LOCALE_MISMATCH:${entry.code}`);
    if (c.dir !== entry.dir || p.dir !== entry.dir) throw new Error(`DIR_MISMATCH:${entry.code}`);
    return {
      locale: entry.code,
      code: entry.code,
      name: entry.name,
      nativeName: entry.nativeName,
      dir: entry.dir,
      tier: entry.tier,
      s: { ...c.strings, ...p.strings }
    };
  });
}

// Credits table parsed from ATTRIBUTIONS.md (the same file shipped in the app), links kept as plain URLs.
export function loadCredits() {
  const md = fs.readFileSync(path.join(ROOT, 'ATTRIBUTIONS.md'), 'utf8');
  return md.split('\n').filter((l) => /^\|/.test(l) && !/^\|\s*-/.test(l) && !/Instrument \| Source/.test(l))
    .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
}

const linkify = (t) => esc(t).replace(/https?:\/\/[^\s,)]+/g, (u) => `<a href="${u}" rel="noopener">${u}</a>`);

function nav(L, page) {
  const s = L.s;
  const items = [['index', s.brand_title], ['pricing', s.pricing_title], ['download', s.download_title], ['credits', s.attributions_title]];
  return items.map(([p, t]) => `<a href="${p}.html"${p === page ? ' aria-current="page"' : ''}>${esc(t)}</a>`).join('');
}

function langMenu(L, locales, page) {
  // No-JS language menu (CSP-safe): native names, current language first.
  const cur = locales.find((x) => x.locale === L.locale);
  const items = locales.map((x) => `<li><a href="../${x.locale}/${page}.html" hreflang="${x.locale}" lang="${x.locale}"${x.locale === L.locale ? ' aria-current="true"' : ''}>${esc(x.nativeName)}</a></li>`).join('');
  return `<details class="langmenu"><summary aria-label="Language">🌐 ${esc(cur ? cur.nativeName : L.locale)}</summary><ul>${items}</ul></details>`;
}

function footer(L, locales, page) {
  const s = L.s;
  const legal = [['privacy', legalTitle(s, 'privacy')], ['terms', legalTitle(s, 'terms')], ['refund', legalTitle(s, 'refund')], ['imprint', legalTitle(s, 'imprint')]]
    .map(([p, t]) => `<a href="${p}.html">${esc(t)}</a>`).join(' · ');
  const langs = locales.map((x) => `<a href="../${x.locale}/${page}.html" hreflang="${x.locale}" lang="${x.locale}" title="${esc(x.nativeName)}">${esc(x.nativeName)}</a>`).join(' · ');
  const mtNote = (L.tier === 'B' || L.tier === 'C')
    ? `<p class="mt-note" data-machine-translated="true" data-locale-tier="${L.tier}">${esc(s.machine_translated_note)}</p>`
    : '';
  return `<footer><p>${legal}</p><p>${esc(s.location)} · <a href="mailto:${esc(s.contact_email)}">${esc(s.contact_email)}</a></p>${mtNote}<p class="langs">${langs}</p></footer>`;
}

function body(L, page, credits, config) {
  const s = L.s;
  if (page === 'index') return `<section class="hero"><p class="muted" data-preview-status="true">${esc(s.coming_soon)}</p><h1>UAOS Music</h1><p class="lead">${esc(s.tagline_unified_agent)}</p><p>${esc(s.overview)}</p>
<p class="cta"><a class="btn" href="pricing.html">${esc(s.price_launch)}</a></p></section>
<section><ul class="engines">${['engine_music_agent', 'engine_midi_rescue', 'engine_arrange_mode', 'engine_vocal_input', 'engine_analysis_export'].map((k) => `<li>${esc(s[k])}</li>`).join('')}</ul>
<p>${esc(s.deliverables_summary)}</p></section>`;
  if (page === 'pricing') {
    const buyBlock = config.buy.active
      ? `<p><a class="btn" href="${esc(config.buy.paddleCheckoutUrl)}" rel="noopener noreferrer" data-paddle-buy="true">${esc(s.buy_button)}</a></p>`
      : `<p class="muted" data-buy-status="coming-soon">${esc(s.coming_soon)}</p>`;
    return `<h1>${esc(s.pricing_title)}</h1><div class="card"><p class="price">29 €</p><p>${esc(s.price_launch)}</p><p class="muted">${esc(s.price_regular)}</p>
${buyBlock}</div>`;
  }
  if (page === 'download') {
    return `<h1>${esc(s.download_title)}</h1><div class="card"><p><a class="btn" href="${esc(config.trialReleaseUrl)}" rel="noopener noreferrer" data-trial-release="true">${esc(s.download_windows)}</a></p><p class="muted" data-release-tag="${esc(TRIAL_RELEASE_TAG)}"><a href="${esc(config.trialReleaseUrl)}" rel="noopener noreferrer">aeplatform-app/uaos-music-downloads · ${esc(TRIAL_RELEASE_TAG)}</a></p></div>`;
  }
  if (page === 'credits') return `<h1>${esc(s.attributions_title)}</h1><p class="muted" data-preview-status="true">${esc(s.coming_soon)}</p><p>${esc(s.attributions_intro)}</p>
<div class="table" dir="ltr" lang="en"><table><thead><tr><th scope="col">Instrument</th><th scope="col">Source</th><th scope="col">Author</th><th scope="col">Licence</th></tr></thead><tbody>
${credits.map((r) => `<tr>${r.map((c) => `<td>${linkify(c)}</td>`).join('')}</tr>`).join('\n')}</tbody></table></div>`;
  const html = legalHtml(page);
  if (!html) return `<h1>${esc(legalTitle(s, page))}</h1><p class="muted" data-legal-pending="true">${esc(s.coming_soon)}</p>`;
  const draft = /\[OWNER/.test(html);
  return `<h1>${esc(legalTitle(s, page))}</h1>${L.locale === 'de' ? '' : '<p class="muted">Rechtsverbindlich ist die deutsche Fassung.</p>'}<div lang="de" dir="ltr"${draft ? ' data-legal-draft="true"' : ''}>${html}</div>`;
}

const CSS = `:root{--bg:#0b0b10;--fg:#f4f4f6;--muted:#a3a3b2;--accent:#3b82f6;--card:#15151d}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.6 -apple-system,"Segoe UI","Noto Sans","Noto Sans Arabic",Arial,sans-serif}
header,main,footer{max-width:960px;margin:0 auto;padding:16px}header nav{display:flex;flex-wrap:wrap;gap:16px}a{color:var(--fg)}nav a[aria-current]{color:#93c5fd}a:focus-visible{outline:2px solid #93c5fd;outline-offset:3px}
h1{font-size:clamp(28px,6vw,48px);margin:.4em 0}.lead{font-size:1.25em}.muted{color:var(--muted)}.card{background:var(--card);border-radius:12px;padding:24px;max-width:480px}
.langmenu{position:relative;display:inline-block;margin-inline-start:12px}.langmenu summary{cursor:pointer;list-style:none;padding:6px 10px;border:1px solid #334;border-radius:8px}.langmenu ul{position:absolute;inset-inline-end:0;z-index:10;max-height:60vh;overflow:auto;margin:4px 0 0;padding:8px;list-style:none;background:#111827;border:1px solid #334;border-radius:8px;min-width:180px}.langmenu li a{display:block;padding:4px 8px;text-decoration:none}.langmenu li a[aria-current]{font-weight:700}header{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px}
.price{font-size:48px;font-weight:700;margin:0}.btn{display:inline-block;background:#1d4ed8;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none}
.btn.disabled{opacity:.5;cursor:not-allowed}.engines{padding-inline-start:20px}.table{overflow-x:auto}table{border-collapse:collapse;font-size:14px}td,th{border:1px solid #2a2a36;padding:6px;text-align:start;vertical-align:top;overflow-wrap:anywhere}
footer{color:var(--muted);font-size:14px;border-top:1px solid #2a2a36;margin-top:48px}.langs a{margin-inline-end:6px}.mt-note{font-style:italic}`;

export function renderSitemap(locales) {
  const urls = [];
  const rootAlts = locales.map((x) => `    <xhtml:link rel="alternate" hreflang="${x.locale}" href="${SITE_URL}/${x.locale}/index.html"/>`).join('\n');
  urls.push(`  <url>\n    <loc>${SITE_URL}/</loc>\n${rootAlts}\n    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE_URL}/en/index.html"/>\n  </url>`);
  for (const L of locales) {
    for (const p of PAGES) {
      const alts = locales.map((x) => `    <xhtml:link rel="alternate" hreflang="${x.locale}" href="${SITE_URL}/${x.locale}/${p}.html"/>`).join('\n');
      urls.push(`  <url>\n    <loc>${SITE_URL}/${L.locale}/${p}.html</loc>\n${alts}\n    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE_URL}/en/${p}.html"/>\n  </url>`);
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;
}

export function renderPage(L, page, locales, credits, options = {}) {
  const production = Boolean(options.production);
  const config = {
    buy: resolveBuyConfig(options),
    trialReleaseUrl: options.trialReleaseUrl || TRIAL_RELEASE_URL
  };
  const s = L.s;
  const title = page === 'index' ? 'UAOS Music' : `${page === 'credits' ? s.attributions_title : (LEGAL.has(page) ? legalTitle(s, page) : s[page + '_title'])} — UAOS Music`;
  const alt = locales.map((x) => `<link rel="alternate" hreflang="${x.locale}" href="../${x.locale}/${page}.html">`).join('')
    + `<link rel="alternate" hreflang="x-default" href="../en/${page}.html">`;
  const robotsMeta = production ? '' : '<meta name="robots" content="noindex,nofollow">';
  return `<!doctype html><html lang="${L.locale}" dir="${L.dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${robotsMeta}<title>${esc(title)}</title>${alt}<link rel="stylesheet" href="../site.css"></head>
<body><header><nav>${nav(L, page)}</nav>${langMenu(L, locales, page)}</header><main>${body(L, page, credits, config)}</main>${footer(L, locales, page)}</body></html>\n`;
}

export function build(out = OUT, options = {}) {
  const production = Boolean(options.production);
  const buy = resolveBuyConfig(options);
  const trialReleaseUrl = options.trialReleaseUrl || TRIAL_RELEASE_URL;
  const locales = loadLocales(), credits = loadCredits();
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'site.css'), CSS);
  // Cloudflare Pages security headers (netlify.toml headers do not apply there).
  fs.writeFileSync(path.join(out, '_headers'), `/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  X-Frame-Options: DENY\n  Content-Security-Policy: default-src 'none'; img-src 'self' data:; style-src 'self'; font-src 'none'; connect-src 'none'; script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'\n${production ? '' : '  X-Robots-Tag: noindex, nofollow\n'}`);
  fs.writeFileSync(
    path.join(out, 'robots.txt'),
    production
      ? `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}/sitemap.xml\n`
      : 'User-agent: *\nDisallow: /\n'
  );
  if (production) {
    fs.writeFileSync(path.join(out, 'sitemap.xml'), renderSitemap(locales));
  }
  for (const L of locales) {
    fs.mkdirSync(path.join(out, L.locale), { recursive: true });
    for (const p of PAGES) fs.writeFileSync(path.join(out, L.locale, p + '.html'), renderPage(L, p, locales, credits, { ...options, production, trialReleaseUrl }));
  }
  const list = locales.map((x) => `<li><a href="${x.locale}/index.html" lang="${x.locale}" hreflang="${x.locale}">${esc(x.nativeName)} (${x.locale}) — ${esc(x.s.brand_title)}</a></li>`).join('');
  const robotsMeta = production ? '' : '<meta name="robots" content="noindex,nofollow">';
  fs.writeFileSync(path.join(out, 'index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${robotsMeta}<title>UAOS Music</title><link rel="stylesheet" href="site.css"></head><body><main><h1>UAOS Music</h1><ul>${list}</ul></main></body></html>\n`);
  return { locales: locales.length, pages: locales.length * PAGES.length + 1, production, sitemap: production, buyActive: buy.active, trialReleaseUrl };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = new Set(process.argv.slice(2));
  if (args.has('--check-legal')) {
    const gate = checkLegalGate();
    console.log(JSON.stringify(gate));
    process.exit(gate.passed ? 0 : 1);
  }
  const production = args.has('--prod') || process.env.SITE_ENV === 'production';
  console.log(JSON.stringify(build(OUT, { production })));
}
