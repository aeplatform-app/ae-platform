import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { build, loadLocales, PAGES } from './build.mjs';

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'site-v1-'));
const res = build(out);

test('20 locales x 7 pages + language index are generated', () => {
  assert.equal(res.locales, 20); assert.equal(res.pages, 141);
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
test('legal pages carry no invented legal text (pending owner/legal), credits list every licensed source', () => {
  for (const L of loadLocales()) for (const p of ['privacy', 'terms', 'imprint']) {
    const html = fs.readFileSync(path.join(out, L.locale, p + '.html'), 'utf8');
    assert.match(html, /data-legal-pending="true"/); assert.equal((html.match(/<main>([\s\S]*)<\/main>/)[1].match(/<p/g) || []).length, 1);
  }
  const cr = fs.readFileSync(path.join(out, 'en', 'credits.html'), 'utf8');
  for (const k of ['CC BY 4.0', 'Freesound 211133', 'BISA', 'VCSL', 'FreePats', 'Rubner']) assert.ok(cr.includes(k), k);
});
test('pre-launch: every page is noindex; live netlify.toml still publishes public/ (not switched)', () => {
  assert.match(fs.readFileSync(path.join(out, 'en', 'index.html'), 'utf8'), /noindex/);
  assert.match(fs.readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8'), /publish = "public"/);
});
