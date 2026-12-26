/**
 * dev/fakes.js — tiny stand-ins for the Google services PotLuck uses, so the
 * whole server can run on a laptop for testing (no Google account needed).
 * Only what PotLuck calls is implemented. This file is never deployed.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const SRC = path.join(__dirname, '..', 'src');

function pad(n, w = 2) { return String(n).padStart(w, '0'); }

function formatDate(date, tz, pattern) {
  // Everything in India time (UTC+5:30)
  const d = new Date(date.getTime() + 330 * 60000);
  const map = {
    yyyy: d.getUTCFullYear(), MM: pad(d.getUTCMonth() + 1), dd: pad(d.getUTCDate()),
    HH: pad(d.getUTCHours()), mm: pad(d.getUTCMinutes()), ss: pad(d.getUTCSeconds())
  };
  return pattern.replace(/yyyy|MM|dd|HH|mm|ss/g, (t) => map[t]);
}

class FakeRange {
  constructor(sheet, r, c, nr, nc) { Object.assign(this, { sheet, r, c, nr, nc }); }
  getValues() {
    const out = [];
    for (let i = 0; i < this.nr; i++) {
      const row = this.sheet.data[this.r - 1 + i] || [];
      const vals = [];
      for (let j = 0; j < this.nc; j++) { const v = row[this.c - 1 + j]; vals.push(v === undefined ? '' : v); }
      out.push(vals);
    }
    return out;
  }
  setValues(values) {
    if (values.length !== this.nr || values.some((r) => r.length !== this.nc)) throw new Error('setValues: size mismatch');
    values.forEach((row, i) => {
      const ri = this.r - 1 + i;
      if (ri + 1 > this.sheet.maxRows) throw new Error('setValues: beyond sheet rows (' + (ri + 1) + ' > ' + this.sheet.maxRows + ')');
      this.sheet.data[ri] = this.sheet.data[ri] || [];
      row.forEach((v, j) => {
        if (typeof v === 'string' && v.startsWith("'")) v = v.slice(1); // Sheets hides the leading apostrophe
        this.sheet.data[ri][this.c - 1 + j] = v;
      });
    });
    return this;
  }
  clearContent() {
    for (let i = 0; i < this.nr; i++) {
      const row = this.sheet.data[this.r - 1 + i];
      if (row) for (let j = 0; j < this.nc; j++) row[this.c - 1 + j] = '';
    }
    return this;
  }
  setNumberFormat() { return this; }
  setFontWeight() { return this; }
}

class FakeSheet {
  constructor(name, data, maxRows) { this.name = name; this.data = data || []; this.maxRows = maxRows || 1000; this.hidden = false; }
  getName() { return this.name; }
  getDataRange() { return this.getRange(1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
  getLastRow() {
    for (let i = this.data.length - 1; i >= 0; i--) if ((this.data[i] || []).some((v) => v !== '' && v !== undefined && v !== null)) return i + 1;
    return 0;
  }
  getLastColumn() { return this.data.reduce((m, r) => { let l = 0; (r || []).forEach((v, j) => { if (v !== '' && v !== undefined) l = j + 1; }); return Math.max(m, l); }, 0); }
  getMaxRows() { return this.maxRows; }
  insertRowsAfter(after, n) { this.maxRows += n; return this; }
  getRange(r, c, nr = 1, nc = 1) { return new FakeRange(this, r, c, nr, nc); }
  setFrozenRows() { return this; }
  hideSheet() { this.hidden = true; return this; }
  showSheet() { this.hidden = false; return this; }
  isSheetHidden() { return this.hidden; }
}

class FakeBook {
  constructor(id, json) {
    this.id = id;
    this.sheets = [];
    this.drive = (json && json.drive) || { folders: {}, files: {} }; // pictures kept in "Drive"
    this.props = (json && json.props) || {}; // the script's private properties
    if (json) json.sheets.forEach((s) => this.sheets.push(new FakeSheet(s.name, s.data, s.maxRows)));
    else this.sheets.push(new FakeSheet('Sheet1'));
  }
  getId() { return this.id; }
  getName() { return 'PotLuck (local preview)'; }
  getSheetByName(n) { return this.sheets.find((s) => s.name === n) || null; }
  getSheets() { return this.sheets.slice(); }
  insertSheet(n) { const s = new FakeSheet(n); this.sheets.push(s); return s; }
  deleteSheet(s) { this.sheets = this.sheets.filter((x) => x !== s); }
  toJSON() { return { sheets: this.sheets.map((s) => ({ name: s.name, data: s.data, maxRows: s.maxRows })), drive: this.drive, props: this.props }; }
}

class FakeBlob {
  constructor(bytes, type, name) { this.bytes = bytes; this.type = type; this.name = name; }
  getBytes() { return Array.from(this.bytes); }
  getContentType() { return this.type; }
  setName(n) { this.name = n; return this; }
  getName() { return this.name; }
  // In the preview, "PDF" stays HTML so it can be viewed in the browser.
  getAs() { return new FakeBlob(this.bytes, this.type, this.name); }
}

/** Just enough of Google Drive for pictures: folders, files, the bin. */
function fakeDrive(book) {
  const D = book.drive;
  const fileObj = (id) => {
    const f = D.files[id];
    if (!f) throw new Error('File not found: ' + id);
    return {
      getId: () => id,
      getName: () => f.name,
      isTrashed: () => !!f.trashed,
      setTrashed: (t) => { f.trashed = !!t; },
      getBlob: () => new FakeBlob(Buffer.from(f.b64, 'base64'), f.mime, f.name)
    };
  };
  const folderObj = (id) => ({
    getId: () => id,
    getName: () => D.folders[id].name,
    isTrashed: () => !!D.folders[id].trashed,
    createFile: (blob) => {
      const fid = 'file-' + crypto.randomUUID();
      D.files[fid] = { name: blob.getName(), mime: blob.getContentType(), b64: Buffer.from(blob.bytes).toString('base64'), folder: id, trashed: false };
      return fileObj(fid);
    }
  });
  return {
    createFolder: (name) => { const id = 'folder-' + crypto.randomUUID(); D.folders[id] = { name, trashed: false }; return folderObj(id); },
    getFolderById: (id) => { if (!D.folders[id]) throw new Error('Folder not found'); return folderObj(id); },
    getFileById: (id) => fileObj(id)
  };
}

