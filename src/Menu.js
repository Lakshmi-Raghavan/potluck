/**
 * Menu.js: the "PotLuck" menu in the owner's Google Sheet.
 *
 *   PotLuck › Make my app link   makes (or shows) the web app link the family uses.
 *   PotLuck › Update PotLuck     installs the newest version from GitHub, keeping the same link.
 *
 * Both use Google's free Apps Script API on the owner's own project. Many
 * accounts can't use it: besides the owner's setting at
 * https://script.google.com/home/usersettings, Google also wants the API on the
 * script's hidden Cloud project, which a plain Google account can't switch on.
 * So making the link by hand (Deploy › New deployment) is the main way, and the
 * menu falls back to those steps, saying in plain words what Google answered.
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

/** Calls the Apps Script API for this project. Throws an Error with .kind (see apiErrorKind_) when Google says no. */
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
    err.kind = apiErrorKind_(msg);
    throw err;
  }
  return json;
}

/**
 * What kind of "no" Google gave, from its message:
 *   'userSetting'  the owner's own switch (script.google.com/home/usersettings) is off
 *   'cloudProject' the API is off on the script's hidden Cloud project (the owner can't change it)
 *   'other'        anything else
 */
function apiErrorKind_(msg) {
  msg = String(msg || '');
  if (/usersettings|User has not enabled the Apps Script API/i.test(msg)) return 'userSetting';
  if (/has not been used in project|SERVICE_DISABLED|accessNotConfigured|API.{0,40}(is )?disabled/i.test(msg)) return 'cloudProject';
  return 'other';
}

/** The link of a web app already deployed (for example by hand), or '' if there is none. */
function deployedLink_() {
  try {
    var url = ScriptApp.getService().getUrl() || '';
    return /^https:\/\/script\.google\.com\/.*\/exec$/.test(url) ? url : '';
  } catch (e) { return ''; }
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
  var ready = deployedLink_();                 // already deployed (by hand or before): just show it
  if (ready) { rememberLink_(ready); return showLinkDialog_(ready); }
  try {
    var dep = findWebDeployment_() || createWebDeployment_();
    rememberLink_(dep.url);
    showLinkDialog_(dep.url);
  } catch (e) {
    showByHand_(e.kind || apiErrorKind_(e.message), e.message);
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
    var kind = e.kind || 'other';
    if (kind !== 'other') return showUpdateByHand_(kind);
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
    ['p', 'PotLuck › Make my app link shows the link for the PotLuck app (or, the first time, how to make it). Paste it into the app on your phone or laptop.'],
    ['p', 'PotLuck › Update PotLuck installs the newest PotLuck. Your data and the link stay the same.'],
    ['a', 'More help on the PotLuck page', 'https://github.com/' + UPDATE_REPO_ + '#set-up-a-new-business']
  ], 420, 300);
}

/** Plain words for why the menu couldn't do it by itself. */
function apiReason_(kind, msg) {
  if (kind === 'userSetting') {
    return 'Google says the "Google Apps Script API" setting is off for this Google account. If you have just switched it on, ' +
      'it can take a few minutes. Also check that you switched it on in the same Google account that owns this Sheet ' +
      '(look at the picture at the top right of both pages). Or simply do it by hand, below: it always works.';
  }
  if (kind === 'cloudProject') {
    return 'Google doesn\'t let PotLuck make the link by itself on this account, even with the setting switched on. ' +
      'This is a Google limit, not something you did wrong. Please do it by hand, below: it takes about 2 minutes and works the same.';
  }
  return 'PotLuck couldn\'t make the link by itself. Google said: "' + String(msg || 'no reason given').slice(0, 300) + '". Please do it by hand, below.';
}

function showByHand_(kind, msg) {
  showHtml_('Make your PotLuck link by hand', [
    ['p', apiReason_(kind, msg)],
    ['ol', [
      'Click Extensions › Apps Script (in the menu at the top of this Sheet). A new tab opens.',
      'Top right, click the blue Deploy button, then New deployment.',
      'Click the gear next to "Select type" and choose Web app.',
      'Execute as: Me (your email). Who has access: Anyone.',
      'Click Deploy. If Google asks for permission: Authorise access, choose your account, Advanced, Go to PotLuck (unsafe), Allow.',
      'Copy the Web app URL (it ends in /exec) and paste it into the PotLuck app. Then click Done.'
    ]],
    ['p', 'Do this only once: a new deployment makes a new link. Afterwards, PotLuck › Make my app link shows this link again.']
  ], 520, 520);
}

function showUpdateByHand_(kind) {
  showHtml_('Update PotLuck by hand', [
    ['p', kind === 'userSetting'
      ? 'Google says the "Google Apps Script API" setting is off for this account, so PotLuck can\'t update itself.'
      : 'Google doesn\'t let PotLuck update itself on this account. This is a Google limit, not something you did wrong.'],
    ['p', 'Nothing was changed. You can update by hand instead: the PotLuck page explains it step by step.'],
    ['a', 'How to update by hand', 'https://github.com/' + UPDATE_REPO_ + '#3-updating-to-a-new-version']
  ], 460, 300);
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
    if (p[0] === 'ol') return '<ol>' + p[1].map(function (li) { return '<li>' + esc(li) + '</li>'; }).join('') + '</ol>';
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
    'ol{padding-left:22px;margin:8px 0}li{margin:0 0 6px}a{color:#1A56C2}</style></head><body>' + body + '</body></html>';
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(html).setWidth(w).setHeight(h), title);
}
