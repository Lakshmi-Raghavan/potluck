/* 2.10: what each partner put into the business, and the main admin who stays out of sight. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../dev/fakes.js');
const ok = (r) => { assert.equal(r.ok, true, JSON.stringify(r)); return r.data; };
const j = (x) => JSON.stringify(x);

function start(admin) {
  const s = createServer(null);
  const { token } = ok(s.call(null, 'setup', {
    business: { name: 'Test Kitchen' }, admin: Object.assign({ name: 'Boss', pin: '1111' }, admin),
    partners: [{ name: 'Asha', pin: '2222' }, { name: 'Ravi', pin: '3333' }], channels: [{ name: 'Shop' }]
  }));
  const snap = ok(s.call(token, 'snapshot', {}));
  const id = (n) => snap.users.find((u) => u.name === n).id;
  const pid = (n) => snap.tables.Partners.find((p) => p.name === n).id;
  return { s, token, snap, id, pid };
}
const save = (s, t, table, record) => ok(s.call(t, 'save', { table, record })).changes[table][0];

test('investments: bulk cash and things bought count for whoever paid, and never as income', () => {
  const { s, token, id, pid } = start();
  const day = '2026-12-05';
  const cash = save(s, token, 'Capital', { partnerId: pid('Ravi'), date: day, amount: 25000 });
  save(s, token, 'Expenses', { kind: 'onetime', description: 'Stools', amount: 6000, months: 12, invest: true, date: day, paidBy: 'split',
    paidSplit: [{ id: id('Asha'), amount: 4000 }, { id: id('Ravi'), amount: 2000 }] });
  save(s, token, 'Expenses', { kind: 'onetime', description: 'Licence', amount: 1200, months: 12, date: day, paidBy: id('Asha') });
  save(s, token, 'Expenses', { kind: 'everyday', description: 'Milk', amount: 300, invest: true, date: day, paidBy: id('Asha') });
  save(s, token, 'Expenses', { kind: 'everyday', description: 'Gas', amount: 900, date: day, paidBy: 'cash' });
  const snap = ok(s.call(token, 'snapshot', {}));
  assert.equal(snap.tables.Expenses.find((e) => e.description === 'Milk').invest, false, 'an everyday expense is never an investment');

  const Calc = s.ctx.Calc;
  const data = { capital: snap.tables.Capital, expenses: snap.tables.Expenses, bills: [], stockPurchases: [], sales: [], otherIncome: [], channels: snap.tables.Channels, menuItems: [], stockItems: [], stockAdjust: [], usageRules: [], receipts: [], payouts: [], dayCounts: [], dayMoney: [], billTemplates: [], users: snap.users };
  const rows = Calc.partnerMoney(data, snap.tables.Partners, snap.users, '2026-12-31');
  const by = (n) => rows.find((x) => x.partner.name === n);
  assert.equal(j([by('Asha').invested, by('Asha').expenses, by('Asha').total]), j([4000, 1500, 5500]));
  assert.equal(j([by('Ravi').cash, by('Ravi').assets, by('Ravi').invested, by('Ravi').total]), j([25000, 2000, 27000, 27000]));
  assert.equal(rows.length, 2, 'the business cash belongs to nobody');
  assert.equal(Calc.partnerMoney(data, snap.tables.Partners, snap.users, '2026-12-04').reduce((a, x) => a + x.total, 0), 0, 'only up to the date');

  // what the business's own money paid for: only its part, by kind, in the dates and from the start
  save(s, token, 'Expenses', { kind: 'onetime', description: 'Bench', amount: 1000, months: 1, invest: true, date: '2026-11-20', paidBy: 'split',
    paidSplit: [{ id: 'cash', amount: 700 }, { id: id('Asha'), amount: 300 }] });
  save(s, token, 'OtherIncome', { date: day, description: 'Catering', amount: 5000 });
  const t2 = ok(s.call(token, 'snapshot', {})).tables;
  const bc = Calc.businessCash(Object.assign({}, data, { expenses: t2.Expenses, otherIncome: t2.OtherIncome }), t2.Partners, snap.users, '2026-12-01', '2026-12-31');
  assert.equal(j([bc.dates.everyday, bc.dates.assets, bc.dates.total]), j([900, 0, 900]));
  assert.equal(j([bc.all.everyday, bc.all.assets, bc.all.total]), j([900, 700, 1600]));
  assert.equal(j(bc.list.map((x) => x.amount)), j([900]));
  const w = Calc.wallet(Object.assign({}, data, { expenses: t2.Expenses, otherIncome: t2.OtherIncome }), t2.Partners, snap.users, '2026-12-01', '2026-12-31');
  assert.equal(j([w.opening, w.in.cash, w.in.other, w.out.total, w.closing]), j([-700, 25000, 5000, 900, 28400]));

  // cash brought in changes neither income nor cost; and neither do the stools: an investment is never a cost, only the licence is spread
  const r = Calc.rangeReport(data, '2026-12-01', '2026-12-31', snap.tables.Partners, 'invested');
  assert.equal(r.totals.income, 0);
  assert.equal(r.totals.oneTime, 100);
  assert.equal(r.invested.assets, 6000);
  assert.equal(r.invested.put, 1200);
  assert.equal(snap.tables.Expenses.find((e) => e.description === 'Stools').months, 1);
  // shares by investment: 4000 to 27000
  assert.equal(j(r.shares.map((x) => x.pct)), j([12.9, 87.1]));
  assert.equal(r.shares.reduce((a, x) => a + Math.round(x.amount * 100), 0), Math.round(r.profit * 100));

  ok(s.call(token, 'remove', { table: 'Capital', ids: [cash.id] }));
  assert.equal(ok(s.call(token, 'snapshot', {})).tables.Capital.length, 0);
  // checks, and only an Admin may
  assert.equal(s.call(token, 'save', { table: 'Capital', record: { partnerId: 'nobody', date: day, amount: 5 } }).ok, false);
  assert.equal(s.call(token, 'save', { table: 'Capital', record: { partnerId: pid('Ravi'), date: day, amount: 0 } }).ok, false);
  const asha = ok(s.call(null, 'login', { userId: id('Asha'), pin: '2222' })).token;
  assert.equal(s.call(asha, 'save', { table: 'Capital', record: { partnerId: pid('Asha'), date: day, amount: 5 } }).code, 'forbidden');
  // unless an Admin allows that person: then they add, change and remove them, but manage nothing else
  assert.equal(s.call(asha, 'users.save', { id: id('Asha'), name: 'Asha', canInvest: true }).code, 'forbidden');
  ok(s.call(token, 'users.save', { id: id('Asha'), name: 'Asha', role: 'Member', canInvest: true }));
  assert.equal(ok(s.call(asha, 'snapshot', {})).me.canInvest, true);
  const typed = save(s, asha, 'Capital', { partnerId: pid('Ravi'), date: day, amount: 40 });
  assert.equal(save(s, asha, 'Capital', { id: typed.id, amount: 50 }).amount, 50);
  ok(s.call(asha, 'remove', { table: 'Capital', ids: [typed.id] }));
  ok(s.call(asha, 'restore', { table: 'Capital', id: typed.id }));
  assert.equal(s.call(asha, 'partners.save', { mode: 'equal', partners: [] }).code, 'forbidden');
  ok(s.call(token, 'users.save', { id: id('Asha'), name: 'Asha', role: 'Member', canInvest: false }));
  assert.equal(s.call(asha, 'save', { table: 'Capital', record: { partnerId: pid('Asha'), date: day, amount: 5 } }).code, 'forbidden');
  ok(s.call(token, 'users.save', { id: id('Asha'), name: 'Asha', role: 'Admin' }));
  assert.equal(s.call(asha, 'save', { table: 'Capital', record: { partnerId: pid('Asha'), date: day, amount: 5 } }).ok, true, 'a second Admin can do all of it');
  assert.equal(s.call(asha, 'partners.save', { mode: 'equal', partners: [{ name: 'Asha' }, { name: 'New', invested: 700, joinedOn: day }] }).ok, true);
  assert.ok(ok(s.call(asha, 'snapshot', {})).tables.Capital.some((c) => c.amount === 700 && c.date === day), 'cash of a new partner is a dated entry');
  assert.ok(ok(s.call(asha, 'report.pdf', { view: 'range', from: day, to: day })).file);
});

test('investments: the upgrade marks fixed assets and moves typed amounts once', () => {
  const { s, token, id } = start();
  const e = save(s, token, 'Expenses', { kind: 'onetime', description: 'Commercial stove', amount: 9000, months: 36, date: '2026-12-05', paidBy: id('Asha') });
  const u = save(s, token, 'Expenses', { kind: 'onetime', description: 'FSSAI licence', amount: 900, months: 12, date: '2026-12-05', paidBy: id('Asha') });
  s.ctx.withLock_(() => {
    const p = s.ctx.Db.rows('Partners')[0]; p.invested = 5000; p.joinedOn = '2026-12-01'; s.ctx.Db.update('Partners', [p]);
    s.ctx.setSetting_('investMarked', false); s.ctx.setSetting_('schemaVersion', '2.9');
  });
  for (let i = 0; i < 2; i++) {
    const t = ok(s.call(token, 'snapshot', {})).tables;
    assert.equal(t.Expenses.find((x) => x.id === e.id).invest, true);
    assert.equal(t.Expenses.find((x) => x.id === u.id).invest, false);
    assert.equal(j(t.Capital.map((c) => [c.amount, c.date])), j([[5000, '2026-12-01']]));
    assert.ok(t.Partners.every((p) => !p.invested));
    s.ctx.withLock_(() => s.ctx.setSetting_('schemaVersion', '2.9')); // running it again changes nothing
  }
  ok(s.call(token, 'onetime.invest', { ids: [e.id], invest: false }));
  const back = ok(s.call(token, 'snapshot', {})).tables.Expenses.find((x) => x.id === e.id);
  assert.equal(back.invest, false);
  assert.equal(back.months, 36, 'a cost again, so it is spread by how long it lasts');
  assert.equal(s.ctx.Calc.spreadOf(back).length, 36);
  assert.equal(s.ctx.Calc.spreadOf(Object.assign({}, back, { invest: true })).length, 0, 'an entry saved before 2.11 with months is not spread either');
});

test('the main admin is hidden from everyone else until they choose to show', () => {
  const { s, token, id } = start();
  const boss = id('Boss'), asha = id('Asha');
  ok(s.call(token, 'users.save', { id: asha, name: 'Asha', role: 'Admin' }));
  const t2 = ok(s.call(null, 'login', { userId: asha, pin: '2222' })).token;
  const seen = () => ['snapshot', 'audit.list', 'loginOptions'].map((n) => j(ok(s.call(n === 'loginOptions' ? null : t2, n, {})))).join('');
  assert.ok(!seen().includes('Boss'), 'no name anywhere another Admin can look');
  assert.ok(ok(s.call(token, 'snapshot', {})).me.hidden);
  // others cannot touch that login
  assert.equal(s.call(t2, 'users.save', { id: boss, name: 'X', role: 'Member' }).ok, false);
  assert.equal(s.call(t2, 'people.resetPin', { id: boss }).ok, false);
  assert.equal(s.call(t2, 'people.signOut', { id: boss }).ok, false);
  assert.equal(s.call(t2, 'owner.show', { show: true }).code, 'forbidden');
  // the main admin logs in by name; a wrong name and a wrong PIN read the same
  assert.equal(ok(s.call(null, 'loginOptions', {})).byName, true);
  assert.ok(ok(s.call(null, 'login', { name: ' boss ', pin: '1111' })).token);
  assert.equal(s.call(null, 'login', { name: 'Nobody', pin: '1111' }).error, s.call(null, 'login', { name: 'Boss', pin: '9999' }).error);
  // shown on request, and still their own to change
  ok(s.call(token, 'owner.show', { show: true }));
  assert.ok(ok(s.call(null, 'loginOptions', {})).users.some((u) => u.name === 'Boss'));
  assert.equal(s.call(t2, 'users.save', { id: boss, name: 'X', role: 'Member' }).code, 'forbidden');
});

test('a main admin who is also a partner is seen by everyone', () => {
  const { s } = start({ isPartner: true });
  const o = ok(s.call(null, 'loginOptions', {}));
  assert.equal(o.byName, false);
  assert.ok(o.users.some((u) => u.name === 'Boss'));
});
