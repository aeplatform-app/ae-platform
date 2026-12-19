import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build, checkLegalGate, isValidPaddleCheckoutUrl, loadLocales, loadRegistry, LEGAL_PAGES, PAGES, SITE_URL, TRIAL_RELEASE_TAG, TRIAL_RELEASE_URL } from './build.mjs';

const outPreview = fs.mkdtempSync(path.join(os.tmpdir(), 'site-v1-preview-'));
const outProd = fs.mkdtempSync(path.join(os.tmpdir(), 'site-v1-prod-'));
const resPreview = build(outPreview);
const resProd = build(outProd, { production: true });

test('language registry has 40 valid locales with Tier A = ar, en, de and all required fields', () => {
  const reg = loadRegistry();
  assert.equal(reg.length, 40);
  const codes = new Set(reg.map((x) => x.code));
  assert.equal(codes.size, 40);
  const tierA = reg.filter((x) => x.tier === 'A').map((x) => x.code).sort();
  assert.deepEqual(tierA, ['ar', 'de', 'en']);
  const required = [
    'ar', 'en', 'de', 'tr', 'fa', 'ur', 'hi', 'fr', 'es', 'pt', 'id', 'ru', 'it', 'ja', 'ko',
    'zh-CN', 'zh-TW', 'nl', 'pl', 'sv', 'bn', 'ms', 'vi', 'th', 'he', 'uk', 'ro', 'el', 'cs', 'hu'
  ];
  for (const code of required) assert.ok(codes.has(code), `missing required locale: ${code}`);
  for (const entry of reg) {
    assert.ok(entry.name.length > 0 && entry.nativeName.length > 0, entry.code);
    assert.ok(['ltr', 'rtl'].includes(entry.dir), entry.code);
    assert.ok(['A', 'B', 'C'].includes(entry.tier), entry.code);
  }
});

test('every registry locale has all keys and no English leftovers in non-en pages (except brand names)', () => {
  const locales = loadLocales();
  const en = locales.find((x) => x.locale === 'en');
  assert.ok(en, 'en locale must exist');
  const expectedKeys = Object.keys(en.s).sort();
  const allowedIdenticalToEn = new Set(['contact_email', 'brand_title']);
  const allowedLoanwords = { download_title: new Set(['de', 'it']) };

  const strictEnglishPhrases = [
    en.s.tagline_unified_agent,
    en.s.overview,
    en.s.engine_music_agent,
    en.s.engine_midi_rescue,
    en.s.engine_arrange_mode,
    en.s.engine_vocal_input,
    en.s.engine_analysis_export,
    en.s.deliverables_summary,
    en.s.price_launch,
    en.s.price_regular,
    en.s.buy_button,
    en.s.download_windows,
    en.s.coming_soon,
    en.s.privacy_title,
    en.s.terms_title,
    en.s.imprint_title,
    en.s.refund_title,
    en.s.attributions_title,
    en.s.attributions_intro,
    en.s.machine_translated_note
  ];

  for (const L of locales) {
    assert.deepEqual(Object.keys(L.s).sort(), expectedKeys, `${L.locale}: keyset mismatch`);
    for (const k of expectedKeys) {
      assert.equal(typeof L.s[k], 'string', `${L.locale}.${k} must be string`);
      assert.ok(L.s[k].trim().length > 0, `${L.locale}.${k} must be non-empty`);
      if (L.locale !== 'en' && !allowedIdenticalToEn.has(k)) {
        if (allowedLoanwords[k]?.has(L.locale)) continue;
        assert.notEqual(L.s[k], en.s[k], `${L.locale}.${k} has untranslated English value: ${L.s[k]}`);
      }
    }
    if (L.locale !== 'en') {
      for (const p of ['index', 'pricing', 'download', 'credits']) {
        let html = fs.readFileSync(path.join(outProd, L.locale, `${p}.html`), 'utf8');
        // Exclude the English upstream attribution table explicitly marked lang="en".
        html = html.replace(/<div class="table" dir="ltr" lang="en">[\s\S]*?<\/div>/, '');
        for (const phrase of strictEnglishPhrases) {
          assert.ok(!html.includes(phrase), `${L.locale}/${p}.html contains English leftover: ${phrase}`);
        }
      }
    }
  }
});

