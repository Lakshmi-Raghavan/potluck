/**
 * Sample.js — practice data so the family can try the app safely.
 *
 * Every sample row is marked isSample = TRUE, so "Clear sample data" removes
 * exactly those rows and nothing else.
 *
 * Admin buttons: More > Settings > Sample data.
 * Developers: run devLoadSampleData() / devClearSampleData() from the editor.
 */

function sampleRecords_(adminId, partnerIds, today) {
  var seed = 7;
  function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
  function pick(a) { return a[Math.floor(rnd() * a.length)]; }
  var now = Auth.stamp();
  function rec(extra) {
    return Object.assign({ id: Auth.randomId(), createdBy: adminId, createdAt: now, updatedBy: '', updatedAt: '', deleted: false, isSample: true }, extra);
  }
  var channels = liveRows_('Channels').filter(function (c) { return c.active !== false; });
  if (!channels.length) throw userError_('Please add a sales channel first.');
  // A direct channel to show how one looks (orders by Instagram message, paid by UPI). Cleared with the rest.
  var extraChannels = [];
  var all = liveRows_('Channels');
  if (all.length < MAX_CHANNELS_ && !all.some(function (c) { return /instagram/i.test(c.name); })) {
    var ig = rec({ name: 'Instagram (sample)', kind: 'direct', commissionPct: 0, isShop: false, active: true,
      sortOrder: all.reduce(function (a, c) { return Math.max(a, c.sortOrder || 0); }, 0) + 1,
      paymentPct: 0, gstOnFeesPct: 0, tdsPct: 0, gstDeductPct: 0 });
    extraChannels.push(ig);
    channels.push(ig);
  }
  var payers = partnerIds.length ? partnerIds : [adminId];

  var menuDefs = [
    ['Idli plate (sample)', 49], ['Masala dosa (sample)', 79], ['Pongal (sample)', 69],
    ['Medu vada (sample)', 45], ['Filter coffee (sample)', 30]
  ];
  var menu = menuDefs.map(function (m, i) {
    var cp = {};
    channels.forEach(function (c) { if (Calc.isPlatform(c) && c.commissionPct > 0) cp[c.id] = m[1] + 10; });
    return rec({ name: m[0], shopPrice: m[1], channelPrices: cp, active: true, sortOrder: 100 + i });
  });
  var stockDefs = [['Parcel box (sample)', 'pcs', 50], ['Sambar cover (sample)', 'pcs', 100],
    ['Chutney cover (sample)', 'pcs', 100], ['Carry bag (sample)', 'pcs', 40], ['Coffee cup (sample)', 'pcs', 30]];
  var stock = stockDefs.map(function (s) { return rec({ name: s[0], unit: s[1], alertLevel: s[2], active: true }); });
  var S = {};
  stock.forEach(function (s, i) { S[i] = s.id; });
  var rulesDef = [[0, [0, 1, 2]], [1, [0, 1, 2]], [2, [0, 1]], [3, [0, 2]], [4, [4]]];
  var rules = [];
  rulesDef.forEach(function (r) { r[1].forEach(function (si) { rules.push(rec({ menuItemId: menu[r[0]].id, stockItemId: S[si], qtyPerUnit: 1 })); }); });

  var d30 = Calc.addDays(today, -30), d10 = Calc.addDays(today, -10);
  var purchases = [
    [0, 1000, 5000, d30], [1, 1000, 600, d30], [2, 1000, 500, d30], [3, 300, 450, d30], [4, 300, 600, d30],
    [0, 600, 3300, d10], [1, 600, 390, d10], [2, 600, 330, d10]
  ].map(function (p, i) {
    return rec({ date: p[3], stockItemId: S[p[0]], qty: p[1], totalCost: p[2], paidBy: payers[i % payers.length], note: 'Sample purchase' });
  });
  var adjust = [rec({ date: Calc.addDays(today, -5), stockItemId: S[0], qty: -5, reason: 'Damaged' })];

  var sales = [], expenses = [];
  for (var back = 20; back >= 0; back--) {
    var d = Calc.addDays(today, -back);
    menu.forEach(function (m) {
      channels.forEach(function (c, ci) {
        var q = Math.floor(rnd() * (ci === 0 ? 14 : Calc.isPlatform(c) ? 9 : 4));
        if (!q) return;
        sales.push(rec({
          date: d, menuItemId: m.id, itemName: m.name, channelId: c.id, channelName: c.name, qty: q,
          price: Calc.priceFor(m, c.id), commissionPct: c.commissionPct, receiptId: '', note: ''
        }));
      });
    });
    expenses.push(rec({ date: d, kind: 'everyday', description: pick(['Vegetables', 'Rice and dal', 'Milk', 'Coconut and spices']),
      amount: 300 + Math.round(rnd() * 600), months: 1, paidBy: pick(payers.concat(['cash'])) }));
    if (back % 4 === 0) expenses.push(rec({ date: d, kind: 'everyday', description: 'Gas cylinder', amount: 1100, months: 1, paidBy: pick(payers) }));
  }
  expenses.push(rec({ date: Calc.addDays(today, -40), kind: 'onetime', description: 'Commercial stove (sample)', amount: 18000, months: 6, paidBy: payers[0] }));
  expenses.push(rec({ date: Calc.addDays(today, -12), kind: 'onetime', description: 'Signboard (sample)', amount: 4500, months: 1, paidBy: payers[payers.length - 1] }));

  var start = Calc.addMonths(Calc.monthOf(today), -2);
  var templates = [
    rec({ name: 'Rent (sample)', usualAmount: 12000, startMonth: start, endMonth: '', paidBy: payers[0], active: true }),
    rec({ name: 'Electricity (sample)', usualAmount: 2500, startMonth: start, endMonth: '', paidBy: 'cash', active: true }),
    rec({ name: 'Helper salary (sample)', usualAmount: 9000, startMonth: start, endMonth: '', paidBy: 'cash', active: true })
  ];
  var other = [rec({ date: Calc.addDays(today, -3), description: 'Catering advance (sample)', amount: 1500 })];

  // Two weekly payouts per delivery app, made from the sample sales above. The last week has none yet,
  // so Reports show those days as an estimate.
  var payouts = [];
  channels.filter(Calc.isPlatform).forEach(function (c, ci) {
    [[-20, -14, -12], [-13, -7, -5]].forEach(function (w, wi) {
      var from = Calc.addDays(today, w[0]), to = Calc.addDays(today, w[1]);
      var A = sales.filter(function (l) { return l.channelId === c.id && l.date >= from && l.date <= to; })
        .reduce(function (a, l) { return a + Calc.toPaise(l.qty * l.price); }, 0) / 100;
      if (!A) return;
      var r2 = function (v) { return Math.round(v * 100) / 100; };
      var commission = -r2(A * c.commissionPct / 100), pay = -r2(A * 0.02);
      var p = { channelId: c.id, fromDate: from, toDate: to, payoutDate: Calc.addDays(today, w[2]),
        customerPaid: A, commission: commission, paymentCharges: pay, complaints: wi ? -r2(A * 0.005) : 0,
        gstDeduct: 0, tds: -r2(A * 0.001), gst18: -r2(-(commission + pay) * 0.18), ads: ci ? -150 : 0, other: wi ? 0 : 20, note: 'Sample payout' };
      p.bankAmount = Calc.payoutBreakdown(p).net;
      payouts.push(rec(p));
    });
  });

  return {
    Channels: extraChannels, MenuItems: menu, StockItems: stock, UsageRules: rules, StockPurchases: purchases, StockAdjust: adjust,
    Sales: sales, Expenses: expenses, BillTemplates: templates, OtherIncome: other, Payouts: payouts
  };
}

