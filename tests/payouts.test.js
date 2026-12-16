/* Swiggy / Zomato payouts (Phase 1.2): the A-F statement, estimates, month split, profit. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Calc = require('../src/Calc.js');

let n = 0;
const id = (p) => p + (++n);
function data() {
  return {
    channels: [
      { id: 'ch-shop', name: 'Shop', commissionPct: 0, isShop: true },
      { id: 'ch-swiggy', name: 'Swiggy', commissionPct: 30, paymentPct: 2, gstOnFeesPct: 18, tdsPct: 1, gstDeductPct: 0 }
    ],
    menuItems: [], stockItems: [], usageRules: [], sales: [], otherIncome: [], expenses: [], bills: [], billTemplates: [],
    stockPurchases: [], stockAdjust: [], receipts: [], payouts: []
  };
}
function swiggySale(date, qty) {
  return { id: id('s'), date, menuItemId: 'm', itemName: 'Idli', channelId: 'ch-swiggy', channelName: 'Swiggy', qty, price: 59, commissionPct: 30 };
}
function shopSale(date, qty) {
  return { id: id('s'), date, menuItemId: 'm', itemName: 'Idli', channelId: 'ch-shop', channelName: 'Shop', qty, price: 49, commissionPct: 0 };
}

test('net payout is a plain sum of A to F; deductions typed without a minus still count as minus', () => {
  const p = {
    customerPaid: '10,000', commission: '2000', paymentCharges: '-200', complaints: '−50',
    gstDeduct: 0, tds: '10', gst18: '-396', ads: 300, other: '-45.50'
  };
  const s = Calc.payoutBreakdown(p);
  assert.equal(s.A, 10000);
  assert.equal(s.commission, -2000, 'commission typed without a minus is still a deduction');
  assert.equal(s.B, -2200);
  assert.equal(s.C, -50);
  assert.equal(s.D, -406);
  assert.equal(s.E, -300);
  assert.equal(s.F, -45.5, 'F keeps its minus');
  assert.equal(s.net, 6998.5); // 10000 - 2200 - 50 - 406 - 300 - 45.50

  const refund = Calc.payoutBreakdown(Object.assign({}, p, { other: '120' }));
  assert.equal(refund.F, 120, 'F keeps a plus too (a refund)');
  assert.equal(refund.net, 7164);
});

test('an estimate from the default rates', () => {
  const d = data();
  const est = Calc.estimatePayout([swiggySale('2026-11-03', 10)], d.channels[1]);
  // A = 10 x 59 = 590; commission 30% = 177; payment collection 2% = 11.80;
  // GST 18% on those fees (188.80) = 33.98; TDS 1% of A = 5.90
  assert.equal(est.A, 590);
  assert.equal(est.commission, -177);
  assert.equal(est.paymentCharges, -11.8);
  assert.equal(est.gst18, -33.98);
  assert.equal(est.tds, -5.9);
  assert.equal(est.net, 361.32);
});

test('a payout period that crosses two months is split by number of days, and the parts add up exactly', () => {
  // 25 Nov to 4 Dec = 10 days: 6 in November, 4 in December
  const p = { channelId: 'ch-swiggy', fromDate: '2026-11-25', toDate: '2026-12-04', customerPaid: 1000.01, commission: -333.33, gst18: -60, other: 0.07 };
  const nov = Calc.payoutShare(p, '2026-11-01', '2026-11-30');
  const dec = Calc.payoutShare(p, '2026-12-01', '2026-12-31');
  const all = Calc.payoutBreakdown(p);
  assert.equal(nov.A, 600.01);
  assert.equal(dec.A, 400);
  for (const k of Calc.PAYOUT_LINES) {
    assert.equal(Calc.toPaise(nov[k]) + Calc.toPaise(dec[k]), Calc.toPaise(all[k]), k + ' adds up');
  }
  assert.equal(Calc.toPaise(nov.net) + Calc.toPaise(dec.net), Calc.toPaise(all.net));
  // a month the payout does not touch gets nothing
  assert.equal(Calc.payoutShare(p, '2027-01-01', '2027-01-31').net, 0);
});

test('month profit uses the confirmed payout where there is one, and the estimate where there is not', () => {
  const d = data();
  d.sales.push(shopSale('2026-11-02', 10)); // counter: 490
  d.sales.push(swiggySale('2026-11-03', 10)); // first half
  d.sales.push(swiggySale('2026-11-20', 10)); // second half
  const before = Calc.monthReport(d, '2026-11', [], 'equal');
  const sw = before.money.delivery[0];
  assert.equal(sw.status, 'estimated');
  assert.equal(sw.net, 722.63); // both sales estimated together (GST on fees rounds once)
  assert.equal(before.profit, Calc.round2(490 + 722.63));

  // The payout for 1-15 Nov arrives: that half is confirmed, the rest stays an estimate
  d.payouts.push({ id: 'p1', channelId: 'ch-swiggy', fromDate: '2026-11-01', toDate: '2026-11-15', payoutDate: '2026-11-18',
    customerPaid: 590, commission: -177, paymentCharges: -11.8, complaints: -20, gstDeduct: 0, tds: -5.9, gst18: -33.98, ads: -50, other: 0 });
  const mixed = Calc.monthReport(d, '2026-11', [], 'equal');
  const m = mixed.money.delivery[0];
  assert.equal(m.status, 'mixed');
  assert.equal(m.confirmed.net, 291.32); // 361.32 - 20 complaints - 50 ads
  assert.equal(m.estimated.net, 361.32); // only the 20 Nov sale is estimated
  assert.equal(mixed.profit, Calc.round2(490 + 291.32 + 361.32));

  // The second payout arrives: everything is confirmed
  d.payouts.push({ id: 'p2', channelId: 'ch-swiggy', fromDate: '2026-11-16', toDate: '2026-11-30', payoutDate: '2026-12-02',
    customerPaid: 590, commission: -177, paymentCharges: -11.8, gst18: -33.98, tds: -5.9, other: 15 });
  const conf = Calc.monthReport(d, '2026-11', [], 'equal');
  assert.equal(conf.money.delivery[0].status, 'confirmed');
  assert.equal(conf.money.delivery[0].estimated.net, 0);
  assert.equal(conf.money.estimatedNet, 0);
});

test('no double counting: a covered day is never also estimated or counted with the old commission net', () => {
  const d = data();
  d.sales.push(swiggySale('2026-11-10', 100)); // gross 5900; old commission method net 4130
  d.payouts.push({ id: 'p', channelId: 'ch-swiggy', fromDate: '2026-11-01', toDate: '2026-11-30', payoutDate: '2026-12-01',
    customerPaid: 5900, commission: -1770, gst18: -318.6, tds: -59, other: 0 });
  const r = Calc.monthReport(d, '2026-11', [], 'equal');
  assert.equal(r.money.deliveryTotal.net, 3752.4);
  assert.equal(r.salesMoney, 3752.4, 'only the payout, not payout + estimate');
  assert.equal(r.profit, 3752.4, 'not the old 4130 commission net');
  // The day report spreads the same payout over its 30 days; the shop is not touched
  const day = Calc.dayReport(d, '2026-11-10');
  assert.equal(day.money.delivery[0].status, 'confirmed');
  assert.equal(day.salesMoney, Calc.round2(3752.4 / 30));
  let sum = 0;
  for (let i = 1; i <= 30; i++) sum += Calc.toPaise(Calc.dayReport(d, '2026-11-' + String(i).padStart(2, '0')).salesMoney);
  assert.equal(sum, Calc.toPaise(3752.4), 'the days add up to the month exactly');
});
