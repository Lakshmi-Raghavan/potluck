/* 2.9: money from Swiggy / Zomato (one amount on the day it came), and the report for any dates. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Calc = require('../src/Calc.js');

let n = 0;
const id = (p) => p + (++n);
const sale = (date, qty, ch, price) => ({ id: id('s'), date, menuItemId: 'm', itemName: 'Idli', channelId: ch, qty, price, commissionPct: ch === 'app' ? 30 : 0 });
function data() {
  return {
    channels: [
      { id: 'shop', name: 'Shop', commissionPct: 0, isShop: true, kind: 'direct' },
      { id: 'app', name: 'Swiggy', commissionPct: 30, kind: 'platform' }
    ],
    menuItems: [], usageRules: [{ id: 'u', stockItemId: 'box', menuItemId: 'm', qtyPerUnit: 1 }],
    stockItems: [{ id: 'box', name: 'Box', unit: 'pcs' }], stockAdjust: [], receipts: [], payouts: [], billTemplates: [],
    sales: [sale('2026-11-29', 10, 'shop', 49), sale('2026-11-30', 3, 'app', 59), sale('2026-12-01', 7, 'shop', 49.5), sale('2026-12-14', 4, 'app', 59)],
    otherIncome: [{ id: 'o', date: '2026-12-02', amount: 100, description: 'Catering' }],
    expenses: [
      { id: 'e1', kind: 'everyday', date: '2026-11-30', amount: 333.33, description: 'Vegetables' },
      { id: 'e2', kind: 'onetime', date: '2026-11-10', amount: 10000, months: 36, spreadFrom: '2026-11', description: 'Stove' },
      { id: 'e3', kind: 'onetime', date: '2026-11-10', amount: 50000, months: 0, description: 'Shop deposit' }
    ],
    bills: [{ id: 'b1', templateId: 't', month: '2026-11', amount: 1000, name: 'Rent' }, { id: 'b2', templateId: 't', month: '2026-12', amount: 1000.01, name: 'Rent' }],
    stockPurchases: [{ id: 'p', date: '2026-11-01', stockItemId: 'box', qty: 100, totalCost: 500 }]
  };
}
const paise = (list, f) => list.reduce((a, x) => a + Calc.toPaise(f(x)), 0);

test('app money counts whole, on the day it came, next to direct sales', () => {
  const d = data();
  d.payouts.push({ id: 'p1', channelId: 'app', payoutDate: '2026-12-01', amount: 200 });
  const m = Calc.salesMoney(d, '2026-12-01', '2026-12-01');
  assert.equal(m.counter.net, 346.5);
  assert.equal(m.appsTotal, 200);
  assert.equal(m.money, 546.5);
  const none = Calc.salesMoney(d, '2026-12-14', '2026-12-14');
  assert.equal(none.plates, 4, 'plates sold on the app are counted');
  assert.equal(none.money, 0, 'but there is no guessed money');
  const ps = Calc.paySplit(d, '2026-12-01', '2026-12-01');
  assert.deepEqual([ps.total, ps.apps, ps.open], [546.5, 200, 346.5]);
});

test('statements typed before 2.9 count as what reached the bank', () => {
  assert.equal(Calc.appAmount({ customerPaid: 10000, commission: -2000, gst18: -360, bankAmount: 7600 }), 7600);
  assert.equal(Calc.appAmount({ customerPaid: 10000, commission: -2000, gst18: -360, other: 45.5 }), 7685.5);
  assert.equal(Calc.appAmount({ amount: 900, bankAmount: 7600 }), 900, 'a corrected amount wins');
  assert.equal(Calc.appDate({ fromDate: '2026-11-01', toDate: '2026-11-07' }), '2026-11-07');
});

test('the days of a period add up to the period, to the paisa', () => {
  const d = data();
  d.payouts.push({ id: 'p1', channelId: 'app', payoutDate: '2026-12-05', amount: 321.07 });
  const whole = Calc.rangeReport(d, '2026-11-20', '2026-12-31', [], 'equal');
  assert.equal(whole.parts.length, 42);
  assert.equal(whole.byMonth, false);
  for (const k of ['income', 'spent', 'profit']) assert.equal(paise(whole.parts, (x) => x[k]), Calc.toPaise(whole.totals[k]), k);
  // and months add up to a longer period
  const long = Calc.rangeReport(d, '2026-11-01', '2027-03-31', [], 'equal');
  assert.equal(long.byMonth, true);
  assert.deepEqual(long.parts.map((x) => Calc.monthOf(x.from)), ['2026-11', '2026-12', '2027-01', '2027-02', '2027-03']);
  assert.equal(paise(long.parts, (x) => x.profit), Calc.toPaise(long.profit));
});

test('a whole month: each cost, the result, and how a loss is shared', () => {
  const d = data(), partners = [{ id: 'a', name: 'Asha' }, { id: 'b', name: 'Ravi' }, { id: 'c', name: 'Amma' }];
  const r = Calc.monthReport(d, '2026-12', partners, 'equal'), t = r.totals;
  assert.deepEqual([t.sales, t.other, t.income], [346.5, 100, 446.5]);
  assert.deepEqual([t.everyday, t.packing, t.bills], [0, 55, 1000.01]);
  assert.equal(t.oneTime, Calc.oneTimeCharges(d.expenses, '2026-12')[0].amount, 'one month of the stove; the deposit is no cost');
  assert.equal(Calc.toPaise(t.profit), Calc.toPaise(t.income) - Calc.toPaise(t.spent));
  assert.ok(t.profit < 0);
  assert.equal(paise(r.shares, (s) => s.amount), Calc.toPaise(t.profit), 'the shares add up to the loss');
  // one day carries only its own part of the rent
  assert.equal(Calc.rangeReport(d, '2026-12-01', '2026-12-01', [], 'equal').totals.bills, 32.26);
});

test('investments so far: put in, counted, still to count, and deposits apart', () => {
  const v = Calc.rangeReport(data(), '2026-12-01', '2026-12-31', [], 'equal').invested;
  assert.deepEqual([v.put, v.deposits], [10000, 50000]);
  assert.equal(v.used, 555.54);
  assert.equal(Calc.round2(v.used + v.left), 10000);
  assert.equal(Calc.rangeReport(data(), '2030-01-01', '2030-01-01', [], 'equal').invested.left, 0, 'all counted in the end');
});

test('the spread that fits a purchase', () => {
  const fit = (description, amount, date) => { const f = Calc.fitSpread({ description, amount, date: date || '2026-12-10' }, '2026-12'); return [f.group, f.from, f.months].join(' '); };
  assert.equal(fit('Gas stove', 9000), 'machine 2026-12 36');
  assert.equal(fit('Mixer grinder', 4000, '2026-10-05'), 'machine 2026-12 36', 'bought before opening: from the start');
  assert.equal(fit('Fridge', 20000, '2027-06-05'), 'machine 2027-06 36');
  assert.equal(fit('Idli vessel', 3500), 'tools 2026-12 24');
  assert.equal(fit('Knife', 150), 'small 2026-12 4');
  assert.equal(fit('FSSAI licence', 2000), 'yearly 2026-12 12');
  assert.equal(fit('Carry bags', 10000), 'used 2026-12 4');
  assert.equal(fit('Table cover', 5000), 'used 2026-12 4');
  assert.equal(fit('Rent advance', 50000), 'deposit  0');
  assert.equal(fit('Opening pooja', 5000), 'other 2026-12 4');
  assert.equal(fit('Advertisement', 3000), 'other 2026-12 4');
});
