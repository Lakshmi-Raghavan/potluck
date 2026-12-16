/* The PotLuck menu in the Sheet: "Make my app link" and "Update PotLuck" when Google says no. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../dev/fakes.js');

const USER_SETTING = 'User has not enabled the Apps Script API. Enable it by visiting https://script.google.com/home/usersettings then retry.';
const CLOUD = 'Apps Script API has not been used in project 123456789 before or it is disabled. Enable it by visiting https://console.developers.google.com/apis/api/script.googleapis.com/overview?project=123456789 then retry.';

/** A server whose Google answers every Apps Script API call with an error, and records dialogs. */
function menuWith(googleMessage, deployedUrl) {
  const s = createServer(null);
  s.ctx.__msg = googleMessage;
  s.ctx.__url = deployedUrl || null;
  s.run(`
    var shown = [];
    UrlFetchApp = { fetch: function () {
      return { getResponseCode: function () { return 403; },
               getContentText: function () { return JSON.stringify({ error: { message: __msg } }); } };
    } };
    ScriptApp.getService = function () { return { getUrl: function () { return __url; } }; };
    showHtml_ = function (title, parts) { shown.push({ title: title, text: JSON.stringify(parts) }); };
    SpreadsheetApp.getUi = function () { return { alert: function (t, m) { shown.push({ title: t, text: m }); } }; };
  `);
  return s;
}

test('Google error messages are told apart', () => {
  const s = createServer(null);
  assert.equal(s.run(`apiErrorKind_(${JSON.stringify(USER_SETTING)})`), 'userSetting');
  assert.equal(s.run(`apiErrorKind_(${JSON.stringify(CLOUD)})`), 'cloudProject');
  assert.equal(s.run(`apiErrorKind_('Request had insufficient authentication scopes.')`), 'other');
});

test('setting already on but Google still says no: shows the by-hand steps, not the setting again', () => {
  const s = menuWith(CLOUD);
  s.run('menuMakeLink()');
  const d = s.run('shown')[0];
  assert.equal(d.title, 'Make your PotLuck link by hand');
  assert.match(d.text, /Google limit, not something you did wrong/);
  assert.match(d.text, /New deployment/);
  assert.match(d.text, /Who has access: Anyone/);
});

test('setting off: says so, mentions the right account, and still gives the by-hand steps', () => {
  const s = menuWith(USER_SETTING);
  s.run('menuMakeLink()');
  const d = s.run('shown')[0];
  assert.equal(d.title, 'Make your PotLuck link by hand');
  assert.match(d.text, /same Google account that owns this Sheet/);
  assert.match(d.text, /New deployment/);
});

test('any other Google answer is shown in its own words', () => {
  const s = menuWith('Something odd happened.');
  s.run('menuMakeLink()');
  assert.match(s.run('shown')[0].text, /Google said: \\"Something odd happened.\\"/);
});

test('already deployed by hand: the menu just shows that link, without asking Google', () => {
  const url = 'https://script.google.com/macros/s/AKfycbHANDmadeHANDmade0123456789/exec';
  const s = menuWith(CLOUD, url);
  s.run('menuMakeLink()');
  const d = s.run('shown')[0];
  assert.equal(d.title, 'Your PotLuck link');
  assert.ok(d.text.includes(url));
});

test('a /dev test link is not mistaken for the real link', () => {
  const s = menuWith(CLOUD, 'https://script.google.com/macros/s/AKfycbTEST/dev');
  s.run('menuMakeLink()');
  assert.equal(s.run('shown')[0].title, 'Make your PotLuck link by hand');
});

test('Update PotLuck on an account Google blocks: explains, changes nothing', () => {
  const s = menuWith(CLOUD);
  s.run(`
    var calls = 0;
    UrlFetchApp = { fetch: function (url) {
      calls++;
      if (/api\\.github\\.com/.test(url)) return { getContentText: function () { return JSON.stringify({ tag_name: 'v9.9.9', assets: [{ name: 'potluck-script.json', browser_download_url: 'https://x/b.json' }] }); } };
      if (/x\\/b\\.json/.test(url)) return { getContentText: function () { return JSON.stringify({ app: 'PotLuck', version: '9.9.9', files: [
        { name: 'appsscript', type: 'JSON', source: '{}' }, { name: 'Menu', type: 'SERVER_JS', source: '' }] }); } };
      return { getResponseCode: function () { return 403; }, getContentText: function () { return JSON.stringify({ error: { message: __msg } }); } };
    } };
    var ui = SpreadsheetApp.getUi();
    SpreadsheetApp.getUi = function () { return { alert: function (t, m) { shown.push({ title: t, text: m }); return 'YES'; }, Button: { YES: 'YES' }, ButtonSet: {} }; };
  `);
  s.run('menuUpdate()');
  const last = s.run('shown').pop();
  assert.equal(last.title, 'Update PotLuck by hand');
  assert.match(last.text, /Nothing was changed/);
});