test('40 locales x 8 pages + language index are generated in preview and production builds', () => {
  assert.equal(resPreview.locales, 40);
  assert.equal(resPreview.pages, 321);
  assert.equal(resProd.locales, 40);
  assert.equal(resProd.pages, 321);
  for (const out of [outPreview, outProd]) {
    for (const L of loadLocales()) {
      for (const p of PAGES) assert.ok(fs.existsSync(path.join(out, L.locale, p + '.html')), `${L.locale}/${p}`);
    }
  }
});

test('automated link checker across all 321 pages: internal links, hreflang alternates, and legal links per locale', () => {
  const locales = loadLocales();
  const localeCodes = locales.map((x) => x.locale);
  const expectedHeadHreflangs = [...localeCodes, 'x-default'].sort();

  for (const out of [outPreview, outProd]) {
    const files = [];
    (function walk(d) {
      for (const f of fs.readdirSync(d)) {
        const p = path.join(d, f);
        fs.statSync(p).isDirectory() ? walk(p) : p.endsWith('.html') && files.push(p);
      }
    })(out);
    assert.equal(files.length, 321, 'must inspect all 321 generated HTML pages');

    // 1. Every internal href and stylesheet resolves within out; no scripts/forms/iframes.
    for (const f of files) {
      const html = fs.readFileSync(f, 'utf8');
      assert.doesNotMatch(html, /<script|<form|<iframe/i, f);
      for (const [, href] of html.matchAll(/(?:href)="([^"]+)"/g)) {
        if (/^(https?:|mailto:)/.test(href)) continue;
        const resolved = path.resolve(path.dirname(f), href);
        assert.ok(resolved.startsWith(path.resolve(out)), `${path.relative(out, f)} escapes out → ${href}`);
        assert.ok(fs.existsSync(resolved), `${path.relative(out, f)} → ${href}`);
      }
    }

    // 2. Root language index links to all 40 locales with matching hreflang/lang.
    const rootHtml = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
    for (const code of localeCodes) {
      assert.ok(
        rootHtml.includes(`href="${code}/index.html" lang="${code}" hreflang="${code}"`),
        `root index missing locale link for ${code}`
      );
      assert.ok(fs.existsSync(path.join(out, code, 'index.html')), `missing ${code}/index.html`);
    }

    // 3. All 320 localized pages: nav links, all 4 legal links, and complete reciprocal hreflang set.
    for (const L of locales) {
      for (const p of PAGES) {
        const filePath = path.join(out, L.locale, `${p}.html`);
        const html = fs.readFileSync(filePath, 'utf8');

        // Nav links
        for (const navPage of ['index', 'pricing', 'download', 'credits']) {
          assert.ok(html.includes(`href="${navPage}.html"`), `${L.locale}/${p}.html missing nav link ${navPage}.html`);
        }

        // Legal links per locale inside footer
        const footerMatch = html.match(/<footer>([\s\S]*?)<\/footer>/);
        assert.ok(footerMatch, `${L.locale}/${p}.html missing footer`);
        for (const lp of LEGAL_PAGES) {
          assert.ok(
            footerMatch[1].includes(`href="${lp}.html"`),
            `${L.locale}/${p}.html footer missing legal link ${lp}.html`
          );
          assert.ok(
            fs.existsSync(path.join(out, L.locale, `${lp}.html`)),
            `${L.locale} missing legal target ${lp}.html`
          );
        }

        // <link rel="alternate" hreflang="..."> in <head>
        const headLinks = [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)];
        const foundHreflangs = headLinks.map((m) => m[1]).sort();
        assert.deepEqual(foundHreflangs, expectedHeadHreflangs, `${L.locale}/${p}.html incomplete hreflang alternates`);
        for (const [, langCode, href] of headLinks) {
          const expectedHref = langCode === 'x-default' ? `../en/${p}.html` : `../${langCode}/${p}.html`;
          assert.equal(href, expectedHref, `${L.locale}/${p}.html hreflang=${langCode} target mismatch`);
          assert.ok(fs.existsSync(path.resolve(path.dirname(filePath), href)), `${L.locale}/${p}.html broken hreflang ${href}`);
        }
      }
    }
  }
});

