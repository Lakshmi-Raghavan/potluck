/**
 * Export.js — "Download everything (Excel)" and the weekly backup.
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

function defineExportHandlers_() {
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
