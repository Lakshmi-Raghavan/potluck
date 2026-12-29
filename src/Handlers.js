/**
 * Handlers.js — what the app can ask the server to do.
 *
 * Every handler runs after api() (Code.js) has checked the login token and,
 * for Admin-only handlers, the role. Every write happens inside withLock_().
 */

// ----------------------------------------------------------------- helpers
function num_(v) { var n = Number(v); return isFinite(n) ? n : NaN; }
function need_(v, label) { if (v === undefined || v === null || String(v).trim() === '') throw userError_('Please fill in ' + label + '.'); }
function money_(v, label, allowZero) {
  var n = num_(v);
  if (isNaN(n) || n < 0 || (!allowZero && n === 0) || n > 1e9) throw userError_('Please enter a valid amount for ' + label + '.');
  return Math.round(n * 100) / 100;
}
function cleanText_(v, max) { return String(v === null || v === undefined ? '' : v).replace(/\r\n/g, '\n').trim().slice(0, max || 300); }
function validId_(id) { return typeof id === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(id) ? id : null; }
function liveRows_(table) { return Db.rows(table).filter(function (r) { return !r.deleted; }); }
function byId_(table, id) { return Db.rows(table).filter(function (r) { return r.id === id; })[0]; }
function publicUser_(u, forAdmin, devices) {
  var o = { id: u.id, name: u.name, role: u.role, active: u.active, isPartner: u.isPartner, sharePct: u.sharePct, isSample: !!u.isSample,
    photo: PHOTO_RE_.test(String(u.photo || '')) ? u.photo : '' };
  if (u.canInvest) o.canInvest = true;
  if (u.status === 'pending' || u.status === 'rejected') o.status = u.status;
  if (forAdmin) {
    o.locked = !!(u.lockedUntil && u.lockedUntil > Date.now());
    o.joinedAt = u.joinedAt || '';
    o.resetPending = !!(u.resetUntil && u.resetUntil > Date.now());
    o.devices = (devices || {})[u.id] || 0;
  }
  return o;
}
/** A person's photo: a small JPEG data URL made on the phone (128 x 128, a few KB). */
var PHOTO_RE_ = /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/;
var PHOTO_MAX_ = 40000;
/** A person's record for the activity log: never the PIN hash, its salt or the photo itself. */
function userForAudit_(u) {
  if (!u) return null;
  var o = clean_(u);
  delete o.salt; delete o.pinHash; delete o.failedCount; delete o.lockedUntil;
  delete o.joinTokenHash; delete o.resetHash; delete o.resetUntil;
  if (o.photo) o.photo = '(photo)';
  return o;
}
function validPaidBy_(v) {
  if (!v || v === 'cash') return v || '';
  var partner = byId_('Partners', v); // 2.8: a partner can pay without having a login
  if (!byId_('Users', v) && !(partner && !partner.deleted)) throw userError_('Please choose who paid.');
  return v;
}
/** 2.8: who paid `total`: one person, or (paidBy 'split') several, whose parts must add up to it. */
function checkPaid_(r, total) {
  if (r.paidBy !== 'split') { r.paidBy = validPaidBy_(r.paidBy); r.paidSplit = null; return; }
  var seen = {}, sum = 0;
  var parts = (Array.isArray(r.paidSplit) ? r.paidSplit : []).map(function (x) {
    var id = validPaidBy_(x && x.id), amount = money_(x && x.amount, 'each person who paid');
    if (!id || id === 'split' || seen[id]) throw userError_('Please choose each person who paid once.');
    seen[id] = true; sum += Calc.toPaise(amount);
    return { id: id, amount: amount };
  });
  if (parts.length < 2 || parts.length > 20) throw userError_('Please type how much each person paid.');
  if (sum !== Calc.toPaise(total)) throw userError_('The parts paid add up to ' + Calc.formatINR(sum / 100) + ', but the total is ' + Calc.formatINR(total) + '.');
  r.paidSplit = parts;
}
/** 2.9: give the chosen one-time purchases the spread that fits them. Returns the changed ones. Call inside the lock. */
function fitSpreads_(user, pick) {
  var start = Calc.businessStart(getSetting_('business', {}), Db.rows('Sales')), now = Auth.stamp(), upd = [];
  liveRows_('Expenses').forEach(function (r) {
    if (r.kind !== 'onetime' || r.invest || !Calc.isISODate(r.date) || !pick(r, start)) return; // an investment is not spread
    var f = Calc.fitSpread(r, start), old = clean_(r);
    if (r.months === f.months && (r.spreadFrom || '') === f.from) return;
    r.months = f.months; r.spreadFrom = f.from; r.updatedAt = now; if (user) r.updatedBy = user.id;
    upd.push(r); auditLater_(user, 'edit', 'Expenses', r.id, old, clean_(r));
  });
  Db.update('Expenses', upd);
  flushAudit_();
  return upd;
}
function payerKey_(id) { return Calc.payerKey(id, Db.rows('Partners'), Db.rows('Users')); }

/**
 * 2.10: the main admin: the login made when PotLuck was set up. They manage the app and may have no part in the
 * business, so nobody else sees them: not in the login list, People, entries or the activity log. They show once they
 * are a partner, or when they allow it (More › My photo and settings).
 */
function owner_() { var u = Db.rows('Users')[0]; return u && u.role === 'Admin' && u.active ? u : null; }
function isOwner_(id) { var o = owner_(); return !!o && o.id === id; }
function ownerHidden_() {
  var o = owner_();
  if (!o || getSetting_('ownerShown', false)) return false;
  if (!Db.rows('Users').some(function (u) { return u.active && u.id !== o.id; })) return false; // nobody to hide from
  return !Db.rows('Partners').some(function (p) { return !p.deleted && p.active && p.userId === o.id; });
}
/** May this person know about that login? */
function canSee_(viewer, id) { return !isOwner_(id) || !ownerHidden_() || !!(viewer && viewer.id === id); }
function person_(id, viewer) { var u = byId_('Users', id); return u && canSee_(viewer, u.id) ? u : null; }

/** The main admin's own login is changed only by themselves. */
function notOwner_(u, viewer) { if (isOwner_(u.id) && viewer.id !== u.id) throw userError_('Only ' + u.name + ' can change this login.', 'forbidden'); }

/** Audit lines are collected and written in one go when the lock is released. */
var AUDIT_BUFFER_ = [];
function auditLater_(user, action, table, id, oldVal, newVal) {
  AUDIT_BUFFER_.push([user, action, table, id, oldVal, newVal]);
}
function flushAudit_() {
  if (!AUDIT_BUFFER_.length) return;
  var list = AUDIT_BUFFER_;
  AUDIT_BUFFER_ = [];
  function j(v) {
    if (v === null || v === undefined) return '';
    var s = JSON.stringify(v, function (k, x) { return k === '_row' || k === 'salt' || k === 'pinHash' ? undefined : x; });
    return s.length > 45000 ? s.slice(0, 45000) + '…' : s;
  }
  var at = Auth.stamp();
  Db.insert('Audit', list.map(function (a) {
    return { at: at, userId: a[0] ? a[0].id : '', userName: a[0] ? a[0].name : '', action: a[1], table: a[2], recordId: a[3] || '', oldValue: j(a[4]), newValue: j(a[5]) };
  }));
}

/** Settings bundle sent to the app. */
function appSettings_() {
  return {
    business: getSetting_('business', {}),
    shareMode: getSetting_('shareMode', 'equal'),
    pdfEngine: getSetting_('pdfEngine', 'doc'),
    pageSize: getSetting_('pageSize', 'A5'),
    backupEnabled: !!getSetting_('backupEnabled', false),
    lastBackup: getSetting_('lastBackup', ''),
    logo: imageInfo_(logoMeta_()),
    receiptLogo: getSetting_('receiptLogo', true) !== false,
    homePicture: (function (m) { return { choice: m.choice, picture: imageInfo_(m) }; })(homePicture_()),
    words: wordsSetting_(),
    kind: getSetting_('kind', ''),
    gettingStarted: getSetting_('gettingStarted', null) || {},
    notPartners: getSetting_('notPartners', []) // 2.9: logins the Admin said are not partners
  };
}

// --------------------------------------------------- rules for each table
/**
 * fields: what the app may change. check: validation. admin: Admin only.
 * noCreate: records are only created by a special handler.
 */
var MAX_CHANNELS_ = 10;
var STAMPED_ = []; // purchases that got their unit written down while a stock item's unit was changed
/** admin: only an Admin. allow: also someone the Admin gave this permission (a yes/no column of Users). */
function mayEdit_(rule, user) { return !rule.admin || user.role === 'Admin' || !!(rule.allow && user[rule.allow]); }

