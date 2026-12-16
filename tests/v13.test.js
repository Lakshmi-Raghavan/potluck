/* Phase 1.3: the business logo, the Home picture, the receipt offer and flexible sales channels. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../dev/fakes.js');

function ok(res) {
  assert.equal(res.ok, true, 'expected ok, got: ' + JSON.stringify(res).slice(0, 300));
  return res.data;
}

// A real 1 x 1 see-through PNG, and a real (tiny) JPEG header.
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
const JPEG = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1]).toString('base64');

function setup(extra) {
  const s = createServer(null);
  const d = ok(s.call(null, 'setup', Object.assign({
    business: { name: "Sunrise Kitchen", address: '1 Main Road, Chennai', footer: 'Thanks!' },
    admin: { name: 'Admin', pin: '1234', isPartner: true },
    partners: [{ name: 'Kiran', pin: '2222' }],
    channels: [{ name: 'Shop', commissionPct: 0 }, { name: 'Swiggy', commissionPct: 30, kind: 'platform' }],
    menu: [{ name: 'Idli plate', shopPrice: 49 }]
  }, extra || {})));
  const opts = ok(s.call(null, 'loginOptions', {}));
  const member = ok(s.call(null, 'login', { userId: opts.users[1].id, pin: '2222' })).token;
  return { s, token: d.token, member, setupResult: d };
}

test('logo: uploaded in setup, kept in Drive (not in the Sheet), readable before login, cached by version', () => {
  const { s, setupResult } = setup({ logo: { image: PNG, w: 400, h: 120 } });
  assert.ok(setupResult.logo && setupResult.logo.v, 'setup returns the logo version');
  assert.deepEqual([setupResult.logo.w, setupResult.logo.h], [400, 120]);
  assert.ok(!('id' in setupResult.logo), 'the page never sees the Drive file ID');
  // In the Settings tab: only the file ID and size, never the picture
  const settings = JSON.stringify(s.book.getSheetByName('Settings').data);
  assert.ok(!settings.includes('iVBORw0KGgo'), 'the picture is not in a cell');
  const files = Object.values(s.book.drive.files);
  assert.equal(files.length, 1);
  assert.equal(files[0].mime, 'image/png');
  // The login screen can show it
  const opts = ok(s.call(null, 'loginOptions', {}));
  assert.equal(opts.logo.v, setupResult.logo.v);
  const got = ok(s.call(null, 'logo.get', {}));
  assert.equal(got.data, PNG);
  const again = ok(s.call(null, 'logo.get', { have: setupResult.logo.v }));
  assert.equal(again.same, true);
  assert.ok(!again.data, 'nothing is sent again when the device already has it');
});

test('logo: only real pictures under 2 MB, Admin only, never in the activity log', () => {
  const { s, token, member } = setup();
  assert.equal(ok(s.call(null, 'logo.get', {})).logo, null, 'no logo yet');
  // not a picture, even if it says so
  const fake = 'data:image/png;base64,' + Buffer.from('<script>alert(1)</script>').toString('base64');
  assert.equal(s.call(token, 'logo.save', { image: fake, w: 10, h: 10 }).ok, false);
  assert.equal(s.call(token, 'logo.save', { image: 'data:image/svg+xml;base64,PHN2Zz4=', w: 10, h: 10 }).ok, false, 'no SVG');
  assert.equal(s.call(token, 'logo.save', { image: 'https://example.com/logo.png' }).ok, false, 'no web links');
  const huge = 'data:image/png;base64,' + Buffer.concat([Buffer.from(PNG.split(',')[1], 'base64'), Buffer.alloc(2.1 * 1024 * 1024)]).toString('base64');
  const r = s.call(token, 'logo.save', { image: huge, w: 10, h: 10 });
  assert.equal(r.ok, false);
  assert.match(r.error, /2 MB/);
  // a member cannot change it
  assert.equal(s.call(member, 'logo.save', { image: PNG, w: 1, h: 1 }).ok, false);
  // the Admin can, and a JPEG works too
  const st = ok(s.call(token, 'logo.save', { image: JPEG, w: 300, h: 300 })).settings;
  assert.equal(st.logo.w, 300);
  const first = Object.keys(s.book.drive.files)[0];
  ok(s.call(token, 'logo.save', { image: PNG, w: 400, h: 400 }));
  assert.equal(s.book.drive.files[first].trashed, true, 'the old logo goes to the Drive bin');
  const removed = ok(s.call(token, 'logo.save', { remove: true })).settings;
  assert.equal(removed.logo, null);
  const audit = JSON.stringify(s.book.getSheetByName('Audit').data);
  assert.ok(audit.includes('logo'), 'logo changes are logged');
  assert.ok(!audit.includes('iVBORw0KGgo') && !audit.includes('/9j/'), 'the picture itself is never logged');
});

test('logo on receipts: both PDF methods, can be turned off, old receipts unchanged', () => {
  const { s, token } = setup({ logo: { image: PNG, w: 400, h: 100 } });
  const make = (size) => ok(s.call(token, 'receipt.make', { lines: [{ description: 'Idli plate', qty: 2, rate: 49 }], pageSize: size })).receipt;
  const withLogo = make('A5');
  assert.ok(withLogo.business.logo && withLogo.business.logo.id, 'the receipt keeps the logo it was made with');
  const html = s.ctx.receiptHtml_(s.ctx.Db.rows('Receipts').find((r) => r.id === withLogo.id));
  assert.match(html, /<img alt="" src="data:image\/png;base64,/);
  // wide logo on A5: the box is 52 x 18 mm, so the width decides: 52 mm x 13 mm, never stretched
  assert.match(html, /width:52mm;height:13mm/);
  assert.ok(html.indexOf('<img') < html.indexOf('class="brand"'), 'logo above the business name');
  // 80 mm roll: smaller
  const roll = make('80mm');
  assert.match(s.ctx.receiptHtml_(s.ctx.Db.rows('Receipts').find((r) => r.id === roll.id)), /width:44mm;height:11mm/);
  // turned off: new receipts have none, the earlier one still has it
  ok(s.call(token, 'settings.save', { receiptLogo: false }));
  const plain = make('A5');
  assert.equal(plain.business.logo, null);
  assert.ok(!s.ctx.receiptHtml_(s.ctx.Db.rows('Receipts').find((r) => r.id === plain.id)).includes('<img'));
  assert.match(s.ctx.receiptHtml_(s.ctx.Db.rows('Receipts').find((r) => r.id === withLogo.id)), /<img/);
  // a receipt from before 1.3 (no logo saved with it) prints as before
  const old = Object.assign({}, s.ctx.Db.rows('Receipts')[0], { business: { name: 'Old', address: 'x' } });
  assert.ok(!s.ctx.receiptHtml_(old).includes('<img'));
  assert.ok(JSON.stringify(s.book.getSheetByName('Audit').data).includes('receiptLogo'));
});

test('Google Doc receipt places the logo with only real Docs methods', () => {
  const { s, token } = setup({ logo: { image: PNG, w: 200, h: 200 } });
  ok(s.call(token, 'receipt.make', { lines: [{ description: 'Idli plate', qty: 1, rate: 49 }], pageSize: 'A4' }));
  const calls = [];
  const chain = (name, methods, extra) => {
    const o = {};
    methods.forEach((m) => { o[m] = () => { calls.push(name + '.' + m); return o; }; });
    return Object.assign(o, extra || {});
  };
  const TEXT = ['setFontFamily', 'setFontSize', 'setBold', 'setItalic', 'setForegroundColor'];
  const para = () => { const p = chain('Paragraph', ['setAlignment', 'setSpacingBefore', 'setSpacingAfter', 'setLineSpacing', 'removeFromParent'], { editAsText: () => chain('Text', TEXT), getText: () => '', getType: () => 'PARAGRAPH' }); p.asParagraph = () => p; return p; };
  const cell = () => { const c = chain('TableCell', ['setPaddingTop', 'setPaddingBottom', 'setPaddingLeft', 'setPaddingRight', 'setBackgroundColor', 'setText'], { getChild: () => para(), getNumChildren: () => 2, editAsText: () => chain('Text', TEXT) }); return c; };
  const table = () => chain('Table', ['setBorderWidth', 'setBorderColor', 'setColumnWidth'], { getCell: () => cell() });
  let size = null;
  const body = chain('Body', ['setPageWidth', 'setPageHeight', 'setMarginTop', 'setMarginBottom', 'setMarginLeft', 'setMarginRight'], {
    appendParagraph: () => para(), appendTable: () => table(), getChild: () => para(),
    appendImage: (blob) => {
      assert.equal(blob.getContentType(), 'image/png');
      const img = { getParent: () => para() };
      img.setWidth = (w) => { size = [w]; return img; };
      img.setHeight = (h) => { size.push(h); return img; };
      return img;
    }
  });
  const realDrive = s.ctx.DriveApp;
  s.ctx.DocumentApp = { create: () => ({ getId: () => 'doc1', getBody: () => body, saveAndClose: () => {} }), HorizontalAlignment: { LEFT: 'L', CENTER: 'C', RIGHT: 'R' }, ElementType: { PARAGRAPH: 'PARAGRAPH' } };
  s.ctx.DriveApp = { getFileById: (id) => id === 'doc1'
    ? { getAs: () => ({ setName: () => ({ getBytes: () => [1], getContentType: () => 'application/pdf' }) }), setTrashed: () => {} }
    : realDrive.getFileById(id) };
  s.ctx.receiptPdfDocGoogle_(s.ctx.Db.rows('Receipts')[0]);
  // A4 box is 64 x 22 mm; a square logo is 22 x 22 mm = 62 x 62 points
  assert.deepEqual(size, [62, 62]);
});

// ------------------------------------------------------------------ offers
const Calc = require('../src/Calc.js');

test('offer: flat ₹ takes off exactly that and reads "Offer at flat ₹10"', () => {
  const t = Calc.receiptTotals([{ qty: 2, rate: 49 }, { qty: 1, rate: 79 }], { type: 'flat', value: 10 });
  assert.deepEqual([t.subtotal, t.discount, t.total], [177, 10, 167]);
  assert.equal(Calc.offerText('', 'flat', 10), 'Offer at flat ₹10');
  assert.equal(Calc.offerText('Festival offer', 'flat', 10.5), 'Festival offer flat ₹10.50');
  assert.equal(Calc.amountInWords(t.total), 'Rupees One Hundred Sixty Seven Only');
});

test('offer: percent of the subtotal, rounded to the nearest paisa', () => {
  // 12.5% of ₹99.99 = ₹12.49875 -> ₹12.50
  const t = Calc.receiptTotals([{ qty: 3, rate: 33.33 }], { type: 'percent', value: 12.5 });
  assert.deepEqual([t.subtotal, t.discount, t.total], [99.99, 12.5, 87.49]);
  // 10% of ₹177.35 = ₹17.735 -> ₹17.74
  const u = Calc.receiptTotals([{ qty: 1, rate: 177.35 }], { type: 'percent', value: 10 });
  assert.deepEqual([u.discount, u.total], [17.74, 159.61]);
  assert.equal(Calc.offerText('Offer at', 'percent', 10), 'Offer at 10% off');
});

test('offer: 100% makes the total ₹0, and an offer bigger than the subtotal stops at ₹0', () => {
  const all = Calc.receiptTotals([{ qty: 1, rate: 50 }], { type: 'percent', value: 100 });
  assert.deepEqual([all.discount, all.total], [50, 0]);
  assert.equal(Calc.amountInWords(all.total), 'Rupees Zero Only');
  const big = Calc.receiptTotals([{ qty: 1, rate: 50 }], { type: 'flat', value: 80 });
  assert.deepEqual([big.discount, big.total], [50, 0]);
  const over = Calc.receiptTotals([{ qty: 1, rate: 50 }], { type: 'percent', value: 150 });
  assert.equal(over.total, 0, 'more than 100% is treated as 100%');
  // receipts made before 1.3 kept a plain ₹ discount
  assert.equal(Calc.receiptTotals([{ qty: 1, rate: 50 }], 7).total, 43);
});

test('offer on a saved receipt: stored, printed the same on every download, recorded in sales as the final amount', () => {
  const { s, token } = setup();
  const made = ok(s.call(token, 'receipt.make', {
    lines: [{ description: 'Idli plate', qty: 3, rate: 33.33 }], offer: { type: 'percent', value: 12.5, label: 'Diwali offer' }, recordSales: true
  }));
  const r = made.receipt;
  assert.deepEqual([r.offerType, r.offerValue, r.offerLabel, r.discount, r.total], ['percent', 12.5, 'Diwali offer', 12.5, 87.49]);
  const sales = made.changes.Sales;
  const sum = sales.reduce((a, l) => a + l.qty * l.price, 0);
  assert.equal(Math.round(sum * 100) / 100, 87.49, 'sales carry the final amount');
  assert.ok(sales.some((l) => l.itemName === 'Offer on receipt ' + r.number));
  const row = s.ctx.Db.rows('Receipts').find((x) => x.id === r.id);
  const html = s.ctx.receiptHtml_(row);
  assert.ok(html.includes('Diwali offer 12.5% off') && html.includes('-₹12.50') && html.includes('Subtotal'));
  assert.ok(html.includes('Rupees Eighty Seven and Forty Nine Paise Only'));
  assert.equal(s.ctx.receiptHtml_(row), html, 'downloading again gives the same receipt');
  // checks
  assert.equal(s.call(token, 'receipt.make', { lines: [{ description: 'X', qty: 1, rate: 10 }], offer: { type: 'percent', value: 101 } }).ok, false);
  assert.equal(s.call(token, 'receipt.make', { lines: [{ description: 'X', qty: 1, rate: 10 }], offer: { type: 'flat', value: -5 } }).ok, false);
  const capped = ok(s.call(token, 'receipt.make', { lines: [{ description: 'X', qty: 1, rate: 10 }], offer: { type: 'flat', value: 25 } })).receipt;
  assert.equal(capped.total, 0);
  const none = ok(s.call(token, 'receipt.make', { lines: [{ description: 'X', qty: 1, rate: 10 }], offer: { type: 'percent', value: '' } })).receipt;
  assert.deepEqual([none.offerType, none.total], ['', 10]);
  assert.ok(!s.ctx.receiptHtml_(s.ctx.Db.rows('Receipts').find((x) => x.id === none.id)).includes('Subtotal'));
  // an old receipt with a plain discount still says "Discount"
  const old = Object.assign({}, row, { offerType: '', offerValue: 0, offerLabel: '', discount: 5 });
  assert.ok(s.ctx.receiptHtml_(old).includes('>Discount<'));
});

test('Home picture: a drawing, your own picture or none; Admin only; logged without the picture', () => {
  const { s, token, member } = setup();
  assert.equal(ok(s.call(token, 'snapshot', {})).settings.homePicture.choice, 'shop', 'the shop front by default');
  assert.equal(s.call(member, 'homePicture.save', { choice: 'bag' }).ok, false, 'Admin only');
  assert.equal(s.call(token, 'homePicture.save', { choice: 'rocket' }).ok, false);
  assert.equal(s.call(token, 'homePicture.save', { choice: 'custom' }).ok, false, 'your own picture needs a picture');
  assert.equal(ok(s.call(token, 'homePicture.save', { choice: 'crafts' })).settings.homePicture.choice, 'crafts');
  const st = ok(s.call(token, 'homePicture.save', { choice: 'custom', image: JPEG, w: 900, h: 600 })).settings;
  assert.deepEqual([st.homePicture.choice, st.homePicture.picture.w, st.homePicture.picture.h], ['custom', 900, 600]);
  const got = ok(s.call(member, 'homePicture.get', {}));
  assert.equal(got.data, JPEG, 'everyone logged in sees it');
  assert.equal(s.call(null, 'homePicture.get', {}).ok, false, 'not before login');
  // switching to a drawing and back keeps your picture
  ok(s.call(token, 'homePicture.save', { choice: 'none' }));
  assert.equal(ok(s.call(token, 'homePicture.save', { choice: 'custom' })).settings.homePicture.picture.w, 900);
  const audit = JSON.stringify(s.book.getSheetByName('Audit').data);
  assert.ok(audit.includes('homePicture') && !audit.includes(JPEG.split(',')[1]));
});

test('channels: Direct or Platform, up to 10, no two with the same name', () => {
  const { s, token, member } = setup();
  const save = (rec) => s.call(token, 'save', { table: 'Channels', record: rec });
  // A new channel without a type is Direct; a platform keeps its type
  const ig = ok(save({ name: 'Instagram', commissionPct: 0 })).changes.Channels[0];
  assert.equal(ig.kind, 'direct');
  const amazon = ok(save({ name: 'Amazon', kind: 'platform', commissionPct: 15 })).changes.Channels[0];
  assert.equal(amazon.kind, 'platform');
  // Editing without sending the type keeps it
  assert.equal(ok(save({ id: amazon.id, name: 'Amazon', commissionPct: 12 })).changes.Channels[0].kind, 'platform');
  assert.match(save({ name: ' instagram ', commissionPct: 0 }).error, /already a channel called Instagram/);
  assert.equal(s.call(member, 'save', { table: 'Channels', record: { name: 'X', commissionPct: 0 } }).code, 'forbidden');
  // Receipts go to a direct channel, never an app
  assert.match(save({ id: amazon.id, name: 'Amazon', isShop: true, kind: 'platform', commissionPct: 12 }).error, /direct channel/);
  // 10 at most (Shop, Swiggy, Instagram, Amazon + 6)
  for (let i = 1; i <= 6; i++) ok(save({ name: 'Stall ' + i, commissionPct: 0 }));
  assert.match(save({ name: 'One too many', commissionPct: 0 }).error, /up to 10/);
  // Renaming one of the ten is still fine
  ok(save({ id: ig.id, name: 'Instagram orders', commissionPct: 2 }));
  const audit = JSON.stringify(s.book.getSheetByName('Audit').data);
  assert.ok(audit.includes('Instagram orders'), 'channel changes are in the audit log');
});

test('channels: removing one that has sales is refused (switch it off instead); an unused one goes', () => {
  const { s, token } = setup();
  const snap = ok(s.call(token, 'snapshot', {}));
  const [shop, swiggy] = snap.tables.Channels;
  const item = snap.tables.MenuItems[0];
  const spare = ok(s.call(token, 'save', { table: 'Channels', record: { name: 'Phone orders', commissionPct: 0 } })).changes.Channels[0];
  ok(s.call(token, 'sales.saveDay', { date: '2026-12-01', cells: [{ menuItemId: item.id, channelId: swiggy.id, qty: 3 }] }));
  assert.match(s.call(token, 'remove', { table: 'Channels', ids: [shop.id] }).error, /Receipts are recorded in Shop/);
  assert.match(s.call(token, 'remove', { table: 'Channels', ids: [swiggy.id] }).error, /Switch it off instead/);
  ok(s.call(token, 'save', { table: 'Channels', record: { id: swiggy.id, name: 'Swiggy', commissionPct: 30, active: false } }));
  assert.equal(ok(s.call(token, 'remove', { table: 'Channels', ids: [spare.id] })).changes.Channels[0].deleted, true);
  // Soft delete: it can be brought back
  ok(s.call(token, 'restore', { table: 'Channels', id: spare.id }));
  // The switched-off channel's sales still count in the month
  const sales = ok(s.call(token, 'snapshot', {})).tables.Sales.filter((r) => r.channelId === swiggy.id);
  assert.equal(sales.length, 1);
});

test('payouts are for platforms only, whatever the channel is called', () => {
  const { s, token } = setup();
  const ig = ok(s.call(token, 'save', { table: 'Channels', record: { name: 'Instagram', commissionPct: 0 } })).changes.Channels[0];
  const amazon = ok(s.call(token, 'save', { table: 'Channels', record: { name: 'Amazon', kind: 'platform', commissionPct: 15 } })).changes.Channels[0];
  const base = { fromDate: '2026-12-01', toDate: '2026-12-07', payoutDate: '2026-12-09', customerPaid: 1000, commission: 150, bankAmount: 850 };
  assert.match(s.call(token, 'save', { table: 'Payouts', record: Object.assign({ channelId: ig.id }, base) }).error, /only for apps and platforms/);
  ok(s.call(token, 'save', { table: 'Payouts', record: Object.assign({ channelId: amazon.id }, base) }));
});

test('old channels without a type: the shop is Direct, the rest are platforms', () => {
  const { s, token } = setup();
  const ch = s.book.getSheetByName('Channels');
  const col = ch.data[0].indexOf('kind');
  ch.data.forEach((row) => row.splice(col, 1));
  const set = s.book.getSheetByName('Settings');
  set.data.forEach((row) => { if (row[0] === 'schemaVersion') row[1] = JSON.stringify('1.2'); });
  s.ctx.Db.clearCache();
  const chs = ok(s.call(token, 'snapshot', {})).tables.Channels;
  assert.deepEqual(chs.map((c) => [c.name, c.kind]), [['Shop', 'direct'], ['Swiggy', 'platform']]);
});

test('Calc.isPlatform: by type, or the old rule (not the shop) when there is no type', () => {
  const Calc = require('../src/Calc.js');
  assert.equal(Calc.isPlatform({ kind: 'platform' }), true);
  assert.equal(Calc.isPlatform({ kind: 'direct', isShop: false }), false);
  assert.equal(Calc.isPlatform({ isShop: false }), true);
  assert.equal(Calc.isPlatform({ isShop: true }), false);
  // A direct channel with a fee: money after the fee, never an "estimate"
  const money = Calc.salesMoney({ sales: [{ id: 's1', date: '2026-12-01', channelId: 'ig', qty: 2, price: 100, commissionPct: 5 }],
    channels: [{ id: 'ig', name: 'Instagram', kind: 'direct', commissionPct: 5 }], payouts: [] }, '2026-12-01', '2026-12-01');
  assert.equal(money.counter.net, 190);
  assert.equal(money.delivery.length, 0);
});

test('sample data adds an Instagram channel (direct) and clears it again', () => {
  const { s, token } = setup();
  ok(s.call(token, 'sample.load', {}));
  let chs = ok(s.call(token, 'snapshot', {})).tables.Channels;
  const ig = chs.find((c) => /Instagram/.test(c.name));
  assert.ok(ig && ig.kind === 'direct' && ig.isSample);
  const snap = ok(s.call(token, 'snapshot', {}));
  assert.ok(snap.tables.Sales.some((r) => r.channelId === ig.id), 'it has some sales');
  assert.ok(!snap.tables.Payouts.some((r) => r.channelId === ig.id), 'but no payouts');
  ok(s.call(token, 'sample.clear', {}));
  chs = ok(s.call(token, 'snapshot', {})).tables.Channels;
  assert.ok(!chs.some((c) => /Instagram/.test(c.name)));
});
