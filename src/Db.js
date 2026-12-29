/**
 * Db.js — the data layer.
 *
 * Every "table" is one tab in the owner's Google Sheet. Row 1 holds the column
 * names. Columns are matched by name, not position, so adding a column later
 * never breaks old data.
 *
 * Each sheet is read with ONE getValues() call and kept in memory for the rest
 * of the request.
 */

/** Column types: text, date (YYYY-MM-DD), month (YYYY-MM), time (HH:mm), num, bool, json */
var COMMON_COLS = {
  createdBy: 'text', createdAt: 'text', updatedBy: 'text', updatedAt: 'text',
  deleted: 'bool', isSample: 'bool'
};

var SCHEMA = {
  // ---- system tables (never sent to the browser as-is, never exported) ----
  Settings: { system: true, cols: { key: 'text', value: 'json' } },
  Users: { system: true, cols: {
    id: 'text', name: 'text', salt: 'text', pinHash: 'text', role: 'text', active: 'bool',
    isPartner: 'bool', sharePct: 'num', failedCount: 'num', lockedUntil: 'num',
    createdAt: 'text', updatedAt: 'text', isSample: 'bool',
    photo: 'text', // a small 128x128 JPEG (data URL), shrunk on the phone; private like the rest of this tab
    // 2.0: joining with a code. status: 'active' (or empty, before 2.0), 'pending' (waiting for the
    // Admin) or 'rejected'. Only hashes of the waiting phone's token and of a PIN reset link are kept.
    status: 'text', joinedAt: 'text', joinTokenHash: 'text', resetHash: 'text', resetUntil: 'num',
    canInvest: 'bool' // 2.11: not an Admin, but may type the cash partners bring in
  } },
  Sessions: { system: true, cols: { tokenHash: 'text', userId: 'text', createdAt: 'text', expiresAt: 'num' } },
  Audit: { system: true, cols: {
    at: 'text', userId: 'text', userName: 'text', action: 'text', table: 'text',
    recordId: 'text', oldValue: 'text', newValue: 'text'
  } },

  // ---- business data ----
  // kind: 'direct' (money comes straight to us; commissionPct is an optional fee) or 'platform'
  // (an app that pays us later; its % columns are no longer used since 2.9). isShop marks the direct channel that receipts are recorded in.
  Channels: { cols: {
    id: 'text', name: 'text', commissionPct: 'num', isShop: 'bool', active: 'bool', sortOrder: 'num',
    paymentPct: 'num', gstOnFeesPct: 'num', tdsPct: 'num', gstDeductPct: 'num', kind: 'text'
  } },
  // 2.0: partners share the profit. Separate from logins: a partner may have a login (userId) or not (an investor).
  Partners: { cols: { id: 'text', name: 'text', userId: 'text', invested: 'num', joinedOn: 'date', sharePct: 'num', sortOrder: 'num', active: 'bool' } },
  // 2.1: piecesPerSet = pieces in one set sold (3 idlis); lowSets = warn when this many sets or fewer are left. 0 = not set.
  MenuItems: { cols: { id: 'text', name: 'text', shopPrice: 'num', channelPrices: 'json', active: 'bool', sortOrder: 'num',
    piecesPerSet: 'num', lowSets: 'num', piecePrice: 'num',
    foodCost: 'num', // 2.11: what it costs to make one, only for the profit-on-each-item page. 0 = not typed.
    countFrom: 'text' } }, // 2.5: another item whose count this one uses (Podi Idli from Idli); '' = its own count // 2.2: piecePrice = price of one loose piece; 0 = set price / pieces
  // 2.1: how many PIECES of an item were made on a day (one row for each day and item). Sales take sets away from it.
  // 2.3: perSet, setPrice and piecePrice are that day's own, so food taken home keeps its cost when the menu changes later. 0 = use the menu.
  DayCounts: { cols: { id: 'text', date: 'date', menuItemId: 'text', pieces: 'num', perSet: 'num', setPrice: 'num', piecePrice: 'num' } },
  Sales: { cols: {
    id: 'text', date: 'date', menuItemId: 'text', itemName: 'text', channelId: 'text', channelName: 'text',
    qty: 'num', price: 'num', commissionPct: 'num', receiptId: 'text', note: 'text',
    // 2.2: loose pieces sold (on a receipt, or in Day Sales). qty is then that part of a set (1 of 2 pieces = 0.5) and price is for a full set,
    // so every total, count and report adds up without knowing about pieces.
    pieces: 'num',
    // 2.4: how it was paid: 'Cash', 'UPI' (GPay), 'Both' (upi = the GPay part in ₹), or '' (not said; apps, receipts and older sales).
    pay: 'text', upi: 'num'
  } },
  // 2.4: a day's sales typed before Cash and GPay could be chosen, split by hand. total = what was split.
  DayMoney: { cols: { id: 'text', date: 'date', total: 'num', upi: 'num' } },
  OtherIncome: { cols: { id: 'text', date: 'date', description: 'text', amount: 'num' } },
  Expenses: { cols: {
    id: 'text', date: 'date', kind: 'text', description: 'text', amount: 'num', months: 'num', paidBy: 'text',
    // 2.8: paidBy is a login, a partner (who may have no login), 'cash', or 'split': then paidSplit = [{ id, amount }].
    // months 0 = a deposit that comes back, never a cost (2.9). spreadFrom = the first month a one-time purchase is counted in ('' = the month it was bought).
    // 2.10: invest = something that stays in the business, so it counts as the investment of whoever paid for it.
    paidSplit: 'json', spreadFrom: 'month', invest: 'bool',
    note: 'text' // 2.12: anything worth remembering, e.g. what was in "Vegetables" that day
  } },
  // 2.10: money a partner brought in as one amount. Not income: it is their investment.
  Capital: { cols: { id: 'text', date: 'date', partnerId: 'text', amount: 'num', note: 'text' } },
  BillTemplates: { cols: {
    id: 'text', name: 'text', usualAmount: 'num', startMonth: 'month', endMonth: 'month', paidBy: 'text', active: 'bool'
  } },
  Bills: { cols: { id: 'text', templateId: 'text', name: 'text', month: 'month', amount: 'num', paidBy: 'text', note: 'text', paidSplit: 'json' } },
  // 2.11: unit = what it is bought in (Calc.UNITS), rate = its price for one unit, useIn 'pcs' = bought in that unit but counted and used in pieces.
  // The alert level, adjustments and usage rules are in what it is counted in (Calc.countUnit).
  StockItems: { cols: { id: 'text', name: 'text', unit: 'text', alertLevel: 'num', active: 'bool', rate: 'num', useIn: 'text',
    byBuy: 'bool' // 2.13: not counted: buying it again means the last purchase is used up (see Calc.stockLedger)
  } },
  StockPurchases: { cols: {
    id: 'text', date: 'date', stockItemId: 'text', qty: 'num', totalCost: 'num', paidBy: 'text', note: 'text', paidSplit: 'json',
    unit: 'text', rate: 'num', pieces: 'num' // 2.11: qty is in this unit ('' = the item's), at this rate; pieces = counted by hand (0 = not counted)
  } },
  // kind '' = an adjustment (damaged, wasted, recount); kind 'packing' = extra packing used that day (Day Sales)
  StockAdjust: { cols: { id: 'text', date: 'date', stockItemId: 'text', qty: 'num', reason: 'text', kind: 'text' } },
  UsageRules: { cols: { id: 'text', menuItemId: 'text', stockItemId: 'text', qtyPerUnit: 'num' } },
  // 2.9: what an app (Swiggy, Zomato) paid us: amount, on payoutDate. The other money columns are statements typed before 2.9.
  Payouts: { cols: {
    id: 'text', channelId: 'text', fromDate: 'date', toDate: 'date', payoutDate: 'date',
    customerPaid: 'num', commission: 'num', paymentCharges: 'num', complaints: 'num',
    gstDeduct: 'num', tds: 'num', gst18: 'num', ads: 'num', other: 'num', bankAmount: 'num', note: 'text', amount: 'num'
  } },
  Receipts: { cols: {
    id: 'text', number: 'text', seq: 'num', date: 'date', time: 'time', customerName: 'text', customerPhone: 'text',
    lines: 'json', discount: 'num', total: 'num', paymentMode: 'text', extraDetails: 'text', business: 'json',
    pageSize: 'text', recordSales: 'bool', status: 'text', voidReason: 'text',
    packing: 'json', // [{stockItemId, qty}] chosen on Make Receipt; for us only, never printed
    // The offer: 'flat' (₹ off) or 'percent' (% off the subtotal), what was typed, and its label.
    // `discount` keeps the money taken off. Receipts made before 1.3 have only `discount`.
    offerType: 'text', offerValue: 'num', offerLabel: 'text',
    // 2.0: cash only. What the customer handed over, and the change given back (blank for UPI and card).
    cashReceived: 'num', changeReturned: 'num',
    // 2.5: an online order (paymentMode 'App'): which app, its name as printed, and what the app paid for it (blank until typed)
    appChannelId: 'text', appName: 'text', received: 'num',
    // 2.6: paid partly in cash and partly by UPI (paymentMode 'Both'): the UPI part in ₹; the rest is cash
    upiPart: 'num',
    remarks: 'text' // 2.7: our note, printed below the amount in words ("Advance ₹500 paid, balance ₹700")
  } }
};