test('lang/dir per locale; Arabic, Persian, Urdu, Hebrew are rtl and all others are ltr', () => {
  const rtlLocales = new Set(['ar', 'fa', 'ur', 'he']);
  for (const L of loadLocales()) {
    const expectedDir = rtlLocales.has(L.locale) ? 'rtl' : 'ltr';
    assert.equal(L.dir, expectedDir, `${L.locale} registry dir`);
    const html = fs.readFileSync(path.join(outProd, L.locale, 'index.html'), 'utf8');
    assert.match(html, new RegExp(`<html lang="${L.locale}" dir="${expectedDir}"`));
  }
});

test('visible machine-translation note appears in footer for Tier B/C and is omitted for Tier A', () => {
  const css = fs.readFileSync(path.join(outProd, 'site.css'), 'utf8');
  assert.doesNotMatch(css, /\.mt-note[^}]*display\s*:\s*none/i);
  for (const L of loadLocales()) {
    const html = fs.readFileSync(path.join(outProd, L.locale, 'index.html'), 'utf8');
    const footerMatch = html.match(/<footer>([\s\S]*?)<\/footer>/);
    assert.ok(footerMatch, `${L.locale}: footer missing`);
    const footerHtml = footerMatch[1];
    if (L.tier === 'B' || L.tier === 'C') {
      assert.match(footerHtml, new RegExp(`data-machine-translated="true" data-locale-tier="${L.tier}"`), `${L.locale}: missing mt-note`);
      assert.ok(footerHtml.includes(L.s.machine_translated_note), `${L.locale}: localized mt-note missing`);
    } else {
      assert.doesNotMatch(footerHtml, /data-machine-translated/, `${L.locale}: Tier A must not carry machine-translation note`);
    }
  }
});

test('owner decisions: one product, 29 € launch / 39 € regular; buy stays hidden (coming soon) unless PADDLE_LIVE=true + Paddle checkout link', () => {
  for (const out of [outPreview, outProd]) {
    const de = fs.readFileSync(path.join(out, 'de', 'pricing.html'), 'utf8');
    assert.match(de, /29 €/);
    assert.match(de, /39 €/);
    assert.doesNotMatch(de, /data-paddle-buy="true"/);
    assert.match(de, /data-buy-status="coming-soon">Demnächst verfügbar/);
    const ar = fs.readFileSync(path.join(out, 'ar', 'pricing.html'), 'utf8');
    assert.doesNotMatch(ar, /data-paddle-buy="true"/);
    assert.match(ar, /data-buy-status="coming-soon">قريبًا/);
    for (const L of loadLocales()) {
      const idx = fs.readFileSync(path.join(out, L.locale, 'index.html'), 'utf8');
      assert.ok(!idx.includes(L.s.tagline_one_app), `${L.locale}: old "three editions" tagline must not appear`);
      const pr = fs.readFileSync(path.join(out, L.locale, 'pricing.html'), 'utf8');
      assert.doesNotMatch(pr, /data-paddle-buy="true"/, `${L.locale}: buy button must stay hidden by default`);
      assert.ok(pr.includes(`data-buy-status="coming-soon">${L.s.coming_soon}`), `${L.locale}: pricing must display coming soon`);
      const dl = fs.readFileSync(path.join(out, L.locale, 'download.html'), 'utf8');
      assert.doesNotMatch(dl, /\.exe|\.msi/);
    }
  }
});