function createGlobals(book) {
  const cache = new Map();
  const signed = (buf) => Array.from(buf).map((b) => (b > 127 ? b - 256 : b));
  return {
    console,
    Logger: { log: (...a) => console.log('[Logger]', ...a) },
    SpreadsheetApp: { getActive: () => book, openById: () => book, flush: () => {} },
    LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock: () => {}, releaseLock: () => {} }) },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (cache.has(k) ? cache.get(k) : null),
        put: (k, v) => cache.set(k, v),
        remove: (k) => cache.delete(k),
        removeAll: (ks) => ks.forEach((k) => cache.delete(k))
      })
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' },
      Charset: { UTF_8: 'utf8' },
      computeDigest: (alg, text) => signed(crypto.createHash('sha256').update(String(text), 'utf8').digest()),
      getUuid: () => crypto.randomUUID(),
      base64Encode: (bytes) => Buffer.from(bytes.map((b) => b & 255)).toString('base64'),
      base64Decode: (s) => signed(Buffer.from(String(s), 'base64')),
      newBlob: (data, type, name) => new FakeBlob(Array.isArray(data) ? Buffer.from(data.map((b) => b & 255)) : Buffer.from(String(data), 'utf8'), type, name),
      formatDate,
      sleep: () => {}
    },
    Session: { getScriptTimeZone: () => 'Asia/Kolkata', getEffectiveUser: () => ({ getEmail: () => 'owner@example.com' }) },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (text) => { const o = { text, mime: 'text/plain', setMimeType: (m) => { o.mime = m; return o; }, getContent: () => text }; return o; }
    },
    DriveApp: fakeDrive(book),
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (Object.prototype.hasOwnProperty.call(book.props, k) ? book.props[k] : null),
        setProperty: (k, v) => { book.props[k] = String(v); },
        deleteProperty: (k) => { delete book.props[k]; }
      })
    },
    ScriptApp: {
      getOAuthToken: () => 'fake-token',
      getScriptId: () => 'fake-script-id',
      getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/AKfycbPREVIEWpreviewPREVIEW0000000000/exec' }),
      getProjectTriggers: () => [],
      deleteTrigger: () => {},
      newTrigger: () => { const c = { timeBased: () => c, everyWeeks: () => c, onWeekDay: () => c, atHour: () => c, create: () => c }; return c; },
      WeekDay: { SUNDAY: 'SUNDAY' }
    }
  };
}

/** Load every src/*.js file into a sandbox and return it (like one Apps Script project). */
function createServer(dataFile) {
  let book;
  if (dataFile && fs.existsSync(dataFile)) book = new FakeBook('local', JSON.parse(fs.readFileSync(dataFile, 'utf8')));
  else book = new FakeBook('local');
  const ctx = vm.createContext(createGlobals(book));
  // Load in reverse alphabetical order on purpose: proves the code does not depend on file order.
  fs.readdirSync(SRC).filter((f) => f.endsWith('.js')).sort().reverse().forEach((f) => {
    vm.runInContext(fs.readFileSync(path.join(SRC, f), 'utf8'), ctx, { filename: f });
  });
  // Things only real Google can do, replaced with local versions:
  vm.runInContext(`
    receiptPdfDocGoogle_ = receiptPdfDoc_;       // kept for the strict Google Docs test
    receiptPdfDoc_ = receiptPdfHtml_;            // preview shows the receipt as HTML
    reportPdfDocGoogle_ = reportPdfDoc_;
    reportPdfDoc_ = reportPdfHtml_;
    exportExcel_ = function () {                 // preview gives a .json instead of Excel
      var out = {};
      DATA_TABLES.forEach(function (t) { out[t] = Db.rows(t).map(clean_); });
      var bytes = Utilities.newBlob(JSON.stringify(out, null, 2), 'application/json').getBytes();
      return { name: 'PotLuck data (preview).json', mime: 'application/json', base64: Utilities.base64Encode(bytes) };
    };
    runBackup_ = function () {
      var when = Db.fmtDate(new Date(), 'dd-MM-yyyy HH:mm');
      withLock_(function () { setSetting_('lastBackup', when + ' (preview: nothing copied)'); });
      return when;
    };
  `, ctx);
  return {
    ctx,
    book,
    call: (token, action, payload) => JSON.parse(ctx.api(token, action, payload)),
    run: (src) => vm.runInContext(src, ctx),
    save: () => { if (dataFile) fs.writeFileSync(dataFile, JSON.stringify(book.toJSON())); }
  };
}

module.exports = { createServer, FakeBook };
