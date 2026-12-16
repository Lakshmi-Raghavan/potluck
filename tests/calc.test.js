/* Unit tests for the calculation module. Run with:  npm test  */
const test = require('node:test');
const assert = require('node:assert/strict');
const Calc = require('../src/Calc.js');

let n = 0;
const id = (p) => p + (++n);

function baseData() {
  const shop = { id: 'ch-shop', name: 'Shop', commissionPct: 0, isShop: true };
  const swiggy = { id: 'ch-swiggy', name: 'Swiggy', commissionPct: 30 };
  const zomato = { id: 'ch-zomato', name: 'Zomato', commissionPct: 30 };
  const idli = { id: 'm-idli', name: 'Idli plate', shopPrice: 49 };
  const box = { id: 's-box', name: 'Parcel box', unit: 'pcs', alertLevel: 20 };
  return {
    channels: [shop, swiggy, zomato], menuItems: [idli], stockItems: [box],
    usageRules: [{ id: 'r1', menuItemId: 'm-idli', stockItemId: 's-box', qtyPerUnit: 1 }],
    sales: [], otherIncome: [], expenses: [], bills: [], billTemplates: [], stockPurchases: [], stockAdjust: []
  };
}
function sale(date, qty, opts = {}) {
  return Object.assign({ id: id('sl'), date, menuItemId: 'm-idli', itemName: 'Idli plate', channelId: 'ch-shop', qty, price: 49, commissionPct: 0 }, opts);
}

// ------------------------------------------------------------ worked example
test('weighted average: the boxes example', () => {
  const d = baseData();
  d.stockPurchases.push({ id: 'p1', date: '2026-11-01', stockItemId: 's-box', qty: 100, totalCost: 500 });
  d.sales.push(sale('2026-11-10', 40));

  let led = Calc.stockLedger(d);
  const nov = Calc.packingUsed(led, '2026-11-01', '2026-11-30');
  assert.equal(nov.total, 200, 'packing expense for 40 plates is ₹200');
  let st = led.items['s-box'];
  assert.equal(st.onHand, 60);
  assert.equal(Calc.round2(st.value), 300);
  assert.equal(st.avgCost, 5);

  // Then buy 100 more for ₹600 and sell 10 more plates
  d.stockPurchases.push({ id: 'p2', date: '2026-12-01', stockItemId: 's-box', qty: 100, totalCost: 600 });
  d.sales.push(sale('2026-12-02', 10));
  led = Calc.stockLedger(d);
  st = led.items['s-box'];
  const dec2 = Calc.packingUsed(led, '2026-12-02', '2026-12-02');
  assert.equal(dec2.total, 56.25, '10 plates cost ₹56.25');
  assert.equal(st.avgCost, 5.625);
  assert.equal(st.onHand, 150);

  // Month report shows the same packing cost and the closing stock value
  const rep = Calc.monthReport(d, '2026-11', [], 'equal');
  assert.equal(rep.packing.total, 200);
  assert.equal(rep.closingValue, 300);
});

test('backdated purchase changes costs correctly (ledger is replayed)', () => {
  const d = baseData();
  d.stockPurchases.push({ id: 'p1', date: '2026-11-01', stockItemId: 's-box', qty: 100, totalCost: 500 });
  d.sales.push(sale('2026-11-20', 10));
  // A purchase entered later but dated before the sale: avg = (500+700)/200 = 6
  d.stockPurchases.push({ id: 'p2', date: '2026-11-05', stockItemId: 's-box', qty: 100, totalCost: 700, createdAt: '2026-12-01 10:00:00' });
  const led = Calc.stockLedger(d);
  assert.equal(Calc.packingUsed(led, '2026-11-20', '2026-11-20').total, 60);
  // Editing the sale quantity re-computes usage
  d.sales[0].qty = 20;
  const led2 = Calc.stockLedger(d);
  assert.equal(Calc.packingUsed(led2, '2026-11-20', '2026-11-20').total, 120);
  assert.equal(led2.items['s-box'].onHand, 180);
  // Deleting the sale gives the stock back
  d.sales[0].deleted = true;
  assert.equal(Calc.stockLedger(d).items['s-box'].onHand, 200);
});

