// Tests for the QR code maker (src/AppQr.html): known values from the QR
// standard, and a separate reader that decodes every code back to its text.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'AppQr.html'), 'utf8').replace(/<\/?script>/g, '');
const ctx = vm.createContext({ unescape, encodeURIComponent });
vm.runInContext(src + '\nthis.QR = QR;', ctx);
const QR = ctx.QR;
const T = QR._test;

test('Reed-Solomon matches the standard "HELLO WORLD" 1-M example', () => {
  const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
  assert.deepEqual(Array.from(T.rsRemainder(data, T.rsDivisor(10))), [196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
});

test('alignment pattern positions match the standard table', () => {
  assert.deepEqual(Array.from(T.alignmentPositions(2)), [6, 18]);
  assert.deepEqual(Array.from(T.alignmentPositions(7)), [6, 22, 38]);
  assert.deepEqual(Array.from(T.alignmentPositions(8)), [6, 24, 42]);
  assert.deepEqual(Array.from(T.alignmentPositions(32)), [6, 34, 60, 86, 112, 138]);
});

function formatOf(m) {
  let bits = 0;
  const at = [];
  for (let i = 0; i <= 5; i++) at.push([8, i]);
  at.push([8, 7], [8, 8], [7, 8]);
  for (let i = 9; i < 15; i++) at.push([14 - i, 8]);
  at.forEach(([x, y], i) => { if (m[y][x]) bits |= 1 << i; });
  return bits;
}

test('format bits for level M match the standard table', () => {
  // Level M, mask 0 is 101010000010010 in the standard's table.
  const { ver, words } = T.encodeData([65]);
  const m = T.build(ver, T.withEcc(ver, words), 0);
  assert.equal(formatOf(m), 0b101010000010010);
});

test('version 7 information bits match the standard', () => {
  const text = 'x'.repeat(110); // needs version 7 at level M
  const { ver, words } = T.encodeData(Array.from(Buffer.from(text)));
  assert.equal(ver, 7);
  const m = T.build(ver, T.withEcc(ver, words), 0);
  const size = m.length;
  let bits = 0;
  for (let i = 0; i < 18; i++) if (m[Math.floor(i / 3)][size - 11 + i % 3]) bits |= 1 << i;
  assert.equal(bits, 0x07C94);
});

// ---- an independent reader
const ECC = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26];
const BLK = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16];
function isFunction(ver, x, y) {
  const size = ver * 4 + 17;
  if (x === 6 || y === 6) return true;
  if ((x < 9 && y < 9) || (x >= size - 8 && y < 9) || (x < 9 && y >= size - 8)) return true;
  if (ver >= 7 && ((x >= size - 11 && x < size - 8 && y < 6) || (y >= size - 11 && y < size - 8 && x < 6))) return true;
  const al = T.alignmentPositions(ver), n = al.length;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) continue;
    if (Math.abs(x - al[i]) <= 2 && Math.abs(y - al[j]) <= 2) return true;
  }
  return false;
}
const MASKS = [
  (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => (x * y) % 2 + (x * y) % 3 === 0,
  (x, y) => ((x * y) % 2 + (x * y) % 3) % 2 === 0, (x, y) => ((x + y) % 2 + (x * y) % 3) % 2 === 0
];
function read(m) {
  const size = m.length, ver = (size - 17) / 4;
  const fmt = formatOf(m) ^ 0x5412;
  assert.equal(fmt >>> 13, 0, 'level M');
  const mask = (fmt >>> 10) & 7;
  const bits = [];
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < size; v++) for (let c = 0; c < 2; c++) {
      const x = right - c, y = ((right + 1) & 2) === 0 ? size - 1 - v : v;
      if (!isFunction(ver, x, y)) bits.push(m[y][x] !== MASKS[mask](x, y) ? 1 : 0);
    }
  }
  const raw = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) raw.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  const nb = BLK[ver], ecc = ECC[ver], total = raw.length, nShort = nb - total % nb, shortLen = Math.floor(total / nb);
  // Short blocks have one data byte fewer: they skip the last data position.
  const dataLen = shortLen + 1 - ecc;
  const blocks = Array.from({ length: nb }, () => []);
  let k = 0;
  for (let i = 0; i < shortLen + 1; i++) {
    for (let b = 0; b < nb; b++) {
      if (i === dataLen - 1 && b < nShort) continue;
      blocks[b].push(raw[k++]);
    }
  }
  const data = [];
  blocks.forEach((bytes, b) => {
    const dl = b < nShort ? dataLen - 1 : dataLen;
    const d = bytes.slice(0, dl), e = bytes.slice(dl);
    assert.deepEqual(Array.from(T.rsRemainder(d, T.rsDivisor(ecc))), e, 'error correction checks out');
    data.push(...d);
  });
  const all = data.map((w) => w.toString(2).padStart(8, '0')).join('');
  assert.equal(all.slice(0, 4), '0100', 'byte mode');
  const cb = ver <= 9 ? 8 : 16;
  const len = parseInt(all.slice(4, 4 + cb), 2);
  const out = [];
  for (let i = 0; i < len; i++) out.push(parseInt(all.slice(4 + cb + i * 8, 12 + cb + i * 8), 2));
  return Buffer.from(out).toString('utf8');
}

test('every QR code reads back to its text (several sizes)', () => {
  const link = 'https://script.google.com/macros/s/AKfycbx0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUV/exec#join=K7MQ2XPA';
  [link, 'A', 'PotLuck ₹ join', 'y'.repeat(60), 'z'.repeat(200), link + link].forEach((t) => {
    assert.equal(read(QR.matrix(t)), t);
  });
});
