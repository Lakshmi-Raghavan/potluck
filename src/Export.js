/**
 * Export.js — "Download everything (Excel)", report PDFs and the weekly backup.
 *
 * Excel: we make a temporary copy of the data, remove the private tabs (people
 * and PINs, logins, audit log), ask Google to convert it to .xlsx, then move
 * the copy to the bin. The owner's access key (OAuth token) is used only here
 * on the server; it is never sent to the browser.
 */

var PRIVATE_TABS_ = ['Users', 'Sessions', 'Audit'];
var BACKUP_KEEP_ = 8;
var BACKUP_FOLDER_ = 'PotLuck Backups';

function safeFileName_(s) { return String(s || 'PotLuck').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'PotLuck'; }

function exportExcel_() {
  var ss = SpreadsheetApp.getActive();
  var business = getSetting_('business', {});
  var today = Db.fmtDate(new Date(), 'dd-MM-yyyy');
  var name = safeFileName_(business.name) + ' data ' + today;
  var copy = DriveApp.getFileById(ss.getId()).makeCopy(name + ' (temporary)');
  try {
    var book = SpreadsheetApp.openById(copy.getId());
    PRIVATE_TABS_.forEach(function (n) {
      var sh = book.getSheetByName(n);
      if (sh) book.deleteSheet(sh);
    });
    book.getSheets().forEach(function (sh) { if (sh.isSheetHidden()) sh.showSheet(); });
    SpreadsheetApp.flush();
    var url = 'https://docs.google.com/spreadsheets/d/' + copy.getId() + '/export?format=xlsx';
    var resp = UrlFetchApp.fetch(url, {
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
      muteHttpExceptions: true
    });
    if (resp.getResponseCode() !== 200) {
      console.error('Excel export failed: HTTP ' + resp.getResponseCode());
      throw userError_('Google could not make the Excel file just now. Please try again in a minute.');
    }
    return {
      name: name + '.xlsx',
      mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      base64: Utilities.base64Encode(resp.getBlob().getBytes())
    };
  } finally {
    try { copy.setTrashed(true); } catch (e) { /* ignore */ }
  }
}

function backupFolder_() {
  var id = getSetting_('backupFolderId', '');
  if (id) {
    try { var f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { /* recreate */ }
  }
  var it = DriveApp.getFoldersByName(BACKUP_FOLDER_);
  var folder = it.hasNext() ? it.next() : DriveApp.createFolder(BACKUP_FOLDER_);
  withLock_(function () { setSetting_('backupFolderId', folder.getId()); });
  return folder;
}

/** Copy the whole spreadsheet into the backup folder and keep only the latest 8. */
function runBackup_() {
  var ss = SpreadsheetApp.getActive();
  var folder = backupFolder_();
  var stamp = Db.fmtDate(new Date(), 'yyyy-MM-dd HH-mm');
  DriveApp.getFileById(ss.getId()).makeCopy('PotLuck backup ' + stamp, folder);
  var files = [];
  var it = folder.getFiles();
  while (it.hasNext()) {
    var f = it.next();
    if (f.getName().indexOf('PotLuck backup ') === 0) files.push(f);
  }
  files.sort(function (a, b) { return b.getDateCreated().getTime() - a.getDateCreated().getTime(); });
  files.slice(BACKUP_KEEP_).forEach(function (f) { f.setTrashed(true); });
  var when = Db.fmtDate(new Date(), 'dd-MM-yyyy HH:mm');
  withLock_(function () { setSetting_('lastBackup', when); });
  return when;
}

/** Called by the weekly timer (trigger). */
function weeklyBackup() {
  runBackup_();
}

function setBackupTrigger_(enabled) {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'weeklyBackup') ScriptApp.deleteTrigger(t);
  });
  if (enabled) {
    ScriptApp.newTrigger('weeklyBackup').timeBased().everyWeeks(1).onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(23).create();
  }
}

// ------------------------------------------------------------ report PDFs (2.3)
/** All business data, named as Calc wants it (Sales -> sales). */
function calcData_() {
  var d = {};
  DATA_TABLES.forEach(function (t) { d[t.charAt(0).toLowerCase() + t.slice(1)] = liveRows_(t); });
  d.menuItems = Db.rows('MenuItems'); // a removed item still has a name in old reports
  return d;
}

/**
 * What a report prints: { title, sections: [{ title, rows: [[label, amount, 'total' or '']], note }] }.
 * p: { view: 'range', from, to }, { view: 'day', date } or { view: 'month', month }. 'home' is the separate report of food taken home.
 */