test('negative stock is allowed, costed at the last known average, and flagged', () => {
  const d = baseData();
  d.stockPurchases.push({ id: 'p1', date: '2026-11-01', stockItemId: 's-box', qty: 10, totalCost: 50 });
  d.sales.push(sale('2026-11-02', 15));
  const led = Calc.stockLedger(d);
  const st = led.items['s-box'];
  assert.equal(st.onHand, -5);
  assert.equal(st.belowZero, true);
  assert.equal(Calc.packingUsed(led, '2026-11-02', '2026-11-02').total, 75, '15 x ₹5');
  // A purchase later brings it back above zero; everything still adds up
  d.stockPurchases.push({ id: 'p2', date: '2026-11-03', stockItemId: 's-box', qty: 100, totalCost: 600 });
  const led2 = Calc.stockLedger(d);
  const st2 = led2.items['s-box'];
  assert.equal(st2.onHand, 95);
  assert.equal(st2.belowZero, false);
  const used = Calc.packingUsed(led2, '2026-11-01', '2026-11-30').total;
  assert.equal(Calc.round2(used + st2.value), 650, 'used + left = what was paid');
});

test('stock used before any purchase costs nothing but shows below zero', () => {
  const d = baseData();
  d.sales.push(sale('2026-11-02', 3));
  const led = Calc.stockLedger(d);
  assert.equal(led.items['s-box'].onHand, -3);
  assert.equal(led.items['s-box'].belowZero, true);
  assert.equal(Calc.packingUsed(led, '2026-11-02', '2026-11-02').total, 0);
});

test('manual adjustments: damaged stock is costed, a recount can add back', () => {
  const d = baseData();
  d.stockPurchases.push({ id: 'p1', date: '2026-11-01', stockItemId: 's-box', qty: 100, totalCost: 500 });
  d.stockAdjust.push({ id: 'a1', date: '2026-11-02', stockItemId: 's-box', qty: -4, reason: 'Damaged' });
  d.stockAdjust.push({ id: 'a2', date: '2026-11-03', stockItemId: 's-box', qty: 1, reason: 'Recount' });
  const led = Calc.stockLedger(d);
  assert.equal(led.items['s-box'].onHand, 97);
  assert.equal(Calc.packingUsed(led, '2026-11-01', '2026-11-30').total, 15);
});

test('usage rules with more than one piece per plate', () => {
  const d = baseData();
  d.stockItems.push({ id: 's-cover', name: 'Sambar cover' });
  d.usageRules.push({ id: 'r2', menuItemId: 'm-idli', stockItemId: 's-cover', qtyPerUnit: 2 });
  d.stockPurchases.push({ id: 'p1', date: '2026-11-01', stockItemId: 's-cover', qty: 100, totalCost: 100 });
  d.sales.push(sale('2026-11-02', 5));
  const led = Calc.stockLedger(d);
  assert.equal(led.items['s-cover'].onHand, 90);
});

// ------------------------------------------------------------------ sales
test('commission and net on a sales line', () => {
  const t = Calc.saleLine({ qty: 3, price: 49, commissionPct: 30 });
  assert.deepEqual(t, { gross: 147, commission: 44.1, net: 102.9 });
  const offer = Calc.saleLine({ qty: 1, price: 39, commissionPct: 0 });
  assert.deepEqual(offer, { gross: 39, commission: 0, net: 39 });
  const odd = Calc.saleLine({ qty: 1, price: 33.33, commissionPct: 25 });
  assert.equal(odd.commission, 8.33);
  assert.equal(odd.net, 25);
});

test('channel price falls back to shop price', () => {
  const m = { shopPrice: 49, channelPrices: { 'ch-swiggy': 59 } };
  assert.equal(Calc.priceFor(m, 'ch-swiggy'), 59);
  assert.equal(Calc.priceFor(m, 'ch-zomato'), 49);
});

// --------------------------------------------------------------- expenses
test('spread rounding: ₹10,000 over 3 months', () => {
  const s = Calc.spreadMonths(10000, 3, '2026-11');
  assert.deepEqual(s, [
    { month: '2026-11', amount: 3333.33 },
    { month: '2026-12', amount: 3333.33 },
    { month: '2027-01', amount: 3333.34 }
  ]);
});

test('monthly bills are created for every month up to now, and never re-created', () => {
  const t = [{ id: 't1', name: 'Rent', usualAmount: 15000, startMonth: '2026-10', endMonth: '' }];
  let miss = Calc.missingBills(t, [], '2026-12');
  assert.deepEqual(miss.map((b) => b.month), ['2026-10', '2026-11', '2026-12']);
  const have = [{ templateId: 't1', month: '2026-10' }, { templateId: 't1', month: '2026-11', deleted: true }];
  miss = Calc.missingBills(t, have, '2026-12');
  assert.deepEqual(miss.map((b) => b.month), ['2026-12']);
  t[0].endMonth = '2026-10';
  assert.deepEqual(Calc.missingBills(t, [], '2026-12').map((b) => b.month), ['2026-10']);
});

