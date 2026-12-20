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
 * What a Day or Month report prints: { title, sub, sections: [{ title, rows: [[label, amount, 'total' or '']], note }] }.
 * p.view 'home' is the separate report of food taken home (from, to).
 */
function reportLayout_(p) {
  if (p.view === 'home') return homeLayout_(p);
  var month = p.view === 'month', rs = function (n) { return Calc.formatINR(n); }, r;
  if (month ? !Calc.isMonth(p.month) : !Calc.isISODate(p.date)) throw userError_('Please choose a ' + (month ? 'month.' : 'date.'));
  var data = calcData_();
  if (month) {
    var partners = data.partners.filter(function (x) { return x.active; }).sort(function (a, b) { return (a.sortOrder || 0) - (b.sortOrder || 0); });
    r = Calc.monthReport(data, p.month, partners, getSetting_('shareMode', 'equal'));
  } else r = Calc.dayReport(data, p.date);
  var when = month ? Calc.formatMonth(p.month) : Calc.formatDate(p.date), out = [];

  out.push({ title: 'Sales', rows: r.money.counter.channels.map(function (c) { return [c.name, rs(c.net), '']; })
    .concat(r.money.delivery.map(function (d) {
      return [d.name + ', after fees and taxes' + (d.status === 'estimated' ? ' (estimate)' : d.status === 'mixed' ? ' (part estimate)' : ''), rs(d.net), ''];
    })).concat([['Money from sales', rs(r.salesMoney), 'total']]) });
  if (r.items.length) {
    out.push({ title: 'What sold', rows: r.items.map(function (i) {
      var n = [i.sets ? Calc.formatQty(i.sets) : '', i.pieces ? Calc.formatQty(i.pieces) + (i.pieces === 1 ? ' piece' : ' pieces') : ''].filter(String).join(' + ');
      return [i.name + (n ? ' x ' + n : ''), rs(i.net), ''];
    }), note: r.money.delivery.length ? 'For apps, after their commission but before their other charges and taxes. Those are taken off under Sales.' : '' });
  }
  if (r.otherTotal) out.push({ title: 'Other income', rows: r.otherIncome.map(function (o) { return [o.description, rs(o.amount), '']; }).concat([['Total', rs(r.otherTotal), 'total']]) });
  var spent = month ? [['Everyday expenses', rs(r.everydayTotal), '']] : r.everyday.map(function (e) { return [e.description, rs(e.amount), '']; });
  spent.push(['Packing used', rs(r.packing.total), '']);
  if (month) {
    r.bills.forEach(function (b) { spent.push([b.name, rs(b.amount), '']); });
    r.oneTime.forEach(function (c) { spent.push([c.expense.description + ' (part ' + c.part + ' of ' + c.of + ')', rs(c.amount), '']); });
  }
  var spentTotal = Calc.round2(r.everydayTotal + r.packing.total + (month ? r.billsTotal + r.oneTimeTotal : 0));
  out.push({ title: 'Expenses', rows: spent.concat([['Total', rs(spentTotal), 'total']]) });

  var word = month ? 'Profit' : 'Earning', base = month ? r.profit : r.earning;
  var name = function (v) { return v < 0 ? 'Loss' : word; };
  var sum = [['Money from sales', rs(r.salesMoney), '']];
  if (r.otherTotal) sum.push(['Add other income', rs(r.otherTotal), '']);
  sum.push(['Less expenses', (spentTotal ? '-' : '') + rs(spentTotal), '']);
  sum.push([name(base), rs(base), 'total']);
  out.push({ title: word, rows: sum, note: month ? '' : 'Before rent and other monthly costs.' });
  if (month && r.shares.length) {
    out.push({ title: 'Partner shares', rows: r.shares.map(function (s) { return [s.name + ' (' + s.pct + '%)', rs(s.amount), '']; }) });
  }
  return { business: getSetting_('business', {}).name || '', title: (month ? 'Month report, ' : 'Day report, ') + when, sub: '', sections: out,
    file: safeFileName_((month ? 'Month report ' : 'Day report ') + when) + '.pdf' };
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
  /** A report as a PDF: { view: 'day', date }, { view: 'month', month } or { view: 'home', from, to }. */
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
