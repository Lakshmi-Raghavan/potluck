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