test('monthly profit with all four kinds of expense', () => {
  const d = baseData();
  // Stock: 100 boxes for ₹500 (bulk stock is not an expense until used)
  d.stockPurchases.push({ id: 'p1', date: '2026-11-01', stockItemId: 's-box', qty: 100, totalCost: 500 });
  // Sales: 40 shop plates at ₹49 = 1960; 10 Swiggy plates at ₹49 with 30% = 490 - 147 = 343
  d.sales.push(sale('2026-11-05', 40));
  d.sales.push(sale('2026-11-06', 10, { channelId: 'ch-swiggy', commissionPct: 30 }));
  // Everyday expense
  d.expenses.push({ id: 'e1', kind: 'everyday', date: '2026-11-05', amount: 300, description: 'Vegetables' });
  // Monthly bill
  d.bills.push({ id: 'b1', templateId: 't1', month: '2026-11', amount: 1000, name: 'Rent' });
  // One-time purchase spread over 3 months: ₹10,000 -> 3333.33 this month
  d.expenses.push({ id: 'e2', kind: 'onetime', date: '2026-11-15', amount: 10000, months: 3, description: 'Stove' });
  // Other income
  d.otherIncome.push({ id: 'o1', date: '2026-11-07', amount: 100, description: 'Catering advance' });

  const partners = [{ id: 'u1', name: 'A' }, { id: 'u2', name: 'B' }, { id: 'u3', name: 'C' }, { id: 'u4', name: 'D' }];
  const r = Calc.monthReport(d, '2026-11', partners, 'equal');
  assert.equal(r.sales.gross, 2450);
  assert.equal(r.sales.commission, 147);
  assert.equal(r.sales.net, 2303);
  assert.equal(r.otherTotal, 100);
  assert.equal(r.everydayTotal, 300);
  assert.equal(r.packing.total, 250); // 50 plates x ₹5
  assert.equal(r.billsTotal, 1000);
  assert.equal(r.oneTimeTotal, 3333.33);
  // Since 1.2, Swiggy money is an ESTIMATED payout: 490 - 147 commission - 26.46 GST @18% on that fee = 316.54.
  // Counter 1960 + 316.54 + 100 - 300 - 250 - 1000 - 3333.33 = -2506.79 (a loss)
  assert.equal(r.money.deliveryTotal.net, 316.54);
  assert.equal(r.profit, -2506.79);
  const sum = r.shares.reduce((a, s) => a + Calc.toPaise(s.amount), 0);
  assert.equal(sum, Calc.toPaise(r.profit), 'shares add up to the profit exactly');
  assert.equal(r.closingValue, 250);

  // December gets the second instalment only
  const dec = Calc.monthReport(d, '2026-12', partners, 'equal');
  assert.equal(dec.oneTimeTotal, 3333.33);
  assert.equal(Calc.monthReport(d, '2027-01', partners, 'equal').oneTimeTotal, 3333.34);
});

test("today's earning leaves out monthly bills and one-time purchases", () => {
  const d = baseData();
  d.stockPurchases.push({ id: 'p1', date: '2026-11-01', stockItemId: 's-box', qty: 100, totalCost: 500 });
  d.sales.push(sale('2026-11-05', 10));
  d.expenses.push({ id: 'e1', kind: 'everyday', date: '2026-11-05', amount: 100 });
  d.expenses.push({ id: 'e2', kind: 'onetime', date: '2026-11-05', amount: 5000, months: 1 });
  d.bills.push({ id: 'b1', month: '2026-11', amount: 15000 });
  const r = Calc.dayReport(d, '2026-11-05');
  assert.equal(r.sales.net, 490);
  assert.equal(r.packing.total, 50);
  assert.equal(r.earning, 340);
});

// ----------------------------------------------------------------- partners
test('equal partner split with rounding goes to the last partner', () => {
  const p = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }];
  const s = Calc.partnerShares(100, p, 'equal');
  assert.deepEqual(s.map((x) => x.amount), [33.33, 33.33, 33.34]);
  const four = Calc.partnerShares(1000.01, [...p, { id: 'd', name: 'D' }], 'equal');
  assert.deepEqual(four.map((x) => x.amount), [250, 250, 250, 250.01]);
  const loss = Calc.partnerShares(-100, p, 'equal');
  assert.deepEqual(loss.map((x) => x.amount), [-33.33, -33.33, -33.34]);
});

