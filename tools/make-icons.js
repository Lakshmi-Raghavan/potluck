#!/usr/bin/env node
/*
 * Makes PotLuck's picture icons from assets/brand/potluck-symbol.svg:
 *   - apps/windows/potluck.ico        the Windows app icon (16 to 256 px)
 *   - assets/brand/icon-64.png         the browser tab icon (favicon)
 *   - assets/brand/icon-512.png        a large copy (for the README and anyone who needs one)
 * The ring sits on a light rounded tile, so it stays visible on a dark taskbar or tab bar.
 * (The Android icon is a drawing, not a picture: tools/brand.js makes that one.)
 *
 * It draws with Microsoft Edge (or Chrome) in the background, so it only runs on a computer that
 * has one. Run it after changing the logo:  node tools/make-icons.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const BROWSERS = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
];
const ICO_SIZES = [16, 20, 24, 32, 40, 48, 64, 256];

// ---------------------------------------------------------------- the drawing
function iconSvg(size) {
  const sym = fs.readFileSync(path.join(ROOT, 'assets/brand/potluck-symbol.svg'), 'utf8');
  const inner = sym.replace(/^[\s\S]*?<\/title>/, '').replace(/<\/svg>\s*$/, '');
  // The ring (outer diameter 186 of 256) fills 80% of the tile; the tile has rounded corners.
  const k = (0.8 * 256) / 186;
  const t = 128 - 128 * k;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="${size}" height="${size}">` +
    `<rect width="256" height="256" rx="56" fill="#FFFFFF"/>` +
    `<g transform="translate(${t.toFixed(3)} ${t.toFixed(3)}) scale(${k.toFixed(5)})">${inner}</g></svg>`;
}

// ---------------------------------------------------------------- PNG read and write
function readPng(file) {
  const b = fs.readFileSync(file);
  let pos = 8, w, h, type;
  const idat = [];
  while (pos < b.length) {
    const len = b.readUInt32BE(pos), name = b.toString('ascii', pos + 4, pos + 8), data = b.subarray(pos + 8, pos + 8 + len);
    if (name === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); type = data[9]; if (data[8] !== 8 || data[12]) throw new Error('Unexpected PNG format'); }
    if (name === 'IDAT') idat.push(data);
    pos += 12 + len;
  }
  const bpp = type === 6 ? 4 : 3, raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * bpp, px = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[y * stride + x - bpp] : 0, up = y ? px[(y - 1) * stride + x] : 0, c = x >= bpp && y ? px[(y - 1) * stride + x - bpp] : 0;
      let v = src[x];
      if (f === 1) v += a; else if (f === 2) v += up; else if (f === 3) v += (a + up) >> 1;
      else if (f === 4) { const p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? up : c; }
      px[y * stride + x] = v & 255;
    }
  }
  return { w, h, bpp, px };
}
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c; });
function crc(buf) { let c = -1; for (const x of buf) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const sum = Buffer.alloc(4); sum.writeUInt32BE(crc(body));
  return Buffer.concat([len, body, sum]);
}
/** The top-left size x size corner of a screenshot, as an RGBA PNG. */
function cropPng(img, size) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const s = (y * img.w + x) * img.bpp, o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = img.px[s]; raw[o + 1] = img.px[s + 1]; raw[o + 2] = img.px[s + 2];
      raw[o + 3] = img.bpp === 4 ? img.px[s + 3] : 255;
    }
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head[8] = 8; head[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
/** A Windows .ico that holds PNG pictures (works on Windows Vista and later). */
function makeIco(pngs) {
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let offset = head.length;
  pngs.forEach(({ size, data }, i) => {
    const e = 6 + 16 * i;
    head[e] = size >= 256 ? 0 : size; head[e + 1] = size >= 256 ? 0 : size;
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(data.length, e + 8); head.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...pngs.map((p) => p.data)]);
}

// ---------------------------------------------------------------- drawing with the browser
function sleep(ms) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); }
function draw(browser, size, work) {
  const page = path.join(work, `icon-${size}.html`);
  const shot = path.join(work, `shot-${size}.png`);
  fs.writeFileSync(page, `<!DOCTYPE html><html><body style="margin:0;background:transparent">${iconSvg(size).replace('<svg ', '<svg style="display:block" ')}</body></html>`);
  for (let tries = 0; tries < 5; tries++) {
    try { fs.unlinkSync(shot); } catch (e) { /* not there yet */ }
    try {
      // Its own profile folder, so it never hands the job to a browser window that is already open.
      execFileSync(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + path.join(work, 'profile'), '--hide-scrollbars', '--force-device-scale-factor=1',
        '--default-background-color=00000000', '--window-size=600,600', '--screenshot=' + shot, 'file:///' + page.replace(/\\/g, '/')], { stdio: 'ignore', timeout: 60000 });
    } catch (e) { /* the browser can exit oddly after a screenshot: check for the file instead */ }
    // Edge can finish its work in a background process a moment later: wait for the picture.
    for (let wait = 0; wait < 60; wait++) {
      if (fs.existsSync(shot) && fs.statSync(shot).size > 0) {
        sleep(300); // let it finish writing
        return cropPng(readPng(shot), size);
      }
      sleep(250);
    }
  }
  throw new Error('The browser did not draw the ' + size + ' px icon.');
}

if (require.main === module) {
  const browser = BROWSERS.find((b) => fs.existsSync(b));
  if (!browser) { console.error('Needs Microsoft Edge or Google Chrome to draw the icons.'); process.exit(1); }
  // A work folder inside the project (some computers only let programs write there); removed at the end.
  const work = path.join(ROOT, '.icon-work');
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(work);
  const sizes = [...new Set([...ICO_SIZES, 512])];
  const png = {};
  for (const s of sizes) { png[s] = draw(browser, s, work); process.stdout.write(s + ' '); }
  fs.writeFileSync(path.join(ROOT, 'apps/windows/potluck.ico'), makeIco(ICO_SIZES.map((s) => ({ size: s, data: png[s] }))));
  fs.writeFileSync(path.join(ROOT, 'assets/brand/icon-64.png'), png[64]);
  fs.writeFileSync(path.join(ROOT, 'assets/brand/icon-512.png'), png[512]);
  // Edge may still hold its folder for a moment; the folder is git-ignored, so a leftover does no harm.
  try { fs.rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 }); } catch (e) { /* removed next time */ }
  console.log('\nMade apps/windows/potluck.ico, assets/brand/icon-64.png and assets/brand/icon-512.png');
}

module.exports = { iconSvg, makeIco };
