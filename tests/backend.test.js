/* End-to-end server tests using the local stand-ins for Google (dev/fakes.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../dev/fakes.js');

function ok(res) {
  assert.equal(res.ok, true, 'expected ok, got: ' + JSON.stringify(res));
  return res.data;
}

function setupServer() {
  const s = createServer(null);
  assert.equal(ok(s.call(null, 'setupStatus', {})).needsSetup, true);
  const { token } = ok(s.call(null, 'setup', {
    business: { name: 'Test Kitchen', address: '1 Main Road, Chennai', extra: 'FSSAI 123', prefix: 'R', footer: 'Thanks!' },
    admin: { name: 'Admin', pin: '1234', isPartner: true },
    partners: [{ name: 'Kiran', pin: '2222' }, { name: 'Meera', pin: '3333' }, { name: 'Nila', pin: '4444' }],
    channels: [{ name: 'Shop', commissionPct: 0 }, { name: 'Swiggy', commissionPct: 30, kind: 'platform' }, { name: 'Zomato', commissionPct: 30, kind: 'platform' }],
    menu: [{ name: 'Idli plate', shopPrice: 49 }],
    stock: [{ name: 'Parcel box', unit: 'pcs', alertLevel: 20 }]
  }));
  return { s, token };
}

test('setup, login, wrong PIN lockout, logout', () => {
  const { s, token } = setupServer();
  assert.equal(ok(s.call(null, 'setupStatus', {})).needsSetup, false);
  // setup cannot run twice
  assert.equal(s.call(null, 'setup', {}).ok, false);

  const opts = ok(s.call(null, 'loginOptions', {}));
  assert.equal(opts.businessName, 'Test Kitchen');
  assert.deepEqual(opts.users.map((u) => u.name), ['Kiran', 'Meera', 'Nila'], 'the main admin is not in the list others see');
  assert.ok(!('pinHash' in opts.users[0]), 'no PIN hashes before login');

  const kiran = opts.users[0].id;
  for (let i = 1; i <= 4; i++) {
    const r = s.call(null, 'login', { userId: kiran, pin: '9999' });
    assert.equal(r.code, 'badpin');
  }
  const locked = s.call(null, 'login', { userId: kiran, pin: '9999' });
  assert.equal(locked.code, 'locked');
  // even the right PIN is refused while locked
  assert.equal(s.call(null, 'login', { userId: kiran, pin: '2222' }).code, 'locked');
  // Admin unlocks
  ok(s.call(token, 'users.unlock', { id: kiran }));
  const t2 = ok(s.call(null, 'login', { userId: kiran, pin: '2222' })).token;

  // Members cannot do Admin things
  assert.equal(s.call(t2, 'users.save', { name: 'X', pin: '1111' }).code, 'forbidden');
  assert.equal(s.call(t2, 'save', { table: 'Channels', record: { name: 'X', commissionPct: 5 } }).code, 'forbidden');

  ok(s.call(t2, 'logout', {}));
  assert.equal(s.call(t2, 'snapshot', {}).code, 'auth');
  assert.equal(s.call('not-a-real-token-at-all-xxxxx', 'snapshot', {}).code, 'auth');

  // PINs are stored hashed, never as typed
  const users = s.book.getSheetByName('Users').data;
  assert.ok(!JSON.stringify(users).includes('"2222"'));
});

test('day sales grid: create, change, zero out, undo', () => {
  const { s, token } = setupServer();
  const snap = ok(s.call(token, 'snapshot', {}));
  const [shop, swiggy] = snap.tables.Channels;
  const idli = snap.tables.MenuItems[0];
  const date = '2026-12-10';

  let r = ok(s.call(token, 'sales.saveDay', { date, cells: [
    { menuItemId: idli.id, channelId: shop.id, qty: 10, price: 49 },
    { menuItemId: idli.id, channelId: swiggy.id, qty: 4, price: 39 }
  ] }));
  assert.equal(r.changes.Sales.length, 2);
  const sw = r.changes.Sales.find((x) => x.channelId === swiggy.id);
  assert.equal(sw.commissionPct, 30, 'commission % is copied onto the line');
  assert.equal(sw.price, 39, 'opening-offer price kept');

  // Commission change later does not alter old lines
  ok(s.call(token, 'save', { table: 'Channels', record: { id: swiggy.id, name: 'Swiggy', commissionPct: 25 } }));
  r = ok(s.call(token, 'sales.saveDay', { date, cells: [{ menuItemId: idli.id, channelId: swiggy.id, qty: 6, price: 39 }] }));
  assert.equal(r.changes.Sales[0].qty, 6);
  assert.equal(r.changes.Sales[0].commissionPct, 30);
  assert.deepEqual(r.previous, [{ menuItemId: idli.id, channelId: swiggy.id, qty: 4, price: 39 }]);

  // Undo = save the previous values back
  ok(s.call(token, 'sales.saveDay', { date, cells: r.previous }));
  let sales = ok(s.call(token, 'snapshot', {})).tables.Sales;
  assert.equal(sales.find((x) => x.channelId === swiggy.id).qty, 4);

  // Setting a cell to 0 removes the line (soft delete)
  ok(s.call(token, 'sales.saveDay', { date, cells: [{ menuItemId: idli.id, channelId: shop.id, qty: 0, price: 49 }] }));
  sales = ok(s.call(token, 'snapshot', {})).tables.Sales;
  assert.equal(sales.length, 1);

  // Audit has entries with old and new values
  const audit = ok(s.call(token, 'audit.list', {}));
  assert.ok(audit.some((a) => a.action === 'edit' && a.table === 'Sales' && a.oldValue.includes('"qty":4')));
});

test('formula injection is neutralised and text round-trips', () => {
  const { s, token } = setupServer();
  const r = ok(s.call(token, 'save', { table: 'Expenses', record: {
    date: '2026-12-10', kind: 'everyday', description: '=HYPERLINK("x")', amount: 100, paidBy: 'cash'
  } }));
  const id = r.changes.Expenses[0].id;
  const exp = ok(s.call(token, 'snapshot', {})).tables.Expenses.find((e) => e.id === id);
  assert.equal(exp.description, '=HYPERLINK("x")');
});

test('monthly bills are created lazily and can be edited; delete and restore', () => {
  const { s, token } = setupServer();
  const today = s.ctx.Calc.todayISO();
  const start = s.ctx.Calc.addMonths(today.slice(0, 7), -2);
  const r = ok(s.call(token, 'save', { table: 'BillTemplates', record: { name: 'Rent', usualAmount: 15000, startMonth: start, paidBy: 'cash' } }));
  assert.equal(r.changes.Bills.length, 3, 'three months of rent');
  const tpl = r.changes.BillTemplates[0];
  const bill = r.changes.Bills[0];
  ok(s.call(token, 'save', { table: 'Bills', record: { id: bill.id, amount: 16000 } }));
  // Opening the app again does not duplicate
  let snap = ok(s.call(token, 'snapshot', {}));
  assert.equal(snap.tables.Bills.length, 3);
  assert.equal(snap.tables.Bills.find((b) => b.id === bill.id).amount, 16000);
  // Deleting the template removes its bills; restore brings them back
  ok(s.call(token, 'remove', { table: 'BillTemplates', ids: [tpl.id] }));
  assert.equal(ok(s.call(token, 'snapshot', {})).tables.Bills.length, 0);
  ok(s.call(token, 'restore', { table: 'BillTemplates', id: tpl.id }));
  snap = ok(s.call(token, 'snapshot', {}));
  assert.equal(snap.tables.Bills.length, 3);
});

test('receipts: continuous numbers, record sales, void reverses', () => {
  const { s, token } = setupServer();
  const snap = ok(s.call(token, 'snapshot', {}));
  const idli = snap.tables.MenuItems[0];
  const r1 = ok(s.call(token, 'receipt.make', {
    lines: [{ menuItemId: idli.id, description: 'Idli plate', qty: 2, rate: 49 }, { description: 'Extra chutney', qty: 1, rate: 10 }],
    discount: 8, paymentMode: 'UPI', recordSales: true, customerName: '<b>Arjun</b>'
  }));
  assert.equal(r1.receipt.number, 'R-0001');
  assert.equal(r1.receipt.total, 100);
  assert.ok(r1.file && r1.file.base64, 'a file is returned');
  const html = Buffer.from(r1.file.base64, 'base64').toString('utf8');
  assert.ok(html.includes('Rupees One Hundred Only'));
  assert.ok(html.includes('&lt;b&gt;Arjun&lt;/b&gt;'), 'customer name is escaped');
  assert.ok(html.includes('FSSAI 123'));
  assert.equal(r1.changes.Sales.length, 3, 'two lines + discount line');

  const r2 = ok(s.call(token, 'receipt.make', { lines: [{ description: 'Tea', qty: 1, rate: 15 }] }));
  assert.equal(r2.receipt.number, 'R-0002');
  assert.equal(r2.changes.Sales, undefined, 'not recorded in sales by default');

  ok(s.call(token, 'receipt.void', { id: r1.receipt.id, reason: 'Customer cancelled' }));
  const after = ok(s.call(token, 'snapshot', {}));
  assert.equal(after.tables.Sales.length, 0, 'voiding removes its sales lines');
  assert.equal(after.tables.Receipts.find((x) => x.id === r1.receipt.id).status, 'void');
  const r3 = ok(s.call(token, 'receipt.make', { lines: [{ description: 'Tea', qty: 1, rate: 15 }] }));
  assert.equal(r3.receipt.number, 'R-0003', 'numbers are never reused');
});

test('sample data loads and clears only sample rows', () => {
  const { s, token } = setupServer();
  const snap = ok(s.call(token, 'sample.load', {}));
  assert.ok(snap.tables.Sales.length > 20);
  assert.ok(snap.tables.Bills.length >= 9);
  assert.equal(snap.tables.Payouts.length, 4, 'two sample payouts for each delivery app');
  for (const p of snap.tables.Payouts) assert.ok(p.amount > 0 && s.ctx.Calc.isISODate(p.payoutDate));
  const cleared = ok(s.call(token, 'sample.clear', {}));
  assert.equal(cleared.tables.Sales.length, 0);
  assert.equal(cleared.tables.Payouts.length, 0);
  assert.equal(cleared.tables.MenuItems.length, 1, 'the real menu item is kept');
});

test('custom partner shares must add to 100', () => {
  const { s, token } = setupServer();
  const snap = ok(s.call(token, 'snapshot', {}));
  const ids = snap.users.map((u) => u.id);
  const bad = s.call(token, 'shares.save', { mode: 'custom', shares: { [ids[0]]: 50, [ids[1]]: 20, [ids[2]]: 20, [ids[3]]: 5 } });
  assert.equal(bad.ok, false);
  const good = ok(s.call(token, 'shares.save', { mode: 'custom', shares: { [ids[0]]: 40, [ids[1]]: 20, [ids[2]]: 20, [ids[3]]: 20 } }));
  assert.equal(good.settings.shareMode, 'custom');
  assert.equal(good.users[0].sharePct, 40);
});

test('setup saves a price for each channel (Phase 1.1)', () => {
  const s = createServer(null);
  const { token } = ok(s.call(null, 'setup', {
    business: { name: 'K', address: 'A' }, admin: { name: 'Admin', pin: '1234' },
    channels: [{ name: 'Shop', commissionPct: 0 }, { name: 'Swiggy', commissionPct: 30 }, { name: 'Zomato', commissionPct: 25 }],
    menu: [{ name: 'Idli plate', prices: [49, 59, null] }, { name: 'Vada', shopPrice: 20 }]
  }));
  const snap = ok(s.call(token, 'snapshot', {}));
  const [shop, swiggy, zomato] = snap.tables.Channels;
  const idli = snap.tables.MenuItems.find((m) => m.name === 'Idli plate');
  assert.equal(idli.shopPrice, 49);
  assert.equal(idli.channelPrices[swiggy.id], 59);
  assert.equal(idli.channelPrices[zomato.id], undefined, 'empty means same as shop');
  assert.equal(s.ctx.Calc.priceFor(idli, zomato.id), 49);
  assert.equal(s.ctx.Calc.priceFor(idli, shop.id), 49);
  assert.equal(snap.tables.MenuItems.find((m) => m.name === 'Vada').shopPrice, 20, 'old shape still works');
});

test('receipt packing: stored, not printed, reversed on void; old Sheets get the new column', () => {
  const { s, token } = setupServer();
  // Pretend this Sheet was made by version 1.0: no packing column, no schema version.
  const rsheet = s.book.getSheetByName('Receipts');
  const col = rsheet.data[0].indexOf('packing');
  rsheet.data.forEach((row) => row.splice(col, 1));
  const set = s.book.getSheetByName('Settings');
  set.data = set.data.filter((row) => row[0] !== 'schemaVersion');
  s.ctx.Db.clearCache(); // each real request starts fresh

  let snap = ok(s.call(token, 'snapshot', {}));
  assert.ok(s.book.getSheetByName('Receipts').data[0].includes('packing'), 'column added safely');
  const idli = snap.tables.MenuItems[0];
  const box = snap.tables.StockItems[0];
  const three = ok(s.call(token, 'save', { table: 'StockItems', record: { name: '3-tier box', unit: 'pcs' } })).changes.StockItems[0];
  ok(s.call(token, 'save', { table: 'StockPurchases', record: { date: '2026-12-01', stockItemId: three.id, qty: 50, totalCost: 550, paidBy: 'cash' } }));
  ok(s.call(token, 'save', { table: 'StockPurchases', record: { date: '2026-12-01', stockItemId: box.id, qty: 100, totalCost: 800, paidBy: 'cash' } }));
  ok(s.call(token, 'save', { table: 'UsageRules', record: { menuItemId: idli.id, stockItemId: box.id, qtyPerUnit: 1 } }));

  const r = ok(s.call(token, 'receipt.make', {
    lines: [{ menuItemId: idli.id, description: 'Idli plate', qty: 3, rate: 49 }], recordSales: true,
    packing: [{ stockItemId: three.id, qty: 2 }]
  }));
  assert.deepEqual(r.receipt.packing, [{ stockItemId: three.id, qty: 2 }]);
  const html = Buffer.from(r.file.base64, 'base64').toString('utf8');
  assert.ok(!html.includes('3-tier box') && !/packing/i.test(html), 'the customer never sees the packing');

  const ledger = () => {
    const t = ok(s.call(token, 'snapshot', {})).tables;
    return s.ctx.Calc.stockLedger({ stockItems: t.StockItems, stockPurchases: t.StockPurchases, stockAdjust: t.StockAdjust, usageRules: t.UsageRules, sales: t.Sales, receipts: t.Receipts });
  };
  let led = ledger();
  assert.equal(led.items[three.id].onHand, 48, 'packing taken from stock');
  assert.equal(led.items[box.id].onHand, 100, 'the usage rule is not applied as well');

  ok(s.call(token, 'receipt.void', { id: r.receipt.id, reason: 'Cancelled' }));
  led = ledger();
  assert.equal(led.items[three.id].onHand, 50, 'voiding puts the packing back');

  // Bad packing is refused
  assert.equal(s.call(token, 'receipt.make', { lines: [{ description: 'Tea', qty: 1, rate: 15 }], packing: [{ stockItemId: 'nope-nope-nope', qty: 1 }] }).ok, false);

  // Extra packing on a day is always stored as stock going out
  const x = ok(s.call(token, 'save', { table: 'StockAdjust', record: { date: '2026-12-10', stockItemId: three.id, qty: 3, kind: 'packing' } })).changes.StockAdjust[0];
  assert.equal(x.qty, -3);
  assert.equal(x.kind, 'packing');
  assert.equal(x.reason, 'Extra packing used');
});

test('partner photos: own or Admin only, checked, never in the log or before login (Phase 1.2)', () => {
  const { s, token } = setupServer();
  const users = ok(s.call(token, 'snapshot', {})).users;
  const admin = users[0].id, kiran = users[1].id, meera = users[2].id;
  const tb = ok(s.call(null, 'login', { userId: kiran, pin: '2222' })).token;
  const photo = 'data:image/jpeg;base64,' + 'A'.repeat(4000);

  // Kiran sets their own photo; everyone who logs in sees it
  ok(s.call(tb, 'users.photo', { userId: kiran, photo }));
  assert.equal(ok(s.call(token, 'snapshot', {})).users.find((u) => u.id === kiran).photo, photo);
  // but Kiran cannot change Meera's
  assert.equal(s.call(tb, 'users.photo', { userId: meera, photo }).ok, false);
  // the Admin can, and can remove it again
  ok(s.call(token, 'users.photo', { userId: meera, photo }));
  ok(s.call(token, 'users.photo', { userId: meera, photo: '' }));
  assert.equal(ok(s.call(token, 'snapshot', {})).users.find((u) => u.id === meera).photo, '');
  // only small JPEG data is accepted
  assert.equal(s.call(tb, 'users.photo', { userId: kiran, photo: 'https://example.com/me.jpg' }).ok, false);
  assert.equal(s.call(tb, 'users.photo', { userId: kiran, photo: 'data:image/svg+xml;base64,PHN2Zz4=' }).ok, false);
  assert.equal(s.call(tb, 'users.photo', { userId: kiran, photo: 'data:image/jpeg;base64,' + 'A'.repeat(50000) }).ok, false);

  // the login screen never shows photos
  assert.ok(!('photo' in ok(s.call(null, 'loginOptions', {})).users[0]));
  // the activity log keeps neither the photo nor a PIN hash, even when the Admin edits a person
  ok(s.call(token, 'users.save', { id: kiran, name: 'Kiran', role: 'Member', isPartner: true, active: true }));
  const audit = JSON.stringify(s.book.getSheetByName('Audit').data);
  assert.ok(!audit.includes('AAAAAAAAAA'), 'no photo data in the log');
  assert.ok(!audit.includes('pinHash') && !audit.includes('"salt"'), 'no PIN hash in the log');
  assert.ok(admin);
});

test('app money: one amount for each app and day; an old Sheet upgrades safely; logged, soft-deleted, exported', () => {
  const { s, token } = setupServer();
  // Pretend this Sheet was made by version 1.1: no Payouts tab.
  s.book.sheets = s.book.sheets.filter((sh) => sh.getName() !== 'Payouts');
  const set = s.book.getSheetByName('Settings');
  set.data.forEach((row) => { if (row[0] === 'schemaVersion') row[1] = JSON.stringify('1.1'); });
  s.ctx.Db.clearCache();
  const C = s.ctx.Calc, snap = ok(s.call(token, 'snapshot', {}));
  assert.ok(s.book.getSheetByName('Payouts'), 'the Payouts tab is added');
  const shop = snap.tables.Channels.find((c) => c.isShop), swiggy = snap.tables.Channels.find((c) => c.name === 'Swiggy');
  const tb = ok(s.call(null, 'login', { userId: snap.users[1].id, pin: '2222' })).token;
  const date = C.addDays(C.todayISO(), -1);
  const put = (amount, channelId) => s.call(tb, 'apps.money', { date, amounts: [{ channelId: channelId || swiggy.id, amount }] });
  const list = () => ok(s.call(token, 'snapshot', {})).tables.Payouts;
  const p = ok(put('1250.50')).changes.Payouts[0];
  assert.deepEqual([p.amount, p.payoutDate, p.channelId], [1250.5, date, swiggy.id]);
  ok(put(1300));
  assert.deepEqual(list().map((x) => [x.id, x.amount]), [[p.id, 1300]], 'typing again corrects it, it is not added twice');
  assert.equal(ok(put(1300)).changes.Payouts.length, 0, 'nothing changed');

  // Mistakes are refused
  assert.equal(put(100, shop.id).ok, false, 'not for the shop');
  assert.equal(put('abc').ok, false, 'not a number');
  assert.equal(put(-5).ok, false, 'never minus');
  assert.equal(s.call(tb, 'apps.money', { date: C.addDays(C.todayISO(), 1), amounts: [] }).ok, false, 'not in the future');
  assert.equal(s.call(tb, 'apps.money', { date: 'x', amounts: [] }).ok, false);

  // Logged; an empty box takes it away softly, and it can be restored
  const audit = JSON.stringify(s.book.getSheetByName('Audit').data);
  assert.ok(audit.includes('Payouts') && audit.includes(p.id));
  ok(put(''));
  assert.equal(list().length, 0);
  assert.ok(s.book.getSheetByName('Payouts').data.some((r) => r.includes(p.id)), 'still in the Sheet, marked deleted');
  ok(s.call(token, 'restore', { table: 'Payouts', id: p.id }));
  assert.equal(list().length, 1);
  assert.ok(!s.ctx.PRIVATE_TABS_.includes('Payouts'), 'the Excel download keeps the tab');
});

test('today\'s count: pieces made, sets left, only whole numbers', () => {
  const { s, token } = setupServer();
  const t = ok(s.call(token, 'snapshot', {})).tables;
  const idli = t.MenuItems[0], shop = t.Channels.find((c) => c.isShop);
  const left = () => {
    const x = ok(s.call(token, 'snapshot', {})).tables;
    const m = x.MenuItems.find((i) => i.id === idli.id);
    const made = x.DayCounts.filter((c) => c.menuItemId === idli.id && c.date === '2026-12-21');
    assert.ok(made.length <= 1, 'one row for a day and item');
    const sold = x.Sales.filter((l) => l.menuItemId === idli.id && l.date === '2026-12-21').reduce((a, l) => a + l.qty, 0);
    return s.ctx.Calc.setsLeft(m, made.length ? made[0].pieces : 0, sold);
  };
  ok(s.call(token, 'counts.save', { date: '2026-12-21', items: [{ menuItemId: idli.id, pieces: 50, perSet: 3 }] }));
  let st = left();
  assert.equal(st.made, 16); assert.equal(st.left, 16); assert.equal(st.spare, 2); assert.equal(st.low, false);
  ok(s.call(token, 'sales.saveDay', { date: '2026-12-21', cells: [{ menuItemId: idli.id, channelId: shop.id, qty: 12, price: 49 }] }));
  st = left();
  assert.equal(st.left, 4); assert.equal(st.low, true);
  // made more later: the same row changes
  ok(s.call(token, 'counts.save', { date: '2026-12-21', items: [{ menuItemId: idli.id, pieces: 80, perSet: 3 }] }));
  assert.equal(left().left, 14);
  for (const bad of [{ pieces: 2.5, perSet: 3 }, { pieces: -1, perSet: 3 }, { pieces: 5, perSet: 'x' }]) {
    assert.equal(s.call(token, 'counts.save', { date: '2026-12-21', items: [Object.assign({ menuItemId: idli.id }, bad)] }).ok, false);
  }
  assert.equal(left().left, 14);
  // the warning level is set on the item; changing the price alone keeps the set size
  ok(s.call(token, 'save', { table: 'MenuItems', record: { id: idli.id, lowSets: 15 } }));
  assert.equal(left().low, true); assert.equal(left().per, 3);
});

test('a Sheet from before today\'s count gets the new tab and columns by itself', () => {
  const { s, token } = setupServer();
  const set = s.book.sheets.find((x) => x.name === 'Settings');
  set.data.forEach((row) => { if (row[0] === 'schemaVersion') row[1] = JSON.stringify('2.0'); });
  s.book.sheets.splice(s.book.sheets.findIndex((x) => x.name === 'DayCounts'), 1);
  const menu = s.book.sheets.find((x) => x.name === 'MenuItems');
  const cut = menu.data[0].indexOf('piecesPerSet');
  menu.data.forEach((row) => row.splice(cut, 2));
  const snap = ok(s.call(token, 'snapshot', {}));
  assert.deepEqual(snap.tables.DayCounts, []);
  assert.equal(snap.tables.MenuItems[0].name, 'Idli plate');
  ok(s.call(token, 'counts.save', { date: '2026-12-21', items: [{ menuItemId: snap.tables.MenuItems[0].id, pieces: 10, perSet: 2 }] }));
  assert.equal(ok(s.call(token, 'snapshot', {})).tables.MenuItems[0].piecesPerSet, 2);
});

test('receipts: an earlier date, and changing a receipt keeps its number and counts once', () => {
  const { s, token } = setupServer();
  const t = ok(s.call(token, 'snapshot', {})).tables;
  const idli = t.MenuItems[0];
  const line = (qty) => [{ menuItemId: idli.id, description: 'Idli plate', qty, rate: 45 }];
  const long = 'A Long Engineering Company Name, Block 1C, Some Business Park, Chennai 600 089, Tamil Nadu';
  const a = ok(s.call(token, 'receipt.make', { date: '2026-12-01', lines: line(25), customerName: long, recordSales: true, offer: { type: 'flat', value: 10 } })).receipt;
  assert.equal(a.date, '2026-12-01'); assert.equal(a.customerName, long);
  const live = () => ok(s.call(token, 'snapshot', {})).tables;
  assert.ok(live().Sales.every((l) => l.date === '2026-12-01'));
  assert.equal(s.call(token, 'receipt.make', { date: '2999-01-01', lines: line(1) }).ok, false);

  const d = ok(s.call(token, 'receipt.make', { id: a.id, date: '2026-12-02', lines: line(20), recordSales: true }));
  assert.equal(d.receipt.number, a.number); assert.equal(d.receipt.total, 900); assert.equal(d.receipt.createdAt, a.createdAt);
  let x = live();
  assert.equal(x.Receipts.length, 1);
  assert.deepEqual(x.Sales.map((l) => [l.date, l.qty, l.price]), [['2026-12-02', 20, 45]]);
  assert.equal(d.changes.Sales.filter((l) => l.deleted).length, 2, 'the phone is told to drop the old lines');
  assert.equal(ok(s.call(token, 'deleted.list', {})).length, 0);
  // no longer recorded in sales
  ok(s.call(token, 'receipt.make', { id: a.id, lines: line(20), recordSales: false }));
  x = live();
  assert.equal(x.Sales.length, 0); assert.equal(x.Receipts[0].date, '2026-12-02', 'the date stays when none is sent');
  // the next receipt gets the next number; a void receipt cannot be changed
  assert.equal(ok(s.call(token, 'receipt.make', { lines: line(1) })).receipt.seq, a.seq + 1);
  ok(s.call(token, 'receipt.void', { id: a.id, reason: 'test' }));
  assert.equal(s.call(token, 'receipt.make', { id: a.id, lines: line(1) }).ok, false);
});

test('receipts: sets and single pieces, the price of one piece, and no PDF unless asked', () => {
  const { s, token } = setupServer();
  const C = s.ctx.Calc;
  const item = ok(s.call(token, 'save', { table: 'MenuItems', record: { name: 'Chapati', shopPrice: 50, channelPrices: {}, piecesPerSet: 2 } })).changes.MenuItems[0];
  assert.equal(C.piecePrice(item), 25);
  assert.equal(C.piecePrice(item, 60), 30, 'a set price typed on the receipt is shared out');
  const own = ok(s.call(token, 'save', { table: 'MenuItems', record: { id: item.id, piecePrice: 28 } })).changes.MenuItems[0];
  assert.equal(C.piecePrice(own), 28);
  assert.equal(C.piecePrice({ shopPrice: 50, piecesPerSet: 3 }), 16.67);
  const today = C.todayISO();
  ok(s.call(token, 'counts.save', { date: today, items: [{ menuItemId: item.id, pieces: 20, perSet: 2 }] }));

  // 3 chapatis = 1 set and 1 piece
  const d = ok(s.call(token, 'receipt.make', { pdf: false, recordSales: true, offer: { type: 'flat', value: 5 }, lines: [
    { menuItemId: item.id, description: 'Chapati', qty: 1, rate: 50 },
    { menuItemId: item.id, description: 'Chapati (single piece)', qty: 1, rate: 28, unit: 'piece', per: 2 }] }));
  assert.ok(!('file' in d) && !('pdfError' in d), 'no PDF was made');
  assert.equal(d.receipt.total, 73);
  assert.ok(ok(s.call(token, 'receipt.pdf', { id: d.receipt.id })).file.base64, 'Download PDF makes it');
  const sales = ok(s.call(token, 'snapshot', {})).tables.Sales;
  const loose = sales.find((l) => l.pieces);
  assert.equal(loose.pieces, 1); assert.equal(loose.qty, 0.5); assert.equal(C.saleLine(loose).gross, 28);
  const sets = sales.filter((l) => l.menuItemId).reduce((a, l) => a + l.qty, 0);
  const st = C.setsLeft(own, 20, sets);
  assert.equal(st.left, 8); assert.equal(st.spare, 1);
  assert.equal(sales.reduce((a, l) => a + C.soldQty(l), 0), 1.5, 'the offer line is not something sold');
  // thirds add up: 3 single idlis are exactly one set
  const third = (n) => ({ menuItemId: item.id, description: 'x', qty: n, rate: 16.67, unit: 'piece', per: 3 });
  const e = ok(s.call(token, 'receipt.make', { pdf: false, recordSales: true, lines: [third(1), third(1), third(1)] }));
  assert.equal(C.setsLeft({ piecesPerSet: 3 }, 6, e.changes.Sales.reduce((a, l) => a + l.qty, 0)).left, 1);
  assert.equal(e.changes.Sales.reduce((a, l) => a + C.toPaise(C.saleLine(l).gross), 0), 5001);
});

test('Day Sales: single pieces beside sets, changed, undone and cleared on their own', () => {
  const { s, token } = setupServer();
  const C = s.ctx.Calc;
  const shop = ok(s.call(token, 'snapshot', {})).tables.Channels.find((c) => c.isShop);
  const item = ok(s.call(token, 'save', { table: 'MenuItems', record: { name: 'Idli', shopPrice: 50, channelPrices: {}, piecesPerSet: 3 } })).changes.MenuItems[0];
  const date = C.todayISO();
  const cell = (x) => Object.assign({ menuItemId: item.id, channelId: shop.id }, x);
  const save = (cells) => ok(s.call(token, 'sales.saveDay', { date, cells }));
  const live = () => ok(s.call(token, 'snapshot', {})).tables.Sales;
  save([cell({ qty: 12, price: 50 }), cell({ qty: 2, price: 17, unit: 'piece', per: 3 })]);
  assert.equal(live().length, 2);
  const gross = () => C.round2(live().reduce((a, l) => a + C.saleLine(l).gross, 0));
  assert.equal(gross(), 634);
  // sets change, pieces stay; and the other way round
  save([cell({ qty: 10, price: 50 })]);
  assert.equal(live().find((l) => l.pieces).pieces, 2); assert.equal(gross(), 534);
  const d = save([cell({ qty: 1, price: 17, unit: 'piece', per: 3 })]);
  assert.equal(live().length, 2); assert.equal(gross(), 517);
  assert.equal(d.previous[0].qty, 2); assert.equal(d.previous[0].price, 17); assert.equal(d.previous[0].unit, 'piece');
  save(d.previous);
  assert.equal(gross(), 534);
  save([cell({ qty: 0, unit: 'piece', per: 3 })]);
  assert.deepEqual(live().map((l) => l.qty), [10]);
  for (const bad of [{ qty: 1.5, per: 3 }, { qty: -1, per: 3 }, { qty: 1, per: 1 }]) {
    assert.equal(s.call(token, 'sales.saveDay', { date, cells: [cell(Object.assign({ unit: 'piece' }, bad))] }).ok, false);
  }
});

test('food taken home: kept out of sales and profit, a report of its own, old days keep their price', () => {
  const { s, token } = setupServer();
  const C = s.ctx.Calc;
  const t = ok(s.call(token, 'snapshot', {})).tables;
  const shop = t.Channels.find((c) => c.isShop);
  const today = C.todayISO(), yest = C.addDays(today, -1);
  const item = ok(s.call(token, 'save', { table: 'MenuItems', record: { name: 'Idli', shopPrice: 30, channelPrices: {}, piecesPerSet: 3 } })).changes.MenuItems[0];
  const count = (date, pieces, perSet) => ok(s.call(token, 'counts.save', { date, items: [{ menuItemId: item.id, pieces, perSet: perSet || 3 }] }));
  const sell = (date, sets, loose) => ok(s.call(token, 'sales.saveDay', { date, cells: [
    { menuItemId: item.id, channelId: shop.id, qty: sets, price: 30 },
    { menuItemId: item.id, channelId: shop.id, qty: loose, price: 10, unit: 'piece', per: 3 }] }));
  const rep = (date) => Object.assign(C.dayReport(s.ctx.calcData_(), date), { home: C.homeFood(s.ctx.calcData_(), date, date) });
  // 40 idlis are 13 sets and 1 extra piece
  const st = C.setsLeft(item, 40, 0);
  assert.equal(st.left, 13); assert.equal(st.spare, 1);
  count(yest, 40); count(today, 40);
  sell(yest, 10, 2); sell(today, 13, 1);
  let r = rep(yest); // 40 - 30 - 2 = 8 pieces: 2 sets and 2 pieces
  assert.deepEqual([r.home.items[0].sets, r.home.items[0].loose, r.home.total], [2, 2, 80]);
  assert.equal(r.salesMoney, 320, 'not in sales');
  assert.equal(r.earning, 320, 'not in profit');
  r = rep(today);
  assert.equal(r.home.total, 0); assert.ok(r.home.counted);
  // a new price and set size: today follows, yesterday stays
  sell(today, 12, 1);
  ok(s.call(token, 'save', { table: 'MenuItems', record: { id: item.id, shopPrice: 60 } }));
  assert.equal(rep(today).home.total, 60); assert.equal(rep(yest).home.total, 80);
  // correcting yesterday's set size leaves the menu alone
  count(yest, 41, 3); count(yest, 41, 4);
  assert.equal(ok(s.call(token, 'snapshot', {})).tables.MenuItems.find((m) => m.id === item.id).piecesPerSet, 3);
  count(yest, 40, 3);
  // more sold than made: nothing goes home
  sell(today, 20, 0); assert.equal(rep(today).home.total, 0);
  // no count typed
  assert.equal(rep(C.addDays(today, -2)).home.counted, false);

  // the PDFs
  const text = (p) => JSON.stringify(s.ctx.reportLayout_(p));
  const day = text({ view: 'day', date: yest }), month = text({ view: 'month', month: yest.slice(0, 7) });
  assert.ok(day.includes('₹320.00') && !/home/i.test(day + month), 'the profit reports never mention it');
  const home = text({ view: 'home', from: yest, to: today });
  assert.ok(home.includes('Idli: 2 sets and 2 pieces') && home.includes('₹80.00') && !/Profit"|Earning|Money from sales/.test(home));
  assert.ok(s.ctx.reportHtml_(s.ctx.reportLayout_({ view: 'home', from: yest, to: yest })).includes('Food taken home'));
  assert.ok(ok(s.call(token, 'report.pdf', { view: 'home', from: yest, to: yest })).file.base64);
  assert.equal(s.call(token, 'report.pdf', { view: 'home', from: today, to: yest }).ok, false);
  ok(s.call(token, 'partners.save', { mode: 'equal', partners: [{ name: 'Asha' }, { name: 'Ravi' }] }));
  assert.ok(s.ctx.reportLayout_({ view: 'month', month: yest.slice(0, 7) }).sections.some((x) => x.title === 'Partner shares'));
  assert.equal(s.call(token, 'report.pdf', { view: 'day', date: 'x' }).ok, false);
  assert.equal(s.call(null, 'report.pdf', { view: 'day', date: yest }).ok, false, 'only after login');
});

test('loose pieces take no box from stock by the usage rules', () => {
  const C = createServer(null).ctx.Calc;
  const led = C.stockLedger({ stockItems: [{ id: 'b', name: 'Box' }], stockPurchases: [{ stockItemId: 'b', date: '2026-12-01', qty: 10, totalCost: 50 }],
    usageRules: [{ menuItemId: 'i', stockItemId: 'b', qtyPerUnit: 1 }],
    sales: [{ date: '2026-12-02', menuItemId: 'i', qty: 2, price: 30 }, { date: '2026-12-02', menuItemId: 'i', qty: 1 / 3, pieces: 1, price: 30 }] });
  assert.equal(C.stockAt(led, '2026-12-02')[0].onHand, 8);
});

test('Day Sales adds each save; Cash, GPay or both; one sale changed; old days split by hand', () => {
  const { s, token } = setupServer();
  const C = s.ctx.Calc;
  const t = ok(s.call(token, 'snapshot', {})).tables;
  const shop = t.Channels.find((c) => c.isShop), app = t.Channels.find((c) => C.isPlatform(c));
  const item = ok(s.call(token, 'save', { table: 'MenuItems', record: { name: 'Idli', shopPrice: 30, channelPrices: {}, piecesPerSet: 3 } })).changes.MenuItems[0];
  const date = C.todayISO(), old = C.addDays(date, -3);
  const add = (lines, d) => s.call(token, 'sales.add', { date: d || date, lines: lines.map((x) => Object.assign({ menuItemId: item.id, channelId: shop.id, price: 30 }, x)) });
  const sales = () => ok(s.call(token, 'snapshot', {})).tables.Sales;
  const split = (from, to) => C.paySplit(s.ctx.calcData_(), from || date, to || date);
  ok(add([{ id: 'line-one-0001', qty: 10, pay: 'Cash' }, { qty: 2, price: 10, unit: 'piece', per: 3, pay: 'UPI' }]));
  ok(add([{ qty: 5, pay: 'Both', upi: 100 }]));
  ok(add([{ id: 'line-one-0001', qty: 10, pay: 'Cash' }])); // a retry adds nothing
  assert.equal(sales().length, 3, 'each save is added, never replaces');
  ok(add([{ channelId: app.id, qty: 4 }]));
  let p = split();
  assert.deepEqual([p.total, p.cash, p.upi, p.apps, p.open], [470, 350, 120, 0, 0]);
  // what is wrong is refused
  ok(add([{ qty: 1 }], old)); // Cash or GPay is not a must
  ok(s.call(token, 'remove', { table: 'Sales', ids: [sales().find((l) => l.date === old).id] }));
  for (const bad of [{ qty: 1, pay: 'Gold' }, { qty: 1, pay: 'Both', upi: 31 }, { qty: 0, pay: 'Cash' }]) assert.equal(add([bad]).ok, false);
  // change one sale: count, rate and how it was paid
  const five = sales().find((l) => l.qty === 5);
  ok(s.call(token, 'sales.change', { id: five.id, qty: 6, price: 30, pay: 'UPI' }));
  p = split();
  assert.deepEqual([p.cash, p.upi], [300, 200]);
  // a day typed before Cash and GPay: split by hand, and the other part is what is left
  ok(s.call(token, 'sales.saveDay', { date: old, cells: [{ menuItemId: item.id, channelId: shop.id, qty: 20, price: 30 }] }));
  assert.equal(split(old, old).open, 600);
  ok(s.call(token, 'daymoney.save', { days: [{ date: old, upi: 250 }] }));
  p = split(old, old);
  assert.deepEqual([p.upi, p.cash, p.open, p.days[0].changed], [250, 350, 0, false]);
  assert.equal(s.call(token, 'daymoney.save', { days: [{ date: old, upi: 601 }] }).ok, false);
  ok(s.call(token, 'sales.saveDay', { date: old, cells: [{ menuItemId: item.id, channelId: shop.id, qty: 21, price: 30 }] }));
  assert.ok(split(old, old).days[0].changed, 'sales changed after the split: asked to check');
  ok(s.call(token, 'daymoney.save', { days: [{ date: old, upi: null }] }));
  assert.equal(split(old, old).open, 630);
  assert.equal(split(old, date).total, 630 + 500);
});

test('online orders on receipts: no money until the app pays; an old statement wins', () => {
  const { s, token } = setupServer();
  const C = s.ctx.Calc;
  const t = ok(s.call(token, 'snapshot', {})).tables;
  const app = t.Channels.find((c) => C.isPlatform(c));
  const item = ok(s.call(token, 'save', { table: 'MenuItems', record: { name: 'Idli', shopPrice: 30, channelPrices: {}, piecesPerSet: 3 } })).changes.MenuItems[0];
  const date = C.addDays(C.todayISO(), -2);
  const made = ok(s.call(token, 'receipt.make', { pdf: false, recordSales: true, date, paymentMode: 'App', appChannelId: app.id, offer: { type: 'flat', value: 10 },
    lines: [{ description: 'Idli', menuItemId: item.id, qty: 4, rate: 30 }] }));
  const r = made.receipt;
  assert.deepEqual([r.paymentMode, r.appName, r.total, r.discount, r.lines[0].rate, r.received], ['App', app.name, 0, 0, 0, '']);
  const lines = made.changes.Sales;
  assert.deepEqual(lines.map((l) => [l.channelId, l.qty, l.price]), [[app.id, 4, 0]]);
  const money = () => C.salesMoney(s.ctx.calcData_(), date, date);
  let m = money();
  assert.equal(m.money, 0, 'no money until the app pays'); assert.equal(m.plates, 4);
  const L = s.ctx.receiptLayout_(r);
  assert.deepEqual([L.app, L.total, L.words, L.paid[0][0]], [true, '', '', 'Order on']);
  assert.ok(!/Amount|Rate|Total/.test(s.ctx.receiptHtml_(r)), 'only items and quantities are printed');
  ok(s.call(token, 'receipt.received', { id: r.id, amount: 105 }));
  m = money();
  assert.equal(m.money, 105); assert.equal(m.delivery[0].net, 105);
  assert.equal(C.paySplit(s.ctx.calcData_(), date, date).apps, 105);
  // a statement from before 2.9 for those dates already has it: counted once
  const old = s.ctx.calcData_();
  old.payouts = [{ id: 'old', channelId: app.id, fromDate: date, toDate: date, payoutDate: date, customerPaid: 500, commission: -100 }];
  assert.equal(C.salesMoney(old, date, date).money, 400);
  // changing it to a cash receipt moves it to the shop with its prices
  const shop = t.Channels.find((c) => c.isShop);
  const ch = ok(s.call(token, 'receipt.make', { id: r.id, pdf: false, recordSales: true, date, paymentMode: 'Cash', lines: [{ description: 'Idli', menuItemId: item.id, qty: 4, rate: 30 }] }));
  assert.deepEqual(ch.changes.Sales.filter((l) => !l.deleted).map((l) => [l.channelId, l.price]), [[shop.id, 30]]);
  assert.equal(s.call(token, 'receipt.received', { id: r.id, amount: 5 }).ok, false);
  assert.equal(s.call(token, 'receipt.make', { pdf: false, paymentMode: 'App', appChannelId: shop.id, lines: [{ description: 'Idli', qty: 1, rate: 1 }] }).ok, false);
});

test('an item can take from another item\'s count (Podi Idli from Idli)', () => {
  const { s, token } = setupServer();
  const C = s.ctx.Calc;
  const shop = ok(s.call(token, 'snapshot', {})).tables.Channels.find((c) => c.isShop);
  const save = (rec) => s.call(token, 'save', { table: 'MenuItems', record: rec });
  const idli = ok(save({ name: 'Idli', shopPrice: 30, channelPrices: {}, piecesPerSet: 3 })).changes.MenuItems[0];
  const podi = ok(save({ name: 'Podi Idli', shopPrice: 45, channelPrices: {}, piecesPerSet: 3, countFrom: idli.id })).changes.MenuItems[0];
  assert.equal(podi.countFrom, idli.id);
  // no chains, and not itself
  assert.equal(save({ name: 'Ghee Podi Idli', shopPrice: 50, channelPrices: {}, countFrom: podi.id }).ok, false);
  assert.equal(save({ id: idli.id, name: 'Idli', shopPrice: 30, channelPrices: {}, countFrom: podi.id }).ok, false);
  assert.equal(save({ id: podi.id, name: 'Podi Idli', shopPrice: 45, channelPrices: {}, countFrom: podi.id }).ok, false);
  const date = C.todayISO();
  ok(s.call(token, 'counts.save', { date, items: [{ menuItemId: idli.id, pieces: 30, perSet: 3 }] }));
  ok(s.call(token, 'sales.add', { date, lines: [
    { menuItemId: idli.id, channelId: shop.id, qty: 2, price: 30 },
    { menuItemId: podi.id, channelId: shop.id, qty: 3, price: 45 },
    { menuItemId: podi.id, channelId: shop.id, qty: 1, price: 15, unit: 'piece', per: 3 }] }));
  // 30 - 6 - 9 - 1 = 14 pieces left, taken home at Idli's price: 4 sets and 2 pieces
  const home = C.homeFood(s.ctx.calcData_(), date, date);
  assert.equal(JSON.stringify(home.items.map((x) => [x.name, x.sets, x.loose])), JSON.stringify([['Idli', 4, 2]]));
});

test('receipts: part cash, part UPI, printed and split; all of it one way is just that way', () => {
  const { s, token } = setupServer();
  const C = s.ctx.Calc, date = C.todayISO();
  const make = (x) => s.call(token, 'receipt.make', Object.assign({ pdf: false, recordSales: true, paymentMode: 'Both',
    lines: [{ description: 'Idli', qty: 2, rate: 100 }, { description: 'Vada', qty: 1, rate: 60 }], offer: { type: 'flat', value: 10 } }, x));
  const split = () => { const p = C.paySplit(s.ctx.calcData_(), date, date); return [p.total, p.cash, p.upi, p.open].join(); };
  const r = ok(make({ upiPart: 170.5 })).receipt;
  assert.equal(r.total, 250);
  assert.equal(split(), '250,79.5,170.5,0');
  assert.equal(JSON.stringify(s.ctx.receiptPaid_(r)), JSON.stringify([['Paid by', 'Cash and UPI'], ['Cash', '₹79.50'], ['UPI', '₹170.50']]));
  assert.ok(/Cash and UPI/.test(s.ctx.receiptHtml_(r)));
  for (const bad of [251, -1, 'x']) assert.equal(make({ upiPart: bad }).ok, false);
  const again = (x) => ok(make(Object.assign({ id: r.id }, x))).receipt;
  assert.equal(again({ upiPart: 0 }).paymentMode, 'Cash');
  assert.equal(again({ upiPart: 250 }).paymentMode, 'UPI');
  assert.equal(split(), '250,0,250,0');
  assert.equal(again({ paymentMode: 'Card', upiPart: 50 }).upiPart, '');
});

test('receipts: remarks are printed below the amount in words, escaped, and kept when changed', () => {
  const { s, token } = setupServer();
  const make = (x) => ok(s.call(token, 'receipt.make', Object.assign({ pdf: false, lines: [{ description: 'Idli', qty: 1, rate: 100 }] }, x))).receipt;
  const r = make({ remarks: 'Advance ₹40 paid\nBalance <b>₹60</b>' });
  const html = s.ctx.receiptHtml_(r);
  assert.ok(html.indexOf('Remarks:</b> Advance ₹40 paid<br>Balance &lt;b&gt;₹60') > html.indexOf('class="ctr words'));
  assert.ok(html.indexOf('Remarks:') < html.indexOf('class="foot'));
  const none = make({});
  assert.ok(!/Remarks/.test(s.ctx.receiptHtml_(none)));
  const height = (x) => s.ctx.receiptRollHeight_(x, s.ctx.receiptLayout_(x));
  assert.ok(height(r) > height(none), 'roll paper gets longer');
  assert.equal(make({ id: r.id }).remarks, r.remarks, 'an older page does not wipe it');
  assert.equal(make({ id: r.id, remarks: '' }).remarks, '');
});

test('who paid: partners without a login, one amount split between people, and changing who paid', () => {
  const { s, token } = setupServer();
  const call = (a, p) => s.call(token, a, p), C = s.ctx.Calc;
  const snap = () => ok(call('snapshot', {}));
  const me = snap().me.id;
  const people = ok(call('partners.save', { mode: 'equal', partners: [{ name: 'Example One' }, { name: 'Example Two' }] })).partners;
  const [a, b] = people.map((p) => p.id);
  const date = C.todayISO();
  const spend = (x) => call('save', { table: 'Expenses', record: Object.assign({ kind: 'onetime', description: 'Bags', amount: 10000, date, months: 1 }, x) });
  assert.equal(ok(spend({ paidBy: a })).changes.Expenses[0].paidBy, a);
  const split = ok(spend({ paidBy: 'split', paidSplit: [{ id: a, amount: 6000 }, { id: me, amount: 4000 }] })).changes.Expenses[0];
  assert.equal(JSON.stringify(split.paidSplit), JSON.stringify([{ id: a, amount: 6000 }, { id: me, amount: 4000 }]));
  for (const bad of [[{ id: a, amount: 6000 }], [{ id: a, amount: 6000 }, { id: b, amount: 3000 }], [{ id: a, amount: 5000 }, { id: a, amount: 5000 }],
    [{ id: 'nobody-here-1', amount: 5000 }, { id: b, amount: 5000 }], [{ id: a, amount: 10000 }, { id: b, amount: 0 }]]) assert.equal(spend({ paidBy: 'split', paidSplit: bad }).ok, false);
  const mine = ok(spend({ paidBy: me })).changes.Expenses[0], other = ok(spend({ paidBy: me })).changes.Expenses[0];
  const item = snap().tables.StockItems[0] || ok(call('save', { table: 'StockItems', record: { name: 'Bag', unit: 'pcs' } })).changes.StockItems[0];
  const buy = ok(call('save', { table: 'StockPurchases', record: { date, stockItemId: item.id, qty: 1000, totalCost: 100, paidBy: 'split', paidSplit: [{ id: me, amount: 40 }, { id: b, amount: 60 }] } })).changes.StockPurchases[0];
  const moved = ok(call('payer.move', { from: me, to: b, entries: [{ table: 'Expenses', id: mine.id }, { table: 'Expenses', id: split.id }, { table: 'StockPurchases', id: buy.id }] }));
  assert.equal(moved.count, 3);
  const row = (id, tb) => snap().tables[tb || 'Expenses'].find((r) => r.id === id);
  assert.equal(row(mine.id).paidBy, b); assert.equal(row(other.id).paidBy, me, 'only what was chosen');
  assert.equal(JSON.stringify(row(split.id).paidSplit.map((x) => [x.id, x.amount])), JSON.stringify([[a, 6000], [b, 4000]]));
  assert.equal(row(buy.id, 'StockPurchases').paidBy, b, 'both parts are one person now');
  assert.equal(call('payer.move', { from: me, to: me, entries: [] }).ok, false);
  // an older page that changes who paid ends the split
  assert.equal(ok(call('save', { table: 'Expenses', record: { id: split.id, paidBy: a } })).changes.Expenses[0].paidSplit, null);
  // a login linked later is the same person
  assert.equal(C.payerKey(a, [{ id: a, userId: 'u1', name: 'X' }], []), 'u1');
  assert.equal(C.payerKey('u2', [{ id: 'p2', userId: '', name: 'Asha' }], [{ id: 'u2', name: 'asha' }]), 'p2');
});

test('one-time purchases over the financial year, from the month the business started', () => {
  const { s, token } = setupServer();
  const call = (a, p) => s.call(token, a, p), C = s.ctx.Calc;
  const y = (d, st) => { const r = C.yearSpread(d, st); return r.from + ' ' + r.months; };
  assert.equal(y('2026-12-10', '2026-12'), '2026-12 4');
  assert.equal(y('2027-02-10', '2026-12'), '2026-12 4');
  assert.equal(y('2026-11-20', '2026-12'), '2026-12 4', 'bought before opening');
  assert.equal(y('2027-04-01', '2026-12'), '2027-04 12');
  assert.equal(y('2028-03-31', '2026-12'), '2027-04 12');
  assert.equal(y('2026-08-10', ''), '2026-08 8');
  const biz = { name: 'Example', address: '', extra: '', prefix: 'R-', footer: '' };
  assert.equal(ok(call('settings.save', { business: Object.assign({ start: '2026-12-01' }, biz) })).settings.business.start, '2026-12-01');
  assert.equal(ok(call('settings.save', { business: biz })).settings.business.start, '2026-12-01', 'an older page does not wipe it');
  const buy = (description, amount, months, extra) => ok(call('save', { table: 'Expenses', record: Object.assign({ kind: 'onetime', description, amount, date: '2026-12-20', months, paidBy: 'cash' }, extra) })).changes.Expenses[0];
  const stove = buy('Gas stove', 36000, 1), bags = buy('Carry bags', 10000, 1), mine = buy('Mixer', 9000, 5);
  const year = buy('Fridge', 18000, 4, { spreadFrom: '2026-12' }), dep = buy('Shop deposit', 50000, 1);
  // 2.9: at the first open after the update, purchases are spread by how long they last, once
  s.book.getSheetByName('Settings').data = s.book.getSheetByName('Settings').data.filter((row) => row[0] !== 'spreadsFitted');
  s.book.getSheetByName('Settings').data.forEach((row) => { if (row[0] === 'schemaVersion') row[1] = JSON.stringify('2.8'); });
  s.ctx.Db.clearCache();
  const spans = () => { const l = ok(call('snapshot', {})).tables.Expenses; return [stove, bags, mine, year, dep].map((e) => { const x = l.find((r) => r.id === e.id); return x.months + ' ' + (x.spreadFrom || ''); }).join('|'); };
  assert.equal(spans(), '36 2026-12|4 2026-12|5 |36 2026-12|0 ', 'five months was chosen by hand, so it stays');
  assert.equal(spans(), '36 2026-12|4 2026-12|5 |36 2026-12|0 ');
  const got = (id, m) => C.oneTimeCharges(s.ctx.calcData_().expenses, m).filter((c) => c.expense.id === id).map((c) => c.amount).join();
  assert.equal(['2026-11', '2026-12', '2027-04', '2029-11', '2029-12'].map((m) => got(stove.id, m)).join('|'), '|1000|1000|1000|');
  assert.equal(['2026-12', '2027-03', '2027-04'].map((m) => got(bags.id, m)).join('|'), '2500|2500|');
  assert.equal(got(dep.id, '2026-12'), '', 'a deposit that comes back is never a cost');
  // a choice made after that is kept, and the Admin can still take the suggestion
  ok(call('save', { table: 'Expenses', record: { id: stove.id, months: 1, spreadFrom: '' } }));
  assert.match(spans(), /^1 \|/);
  ok(call('onetime.fit', { ids: [stove.id, mine.id] }));
  assert.equal(spans(), '36 2026-12|4 2026-12|36 2026-12|36 2026-12|0 ');
  const old = { kind: 'onetime', amount: 300, months: 3, date: '2026-12-20' };
  assert.equal(C.spreadOf(old).map((x) => x.month).join(), '2026-12,2027-01,2027-02', 'old entries stay as they were');
});