test('custom partner shares', () => {
  const p = [{ id: 'a', name: 'A', sharePct: 50 }, { id: 'b', name: 'B', sharePct: 30 }, { id: 'c', name: 'C', sharePct: 20 }];
  assert.equal(Calc.sharesValid(p), true);
  const s = Calc.partnerShares(999.99, p, 'custom');
  assert.deepEqual(s.map((x) => x.amount), [500, 300, 199.99]);
  assert.equal(Calc.sharesValid([{ sharePct: 50 }, { sharePct: 40 }]), false);
});

// ---------------------------------------------------------------- formatting
test('Indian money format', () => {
  assert.equal(Calc.formatINR(123456), '₹1,23,456.00');
  assert.equal(Calc.formatINR(12345678.9), '₹1,23,45,678.90');
  assert.equal(Calc.formatINR(999), '₹999.00');
  assert.equal(Calc.formatINR(-1500.5), '-₹1,500.50');
  assert.equal(Calc.formatINR(0.1 + 0.2), '₹0.30');
});

test('dates', () => {
  assert.equal(Calc.formatDate('2026-12-16'), '16-12-2026');
  assert.equal(Calc.formatMonth('2026-12'), 'December 2026');
  assert.equal(Calc.addMonths('2026-11', 3), '2027-02');
  assert.equal(Calc.addMonths('2026-01', -1), '2025-12');
  assert.equal(Calc.daysInMonth('2028-02'), 29);
  // 20:00 UTC on 15 Dec is already 16 Dec in India
  assert.equal(Calc.todayISO(Date.UTC(2026, 11, 15, 20, 0)), '2026-12-16');
});

test('amount in words (Indian system)', () => {
  assert.equal(Calc.amountInWords(39), 'Rupees Thirty Nine Only');
  assert.equal(Calc.amountInWords(0), 'Rupees Zero Only');
  assert.equal(Calc.amountInWords(100), 'Rupees One Hundred Only');
  assert.equal(Calc.amountInWords(1005), 'Rupees One Thousand Five Only');
  assert.equal(Calc.amountInWords(123456), 'Rupees One Lakh Twenty Three Thousand Four Hundred Fifty Six Only');
  assert.equal(Calc.amountInWords(10000000), 'Rupees One Crore Only');
  assert.equal(Calc.amountInWords(250.5), 'Rupees Two Hundred Fifty and Fifty Paise Only');
});

test('receipt totals and numbering', () => {
  const t = Calc.receiptTotals([{ qty: 2, rate: 49 }, { qty: 1, rate: 39 }], 10);
  assert.deepEqual(t, { lineAmounts: [98, 39], subtotal: 137, discount: 10, total: 127, offerType: 'flat', offerValue: 10 });
  assert.equal(Calc.receiptNumber('R', 1), 'R-0001');
  assert.equal(Calc.receiptNumber('R', 12345), 'R-12345');
});

// ------------------------------------------------- packing (Phase 1.1)
function receipt(opts = {}) {
  return Object.assign({ id: 'rc1', number: 'R-0007', date: '2026-12-10', status: 'active', lines: [], packing: null }, opts);
}
function boxesBought(d) {
  d.stockItems.push({ id: 's-3tier', name: '3-tier box', unit: 'pcs' });
  d.stockPurchases.push({ id: 'p1', date: '2026-12-01', stockItemId: 's-box', qty: 100, totalCost: 800 });   // ₹8 each
  d.stockPurchases.push({ id: 'p2', date: '2026-12-01', stockItemId: 's-3tier', qty: 50, totalCost: 550 });  // ₹11 each
  d.receipts = [];
}

test('packing chosen by hand on a receipt is taken from stock at average cost', () => {
  const d = baseData();
  boxesBought(d);
  d.receipts.push(receipt({ packing: [{ stockItemId: 's-3tier', qty: 2 }, { stockItemId: 's-box', qty: 4 }] }));
  const led = Calc.stockLedger(d);
  assert.equal(led.items['s-3tier'].onHand, 48);
  assert.equal(led.items['s-box'].onHand, 96);
  const day = Calc.packingUsed(led, '2026-12-10', '2026-12-10');
  assert.equal(day.total, 54, '2 × ₹11 + 4 × ₹8');
  const three = day.items.find((p) => p.item.id === 's-3tier');
  assert.equal(three.receiptQty, 2);
  assert.equal(three.adjustQty, 0, 'not counted as damaged or wasted');
  assert.deepEqual(three.receiptList, [{ number: 'R-0007', qty: 2 }]);
  // and it is in the day's earning
  const rep = Calc.dayReport(d, '2026-12-10', led);
  assert.equal(rep.packing.total, 54);
  assert.equal(rep.earning, -54);
});