test('download page links the trial version to the public GitHub Release v1.0.8-trial across all 40 locales (never full build)', () => {
  assert.equal(TRIAL_RELEASE_URL, `https://github.com/aeplatform-app/uaos-music-downloads/releases/tag/${TRIAL_RELEASE_TAG}`);
  for (const out of [outPreview, outProd]) {
    for (const L of loadLocales()) {
      const dl = fs.readFileSync(path.join(out, L.locale, 'download.html'), 'utf8');
      assert.ok(
        dl.includes(`href="${TRIAL_RELEASE_URL}" rel="noopener noreferrer" data-trial-release="true"`),
        `${L.locale}: download page must link trial button to ${TRIAL_RELEASE_URL}`
      );
      assert.ok(dl.includes(L.s.download_windows), `${L.locale}: download button label missing`);
      assert.ok(dl.includes(`data-release-tag="${TRIAL_RELEASE_TAG}"`), `${L.locale}: release tag missing`);
      assert.doesNotMatch(dl, /\.exe|\.msi|r2\.dev|Customer-Setup|uaos-music-full-private/i);
    }
  }
});

test('buy button gating: renders ONLY when PADDLE_LIVE=true AND a valid Paddle checkout link is provided; fails closed otherwise', () => {
  assert.equal(isValidPaddleCheckoutUrl('https://buy.paddle.com/product/pro_01test'), true);
  assert.equal(isValidPaddleCheckoutUrl('https://pay.paddle.com/checkout/123'), true);
  assert.equal(isValidPaddleCheckoutUrl('http://buy.paddle.com/product/pro_01test'), false);
  assert.equal(isValidPaddleCheckoutUrl('https://example.com/pay'), false);
  assert.equal(isValidPaddleCheckoutUrl('https://paddle.com/'), false);
  assert.equal(isValidPaddleCheckoutUrl(''), false);

  const validUrl = 'https://buy.paddle.com/product/pro_01earlyaccess';

  // Fail-closed cases: PADDLE_LIVE=true without URL, valid URL without PADDLE_LIVE=true, invalid non-Paddle URL
  const failClosedCases = [
    { label: 'live without url', opts: { production: true, paddleLive: true, paddleCheckoutUrl: '' } },
    { label: 'url without live', opts: { production: true, paddleLive: false, paddleCheckoutUrl: validUrl } },
    { label: 'live with non-paddle url', opts: { production: true, paddleLive: true, paddleCheckoutUrl: 'https://example.com/buy' } }
  ];
  for (const c of failClosedCases) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-v1-closed-'));
    const r = build(dir, c.opts);
    assert.equal(r.buyActive, false, `${c.label}: buyActive must be false`);
    for (const code of ['ar', 'de', 'en']) {
      const html = fs.readFileSync(path.join(dir, code, 'pricing.html'), 'utf8');
      assert.doesNotMatch(html, /data-paddle-buy="true"/, `${c.label} (${code}): must not render buy button`);
      assert.match(html, /data-buy-status="coming-soon"/, `${c.label} (${code}): must render coming soon`);
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }

  // Active case: PADDLE_LIVE=true AND valid Paddle checkout link
  const dirLive = fs.mkdtempSync(path.join(os.tmpdir(), 'site-v1-paddle-live-'));
  const rLive = build(dirLive, { production: true, paddleLive: true, paddleCheckoutUrl: validUrl });
  assert.equal(rLive.buyActive, true);
  for (const L of loadLocales()) {
    const html = fs.readFileSync(path.join(dirLive, L.locale, 'pricing.html'), 'utf8');
    assert.doesNotMatch(html, /<script/i);
    assert.doesNotMatch(html, /data-buy-status="coming-soon"/, `${L.locale}: coming soon must be replaced when Paddle is live`);
    assert.ok(
      html.includes(`<a class="btn" href="${validUrl}" rel="noopener noreferrer" data-paddle-buy="true">${L.s.buy_button}</a>`),
      `${L.locale}: active Paddle buy link missing`
    );
  }
  fs.rmSync(dirLive, { recursive: true, force: true });
});

