/* Phase 2: setting up by business type, joining with a code, approval, PIN reset. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../dev/fakes.js');

function ok(res) {
  assert.equal(res.ok, true, 'expected ok, got: ' + JSON.stringify(res));
  return res.data;
}
const LINK = 'https://script.google.com/macros/s/AKfycbTESTtestTESTtest0123456789/exec';

function owner(kind) {
  const s = createServer(null);
  const d = ok(s.call(null, 'setup', {
    kind: kind || 'making',
    business: { name: 'Print Corner' },              // the address is optional now
    admin: { name: 'Asha', pin: '2580' },
    link: LINK
  }));
  return { s, token: d.token, invite: d.invite };
}
const plain = (c) => c.replace('-', '');

test('setup by business type: starting words, channels and stock; no address needed', () => {
  const { s, token, invite } = owner('making');
  const snap = ok(s.call(token, 'snapshot', {}));
  assert.equal(snap.settings.words.items, 'Products');
  assert.equal(snap.settings.words.unit, 'pieces');
  assert.equal(snap.settings.kind, 'making');
  assert.ok(snap.settings.words.expenses.includes('Filament'));
  assert.deepEqual(snap.tables.Channels.map((c) => c.name), ['Direct orders', 'Instagram', 'WhatsApp']);
  assert.ok(snap.tables.StockItems.some((x) => x.name === 'Filament'));
  // the invite is ready straight after setup
  assert.match(invite.code, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.equal(invite.joinLink, LINK + '#join=' + plain(invite.code));
  assert.equal(invite.approval, true);
  // the admin is not a partner by default
  assert.equal(snap.users[0].isPartner, false);

  // a business set up before 2.0 keeps its old words
  const old = createServer(null);
  const t = ok(old.call(null, 'setup', { business: { name: 'Old', address: 'x' }, admin: { name: 'A', pin: '1234' }, channels: [{ name: 'Shop' }] })).token;
  old.run("withLock_(function () { setSetting_('words', null); })"); // as a 1.3 Sheet has it
  assert.equal(ok(old.call(t, 'snapshot', {})).settings.words.items, 'Menu items');
});

test('the join code is stored only as a hash; never in the Sheet, the log or the export', () => {
  const { s, token, invite } = owner();
  const code = plain(invite.code);
  const everything = JSON.stringify(s.book.sheets.map((sh) => sh.data));
  assert.ok(!everything.includes(code), 'code not in any tab');
  assert.ok(everything.includes('joinCode'), 'its hash is in Settings');
  assert.equal(s.book.props['potluck.joinCode'], code, 'the readable copy is in private script properties');
  const ex = ok(s.call(token, 'export.excel', {})).file;
  assert.ok(!Buffer.from(ex.base64, 'base64').toString().includes(code));
  // the Admin can see the same code again
  assert.equal(ok(s.call(token, 'invite.get', {})).code, invite.code);
});

test('join with approval: waiting, approve, then the phone gets in by itself', () => {
  const { s, token, invite } = owner();
  const info = ok(s.call(null, 'join.info', { code: invite.code.toLowerCase() })); // typing in small letters works
  assert.equal(info.businessName, 'Print Corner');
  assert.equal(info.approval, true);

  const req = ok(s.call(null, 'join.request', { code: invite.code, name: 'Meera', pin: '7391' }));
  assert.equal(req.status, 'pending');
  assert.ok(!('token' in req));
  assert.equal(ok(s.call(null, 'join.status', { waitToken: req.waitToken })).status, 'pending');
  // not on the login screen yet, and cannot log in
  const opts = ok(s.call(null, 'loginOptions', {}));
  assert.deepEqual(opts.users.map((u) => u.name), ['Asha']);
  // same name twice is refused
  assert.equal(s.call(null, 'join.request', { code: invite.code, name: 'meera', pin: '7391' }).ok, false);

  // the Admin sees them waiting and approves
  const waiting = ok(s.call(token, 'snapshot', {})).users.find((u) => u.name === 'Meera');
  assert.equal(waiting.status, 'pending');
  ok(s.call(token, 'people.approve', { id: waiting.id }));
  const st = ok(s.call(null, 'join.status', { waitToken: req.waitToken }));
  assert.equal(st.status, 'active');
  const snap = ok(s.call(st.token, 'snapshot', {}));
  assert.equal(snap.me.name, 'Meera');
  assert.equal(snap.me.role, 'Member');
  // the wait token works only once
  assert.equal(ok(s.call(null, 'join.status', { waitToken: req.waitToken })).status, 'gone');
  // Meera logs in later with the PIN she chose; nobody else ever saw it
  ok(s.call(null, 'login', { userId: waiting.id, pin: '7391' }));
  assert.ok(!/(^|[^A-Za-z0-9])7391($|[^A-Za-z0-9])/.test(JSON.stringify(s.book.sheets.map((sh) => sh.data))), 'the PIN is never stored as typed');
  // a Member cannot see waiting people or approve
  assert.equal(s.call(st.token, 'people.approve', { id: waiting.id }).code, 'forbidden');
});

test('reject, and joining without approval', () => {
  const { s, token, invite } = owner();
  const req = ok(s.call(null, 'join.request', { code: invite.code, name: 'Stranger', pin: '8642' }));
  const u = ok(s.call(token, 'snapshot', {})).users.find((x) => x.name === 'Stranger');
  ok(s.call(token, 'people.reject', { id: u.id }));
  assert.equal(ok(s.call(null, 'join.status', { waitToken: req.waitToken })).status, 'rejected');
  assert.ok(!ok(s.call(token, 'snapshot', {})).users.some((x) => x.name === 'Stranger'), 'rejected people are hidden');
  // answering twice is refused
  assert.equal(s.call(token, 'people.approve', { id: u.id }).ok, false);

  ok(s.call(token, 'invite.settings', { approval: false }));
  const r = ok(s.call(null, 'join.request', { code: invite.code, name: 'Kiran', pin: '9513' }));
  assert.equal(r.status, 'active');
  assert.equal(ok(s.call(r.token, 'snapshot', {})).me.name, 'Kiran');
});

test('the owner is told about new requests, and a cancelled request is taken away', () => {
  const { s, token, invite } = owner();
  assert.deepEqual(ok(s.call(token, 'people.waiting', {})).ids, []);
  const req = ok(s.call(null, 'join.request', { code: invite.code, name: 'Amma', pin: '4826' }));
  const ids = ok(s.call(token, 'people.waiting', {})).ids;
  assert.equal(ids.length, 1);
  // only the Admin may ask
  ok(s.call(token, 'invite.settings', { approval: false }));
  const m = ok(s.call(null, 'join.request', { code: invite.code, name: 'Kiran', pin: '9513' }));
  assert.equal(s.call(m.token, 'people.waiting', {}).code, 'forbidden');
  ok(s.call(token, 'invite.settings', { approval: true }));
  // she cancels on her phone: the request is gone and her name is free again
  assert.equal(ok(s.call(null, 'join.cancel', { waitToken: req.waitToken })).status, 'cancelled');
  assert.deepEqual(ok(s.call(token, 'people.waiting', {})).ids, []);
  assert.ok(!ok(s.call(token, 'snapshot', {})).users.some((x) => x.name === 'Amma'));
  assert.equal(ok(s.call(null, 'join.cancel', { waitToken: req.waitToken })).status, 'gone');
  assert.equal(ok(s.call(null, 'join.cancel', { waitToken: 'nonsense' })).status, 'gone');
  const again = ok(s.call(null, 'join.request', { code: invite.code, name: 'Amma', pin: '4826' }));
  assert.equal(again.status, 'pending');
});

test('wrong codes, an expired code, joining switched off, and the wrong-code limit', () => {
  const { s, token, invite } = owner();
  assert.equal(s.call(null, 'join.info', { code: 'AAAA-BBBB' }).code, 'badcode');
  // a new code stops the old one, with a clear "expired" message
  const fresh = ok(s.call(token, 'invite.newCode', {}));
  assert.notEqual(fresh.code, invite.code);
  const old = s.call(null, 'join.info', { code: invite.code });
  assert.equal(old.code, 'expired');
  assert.match(old.error, /expired/);
  ok(s.call(null, 'join.info', { code: fresh.code }));
  // switched off
  ok(s.call(token, 'invite.settings', { on: false }));
  assert.equal(s.call(null, 'join.info', { code: fresh.code }).code, 'joinoff');
  assert.equal(s.call(null, 'join.request', { code: fresh.code, name: 'X', pin: '1357' }).code, 'joinoff');
  ok(s.call(token, 'invite.settings', { on: true }));
  // ten wrong codes pause joining for everyone, even with the right code
  for (let i = 0; i < 8; i++) assert.equal(s.call(null, 'join.info', { code: 'ZZZZ' + String(2222 + i).slice(0, 4) }).code, 'badcode');
  assert.equal(s.call(null, 'join.info', { code: 'ZZZZ-9999' }).code, 'badcode');
  assert.equal(s.call(null, 'join.info', { code: fresh.code }).code, 'locked');
  // a bad PIN or link is refused
  assert.equal(s.call(token, 'invite.settings', { link: 'https://docs.google.com/spreadsheets/d/abc/edit' }).ok, false);
});

test('PIN reset: a one-time link; the person chooses the PIN; the Admin never sees it', () => {
  const { s, token, invite } = owner();
  ok(s.call(token, 'invite.settings', { approval: false }));
  const r = ok(s.call(null, 'join.request', { code: invite.code, name: 'Nila', pin: '4826' }));
  const nila = ok(s.call(r.token, 'snapshot', {})).me.id;
  // the Admin can no longer type someone's PIN
  ok(s.call(token, 'users.save', { id: nila, name: 'Nila', role: 'Member', active: true, pin: '0000' }));
  assert.equal(s.call(null, 'login', { userId: nila, pin: '0000' }).code, 'badpin');

  const reset = ok(s.call(token, 'people.resetPin', { id: nila }));
  assert.ok(reset.link.startsWith(LINK + '#reset='));
  assert.equal(s.call(r.token, 'snapshot', {}).code, 'auth', 'logged out until the new PIN is chosen');
  const code = reset.link.split('#reset=')[1];
  assert.equal(ok(s.call(null, 'reset.info', { code })).name, 'Nila');
  const done = ok(s.call(null, 'reset.finish', { code, pin: '3917' }));
  assert.equal(ok(s.call(done.token, 'snapshot', {})).me.name, 'Nila');
  ok(s.call(null, 'login', { userId: nila, pin: '3917' }));
  // used once only
  assert.equal(s.call(null, 'reset.info', { code }).code, 'badcode');
  // an expired link is refused
  const again = ok(s.call(token, 'people.resetPin', { id: nila }));
  const users = s.book.getSheetByName('Users').data;
  const col = users[0].indexOf('resetUntil');
  users.forEach((row, i) => { if (i && row[users[0].indexOf('id')] === nila) row[col] = Date.now() - 1000; });
  assert.equal(s.call(null, 'reset.info', { code: again.link.split('#reset=')[1] }).code, 'badcode');
  // nothing secret in the activity log
  const audit = JSON.stringify(s.book.getSheetByName('Audit').data);
  // Look for whole values only: four digits can turn up by chance inside a random id or a time.
  const whole = (v) => new RegExp('(^|[^A-Za-z0-9])' + v + '($|[^A-Za-z0-9])').test(audit);
  assert.ok(!whole(code) && !whole('3917') && !whole('4826'), 'no PIN or reset code in the log');
  assert.ok(!whole(plain(invite.code)));
});

test('People: devices, sign out everywhere, and the last Admin is kept', () => {
  const { s, token, invite } = owner();
  ok(s.call(token, 'invite.settings', { approval: false }));
  const r = ok(s.call(null, 'join.request', { code: invite.code, name: 'Arjun', pin: '6203' }));
  const list = ok(s.call(token, 'snapshot', {})).users;
  const arjun = list.find((u) => u.name === 'Arjun');
  assert.equal(arjun.devices, 1);
  ok(s.call(token, 'people.signOut', { id: arjun.id }));
  assert.equal(s.call(r.token, 'snapshot', {}).code, 'auth');
  const asha = list.find((u) => u.name === 'Asha');
  assert.equal(s.call(token, 'users.save', { id: asha.id, name: 'Asha', role: 'Member', active: true }).ok, false);
  assert.equal(s.call(token, 'users.save', { name: 'New', role: 'Member' }).ok, false, 'new people only join with the code');
});

test('Sheet menu: an update file is checked before it can replace the code', () => {
  const { s } = owner();
  const run = (src) => s.run(src);
  assert.equal(run('compareVersions_("2.0.0", "1.3.0")'), 1);
  assert.equal(run('compareVersions_("2.0.0", "2.0.0")'), 0);
  const good = { app: 'PotLuck', version: '2.0.1', files: [{ name: 'appsscript', type: 'JSON', source: '{}' }, { name: 'Menu', type: 'SERVER_JS', source: '' }] };
  assert.equal(run('checkBundle_(' + JSON.stringify(good) + ').length'), 2);
  const bad = Object.assign({}, good, { files: good.files.concat([{ name: '../x', type: 'SERVER_JS', source: '' }]) });
  assert.throws(() => run('checkBundle_(' + JSON.stringify(bad) + ')'));
  assert.throws(() => run('checkBundle_({ app: "Other", files: [] })'));
});
