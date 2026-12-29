/**
 * Code.js — entry points.
 *
 * doGet()      shows the web app (no data inside the page itself).
 * api()        the ONE door every screen talks through. It checks the login
 *              token and the person's role on the server before doing anything.
 * initialize() run once from the Apps Script editor: creates all the tabs.
 */
var APP_VERSION = '2.0.1';

function doGet(e) {
  var p = (e && e.parameter) || {};
  // The PotLuck apps ask a pasted link "who are you?" before connecting to it.
  if (p.potluck === 'info') {
    return ContentService.createTextOutput(JSON.stringify(publicInfo_())).setMimeType(ContentService.MimeType.JSON);
  }
  var page = HtmlService.createTemplateFromFile('Index').evaluate()
    .setTitle('PotLuck')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
  // The browser tab icon. Google only takes it as a web address, so it is the PotLuck ring
  // from the public PotLuck project on GitHub (a picture only: nothing is sent there).
  try { page.setFaviconUrl(FAVICON_URL_); } catch (e) { /* no icon is fine */ }
  return page;
}
var FAVICON_URL_ = 'https://raw.githubusercontent.com/Lakshmi-Raghavan/potluck/main/assets/brand/icon-64.png';

/**
 * What anyone with the link may know: that it is PotLuck, the business name
 * and logo (both are on the login screen anyway) and whether joining is on.
 * Before setup is finished it also says which Google account owns the data,
 * so the owner can check it. After setup that is never shown.
 */
function publicInfo_() {
  var hasTabs = !!SpreadsheetApp.getActive().getSheetByName('Users');
  var ready = hasTabs && Db.rows('Users').some(function (u) { return u.role === 'Admin' && u.active; });
  var out = { app: 'PotLuck', version: APP_VERSION, ready: ready };
  if (ready) {
    var b = getSetting_('business', {});
    out.name = b.name || '';
    out.logo = readImage_(logoMeta_());
    out.joining = joiningOn_();
  } else {
    try { out.ownerEmail = Session.getEffectiveUser().getEmail() || ''; } catch (err) { out.ownerEmail = ''; }
  }
  return out;
}

/** Used by Index.html to pull in the other HTML files. */
function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

/** The calculation module is shared by server and browser: this sends its source to the page. */
function calcSource() {
  return 'var Calc = (' + CalcFactory.toString() + ')();';
}

/** Run this once from the editor (select "initialize", press Run). */
function initialize() {
  Db.initAll();
  Logger.log('PotLuck is ready. All tabs are created.');
}

/** An error whose message is safe and helpful to show to the person using the app. */
function userError_(msg, code) {
  var e = new Error(msg);
  e.userMessage = msg;
  e.code = code || 'user';
  return e;
}

/** Only one person can write at a time. Others wait (up to 25 seconds). */
function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) throw userError_('The app is busy saving someone else\'s entry. Please try again.');
  try {
    Db.clearCache(); // read fresh data now that we hold the lock
    ensureSchema_();
    return fn();
  } finally {
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
}