/**
 * Bump this whenever a column is added above. The first save (or app open)
 * after an update adds the missing columns to the owner's Sheet, so old data
 * keeps working without anyone running initialize again.
 */
var SCHEMA_VERSION = '2.13';

/** Tables that hold business data (sent to the app, exported to Excel). */
var DATA_TABLES = Object.keys(SCHEMA).filter(function (t) { return !SCHEMA[t].system; });

var Db = (function () {
  var cache = {};
  var TZ = 'Asia/Kolkata';
  var TEXT_TYPES = { text: 1, date: 1, month: 1, time: 1, json: 1 };

  function ss() { return SpreadsheetApp.getActive(); }

  function columns(name) {
    var s = SCHEMA[name];
    if (!s) throw new Error('Unknown table ' + name);
    var c = {};
    Object.keys(s.cols).forEach(function (k) { c[k] = s.cols[k]; });
    if (!s.system) Object.keys(COMMON_COLS).forEach(function (k) { c[k] = COMMON_COLS[k]; });
    return c;
  }

  /** Stop a value that starts with = + - @ from being treated as a formula. */
  function safeText(s) {
    s = String(s);
    return /^[=+\-@]/.test(s) ? "'" + s : s;
  }

  function fmtDate(d, pattern) { return Utilities.formatDate(d, TZ, pattern); }

  function fromCell(v, type) {
    if (type === 'num') { var n = Number(v); return v === '' || v === null || isNaN(n) ? 0 : n; }
    if (type === 'bool') return v === true || v === 'TRUE' || v === 'true';
    if (v instanceof Date) {
      if (type === 'date') return fmtDate(v, 'yyyy-MM-dd');
      if (type === 'month') return fmtDate(v, 'yyyy-MM');
      if (type === 'time') return fmtDate(v, 'HH:mm');
      return fmtDate(v, 'yyyy-MM-dd HH:mm:ss');
    }
    var s = v === null || v === undefined ? '' : String(v);
    if (/^'[=+\-@]/.test(s)) s = s.slice(1);
    if (type === 'json') {
      if (!s) return null;
      try { return JSON.parse(s); } catch (e) { return null; }
    }
    return s;
  }

  function toCell(v, type) {
    if (type === 'num') { var n = Number(v); return v === '' || v === null || v === undefined || isNaN(n) ? '' : n; }
    if (type === 'bool') return !!v;
    if (type === 'json') return v === null || v === undefined ? '' : JSON.stringify(v);
    if (v === null || v === undefined) return '';
    return safeText(v);
  }

  function sheet(name) {
    var sh = ss().getSheetByName(name);
    if (!sh) { initAll(); sh = ss().getSheetByName(name); }
    return sh;
  }

  function read(name) {
    if (cache[name]) return cache[name];
    var sh = sheet(name);
    var values = sh.getDataRange().getValues(); // one request for a tab, not three: opening the app reads them all
    if (values.length === 1 && values[0].length === 1 && values[0][0] === '') values = [[]]; // an empty tab
    var header = values[0].map(String);
    var types = columns(name);
    var rows = [];
    for (var i = 1; i < values.length; i++) {
      var row = values[i];
      var empty = true;
      for (var j = 0; j < row.length; j++) if (row[j] !== '' && row[j] !== null) { empty = false; break; }
      if (empty) continue;
      var o = { _row: i + 1 };
      for (var k = 0; k < header.length; k++) {
        var t = types[header[k]];
        if (t) o[header[k]] = fromCell(row[k], t);
      }
      rows.push(o);
    }
    cache[name] = { header: header, rows: rows, lastRow: values.length };
    return cache[name];
  }

  function rowValues(name, header, rec) {
    var types = columns(name);
    return header.map(function (h) { return types[h] ? toCell(rec[h], types[h]) : ''; });
  }

  /** Make sure the sheet has room, and new rows are formatted as plain text where needed. */
  function ensureCapacity(sh, name, header, upToRow) {
    var max = sh.getMaxRows();
    if (upToRow <= max) return;
    var add = Math.max(500, upToRow - max);
    sh.insertRowsAfter(max, add);
    applyFormats(sh, name, header, max + 1, add);
  }

  function applyFormats(sh, name, header, fromRow, count) {
    var types = columns(name);
    header.forEach(function (h, i) {
      if (TEXT_TYPES[types[h]]) sh.getRange(fromRow, i + 1, count, 1).setNumberFormat('@');
    });
  }

  /** Add new records at the bottom. Returns the records with _row set. */
  function insert(name, recs) {
    if (!recs.length) return recs;
    var t = read(name);
    var sh = sheet(name);
    var start = t.lastRow + 1;
    ensureCapacity(sh, name, t.header, start + recs.length - 1);
    var values = recs.map(function (r) { return rowValues(name, t.header, r); });
    sh.getRange(start, 1, values.length, t.header.length).setValues(values);
    recs.forEach(function (r, i) { r._row = start + i; t.rows.push(r); });
    t.lastRow = start + recs.length - 1;
    return recs;
  }

  /** Write changed records back to their own rows. */
  function update(name, recs) {
    if (!recs.length) return recs;
    var t = read(name);
    var sh = sheet(name);
    if (recs.length > 6) {
      // One big write is faster than many small ones.
      var all = sh.getRange(2, 1, t.lastRow - 1, t.header.length).getValues();
      recs.forEach(function (r) { all[r._row - 2] = rowValues(name, t.header, r); });
      sh.getRange(2, 1, all.length, t.header.length).setValues(all);
    } else {
      recs.forEach(function (r) {
        sh.getRange(r._row, 1, 1, t.header.length).setValues([rowValues(name, t.header, r)]);
      });
    }
    return recs;
  }

  /** Physically remove rows (only used for sessions and sample data). */
  function removeRows(name, keepFn) {
    var t = read(name);
    var sh = sheet(name);
    var keep = t.rows.filter(keepFn);
    if (keep.length === t.rows.length) return 0;
    var removed = t.rows.length - keep.length;
    if (t.lastRow > 1) sh.getRange(2, 1, t.lastRow - 1, t.header.length).clearContent();
    if (keep.length) {
      sh.getRange(2, 1, keep.length, t.header.length)
        .setValues(keep.map(function (r) { return rowValues(name, t.header, r); }));
    }
    keep.forEach(function (r, i) { r._row = i + 2; });
    t.rows = keep;
    t.lastRow = keep.length + 1;
    return removed;
  }

  /** Create every tab, add any missing columns. Safe to run many times. */
  function initAll() {
    var book = ss();
    Object.keys(SCHEMA).forEach(function (name) {
      var sh = book.getSheetByName(name);
      if (!sh) sh = book.insertSheet(name);
      var want = Object.keys(columns(name));
      var lc = sh.getLastColumn();
      var have = lc > 0 ? sh.getRange(1, 1, 1, lc).getValues()[0].map(String) : [];
      var missing = want.filter(function (c) { return have.indexOf(c) < 0; });
      if (missing.length) {
        sh.getRange(1, have.length + 1, 1, missing.length).setValues([missing]);
        have = have.concat(missing);
        sh.getRange(1, 1, 1, have.length).setFontWeight('bold');
        sh.setFrozenRows(1);
        var rows = sh.getMaxRows();
        if (rows > 1) applyFormats(sh, name, have, 2, rows - 1);
      }
      if (SCHEMA[name].system && name !== 'Settings') sh.hideSheet();
    });
    // Remove the empty default tab that a new spreadsheet comes with.
    ['Sheet1', 'Sheet 1'].forEach(function (n) {
      var s = book.getSheetByName(n);
      if (s && s.getLastRow() === 0 && book.getSheets().length > 1) book.deleteSheet(s);
    });
    cache = {};
  }

  function clearCache() { cache = {}; }

  return {
    columns: columns, read: read, rows: function (n) { return read(n).rows; },
    insert: insert, update: update, removeRows: removeRows, initAll: initAll,
    clearCache: clearCache, safeText: safeText, fmtDate: fmtDate, TZ: TZ
  };
})();

/** Plain copy of a record without the internal _row field. */
function clean_(rec) {
  var o = {};
  Object.keys(rec).forEach(function (k) { if (k !== '_row') o[k] = rec[k]; });
  return o;
}

/** Read a setting value (or a default). */
function getSetting_(key, dflt) {
  var r = Db.rows('Settings').filter(function (x) { return x.key === key; })[0];
  return r && r.value !== null && r.value !== undefined ? r.value : dflt;
}

/** Save a setting value. Call inside a lock. */
function setSetting_(key, value) {
  var r = Db.rows('Settings').filter(function (x) { return x.key === key; })[0];
  if (r) { r.value = value; Db.update('Settings', [r]); }
  else Db.insert('Settings', [{ key: key, value: value }]);
}