var EDIT_RULES_ = {
  Channels: {
    admin: true, fields: ['name', 'commissionPct', 'isShop', 'active', 'sortOrder', 'paymentPct', 'gstOnFeesPct', 'tdsPct', 'gstDeductPct', 'kind'],
    check: function (r, existing) {
      need_(r.name, 'the channel name');
      if (!existing && liveRows_('Channels').length >= MAX_CHANNELS_) {
        throw userError_('You can have up to ' + MAX_CHANNELS_ + ' sales channels. Remove one you do not use first.');
      }
      // Direct: the money comes straight to us. Platform: an app that pays us later.
      if (r.kind !== 'platform' && r.kind !== 'direct') r.kind = existing ? (Calc.isPlatform(existing) ? 'platform' : 'direct') : 'direct';
      if (r.isShop && r.kind === 'platform') throw userError_('Receipts are recorded in a direct channel (like your counter), not an app.');
      var dupe = liveRows_('Channels').filter(function (c) { return (!existing || c.id !== existing.id) && c.name.trim().toLowerCase() === String(r.name).trim().toLowerCase(); });
      if (dupe.length) throw userError_('There is already a channel called ' + dupe[0].name + '.');
      var p = num_(r.commissionPct);
      if (isNaN(p) || p < 0 || p > 100) throw userError_('Commission must be between 0 and 100.');
      ['paymentPct', 'gstOnFeesPct', 'tdsPct', 'gstDeductPct'].forEach(function (k) {
        var v = r[k] === '' || r[k] === null || r[k] === undefined ? 0 : num_(r[k]);
        if (isNaN(v) || v < 0 || v > 100) throw userError_('Each rate must be between 0 and 100.');
        r[k] = v;
      });
    }
  },
  MenuItems: {
    fields: ['name', 'shopPrice', 'channelPrices', 'active', 'sortOrder', 'piecesPerSet', 'lowSets', 'piecePrice', 'countFrom', 'foodCost'],
    check: function (r) {
      need_(r.name, 'the item name');
      // 2.5: an item made from another (Podi Idli from Idli) takes from that item's count
      r.countFrom = r.countFrom ? String(r.countFrom) : '';
      if (r.countFrom) {
        var from = byId_('MenuItems', r.countFrom);
        if (!from || from.deleted || from.id === r.id) throw userError_('Please choose the item whose count this one uses again.');
        if (from.countFrom) throw userError_(from.name + ' takes its count from another item. Please choose that item instead.');
        if (r.id && liveRows_('MenuItems').some(function (x) { return x.countFrom === r.id; })) throw userError_('Other items use the count of ' + r.name + ', so it keeps its own count.');
      }
      r.piecesPerSet = wholeNumber_(r.piecesPerSet, 1000, 'how many pieces are in one set');
      r.lowSets = wholeNumber_(r.lowSets, 10000, 'when to warn you');
      r.shopPrice = money_(r.shopPrice, 'the shop price', true);
      r.piecePrice = r.piecePrice ? money_(r.piecePrice, 'the price of one piece', true) : 0;
      r.foodCost = r.foodCost ? money_(r.foodCost, 'the cost to make one', true) : 0;
      var cp = {};
      if (r.channelPrices && typeof r.channelPrices === 'object') {
        Object.keys(r.channelPrices).forEach(function (k) {
          var v = r.channelPrices[k];
          if (v !== '' && v !== null && v !== undefined && validId_(k)) cp[k] = money_(v, 'the channel price', true);
        });
      }
      r.channelPrices = cp;
    },
    // Today's count keeps in step with the menu's prices and set size. Earlier days keep their own.
    after: function (m, changes, user) {
      var t = Calc.todayISO();
      var rows = liveRows_('DayCounts').filter(function (c) { return c.menuItemId === m.id && c.date >= t && dayPrices_(c, m, m.piecesPerSet || 1); });
      if (!rows.length) return;
      rows.forEach(function (c) { c.updatedBy = user.id; c.updatedAt = Auth.stamp(); });
      Db.update('DayCounts', rows);
      changes.DayCounts = rows.map(clean_);
    }
  },
  Sales: {
    fields: ['date', 'qty', 'price', 'note'], noCreate: true,
    check: function (r) {
      if (r.receiptId) throw userError_('This sale came from a receipt. Void the receipt instead.');
      if (!Calc.isISODate(r.date)) throw userError_('Please choose a date.');
      var q = num_(r.qty);
      if (isNaN(q) || q <= 0 || q > 100000) throw userError_('Please enter a quantity.');
      r.price = money_(r.price, 'the price', true);
    }
  },
  OtherIncome: {
    fields: ['date', 'description', 'amount'],
    check: function (r) {
      if (!Calc.isISODate(r.date)) throw userError_('Please choose a date.');
      need_(r.description, 'what the income is for');
      r.amount = money_(r.amount, 'the amount');
    }
  },
  Expenses: {
    fields: ['date', 'kind', 'description', 'amount', 'months', 'paidBy', 'paidSplit', 'spreadFrom', 'invest', 'note'],
    check: function (r) {
      if (r.kind !== 'everyday' && r.kind !== 'onetime') throw userError_('Unknown expense type.');
      if (!Calc.isISODate(r.date)) throw userError_('Please choose a date.');
      need_(r.description, 'what it was for');
      r.amount = money_(r.amount, 'the amount');
      // 0 months: a deposit that comes back (2.9)
      var m = r.kind === 'onetime' && (r.months === 0 || r.months === '0') ? 0 : Math.floor(num_(r.months) || 1);
      if (r.kind === 'everyday') m = 1;
      if (m < 0 || m > 120) throw userError_('Spread over 1 to 120 months.');
      r.months = m;
      r.invest = r.kind === 'onetime' && r.invest === true;
      if (r.invest && m) r.months = 1; // an investment is not spread
      if (r.kind === 'everyday' || r.invest || !m || !r.spreadFrom) r.spreadFrom = '';
      else if (!Calc.isMonth(r.spreadFrom)) throw userError_('Please choose the first month again.');
      checkPaid_(r, r.amount);
    }
  },
  Capital: {
    admin: true, allow: 'canInvest', fields: ['date', 'partnerId', 'amount', 'note'],
    check: function (r) {
      var x = byId_('Partners', r.partnerId);
      if (!x || x.deleted) throw userError_('Please choose the partner.');
      if (!Calc.isISODate(r.date)) throw userError_('Please choose a date.');
      r.amount = money_(r.amount, 'the amount');
    }
  },
  BillTemplates: {
    fields: ['name', 'usualAmount', 'startMonth', 'endMonth', 'paidBy', 'active'],
    check: function (r) {
      need_(r.name, 'the bill name');
      r.usualAmount = money_(r.usualAmount, 'the usual amount', true);
      if (!Calc.isMonth(r.startMonth)) throw userError_('Please choose the start month.');
      if (r.endMonth && !Calc.isMonth(r.endMonth)) throw userError_('Please choose a valid end month.');
      if (r.endMonth && r.endMonth < r.startMonth) throw userError_('The end month cannot be before the start month.');
      r.paidBy = validPaidBy_(r.paidBy);
    },
    after: function (rec, changes) { ensureBills_(changes); }
  },
  Bills: {
    fields: ['amount', 'paidBy', 'note', 'paidSplit'], noCreate: true,
    check: function (r) { r.amount = money_(r.amount, 'the amount', true); checkPaid_(r, r.amount); }
  },
  StockItems: {
    fields: ['name', 'unit', 'alertLevel', 'active', 'rate', 'useIn', 'byBuy'],
    check: function (r, existing) {
      need_(r.name, 'the stock item name');
      var a = num_(r.alertLevel);
      r.alertLevel = isNaN(a) || a < 0 ? 0 : a;
      r.unit = r.unit || 'pcs';
      r.useIn = r.useIn === 'pcs' && Calc.unitInfo(r.unit).unit !== 'pcs' ? 'pcs' : '';
      r.rate = r.rate ? money_(r.rate, 'the rate', true) : 0;
      r.byBuy = r.byBuy === true;
      STAMPED_ = [];
      if (existing && (existing.unit !== r.unit || (existing.byBuy && !r.byBuy))) {
        // Older purchases stay in the unit they were bought in.
        var mine = liveRows_('StockPurchases').filter(function (p) { return p.stockItemId === existing.id; });
        var odd = r.useIn || r.byBuy ? null : mine.filter(function (p) { return !Calc.unitFactor(p.unit || existing.unit, r.unit); })[0];
        if (odd) throw userError_('This item was already bought in ' + (odd.unit || existing.unit) + '. Choose "By the piece", or add a new stock item.');
        var stamp = mine.filter(function (p) { return !p.unit; });
        stamp.forEach(function (p) { p.unit = existing.unit || 'pcs'; });
        Db.update('StockPurchases', stamp);
        STAMPED_ = stamp;
      }
    },
    after: function (rec, changes) { if (STAMPED_.length) changes.StockPurchases = STAMPED_.map(clean_); STAMPED_ = []; }
  },
  StockPurchases: {
    fields: ['date', 'stockItemId', 'qty', 'totalCost', 'paidBy', 'note', 'paidSplit', 'rate', 'pieces', 'unit'],
    check: function (r, existing) {
      if (!Calc.isISODate(r.date)) throw userError_('Please choose a date.');
      var item = byId_('StockItems', r.stockItemId);
      if (!item) throw userError_('Please choose a stock item.');
      var q = num_(r.qty);
      if (isNaN(q) || q <= 0) throw userError_('Please enter how much you bought.');
      var own = existing && existing.stockItemId === r.stockItemId ? existing.unit : '';
      // An item used up by buying it again may be bought in another unit each time; a counted one keeps to its own.
      if (!item.byBuy) r.unit = own || item.unit || 'pcs';
      else if (!r.unit) r.unit = own || item.unit || 'pcs';
      else if (!Calc.unitInfo(r.unit).known && r.unit !== own && r.unit !== item.unit) throw userError_('Please choose how you bought it.');
      r.rate = r.rate ? money_(r.rate, 'the rate', true) : 0;
      r.pieces = item.byBuy ? 0 : wholeNumber_(r.pieces, 1e7, 'how many pieces you counted');
      r.totalCost = money_(r.totalCost, 'the total price', true);
      checkPaid_(r, r.totalCost);
    },
    // The newest price paid becomes the item's rate, ready for the next purchase.
    after: function (p, changes, user) {
      var item = byId_('StockItems', p.stockItemId);
      if (!p.rate || !item || item.byBuy || item.rate === p.rate || (item.unit || 'pcs') !== p.unit) return;
      if (liveRows_('StockPurchases').some(function (x) { return x.stockItemId === item.id && x.id !== p.id && x.rate && x.date > p.date; })) return;
      item.rate = p.rate; item.updatedBy = user.id; item.updatedAt = Auth.stamp();
      Db.update('StockItems', [item]);
      changes.StockItems = [clean_(item)];
    }
  },
  StockAdjust: {
    fields: ['date', 'stockItemId', 'qty', 'reason', 'kind'],
    check: function (r) {
      if (!Calc.isISODate(r.date)) throw userError_('Please choose a date.');
      if (!byId_('StockItems', r.stockItemId)) throw userError_('Please choose a stock item.');
      var q = num_(r.qty);
      r.kind = r.kind === 'packing' ? 'packing' : '';
      if (r.kind === 'packing') {
        // Extra packing used on a day: always taken out of stock, counted as packing used.
        if (isNaN(q) || q === 0 || Math.abs(q) > 100000) throw userError_('Please enter how many were used.');
        r.qty = -Math.abs(q);
        if (!String(r.reason || '').trim()) r.reason = 'Extra packing used';
        return;
      }
      if (isNaN(q) || q === 0) throw userError_('Please enter how many to add or remove.');
      need_(r.reason, 'a reason');
    }
  },
  Payouts: {
    fields: ['channelId', 'payoutDate', 'amount', 'note'],
    check: function (r) {
      var ch = byId_('Channels', r.channelId);
      if (!ch || ch.deleted) throw userError_('Please choose the app.');
      if (!Calc.isPlatform(ch)) throw userError_('This is only for apps, not direct sales like ' + ch.name + '.');
      if (!Calc.isISODate(r.payoutDate)) throw userError_('Please choose the date.');
      r.amount = money_(r.amount, 'the amount received');
    }
  },
  UsageRules: {
    fields: ['menuItemId', 'stockItemId', 'qtyPerUnit'],
    check: function (r, existing) {
      if (!byId_('MenuItems', r.menuItemId)) throw userError_('Please choose a menu item.');
      if (!byId_('StockItems', r.stockItemId)) throw userError_('Please choose a stock item.');
      var q = num_(r.qtyPerUnit);
      if (isNaN(q) || q <= 0) throw userError_('Pieces used must be more than 0.');
      var dup = liveRows_('UsageRules').filter(function (x) {
        return x.id !== r.id && x.menuItemId === r.menuItemId && x.stockItemId === r.stockItemId;
      });
      if (dup.length) throw userError_('This item already has that stock rule. Change the existing one.');
    }
  }
};

