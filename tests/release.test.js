'use strict';
// Releases and the setup guide: the version numbers agree, the build is gated on the tests,
// nothing secret is in the build file, and every picture the guide shows exists.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('the version inside PotLuck, package.json and the release notes agree', () => {
  const app = read('src/Code.js').match(/^var APP_VERSION = '([\d.]+)';/m)[1];
  assert.strictEqual(JSON.parse(read('package.json')).version, app);
  assert.ok(fs.existsSync(path.join(ROOT, 'docs/releases/v' + app + '.md')), 'docs/releases/v' + app + '.md is missing');
});

test('the release build runs the tests first, checks the tag and names the files clearly', () => {
  const wf = read('.github/workflows/release.yml');
  for (const job of ['android', 'windows']) assert.match(wf, new RegExp('\\n  ' + job + ':\\n    needs: script\\n'), job + ' waits for the tests');
  assert.match(wf, /needs: \[android, windows, script\]/);
  assert.match(wf, /- run: npm test/);
  assert.match(wf, /APP_VERSION/);
  for (const f of ['PotLuck-$VERSION.apk', 'PotLuck-Setup-$VERSION.exe', 'PotLuck-$VERSION-portable.exe', 'potluck-script.json']) assert.ok(wf.includes(f), f);
  assert.match(wf, /--title "PotLuck \$TAG"/);
  // Secrets only by name, never a value.
  assert.doesNotMatch(wf, /password\s*[:=]\s*['"]?\w/i);
  assert.match(read('apps/windows/installer.iss'), /OutputBaseFilename=PotLuck-Setup-\{#AppVersion\}/);
  assert.match(read('apps/windows/installer.iss'), /PrivilegesRequired=lowest/);
});

test('the signing key and other private files are never part of the project', () => {
  const ignore = read('.gitignore');
  for (const p of ['signing/', '*.p12', '*.jks', '*.keystore', '.clasp.json', '.clasprc.json', 'dev/data.json']) assert.ok(ignore.split(/\r?\n/).includes(p), p + ' is ignored');
});

test('every picture and link in the setup guide and family card is there', () => {
  for (const doc of ['docs/SETUP-GUIDE.md', 'docs/FAMILY-CARD.md']) {
    const text = read(doc);
    for (const m of text.matchAll(/(?:src="|\]\()(?!https?:|#)([^")#]+)/g)) {
      if (m[1] === 'TEMPLATE_COPY_URL') continue;
      assert.ok(fs.existsSync(path.join(ROOT, 'docs', m[1])), doc + ' points to ' + m[1] + ', which is missing');
    }
    for (const m of text.matchAll(/\]\(#([a-z0-9-]+)\)/g)) {
      const heads = [...text.matchAll(/^#+ (.+)$/gm)].map((h) => h[1].toLowerCase().replace(/[^a-z0-9 -]/g, '').replace(/ /g, '-'));
      assert.ok(heads.includes(m[1]), doc + ': no heading for #' + m[1]);
    }
  }
  assert.match(read('README.md'), /docs\/SETUP-GUIDE\.md/);
  assert.match(read('docs/releases/v2.0.0.md'), /SETUP-GUIDE\.md/);
});

test('the template link, once set, is a Google Sheets "make a copy" link and is used everywhere', () => {
  const url = read('apps/shared/config.js').match(/templateCopyUrl: '([^']*)'/)[1];
  if (!url) return;
  assert.match(url, /^https:\/\/docs\.google\.com\/spreadsheets\/d\/[\w-]+\/copy$/);
  assert.ok(read('docs/SETUP-GUIDE.md').includes(url), 'the guide uses the template link');
  assert.ok(!read('docs/SETUP-GUIDE.md').includes('TEMPLATE_COPY_URL'));
});
