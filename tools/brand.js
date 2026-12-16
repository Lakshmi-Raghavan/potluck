#!/usr/bin/env node
/*
 * Copies PotLuck's logo shapes, exactly as they are, from assets/brand/*.svg
 * into the places that draw them:
 *   - src/Splash.html (between the brand-paths markers): the opening animation,
 *     the login and welcome screens and the small ring mark.
 *   - apps/shared/welcome.html (between the splash markers): the same opening
 *     inside the Android and Windows apps.
 *   - apps/android/.../ic_launcher_fg.xml: the Android app icon.
 * Run it after changing a file in assets/brand:  node tools/brand.js
 * With --check it changes nothing and fails if anything is out of date (used by the tests).
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

function brandPaths() {
  const word = read('assets/brand/potluck-wordmark.svg');
  const sym = read('assets/brand/potluck-symbol.svg');
  const paths = (svg) => [...svg.matchAll(/<path fill="([^"]+)"(?: fill-rule="([^"]+)")? d="([^"]+)"/g)]
    .map((m) => ({ fill: m[1], rule: m[2] || '', d: m[3] }));
  const w = paths(word);
  const s = paths(sym);
  if (w.length !== 4 || s.length !== 2) throw new Error('The logo files do not have the expected shapes.');
  if (!word.includes('<g transform="translate(115.82 84.16) scale(0.45)">')) throw new Error('The ring is no longer at its usual place in the wordmark.');
  if (w[1].d !== s[0].d || w[2].d !== s[1].d) throw new Error('The ring in the wordmark differs from the ring symbol.');
  // The letters are one path of 7 pieces. The "P" is the first two (its outline and its hole),
  // Each piece starts on its right-hand side: the "P" pieces start left of the ring's centre
  // (x 173.42), all the others right of it. Splitting changes no shape.
  const pieces = w[0].d.split(/(?=M)/);
  const startX = (piece) => Number(piece.slice(1).split(/[ ,]/)[0]);
  const p = pieces.filter((x) => startX(x) < 173.42);
  const rest = pieces.filter((x) => startX(x) >= 173.42);
  if (p.length !== 2 || p.join('') + rest.join('') !== w[0].d) throw new Error('Could not find the "P" in the letters.');
  return {
    green: w[0].fill, gold: w[2].fill, brown: w[3].fill,
    p: p.join(''), rest: rest.join(''),
    ringGreen: s[0].d, ringGold: s[1].d, tag: w[3].d
  };
}

function spritePaths(b) {
  const g = 'fill:var(--color-logo-green)';
  return [
    `<path id="pl-p" style="${g}" d="${b.p}"/>`,
    `<path id="pl-rest" style="${g}" d="${b.rest}"/>`,
    `<path id="pl-ring-green" style="${g}" fill-rule="evenodd" d="${b.ringGreen}"/>`,
    `<path id="pl-ring-gold" style="fill:var(--color-logo-gold)" fill-rule="evenodd" d="${b.ringGold}"/>`,
    `<path id="pl-tag" style="fill:var(--color-logo-brown)" d="${b.tag}"/>`
  ].join('\n');
}

function between(text, start, end, inner, file) {
  const i = text.indexOf(start);
  const j = text.indexOf(end);
  if (i < 0 || j < i) throw new Error('Markers ' + start + ' not found in ' + file);
  return text.slice(0, i + start.length) + '\n' + inner + '\n' + text.slice(j);
}

/** The Android icon: the ring centred in the 108 dp adaptive icon, inside the 66 dp safe circle. */
function androidIcon(b) {
  const scale = 31 / 93; // the ring's outer radius is 93 of 256; it becomes 31 dp
  const shift = +(54 - 128 * scale).toFixed(4);
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- The PotLuck ring. Made by tools/brand.js from assets/brand/potluck-symbol.svg: do not edit. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp"
    android:viewportWidth="108" android:viewportHeight="108">
    <group android:scaleX="${+scale.toFixed(6)}" android:scaleY="${+scale.toFixed(6)}" android:translateX="${shift}" android:translateY="${shift}">
        <path android:fillColor="${b.green}" android:fillType="evenOdd" android:pathData="${b.ringGreen}" />
        <path android:fillColor="${b.gold}" android:fillType="evenOdd" android:pathData="${b.ringGold}" />
    </group>
</vector>
`;
}

function outputs() {
  const b = brandPaths();
  const splashSrc = between(read('src/Splash.html'), '<!-- brand-paths:start -->', '<!-- brand-paths:end -->', spritePaths(b), 'src/Splash.html');
  const welcome = between(read('apps/shared/welcome.html'), '<!-- splash:start -->', '<!-- splash:end -->', splashSrc.trim(), 'apps/shared/welcome.html');
  return {
    'src/Splash.html': splashSrc,
    'apps/shared/welcome.html': welcome,
    'apps/android/app/src/main/res/drawable/ic_launcher_fg.xml': androidIcon(b)
  };
}

if (require.main === module) {
  const check = process.argv.includes('--check');
  const out = outputs();
  let stale = [];
  for (const [file, text] of Object.entries(out)) {
    const now = fs.existsSync(path.join(ROOT, file)) ? read(file) : '';
    if (now === text) continue;
    stale.push(file);
    if (!check) fs.writeFileSync(path.join(ROOT, file), text);
  }
  if (check && stale.length) { console.error('Out of date (run node tools/brand.js): ' + stale.join(', ')); process.exit(1); }
  console.log(stale.length ? (check ? '' : 'Updated: ' + stale.join(', ')) : 'Everything is up to date.');
}

module.exports = { brandPaths, outputs };