/** A whole number from 0 to max. Blank means 0 (not set). */
function wholeNumber_(v, max, what) {
  var n = v === '' || v === null || v === undefined ? 0 : num_(v);
  if (isNaN(n) || n < 0 || n > max || Math.floor(n) !== n) throw userError_('Please check ' + what + '. It must be a whole number.');
  return n;
}

function coerce_(table, field, value) {
  var type = Db.columns(table)[field];
  if (type === 'num') { var n = num_(value); return isNaN(n) ? value : n; }
  if (type === 'bool') return value === true || value === 'true';
  if (type === 'json') return value && typeof value === 'object' ? value : null;
  var max = field === 'description' || field === 'note' || field === 'reason' ? 500 : 200;
  return cleanText_(value, max);
}

/** Create or change one record. Call inside a lock. Returns {Table: [records]}. */
function saveRecord_(table, input, user) {
  var rule = EDIT_RULES_[table];
  if (!rule) throw userError_('This cannot be changed here.');
  if (!mayEdit_(rule, user)) throw userError_('Only the Admin can do this.', 'forbidden');
  var existing = input.id ? byId_(table, input.id) : null;
  var oldCopy = existing ? clean_(existing) : null;
  if (existing && existing.deleted) throw userError_('This entry was deleted. Ask the Admin to restore it.');
  if (!existing && rule.noCreate) throw userError_('This cannot be added here.');
  var now = Auth.stamp();
  var rec;
  if (existing) {
    rec = {};
    Object.keys(existing).forEach(function (k) { rec[k] = existing[k]; });
  } else {
    rec = { id: validId_(input.id) || Auth.randomId(), createdBy: user.id, createdAt: now, deleted: false, isSample: false };
    if ('active' in Db.columns(table)) rec.active = true;
  }
  rule.fields.forEach(function (f) { if (f in input) rec[f] = coerce_(table, f, input[f]); });
  rule.check(rec, existing);
  rec.updatedBy = user.id;
  rec.updatedAt = now;
  if (existing) {
    Db.update(table, [rec]);
    // keep the cached copy in step
    Object.keys(rec).forEach(function (k) { existing[k] = rec[k]; });
    auditLater_(user, 'edit', table, rec.id, oldCopy, clean_(rec));
  } else {
    Db.insert(table, [rec]);
    auditLater_(user, 'create', table, rec.id, null, clean_(rec));
  }
  var changes = {};
  changes[table] = [clean_(rec)];
  if (rule.after) rule.after(rec, changes, user);
  return changes;
}

/** Copy an item's set size and prices onto a day's count. True when something changed. */
function dayPrices_(c, m, per) {
  var piece = Calc.piecePrice({ piecesPerSet: per, piecePrice: m.piecePrice }, m.shopPrice);
  if (c.perSet === per && c.setPrice === m.shopPrice && c.piecePrice === piece) return false;
  c.perSet = per; c.setPrice = m.shopPrice; c.piecePrice = piece;
  return true;
}

/** Soft-delete records. Call inside a lock. */
function removeRecords_(table, ids, user, opts) {
  opts = opts || {};
  var rule = EDIT_RULES_[table];
  if (!rule && !opts.internal) throw userError_('This cannot be deleted here.');
  if (rule && !mayEdit_(rule, user)) throw userError_('Only the Admin can do this.', 'forbidden');
  var changes = {};
  changes[table] = [];
  var now = Auth.stamp();
  var recs = [];
  (ids || []).forEach(function (id) {
    var r = byId_(table, id);
    if (!r || r.deleted) return;
    if (table === 'Sales' && r.receiptId && !opts.internal) throw userError_('This sale came from a receipt. Void the receipt instead.');
    if (table === 'Channels' && !opts.internal) {
      if (r.isShop) throw userError_('Receipts are recorded in ' + r.name + '. Choose another channel for receipts first.');
      // Reports still need a channel that has sales or payouts, so it can only be switched off.
      var used = liveRows_('Sales').some(function (s) { return s.channelId === id; }) || liveRows_('Payouts').some(function (s) { return s.channelId === id; });
      if (used) throw userError_(r.name + ' has past sales, so reports still need it. Switch it off instead (untick "In use"): it leaves Day Sales and the dashboard.');
    }
    r.deleted = true; r.updatedBy = user.id; r.updatedAt = now;
    recs.push(r);
    auditLater_(user, 'delete', table, id, null, null);
    changes[table].push(clean_(r));
  });
  Db.update(table, recs);
  if (table === 'BillTemplates' && recs.length) {
    var gone = {};
    recs.forEach(function (r) { gone[r.id] = true; });
    var bills = liveRows_('Bills').filter(function (b) { return gone[b.templateId]; });
    var sub = removeRecords_('Bills', bills.map(function (b) { return b.id; }), user, { internal: true });
    changes.Bills = sub.Bills;
  }
  return changes;
}

/** Create the month's bill for every template (lazily, when the app opens). Call inside a lock. */
function ensureBills_(changes) {
  var templates = Db.rows('BillTemplates');
  var bills = Db.rows('Bills');
  var current = Calc.monthOf(Calc.todayISO());
  var missing = Calc.missingBills(templates, bills, current);
  var orphans = Calc.orphanBills(templates, bills);
  if (!missing.length && !orphans.length) return false;
  var now = Auth.stamp();
  var tById = {};
  templates.forEach(function (t) { tById[t.id] = t; });
  var recs = missing.map(function (m) {
    return {
      id: Auth.randomId(), templateId: m.templateId, name: m.name, month: m.month, amount: m.amount, paidBy: m.paidBy,
      note: '', createdBy: 'auto', createdAt: now, updatedBy: '', updatedAt: '', deleted: false,
      isSample: !!(tById[m.templateId] && tById[m.templateId].isSample)
    };
  });
  Db.insert('Bills', recs);
  orphans.forEach(function (b) { b.deleted = true; b.updatedBy = 'auto'; b.updatedAt = now; });
  Db.update('Bills', orphans);
  if (changes) changes.Bills = (changes.Bills || []).concat(recs.map(clean_), orphans.map(clean_));
  return true;
}