/** A made-up logo for practice (drawn for PotLuck), used only when the business has no logo yet. */
var SAMPLE_LOGO_ = { w: 360, h: 128, image: 'data:image/png;base64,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' };

function loadSample_(user) {
  return withLock_(function () {
    if (Db.rows('MenuItems').some(function (m) { return m.isSample && !m.deleted; })) {
      throw userError_('Sample data is already loaded. Clear it first.');
    }
    var partners = Db.rows('Users').filter(function (u) { return u.active && u.isPartner; }).map(function (u) { return u.id; });
    var recs = sampleRecords_(user.id, partners, Calc.todayISO());
    Object.keys(recs).forEach(function (t) { Db.insert(t, recs[t]); });
    ensureBills_(null);
    if (!logoMeta_()) {
      var logo = storeImage_('Sample logo', SAMPLE_LOGO_.image, SAMPLE_LOGO_.w, SAMPLE_LOGO_.h);
      logo.sample = true;
      setSetting_('logo', logo);
    }
    auditLater_(user, 'sample.load', '', '', null, null);
    flushAudit_();
    return true;
  });
}

function clearSample_(user) {
  return withLock_(function () {
    var removed = 0;
    DATA_TABLES.forEach(function (t) { removed += Db.removeRows(t, function (r) { return !r.isSample; }); });
    var logo = logoMeta_();
    if (logo && logo.sample) { setSetting_('logo', null); binImage_(logo); } // a logo you chose yourself stays
    auditLater_(user, 'sample.clear', '', '', null, { rowsRemoved: removed });
    flushAudit_();
    return removed;
  });
}

function defineSampleHandlers_() {
  handler_('sample.load', { admin: true }, function (p, ctx) { loadSample_(ctx.user); return snapshot_(ctx.user); });
  handler_('sample.clear', { admin: true }, function (p, ctx) { clearSample_(ctx.user); return snapshot_(ctx.user); });
}

/** For developers: run from the Apps Script editor. */
function devLoadSampleData() {
  var admin = Db.rows('Users').filter(function (u) { return u.role === 'Admin' && u.active; })[0];
  if (!admin) throw new Error('Finish the first-run setup in the app first.');
  loadSample_(admin);
  Logger.log('Sample data loaded.');
}
function devClearSampleData() {
  var admin = Db.rows('Users').filter(function (u) { return u.role === 'Admin' && u.active; })[0];
  Logger.log('Removed ' + clearSample_(admin) + ' sample rows.');
}
