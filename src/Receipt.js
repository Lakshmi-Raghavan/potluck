/**
 * Receipt.js — receipts and their PDF.
 *
 * Receipt numbers run on forever (R-0001, R-0002 ...) and are never reused.
 * A receipt is never deleted: it is "voided" with a reason.
 *
 * Two ways to make the PDF (Admin can switch in Settings > Receipt):
 *   'doc'  — build a temporary Google Doc with the exact page size, export it as
 *            PDF, then move the Doc to the bin. Most reliable page size.
 *   'html' — convert an HTML page straight to PDF. Faster, but Google decides
 *            the paper size.
 *
 * Both are drawn from the same layout (receiptLayout_), so they match:
 * a bold centred business name, address and extra details, the date, the receipt number in a highlighted box, label / value rows,
 * the items with numbers in a fixed-width font, the totals, the amount in
 * words, and the footer. The packing used is for the business only and is
 * never part of the layout.
 */

var PT_PER_MM_ = 2.83465;
var PAGE_SIZES_ = {
  // margin: page edge to the text. A4 keeps a till-receipt shape with wider side margins.
  // logoH / logoW: the most room the logo may take (mm). It keeps its shape inside that box.
  A5: { w: 148, h: 210, margin: 12, side: 14, font: 9.5, small: 8, title: 19, total: 13, logoH: 18, logoW: 52 },
  A4: { w: 210, h: 297, margin: 18, side: 40, font: 11, small: 9, title: 24, total: 15, logoH: 22, logoW: 64 },
  '80mm': { w: 80, h: 0, margin: 5, side: 4, font: 8.5, small: 7.5, title: 15, total: 11.5, logoH: 14, logoW: 44 } // height from the content
};
var RECEIPT_INK_ = '#1F1A17';
var RECEIPT_MUTED_ = '#6B625B';
var RECEIPT_RULE_ = '#B9AFA6';
var RECEIPT_TINT_ = '#F6F1EA';
var RECEIPT_VOID_ = '#B42318';
var RECEIPT_MONO_ = 'Roboto Mono'; // Google Docs font; the HTML method falls back to Courier New