/** Everything the app needs after login, in one go. */
function snapshot_(user) {
  if (getSetting_('schemaVersion', '') !== SCHEMA_VERSION) withLock_(function () { /* ensureSchema_ runs inside */ });
  var cur = Calc.monthOf(Calc.todayISO());
  if (Calc.missingBills(Db.rows('BillTemplates'), Db.rows('Bills'), cur).length ||
      Calc.orphanBills(Db.rows('BillTemplates'), Db.rows('Bills')).length) {
    withLock_(function () { ensureBills_(null); });
  }
  var tables = {};
  DATA_TABLES.forEach(function (t) { tables[t] = liveRows_(t).map(clean_); });
  var isAdmin = user.role === 'Admin';
  return {
    me: Object.assign(publicUser_(user, false), isOwner_(user.id) ? { main: true, shown: !!getSetting_('ownerShown', false), hidden: ownerHidden_() } : {}),
    users: usersPayload_(isAdmin, user),
    settings: appSettings_(),
    tables: tables,
    today: Calc.todayISO(),
    version: APP_VERSION
  };
}

/** People for the app. Rejected join requests are left out; waiting ones are shown to the Admin only. */
function usersPayload_(isAdmin, viewer) {
  var devices = {};
  if (isAdmin) {
    var t = Date.now();
    Db.rows('Sessions').forEach(function (x) { if (x.expiresAt > t) devices[x.userId] = (devices[x.userId] || 0) + 1; });
  }
  return Db.rows('Users').filter(function (u) { return canSee_(viewer, u.id) && u.status !== 'rejected' && (isAdmin || u.status !== 'pending'); })
    .map(function (u) { return publicUser_(u, isAdmin, devices); });
}