test('no double counting: a hand-packed receipt\'s sales skip the usage rules', () => {
  const d = baseData();
  boxesBought(d);
  // The receipt also recorded 3 Idli plates in sales. The rule says 1 parcel box each (3 boxes),
  // but the person chose 2 three-tier boxes by hand instead.
  d.receipts.push(receipt({ recordSales: true, packing: [{ stockItemId: 's-3tier', qty: 2 }] }));
  d.sales.push(sale('2026-12-10', 3, { receiptId: 'rc1' }));
  // An ordinary Day Sales line still uses the rules.
  d.sales.push(sale('2026-12-10', 5));
  const led = Calc.stockLedger(d);
  assert.equal(led.items['s-box'].onHand, 95, 'only the 5 Day Sales plates used parcel boxes');
  assert.equal(led.items['s-3tier'].onHand, 48);
  const day = Calc.packingUsed(led, '2026-12-10', '2026-12-10');
  assert.equal(day.total, 62, '5 × ₹8 + 2 × ₹11');

  // An older receipt with no packing list (made before this change) still uses the rules.
  const old = baseData();
  boxesBought(old);
  old.receipts.push(receipt({ recordSales: true, packing: null }));
  old.sales.push(sale('2026-12-10', 3, { receiptId: 'rc1' }));
  assert.equal(Calc.stockLedger(old).items['s-box'].onHand, 97);

  // Emptying the packing list by hand means "no packing", not "use the rules".
  const none = baseData();
  boxesBought(none);
  none.receipts.push(receipt({ recordSales: true, packing: [] }));
  none.sales.push(sale('2026-12-10', 3, { receiptId: 'rc1' }));
  assert.equal(Calc.stockLedger(none).items['s-box'].onHand, 100);
});

test('voiding a receipt puts its packing back in stock', () => {
  const d = baseData();
  boxesBought(d);
  d.receipts.push(receipt({ packing: [{ stockItemId: 's-3tier', qty: 2 }] }));
  assert.equal(Calc.stockLedger(d).items['s-3tier'].onHand, 48);
  d.receipts[0].status = 'void';
  const led = Calc.stockLedger(d);
  assert.equal(led.items['s-3tier'].onHand, 50);
  assert.equal(Calc.packingUsed(led, '2026-12-10', '2026-12-10').total, 0);
});

test('extra packing from Day Sales counts as packing used, alongside the rules', () => {
  const d = baseData();
  boxesBought(d);
  d.sales.push(sale('2026-12-10', 5));
  d.stockAdjust.push({ id: 'x1', date: '2026-12-10', stockItemId: 's-3tier', qty: -3, reason: 'Extra packing used', kind: 'packing' });
  d.stockAdjust.push({ id: 'x2', date: '2026-12-10', stockItemId: 's-box', qty: -1, reason: 'Damaged' });
  const led = Calc.stockLedger(d);
  const day = Calc.packingUsed(led, '2026-12-10', '2026-12-10');
  const three = day.items.find((p) => p.item.id === 's-3tier');
  const box = day.items.find((p) => p.item.id === 's-box');
  assert.equal(three.extraQty, 3);
  assert.equal(three.adjustQty, 0);
  assert.equal(box.salesQty, 5);
  assert.equal(box.adjustQty, -1, 'the damaged box is still an adjustment');
  assert.equal(day.total, 33 + 48);
});

test('packing from usage rules fills in a receipt', () => {
  const rules = [
    { id: 'r1', menuItemId: 'm-idli', stockItemId: 's-box', qtyPerUnit: 1 },
    { id: 'r2', menuItemId: 'm-idli', stockItemId: 's-cover', qtyPerUnit: 2 },
    { id: 'r3', menuItemId: 'm-vada', stockItemId: 's-cover', qtyPerUnit: 1 }
  ];
  const out = Calc.packingFromRules([{ menuItemId: 'm-idli', qty: 3 }, { menuItemId: 'm-vada', qty: 2 }, { description: 'Free text', qty: 1 }], rules);
  assert.deepEqual(out, [{ stockItemId: 's-box', qty: 3 }, { stockItemId: 's-cover', qty: 8 }]);
});
