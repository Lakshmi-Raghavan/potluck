/**
 * Menu.js: the "PotLuck" menu in the owner's Google Sheet.
 *
 *   PotLuck › Make my app link   makes (or shows) the web app link the family uses.
 *   PotLuck › Update PotLuck     installs the newest version from GitHub, keeping the same link.
 *
 * Both use Google's free Apps Script API on the owner's own project. The owner
 * switches it on once at https://script.google.com/home/usersettings. If that
 * is not possible, the same can be done by hand (README, "Set up a new business").
 *
 * This file must work on its own (an empty project with only this file and
 * appsscript.json can install the rest with "Update PotLuck").
 */
var UPDATE_REPO_ = 'Lakshmi-Raghavan/potluck';
var SCRIPT_API_ = 'https://script.googleapis.com/v1/projects/';

function onOpen() {
  SpreadsheetApp.getUi().createMenu('PotLuck')
    .addItem('Make my app link', 'menuMakeLink')
    .addItem('Update PotLuck', 'menuUpdate')
    .addSeparator()
    .addItem('Help', 'menuHelp')
    .addToUi();
}

function currentVersion_() { return typeof APP_VERSION === 'string' ? APP_VERSION : '0.0.0'; }

/** Calls the Apps Script API for this project. Throws an Error with .apiOff when the API is switched off. */
function scriptApi_(method, path, body) {
  var res = UrlFetchApp.fetch(SCRIPT_API_ + ScriptApp.getScriptId() + path, {
    method: method, contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    payload: body ? JSON.stringify(body) : undefined
  });
  var code = res.getResponseCode();
  var text = res.getContentText();
  var json = {};
  try { json = text ? JSON.parse(text) : {}; } catch (e) { json = {}; }
  if (code >= 300) {
    var msg = (json.error && json.error.message) || ('Google answered ' + code);
    var err = new Error(msg);
    err.apiOff = /Apps Script API/i.test(msg) && /(not enabled|has not been used|disabled)/i.test(msg);
    err.userSetting = /usersettings/i.test(msg);
    throw err;
  }
  return json;
}

/** The newest web app deployment of this project: {id, url} or null. */
function findWebDeployment_() {
  var list = scriptApi_('get', '/deployments?pageSize=50').deployments || [];
  var best = null;
  list.forEach(function (d) {
    var cfg = d.deploymentConfig || {};
    if (!cfg.versionNumber) return; // the "Test deployment" (/dev) has no version
    (d.entryPoints || []).forEach(function (ep) {
      if (ep.entryPointType !== 'WEB_APP' || !ep.webApp || !ep.webApp.url) return;
      if (!best || String(d.updateTime || '') > String(best.updated || '')) best = { id: d.deploymentId, url: ep.webApp.url, updated: d.updateTime || '' };
    });
  });
  return best;
}

function newVersion_(label) {
  return scriptApi_('post', '/versions', { description: label }).versionNumber;
}

function createWebDeployment_() {
  var v = newVersion_('PotLuck ' + currentVersion_());
  var d = scriptApi_('post', '/deployments', { versionNumber: v, manifestFileName: 'appsscript', description: 'PotLuck' });
  var ep = (d.entryPoints || []).filter(function (e) { return e.entryPointType === 'WEB_APP'; })[0];
  if (!ep || !ep.webApp) throw new Error('Google made the deployment but gave no web app link.');
  return { id: d.deploymentId, url: ep.webApp.url };
}

function rememberLink_(url) {
  try {
    if (typeof setSetting_ === 'function' && typeof Db === 'object') {
      if (!SpreadsheetApp.getActive().getSheetByName('Settings')) Db.initAll();
      setSetting_('appLink', url);
    }
  } catch (e) { /* the link still works; Invite people can be told it later */ }
}

function menuMakeLink() {
  var ui = SpreadsheetApp.getUi();
  try {
    var dep = findWebDeployment_() || createWebDeployment_();
    rememberLink_(dep.url);
    showLinkDialog_(dep.url);
  } catch (e) {
    if (e.apiOff || e.userSetting) return showApiHelp_();
    ui.alert('PotLuck', 'PotLuck couldn\'t make the link automatically: ' + e.message +
      '\n\nYou can make it by hand instead: Extensions › Apps Script › Deploy › New deployment › Web app (Execute as: Me, Who has access: Anyone).', ui.ButtonSet.OK);
  }
}