// ------------------------------------------------------------- handlers
function defineCoreHandlers_() {

  handler_('setupStatus', { open: true }, function () {
    if (!SpreadsheetApp.getActive().getSheetByName('Users')) withLock_(function () { Db.initAll(); });
    var users = Db.rows('Users');
    var b = getSetting_('business', {});
    var out = { needsSetup: users.length === 0, businessName: b.name || '', logo: imageInfo_(logoMeta_()) };
    // Before setup, only the owner has the link: show whose Google Drive will keep the data.
    if (out.needsSetup) { try { out.ownerEmail = Session.getEffectiveUser().getEmail() || ''; } catch (e) { out.ownerEmail = ''; } }
    return out;
  });

  handler_('setup', { open: true }, function (p) {
    return withLock_(function () {
      if (Db.rows('Users').length) throw userError_('Setup is already done. Please log in.');
      var b = p.business || {};
      need_(b.name, 'the business name');
      var admin = p.admin || {};
      need_(admin.name, 'your name');
      if (!Auth.validPin(admin.pin)) throw userError_('Your PIN must be 4 digits.');
      // 2.0: the kind of business gives the starting channels, stock, words and Home picture.
      var preset = presetFor_(p.kind);
      if (p.link && !APP_LINK_RE_.test(String(p.link))) throw userError_('That doesn\'t look like a PotLuck link.');
      var people = [{ name: admin.name, pin: admin.pin, role: 'Admin', isPartner: !!admin.isPartner }];
      (p.partners || []).forEach(function (x) {
        if (!x || !String(x.name || '').trim()) return;
        if (!Auth.validPin(x.pin)) throw userError_('The PIN for ' + cleanText_(x.name, 40) + ' must be 4 to 6 digits.');
        people.push({ name: x.name, pin: x.pin, role: 'Member', isPartner: true });
      });
      var names = {};
      people.forEach(function (x) {
        var k = cleanText_(x.name, 60).toLowerCase();
        if (names[k]) throw userError_('Two people have the same name: ' + cleanText_(x.name, 60) + '.');
        names[k] = true;
      });
      var channels = (p.channels || preset.channels.map(function (c) { return { name: c[0], kind: c[1], commissionPct: c[2] }; }))
        .filter(function (c) { return c && String(c.name || '').trim(); });
      if (!channels.length) throw userError_('Please add at least one sales channel.');
      if (channels.length > MAX_CHANNELS_) throw userError_('Please add up to ' + MAX_CHANNELS_ + ' sales channels.');
      // Check the logo before anything is written, so a bad picture never leaves half a setup.
      if (p.logo && p.logo.image) parseImage_(p.logo.image);

      Db.initAll();
      var now = Auth.stamp();
      setSetting_('business', {
        name: cleanText_(b.name, 120), address: cleanText_(b.address, 400), extra: cleanText_(b.extra, 600),
        prefix: cleanText_(b.prefix || 'R', 10), footer: cleanText_(b.footer || 'Thank you! Visit again.', 200)
      });
      setSetting_('shareMode', 'equal');
      setSetting_('receiptSeq', 0);
      setSetting_('pdfEngine', 'doc');
      setSetting_('pageSize', 'A5');
      setSetting_('schemaVersion', SCHEMA_VERSION);
      setSetting_('payoutRatesSet', true);
      setSetting_('spreadsFitted', true); setSetting_('investMarked', true); // the one-time updates are for older data only
      setSetting_('receiptLogo', true);
      setSetting_('kind', PRESETS_[p.kind] ? p.kind : 'other');
      setSetting_('words', { items: preset.words.items, item: preset.words.item, unit: preset.words.unit, expenses: preset.expenses, bills: preset.bills });
      setSetting_('homePicture', { choice: preset.picture });
      setSetting_('joinOn', true);
      setSetting_('joinApproval', true);
      if (p.link) setSetting_('appLink', String(p.link));
      makeJoinCode_();
      if (p.logo && p.logo.image) setSetting_('logo', storeImage_('Business logo', p.logo.image, p.logo.w, p.logo.h));

      var partnerCount = people.filter(function (x) { return x.isPartner; }).length || 1;
      var users = people.map(function (x) {
        var u = {
          id: Auth.randomId(), name: cleanText_(x.name, 60), role: x.role, active: true, isPartner: x.isPartner,
          sharePct: x.isPartner ? Math.round(10000 / partnerCount) / 100 : 0, failedCount: 0, lockedUntil: 0,
          createdAt: now, updatedAt: now
        };
        Auth.setPin(u, x.pin);
        return u;
      });
      Db.insert('Users', users);
      var sys = { id: users[0].id, name: users[0].name };
      function base(extra) {
        return Object.assign({ id: Auth.randomId(), createdBy: sys.id, createdAt: now, updatedBy: '', updatedAt: '', deleted: false, isSample: false }, extra);
      }
      var chRecs = Db.insert('Channels', channels.map(function (c, i) {
        var pct = num_(c.commissionPct);
        var kind = i > 0 && c.kind === 'platform' ? 'platform' : 'direct';
        return base({ name: cleanText_(c.name, 60), commissionPct: isNaN(pct) ? 0 : Math.min(100, Math.max(0, pct)), isShop: i === 0, kind: kind, active: true, sortOrder: i + 1,
          paymentPct: 0, gstOnFeesPct: kind === 'platform' ? 18 : 0, tdsPct: 0, gstDeductPct: 0 });
      }));
      // Each menu item can have its own price on each channel: prices[i] is for the i-th channel (the first is the shop).
      var okPrice = function (v) { var n = num_(v); return v === null || v === undefined || v === '' || isNaN(n) || n < 0 || n > 1e8 ? null : Math.round(n * 100) / 100; };
      Db.insert('MenuItems', (p.menu || []).filter(function (m) { return m && String(m.name || '').trim(); }).map(function (m, i) {
        var prices = Array.isArray(m.prices) ? m.prices : [];
        var shopPrice = okPrice(prices.length ? prices[0] : m.shopPrice);
        var cp = {};
        chRecs.forEach(function (ch, ci) { var v = okPrice(prices[ci]); if (ci > 0 && v !== null) cp[ch.id] = v; });
        return base({ name: cleanText_(m.name, 80), shopPrice: shopPrice === null ? 0 : shopPrice, channelPrices: cp, active: true, sortOrder: i + 1 });
      }));
      Db.insert('StockItems', (p.stock || preset.stock.map(function (s) { return { name: s[0], unit: s[1], alertLevel: 0 }; })).filter(function (s) { return s && String(s.name || '').trim(); }).map(function (s) {
        var a = num_(s.alertLevel);
        return base({ name: cleanText_(s.name, 80), unit: cleanText_(s.unit || 'pcs', 20), alertLevel: isNaN(a) || a < 0 ? 0 : a, active: true, byBuy: !p.stock || s.byBuy === true });
      }));
      setSetting_('stockByBuy', true);
      auditLater_(sys, 'setup', 'Settings', '', null, { business: b.name, people: users.length, logo: getSetting_('logo', null) ? '(picture)' : '(none)' });
      flushAudit_();
      movePartners_(); // anyone marked as a partner above (older setups) becomes a partner
      return { token: Auth.createSession(users[0]), logo: imageInfo_(logoMeta_()), invite: invitePayload_() };
    });
  });

  handler_('loginOptions', { open: true }, function () {
    var b = getSetting_('business', {});
    return {
      businessName: b.name || '', logo: imageInfo_(logoMeta_()), joining: joiningOn_(),
      users: Db.rows('Users').filter(function (u) { return u.active && canSee_(null, u.id); }).map(function (u) { return { id: u.id, name: u.name }; }),
      byName: ownerHidden_() // someone is not in the list: they type their name
    };
  });

  handler_('login', { open: true }, function (p) {
    return withLock_(function () {
      if (!p.name) return { token: Auth.login(String(p.userId || ''), String(p.pin || '')) };
      var name = cleanText_(p.name, 60).toLowerCase();
      var u = Db.rows('Users').filter(function (x) { return x.active && x.name.toLowerCase() === name; })[0];
      try { return { token: Auth.login(u ? u.id : '', String(p.pin || '')) }; }
      catch (e) { if (e.code === 'locked' || !e.userMessage) throw e; throw userError_('That name and PIN do not match. Please try again.', 'badpin'); }
    });
  });

  handler_('logout', {}, function (p, ctx) {
    withLock_(function () { Auth.logout(ctx.token); });
    return true;
  });

  // The main admin decides whether the others see them.
  handler_('owner.show', { admin: true }, function (p, ctx) {
    return withLock_(function () {
      if (!isOwner_(ctx.user.id)) throw userError_('Only the main admin can change this.', 'forbidden');
      setSetting_('ownerShown', p.show === true);
      return { shown: p.show === true, hidden: ownerHidden_() };
    });
  });

  handler_('snapshot', {}, function (p, ctx) { return snapshot_(ctx.user); });

  handler_('save', {}, function (p, ctx) {
    return withLock_(function () {
      var changes = saveRecord_(String(p.table || ''), p.record || {}, ctx.user);
      flushAudit_();
      return { changes: changes };
    });
  });

  handler_('remove', {}, function (p, ctx) {
    return withLock_(function () {
      var changes = removeRecords_(String(p.table || ''), p.ids || [], ctx.user);
      flushAudit_();
      return { changes: changes };
    });
  });

  /** Day Sales grid: set the quantity (and price) for each item x channel on one date. */
  /**
   * 2.4: one box of Day Sales, checked: { qty, price, pieces } as stored. Single pieces (unit 'piece')
   * are typed as pieces and the price of one, and stored as that part of a set and the price of a set.
   */
  function saleCell_(c, m, ch) {
    var qty = num_(c.qty), price, pieces = 0, per;
    if (isNaN(qty) || qty < 0 || qty > 100000) throw userError_('Please check the quantity for ' + m.name + '.');
    if (c.unit !== 'piece') return { qty: qty, pieces: 0, price: money_(c.price === '' || c.price === undefined ? Calc.priceFor(m, ch.id) : c.price, 'the price of ' + m.name, true) };
    pieces = wholeNumber_(c.qty, 100000, 'how many single pieces of ' + m.name + ' were sold');
    per = wholeNumber_(c.per, 1000, 'how many pieces are in one set of ' + m.name);
    if (per < 2) throw userError_(m.name + ' is not sold in sets, so type it in the first box.');
    price = money_(c.price === '' || c.price === undefined ? Calc.piecePrice(m, Calc.priceFor(m, ch.id)) : c.price, 'the price of one piece of ' + m.name, true);
    return { qty: pieces / per, pieces: pieces, price: Math.round(price * per * 100) / 100 };
  }
  /** 2.4: Cash, UPI (GPay) or Both, with the GPay part. Apps pay into the bank, so they have none. */
  function salePay_(c, ch, x, m) {
    if (Calc.isPlatform(ch)) return { pay: '', upi: 0 };
    var g = Calc.saleLine({ qty: x.qty, price: x.price }).gross;
    if (!c.pay) return { pay: '', upi: 0 }; // not said: it can be split for the whole day later
    if (['Cash', 'UPI', 'Both'].indexOf(c.pay) < 0) throw userError_('Please choose Cash, GPay or Both for ' + m.name + ' (' + ch.name + ').');
    if (c.pay !== 'Both') return { pay: c.pay, upi: 0 };
    var u = money_(c.upi, 'the GPay part of ' + m.name, true);
    if (u > g) throw userError_('The GPay part of ' + m.name + ' is more than its total.');
    return u === 0 ? { pay: 'Cash', upi: 0 } : u === g ? { pay: 'UPI', upi: 0 } : { pay: 'Both', upi: u };
  }

  /** 2.4: Day Sales adds sales: each save is added to the day. A line whose id is already saved is left alone (a retry). */
  handler_('sales.add', {}, function (p, ctx) {
    return withLock_(function () {
      if (!Calc.isISODate(p.date)) throw userError_('Please choose a date.');
      var user = ctx.user, now = Auth.stamp(), channels = {}, menu = {}, have = {};
      Db.rows('Channels').forEach(function (c) { channels[c.id] = c; });
      Db.rows('MenuItems').forEach(function (m) { menu[m.id] = m; });
      Db.rows('Sales').forEach(function (r) { have[r.id] = true; });
      var lines = p.lines || [];
      if (!lines.length || lines.length > 200) throw userError_('Please type how many were sold.');
      var recs = lines.map(function (c) {
        var ch = channels[c.channelId], m = menu[c.menuItemId];
        if (!ch || !m) throw userError_('That item or channel was not found. Please refresh.');
        var x = saleCell_(c, m, ch);
        if (!(x.qty > 0)) throw userError_('Please type how many ' + m.name + ' were sold.');
        var paid = salePay_(c, ch, x, m), id = validId_(c.id);
        return { id: id || Auth.randomId(), date: p.date, menuItemId: m.id, itemName: m.name, channelId: ch.id, channelName: ch.name,
          qty: x.qty, price: x.price, pieces: x.pieces, commissionPct: ch.commissionPct, receiptId: '', note: '', pay: paid.pay, upi: paid.upi,
          createdBy: user.id, createdAt: now, updatedBy: '', updatedAt: '', deleted: false, isSample: false };
      }).filter(function (r) { return !have[r.id]; });
      Db.insert('Sales', recs);
      recs.forEach(function (r) { auditLater_(user, 'create', 'Sales', r.id, null, r); });
      flushAudit_();
      return { changes: { Sales: recs.map(clean_) } };
    });
  });

  /** 2.4: change one saved sale: how many, the rate (of one piece, for single pieces) and how it was paid. */
  handler_('sales.change', {}, function (p, ctx) {
    return withLock_(function () {
      var r = byId_('Sales', p.id);
      if (!r || r.deleted) throw userError_('This sale was not found. It may have been deleted.');
      if (r.receiptId) throw userError_('This sale came from a receipt. Change the receipt instead.');
      var ch = byId_('Channels', r.channelId) || { id: r.channelId, name: r.channelName }, m = byId_('MenuItems', r.menuItemId) || { name: r.itemName };
      var x = saleCell_({ qty: p.qty, price: p.price, unit: r.pieces ? 'piece' : '', per: r.pieces ? Math.round(r.pieces / r.qty) : 1 }, m, ch);
      if (!(x.qty > 0)) throw userError_('Please type how many. To take this sale away, delete it.');
      var paid = salePay_(p, ch, x, m), old = clean_(r);
      r.qty = x.qty; r.price = x.price; r.pieces = x.pieces; r.pay = paid.pay; r.upi = paid.upi; r.updatedBy = ctx.user.id; r.updatedAt = Auth.stamp();
      Db.update('Sales', [r]);
      auditLater_(ctx.user, 'edit', 'Sales', r.id, old, clean_(r));
      flushAudit_();
      return { changes: { Sales: [clean_(r)] } };
    });
  });

  /** 2.4: split days typed before Cash and GPay: [{ date, upi }] (upi null takes the split away). */
  handler_('daymoney.save', {}, function (p, ctx) {
    return withLock_(function () {
      var user = ctx.user, now = Auth.stamp(), data = calcData_(), byDate = {}, ins = [], upd = [];
      data.dayMoney = [];
      liveRows_('DayMoney').forEach(function (d) { byDate[d.date] = d; });
      (p.days || []).slice(0, 400).forEach(function (x) {
        if (!Calc.isISODate(x.date)) throw userError_('Please choose a date.');
        var d = byDate[x.date], old = d ? clean_(d) : null;
        if (x.upi === null || x.upi === undefined || x.upi === '') {
          if (d) { d.deleted = true; d.updatedBy = user.id; d.updatedAt = now; upd.push(d); auditLater_(user, 'delete', 'DayMoney', d.id, old, null); }
          return;
        }
        var total = Calc.paySplit(data, x.date, x.date).open, upi = money_(x.upi, 'the GPay part on ' + Calc.formatDate(x.date), true);
        if (!(total > 0)) throw userError_('Nothing is left to split on ' + Calc.formatDate(x.date) + '.');
        if (upi > total) throw userError_('On ' + Calc.formatDate(x.date) + ', GPay is more than the ' + Calc.formatINR(total) + ' to split.');
        if (d) { d.total = total; d.upi = upi; d.updatedBy = user.id; d.updatedAt = now; upd.push(d); auditLater_(user, 'edit', 'DayMoney', d.id, old, clean_(d)); }
        else {
          d = { id: Auth.randomId(), date: x.date, total: total, upi: upi, createdBy: user.id, createdAt: now, updatedBy: '', updatedAt: '', deleted: false, isSample: false };
          byDate[x.date] = d; ins.push(d); auditLater_(user, 'create', 'DayMoney', d.id, null, clean_(d));
        }
      });
      Db.update('DayMoney', upd);
      Db.insert('DayMoney', ins);
      flushAudit_();
      return { changes: { DayMoney: upd.concat(ins).map(clean_) } };
    });
  });

  /** Before 2.4 Day Sales sent every box of a day, which replaced what was there. A page still open from then uses this. */
  handler_('sales.saveDay', {}, function (p, ctx) {
    return withLock_(function () {
      if (!Calc.isISODate(p.date)) throw userError_('Please choose a date.');
      var user = ctx.user, now = Auth.stamp();
      var channels = {}, menu = {};
      Db.rows('Channels').forEach(function (c) { channels[c.id] = c; });
      Db.rows('MenuItems').forEach(function (m) { menu[m.id] = m; });
      var rows = Db.rows('Sales');
      var inserts = [], updates = [], previous = [], out = [];
      (p.cells || []).forEach(function (c) {
        var ch = channels[c.channelId], m = menu[c.menuItemId];
        if (!ch || !m) return;
        // 2.3: single pieces are kept on their own line: typed as pieces and the price of one,
        // stored as that part of a set and the price of a set (see Sales in Db.js).
        var loose = c.unit === 'piece', per = 1, pieces = 0, price;
        var qty = num_(c.qty);
        if (isNaN(qty) || qty < 0 || qty > 100000) throw userError_('Please check the quantity for ' + m.name + '.');
        if (loose) {
          pieces = wholeNumber_(c.qty, 100000, 'how many single pieces of ' + m.name + ' were sold');
          per = wholeNumber_(c.per, 1000, 'how many pieces are in one set of ' + m.name);
          if (per < 2) throw userError_(m.name + ' is not sold in sets, so type it in the first box.');
          price = money_(c.price === '' || c.price === undefined ? Calc.piecePrice(m, Calc.priceFor(m, ch.id)) : c.price, 'the price of one piece of ' + m.name, true);
          qty = pieces / per; price = Math.round(price * per * 100) / 100;
        } else price = money_(c.price === '' || c.price === undefined ? Calc.priceFor(m, ch.id) : c.price, 'the price of ' + m.name, true);
        var same = rows.filter(function (r) {
          return !r.deleted && !r.receiptId && r.date === p.date && r.menuItemId === m.id && r.channelId === ch.id && !!r.pieces === loose;
        });
        var was = { menuItemId: m.id, channelId: ch.id,
          qty: same.reduce(function (a, r) { return a + (loose ? r.pieces : r.qty); }, 0),
          price: same.length ? same[0].price : price };
        if (loose) {
          was.unit = 'piece'; was.per = same.length ? Math.round(same[0].pieces / same[0].qty) : per;
          was.price = Math.round(was.price / was.per * 100) / 100;
        }
        previous.push(was);
        var keep = qty > 0 ? same[0] : null;
        same.forEach(function (r) {
          if (r === keep) return;
          r.deleted = true; r.updatedBy = user.id; r.updatedAt = now;
          updates.push(r); auditLater_(user, 'delete', 'Sales', r.id, clean_(r), null);
        });
        if (keep) {
          if (keep.qty !== qty || keep.price !== price || (keep.pieces || 0) !== pieces) {
            var old = clean_(keep);
            keep.qty = qty; keep.price = price; keep.pieces = pieces; keep.updatedBy = user.id; keep.updatedAt = now;
            updates.push(keep); auditLater_(user, 'edit', 'Sales', keep.id, old, clean_(keep));
          }
        } else if (qty > 0) {
          var rec = {
            id: Auth.randomId(), date: p.date, menuItemId: m.id, itemName: m.name, channelId: ch.id, channelName: ch.name,
            qty: qty, price: price, pieces: pieces, commissionPct: ch.commissionPct, receiptId: '', note: '',
            createdBy: user.id, createdAt: now, updatedBy: '', updatedAt: '', deleted: false, isSample: false
          };
          inserts.push(rec); auditLater_(user, 'create', 'Sales', rec.id, null, rec);
        }
      });
      Db.update('Sales', updates);
      Db.insert('Sales', inserts);
      updates.concat(inserts).forEach(function (r) { out.push(clean_(r)); });
      flushAudit_();
      return { changes: { Sales: out }, previous: previous };
    });
  });

  /** Today's count (2.1): pieces made of each item on one date, and pieces in one set. Only the items sent are changed. */
  handler_('counts.save', {}, function (p, ctx) {
    return withLock_(function () {
      if (!Calc.isISODate(p.date)) throw userError_('Please choose a date.');
      var user = ctx.user, now = Auth.stamp();
      var menu = {}, counts = {};
      liveRows_('MenuItems').forEach(function (m) { menu[m.id] = m; });
      liveRows_('DayCounts').forEach(function (c) { if (c.date === p.date) counts[c.menuItemId] = c; });
      // Check everything first, so a wrong number never leaves half of it saved.
      var wanted = (p.items || []).filter(function (x) { return x && menu[x.menuItemId]; }).map(function (x) {
        var m = menu[x.menuItemId];
        return { m: m, pieces: wholeNumber_(x.pieces, 100000, 'how many ' + m.name + ' were made'),
          per: wholeNumber_(x.perSet, 1000, 'how many pieces are in one set of ' + m.name) };
      });
      var inserts = [], updates = [], items = [], isNow = p.date >= Calc.todayISO();
      wanted.forEach(function (x) {
        var m = x.m, c = counts[m.id], per = x.per || m.piecesPerSet || 1;
        // An earlier day keeps the prices it had; only its set size is corrected. Today follows the menu.
        var old = c ? clean_(c) : null;
        var moved = !!c && (isNow || !c.setPrice ? dayPrices_(c, m, per) : c.perSet !== per);
        if (c && (c.pieces !== x.pieces || moved)) {
          if (c.perSet !== per) { c.perSet = per; if (!m.piecePrice) c.piecePrice = Calc.piecePrice({ piecesPerSet: per }, c.setPrice); }
          c.pieces = x.pieces; c.updatedBy = user.id; c.updatedAt = now;
          updates.push(c); auditLater_(user, 'edit', 'DayCounts', c.id, old, clean_(c));
        } else if (!c && x.pieces) {
          c = { id: Auth.randomId(), date: p.date, menuItemId: m.id, pieces: x.pieces, createdBy: user.id, createdAt: now,
            updatedBy: '', updatedAt: '', deleted: false, isSample: !!m.isSample };
          dayPrices_(c, m, per);
          counts[m.id] = c;
          inserts.push(c); auditLater_(user, 'create', 'DayCounts', c.id, null, clean_(c));
        }
        // Correcting an earlier day does not change how the item is sold now.
        if (x.per && x.per !== (m.piecesPerSet || 1) && (isNow || !m.piecesPerSet)) {
          var oldItem = clean_(m);
          m.piecesPerSet = x.per; m.updatedBy = user.id; m.updatedAt = now;
          items.push(m); auditLater_(user, 'edit', 'MenuItems', m.id, oldItem, clean_(m));
        }
      });
      Db.update('DayCounts', updates);
      Db.insert('DayCounts', inserts);
      Db.update('MenuItems', items);
      flushAudit_();
      return { changes: { DayCounts: updates.concat(inserts).map(clean_), MenuItems: items.map(clean_) } };
    });
  });

  // ---- Admin: settings, people, shares, audit, restore
  handler_('settings.save', { admin: true }, function (p, ctx) {
    return withLock_(function () {
      var b = p.business;
      if (p.words) {
        var ow = wordsSetting_(), nw = cleanWords_(p.words);
        setSetting_('words', nw);
        auditLater_(ctx.user, 'edit', 'Settings', 'words', ow, nw);
      }
      if (p.gettingStarted && typeof p.gettingStarted === 'object') {
        var gs = getSetting_('gettingStarted', null) || {};
        ['dismissed', 'invited', 'shares', 'items', 'channels', 'receipt'].forEach(function (k) { if (p.gettingStarted[k] === true) gs[k] = true; });
        setSetting_('gettingStarted', gs);
      }
      if (b) {
        need_(b.name, 'the business name');
        var old = getSetting_('business', {});
        var nb = {
          name: cleanText_(b.name, 120), address: cleanText_(b.address, 400), extra: cleanText_(b.extra, 600),
          prefix: cleanText_(b.prefix, 10), footer: cleanText_(b.footer, 200),
          start: b.start === undefined ? old.start || '' : Calc.isISODate(b.start) ? b.start : '' // 2.8: the day the business started
        };
        setSetting_('business', nb);
        auditLater_(ctx.user, 'edit', 'Settings', 'business', old, nb);
      }
      if (typeof p.receiptLogo === 'boolean' && p.receiptLogo !== (getSetting_('receiptLogo', true) !== false)) {
        auditLater_(ctx.user, 'edit', 'Settings', 'receiptLogo', { showLogoOnReceipts: !p.receiptLogo }, { showLogoOnReceipts: p.receiptLogo });
        setSetting_('receiptLogo', p.receiptLogo);
      }
      if (p.pdfEngine === 'doc' || p.pdfEngine === 'html') setSetting_('pdfEngine', p.pdfEngine);
      if (['A5', 'A4', '80mm'].indexOf(p.pageSize) >= 0) setSetting_('pageSize', p.pageSize);
      flushAudit_();
      return { settings: appSettings_() };
    });
  });

  handler_('users.save', { admin: true }, function (p, ctx) {
    return withLock_(function () {
      var users = Db.rows('Users');
      var name = cleanText_(p.name, 60);
      need_(name, 'the name');
      var clash = users.filter(function (u) { return u.id !== p.id && u.active && u.name.toLowerCase() === name.toLowerCase(); });
      if (clash.length) throw userError_('Someone already has that name.');
      var role = p.role === 'Admin' ? 'Admin' : 'Member';
      var now = Auth.stamp();
      var u = p.id ? person_(p.id, ctx.user) : null;
      var old = u ? clean_(u) : null;
      var revoke = false;
      // 2.0: people join with the join code and choose their own PIN. The Admin never sets one.
      if (!u || u.status === 'pending' || u.status === 'rejected') throw userError_('New people join with the join code (More › Invite people).');
      notOwner_(u, ctx.user);
      u.name = name; u.role = role;
      if (u.active && p.active === false) revoke = true;
      u.active = p.active !== false;
      if (typeof p.isPartner === 'boolean') u.isPartner = p.isPartner;
      if (typeof p.canInvest === 'boolean') u.canInvest = p.canInvest;
      u.updatedAt = now;
      var admins = users.filter(function (x) { return x.active && x.role === 'Admin' && x.id !== u.id; });
      if (!(u.active && u.role === 'Admin') && !admins.length) throw userError_('There must always be at least one active Admin.');
      if (old) Db.update('Users', [u]); else Db.insert('Users', [u]);
      if (revoke && u.id !== ctx.user.id) Auth.revokeUser(u.id);
      auditLater_(ctx.user, old ? 'edit' : 'create', 'Users', u.id, userForAudit_(old), userForAudit_(u));
      flushAudit_();
      return { users: usersPayload_(true, ctx.user) };
    });
  });

  // Anyone can set their own photo; the Admin can set anyone's. An empty photo removes it.
  handler_('users.photo', {}, function (p, ctx) {
    return withLock_(function () {
      var id = validId_(p.userId);
      if (!id) throw userError_('Person not found.');
      if (id !== ctx.user.id && ctx.user.role !== 'Admin') throw userError_('Only the Admin can change someone else\'s photo.');
      var u = person_(id, ctx.user);
      if (!u) throw userError_('Person not found.');
      var photo = String(p.photo || '');
      if (photo && (photo.length > PHOTO_MAX_ || !PHOTO_RE_.test(photo))) throw userError_('That photo could not be used. Please try another one.');
      var had = !!u.photo;
      u.photo = photo; u.updatedAt = Auth.stamp();
      Db.update('Users', [u]);
      auditLater_(ctx.user, photo ? (had ? 'edit' : 'create') : 'delete', 'Users', u.id, { photo: had ? '(photo)' : '' }, { photo: photo ? '(photo)' : '' });
      flushAudit_();
      return { users: usersPayload_(ctx.user.role === 'Admin', ctx.user) };
    });
  });

  handler_('users.unlock', { admin: true }, function (p, ctx) {
    return withLock_(function () {
      var u = person_(p.id, ctx.user);
      if (!u) throw userError_('Person not found.');
      u.failedCount = 0; u.lockedUntil = 0;
      Db.update('Users', [u]);
      auditLater_(ctx.user, 'unlock', 'Users', u.id, null, null);
      flushAudit_();
      return { users: usersPayload_(true, ctx.user) };
    });
  });

  /**
   * 2.9: someone with a login who is not in the partners list: { userId, partner }. Yes adds them and shares
   * equally between everyone; no remembers it, so the Admin is not asked again.
   */
  handler_('partners.login', { admin: true }, function (p, ctx) {
    return withLock_(function () {
      var u = person_(p.userId, ctx.user), all = liveRows_('Partners'), on = all.filter(function (r) { return r.active; });
      if (!u || !u.active) throw userError_('This person was not found.');
      if (on.some(function (r) { return r.userId === u.id; })) throw userError_(u.name + ' is already a partner.');
      if (p.partner !== true) {
        setSetting_('notPartners', getSetting_('notPartners', []).filter(function (id) { return id !== u.id; }).concat([u.id]));
        return { partners: all.map(clean_), settings: appSettings_() };
      }
      if (on.length >= MAX_PARTNERS_) throw userError_('PotLuck can share between at most ' + MAX_PARTNERS_ + ' partners.');
      if (on.some(function (r) { return r.name.toLowerCase() === u.name.toLowerCase(); })) throw userError_('Two partners are called ' + u.name + '. Please make them different.');
      var now = Auth.stamp(), oldMode = getSetting_('shareMode', 'equal'), before = on.map(clean_);
      var last = on.reduce(function (n, r) { return Math.max(n, r.sortOrder || 0); }, -1);
      var was = all.filter(function (r) { return !r.active && r.userId === u.id; })[0]; // a partner before: the same one comes back
      if (was) {
        was.active = true; was.sortOrder = last + 1; was.updatedAt = now; was.updatedBy = ctx.user.id;
        Db.update('Partners', [was]);
      } else {
        Db.insert('Partners', [{ id: Auth.randomId(), name: u.name, userId: u.id, invested: 0, joinedOn: Calc.todayISO(), sharePct: 0, sortOrder: last + 1, active: true,
          createdAt: now, createdBy: ctx.user.id, updatedAt: now, updatedBy: ctx.user.id }]);
      }
      setSetting_('shareMode', 'equal');
      var list = liveRows_('Partners').map(clean_);
      auditLater_(ctx.user, 'edit', 'Partners', 'shares', { mode: oldMode, partners: before }, { mode: 'equal', partners: list.filter(function (r) { return r.active; }) });
      flushAudit_();
      return { partners: list, settings: appSettings_() };
    });
  });

  // 2.0: More › Partners & profit share. The whole list is sent and checked together.
  handler_('partners.save', { admin: true }, function (p, ctx) {
    return withLock_(function () {
      var mode = ['equal', 'custom', 'invested'].indexOf(p.mode) >= 0 ? p.mode : 'equal';
      var list = Array.isArray(p.partners) ? p.partners : [];
      if (list.length > MAX_PARTNERS_) throw userError_('PotLuck can share between at most ' + MAX_PARTNERS_ + ' partners.');
      var users = Db.rows('Users').filter(function (u) { return u.active; });
      var seenUser = {}, seenName = {};
      var clean = list.map(function (x, i) {
        var name = cleanText_(x && x.name, 60);
        if (!name) throw userError_('Please type a name for partner ' + (i + 1) + '.');
        if (seenName[name.toLowerCase()]) throw userError_('Two partners are called ' + name + '. Please make them different.');
        seenName[name.toLowerCase()] = true;
        var userId = x.userId ? validId_(x.userId) : '';
        if (x.userId && (!userId || !users.some(function (u) { return u.id === userId; }))) throw userError_('The login chosen for ' + name + ' was not found.');
        if (userId && seenUser[userId]) throw userError_('One login can be linked to only one partner.');
        if (userId) seenUser[userId] = true;
        var invested = x.invested === '' || x.invested === null || x.invested === undefined ? 0 : num_(x.invested);
        if (isNaN(invested) || invested < 0) throw userError_('Please check the amount invested by ' + name + '.');
        var pct = x.sharePct === '' || x.sharePct === null || x.sharePct === undefined ? 0 : num_(x.sharePct);
        if (mode === 'custom' && (isNaN(pct) || pct < 0 || pct > 100)) throw userError_('Please check the % for ' + name + '.');
        var joinedOn = /^\d{4}-\d{2}-\d{2}$/.test(String(x.joinedOn || '')) ? x.joinedOn : '';
        return { id: validId_(x.id) || '', name: name, userId: userId || '', invested: 0, brought: validId_(x.id) ? 0 : Calc.round2(invested), joinedOn: joinedOn,
          sharePct: isNaN(pct) ? 0 : Math.round(pct * 100) / 100, sortOrder: i, active: true };
      });
      if (mode === 'custom' && clean.length && !Calc.sharesValid(clean)) throw userError_('The shares must add up to exactly 100%.');
      if (mode === 'invested' && clean.length && !clean.some(function (x) { return x.brought > 0; }) &&
          !Calc.withInvested(Object.assign(calcData_(), { users: users }), clean).some(function (x) { return x.invested > 0; })) throw userError_('Nobody has invested yet. Add it in More › Partner investments first.');
      var old = liveRows_('Partners').filter(function (r) { return r.active; }).map(clean_);
      var now = Auth.stamp(), changedOld = [], added = [];
      var existing = Db.rows('Partners');
      clean.forEach(function (x) {
        var r = x.id ? existing.filter(function (e) { return e.id === x.id && !e.deleted; })[0] : null;
        if (r) {
          ['name', 'userId', 'invested', 'joinedOn', 'sharePct', 'sortOrder', 'active'].forEach(function (k) { r[k] = x[k]; });
          r.updatedAt = now; r.updatedBy = ctx.user.id; changedOld.push(r);
        } else {
          x.id = Auth.randomId(); x.createdAt = now; x.createdBy = ctx.user.id; x.updatedAt = now; x.updatedBy = ctx.user.id;
          added.push(x);
        }
      });
      var keep = {}; clean.forEach(function (x) { keep[x.id] = true; });
      // Removed partners are switched off, never erased: old months stay as they were saved in the log.
      existing.forEach(function (r) {
        if (!r.deleted && r.active && !keep[r.id]) { r.active = false; r.updatedAt = now; r.updatedBy = ctx.user.id; changedOld.push(r); }
      });
      if (changedOld.length) Db.update('Partners', changedOld);
      if (added.length) Db.insert('Partners', added);
      // 2.10: cash a new partner brings in is an entry of its own
      var cash = added.filter(function (x) { return x.brought > 0; }).map(function (x) {
        return { id: Auth.randomId(), date: x.joinedOn || Calc.todayISO(), partnerId: x.id, amount: x.brought, note: '', createdBy: ctx.user.id, createdAt: now, updatedBy: '', updatedAt: '', deleted: false, isSample: false };
      });
      if (cash.length) { Db.insert('Capital', cash); cash.forEach(function (c) { auditLater_(ctx.user, 'create', 'Capital', c.id, null, clean_(c)); }); }
      var oldMode = getSetting_('shareMode', 'equal');
      setSetting_('shareMode', mode);
      auditLater_(ctx.user, 'edit', 'Partners', 'shares', { mode: oldMode, partners: old }, { mode: mode, partners: clean });
      flushAudit_();
      return { partners: liveRows_('Partners').map(clean_), settings: appSettings_(), changes: { Capital: cash.map(clean_) } };
    });
  });

  /** 2.8: change who paid, on many entries at once: { from, to, entries: [{ table, id }] }. A split keeps its other parts. */
  handler_('payer.move', { admin: true }, function (p, ctx) {
    return withLock_(function () {
      var from = payerKey_(p.from), to = validPaidBy_(p.to), now = Auth.stamp(), changes = {}, n = 0;
      if (!from || !to || to === 'split' || from === payerKey_(to)) throw userError_('Please choose two different people.');
      ['Expenses', 'Bills', 'StockPurchases', 'BillTemplates'].forEach(function (t) {
        var want = {}, upd = [];
        (p.entries || []).forEach(function (e) { if (e && e.table === t) want[e.id] = true; });
        liveRows_(t).forEach(function (r) {
          if (!want[r.id]) return;
          var old = clean_(r);
          if (r.paidBy === 'split') {
            var by = {}, order = [];
            Calc.paidParts(r).forEach(function (x) {
              var id = payerKey_(x.id) === from ? to : x.id, k = payerKey_(id);
              if (!by[k]) { by[k] = { id: id, amount: 0 }; order.push(k); }
              by[k].amount = Calc.round2(by[k].amount + x.amount);
            });
            var parts = order.map(function (k) { return by[k]; });
            if (parts.length > 1) r.paidSplit = parts; else { r.paidBy = parts[0].id; r.paidSplit = null; }
          } else if (payerKey_(r.paidBy) === from) r.paidBy = to;
          else return;
          r.updatedBy = ctx.user.id; r.updatedAt = now; upd.push(r); n++;
          auditLater_(ctx.user, 'edit', t, r.id, old, clean_(r));
        });
        if (upd.length) { Db.update(t, upd); changes[t] = upd.map(clean_); }
      });
      flushAudit_();
      return { changes: changes, count: n };
    });
  });

  /** 2.10: count one-time purchases as an investment, or not: { ids, invest }. */
  handler_('onetime.invest', { admin: true }, function (p, ctx) {
    return withLock_(function () {
      var want = {}, now = Auth.stamp(), on = p.invest === true, start = Calc.businessStart(getSetting_('business', {}), Db.rows('Sales'));
      (p.ids || []).forEach(function (id) { want[id] = true; });
      var upd = liveRows_('Expenses').filter(function (r) { return want[r.id] && r.kind === 'onetime' && !!r.invest !== on; });
      upd.forEach(function (r) {
        var old = clean_(r);
        r.invest = on;
        if (!on) { var f = Calc.fitSpread(r, start); r.months = f.months; r.spreadFrom = f.from; } // a cost again: spread by how long it lasts
        r.updatedBy = ctx.user.id; r.updatedAt = now;
        auditLater_(ctx.user, 'edit', 'Expenses', r.id, old, clean_(r));
      });
      Db.update('Expenses', upd);
      flushAudit_();
      return { changes: { Expenses: upd.map(clean_) } };
    });
  });

  /** 2.9: spread one-time purchases by how long they last (see Calc.fitSpread): { ids }. */
  handler_('onetime.fit', { admin: true }, function (p, ctx) {
    return withLock_(function () {
      var want = {};
      (p.ids || []).forEach(function (id) { want[id] = true; });
      var upd = fitSpreads_(ctx.user, function (r) { return want[r.id]; });
      return { changes: { Expenses: upd.map(clean_) } };
    });
  });

  /**
   * 2.9: what the apps paid on one day: { date, amounts: [{ channelId, amount }] }. One amount for each app and
   * day; a blank one takes it away.
   */
  handler_('apps.money', {}, function (p, ctx) {
    return withLock_(function () {
      if (!Calc.isISODate(p.date)) throw userError_('Please choose a date.');
      if (p.date > Calc.todayISO()) throw userError_('The date cannot be in the future.');
      var user = ctx.user, now = Auth.stamp(), ins = [], upd = [];
      (p.amounts || []).slice(0, MAX_CHANNELS_).forEach(function (x) {
        var ch = byId_('Channels', x.channelId);
        if (!ch || ch.deleted || !Calc.isPlatform(ch)) throw userError_('Please choose the app again.');
        var amount = x.amount === '' || x.amount === null || x.amount === undefined ? 0 : money_(x.amount, ch.name, true);
        var mine = liveRows_('Payouts').filter(function (r) { return r.channelId === ch.id && Calc.appDate(r) === p.date; });
        mine.forEach(function (r, i) {
          var old = clean_(r);
          if (amount && !i) { if (Calc.appAmount(r) === amount && mine.length === 1) return; r.amount = amount; r.payoutDate = p.date; } else r.deleted = true;
          r.updatedBy = user.id; r.updatedAt = now; upd.push(r);
          auditLater_(user, r.deleted ? 'delete' : 'edit', 'Payouts', r.id, old, r.deleted ? null : clean_(r));
        });
        if (amount && !mine.length) {
          var n = { id: Auth.randomId(), channelId: ch.id, payoutDate: p.date, amount: amount, note: '', createdBy: user.id, createdAt: now, updatedBy: '', updatedAt: '', deleted: false, isSample: false };
          ins.push(n); auditLater_(user, 'create', 'Payouts', n.id, null, clean_(n));
        }
      });
      Db.update('Payouts', upd); Db.insert('Payouts', ins);
      flushAudit_();
      return { changes: { Payouts: upd.concat(ins).map(clean_) } };
    });
  });

  handler_('shares.save', { admin: true }, function (p, ctx) {
    return withLock_(function () {
      var mode = p.mode === 'custom' ? 'custom' : 'equal';
      var partners = Db.rows('Users').filter(function (u) { return u.active && u.isPartner; });
      if (mode === 'custom') {
        var list = partners.map(function (u) { return { id: u.id, sharePct: num_((p.shares || {})[u.id]) }; });
        if (list.some(function (x) { return isNaN(x.sharePct) || x.sharePct < 0; })) throw userError_('Please enter a share for every partner.');
        if (!Calc.sharesValid(list)) throw userError_('The shares must add up to exactly 100%.');
        var changed = [];
        partners.forEach(function (u) {
          var v = Math.round(num_(p.shares[u.id]) * 100) / 100;
          if (u.sharePct !== v) { u.sharePct = v; changed.push(u); }
        });
        Db.update('Users', changed);
      }
      var old = getSetting_('shareMode', 'equal');
      setSetting_('shareMode', mode);
      auditLater_(ctx.user, 'edit', 'Settings', 'shares', { mode: old }, { mode: mode, shares: p.shares || null });
      flushAudit_();
      return { users: usersPayload_(true, ctx.user), settings: appSettings_() };
    });
  });

  handler_('audit.list', { admin: true }, function (p, ctx) {
    var rows = Db.rows('Audit');
    var limit = Math.min(Math.max(Number(p.limit) || 100, 1), 500);
    var hide = !canSee_(ctx.user, (owner_() || {}).id);
    if (hide) rows = rows.filter(function (r) { return !(r.table === 'Users' && isOwner_(r.recordId)); });
    return rows.slice(-limit).reverse().map(function (r) { return Object.assign(clean_(r), hide && isOwner_(r.userId) ? { userName: 'Admin' } : {}); });
  });

  handler_('deleted.list', { admin: true }, function () {
    var out = [];
    Object.keys(EDIT_RULES_).forEach(function (t) {
      Db.rows(t).forEach(function (r) {
        if (r.deleted && !(t === 'Sales' && r.receiptId)) out.push({ table: t, record: clean_(r) }); // a receipt's own sales cannot be restored
      });
    });
    out.sort(function (a, b) { return (b.record.updatedAt || '') < (a.record.updatedAt || '') ? -1 : 1; });
    return out.slice(0, 300);
  });

  // Admin can restore anything. Others can only bring back what they deleted themselves (the Undo button).
  handler_('restore', {}, function (p, ctx) {
    return withLock_(function () {
      var table = String(p.table || '');
      var rule = EDIT_RULES_[table];
      if (!rule) throw userError_('This cannot be restored.');
      var r = byId_(table, p.id);
      if (!r || !r.deleted) throw userError_('Nothing to restore.');
      if (ctx.user.role !== 'Admin' && (!mayEdit_(rule, ctx.user) || r.updatedBy !== ctx.user.id)) throw userError_('Only the Admin can restore this.', 'forbidden');
      if (table === 'Sales' && r.receiptId) throw userError_('Sales from a voided receipt cannot be restored.');
      r.deleted = false; r.updatedBy = ctx.user.id; r.updatedAt = Auth.stamp();
      Db.update(table, [r]);
      auditLater_(ctx.user, 'restore', table, r.id, null, clean_(r));
      var changes = {};
      changes[table] = [clean_(r)];
      if (table === 'BillTemplates') {
        var bills = Db.rows('Bills').filter(function (b) { return b.templateId === r.id && b.deleted; });
        bills.forEach(function (b) { b.deleted = false; b.updatedBy = ctx.user.id; b.updatedAt = r.updatedAt; });
        Db.update('Bills', bills);
        changes.Bills = bills.map(clean_);
        ensureBills_(changes);
      }
      flushAudit_();
      return { changes: changes };
    });
  });
}