/** Add any columns a newer version needs (see SCHEMA_VERSION in Db.js). Call inside the lock. */
function ensureSchema_() {
  if (!SpreadsheetApp.getActive().getSheetByName('Settings')) return; // a brand-new Sheet: setup creates everything
  if (getSetting_('schemaVersion', '') === SCHEMA_VERSION) return;
  Db.initAll();
  // 1.2: delivery channels get default payout rates, once. Only GST on fees has a default (18%); the rest start at 0.
  if (!getSetting_('payoutRatesSet', false)) {
    var chans = Db.rows('Channels').filter(function (c) { return !c.isShop && !c.gstOnFeesPct; });
    chans.forEach(function (c) { c.gstOnFeesPct = 18; });
    if (chans.length) Db.update('Channels', chans);
    setSetting_('payoutRatesSet', true);
  }
  // 1.3: every channel gets a type. Before 1.3 the shop was the only direct channel and every
  // other channel was a delivery app with payouts, so that is what they become.
  var untyped = Db.rows('Channels').filter(function (c) { return c.kind !== 'direct' && c.kind !== 'platform'; });
  untyped.forEach(function (c) { c.kind = c.isShop ? 'direct' : 'platform'; });
  if (untyped.length) Db.update('Channels', untyped);
  // 2.0: people who were in the shares become partners, with the same %.
  movePartners_();
  // 2.9: purchases entered so far are spread by how long they last, once. Where someone chose a number of months
  // (not 1 month, and not the financial year PotLuck gave), that choice stays.
  if (!getSetting_('spreadsFitted', false)) {
    fitSpreads_(null, function (r, start) {
      var y = Calc.yearSpread(r.date, start);
      return r.months === 1 || (r.spreadFrom === y.from && r.months === y.months);
    });
    setSetting_('spreadsFitted', true);
  }
  // 2.10: things that stay in the business become the investment of whoever paid, once; and the amount typed for a
  // partner before becomes a dated entry in the Capital tab.
  if (!getSetting_('investMarked', false)) {
    fitSpreads_(null, function (r, start) { // words PotLuck knows only now, where the spread was its own
      var y = Calc.yearSpread(r.date, start);
      return /\bstools?\b|\bbench|decor|curtain|partition|flooring|fitting|\bsofa|\bmirror|\bclock/i.test(r.description) && r.spreadFrom === y.from && r.months === y.months;
    });
    var things = liveRows_('Expenses').filter(function (r) { return r.kind === 'onetime' && !r.invest && Calc.fitSpread(r, '').asset; });
    things.forEach(function (r) { r.invest = true; });
    Db.update('Expenses', things);
    var gave = liveRows_('Partners').filter(function (x) { return x.invested > 0; }), now = Auth.stamp();
    Db.insert('Capital', gave.map(function (x) {
      return { id: Auth.randomId(), date: Calc.isISODate(x.joinedOn) ? x.joinedOn : String(x.createdAt || '').slice(0, 10) || Calc.todayISO(), partnerId: x.id, amount: x.invested,
        note: 'Typed earlier under Partners', createdBy: 'auto', createdAt: now, updatedBy: '', updatedAt: '', deleted: false, isSample: !!x.isSample };
    }));
    gave.forEach(function (x) { x.invested = 0; });
    Db.update('Partners', gave);
    setSetting_('investMarked', true);
  }
  // 2.13: stock nobody can count (no usage rule, or bought by weight and never counted) works by purchase from now on, once.
  if (!getSetting_('stockByBuy', false)) {
    var ruled = {}, led = Calc.stockLedger(calcData_());
    liveRows_('UsageRules').forEach(function (r) { ruled[r.stockItemId] = true; });
    var loose = liveRows_('StockItems').filter(function (s) { return !s.byBuy && !s.isSample && (!ruled[s.id] || (led.items[s.id] && led.items[s.id].uncounted.length)); });
    loose.forEach(function (s) { s.byBuy = true; });
    Db.update('StockItems', loose);
    setSetting_('stockByBuy', true);
  }
  setSetting_('schemaVersion', SCHEMA_VERSION);
}

/** Write one line to the audit log. */
function audit_(user, action, table, id, oldVal, newVal) {
  function j(v) {
    if (v === null || v === undefined) return '';
    var s = JSON.stringify(v, function (k, x) { return k === '_row' ? undefined : x; });
    return s.length > 45000 ? s.slice(0, 45000) + '…' : s;
  }
  Db.insert('Audit', [{
    at: Auth.stamp(), userId: user ? user.id : '', userName: user ? user.name : '',
    action: action, table: table, recordId: id || '', oldValue: j(oldVal), newValue: j(newVal)
  }]);
}

/**
 * The single API door. Called from the browser as api(token, action, payload).
 * Always returns a JSON string: {ok:true, data} or {ok:false, error, code}.
 */
function api(token, action, payload) {
  try {
    var h = handlers_()[action];
    if (!h) throw userError_('Unknown request.');
    var ctx = { token: token, user: null };
    if (!h.open) {
      ctx.user = Auth.check(token);
      if (h.admin && ctx.user.role !== 'Admin') throw userError_('Only the Admin can do this.', 'forbidden');
    }
    var data = h.fn(payload || {}, ctx);
    return JSON.stringify({ ok: true, data: data === undefined ? null : data });
  } catch (e) {
    if (!e.userMessage) console.error('PotLuck error in ' + action + ': ' + (e && e.stack || e));
    return JSON.stringify({
      ok: false,
      code: e.code || 'error',
      error: e.userMessage || 'Something went wrong. Please try again.',
      detail: e.userMessage ? '' : String(e && e.message || e)
    });
  }
}

/**
 * Handler registry. Filled the first time it is needed (not when files load),
 * because Apps Script does not promise the order in which files are loaded.
 */
var HANDLERS = null;
function handlers_() {
  if (!HANDLERS) {
    HANDLERS = {};
    defineCoreHandlers_();     // Handlers.js
    defineReceiptHandlers_();  // Receipt.js
    defineExportHandlers_();   // Export.js
    defineSampleHandlers_();   // Sample.js
    defineFileHandlers_();     // Files.js
    defineJoinHandlers_();     // Join.js
  }
  return HANDLERS;
}
function handler_(name, opts, fn) {
  HANDLERS[name] = { open: !!opts.open, admin: !!opts.admin, fn: fn };
}