test('legal pages: German drafts from legal/de, open owner fields flagged as draft, legal gate blocks when [OWNER remains', () => {
  let anyOwnerPlaceholder = false;
  for (const p of LEGAL_PAGES) {
    const src = fs.readFileSync(path.join(import.meta.dirname, 'legal', 'de', p + '.html'), 'utf8');
    const hasOwner = /\[OWNER/.test(src);
    if (hasOwner) anyOwnerPlaceholder = true;
    for (const L of loadLocales()) {
      const html = fs.readFileSync(path.join(outProd, L.locale, p + '.html'), 'utf8');
      assert.equal(/data-legal-draft="true"/.test(html), hasOwner, `${L.locale}/${p} draft flag`);
      if (L.locale !== 'de') assert.match(html, /Rechtsverbindlich ist die deutsche Fassung/);
    }
  }
  const gate = checkLegalGate();
  assert.equal(gate.passed, !anyOwnerPlaceholder);
  if (anyOwnerPlaceholder) assert.equal(gate.status, 'BLOCKED_LEGAL');

  const t = fs.readFileSync(path.join(outProd, 'de', 'terms.html'), 'utf8');
  assert.match(t, /Paddle\.com Market Limited/);
  assert.match(t, /Merchant of Record/);
  assert.match(fs.readFileSync(path.join(outProd, 'de', 'imprint.html'), 'utf8'), /90431 Nürnberg/);
  const cr = fs.readFileSync(path.join(outProd, 'en', 'credits.html'), 'utf8');
  for (const k of ['CC BY 4.0', 'Freesound 211133', 'BISA', 'FreePats']) assert.ok(cr.includes(k), k);
  assert.doesNotMatch(cr, /<td>Bendir|<td>Hi-hat|<td>Violin spiccato|<td>Electric bass|<td>Upright bass/);
});

test('sitemap.xml and robots.txt are production-only; preview remains strictly noindex', () => {
  const locales = loadLocales();
  // Preview build: noindex on all 321 pages, Disallow: /, no sitemap.xml
  const previewRobots = fs.readFileSync(path.join(outPreview, 'robots.txt'), 'utf8');
  assert.match(previewRobots, /Disallow: \//);
  assert.doesNotMatch(previewRobots, /Sitemap:/i);
  assert.equal(fs.existsSync(path.join(outPreview, 'sitemap.xml')), false, 'preview build must not emit sitemap.xml');
  assert.match(fs.readFileSync(path.join(outPreview, 'index.html'), 'utf8'), /noindex/);
  for (const L of locales) {
    for (const p of PAGES) {
      assert.match(fs.readFileSync(path.join(outPreview, L.locale, `${p}.html`), 'utf8'), /noindex/, `preview ${L.locale}/${p}.html must be noindex`);
    }
  }

  // Production build: no noindex on any of the 321 pages, Allow: / + Sitemap, valid 321-URL sitemap.xml
  const prodRobots = fs.readFileSync(path.join(outProd, 'robots.txt'), 'utf8');
  assert.match(prodRobots, /Allow: \//);
  assert.doesNotMatch(prodRobots, /Disallow: \//);
  assert.match(prodRobots, new RegExp(`Sitemap: ${SITE_URL.replace(/\./g, '\\.')}/sitemap\\.xml`));
  assert.doesNotMatch(fs.readFileSync(path.join(outProd, 'index.html'), 'utf8'), /noindex/i);
  for (const L of locales) {
    for (const p of PAGES) {
      assert.doesNotMatch(fs.readFileSync(path.join(outProd, L.locale, `${p}.html`), 'utf8'), /noindex/i, `prod ${L.locale}/${p}.html must not have noindex`);
    }
  }

  const sitemapPath = path.join(outProd, 'sitemap.xml');
  assert.ok(fs.existsSync(sitemapPath), 'production build must emit sitemap.xml');
  const sitemap = fs.readFileSync(sitemapPath, 'utf8');
  assert.match(sitemap, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(sitemap, /xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9"/);
  assert.match(sitemap, /xmlns:xhtml="http:\/\/www\.w3\.org\/1999\/xhtml"/);

  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.equal(locs.length, 321, 'sitemap.xml must list all 321 pages (root + 40 locales x 8 pages)');
  assert.equal(new Set(locs).size, 321, 'sitemap.xml URLs must be unique');
  for (const loc of locs) {
    assert.ok(loc.startsWith(`${SITE_URL}/`), `unexpected sitemap host: ${loc}`);
    const rel = loc === `${SITE_URL}/` ? 'index.html' : loc.slice(SITE_URL.length + 1);
    assert.ok(fs.existsSync(path.join(outProd, rel)), `sitemap loc missing on disk: ${loc}`);
  }
  const urlBlocks = [...sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => m[1]);
  assert.equal(urlBlocks.length, 321);
  for (const block of urlBlocks) {
    const xhtmlLinks = [...block.matchAll(/<xhtml:link rel="alternate" hreflang="([^"]+)" href="([^"]+)"\/>/g)];
    assert.equal(xhtmlLinks.length, 41, 'each sitemap <url> must have 40 locale hreflangs + x-default');
  }
});

test('deploy preparation: root netlify.toml switches publish to site-v1/out, keeps CSP, redirects aeplatform.online -> aeplatform.app, preserves coming-soon fallback', () => {
  const rootToml = fs.readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8');
  assert.match(rootToml, /publish = "site-v1\/out"/);
  assert.match(rootToml, /command = "node site-v1\/build\.mjs --prod"/);
  assert.match(rootToml, /\[context\.deploy-preview\][\s\S]*command = "node site-v1\/build\.mjs"/);
  assert.match(rootToml, /style-src 'self'/);
  assert.match(rootToml, /script-src 'none'/);
  assert.doesNotMatch(rootToml, /X-Robots-Tag/);
  assert.doesNotMatch(rootToml, /from = "\/\*"/);
  assert.match(rootToml, /from = "https:\/\/aeplatform\.online\/\*"[\s\S]*to = "https:\/\/aeplatform\.app\/:splat"[\s\S]*status = 301/);

  const previewToml = fs.readFileSync(new URL('./netlify.preview.toml', import.meta.url), 'utf8');
  assert.match(previewToml, /publish = "site-v1\/out"/);
  assert.match(previewToml, /X-Robots-Tag = "noindex, nofollow"/);
  assert.doesNotMatch(previewToml, /\[\[redirects\]\]/);

  // Coming-soon fallback remains intact in public/.
  assert.ok(fs.existsSync(new URL('../public/index.html', import.meta.url)));
});

test('localized home and credit pages show status and keep the selected page across all 40 locale switches', () => {
  const locales = loadLocales();
  for (const L of locales) {
    const home = fs.readFileSync(path.join(outProd, L.locale, 'index.html'), 'utf8');
    assert.match(home, /data-preview-status="true"/);
    const credits = fs.readFileSync(path.join(outProd, L.locale, 'credits.html'), 'utf8');
    assert.match(credits, /data-preview-status="true"/);
    for (const p of PAGES) {
      const html = fs.readFileSync(path.join(outProd, L.locale, p + '.html'), 'utf8');
      for (const other of locales) {
        assert.ok(html.includes(`href="../${other.locale}/${p}.html" hreflang="${other.locale}" lang="${other.locale}"`));
      }
    }
  }
});

test('normal CTA and navigation text meet the intended contrast threshold on the static palette', () => {
  const lum = (hex) => {
    const a = hex.match(/../g).map((x) => parseInt(x, 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722;
  };
  const ratio = (a, b) => {
    const x = lum(a), y = lum(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  const css = fs.readFileSync(path.join(outProd, 'site.css'), 'utf8');
  assert.match(css, /background:#1d4ed8;color:#fff/);
  assert.match(css, /nav a\[aria-current\]\{color:#93c5fd\}/);
  assert.ok(ratio('ffffff', '1d4ed8') >= 4.5);
  assert.ok(ratio('93c5fd', '0b0b10') >= 4.5);
  assert.ok(ratio('a3a3b2', '0b0b10') >= 4.5);
  assert.match(css, /focus-visible/);
});
