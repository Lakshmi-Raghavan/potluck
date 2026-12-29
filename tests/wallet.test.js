/* 2.11: the wallet, stock bought by weight and counted by the piece, and what one of each item leaves. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../dev/fakes.js');
const Calc = require('../src/Calc.js');
const ok = (r) => { assert.equal(r.ok, true, JSON.stringify(r)); return r.data; };
const j = (x) => JSON.stringify(x);

function start() {
  const s = createServer(null);
  const { token } = ok(s.call(null, 'setup', {
    business: { name: 'Test Kitchen' }, admin: { name: 'Asha', pin: '1111', isPartner: true }, partners: [{ name: 'Ravi', pin: '2222' }],
    channels: [{ name: 'Shop' }, { name: 'Swiggy', kind: 'platform' }], menu: [{ name: 'Idli', prices: [30, 40] }, { name: 'Tea', prices: [2, 2] }], stock: []
  }));
  const save = (table, record) => ok(s.call(token, 'save', { table, record })).changes;
  const T = () => ok(s.call(token, 'snapshot', {})).tables;
  const data = () => s.ctx.calcData_();
  const snap = ok(s.call(token, 'snapshot', {}));
  return { s, token, save, T, data, snap };
}

test('wallet: sales, app money, other income and partners\' cash go in; only what the business paid goes out', () => {
  const { s, token, save, snap, T, data } = start();
  const pid = (n) => snap.tables.Partners.find((p) => p.name === n).id;
  const ch = (n) => snap.tables.Channels.find((c) => c.name === n).id;
  const idli = snap.tables.MenuItems.find((m) => m.name === 'Idli').id;
  save('Capital', { partnerId: pid('Ravi'), date: '2026-11-28', amount: 10000 });
  ok(s.call(token, 'sales.add', { date: '2026-12-01', lines: [{ menuItemId: idli, channelId: ch('Shop'), qty: 10 }, { menuItemId: idli, channelId: ch('Swiggy'), qty: 5 }] }));
  ok(s.call(token, 'sales.add', { date: '2026-12-02', lines: [{ menuItemId: idli, channelId: ch('Shop'), qty: 4 }] }));
  ok(s.call(token, 'apps.money', { date: '2026-12-03', amounts: [{ channelId: ch('Swiggy'), amount: 155.5 }] }));
  save('OtherIncome', { date: '2026-12-02', description: 'Catering', amount: 500 });
  save('Expenses', { kind: 'everyday', description: 'Milk', amount: 120.25, date: '2026-12-02', paidBy: 'cash' });
  save('Expenses', { kind: 'everyday', description: 'Gas', amount: 900, date: '2026-12-02', paidBy: pid('Ravi') });
  save('Expenses', { kind: 'onetime', description: 'Stove', amount: 9000, invest: true, date: '2026-12-04', paidBy: 'split', paidSplit: [{ id: 'cash', amount: 6000 }, { id: pid('Ravi'), amount: 3000 }] });

  const w = s.ctx.Calc.wallet(data(), T().Partners, snap.users, '2026-12-01', '2026-12-31');
  assert.equal(w.opening, 10000);
  assert.equal(j([w.in.cash, w.in.sales, w.in.apps, w.in.other, w.in.total]), j([0, 420, 155.5, 500, 1075.5]), 'the app sale brings nothing until the app pays');
  assert.equal(j([w.out.everyday, w.out.assets, w.out.total]), j([120.25, 6000, 6120.25]), 'a partner\'s own money never leaves the wallet');
  assert.equal(w.closing, 4955.25);
  // the balance after each movement, newest first; the last one is the balance now
  assert.equal(j(w.list.map((x) => x.balance)), j([4955.25, 10955.25, 10799.75, ...w.list.slice(3).map((x) => x.balance)]));
  assert.equal(w.list[0].balance, w.closing);
  // days join up: the end of one is the start of the next, and it all agrees with the report's sales
  const a = s.ctx.Calc.wallet(data(), T().Partners, snap.users, '0000-01-01', '2026-12-02'), b = s.ctx.Calc.wallet(data(), T().Partners, snap.users, '2026-12-03', '2026-12-31');
  assert.equal(a.closing, b.opening); assert.equal(b.closing, w.closing); assert.equal(a.opening, 0);
  assert.equal(w.in.sales + w.in.apps, s.ctx.Calc.salesMoney(data(), '2026-12-01', '2026-12-31').money);
  assert.equal(w.out.total, s.ctx.Calc.businessCash(data(), T().Partners, snap.users, '2026-12-01', '2026-12-31').dates.total);
  const pdf = JSON.stringify(s.ctx.reportLayout_({ view: 'range', from: '2026-12-01', to: '2026-12-31' }));
  assert.ok(pdf.includes('Wallet (business cash)') && pdf.includes('4,955.25'), pdf);
});

test('stock by weight: 310 grams at ₹260 a kg, counted into pieces', () => {
  const { s, token, save, T, data, snap } = start();
  const idli = snap.tables.MenuItems.find((m) => m.name === 'Idli'), tea = snap.tables.MenuItems.find((m) => m.name === 'Tea'), shop = snap.tables.Channels[0];
  const cover = save('StockItems', { name: 'Cover', unit: 'kg', useIn: 'pcs', rate: 250 }).StockItems[0];
  save('UsageRules', { menuItemId: idli.id, stockItemId: cover.id, qtyPerUnit: 2 });
  save('UsageRules', { menuItemId: tea.id, stockItemId: cover.id, qtyPerUnit: 2 });
  const r = save('StockPurchases', { date: '2026-12-01', stockItemId: cover.id, qty: 0.31, rate: 260, totalCost: 80.6, paidBy: 'cash' });
  assert.equal(r.StockPurchases[0].unit, 'kg');
  assert.equal(r.StockItems[0].rate, 260, 'the newest rate is kept for the next purchase');
  // not counted yet: never read as 0.31 of a piece
  let st = s.ctx.Calc.stockLedger(data()).items[cover.id];
  assert.equal(j([st.uncounted.length, st.onHand, st.priced]), j([1, 0, false]));
  assert.equal(s.ctx.Calc.itemMargin(idli, data()).missing, true);
  // counted: 62 pieces, so ₹1.30 each
  save('StockPurchases', { id: r.StockPurchases[0].id, pieces: 62 });
  st = s.ctx.Calc.stockLedger(data()).items[cover.id];
  assert.equal(j([st.uncounted.length, st.onHand, Math.round(st.avgCost * 100) / 100]), j([0, 62, 1.3]));
  const x = s.ctx.Calc.itemMargin(idli, data());
  assert.equal(j([x.packing, x.missing, x.on(shop).left]), j([2.6, false, 27.4]));
  assert.equal(s.ctx.Calc.itemMargin(tea, data()).on(shop).left, -0.6, 'a ₹2 tea in ₹2.60 of covers is a loss');
  assert.equal(s.ctx.Calc.itemMargin(Object.assign({}, idli, { foodCost: 12.4 }), data()).on(shop).left, 15);
  // selling uses pieces, and the cost of packing used follows
  ok(s.call(token, 'sales.add', { date: '2026-12-02', lines: [{ menuItemId: idli.id, channelId: shop.id, qty: 10 }] }));
  assert.equal(s.ctx.Calc.stockLedger(data()).items[cover.id].onHand, 42);
  assert.equal(s.ctx.Calc.rangeTotals(data(), '2026-12-01', '2026-12-31', s.ctx.Calc.stockLedger(data())).packing, 26);
  // the next purchase, not counted: about 200 pieces in a kg, as before
  save('StockPurchases', { date: '2026-12-03', stockItemId: cover.id, qty: 0.5, rate: 260, totalCost: 130, paidBy: 'cash' });
  assert.equal(Math.round(s.ctx.Calc.stockLedger(data()).items[cover.id].onHand), 142);
  const pdf = JSON.stringify(s.ctx.reportLayout_({ view: 'range', from: '2026-12-01', to: '2026-12-31' }));
  assert.ok(pdf.includes('Cover, 0.31 kg, paid by Wallet'), pdf);
  // sold before the first purchase was typed: the books spread the bill over what is left, the item's profit uses the real price of one
  const old = save('StockItems', { name: 'Lid', unit: 'pcs' }).StockItems[0];
  save('UsageRules', { menuItemId: tea.id, stockItemId: old.id, qtyPerUnit: 1 });
  ok(s.call(token, 'sales.add', { date: '2026-12-02', lines: [{ menuItemId: tea.id, channelId: shop.id, qty: 50 }] }));
  save('StockPurchases', { date: '2026-12-05', stockItemId: old.id, qty: 100, totalCost: 100, paidBy: 'cash' });
  assert.equal(s.ctx.Calc.stockLedger(data()).items[old.id].avgCost, 2);
  assert.equal(s.ctx.Calc.itemMargin(tea, data()).packs.find((k) => k.item.id === old.id).each, 1);
  // bad numbers
  assert.equal(s.call(token, 'save', { table: 'StockPurchases', record: { date: '2026-12-03', stockItemId: cover.id, qty: 1, totalCost: 5, pieces: 2.5, paidBy: 'cash' } }).ok, false);
  assert.equal(T().StockPurchases.length, 3);
});

test('an item bought by the piece before can change to kg: the old purchases stay pieces', () => {
  const { s, token, save, T, data } = start();
  const box = save('StockItems', { name: 'Box', unit: 'pcs' }).StockItems[0];
  save('StockPurchases', { date: '2026-12-01', stockItemId: box.id, qty: 100, totalCost: 300, paidBy: 'cash' });
  assert.equal(s.call(token, 'save', { table: 'StockItems', record: { id: box.id, unit: 'kg' } }).ok, false, 'pieces cannot be read as kg');
  save('StockItems', { id: box.id, unit: 'kg', useIn: 'pcs' });
  save('StockPurchases', { date: '2026-12-02', stockItemId: box.id, qty: 0.5, totalCost: 200, pieces: 50, paidBy: 'cash' });
  assert.equal(j(T().StockPurchases.map((p) => p.unit)), j(['pcs', 'kg']));
  assert.equal(s.ctx.Calc.stockLedger(data()).items[box.id].onHand, 150);
});

test('units', () => {
  const names = Calc.UNITS.map((u) => u[0]);
  assert.equal(new Set(names).size, names.length);
  ['pcs', 'kg', 'g', 'cm', 'm', 'rolls', 'packages', 'packets', 'dozen', 'litre'].forEach((u) => assert.ok(names.includes(u), u));
  assert.equal(Calc.unitFactor('kg', 'g'), 1000);
  assert.equal(Calc.unitFactor('m', 'cm'), 100);
  assert.equal(Calc.unitFactor('dozen', 'pcs'), 12);
  assert.equal(Calc.unitFactor('kg', 'pcs'), 0);
  assert.equal(Calc.unitInfo('Pieces').unit, 'pcs'); assert.equal(Calc.unitInfo('KG.').unit, 'kg'); assert.equal(Calc.unitInfo('thing').known, false);
  // an item from before 2.11 (no unit on its purchases) counts exactly as it did
  const item = { id: 'a', unit: 'rolls' };
  assert.equal(j(Calc.stockQty({ stockItemId: 'a', qty: 3 }, item, [])), j({ qty: 3, est: false }));
  assert.equal(Calc.countUnit(item), 'rolls');
});

test('notes on an expense are kept, changed and emptied, and change no money', () => {
  const { s, token, save, T, data } = start();
  const e = save('Expenses', { kind: 'everyday', description: 'Vegetables', amount: 120, date: '2026-12-02', paidBy: 'cash', note: ' Tomato 2 kg\r\nOnion ' }).Expenses[0];
  assert.equal(e.note, 'Tomato 2 kg\nOnion');
  const before = s.ctx.Calc.rangeTotals(data(), '2026-12-01', '2026-12-31', s.ctx.Calc.stockLedger(data())).everyday;
  assert.equal(save('Expenses', { id: e.id, amount: 120 }).Expenses[0].note, 'Tomato 2 kg\nOnion', 'a save without the note keeps it');
  save('Expenses', { id: e.id, note: '=1+1' });
  assert.equal(T().Expenses[0].note, '=1+1', 'text, never a formula');
  save('Expenses', { id: e.id, note: '' });
  assert.equal(T().Expenses[0].note, '');
  assert.equal(s.ctx.Calc.rangeTotals(data(), '2026-12-01', '2026-12-31', s.ctx.Calc.stockLedger(data())).everyday, before);
  assert.equal(save('Expenses', { kind: 'onetime', description: 'Stove', amount: 900, months: 1, invest: true, date: '2026-12-02', paidBy: 'cash', note: 'Bill 42' }).Expenses[0].note, 'Bill 42');
});

test('stock that is not counted: buying again finishes the last purchase', () => {
  const { s, token, save, T, data, snap } = start();
  const it = save('StockItems', { name: 'Cover', byBuy: true }).StockItems[0];
  const buy = (x) => save('StockPurchases', Object.assign({ stockItemId: it.id, paidBy: 'cash' }, x)).StockPurchases[0];
  const used = (from, to) => s.ctx.Calc.rangeTotals(data(), from, to, s.ctx.Calc.stockLedger(data())).packing;
  const a = buy({ date: '2026-11-20', qty: 0.31, unit: 'kg', rate: 260, totalCost: 80.6 });
  assert.equal(a.unit, 'kg');
  assert.equal(used('2026-11-01', '2026-12-31'), 0, 'in use, not an expense yet');
  assert.equal(s.ctx.Calc.rangeReport(data(), '2026-11-01', '2026-11-30', T().Partners, 'equal').closingValue, 80.6);
  // bought by the piece next time: the first is finished on that day
  const b = buy({ date: '2026-12-05', qty: 100, unit: 'pcs', rate: 1.5, totalCost: 150 });
  assert.equal(b.unit, 'pcs');
  assert.equal(j([used('2026-11-01', '2026-11-30'), used('2026-12-05', '2026-12-05'), used('2026-12-06', '2026-12-31')]), j([0, 80.6, 0]));
  // sales, rules and extra packing leave it alone
  const idli = snap.tables.MenuItems.find((m) => m.name === 'Idli'), shop = snap.tables.Channels[0];
  save('UsageRules', { menuItemId: idli.id, stockItemId: it.id, qtyPerUnit: 2 });
  ok(s.call(token, 'sales.add', { date: '2026-12-06', lines: [{ menuItemId: idli.id, channelId: shop.id, qty: 10 }] }));
  save('StockAdjust', { stockItemId: it.id, date: '2026-12-06', qty: -3, kind: 'packing' });
  assert.equal(used('2026-11-01', '2026-12-31'), 80.6);
  assert.equal(s.ctx.Calc.itemMargin(idli, data()).packing, 3, 'bought by the piece, so the cost for one sale is known');
  // twice on one day: each finishes the one before it
  const c = buy({ date: '2026-12-10', qty: 1, unit: 'packets', totalCost: 40 });
  buy({ date: '2026-12-10', qty: 2, unit: 'packets', totalCost: 90 });
  const st = () => s.ctx.Calc.stockLedger(data()).items[it.id];
  assert.equal(used('2026-12-10', '2026-12-10'), 190);
  assert.equal(j([st().current.totalCost, st().ended[c.id], st().uncounted.length]), j([90, '2026-12-10', 0]));
  // what was bought always equals what was used up plus what is in use
  assert.equal(used('2026-01-01', '2026-12-31') + st().value, 80.6 + 150 + 40 + 90);
  // deleting a purchase puts it right
  ok(s.call(token, 'remove', { table: 'StockPurchases', ids: [b.id] }));
  assert.equal(j([used('2026-12-05', '2026-12-05'), used('2026-12-10', '2026-12-10')]), j([0, 120.6]));
  assert.equal(s.call(token, 'save', { table: 'StockPurchases', record: { stockItemId: it.id, date: '2026-12-11', qty: 1, unit: 'blah', totalCost: 5, paidBy: 'cash' } }).ok, false);
  // back to counting in pieces is refused while it was bought by the kg
  assert.equal(s.call(token, 'save', { table: 'StockItems', record: { id: it.id, byBuy: false } }).ok, false);
});

test('the update stops counting only for stock that nobody could count', () => {
  const { s, token, save, T, snap } = start();
  const mk = (name, x) => save('StockItems', Object.assign({ name, unit: 'pcs' }, x)).StockItems[0].id;
  const idli = snap.tables.MenuItems[0].id, box = mk('Box'), bag = mk('Bag'), cover = mk('Cover', { unit: 'kg', useIn: 'pcs' });
  [box, cover].forEach((id) => save('UsageRules', { menuItemId: idli, stockItemId: id, qtyPerUnit: 1 }));
  save('StockPurchases', { stockItemId: box, date: '2026-12-01', qty: 100, totalCost: 200, paidBy: 'cash' });
  save('StockPurchases', { stockItemId: cover, date: '2026-12-01', qty: 1, totalCost: 200, paidBy: 'cash' });
  s.ctx.setSetting_('stockByBuy', false); s.ctx.setSetting_('schemaVersion', '2.12');
  ok(s.call(token, 'snapshot', {}));
  const by = Object.fromEntries(T().StockItems.map((x) => [x.name, !!x.byBuy]));
  assert.equal(j(by), j({ Box: false, Bag: true, Cover: true }));
});