function reportLayout_(p) {
  if (p.view === 'home') return homeLayout_(p);
  var from = p.from, to = p.to, rs = function (n) { return Calc.formatINR(n); };
  if (p.view === 'day') from = to = p.date;
  if (p.view === 'month' && Calc.isMonth(p.month)) { from = p.month + '-01'; to = p.month + '-' + ('0' + Calc.daysInMonth(p.month)).slice(-2); }
  if (!Calc.isISODate(from) || !Calc.isISODate(to) || from > to) throw userError_('Please choose the dates.');
  if (Calc.daysBetween(from, to) > 3700) throw userError_('Please choose at most 10 years.');
  var data = calcData_(), users = Db.rows('Users').map(function (u) { return isOwner_(u.id) && ownerHidden_() ? { id: u.id, name: 'Admin' } : u; }), t;
  data.users = users;
  var partners = data.partners.filter(function (x) { return x.active; }).sort(function (a, b) { return (a.sortOrder || 0) - (b.sortOrder || 0); });
  var r = Calc.rangeReport(data, from, to, partners, getSetting_('shareMode', 'equal'));
  t = r.totals;
  var whole = Calc.monthOf(from) === Calc.monthOf(to) && from.slice(8) === '01' && Number(to.slice(8)) === Calc.daysInMonth(Calc.monthOf(to));
  var kind = from === to ? 'Day report' : whole ? 'Month report' : 'Report';
  var when = from === to ? Calc.formatDate(from) : whole ? Calc.formatMonth(Calc.monthOf(from)) : Calc.formatDate(from) + ' to ' + Calc.formatDate(to);
  var loss = t.profit < 0, word = loss ? 'Loss' : 'Profit', out = [];
  var add = function (title, rows, note) { if (rows.length) out.push({ title: title, rows: rows, note: note || '' }); };

  add('Result', [['Money received', rs(t.income), ''], ['Less all costs', (t.spent ? '-' : '') + rs(t.spent), ''], [word, rs(Math.abs(t.profit)), 'total']]);
  if (r.shares.length) add(loss ? 'Partner shares of the loss' : 'Partner shares', r.shares.map(function (s) { return [s.name + ' (' + s.pct + '%)', rs(Math.abs(s.amount)), '']; }));

  var got = [], pay = r.pay;
  if (pay.cash) got.push(['Cash', rs(pay.cash), '']);
  if (pay.upi) got.push(['GPay / UPI', rs(pay.upi), '']);
  if (pay.card) got.push(['Card', rs(pay.card), '']);
  if (pay.open) got.push(['Direct sales, cash or GPay not said', rs(pay.open), '']);
  if (r.money.counter.commission) got.push(['Less fees on direct sales', '-' + rs(r.money.counter.commission), '']);
  r.money.delivery.forEach(function (d) { if (d.net) got.push([d.name, rs(d.net), '']); });
  r.otherIncome.forEach(function (o) { got.push([o.description, rs(o.amount), '']); });
  add('Money received', got.concat([['Total', rs(t.income), 'total']]));

  add('Costs', r.everydayGroups.map(function (g) { return [g.name + (g.count > 1 ? ' (' + g.count + ' times)' : ''), rs(g.amount), '']; })
    .concat(t.packing ? [['Packing used', rs(t.packing), '']] : [], r.bills.map(function (b) { return [b.name + ' (monthly bill)', rs(b.amount), '']; }),
      r.oneTime.map(function (c) { return [c.expense.description + ' (one-time)', rs(c.amount), '']; }), [['Total', rs(t.spent), 'total']]),
    whole ? '' : 'Monthly bills and one-time purchases are shared by days.');

  add('What sold', r.items.map(function (i) {
    var n = [i.sets ? Calc.formatQty(i.sets) : '', i.pieces ? Calc.formatQty(i.pieces) + (i.pieces === 1 ? ' piece' : ' pieces') : ''].filter(String).join(' + ');
    return [i.name + (n ? ' x ' + n : ''), rs(i.net), ''];
  }), r.money.delivery.length ? 'Items sold on apps are counted in the number, not in the money. What the apps paid is above.' : '');

  var by = {}, pt = function (e, total) { Calc.paidParts(e, total).forEach(function (x) { var k = Calc.payerKey(x.id, data.partners, users) || 'cash'; by[k] = (by[k] || 0) + Calc.toPaise(x.amount); }); };
  data.expenses.forEach(function (e) { if (e.date >= from && e.date <= to) pt(e, e.amount); });
  data.bills.forEach(function (b) { if (b.month + '-01' >= from && b.month + '-01' <= to) pt(b, b.amount); });
  data.stockPurchases.forEach(function (x) { if (x.date >= from && x.date <= to) pt(x, x.totalCost); });
  add('Who paid', Object.keys(by).sort(function (a, b) { return by[b] - by[a]; }).map(function (k) {
    var who = data.partners.concat(users).filter(function (x) { return x.id === k || x.userId === k; })[0];
    return [k === 'cash' ? 'Wallet (business cash)' : who ? who.name : 'Someone', rs(by[k] / 100), ''];
  }), 'Full amounts paid out in these dates: expenses, bills (on the 1st), one-time purchases and packing bought.');

  // 2.10: how much each partner has put into the business so far
  var put = Calc.partnerMoney(data, partners, users, to).filter(function (x) { return x.partner || x.total; }), all = 0, putRows = [];
  put.forEach(function (x) {
    var who = x.partner || users.filter(function (u) { return u.id === x.key; })[0] || { name: 'Someone' };
    all += Calc.toPaise(x.total);
    putRows.push([who.name + ': cash brought in', rs(x.cash), ''], [who.name + ': things bought as an investment', rs(x.assets), ''], [who.name + ': other expenses paid', rs(x.expenses), ''], [who.name + ', total', rs(x.total), 'total']);
  });
  if (all) add('Put into the business by each partner, up to ' + Calc.formatDate(to), putRows.concat([['All together', rs(all / 100), 'total']]), 'What the business cash paid for is in its own list.');

  // 2.11: the wallet, from the first of these dates to the last
  var w = Calc.wallet(data, partners, users, from, to), minus = function (n) { return (n < 0 ? '-' : '') + rs(Math.abs(n)); };
  if (w.opening || w.in.total || w.out.total) {
    add('Wallet (business cash)', [['At the start, ' + Calc.formatDate(from), minus(w.opening), '']]
      .concat([['cash', 'Cash partners brought in'], ['sales', 'Direct sales'], ['apps', 'Paid by apps'], ['other', 'Other income']].filter(function (k) { return w.in[k[0]]; }).map(function (k) { return [k[1], '+' + rs(w.in[k[0]]), '']; }))
      .concat([['Came in', '+' + rs(w.in.total), 'total']])
      .concat([['everyday', 'Everyday expenses'], ['bills', 'Monthly bills'], ['packing', 'Packing bought'], ['spread', 'One-time purchases'], ['assets', 'Investments']].filter(function (k) { return w.out[k[0]]; }).map(function (k) { return [k[1], '-' + rs(w.out[k[0]]), '']; }))
      .concat([['Went out', '-' + rs(w.out.total), 'total'], ['At the end, ' + Calc.formatDate(to), minus(w.closing), 'total']]), 'The business\'s own money. It is not the profit: cash from partners comes in here, and big purchases paid from here go out in full.');
  }

  // what the business's own money paid for
  var bc = Calc.businessCash(data, partners, users, from, to), used = [];
  [['everyday', 'Everyday expenses'], ['bills', 'Monthly bills'], ['packing', 'Packing bought'], ['spread', 'One-time purchases'], ['assets', 'Investments']].forEach(function (k) {
    if (bc.dates[k[0]]) used.push([k[1], rs(bc.dates[k[0]]), '']);
  });
  if (bc.all.total) {
    add('Paid from the wallet (business cash)', used.concat([['Total in these dates', rs(bc.dates.total), 'total'], ['Total up to ' + Calc.formatDate(to), rs(bc.all.total), 'total']]), 'The full amounts paid with the business\'s own money, not by a partner.');
  }

  // the stock and packing bought in these dates, and who paid for it
  var nameOf = function (id) {
    var k = Calc.payerKey(id, data.partners, users) || 'cash', who = data.partners.concat(users).filter(function (x) { return x.id === k || x.userId === k; })[0];
    return k === 'cash' ? 'Wallet' : who ? who.name : 'Someone';
  };
  var bought = data.stockPurchases.filter(function (x) { return x.date >= from && x.date <= to; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  if (bought.length) {
    add('Stock bought', bought.map(function (x) {
      var s = byId_('StockItems', x.stockItemId) || { name: 'Stock', unit: 'pcs' };
      var by = Calc.paidParts(x, x.totalCost).map(function (q) { return nameOf(q.id) + (x.paidBy === 'split' ? ' ' + rs(q.amount) : ''); }).join(', ');
      return [Calc.formatDate(x.date) + ': ' + s.name + ', ' + Calc.formatQty(x.qty) + ' ' + (x.unit || s.unit || 'pcs') + ', paid by ' + by, rs(x.totalCost), ''];
    }).concat([['Total', rs(bought.reduce(function (n, x) { return n + Calc.toPaise(x.totalCost); }, 0) / 100), 'total']]), 'It becomes a cost only as it is used (Packing used).');
  }

  var inv = r.invested;
  if (inv.put || inv.deposits || inv.assets) {
    add('One-time purchases up to ' + Calc.formatDate(to), (inv.put ? [['Spread over months', rs(inv.put), ''], ['Counted as cost so far', rs(inv.used), ''], ['Still to be counted', rs(inv.left), 'total']] : [])
      .concat(inv.assets ? [['Investments, not a cost', rs(inv.assets), '']] : [])
      .concat(inv.deposits ? [['Deposits that come back', rs(inv.deposits), '']] : []));
  }
  add(r.byMonth ? 'Month by month' : 'Day by day', r.parts.filter(function (x) { return x.income || x.spent; }).map(function (x) {
    return [(r.byMonth ? Calc.formatMonth(Calc.monthOf(x.from)) : Calc.formatDate(x.from)) + ': received ' + rs(x.income) + ', costs ' + rs(x.spent), (x.profit < 0 ? 'Loss ' : '') + rs(Math.abs(x.profit)), ''];
  }));
  return { business: getSetting_('business', {}).name || '', title: kind + ', ' + when, sub: '', sections: out, file: safeFileName_(kind + ' ' + when) + '.pdf' };
}

/** Food taken home, on its own: not a sale, and never part of profit or loss. */
function homeLayout_(p) {
  if (!Calc.isISODate(p.from) || !Calc.isISODate(p.to) || p.from > p.to) throw userError_('Please choose the dates.');
  var hm = Calc.homeFood(calcData_(), p.from, p.to), rs = function (n) { return Calc.formatINR(n); };
  var when = p.from === p.to ? Calc.formatDate(p.from) : Calc.formatDate(p.from) + ' to ' + Calc.formatDate(p.to);
  var out = [{ title: 'Items', rows: hm.items.map(function (x) { return [x.name + ': ' + Calc.setsAndPieces(x.sets, x.loose, x.per), rs(x.value), '']; })
    .concat([['Total cost', rs(hm.total), 'total']]),
    note: 'Made but not sold, at the normal shop price. This is not a sale and is not counted in profit or loss.' }];
  var days = Object.keys(hm.days).sort();
  if (days.length > 1) out.push({ title: 'Day by day', rows: days.map(function (d) { return [Calc.formatDate(d), rs(hm.days[d]), '']; }), note: '' });
  return { business: getSetting_('business', {}).name || '', title: 'Food taken home, ' + when, sub: '', sections: out, file: safeFileName_('Taken home ' + when) + '.pdf' };
}

function reportHtml_(L) {
  var e = escHtml_;
  return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + e(L.title) + '</title><style>' +
    '@page{size:210mm 297mm;margin:18mm 24mm}*{box-sizing:border-box}' +
    'body{font-family:Arial,Helvetica,sans-serif;font-size:11pt;line-height:1.45;color:' + RECEIPT_INK_ + ';margin:0}' +
    'h1{font-size:20pt;margin:0}h2{font-size:12pt;margin:16pt 0 3pt}.t{font-size:13pt;margin:2pt 0 0}.m{color:' + RECEIPT_MUTED_ + ';margin:3pt 0 0;font-size:9.5pt}' +
    'table{width:100%;border-collapse:collapse}td{padding:4pt 0;border-bottom:.6pt solid ' + RECEIPT_RULE_ + ';vertical-align:top}' +
    'td.n{text-align:right;white-space:nowrap;padding-left:12pt}.total td{font-weight:bold;border-top:1.2pt solid ' + RECEIPT_INK_ + ';border-bottom:0}' +
    '@media screen{body{max-width:170mm;margin:12mm auto;padding:0 4mm}}</style></head><body>' +
    '<h1>' + e(L.business) + '</h1><p class="t">' + e(L.title) + '</p>' + (L.sub ? '<p class="t"><b>' + e(L.sub) + '</b></p>' : '') +
    L.sections.map(function (s) {
      return '<h2>' + e(s.title) + '</h2><table>' + s.rows.map(function (x) {
        return '<tr' + (x[2] ? ' class="' + x[2] + '"' : '') + '><td>' + e(x[0]) + '</td><td class="n">' + e(x[1]) + '</td></tr>';
      }).join('') + '</table>' + (s.note ? '<p class="m">' + e(s.note) + '</p>' : '');
    }).join('') + '</body></html>';
}

function reportPdfHtml_(L) { return Utilities.newBlob(reportHtml_(L), 'text/html', 'report.html').getAs('application/pdf').setName(L.file); }

/** The same report as a temporary Google Doc, like receipts (see Receipt.js). */
function reportPdfDoc_(L) {
  var doc = DocumentApp.create('PotLuck report (temporary)'), id = doc.getId();
  try {
    var body = doc.getBody(), W = (210 - 48) * PT_PER_MM_;
    body.setPageWidth(210 * PT_PER_MM_).setPageHeight(297 * PT_PER_MM_).setMarginTop(18 * PT_PER_MM_).setMarginBottom(18 * PT_PER_MM_)
      .setMarginLeft(24 * PT_PER_MM_).setMarginRight(24 * PT_PER_MM_);
    var style = function (t, size, bold, color) { t.setFontFamily('Arial').setFontSize(size).setBold(!!bold).setItalic(false).setForegroundColor(color || RECEIPT_INK_); };
    var para = function (text, size, bold, before, color) {
      var q = body.appendParagraph(String(text));
      q.setAlignment(DocumentApp.HorizontalAlignment.LEFT).setSpacingBefore(before || 0).setSpacingAfter(2).setLineSpacing(1.15);
      style(q.editAsText(), size, bold, color);
    };
    para(L.business || 'PotLuck', 20, true);
    para(L.title, 13, false);
    if (L.sub) para(L.sub, 13, true);
    L.sections.forEach(function (s) {
      para(s.title, 12, true, 14);
      if (s.rows.length) {
        var t = body.appendTable(s.rows.map(function (x) { return [String(x[0]), String(x[1])]; }));
        t.setBorderWidth(0.5).setBorderColor(RECEIPT_RULE_);
        t.setColumnWidth(0, Math.round(W * 0.7));
        t.setColumnWidth(1, Math.round(W * 0.3));
        s.rows.forEach(function (x, i) {
          [0, 1].forEach(function (ci) {
            var c = t.getCell(i, ci);
            c.setPaddingTop(3).setPaddingBottom(3).setPaddingLeft(5).setPaddingRight(5);
            if (x[2] === 'total') c.setBackgroundColor(RECEIPT_TINT_);
            c.getChild(0).asParagraph().setAlignment(ci ? DocumentApp.HorizontalAlignment.RIGHT : DocumentApp.HorizontalAlignment.LEFT)
              .setSpacingAfter(0).setSpacingBefore(0).setLineSpacing(1.1);
            style(c.editAsText(), 11, x[2] === 'total');
          });
        });
      }
      if (s.note) para(s.note, 9.5, false, 2, RECEIPT_MUTED_);
    });
    // A new Doc starts with one empty paragraph: remove it.
    var first = body.getChild(0);
    if (first.getType() === DocumentApp.ElementType.PARAGRAPH && !first.asParagraph().getText()) first.removeFromParent();
    doc.saveAndClose();
    return DriveApp.getFileById(id).getAs('application/pdf').setName(L.file);
  } finally {
    try { DriveApp.getFileById(id).setTrashed(true); } catch (e) { /* ignore */ }
  }
}

function defineExportHandlers_() {
  /** A report as a PDF: see reportLayout_. */
  handler_('report.pdf', {}, function (p) {
    var L = reportLayout_(p);
    var blob = getSetting_('pdfEngine', 'doc') === 'html' ? reportPdfHtml_(L) : reportPdfDoc_(L);
    return { file: { name: L.file, mime: blob.getContentType(), base64: Utilities.base64Encode(blob.getBytes()) } };
  });

  handler_('export.excel', {}, function () { return { file: exportExcel_() }; });

  handler_('backup.set', { admin: true }, function (p, ctx) {
    var on = !!p.enabled;
    setBackupTrigger_(on);
    withLock_(function () {
      setSetting_('backupEnabled', on);
      auditLater_(ctx.user, 'edit', 'Settings', 'backup', null, { enabled: on });
      flushAudit_();
    });
    return { settings: appSettings_() };
  });

  handler_('backup.now', { admin: true }, function (p, ctx) {
    var when = runBackup_();
    withLock_(function () { auditLater_(ctx.user, 'backup', 'Settings', '', null, { at: when }); flushAudit_(); });
    return { settings: appSettings_() };
  });
}
