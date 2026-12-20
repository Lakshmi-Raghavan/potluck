/*
 * The Google Doc receipt method cannot run on a laptop. This test runs it
 * against a strict stand-in for Google Docs: only real DocumentApp methods
 * exist on it, so a misspelt or made-up method fails the test. It also checks
 * what ends up on the page.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../dev/fakes.js');

function strictDocs() {
  const texts = [];
  const calls = [];
  const chain = (name, methods, extra = {}) => {
    const o = {};
    methods.forEach((m) => { o[m] = (...a) => { calls.push(name + '.' + m); return o; }; });
    return Object.assign(o, extra);
  };
  const TEXT = ['setFontFamily', 'setFontSize', 'setBold', 'setItalic', 'setForegroundColor'];
  const PARA = ['setAlignment', 'setSpacingBefore', 'setSpacingAfter', 'setLineSpacing', 'removeFromParent'];
  const makePara = (text) => {
    const p = chain('Paragraph', PARA, {
      editAsText: () => chain('Text', TEXT),
      getText: () => text,
      getType: () => 'PARAGRAPH',
      asParagraph: () => p
    });
    return p;
  };
  const makeCell = () => {
    let paras = [makePara('')];
    const c = chain('TableCell', ['setPaddingTop', 'setPaddingBottom', 'setPaddingLeft', 'setPaddingRight', 'setBackgroundColor'], {
      setText: (t) => { texts.push(String(t)); paras = String(t).split('\n').map(makePara); return c; },
      getChild: (i) => { if (!paras[i]) throw new Error('no child ' + i); return paras[i]; },
      getNumChildren: () => paras.length,
      editAsText: () => chain('Text', TEXT)
    });
    return c;
  };
  const makeTable = (cells) => {
    cells.forEach((row) => row.forEach((t) => texts.push(String(t))));
    const grid = cells.map((row) => row.map((t) => { const c = makeCell(); c.setText(t); return c; }));
    return chain('Table', ['setBorderWidth', 'setBorderColor', 'setColumnWidth'], {
      getCell: (r, c) => { if (!grid[r] || !grid[r][c]) throw new Error('no cell ' + r + ',' + c); return grid[r][c]; }
    });
  };
  const children = [makePara('')];
  const body = chain('Body', ['setPageWidth', 'setPageHeight', 'setMarginTop', 'setMarginBottom', 'setMarginLeft', 'setMarginRight'], {
    appendParagraph: (t) => { texts.push(String(t)); const p = makePara(String(t)); children.push(p); return p; },
    appendTable: (cells) => { const t = makeTable(cells); children.push(t); return t; },
    getChild: (i) => children[i]
  });
  const doc = { getId: () => 'doc1', getBody: () => body, saveAndClose: () => {} };
  const file = { getAs: () => ({ setName: () => ({ getBytes: () => [1], getContentType: () => 'application/pdf' }) }), setTrashed: () => {} };
  return {
    texts, calls,
    DocumentApp: {
      create: () => doc,
      HorizontalAlignment: { LEFT: 'LEFT', CENTER: 'CENTER', RIGHT: 'RIGHT' },
      ElementType: { PARAGRAPH: 'PARAGRAPH' }
    },
    DriveApp: { getFileById: () => file }
  };
}

for (const size of ['A5', 'A4', '80mm']) {
  test('Google Doc receipt runs with only real Docs methods (' + size + ')', () => {
    const s = createServer(null);
    const { token } = JSON.parse(s.ctx.api(null, 'setup', {
      business: { name: 'Test Kitchen', address: '1 Main Road\nChennai', extra: 'FSSAI 123', footer: 'Thank you!' },
      admin: { name: 'Asha', pin: '1234' }, channels: [{ name: 'Shop', commissionPct: 0 }],
      stock: [{ name: 'Secret box', alertLevel: 0 }]
    })).data;
    const box = JSON.parse(s.ctx.api(token, 'snapshot', {})).data.tables.StockItems[0];
    const made = JSON.parse(s.ctx.api(token, 'receipt.make', {
      lines: [{ description: 'Idli plate', qty: 2, rate: 49 }, { description: 'Masala dosa', qty: 1, rate: 79 }],
      discount: 7, paymentMode: 'UPI', customerName: 'Arjun', pageSize: size, packing: [{ stockItemId: box.id, qty: 2 }]
    })).data;
    const fake = strictDocs();
    s.ctx.DocumentApp = fake.DocumentApp;
    s.ctx.DriveApp = fake.DriveApp;
    const r = s.ctx.Db.rows('Receipts')[0];
    s.ctx.receiptPdfDocGoogle_(r);
    const all = fake.texts.join('\n');
    for (const want of ['Test Kitchen', 'R-0001', 'Arjun', 'UPI', 'Asha', 'Idli plate', '98.00', '₹170.00', 'Rupees One Hundred Seventy Only', 'Thank you!', 'This is a computer-generated receipt.']) {
      assert.ok(all.includes(want), size + ': expected "' + want + '" on the receipt');
    }
    assert.ok(!all.includes('Secret box'), 'packing is never printed');
    assert.equal(made.receipt.number, 'R-0001');
  });
}

// ------------------------------------------------------------ 2.0: cash change
test('cash change: change, exact, short, paise rounding', () => {
  const s = createServer(null);
  const Calc = s.ctx.Calc;
  assert.deepEqual({ ...Calc.cashChange(49, 100) }, { received: 100, change: 51, short: 0, exact: false });
  assert.deepEqual({ ...Calc.cashChange(170, 170) }, { received: 170, change: 0, short: 0, exact: true });
  assert.deepEqual({ ...Calc.cashChange(170, 150) }, { received: 150, change: 0, short: 20, exact: false });
  // worked out in paise: no 0.1 + 0.2 surprises
  assert.equal(Calc.cashChange(48.99, 100).change, 51.01);
  assert.equal(Calc.cashChange(0.3, 0.5).change, 0.2);
  assert.equal(Calc.cashChange(99.995, 100).change, 0, '₹99.995 rounds to ₹100.00');
  assert.equal(Calc.cashChange(10, -1), null);
});

for (const size of ['A5', 'A4', '80mm']) {
  test('cash and UPI receipts print "Paid by" under Total, both PDF methods (' + size + ')', () => {
    const s = createServer(null);
    const { token } = JSON.parse(s.ctx.api(null, 'setup', {
      business: { name: 'Test Kitchen', address: '1 Main Road' }, admin: { name: 'Asha', pin: '1234' }, channels: [{ name: 'Shop' }]
    })).data;
    const cash = JSON.parse(s.ctx.api(token, 'receipt.make', {
      lines: [{ description: 'Idli plate', qty: 1, rate: 49 }], paymentMode: 'Cash', cashReceived: 100, pageSize: size
    })).data.receipt;
    assert.equal(cash.cashReceived, 100);
    assert.equal(cash.changeReturned, 51);
    const upi = JSON.parse(s.ctx.api(token, 'receipt.make', {
      lines: [{ description: 'Idli plate', qty: 1, rate: 49 }], paymentMode: 'UPI', cashReceived: 100, pageSize: size
    })).data.receipt;
    assert.equal(upi.cashReceived, '', 'only cash keeps a received amount');
    const short = JSON.parse(s.ctx.api(token, 'receipt.make', {
      lines: [{ description: 'Idli plate', qty: 1, rate: 49 }], paymentMode: 'Cash', cashReceived: 40, pageSize: size
    })).data.receipt;
    assert.equal(short.changeReturned, 0);
    assert.equal(s.ctx.api(token, 'receipt.make', { lines: [{ description: 'X', qty: 1, rate: 1 }], paymentMode: 'Cash', cashReceived: 'abc' }).includes('"ok":false'), true);

    const rows = s.ctx.Db.rows('Receipts');
    // the HTML method
    const html = (r) => s.ctx.receiptHtml_(r);
    const ch = html(rows[0]);
    const total = ch.indexOf('>Total<');
    assert.ok(total > 0);
    for (const want of ['Paid by:', 'Cash', 'Cash received', '₹100.00', 'Change returned', '₹51.00']) {
      assert.ok(ch.indexOf(want, total) > total, size + ' html: "' + want + '" under Total');
    }
    const uh = html(rows[1]);
    assert.ok(uh.includes('Paid by:') && uh.includes('UPI'));
    assert.ok(!uh.includes('Cash received') && !uh.includes('Change returned'), 'UPI prints only Paid by');
    // the Google Docs method
    const fake = strictDocs();
    s.ctx.DocumentApp = fake.DocumentApp;
    s.ctx.DriveApp = fake.DriveApp;
    s.ctx.receiptPdfDocGoogle_(rows[0]);
    const all = fake.texts.join('\n');
    const at = all.lastIndexOf('Total');
    for (const want of ['Paid by:', 'Cash received', '₹100.00', 'Change returned', '₹51.00']) {
      assert.ok(all.indexOf(want, at) > at, size + ' doc: "' + want + '" under Total');
    }
  });
}

test('Google Doc report runs with only real Docs methods', () => {
  const s = createServer(null);
  const docs = strictDocs();
  s.ctx.DocumentApp = docs.DocumentApp;
  s.ctx.DriveApp = docs.DriveApp;
  s.ctx.reportPdfDocGoogle_({ business: 'Test Kitchen', title: 'Day report, 21-12-2026', sub: 'With food taken home', file: 'x.pdf',
    sections: [{ title: 'Sales', rows: [['Shop', '₹10.00', ''], ['Total', '₹10.00', 'total']], note: 'A note' }] });
  for (const x of ['Test Kitchen', 'With food taken home', 'Shop', '₹10.00', 'A note']) assert.ok(docs.texts.includes(x), x);
});
