'use strict';
// PotLuck's own logo: the shapes are copied exactly, the opening animation ends on the real
// logo, nothing is loaded from the web, and the icons are in place.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const brand = require('../tools/brand.js');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('the logo shapes in the app are exactly the ones in assets/brand, and every copy is up to date', () => {
  for (const [file, text] of Object.entries(brand.outputs())) assert.strictEqual(read(file), text, file + ' is out of date: run node tools/brand.js');
  const word = read('assets/brand/potluck-wordmark.svg');
  const letters = word.match(/<path fill="#1F5A45" d="([^"]+)"/)[1];
  const splash = read('src/Splash.html');
  const d = (id) => splash.match(new RegExp('id="' + id + '"[^>]* d="([^"]+)"'))[1];
  assert.strictEqual(d('pl-p') + d('pl-rest'), letters, '"P" and "tLuck" together are the original letters');
  assert.ok(d('pl-p').length < d('pl-rest').length);
  assert.ok(word.includes(d('pl-ring-green')) && word.includes(d('pl-ring-gold')) && word.includes(d('pl-tag')));
  const sym = read('assets/brand/potluck-symbol.svg');
  assert.ok(sym.includes(d('pl-ring-green')) && sym.includes(d('pl-ring-gold')), 'the ring symbol file has the same ring');
  // The clean copies have no hidden metadata.
  assert.ok(!/metadata|c2pa/.test(word + sym));
});

test('the opening animation: the ring starts in the middle and ends exactly on the "o"', () => {
  const s = read('src/Splash.html');
  // The ring keeps its own place in the logo, untouched.
  assert.strictEqual((s.match(/<g transform="translate\(115\.82 84\.16\) scale\(0\.45\)">/g) || []).length, 2);
  const m = s.match(/@keyframes sp-move \{ from \{ transform: translate\((-?[\d.]+)px, (-?[\d.]+)px\) scale\(([\d.]+)\); \} to \{ transform: translate\(0px, 0px\) scale\(1\); \} \}/);
  assert.ok(m, 'the glide ends with no transform at all');
  const [tx, ty, k] = m.slice(1).map(Number);
  const ring = [115.82 + 0.45 * 128, 84.16 + 0.45 * 128]; // the ring's true centre in the logo
  const middle = [638.47 / 2, 320 / 2];
  assert.ok(Math.abs(tx + k * ring[0] - middle[0]) < 0.01 && Math.abs(ty + k * ring[1] - middle[1]) < 0.01, 'at the start the ring is in the middle');
  assert.match(s, /@keyframes sp-spin \{ from \{ transform: rotate\(0deg\); \} to \{ transform: rotate\(360deg\); \} \}/);
  assert.match(s, /\.sp-spin \{[^}]*transform-origin: 128px 128px/, 'it spins around its true centre');
  assert.ok(!/infinite/.test(s.replace(/sp-pulse[^;]*infinite/, '')), 'only the coins may repeat (while waiting); the spin never loops');
  // Only transform and opacity move.
  const frames = s.match(/@keyframes[^{]+\{([^}]+\{[^}]*\})+[^}]*\}/g);
  for (const f of frames) for (const prop of f.match(/([a-z-]+):/g) || []) assert.ok(['transform:', 'opacity:'].includes(prop), f);
  assert.match(s, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(s, /sessionStorage/, 'shown once per opening of the app');
});

test('PotLuck branding: inline, nothing from the web, in both the web app and the apps', () => {
  const s = read('src/Splash.html');
  assert.ok(!/https?:\/\/(?!www\.w3\.org)/.test(s), 'no web addresses');
  assert.ok(!/<img|url\(|@import|<link/.test(s));
  assert.match(read('src/Index.html'), /<body>\s*<\?!= include\('Splash'\); \?>/);
  const w = read('apps/shared/welcome.html');
  assert.ok(w.includes('<div id="splash"') && w.includes('#pl-wordmark'));
  assert.ok(!fs.existsSync(path.join(ROOT, 'apps/shared/icon.svg')), 'the old pot icon is gone');
});

test('the icons: Windows .ico sizes, the Android ring, the browser tab icon', () => {
  const ico = fs.readFileSync(path.join(ROOT, 'apps/windows/potluck.ico'));
  assert.strictEqual(ico.readUInt16LE(2), 1);
  const sizes = [];
  for (let i = 0; i < ico.readUInt16LE(4); i++) {
    const e = 6 + 16 * i;
    sizes.push(ico[e] || 256);
    const off = ico.readUInt32LE(e + 12);
    assert.strictEqual(ico.toString('ascii', off + 1, off + 4), 'PNG');
  }
  assert.deepStrictEqual(sizes, [16, 20, 24, 32, 40, 48, 64, 256]);
  const fg = read('apps/android/app/src/main/res/drawable/ic_launcher_fg.xml');
  const sym = read('assets/brand/potluck-symbol.svg');
  for (const m of fg.matchAll(/android:pathData="([^"]+)"/g)) assert.ok(sym.includes('d="' + m[1] + '"'));
  assert.match(read('apps/android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml'), /@color\/icon_tile/);
  const png = fs.readFileSync(path.join(ROOT, 'assets/brand/icon-64.png'));
  assert.strictEqual(png.readUInt32BE(16), 64);
  assert.match(read('src/Code.js'), /setFaviconUrl\(FAVICON_URL_\)[\s\S]*assets\/brand\/icon-64\.png/);
});
