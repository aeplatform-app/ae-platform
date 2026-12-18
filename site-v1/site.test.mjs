import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { build, loadLocales, PAGES } from './build.mjs';

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'site-v1-'));
const res = build(out);

test('20 locales x 8 pages + language index are generated', () => {
  assert.equal(res.locales, 20); assert.equal(res.pages, 161);
  for (const L of loadLocales()) for (const p of PAGES) assert.ok(fs.existsSync(path.join(out, L.locale, p + '.html')), `${L.locale}/${p}`);
});
test('every internal link and stylesheet resolves; no scripts, no forms (static, CSP-safe)', () => {
  const files = []; (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : p.endsWith('.html') && files.push(p); } })(out);
  for (const f of files) {
    const html = fs.readFileSync(f, 'utf8');
    assert.doesNotMatch(html, /<script|<form|<iframe/i, f);
    for (const [, href] of html.matchAll(/(?:href)="([^"]+)"/g)) {
      if (/^(https?:|mailto:)/.test(href)) continue;
      assert.ok(fs.existsSync(path.resolve(path.dirname(f), href)), `${path.relative(out, f)} → ${href}`);
    }
  }
});
test('lang/dir per locale; Arabic, Persian, Urdu are rtl', () => {
  for (const L of loadLocales()) {
    const html = fs.readFileSync(path.join(out, L.locale, 'index.html'), 'utf8');
    assert.match(html, new RegExp(`<html lang="${L.locale}" dir="${['ar', 'fa', 'ur'].includes(L.locale) ? 'rtl' : 'ltr'}"`));
  }
});
test('owner decisions: one product, 29 € launch / 39 € regular; buy and download stay disabled until Paddle and a signed build exist', () => {
  const de = fs.readFileSync(path.join(out, 'de', 'pricing.html'), 'utf8');
  assert.match(de, /29 €/); assert.match(de, /39 €/); assert.match(de, /aria-disabled="true">UAOS Music kaufen/);
  for (const L of loadLocales()) {
    const idx = fs.readFileSync(path.join(out, L.locale, 'index.html'), 'utf8');
    assert.ok(!idx.includes(L.s.tagline_one_app), `${L.locale}: old "three editions" tagline must not appear`);
    assert.doesNotMatch(fs.readFileSync(path.join(out, L.locale, 'download.html'), 'utf8'), /\.exe|\.msi/);
  }
});
test('legal pages: German drafts from legal/de, open owner fields flagged as draft, Paddle named as merchant of record', () => {
  for (const L of loadLocales()) for (const p of ['privacy', 'terms', 'imprint', 'refund']) {
    const html = fs.readFileSync(path.join(out, L.locale, p + '.html'), 'utf8');
    const src = fs.readFileSync(path.join(import.meta.dirname, 'legal', 'de', p + '.html'), 'utf8');
    assert.equal(/data-legal-draft="true"/.test(html), /\[OWNER/.test(src), `${L.locale}/${p} draft flag`);
    if (L.locale !== 'de') assert.match(html, /Rechtsverbindlich ist die deutsche Fassung/);
  }
  const t = fs.readFileSync(path.join(out, 'de', 'terms.html'), 'utf8');
  assert.match(t, /Paddle\.com Market Limited/); assert.match(t, /Merchant of Record/);
  assert.match(fs.readFileSync(path.join(out, 'de', 'imprint.html'), 'utf8'), /90431 Nürnberg/);
  const cr = fs.readFileSync(path.join(out, 'en', 'credits.html'), 'utf8');
  for (const k of ['CC BY 4.0', 'Freesound 211133', 'BISA', 'FreePats']) assert.ok(cr.includes(k), k);
  assert.doesNotMatch(cr, /<td>Bendir|<td>Hi-hat|<td>Violin spiccato|<td>Electric bass|<td>Upright bass/);
});
test('pre-launch: every page is noindex; live netlify.toml still publishes public/ (not switched)', () => {
  assert.match(fs.readFileSync(path.join(out, 'en', 'index.html'), 'utf8'), /noindex/);
  assert.match(fs.readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8'), /publish = "public"/);
});

test('private preview shows status on all localized home and credit pages and keeps the selected page across locale switches', () => {
  for (const L of loadLocales()) {
    const home=fs.readFileSync(path.join(out,L.locale,'index.html'),'utf8');
    assert.match(home,/data-preview-status="true"/);
    const credits=fs.readFileSync(path.join(out,L.locale,'credits.html'),'utf8');
    assert.match(credits,/data-preview-status="true"/);
    for(const p of PAGES) {
      const html=fs.readFileSync(path.join(out,L.locale,p+'.html'),'utf8');
      for(const other of loadLocales()) assert.ok(html.includes(`href="../${other.locale}/${p}.html" hreflang="${other.locale}" lang="${other.locale}"`));
    }
  }
});
test('preview configuration permits linked CSS and omits the catch-all rewrite without changing live root', () => {
  const preview=fs.readFileSync(new URL('./netlify.preview.toml',import.meta.url),'utf8');
  assert.match(preview,/publish = "site-v1\/out"/);
  assert.match(preview,/style-src 'self'/);
  assert.match(preview,/script-src 'none'/);
  assert.match(preview,/X-Robots-Tag = "noindex, nofollow"/);
  assert.doesNotMatch(preview,/\[\[redirects\]\]/);
  assert.match(fs.readFileSync(path.join(out,'robots.txt'),'utf8'), /Disallow: \//);
  assert.match(fs.readFileSync(new URL('../netlify.toml',import.meta.url),'utf8'),/publish = "public"/);
});
test('normal CTA and navigation text meet the intended contrast threshold on the static palette', () => {
  const lum=(hex)=>{const a=hex.match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);return a[0]*0.2126+a[1]*0.7152+a[2]*0.0722};
  const ratio=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
  const css=fs.readFileSync(path.join(out,'site.css'),'utf8');
  assert.match(css,/background:#1d4ed8;color:#fff/);
  assert.match(css,/nav a\[aria-current\]\{color:#93c5fd\}/);
  assert.ok(ratio('ffffff','1d4ed8')>=4.5);
  assert.ok(ratio('93c5fd','0b0b10')>=4.5);
  assert.match(css,/focus-visible/);
});
