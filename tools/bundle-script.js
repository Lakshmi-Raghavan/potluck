/**
 * tools/bundle-script.js: packs src/ into potluck-script.json for a GitHub
 * Release. The "PotLuck › Update PotLuck" menu in an owner's Sheet reads this
 * file to install a new version (Apps Script API "projects.updateContent").
 *
 *   node tools/bundle-script.js [out-file]
 */
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'src');
const out = process.argv[2] || path.join(__dirname, '..', 'dist', 'potluck-script.json');

const files = fs.readdirSync(SRC).sort().map((f) => {
  const ext = path.extname(f);
  const name = path.basename(f, ext);
  const source = fs.readFileSync(path.join(SRC, f), 'utf8');
  if (ext === '.js') return { name, type: 'SERVER_JS', source };
  if (ext === '.html') return { name, type: 'HTML', source };
  if (f === 'appsscript.json') return { name: 'appsscript', type: 'JSON', source };
  return null;
}).filter(Boolean);

const m = /var APP_VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(SRC, 'Code.js'), 'utf8'));
if (!m) throw new Error('APP_VERSION not found in Code.js');
if (!files.some((f) => f.type === 'JSON')) throw new Error('appsscript.json missing');

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify({ app: 'PotLuck', version: m[1], files }));
console.log('Wrote ' + out + ' (' + files.length + ' files, version ' + m[1] + ')');