function menuUpdate() {
  var ui = SpreadsheetApp.getUi();
  try {
    var rel = JSON.parse(UrlFetchApp.fetch('https://api.github.com/repos/' + UPDATE_REPO_ + '/releases/latest',
      { headers: { Accept: 'application/vnd.github+json' }, muteHttpExceptions: true }).getContentText() || '{}');
    var asset = (rel.assets || []).filter(function (a) { return a.name === 'potluck-script.json'; })[0];
    if (!rel.tag_name || !asset) { ui.alert('PotLuck', 'No PotLuck update could be found right now. Please try again later.', ui.ButtonSet.OK); return; }
    var latest = String(rel.tag_name).replace(/^v/, '');
    var mine = currentVersion_();
    if (compareVersions_(latest, mine) <= 0) { ui.alert('PotLuck', 'PotLuck is up to date (version ' + mine + ').', ui.ButtonSet.OK); return; }
    var yes = ui.alert('Update PotLuck',
      'Update PotLuck from version ' + mine + ' to ' + latest + '?\n\nYour data is not touched and the family\'s link stays the same. ' +
      'Everyone gets the new screens the next time they open PotLuck.', ui.ButtonSet.YES_NO);
    if (yes !== ui.Button.YES) return;
    var bundle = JSON.parse(UrlFetchApp.fetch(asset.browser_download_url, { followRedirects: true }).getContentText());
    var files = checkBundle_(bundle);
    scriptApi_('put', '/content', { files: files });
    var dep = findWebDeployment_();
    var v = newVersion_('PotLuck ' + bundle.version);
    if (dep) {
      scriptApi_('put', '/deployments/' + dep.id, { deploymentConfig: { versionNumber: v, manifestFileName: 'appsscript', description: 'PotLuck' } });
      rememberLink_(dep.url);
    }
    ui.alert('PotLuck', 'PotLuck is now version ' + bundle.version + '.' +
      (dep ? '' : '\n\nNext, click PotLuck › Make my app link.') +
      '\n\nIf Google asks for permission the next time you use this menu, please allow it: a new version can need one.', ui.ButtonSet.OK);
  } catch (e) {
    if (e.apiOff || e.userSetting) return showApiHelp_();
    ui.alert('PotLuck', 'The update didn\'t finish: ' + e.message + '\n\nNothing was changed if this happened before "Update". You can try again.', ui.ButtonSet.OK);
  }
}

/** Checks a release bundle before it replaces the code. Returns the files for the API. */
function checkBundle_(b) {
  if (!b || b.app !== 'PotLuck' || !Array.isArray(b.files) || !b.version) throw new Error('The update file is not a PotLuck update.');
  var hasManifest = false;
  var files = b.files.map(function (f) {
    if (!f || !/^[A-Za-z][A-Za-z0-9_]{0,40}$/.test(f.name) || ['SERVER_JS', 'HTML', 'JSON'].indexOf(f.type) < 0 || typeof f.source !== 'string') {
      throw new Error('The update file has a file PotLuck doesn\'t expect.');
    }
    if (f.type === 'JSON') { if (f.name !== 'appsscript') throw new Error('The update file has an unexpected settings file.'); hasManifest = true; }
    return { name: f.name, type: f.type, source: f.source };
  });
  if (!hasManifest || !files.some(function (f) { return f.name === 'Menu'; })) throw new Error('The update file is incomplete.');
  return files;
}

function compareVersions_(a, b) {
  var x = String(a).split(/[.-]/), y = String(b).split(/[.-]/);
  for (var i = 0; i < 3; i++) {
    var d = (parseInt(x[i], 10) || 0) - (parseInt(y[i], 10) || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

function menuHelp() {
  showHtml_('PotLuck help', [
    ['h3', 'Your PotLuck'],
    ['p', 'This Sheet keeps your business data. Never share the Sheet itself: the family only uses the app link.'],
    ['p', 'PotLuck › Make my app link shows the link for the PotLuck app. Paste it into the app on your phone or laptop.'],
    ['p', 'PotLuck › Update PotLuck installs the newest PotLuck. Your data and the link stay the same.'],
    ['a', 'More help on the PotLuck page', 'https://github.com/' + UPDATE_REPO_ + '#set-up-a-new-business']
  ], 420, 300);
}

function showApiHelp_() {
  showHtml_('One setting to switch on', [
    ['p', 'PotLuck makes your link with Google\'s free "Apps Script API". It is switched off for new accounts.'],
    ['p', '1. Open the settings page below. 2. Switch on "Google Apps Script API". 3. Come back and click PotLuck › Make my app link again.'],
    ['a', 'Open the settings page', 'https://script.google.com/home/usersettings']
  ], 440, 280);
}

function showLinkDialog_(url) {
  showHtml_('Your PotLuck link', [
    ['p', 'This is your business\'s PotLuck link. Paste it into the PotLuck app ("Start a new business"), or open it in a browser.'],
    ['link', url],
    ['p', 'Keep it for the family. Never share this Sheet itself.']
  ], 520, 300);
}

/** A small dialog built from plain text parts (never HTML from data). */
function showHtml_(title, parts, w, h) {
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var body = parts.map(function (p) {
    if (p[0] === 'h3') return '<h3>' + esc(p[1]) + '</h3>';
    if (p[0] === 'p') return '<p>' + esc(p[1]) + '</p>';
    if (p[0] === 'a') return '<p><a href="' + esc(p[2]) + '" target="_blank" rel="noopener">' + esc(p[1]) + '</a></p>';
    if (p[0] === 'link') {
      return '<div class="row"><input id="l" readonly value="' + esc(p[1]) + '" onclick="this.select()">' +
        '<button onclick="var i=document.getElementById(\'l\');i.select();document.execCommand(\'copy\');this.textContent=\'Copied\'">Copy</button></div>';
    }
    return '';
  }).join('');
  var html = '<!DOCTYPE html><html><head><style>' +
    'body{font:16px/1.5 system-ui,Arial,sans-serif;color:#1E2127;margin:8px}h3{margin:0 0 8px}' +
    '.row{display:flex;gap:8px}input{flex:1;font:15px monospace;padding:10px;border:1px solid #8A909A;border-radius:8px}' +
    'button{font:600 16px system-ui,Arial;padding:10px 18px;border-radius:999px;border:0;background:#23272E;color:#fff;cursor:pointer}' +
    'a{color:#1A56C2}</style></head><body>' + body + '</body></html>';
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(html).setWidth(w).setHeight(h), title);
}
