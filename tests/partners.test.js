/* Phase 2 Part 4: partners and profit share. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createServer } = require('../dev/fakes.js');

const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'Calc.js'), 'utf8') + '\nthis.Calc = Calc;', ctx);
const Calc = ctx.Calc;
const amounts = (s) => s.map((x) => x.amount);
const paise = (s) => s.reduce((a, x) => a + Calc.toPaise(x.amount), 0);

const P = [
  { id: 'p1', name: 'Asha', userId: 'admin1', invested: 50000, sharePct: 50, active: true },
  { id: 'p2', name: 'Kiran', userId: 'u2', invested: 30000, sharePct: 30, active: true },
  { id: 'p3', name: 'Uncle (investor)', userId: '', invested: 20000, sharePct: 20, active: true }
];

test('equal shares, leftover paise to the last partner', () => {
  const s = Calc.partnerShares(100, P, 'equal');
  assert.deepEqual(amounts(s), [33.33, 33.33, 33.34]);
  assert.deepEqual(s.map((x) => x.pct), [33.33, 33.33, 33.33]);
  assert.equal(s[2].userId, '', 'a partner without a login');
  assert.equal(s[0].partnerId, 'p1');
});

test('custom %: must total 100, and what is left is shown while typing', () => {
  const s = Calc.partnerShares(999.99, P, 'custom');
  assert.deepEqual(amounts(s), [500, 300, 199.99]);
  assert.equal(paise(s), 99999);
  assert.equal(Calc.sharesValid(P), true);
  assert.equal(Calc.sharesLeft([{ sharePct: 50 }, { sharePct: 30 }]), 20);
  assert.equal(Calc.sharesLeft([{ sharePct: 70 }, { sharePct: 40.5 }]), -10.5);
});

test('by amount invested, shown as %', () => {
  const s = Calc.partnerShares(1000, P, 'invested');
  assert.deepEqual(amounts(s), [500, 300, 200]);
  assert.deepEqual(s.map((x) => x.pct), [50, 30, 20]);
  const odd = Calc.partnerShares(100, [{ id: 'a', name: 'A', invested: 1 }, { id: 'b', name: 'B', invested: 2 }], 'invested');
  assert.deepEqual(amounts(odd), [33.33, 66.67]);
  assert.deepEqual(odd.map((x) => x.pct), [33.33, 66.67]);
  // nobody has an amount yet: equal parts
  assert.deepEqual(amounts(Calc.partnerShares(10, [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], 'invested')), [5, 5]);
  // a loss is shared the same way
  assert.deepEqual(amounts(Calc.partnerShares(-1000, P, 'invested')), [-500, -300, -200]);
});

test('Admin left out, then included', () => {
  const without = P.slice(1);
  assert.deepEqual(amounts(Calc.partnerShares(90, without, 'equal')), [45, 45]);
  assert.deepEqual(amounts(Calc.partnerShares(90, P, 'equal')), [30, 30, 30]);
  // switched-off partners never get a share
  assert.deepEqual(amounts(Calc.partnerShares(90, [{ ...P[0], active: false }, P[1], P[2]], 'equal')), [45, 45]);
});

test('rounding: shares always add up to the profit exactly', () => {
  for (const profit of [0.01, 0.02, 1, 99.99, 12345.67, -0.05, -777.77]) {
    for (const mode of ['equal', 'custom', 'invested']) {
      assert.equal(paise(Calc.partnerShares(profit, P, mode)), Calc.toPaise(profit), mode + ' ' + profit);
    }
  }
});

function ok(r) { assert.equal(r.ok, true, JSON.stringify(r)); return r.data; }

test('server: old partners move over once; save, check and log', () => {
  const s = createServer(null);
  const { token } = ok(s.call(null, 'setup', {
    business: { name: 'Old Kitchen', address: 'x' }, admin: { name: 'Asha', pin: '2580', isPartner: true },
    partners: [{ name: 'Kiran', pin: '2222' }], channels: [{ name: 'Shop' }]
  }));
  let snap = ok(s.call(token, 'snapshot', {}));
  assert.deepEqual(snap.tables.Partners.map((p) => p.name), ['Asha', 'Kiran'], 'people who were in the shares became partners');
  assert.equal(snap.tables.Partners[0].userId, snap.me.id);
  const kiran = snap.users.find((u) => u.name === 'Kiran');

  // the Admin is not a partner; an investor with no login joins
  const saved = ok(s.call(token, 'partners.save', { mode: 'invested', partners: [
    { id: snap.tables.Partners[1].id, name: 'Kiran', userId: kiran.id, invested: 30000, joinedOn: '2026-01-01' },
    { name: 'Uncle', userId: '', invested: 10000, joinedOn: '2026-02-01' }
  ] }));
  assert.equal(saved.settings.shareMode, 'invested');
  assert.deepEqual(saved.partners.filter((p) => p.active).map((p) => p.name), ['Kiran', 'Uncle']);
  assert.equal(saved.partners.find((p) => p.name === 'Asha').active, false, 'removed partners are switched off, not erased');

  // checks
  assert.equal(s.call(token, 'partners.save', { mode: 'custom', partners: [{ name: 'A', sharePct: 60 }, { name: 'B', sharePct: 30 }] }).ok, false);
  assert.equal(s.call(token, 'partners.save', { mode: 'equal', partners: [{ name: 'A', userId: kiran.id }, { name: 'B', userId: kiran.id }] }).ok, false);
  assert.equal(s.call(token, 'partners.save', { mode: 'invested', partners: [{ name: 'A' }] }).ok, false);
  assert.equal(s.call(token, 'partners.save', { mode: 'equal', partners: [{ name: '=HYPERLINK("x")' }] }).ok, true);
  const t2 = ok(s.call(null, 'login', { userId: kiran.id, pin: '2222' })).token;
  assert.equal(s.call(t2, 'partners.save', { mode: 'equal', partners: [] }).code, 'forbidden');
  const audit = JSON.stringify(s.book.getSheetByName('Audit').data);
  assert.ok(audit.includes('Uncle'), 'changes are in the activity log');
  // formula-looking names are stored safely
  const back = ok(s.call(token, 'snapshot', {})).tables.Partners.find((p) => p.active);
  assert.equal(back.name, '=HYPERLINK("x")', 'formula-looking text is kept as plain text');
});

test('server: a Sheet from 1.3 upgrades and keeps its shares', () => {
  const s = createServer(null);
  const { token } = ok(s.call(null, 'setup', {
    business: { name: 'K', address: 'x' }, admin: { name: 'Asha', pin: '2580', isPartner: true },
    partners: [{ name: 'Kiran', pin: '2222' }], channels: [{ name: 'Shop' }]
  }));
  // pretend it is 1.3: no Partners tab and the old shares on Users
  s.book.sheets = s.book.sheets.filter((sh) => sh.getName() !== 'Partners');
  s.run("withLock_(function () { setSetting_('partnersMoved', false); setSetting_('schemaVersion', '1.3'); var u = Db.rows('Users'); u[0].sharePct = 70; u[1].sharePct = 30; Db.update('Users', u); setSetting_('shareMode', 'custom'); })");
  const snap = ok(s.call(token, 'snapshot', {}));
  assert.deepEqual(snap.tables.Partners.map((p) => [p.name, p.sharePct]), [['Asha', 70], ['Kiran', 30]]);
  assert.equal(snap.settings.shareMode, 'custom');
});

test('a login that is not a partner: the Admin adds it in one tap and everyone shares equally', () => {
  const s = createServer();
  const setup = ok(s.call(null, 'setup', { business: { name: 'Test Shop' }, admin: { name: 'Asha', pin: '1111' }, partners: [{ name: 'Ravi', pin: '2222' }, { name: 'Amma', pin: '3333' }], channels: [{ name: 'Shop' }] }));
  const token = setup.token, users = ok(s.call(token, 'snapshot', {})).users, id = (n) => users.find((u) => u.name === n).id;
  ok(s.call(token, 'partners.save', { mode: 'custom', partners: [{ name: 'Ravi', userId: id('Ravi'), sharePct: 50 }, { name: 'Example', sharePct: 50 }] }));
  const member = ok(s.call(null, 'login', { userId: id('Amma'), pin: '3333' })).token;
  assert.equal(s.call(member, 'partners.login', { userId: id('Amma'), partner: true }).ok, false, 'only the Admin');
  assert.equal(JSON.stringify(ok(s.call(token, 'partners.login', { userId: id('Asha'), partner: false })).settings.notPartners), JSON.stringify([id('Asha')]));
  const on = (d) => d.partners.filter((p) => p.active).sort((a, b) => a.sortOrder - b.sortOrder);
  let d = ok(s.call(token, 'partners.login', { userId: id('Amma'), partner: true }));
  assert.equal(d.settings.shareMode, 'equal');
  assert.equal(on(d).map((p) => p.name).join(), 'Ravi,Example,Amma');
  assert.deepEqual(amounts(Calc.partnerShares(-300, on(d), 'equal')), [-100, -100, -100], 'a loss is shared by three');
  assert.equal(s.call(token, 'partners.login', { userId: id('Amma'), partner: true }).ok, false, 'not twice');
  // removed and added again: the same partner, not a copy
  const amma = on(d)[2];
  ok(s.call(token, 'partners.save', { mode: 'equal', partners: on(d).slice(0, 2) }));
  d = ok(s.call(token, 'partners.login', { userId: id('Amma'), partner: true }));
  assert.equal(on(d)[2].id, amma.id);
});