function escHtml_(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function receiptFileName_(r) { return 'Receipt ' + String(r.number).replace(/[^A-Za-z0-9-]/g, '') + '.pdf'; }

/** Make the PDF for a stored receipt. Returns {name, mime, base64}. */
function receiptPdf_(r) {
  var engine = getSetting_('pdfEngine', 'doc');
  var blob = engine === 'html' ? receiptPdfHtml_(r) : receiptPdfDoc_(r);
  return { name: receiptFileName_(r), mime: blob.getContentType(), base64: Utilities.base64Encode(blob.getBytes()) };
}

/** Totals and words for a receipt. */
function receiptView_(r) {
  var t = Calc.receiptTotals(r.lines, receiptOffer_(r));
  return { totals: t, words: Calc.amountInWords(t.total), b: r.business || {} };
}
/** The offer saved with a receipt; receipts made before 1.3 have only a ₹ discount. */
function receiptOffer_(r) { return r.offerType ? { type: r.offerType, value: r.offerValue } : r.discount; }
/** The words on the offer line: "Offer at 10% off" (receipts made before 1.3: "Discount"). */
function receiptOfferText_(r) { return r.offerType ? Calc.offerText(r.offerLabel, r.offerType, r.offerValue) : 'Discount'; }

/**
 * The logo for this receipt and its printed size (mm), keeping its shape, or null.
 * A receipt keeps the logo it was made with, so downloading it again looks the same.
 * Receipts made before 1.3, or with "Show logo on receipts" off, have none.
 */
function receiptLogo_(r, size) {
  var m = r.business && r.business.logo;
  if (!m || !m.id || !(m.w > 0) || !(m.h > 0)) return null;
  var blob;
  try { blob = DriveApp.getFileById(m.id).getBlob(); } catch (e) { return null; }
  var scale = Math.min(size.logoW / m.w, size.logoH / m.h);
  var wMm = Math.round(m.w * scale * 10) / 10, hMm = Math.round(m.h * scale * 10) / 10;
  return { blob: blob, mime: m.mime || blob.getContentType(), wMm: wMm, hMm: hMm };
}

/** "Asha": who made the receipt (blank if not found). */
function receiptMaker_(r) {
  var u = r.createdBy ? byId_('Users', r.createdBy) : null;
  return u && !(isOwner_(u.id) && ownerHidden_()) ? u.name : '';
}

/**
 * The lines printed under Total (2.0): "Paid by: Cash", then for cash, what was
 * received and the change returned. UPI and card print only "Paid by".
 */
function receiptPaid_(r) {
  if (r.paymentMode === 'App') return [['Order on', r.appName || 'Delivery app']];
  if (!r.paymentMode) return [];
  if (r.paymentMode === 'Both') {
    return [['Paid by', 'Cash and UPI'], ['Cash', Calc.formatINR(Calc.round2(r.total - r.upiPart))], ['UPI', Calc.formatINR(r.upiPart)]];
  }
  var out = [['Paid by', r.paymentMode]];
  if (r.paymentMode === 'Cash' && r.cashReceived !== '' && r.cashReceived !== null && r.cashReceived !== undefined && !isNaN(Number(r.cashReceived))) {
    out.push(['Cash received', Calc.formatINR(Number(r.cashReceived))]);
    out.push(['Change returned', Calc.formatINR(Number(r.changeReturned) || 0)]);
  }
  return out;
}

/**
 * Everything printed on a receipt, in order. Both PDF methods draw this.
 * Money is written without the ₹ sign in the columns (the heading says ₹),
 * and with it in the totals.
 */
function receiptLayout_(r) {
  var v = receiptView_(r), b = v.b, t = v.totals, app = r.paymentMode === 'App';
  var plain = function (n) { return Calc.formatINR(n, { noSymbol: true }); };
  var info = [];
  if (r.customerName) info.push(['Customer', r.customerName]);
  if (r.customerPhone) info.push(['Phone', r.customerPhone]);
  var maker = receiptMaker_(r);
  if (maker) info.push(['Made by', maker]);
  var totals = [];
  if (t.discount && !app) {
    totals.push(['Subtotal', Calc.formatINR(t.subtotal)]);
    totals.push([receiptOfferText_(r), '-' + Calc.formatINR(t.discount)]);
  }
  return {
    isVoid: r.status === 'void', voidReason: r.voidReason || '',
    app: app, // 2.5: an online order: items and quantities only, no money
    name: b.name || '', address: String(b.address || ''), extra: String(r.extraDetails || ''),
    when: Calc.formatDate(r.date), // only the date: a receipt can be made for an earlier day
    number: r.number,
    info: info,
    items: (r.lines || []).map(function (l, i) {
      return { name: l.description, qty: Calc.formatQty(l.qty), rate: plain(l.rate), amount: plain(t.lineAmounts[i]) };
    }),
    count: (r.lines || []).reduce(function (a, l) { return a + Number(l.qty || 0); }, 0),
    totals: totals,
    total: app ? '' : Calc.formatINR(t.total),
    paid: receiptPaid_(r),
    words: app ? '' : v.words,
    remarks: String(r.remarks || ''),
    footer: b.footer || '',
    note: 'This is a computer-generated receipt.'
  };
}

// ------------------------------------------------------------ HTML engine
function receiptHtml_(r) {
  var size = PAGE_SIZES_[r.pageSize] || PAGE_SIZES_.A5;
  var L = receiptLayout_(r);
  var narrow = r.pageSize === '80mm';
  var e = escHtml_;
  var lines = function (s) { return e(s).replace(/\n/g, '<br>'); };
  var logo = receiptLogo_(r, size);
  var heightMm = size.h || receiptRollHeight_(r, L) + (logo ? logo.hMm + 4 : 0);
  var mono = "'" + RECEIPT_MONO_ + "','Courier New',Courier,monospace";
  var css =
    '@page{size:' + size.w + 'mm ' + heightMm + 'mm;margin:' + size.margin + 'mm ' + size.side + 'mm}' +
    '*{box-sizing:border-box}' +
    'body{font-family:Arial,Helvetica,sans-serif;font-size:' + size.font + 'pt;line-height:1.45;color:' + RECEIPT_INK_ + ';margin:0}' +
    '.ctr{text-align:center}.muted{color:' + RECEIPT_MUTED_ + '}.sm{font-size:' + size.small + 'pt}' +
    '.n{font-family:' + mono + ';white-space:nowrap}' +
    '.logo{text-align:center;margin:0 0 5pt}.logo img{display:inline-block}' +
    '.brand{font-size:' + size.title + 'pt;font-weight:700;letter-spacing:.01em;line-height:1.15;margin:0 0 4pt;text-align:center}' +
    '.addr{margin:0 0 2pt}' +
    '.when{margin:7pt 0 9pt;letter-spacing:.02em}' +
    '.token{border:1.2pt dashed ' + RECEIPT_RULE_ + ';border-radius:8pt;background:' + RECEIPT_TINT_ + ';padding:6pt 8pt 7pt;margin:0 0 10pt;text-align:center}' +
    '.token .lbl{font-size:' + size.small + 'pt;color:' + RECEIPT_MUTED_ + ';letter-spacing:.06em}' +
    '.token .no{font-family:' + mono + ';font-size:' + (size.title - 2) + 'pt;font-weight:700;letter-spacing:.04em;line-height:1.2}' +
    'table{width:100%;border-collapse:collapse}' +
    'td,th{padding:4pt 0;vertical-align:top}' +
    '.info td{border-bottom:.6pt dashed ' + RECEIPT_RULE_ + '}' +
    '.info td.v{text-align:right;font-weight:bold}' +
    '.items{margin-top:12pt}' +
    '.items th{font-size:' + size.small + 'pt;color:' + RECEIPT_MUTED_ + ';font-weight:normal;text-align:left;border-bottom:.9pt solid ' + RECEIPT_INK_ + ';padding-bottom:3pt}' +
    '.items td{border-bottom:.6pt dashed ' + RECEIPT_RULE_ + '}' +
    '.items .r{text-align:right}' +
    '.items .q{text-align:right;padding-right:6pt}' +
    '.items .sub td{border-bottom:0;padding-top:0}' +
    '.items .nm{padding-right:6pt}' +
    '.tot{margin-top:6pt}.tot td{padding:3pt 0}.tot td.v{text-align:right}.paid{margin-top:2pt}.paid td{padding:1.5pt 0}.paid tr:first-child td.v{font-weight:bold}' +
    '.grand td{border-top:1.2pt solid ' + RECEIPT_INK_ + ';border-bottom:3pt double ' + RECEIPT_INK_ + ';font-size:' + size.total + 'pt;font-weight:bold;padding:6pt 0}' +
    '.words{margin:8pt 0 0;font-style:italic}' +
    '.rem{margin:8pt 0 0;overflow-wrap:break-word}' +
    '.foot{margin-top:14pt;padding-top:9pt;border-top:.6pt dashed ' + RECEIPT_RULE_ + '}' +
    '.foot p{margin:0 0 3pt}' +
    '.void{border:1.5pt solid ' + RECEIPT_VOID_ + ';color:' + RECEIPT_VOID_ + ';border-radius:6pt;padding:5pt;margin-bottom:10pt;text-align:center;font-weight:bold}' +
    '@media screen{body{max-width:' + (size.w - 2 * size.side) + 'mm;margin:' + size.margin + 'mm auto;padding:0 4mm}}';

  var info = L.info.length ? '<table class="info">' + L.info.map(function (x) {
    return '<tr><td class="muted">' + e(x[0]) + '</td><td class="v">' + e(x[1]) + '</td></tr>';
  }).join('') + '</table>' : '';

  var items;
  if (L.app) {
    items = '<table class="items"><tr><th class="nm">Item</th><th class="q" style="width:18%">Qty</th></tr>' + L.items.map(function (it) {
      return '<tr><td class="nm">' + e(it.name) + '</td><td class="q n">' + e(it.qty) + '</td></tr>';
    }).join('') + '</table>';
  } else if (narrow) {
    // Roll paper: the item name on one line, then "qty x rate" and the amount.
    items = '<table class="items"><tr><th>Item</th><th class="r">Amount (₹)</th></tr>' + L.items.map(function (it) {
      return '<tr class="sub"><td colspan="2" style="padding-top:4pt">' + e(it.name) + '</td></tr>' +
        '<tr><td class="muted"><span class="n">' + e(it.qty) + ' x ' + e(it.rate) + '</span></td><td class="r n">' + e(it.amount) + '</td></tr>';
    }).join('') + '</table>';
  } else {
    items = '<table class="items"><tr><th class="nm">Item</th><th class="q" style="width:12%">Qty</th><th class="r" style="width:20%">Rate (₹)</th><th class="r" style="width:24%">Amount (₹)</th></tr>' +
      L.items.map(function (it) {
        return '<tr><td class="nm">' + e(it.name) + '</td><td class="q n">' + e(it.qty) + '</td><td class="r n">' + e(it.rate) + '</td><td class="r n">' + e(it.amount) + '</td></tr>';
      }).join('') + '</table>';
  }
  var tot = '<table class="tot">' + L.totals.map(function (x) {
    return '<tr><td class="muted">' + e(x[0]) + '</td><td class="v n">' + e(x[1]) + '</td></tr>';
  }).join('') + (L.app ? '' : '<tr class="grand"><td>Total</td><td class="v n">' + e(L.total) + '</td></tr>') + '</table>' +
    (L.paid.length ? '<table class="tot paid">' + L.paid.map(function (x, i) {
      return '<tr><td class="muted">' + e(x[0]) + (i ? '' : ':') + '</td><td class="v' + (i ? ' n' : '') + '">' + e(x[1]) + '</td></tr>';
    }).join('') + '</table>' : '');

  return '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + e('Receipt ' + L.number) + '</title><style>' + css + '</style></head><body>' +
    (L.isVoid ? '<div class="void">VOID: ' + e(L.voidReason) + '</div>' : '') +
    (logo ? '<div class="logo"><img alt="" src="data:' + e(logo.mime) + ';base64,' + Utilities.base64Encode(logo.blob.getBytes()) +
      '" style="width:' + logo.wMm + 'mm;height:' + logo.hMm + 'mm"></div>' : '') +
    '<p class="brand">' + e(L.name) + '</p>' +
    '<p class="ctr addr sm">' + lines(L.address) + '</p>' +
    (L.extra ? '<p class="ctr addr sm muted">' + lines(L.extra) + '</p>' : '') +
    '<p class="ctr when n sm">' + e(L.when) + '</p>' +
    '<div class="token"><div class="lbl">Receipt No.</div><div class="no">' + e(L.number) + '</div></div>' +
    info + items + tot +
    (L.words ? '<p class="ctr words sm">' + e(L.words) + '</p>' : '') +
    (L.remarks ? '<p class="rem"><b>Remarks:</b> ' + lines(L.remarks) + '</p>' : '') +
    '<div class="foot ctr">' + (L.footer ? '<p>' + e(L.footer) + '</p>' : '') + '<p class="sm muted">' + e(L.note) + '</p></div>' +
    '</body></html>';
}

/** Roll paper has no fixed height: work it out from what is printed (mm). */
function receiptRollHeight_(r, L) {
  var extraLines = String(L.extra || '').split('\n').length + String(L.address || '').split('\n').length;
  var nameLines = L.items.reduce(function (a, it) { return a + Math.ceil(String(it.name).length / 30); }, 0);
  var infoWraps = L.info.reduce(function (a, x) { return a + Math.ceil(String(x[1]).length / 20) - 1; }, 0); // a long customer name
  var remLines = L.remarks ? ('Remarks: ' + L.remarks).split('\n').reduce(function (a, x) { return a + Math.max(1, Math.ceil(x.length / 28)); }, 1) : 0;
  return Math.round(118 + 5 * remLines + 5 * extraLines + 6.5 * L.info.length + 5 * infoWraps + 5 * nameLines + 5.5 * L.items.length + 6 * L.totals.length +
    (L.footer ? 6 : 0) + (L.isVoid ? 12 : 0));
}

function receiptPdfHtml_(r) {
  return Utilities.newBlob(receiptHtml_(r), 'text/html', 'receipt.html').getAs('application/pdf').setName(receiptFileName_(r));
}

// ------------------------------------------------------------- Doc engine
/*
 * Google Docs cannot draw dashed or rounded borders, so the Doc method draws
 * the dashed lines as a row of dashes in a fixed-width font, and the receipt
 * number box as a tinted box with a thin border.
 */
function receiptPdfDoc_(r) {
  var size = PAGE_SIZES_[r.pageSize] || PAGE_SIZES_.A5;
  var L = receiptLayout_(r);
  var narrow = r.pageSize === '80mm';
  var logo = receiptLogo_(r, size);
  var hmm = size.h || receiptRollHeight_(r, L) + 10 + (logo ? logo.hMm + 4 : 0);
  var doc = DocumentApp.create('PotLuck receipt ' + r.number + ' (temporary)');
  var id = doc.getId();
  try {
    var body = doc.getBody();
    body.setPageWidth(size.w * PT_PER_MM_).setPageHeight(hmm * PT_PER_MM_)
      .setMarginTop(size.margin * PT_PER_MM_).setMarginBottom(size.margin * PT_PER_MM_)
      .setMarginLeft(size.side * PT_PER_MM_).setMarginRight(size.side * PT_PER_MM_);
    var A = DocumentApp.HorizontalAlignment;
    var W = (size.w - 2 * size.side) * PT_PER_MM_; // text width in points

    var style = function (text, o) {
      text.setFontFamily(o.mono ? RECEIPT_MONO_ : 'Arial').setFontSize(o.size || size.font).setBold(!!o.bold).setItalic(!!o.italic)
        .setForegroundColor(o.color || RECEIPT_INK_);
    };
    var para = function (text, o) {
      o = o || {};
      var p = body.appendParagraph(String(text || ''));
      p.setAlignment(o.align || A.LEFT).setSpacingBefore(o.before || 0).setSpacingAfter(o.after === undefined ? 2 : o.after).setLineSpacing(o.line || 1.15);
      style(p.editAsText(), o);
      return p;
    };
    /** A dashed line the width of the text, drawn with a fixed-width font. */
    var dashes = function (width, fs) { return new Array(Math.max(4, Math.floor(width / (fs * 0.62)) - 1)).join('-'); };
    var dashLine = function (o) {
      o = o || {};
      return para(dashes(W, 6), { mono: true, size: 6, color: RECEIPT_RULE_, before: o.before || 0, after: o.after || 0, line: 1 });
    };
    var cell = function (c, text, o) {
      o = o || {};
      c.setPaddingTop(o.padY === undefined ? 3 : o.padY).setPaddingBottom(o.padY === undefined ? 3 : o.padY).setPaddingLeft(o.padX || 0).setPaddingRight(o.padX || 0);
      if (o.bg) c.setBackgroundColor(o.bg);
      c.setText(String(text === undefined || text === null ? '' : text));
      var p = c.getChild(0).asParagraph();
      p.setAlignment(o.align || A.LEFT).setSpacingAfter(0).setSpacingBefore(0).setLineSpacing(1.1);
      style(c.editAsText(), o);
    };
    /** A borderless table whose rows are separated by dashed lines. widths in points. */
    var ledger = function (rows, widths, styleFor, o) {
      o = o || {};
      var cells = [];
      rows.forEach(function (row, i) {
        cells.push(row);
        if (o.dashed && i < rows.length - 1) cells.push(widths.map(function () { return ''; }));
      });
      var t = body.appendTable(cells);
      t.setBorderWidth(0);
      widths.forEach(function (w, i) { t.setColumnWidth(i, w); });
      var ri = 0;
      rows.forEach(function (row, i) {
        row.forEach(function (text, ci) { cell(t.getCell(ri, ci), text, styleFor(i, ci)); });
        ri++;
        if (o.dashed && i < rows.length - 1) {
          widths.forEach(function (w, ci) { cell(t.getCell(ri, ci), dashes(w, 6), { mono: true, size: 6, color: RECEIPT_RULE_, padY: 0 }); });
          ri++;
        }
      });
      return t;
    };

    if (L.isVoid) para('VOID: ' + L.voidReason, { align: A.CENTER, bold: true, color: RECEIPT_VOID_, after: 8 });
    if (logo) {
      var img = body.appendImage(logo.blob);
      img.setWidth(Math.round(logo.wMm * PT_PER_MM_)).setHeight(Math.round(logo.hMm * PT_PER_MM_));
      img.getParent().asParagraph().setAlignment(A.CENTER).setSpacingBefore(0).setSpacingAfter(5);
    }
    para(L.name, { align: A.CENTER, bold: true, size: size.title, after: 4, line: 1.05 });
    para(L.address, { align: A.CENTER, size: size.small, after: 1 });
    if (L.extra) para(L.extra, { align: A.CENTER, size: size.small, color: RECEIPT_MUTED_, after: 1 });
    para(L.when, { align: A.CENTER, size: size.small, mono: true, before: 6, after: 8 });

    // The receipt number in a tinted box.
    var box = body.appendTable([['Receipt No.\n' + L.number]]);
    box.setBorderWidth(0.75).setBorderColor(RECEIPT_RULE_);
    var bc = box.getCell(0, 0);
    bc.setBackgroundColor(RECEIPT_TINT_).setPaddingTop(6).setPaddingBottom(7).setPaddingLeft(6).setPaddingRight(6);
    bc.editAsText().setFontFamily('Arial').setFontSize(size.small).setForegroundColor(RECEIPT_MUTED_).setBold(false);
    var bp0 = bc.getChild(0).asParagraph();
    bp0.setAlignment(A.CENTER).setSpacingAfter(0).setSpacingBefore(0);
    if (bc.getNumChildren() > 1) {
      var bp1 = bc.getChild(1).asParagraph();
      bp1.setAlignment(A.CENTER).setSpacingAfter(0).setSpacingBefore(1);
      bp1.editAsText().setFontFamily(RECEIPT_MONO_).setFontSize(size.title - 2).setBold(true).setForegroundColor(RECEIPT_INK_);
    }
    para('', { size: 4, after: 0 });

    // Customer, phone, payment mode, made by
    if (L.info.length) {
      var iw = Math.round(W * 0.42);
      ledger(L.info, [iw, W - iw], function (i, ci) {
        return ci === 0 ? { color: RECEIPT_MUTED_ } : { bold: true, align: A.RIGHT };
      }, { dashed: true });
      dashLine({ after: 6 });
    }

    // The items
    if (L.app) {
      var qw = Math.round(W * 0.2);
      var head3 = body.appendTable([['Item', 'Qty']]);
      head3.setBorderWidth(0).setColumnWidth(0, W - qw).setColumnWidth(1, qw);
      cell(head3.getCell(0, 0), 'Item', { size: size.small, color: RECEIPT_MUTED_ });
      cell(head3.getCell(0, 1), 'Qty', { size: size.small, color: RECEIPT_MUTED_, align: A.RIGHT });
      para(dashes(W, 6).replace(/-/g, '_'), { mono: true, size: 6, color: RECEIPT_INK_, after: 2, line: 1 });
      ledger(L.items.map(function (it) { return [it.name, it.qty]; }), [W - qw, qw], function (i, ci) {
        return ci === 0 ? {} : { mono: true, align: A.RIGHT };
      }, { dashed: true });
    } else if (narrow) {
      var aw = Math.round(W * 0.38);
      var rows = [];
      L.items.forEach(function (it) { rows.push([it.name, '']); rows.push([it.qty + ' x ' + it.rate, it.amount]); });
      var head = body.appendTable([['Item', 'Amount (₹)']]);
      head.setBorderWidth(0).setColumnWidth(0, W - aw).setColumnWidth(1, aw);
      cell(head.getCell(0, 0), 'Item', { size: size.small, color: RECEIPT_MUTED_ });
      cell(head.getCell(0, 1), 'Amount (₹)', { size: size.small, color: RECEIPT_MUTED_, align: A.RIGHT });
      para(dashes(W, 6).replace(/-/g, '_'), { mono: true, size: 6, color: RECEIPT_INK_, after: 2, line: 1 });
      ledger(rows, [W - aw, aw], function (i, ci) {
        var nameRow = i % 2 === 0;
        if (nameRow) return { padY: 1 };
        return ci === 0 ? { mono: true, color: RECEIPT_MUTED_, size: size.small, padY: 1 } : { mono: true, align: A.RIGHT, padY: 1 };
      }, { dashed: false });
    } else {
      var wq = Math.round(W * 0.12), wr = Math.round(W * 0.2), wa = Math.round(W * 0.24);
      var widths = [W - wq - wr - wa, wq, wr, wa];
      var head2 = body.appendTable([['Item', 'Qty', 'Rate (₹)', 'Amount (₹)']]);
      head2.setBorderWidth(0);
      widths.forEach(function (w, i) { head2.setColumnWidth(i, w); });
      ['Item', 'Qty', 'Rate (₹)', 'Amount (₹)'].forEach(function (x, ci) {
        cell(head2.getCell(0, ci), x, { size: size.small, color: RECEIPT_MUTED_, align: ci ? A.RIGHT : A.LEFT });
      });
      para(dashes(W, 6).replace(/-/g, '_'), { mono: true, size: 6, color: RECEIPT_INK_, after: 2, line: 1 });
      ledger(L.items.map(function (it) { return [it.name, it.qty, it.rate, it.amount]; }), widths, function (i, ci) {
        return ci === 0 ? {} : { mono: true, align: A.RIGHT };
      }, { dashed: true });
    }
    dashLine({ before: 2, after: 4 });

    // Totals
    var tw = Math.round(W * 0.45);
    if (L.totals.length) {
      ledger(L.totals, [W - tw, tw], function (i, ci) {
        return ci === 0 ? { color: RECEIPT_MUTED_ } : { mono: true, align: A.RIGHT };
      });
    }
    if (!L.app) {
      var grand = body.appendTable([['Total', L.total]]);
      grand.setBorderWidth(0).setColumnWidth(0, W - tw).setColumnWidth(1, tw);
      cell(grand.getCell(0, 0), 'Total', { bold: true, size: size.total, padY: 5 });
      cell(grand.getCell(0, 1), L.total, { bold: true, size: size.total, mono: true, align: A.RIGHT, padY: 5 });
      para(dashes(W, 6).replace(/-/g, '='), { mono: true, size: 6, color: RECEIPT_INK_, after: 6, line: 1 });
    }
    // Paid by (and for cash: received and change)
    if (L.paid.length) {
      ledger(L.paid.map(function (x, i) { return [i ? x[0] : x[0] + ':', x[1]]; }), [W - tw, tw], function (i, ci) {
        return ci === 0 ? { color: RECEIPT_MUTED_ } : { mono: i > 0, bold: i === 0, align: A.RIGHT };
      });
      para('', { size: 4, after: 4 });
    }

    if (L.words) para(L.words, { align: A.CENTER, italic: true, size: size.small, after: 10 });
    if (L.remarks) para('Remarks: ' + L.remarks, { align: A.LEFT, after: 10 });
    dashLine({ after: 6 });
    if (L.footer) para(L.footer, { align: A.CENTER, after: 2 });
    para(L.note, { align: A.CENTER, size: size.small, color: RECEIPT_MUTED_ });

    // A new Doc starts with one empty paragraph: remove it.
    var first = body.getChild(0);
    if (first.getType() === DocumentApp.ElementType.PARAGRAPH && !first.asParagraph().getText()) first.removeFromParent();
    doc.saveAndClose();
    return DriveApp.getFileById(id).getAs('application/pdf').setName(receiptFileName_(r));
  } finally {
    try { DriveApp.getFileById(id).setTrashed(true); } catch (e) { /* ignore */ }
  }
}

// --------------------------------------------------------------- handlers
function defineReceiptHandlers_() {

  // Makes a receipt, or (with p.id) changes one that was already made. A changed receipt keeps its number.
  handler_('receipt.make', {}, function (p, ctx) {
    var user = ctx.user;
    var result = withLock_(function () {
      var was = p.id ? byId_('Receipts', p.id) : null;
      if (p.id && !was) throw userError_('Receipt not found.');
      if (was && was.status === 'void') throw userError_('This receipt is void, so it cannot be changed.');
      var old = was ? clean_(was) : null;
      // 2.5: an online order (Swiggy, Zomato): no money on it. What the app pays is typed later.
      var app = null;
      if (p.paymentMode === 'App') {
        app = byId_('Channels', p.appChannelId);
        if (!app || app.deleted || !Calc.isPlatform(app)) throw userError_('Please choose the delivery app again.');
      }
      var lines = (p.lines || []).filter(function (l) { return l && String(l.description || '').trim(); }).map(function (l) {
        var qty = num_(l.qty), rate = num_(l.rate);
        if (isNaN(qty) || qty <= 0 || qty > 100000) throw userError_('Please check the quantity for ' + cleanText_(l.description, 40) + '.');
        if (isNaN(rate) || rate < 0 || rate > 1e8) throw userError_('Please check the rate for ' + cleanText_(l.description, 40) + '.');
        var mi = l.menuItemId && byId_('MenuItems', l.menuItemId);
        var line = { menuItemId: mi ? mi.id : '', description: cleanText_(l.description, 120), qty: qty, rate: app ? 0 : Math.round(rate * 100) / 100 };
        // 2.2: loose pieces of an item that is sold in sets. per = pieces in one set when it was sold.
        if (l.unit === 'piece') {
          var per = wholeNumber_(l.per, 1000, 'how many pieces are in one set of ' + cleanText_(l.description, 40));
          if (per > 1) { line.unit = 'piece'; line.per = per; }
        }
        return line;
      });
      if (!lines.length) throw userError_('Please add at least one line.');
      if (lines.length > 60) throw userError_('A receipt can have up to 60 lines.');
      // The offer: flat ₹ or percent %. (An older page may still send a plain ₹ discount.)
      var offer = app ? { type: 'flat', value: 0 } : p.offer || { type: 'flat', value: p.discount || 0 };
      var offerType = offer.type === 'percent' ? 'percent' : 'flat';
      var offerValue = offer.value === '' || offer.value === null || offer.value === undefined ? 0 : num_(offer.value);
      if (isNaN(offerValue) || offerValue < 0) throw userError_('Please check the offer.');
      if (offerType === 'percent' && offerValue > 100) throw userError_('The offer can be from 0 to 100%.');
      if (offerType === 'flat' && offerValue > 1e8) throw userError_('Please check the offer.');
      var offerLabel = cleanText_(offer.label, 40) || 'Offer at';
      // Packing used (only for us, never printed). An array, even empty, means "chosen by hand":
      // then the usage rules are not applied to this receipt's sales lines, so nothing counts twice.
      var packing = null;
      if (Array.isArray(p.packing)) {
        var byItem = {}, order = [];
        p.packing.forEach(function (x) {
          if (!x) return;
          var s = byId_('StockItems', x.stockItemId);
          if (!s || s.deleted) throw userError_('Please choose the packing again (a stock item was not found).');
          var q = num_(x.qty);
          if (isNaN(q) || q < 0 || q > 100000) throw userError_('Please check how many ' + s.name + ' were used.');
          if (!q) return;
          if (!(s.id in byItem)) { byItem[s.id] = 0; order.push(s.id); }
          byItem[s.id] += q;
        });
        if (order.length > 40) throw userError_('Please choose up to 40 packing items.');
        packing = order.map(function (id) { return { stockItemId: id, qty: Math.round(byItem[id] * 1000) / 1000 }; });
      }
      var totals = Calc.receiptTotals(lines, { type: offerType, value: offerValue });
      var business = getSetting_('business', {});
      var now = new Date(), today = Db.fmtDate(now, 'yyyy-MM-dd');
      // The date can be chosen (a receipt for an earlier day), but not a day that has not come yet.
      var date = p.date || (was ? was.date : today);
      if (!Calc.isISODate(date)) throw userError_('Please choose the receipt date.');
      if (date > today) throw userError_('The receipt date cannot be in the future.');
      var time = was ? was.time : Db.fmtDate(now, 'HH:mm'); // when it was typed in; kept in the Sheet, never shown or printed
      var seq = was ? was.seq : Number(getSetting_('receiptSeq', 0)) + 1;
      if (!was) setSetting_('receiptSeq', seq);
      var pageSize = ['A5', 'A4', '80mm'].indexOf(p.pageSize) >= 0 ? p.pageSize : getSetting_('pageSize', 'A5');
      var mode = app ? 'App' : ['Cash', 'UPI', 'Card'].indexOf(p.paymentMode) >= 0 ? p.paymentMode : '';
      // 2.6: part in cash, part by UPI. All of it one way is just that way.
      var upiPart = '';
      if (!app && p.paymentMode === 'Both') {
        upiPart = money_(p.upiPart, 'the UPI part', true);
        if (upiPart > totals.total) throw userError_('The UPI part is more than the total, ' + Calc.formatINR(totals.total) + '.');
        mode = upiPart === 0 ? 'Cash' : upiPart === totals.total ? 'UPI' : 'Both';
        if (mode !== 'Both') upiPart = '';
      }
      // 2.0: cash received and change. Only for cash, and only if a number was typed.
      var cash = null;
      if (mode === 'Cash' && p.cashReceived !== undefined && p.cashReceived !== null && p.cashReceived !== '') {
        var got = num_(p.cashReceived);
        if (isNaN(got) || got < 0 || got > 10000000) throw userError_('Please check the amount received from the customer.');
        cash = Calc.cashChange(totals.total, got);
      }
      var stamp = Auth.stamp();
      var r = {
        id: was ? was.id : Auth.randomId(), number: was ? was.number : Calc.receiptNumber(business.prefix, seq), seq: seq,
        date: date, time: time,
        customerName: cleanText_(p.customerName, 200), customerPhone: cleanText_(p.customerPhone, 20),
        lines: lines, discount: totals.discount, total: totals.total, paymentMode: mode,
        offerType: totals.discount ? offerType : '', offerValue: totals.discount ? totals.offerValue : 0, offerLabel: totals.discount ? offerLabel : '',
        extraDetails: cleanText_(p.extraDetails === undefined ? business.extra : p.extraDetails, 600),
        business: was ? was.business : { name: business.name, address: business.address, footer: business.footer,
          logo: getSetting_('receiptLogo', true) !== false && logoMeta_() ? (function (m) { return { id: m.id, mime: m.mime, w: m.w, h: m.h }; })(logoMeta_()) : null },
        remarks: cleanText_(p.remarks === undefined && was ? was.remarks : p.remarks, 500),
        pageSize: pageSize, recordSales: !!p.recordSales, status: 'active', voidReason: '', packing: packing,
        cashReceived: cash ? cash.received : '', changeReturned: cash ? cash.change : '',
        upiPart: upiPart,
        appChannelId: app ? app.id : '', appName: app ? app.name : '',
        received: app && was && was.appChannelId === app.id ? was.received : '',
        createdBy: was ? was.createdBy : user.id, createdAt: was ? was.createdAt : stamp,
        updatedBy: was ? user.id : '', updatedAt: was ? stamp : '', deleted: false, isSample: was ? !!was.isSample : false
      };
      var changes = {}, gone = [], oldSale = null;
      if (was) {
        Object.keys(r).forEach(function (k) { was[k] = r[k]; });
        Db.update('Receipts', [was]);
        auditLater_(user, 'edit', 'Receipts', r.id, old, clean_(r));
        // Its old sales lines go, and the new ones are added below, so nothing counts twice.
        var lines0 = liveRows_('Sales').filter(function (s) { return s.receiptId === r.id; });
        oldSale = lines0[0] || null;
        if (lines0.length) gone = removeRecords_('Sales', lines0.map(function (s) { return s.id; }), user, { internal: true }).Sales;
      } else {
        Db.insert('Receipts', [r]);
        auditLater_(user, 'create', 'Receipts', r.id, null, clean_(r));
      }
      changes.Receipts = [clean_(r)];
      if (gone.length) changes.Sales = gone;

      if (r.recordSales) {
        var shop = liveRows_('Channels').filter(function (c) { return c.isShop; })[0] || liveRows_('Channels')[0];
        if (!shop) throw userError_('Please add a sales channel first.');
        // A changed receipt stays in the channel (and fee) it was first recorded in. An online order is the app's.
        if (app) shop = app;
        else if (oldSale && !(old && old.paymentMode === 'App')) shop = { id: oldSale.channelId, name: oldSale.channelName, commissionPct: oldSale.commissionPct };
        var sales = lines.map(function (l) {
          var mi = l.menuItemId ? byId_('MenuItems', l.menuItemId) : null;
          return {
            id: Auth.randomId(), date: r.date, menuItemId: l.menuItemId, itemName: mi ? mi.name : l.description,
            channelId: shop.id, channelName: shop.name, commissionPct: shop.commissionPct,
            qty: l.unit === 'piece' ? l.qty / l.per : l.qty, price: l.unit === 'piece' ? Math.round(l.rate * l.per * 100) / 100 : l.rate,
            pieces: l.unit === 'piece' ? l.qty : 0,
            receiptId: r.id, note: 'Receipt ' + r.number, createdBy: user.id, createdAt: stamp, updatedBy: '', updatedAt: '',
            deleted: false, isSample: false
          };
        });
        if (totals.discount) {
          sales.push({
            id: Auth.randomId(), date: r.date, menuItemId: '', itemName: 'Offer on receipt ' + r.number,
            channelId: shop.id, channelName: shop.name, qty: 1, price: -totals.discount, commissionPct: shop.commissionPct,
            receiptId: r.id, note: 'Receipt ' + r.number, createdBy: user.id, createdAt: stamp, updatedBy: '', updatedAt: '',
            deleted: false, isSample: false
          });
        }
        Db.insert('Sales', sales);
        sales.forEach(function (s) { auditLater_(user, 'create', 'Sales', s.id, null, s); });
        changes.Sales = gone.concat(sales.map(clean_));
      }
      flushAudit_();
      return { receipt: r, changes: changes };
    });
    // Make the PDF after releasing the lock, so others are not kept waiting.
    var out = { receipt: clean_(result.receipt), changes: result.changes };
    if (p.pdf === false) return out; // the PDF is made only when someone taps Download PDF
    try { out.file = receiptPdf_(result.receipt); } catch (e) {
      console.error('Receipt PDF failed: ' + (e && e.stack || e));
      out.pdfError = 'The receipt is saved, but the PDF could not be made just now. Open it from Receipts to try again.';
    }
    return out;
  });

  /** 2.5: what Swiggy or Zomato paid for an online order. Blank = not known yet. */
  handler_('receipt.received', {}, function (p, ctx) {
    return withLock_(function () {
      var r = byId_('Receipts', p.id);
      if (!r || r.deleted) throw userError_('Receipt not found.');
      if (r.status === 'void') throw userError_('This receipt is void, so it cannot be changed.');
      if (r.paymentMode !== 'App') throw userError_('Only an online order waits for the app to pay.');
      var old = clean_(r);
      r.received = p.amount === '' || p.amount === null || p.amount === undefined ? '' : money_(p.amount, 'the amount received', true);
      r.updatedBy = ctx.user.id; r.updatedAt = Auth.stamp();
      Db.update('Receipts', [r]);
      auditLater_(ctx.user, 'edit', 'Receipts', r.id, old, clean_(r));
      flushAudit_();
      return { changes: { Receipts: [clean_(r)] } };
    });
  });

  handler_('receipt.pdf', {}, function (p) {
    var r = byId_('Receipts', p.id);
    if (!r) throw userError_('Receipt not found.');
    return { file: receiptPdf_(r) };
  });

  handler_('receipt.void', {}, function (p, ctx) {
    return withLock_(function () {
      var r = byId_('Receipts', p.id);
      if (!r) throw userError_('Receipt not found.');
      if (r.status === 'void') throw userError_('This receipt is already void.');
      var reason = cleanText_(p.reason, 200);
      need_(reason, 'the reason');
      var old = clean_(r);
      r.status = 'void'; r.voidReason = reason; r.updatedBy = ctx.user.id; r.updatedAt = Auth.stamp();
      Db.update('Receipts', [r]);
      auditLater_(ctx.user, 'void', 'Receipts', r.id, old, clean_(r));
      var changes = { Receipts: [clean_(r)] };
      var lines = liveRows_('Sales').filter(function (s) { return s.receiptId === r.id; });
      if (lines.length) {
        var sub = removeRecords_('Sales', lines.map(function (s) { return s.id; }), ctx.user, { internal: true });
        changes.Sales = sub.Sales;
      }
      flushAudit_();
      return { changes: changes };
    });
  });
}
