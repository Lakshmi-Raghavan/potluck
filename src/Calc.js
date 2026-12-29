/**
 * Calc.js — every money calculation in PotLuck, in one place.
 *
 * This file is "pure": it never touches Google Sheets or any Google service.
 * That means:
 *   - the same code runs on the server and in the browser (the page receives
 *     its source through calcSource() in Code.js), and
 *   - it can be tested on a laptop with `npm test`.
 *
 * Money is worked out in paise (whole numbers) wherever it is added up, so
 * totals never drift by a paisa because of decimal rounding.
 */
function CalcFactory() {
  'use strict';

  // ---------------------------------------------------------------- numbers
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function toPaise(r) { return Math.round(num(r) * 100); }
  function fromPaise(p) { return (Math.round(p) / 100) || 0; } // never "-0"
  function round2(r) { return fromPaise(toPaise(r)); }
  function sumPaise(list, fn) { return list.reduce(function (a, x) { return a + toPaise(fn(x)); }, 0); }

  /** Split a total (paise) into n parts. Earlier parts are equal, the last takes the remainder. */
  function splitEven(totalPaise, n) {
    n = Math.max(1, Math.floor(n));
    var base = Math.trunc(totalPaise / n);
    var out = [];
    for (var i = 0; i < n - 1; i++) out.push(base);
    out.push(totalPaise - base * (n - 1));
    return out;
  }

  // ------------------------------------------------------------- formatting
  /** Indian digit grouping: 123456.5 -> "1,23,456.50" */
  function groupIndian(intStr) {
    if (intStr.length <= 3) return intStr;
    var last3 = intStr.slice(-3);
    var rest = intStr.slice(0, -3);
    return rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last3;
  }
  function formatINR(amount, opts) {
    opts = opts || {};
    var p = toPaise(amount);
    var neg = p < 0;
    p = Math.abs(p);
    var rupees = Math.floor(p / 100), paise = p % 100;
    var s = groupIndian(String(rupees));
    if (!opts.noDecimals) s += '.' + (paise < 10 ? '0' : '') + paise;
    return (neg ? '-' : '') + (opts.noSymbol ? '' : '₹') + s;
  }
  /** Quantities: whole numbers plainly, otherwise up to 3 decimals. */
  function formatQty(q) {
    q = num(q);
    var r = Math.round(q * 1000) / 1000;
    var parts = String(Math.abs(r)).split('.');
    return (r < 0 ? '-' : '') + groupIndian(parts[0]) + (parts[1] ? '.' + parts[1] : '');
  }
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
    'September', 'October', 'November', 'December'];
  /** "2026-12-16" -> "16-12-2026" */
  function formatDate(iso) {
    if (!iso) return '';
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
    return m ? m[3] + '-' + m[2] + '-' + m[1] : String(iso);
  }
  /** "2026-12" -> "December 2026" */
  function formatMonth(month) {
    var m = /^(\d{4})-(\d{2})/.exec(String(month || ''));
    return m ? MONTHS[Number(m[2]) - 1] + ' ' + m[1] : String(month || '');
  }

  // ------------------------------------------------------------------ dates
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  /** Today's date as YYYY-MM-DD in India time. */
  function todayISO(now) {
    var d = now ? new Date(now) : new Date();
    var ist = new Date(d.getTime() + 330 * 60000); // UTC+5:30, no daylight saving in India
    return ist.getUTCFullYear() + '-' + pad2(ist.getUTCMonth() + 1) + '-' + pad2(ist.getUTCDate());
  }
  function monthOf(iso) { return String(iso || '').slice(0, 7); }
  function addMonths(month, n) {
    var y = Number(month.slice(0, 4)), m = Number(month.slice(5, 7)) - 1 + n;
    y += Math.floor(m / 12);
    m = ((m % 12) + 12) % 12;
    return y + '-' + pad2(m + 1);
  }
  function compareMonths(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
  /** List of months from start to end inclusive (YYYY-MM). */
  function monthsRange(start, end) {
    var out = [];
    if (!start || !end || start > end) return out;
    for (var m = start; m <= end; m = addMonths(m, 1)) out.push(m);
    return out;
  }
  function daysInMonth(month) {
    var y = Number(month.slice(0, 4)), m = Number(month.slice(5, 7));
    return new Date(Date.UTC(y, m, 0)).getUTCDate();
  }
  function addDays(iso, n) {
    var d = new Date(iso + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function isISODate(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')); }
  function isMonth(s) { return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(s || '')); }

  // ------------------------------------------------------------------ sales
  /** Gross, commission and net for one sales line. */
  function saleLine(line) {
    var gross = toPaise(num(line.qty) * num(line.price));
    var commission = Math.round(gross * num(line.commissionPct) / 100);
    return { gross: fromPaise(gross), commission: fromPaise(commission), net: fromPaise(gross - commission) };
  }
  /**
   * Packing a receipt would use by the usage rules: [{stockItemId, qty}].
   * Used to fill in the receipt's "Packing used" section, which can then be changed.
   */
  function packingFromRules(lines, usageRules) {
    var by = {}, order = [];
    (lines || []).forEach(function (l) {
      if (!l || !l.menuItemId) return;
      live(usageRules).forEach(function (r) {
        if (r.menuItemId !== l.menuItemId) return;
        var q = num(l.qty) * num(r.qtyPerUnit);
        if (!q) return;
        if (!(r.stockItemId in by)) { by[r.stockItemId] = 0; order.push(r.stockItemId); }
        by[r.stockItemId] += q;
      });
    });
    return order.map(function (id) { return { stockItemId: id, qty: Math.round(by[id] * 1000) / 1000 }; });
  }

  /** 2.2: the price of one loose piece: the item's own, or the set price shared out (2 pieces for 50 = 25 each). */
  function piecePrice(menuItem, setPrice) {
    if (num(menuItem && menuItem.piecePrice)) return num(menuItem.piecePrice);
    var per = Math.max(1, num(menuItem && menuItem.piecesPerSet) || 1);
    return round2(num(setPrice === undefined ? menuItem && menuItem.shopPrice : setPrice) / per);
  }
  /** How many a sales line counts as sold. The line for an offer on a receipt is money only. */
  function soldQty(line) { return !line.menuItemId && num(line.price) < 0 ? 0 : num(line.qty); }

  var DEFAULT_LOW_SETS = 5;
  /**
   * 2.1: how many sets of an item are left to sell. `pieces` were made, and one set sold uses
   * piecesPerSet of them (idli 3, chapati 2). Pieces that do not fill a set are `spare`.
   * left goes below 0 when more was sold than was made.
   */
  function setsLeft(menuItem, pieces, setsSold) {
    var per = Math.max(1, num(menuItem && menuItem.piecesPerSet) || 1);
    var remaining = num(pieces) - num(setsSold) * per;
    var left = Math.floor(remaining / per + 1e-9);
    var lowAt = num(menuItem && menuItem.lowSets) || DEFAULT_LOW_SETS;
    return { per: per, pieces: num(pieces), made: Math.floor(num(pieces) / per + 1e-9), sold: num(setsSold), left: left,
      spare: Math.max(0, round2(remaining - left * per)), low: left <= lowAt };
  }

  /**
   * 2.3: food taken home: what was made (Today's count) and not sold, day by day. A report of its
   * own: it is never part of sales, profit or loss. The cost is the normal shop price: full sets at the set price, other pieces at the piece price.
   * items: { id, name, per, pieces, sets, loose, value }; days: { date: value }.
   */
  function homeFood(data, from, to) {
    var out = { items: [], total: 0, counted: false, days: {} }, rows = {}, by = {}, menu = {};
    live(data.dayCounts).forEach(function (c) {
      if (c.date < from || c.date > to || !(num(c.pieces) > 0)) return;
      var k = c.date + '|' + c.menuItemId, r = rows[k] = rows[k] || { date: c.date, id: c.menuItemId, pieces: 0, c: c };
      r.pieces += num(c.pieces);
      out.counted = true;
    });
    if (!out.counted) return out;
    (data.menuItems || []).forEach(function (m) { menu[m.id] = m; });
    Object.keys(rows).forEach(function (k) {
      var r = rows[k], m = menu[r.id];
      r.name = m ? m.name : 'Removed item';
      r.per = Math.max(1, num(r.c.perSet) || num(m && m.piecesPerSet) || 1);
      r.set = num(r.c.setPrice) || num(m && m.shopPrice);
      r.piece = num(r.c.piecePrice) || piecePrice({ piecesPerSet: r.per, piecePrice: m && m.piecePrice }, r.set);
    });
    live(data.sales).forEach(function (l) {
      var mi = menu[l.menuItemId], from = mi && mi.countFrom && menu[mi.countFrom] && !menu[mi.countFrom].deleted ? mi : null;
      var r = rows[l.date + '|' + (from ? from.countFrom : l.menuItemId)];
      // 2.5: an item made from another (Podi Idli) uses that item's pieces: its own pieces in a set
      if (r) r.pieces -= num(l.pieces) || num(l.qty) * (from ? Math.max(1, num(from.piecesPerSet) || 1) : r.per);
    });
    var total = 0;
    Object.keys(rows).sort().forEach(function (k) {
      var r = rows[k], left = round2(r.pieces);
      if (!(left > 0)) return;
      var sets = Math.floor(left / r.per + 1e-9), loose = round2(left - sets * r.per);
      var value = toPaise(sets * r.set) + toPaise(loose * r.piece);
      var x = by[r.id];
      if (!x) { x = by[r.id] = { id: r.id, name: r.name, per: r.per, pieces: 0, sets: 0, loose: 0, value: 0 }; out.items.push(x); }
      x.per = Math.max(x.per, r.per); x.pieces = round2(x.pieces + left); x.sets += sets; x.loose = round2(x.loose + loose); x.value += value;
      out.days[r.date] = (out.days[r.date] || 0) + value;
      total += value;
    });
    out.items.forEach(function (x) { x.value = fromPaise(x.value); });
    Object.keys(out.days).forEach(function (d) { out.days[d] = fromPaise(out.days[d]); });
    out.total = fromPaise(total);
    return out;
  }
  /** "4 sets and 1 piece"; just the number for an item sold one by one. */
  function setsAndPieces(sets, loose, per) {
    if (!(per > 1)) return formatQty(num(sets) + num(loose));
    var a = sets || !loose ? formatQty(sets) + (sets === 1 ? ' set' : ' sets') : '';
    return a + (loose ? (a ? ' and ' : '') + formatQty(loose) + (loose === 1 ? ' piece' : ' pieces') : '');
  }

  /** 2.4: how a sales line was paid: 'Cash', 'UPI', 'Both', 'Card', or '' when nobody said. A receipt's lines take its payment mode. */
  function payOf(line, receipt) {
    if (line.receiptId) { var m = receipt && receipt.paymentMode; return m === 'Cash' || m === 'UPI' || m === 'Card' || m === 'Both' ? m : ''; }
    return line.pay === 'Cash' || line.pay === 'UPI' || line.pay === 'Both' ? line.pay : '';
  }
  /**
   * 2.4: how the money came, from what customers paid: cash, GPay (upi), card, through the apps,
   * and what is not split yet. Days with no way of paying can be split by hand (DayMoney).
   * chId: one channel only. days: [{ date, amount (not said, before the split), split, upi, cash, changed }].
   */
  function paySplit(data, from, to, chId) {
    var ch = {}, rc = {}, out = { total: 0, cash: 0, upi: 0, card: 0, apps: 0, open: 0 }, open = {}, openAll = {}, parts = {};
    (data.channels || []).forEach(function (c) { ch[c.id] = c; });
    (data.receipts || []).forEach(function (r) { rc[r.id] = r; });
    moneyLines(data).forEach(function (l) {
      if (l.date < from || l.date > to) return;
      var g = toPaise(saleLine(l).gross), p = payOf(l, rc[l.receiptId]), mine = !chId || l.channelId === chId;
      if (isPlatform(ch[l.channelId])) return;
      if (!p) openAll[l.date] = (openAll[l.date] || 0) + g;
      if (!mine) return;
      out.total += g;
      if (p === 'Cash') out.cash += g;
      else if (p === 'UPI') out.upi += g;
      else if (p === 'Card') out.card += g;
      else if (p === 'Both' && l.receiptId) parts[l.receiptId] = (parts[l.receiptId] || 0) + g; // the whole receipt is split, below
      else if (p === 'Both') { var u = Math.max(0, Math.min(toPaise(line(l)), g)); out.upi += u; out.cash += g - u; }
      else open[l.date] = (open[l.date] || 0) + g;
    });
    function line(l) { return l.upi; }
    Object.keys(parts).forEach(function (id) {
      var u = Math.max(0, Math.min(toPaise(num(rc[id].upiPart)), parts[id]));
      out.upi += u; out.cash += parts[id] - u;
    });
    appMoney(data, from, to).forEach(function (x) {
      if (chId && x.channelId !== chId) return;
      var g = toPaise(x.amount); out.total += g; out.apps += g;
    });
    var dm = {};
    live(data.dayMoney).forEach(function (d) { if (d.date >= from && d.date <= to) dm[d.date] = d; });
    var days = Object.keys(open).concat(Object.keys(dm).filter(function (d) { return !(d in open); })).sort().map(function (d) {
      var amt = open[d] || 0, s = dm[d], x = { date: d, amount: fromPaise(amt), split: false, upi: 0, cash: 0, changed: false };
      // a split is for all of a day's direct sales, so with one channel chosen it applies only when that is all of them
      if (s && amt > 0 && amt === (openAll[d] || 0)) {
        var u = Math.min(Math.max(0, toPaise(s.upi)), amt);
        out.upi += u; out.cash += amt - u;
        x.split = true; x.upi = fromPaise(u); x.cash = fromPaise(amt - u); x.changed = toPaise(s.total) !== amt;
      } else out.open += amt;
      return x;
    });
    Object.keys(out).forEach(function (k) { out[k] = fromPaise(out[k]); });
    out.days = days;
    return out;
  }

  /** Default price of a menu item on a channel. */
  function priceFor(menuItem, channelId) {
    var cp = menuItem && menuItem.channelPrices;
    if (cp && cp[channelId] !== undefined && cp[channelId] !== null && cp[channelId] !== '') return num(cp[channelId]);
    return num(menuItem && menuItem.shopPrice);
  }

  // --------------------------------------------------------------- expenses
  /** One-time purchase spread over N months; the last month takes the rounding remainder. */
  function spreadMonths(amount, months, startMonth) {
    var parts = splitEven(toPaise(amount), Math.max(1, Math.floor(num(months) || 1)));
    return parts.map(function (p, i) { return { month: addMonths(startMonth, i), amount: fromPaise(p) }; });
  }
  /** 2.8: the months a one-time purchase is counted in: from spreadFrom, or from the month it was bought. */
  /** 2.9: months 0 = a deposit that comes back. It is never a cost. */
  function isDeposit(e) { return e.kind === 'onetime' && (e.months === 0 || e.months === '0'); }
  /** 2.11: a purchase marked as an investment is added to the investment of whoever paid. It is never spread and never a cost. */
  function isInvestment(e) { return e.kind === 'onetime' && !!e.invest; }
  function spreadOf(e) { return isDeposit(e) || isInvestment(e) ? [] : spreadMonths(e.amount, e.months, isMonth(e.spreadFrom) ? e.spreadFrom : monthOf(e.date)); }
  /** 2.8: the month the business started: as typed in Business details, or else the month of the first sale. '' = not known. */
  function businessStart(business, sales) {
    var s = business && business.start;
    if (isISODate(s)) return monthOf(s);
    return live(sales).reduce(function (a, l) { return isISODate(l.date) && (!a || monthOf(l.date) < a) ? monthOf(l.date) : a; }, '');
  }
  /**
   * 2.8: the financial year (April to March) a purchase is spread over: { from, months }. In the year the
   * business started it begins in that month: started 1 December = December to March. When the start is not
   * known, it begins in the month of the purchase.
   */
  function yearSpread(date, start) {
    var ref = monthOf(date);
    if (!isMonth(start)) start = ref;
    if (start > ref) ref = start; // bought before the business opened
    var y = Number(ref.slice(0, 4)) - (Number(ref.slice(5)) < 4 ? 1 : 0), from = y + '-04';
    if (start > from) from = start;
    return { from: from, months: monthsRange(from, (y + 1) + '-03').length };
  }
  /*
   * 2.9: how long a purchase is useful, from its name. The first match decides.
   *   deposit: comes back, never a cost.   used: used up, till 31 March.   yearly: 12 months.
   *   machine: 36 months.                  tools: 24 months.              Anything else: till 31 March.
   */
  var LIFE = [
    ['deposit', /deposit|refundable|caution money|\b(rent|shop|house|room|building|lease)\b.*\badvance|advance\b.*\b(rent|shop|house|room|building|lease)\b/],
    ['used', /\b(cover|bag|sticker|label)s?$|\bpaper\b|disposable|recharge|refill|repair|servic|\bleaf|\bleaves/],
    ['yearly', /fssai|licen[cs]e|registration|permit|certificate|insurance|subscription|domain|website|hosting|software|membership/],
    ['machine', /stove|burner|grinder|mixer|mixie|blender|fridge|refrigerat|freezer|oven|microwave|induction|steamer|boiler|cooker|chimney|exhaust|\bfans?\b|\blights?\b|machine|motor|\bpump|purifier|heater|\bscales?\b|weighing|printer|\bphone|\bmobile|laptop|computer|\btablet|camera|cctv|\btv\b|inverter|battery|generator|furniture|\btables?\b|\bchairs?\b|\bracks?\b|\bshel(f|ves)\b|cupboard|trolley|\bcart\b|board\b|vehicle|scooter|\bbike|\bcycle|electrical|wiring|plumbing|carpent|interior|painting|\btiles\b|renovat|gas connection|\bstools?\b|\bbench|decorat|\bdecor\b|curtain|partition|flooring|fittings?\b|\bsofa|\bmirror|\bclock/],
    ['tools', /utensil|vessel|\bplates?\b|spoon|ladle|\bkni(fe|ves)\b|cutter|\bpans?\b|kadh?ai|\bta[wv]a|\bpots?\b|bowl|\btrays?\b|bucket|\bdrums?\b|\btins?\b|steel|stainless|alumini?um|brass|tiffin|casserole|hot ?box|flask|\bmou?lds?\b|strainer|peeler|\bcrates?\b|basket|chopp|lighter/]
  ];
  var LIFE_MONTHS = { yearly: 12, tools: 24, machine: 36 }, SMALL_PURCHASE = 2000;
  /**
   * 2.9: the fitting spread for a one-time purchase: { from, months, group }. Things that last are counted from the
   * month they were bought (or the business started, if later) and run on into the next financial years.
   */
  function fitSpread(e, start) {
    var name = String(e.description || '').trim().toLowerCase(), hit = LIFE.filter(function (l) { return l[1].test(name); })[0];
    var group = hit ? hit[0] : 'other', asset = group === 'deposit' || group === 'tools' || group === 'machine'; // 2.10: it stays in the business
    if (group === 'deposit') return { from: '', months: 0, group: group, asset: asset };
    if ((group === 'tools' || group === 'machine') && num(e.amount) < SMALL_PURCHASE) group = 'small';
    var y = yearSpread(e.date, start), m = LIFE_MONTHS[group];
    if (!m) return { from: y.from, months: y.months, group: group, asset: asset };
    var bought = monthOf(e.date);
    return { from: isMonth(start) && start > bought ? start : bought, months: m, group: group, asset: asset };
  }
  /** 2.8: who paid an entry, and how much each: [{ id, amount }]. */
  function paidParts(r, total) {
    if (r.paidBy === 'split' && Array.isArray(r.paidSplit)) return r.paidSplit.map(function (x) { return { id: x.id, amount: num(x.amount) }; });
    return [{ id: r.paidBy || '', amount: num(total) }];
  }
  /**
   * 2.8: one id for each person who pays. A partner can pay without a login; when a login is linked later
   * (or a partner without one has the same name as a login), old and new entries count as the same person.
   */
  function payerKey(id, partners, users) {
    if (!id || id === 'cash' || id === 'split') return id || '';
    var list = live(partners), p = list.filter(function (x) { return x.id === id; })[0];
    if (p) return p.userId || p.id;
    if (list.some(function (x) { return x.userId === id; })) return id;
    var u = (users || []).filter(function (x) { return x.id === id; })[0];
    var same = u && list.filter(function (x) { return x.active !== false && !x.userId && String(x.name).trim().toLowerCase() === String(u.name).trim().toLowerCase(); })[0];
    return same ? same.id : id;
  }
  /*
   * 2.10: money each partner has put into the business (their capital), in five parts:
   *   cash    money brought in as one amount (the Capital table)
   *   assets  one-time purchases marked as an investment, paid from their own pocket
   *   spread, everyday, bills, packing   other things they paid for
   * invested = cash + assets. expenses = the rest. What the business cash paid is nobody's.
   * This never changes profit: cash brought in is not income, and an investment is not a cost (see spreadOf).
   */
  var PUT_KINDS = ['cash', 'assets', 'spread', 'everyday', 'bills', 'packing'];
  /** Every payment and every amount brought in: [{ table, r, kind, date, total }]. */
  function moneyOut(data) {
    var out = [];
    live(data.capital).forEach(function (r) { out.push({ table: 'Capital', r: r, kind: 'cash', date: r.date, total: num(r.amount) }); });
    live(data.expenses).forEach(function (r) { out.push({ table: 'Expenses', r: r, kind: r.kind !== 'onetime' ? 'everyday' : r.invest ? 'assets' : 'spread', date: r.date, total: num(r.amount) }); });
    live(data.bills).forEach(function (r) { out.push({ table: 'Bills', r: r, kind: 'bills', date: r.month + '-01', total: num(r.amount) }); });
    live(data.stockPurchases).forEach(function (r) { out.push({ table: 'StockPurchases', r: r, kind: 'packing', date: r.date, total: num(r.totalCost) }); });
    return out;
  }
  /** Who put it in, and how much each. */
  function putParts(x) { return x.table === 'Capital' ? [{ id: x.r.partnerId, amount: x.total }] : paidParts(x.r, x.total); }
  /** Up to a date: one row for each partner, then anyone else who paid. Row: { key, partner, cash … packing, invested, expenses, total }. */
  function partnerMoney(data, partners, users, to) {
    var by = {}, order = [];
    function row(k, p) {
      if (!by[k]) { by[k] = { key: k, partner: p || null, paise: {} }; PUT_KINDS.forEach(function (x) { by[k].paise[x] = 0; }); order.push(k); }
      return by[k];
    }
    live(partners).filter(function (p) { return p.active !== false; }).forEach(function (p) { row(p.userId || p.id, p); });
    moneyOut(data).forEach(function (x) {
      if (to && x.date > to) return;
      putParts(x).forEach(function (q) {
        var k = payerKey(q.id, partners, users);
        if (!k || k === 'cash') return;
        row(k, live(partners).filter(function (p) { return p.id === k || p.userId === k; })[0]).paise[x.kind] += toPaise(q.amount);
      });
    });
    return order.map(function (k) {
      var b = by[k], o = { key: k, partner: b.partner }, ex = 0;
      PUT_KINDS.forEach(function (x) { o[x] = fromPaise(b.paise[x]); if (x !== 'cash' && x !== 'assets') ex += b.paise[x]; });
      o.invested = fromPaise(b.paise.cash + b.paise.assets); o.expenses = fromPaise(ex); o.total = fromPaise(b.paise.cash + b.paise.assets + ex);
      return o;
    });
  }
  /**
   * 2.11: what the business's own money (the wallet) paid for, by kind: { dates, all, list }.
   * dates = from..to, all = from the start up to `to`: { assets, spread, everyday, bills, packing, total }. list = the
   * entries in the dates, newest first: [{ table, r, kind, date, amount }].
   */
  function businessCash(data, partners, users, from, to) {
    var kinds = PUT_KINDS.slice(1), a = { total: 0 }, b = { total: 0 }, list = [];
    kinds.forEach(function (k) { a[k] = b[k] = 0; });
    moneyOut(data).forEach(function (x) {
      if (!x.date || x.date > to || x.kind === 'cash') return;
      var paise = cashPart(x, partners, users);
      if (!paise) return;
      b[x.kind] += paise; b.total += paise;
      if (x.date < from) return;
      a[x.kind] += paise; a.total += paise;
      list.push({ table: x.table, r: x.r, kind: x.kind, date: x.date, amount: fromPaise(paise) });
    });
    list.sort(function (p, q) { return p.date < q.date ? 1 : p.date > q.date ? -1 : 0; });
    return { dates: rupees(a), all: rupees(b), list: list };
  }
  function rupees(o) { var out = {}; Object.keys(o).forEach(function (k) { out[k] = fromPaise(o[k]); }); return out; }
  /** The part of a payment (in paise) that came from the business cash. */
  function cashPart(x, partners, users) {
    return putParts(x).reduce(function (n, q) { var k = payerKey(q.id, partners, users); return n + (!k || k === 'cash' ? toPaise(q.amount) : 0); }, 0);
  }
  /**
   * 2.11: the wallet: the business's own money.
   * In:  cash partners brought in, direct sales (on the day of the sale), what the apps paid (on the day it came), other income.
   * Out: every expense, bill, stock purchase and one-time purchase (or the part of a split) paid from the business cash.
   * What a partner pays from their own pocket never touches it.
   * { opening, in: { cash, sales, apps, other, total }, out: { everyday, bills, packing, spread, assets, total }, closing, list }.
   * opening = the balance before `from`; list = every movement in the dates, newest first, with the balance after it:
   * [{ date, kind, amount (minus when it went out), balance, table, r, channelId }].
   */
  function wallet(data, partners, users, from, to) {
    var all = [], byDay = {}, app = {};
    live(data.channels).forEach(function (c) { if (isPlatform(c)) app[c.id] = true; });
    moneyLines(data).forEach(function (l) { if (!app[l.channelId]) byDay[l.date] = (byDay[l.date] || 0) + toPaise(saleLine(l).net); });
    Object.keys(byDay).forEach(function (d) { if (byDay[d]) all.push({ date: d, kind: 'sales', paise: byDay[d] }); });
    appMoney(data, '0000-01-01', to).forEach(function (x) { all.push({ date: x.date, kind: 'apps', paise: toPaise(x.amount), channelId: x.channelId, table: x.entry ? 'Payouts' : 'Receipts', r: x.entry || x.receipt }); });
    live(data.otherIncome).forEach(function (o) { all.push({ date: o.date, kind: 'other', paise: toPaise(o.amount), table: 'OtherIncome', r: o }); });
    moneyOut(data).forEach(function (x) {
      var p = x.kind === 'cash' ? toPaise(x.total) : -cashPart(x, partners, users);
      if (p) all.push({ date: x.date, kind: x.kind, paise: p, table: x.table, r: x.r });
    });
    all = all.filter(function (x) { return x.date && x.date <= to; });
    // within a day money comes in first, then goes out
    all.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      if (a.paise > 0 !== b.paise > 0) return a.paise > 0 ? -1 : 1;
      var x = (a.r && a.r.createdAt) || '', y = (b.r && b.r.createdAt) || '';
      return x < y ? -1 : x > y ? 1 : 0;
    });
    var bal = 0, opening = 0, list = [], got = { cash: 0, sales: 0, apps: 0, other: 0, total: 0 }, used = { everyday: 0, bills: 0, packing: 0, spread: 0, assets: 0, total: 0 };
    all.forEach(function (x) {
      bal += x.paise;
      if (x.date < from) { opening = bal; return; }
      if (x.kind in got) { got[x.kind] += x.paise; got.total += x.paise; } else { used[x.kind] -= x.paise; used.total -= x.paise; }
      list.push({ date: x.date, kind: x.kind, amount: fromPaise(x.paise), balance: fromPaise(bal), table: x.table || '', r: x.r || null, channelId: x.channelId || '' });
    });
    return { opening: fromPaise(opening), in: rupees(got), out: rupees(used), closing: fromPaise(bal), list: list.reverse() };
  }
  /** The partners with `invested` worked out, for sharing profit by investment. */
  function withInvested(data, partners) {
    var by = {};
    partnerMoney(data, partners, data.users).forEach(function (x) { by[x.key] = x.invested; });
    return (partners || []).map(function (p) { return Object.assign({}, p, { invested: round2((by[p.userId || p.id] || 0) + num(p.brought)) }); });
  }
  /** One-time purchase charges that fall in a month. */
  function oneTimeCharges(expenses, month) {
    var out = [];
    live(expenses).forEach(function (e) {
      if (e.kind !== 'onetime' || !isISODate(e.date)) return;
      var sched = spreadOf(e);
      sched.forEach(function (s, i) {
        if (s.month === month) out.push({ expense: e, amount: s.amount, part: i + 1, of: sched.length });
      });
    });
    return out;
  }
  /**
   * Monthly bills that should exist but don't yet: one per template per month
   * from its start month through the current month (or its end month).
   */
  function missingBills(templates, bills, currentMonth) {
    var have = {};
    (bills || []).forEach(function (b) { have[b.templateId + '|' + b.month] = true; }); // deleted ones count: never re-create
    var out = [];
    live(templates).forEach(function (t) {
      if (t.active === false || !isMonth(t.startMonth)) return;
      var end = isMonth(t.endMonth) && t.endMonth < currentMonth ? t.endMonth : currentMonth;
      monthsRange(t.startMonth, end).forEach(function (m) {
        if (!have[t.id + '|' + m]) out.push({ templateId: t.id, name: t.name, month: m, amount: num(t.usualAmount), paidBy: t.paidBy || '' });
      });
    });
    return out;
  }
  /** Bills that fall outside their template's start/end (or whose template is gone). */
  function orphanBills(templates, bills) {
    var byId = {};
    live(templates).forEach(function (t) { byId[t.id] = t; });
    return live(bills).filter(function (b) {
      var t = byId[b.templateId];
      if (!t) return true;
      if (isMonth(t.startMonth) && b.month < t.startMonth) return true;
      if (isMonth(t.endMonth) && b.month > t.endMonth) return true;
      return false;
    });
  }

  // ------------------------------------------------------------------ stock
  function live(list) { return (list || []).filter(function (r) { return r && !r.deleted; }); }

  /*
   * 2.11: how things are sold on a bill. [short name (saved in the Sheet), name, one of it, size, group].
   * size: pieces for counted things, grams, centimetres, millilitres or square feet for measures; 0 = differs (a packet).
   */
  var UNITS = [
    ['pcs', 'Pieces (pcs)', 'piece', 1, 'Counted'], ['pairs', 'Pairs', 'pair', 2, 'Counted'], ['dozen', 'Dozen (12)', 'dozen', 12, 'Counted'], ['score', 'Score (20)', 'score', 20, 'Counted'],
    ['hundred', 'Hundred (100)', 'hundred', 100, 'Counted'], ['gross', 'Gross (144)', 'gross', 144, 'Counted'], ['thousand', 'Thousand (1,000)', 'thousand', 1000, 'Counted'],
    ['kg', 'Kilogram (kg)', 'kg', 1000, 'Weight'], ['g', 'Gram (g)', 'gram', 1, 'Weight'], ['mg', 'Milligram (mg)', 'mg', 0.001, 'Weight'], ['quintal', 'Quintal (100 kg)', 'quintal', 100000, 'Weight'], ['tonne', 'Tonne (1,000 kg)', 'tonne', 1000000, 'Weight'],
    ['lb', 'Pound (lb)', 'pound', 453.59237, 'Weight'], ['oz', 'Ounce (oz)', 'ounce', 28.349523125, 'Weight'],
    ['m', 'Metre (m)', 'metre', 100, 'Length'], ['cm', 'Centimetre (cm)', 'cm', 1, 'Length'], ['mm', 'Millimetre (mm)', 'mm', 0.1, 'Length'], ['inch', 'Inch', 'inch', 2.54, 'Length'], ['ft', 'Foot (ft)', 'foot', 30.48, 'Length'], ['yard', 'Yard', 'yard', 91.44, 'Length'],
    ['litre', 'Litre', 'litre', 1000, 'Liquid'], ['ml', 'Millilitre (ml)', 'ml', 1, 'Liquid'], ['gallon', 'Gallon (US)', 'gallon', 3785.411784, 'Liquid'],
    ['sq ft', 'Square foot', 'sq ft', 1, 'Area'], ['sq m', 'Square metre', 'sq m', 10.7639104167, 'Area'],
    ['packets', 'Packet', 'packet', 0, 'Packs'], ['packages', 'Package', 'package', 0, 'Packs'], ['boxes', 'Box', 'box', 0, 'Packs'], ['cartons', 'Carton', 'carton', 0, 'Packs'], ['cases', 'Case', 'case', 0, 'Packs'], ['bundles', 'Bundle', 'bundle', 0, 'Packs'],
    ['rolls', 'Roll', 'roll', 0, 'Packs'], ['reels', 'Reel', 'reel', 0, 'Packs'], ['sheets', 'Sheet', 'sheet', 0, 'Packs'], ['pages', 'Page', 'page', 0, 'Packs'], ['reams', 'Ream', 'ream', 0, 'Packs'], ['sets', 'Set', 'set', 0, 'Packs'], ['bags', 'Bag', 'bag', 0, 'Packs'], ['sacks', 'Sack', 'sack', 0, 'Packs'],
    ['bottles', 'Bottle', 'bottle', 0, 'Packs'], ['cans', 'Can', 'can', 0, 'Packs'], ['tins', 'Tin', 'tin', 0, 'Packs'], ['jars', 'Jar', 'jar', 0, 'Packs'], ['tubes', 'Tube', 'tube', 0, 'Packs'], ['trays', 'Tray', 'tray', 0, 'Packs'], ['crates', 'Crate', 'crate', 0, 'Packs']
  ];
  var UNIT_WORDS = { pc: 'pcs', nos: 'pcs', no: 'pcs', kgs: 'kg', gm: 'g', gms: 'g', l: 'litre', ltr: 'litre', liter: 'litre', meter: 'm', feet: 'ft', pack: 'packets', packs: 'packets' };
  /** What PotLuck knows about a unit. One it does not know (typed before 2.11) is kept as it is. */
  function unitInfo(u) {
    var t = String(u || 'pcs').trim(), k = t.toLowerCase().replace(/\.$/, '');
    k = UNIT_WORDS[k] || k;
    var x = UNITS.filter(function (y) { return y[0] === k || y[2] === k || y[2] + 's' === k; })[0];
    return x ? { unit: x[0], name: x[1], one: x[2], size: x[3], group: x[4], known: true } : { unit: t, name: t, one: t, size: 0, group: '', known: false };
  }
  /** Bought by weight, packet and so on, but used and counted by the piece? */
  function usesPieces(item) { return !!item && item.useIn === 'pcs' && unitInfo(item.unit).unit !== 'pcs'; }
  /** What the number on hand is counted in. */
  function countUnit(item) { return usesPieces(item) ? 'pcs' : (item && item.unit) || 'pcs'; }
  /** How many of unit b are in one of unit a, or 0 when that cannot be said (a packet in kg). */
  function unitFactor(a, b) {
    var x = unitInfo(a), y = unitInfo(b);
    return x.unit === y.unit ? 1 : x.size && y.size && x.group === y.group ? x.size / y.size : 0;
  }
  /**
   * How much a purchase adds to the stock: { qty, est }. For an item counted in pieces it is the pieces counted by hand.
   * Not counted yet: worked out from another purchase of the same item that was (est), or null when none was.
   */
  function stockQty(p, item, purchases) {
    var unit = p.unit || item.unit || 'pcs', q = num(p.qty);
    if (!usesPieces(item)) return { qty: q * (unitFactor(unit, item.unit || 'pcs') || 1), est: false };
    if (num(p.pieces) > 0) return { qty: num(p.pieces), est: false };
    var f = unitFactor(unit, 'pcs');
    if (f) return { qty: q * f, est: false };
    var best = null;
    live(purchases).forEach(function (x) {
      if (x.stockItemId !== item.id || !(num(x.pieces) > 0) || !(num(x.qty) > 0) || !unitFactor(unit, x.unit || item.unit)) return;
      // the last one counted before this purchase; if none, the first one after it
      var before = x.date <= p.date, was = best && best.date <= p.date;
      if (!best || (before && (!was || x.date >= best.date)) || (!before && !was && x.date < best.date)) best = x;
    });
    return best ? { qty: q * unitFactor(unit, best.unit || item.unit) * num(best.pieces) / num(best.qty), est: true } : null;
  }
  /**
   * 2.11: what one sale of a menu item costs, as far as PotLuck knows: { packs: [{ item, qty, each, cost }], packing, food, missing, on(channel) }.
   * Packing = the usage rules × the average cost of each piece in stock now. food = the cost to make one, typed on the item (0 = not typed).
   * missing = the packing has something with no price yet. on(channel) = { price, fee, left }; an app's own cut is not known.
   */
  function itemMargin(m, data, ledger) {
    ledger = ledger || stockLedger(data);
    var missing = false, sum = 0, packs = [];
    live(data.usageRules).forEach(function (r) {
      var st = ledger.items[r.stockItemId];
      if (r.menuItemId !== m.id || !st) return;
      if (!st.priced) missing = true;
      sum += num(r.qtyPerUnit) * st.lastEach;
      packs.push({ item: st.item, qty: num(r.qtyPerUnit), each: st.lastEach, cost: round2(num(r.qtyPerUnit) * st.lastEach), priced: st.priced });
    });
    var packing = round2(sum), food = num(m.foodCost);
    return {
      packs: packs, packing: packing, food: food, missing: missing,
      on: function (c) {
        var price = priceFor(m, c.id), fee = isPlatform(c) ? 0 : saleLine({ qty: 1, price: price, commissionPct: c.commissionPct }).commission;
        return { price: price, fee: fee, left: fromPaise(toPaise(price) - toPaise(fee) - toPaise(packing) - toPaise(food)) };
      }
    };
  }

  /**
   * Replay the whole stock ledger in date order (weighted average cost).
   * Order within a day: purchases, then packing used, then adjustments.
   * Nothing is stored as a running balance, so backdated edits are always right.
   *
   * Packing used comes from three places:
   *   - sales, through the usage rules ("1 Idli plate uses 1 parcel box"),
   *   - receipts where packing was chosen by hand (receipt.packing). Those
   *     receipts' own sales lines then skip the usage rules, so nothing is
   *     counted twice. A void receipt uses no packing, so voiding puts it back.
   *   - "Packing used today" extras from Day Sales (StockAdjust with kind 'packing').
   *
   * 2.13: an item with byBuy is not counted at all. Its newest purchase is in use; buying it again means the one before
   * is finished, so the whole amount of that one is packing used on the date of the next purchase. Rules, receipts and
   * adjustments do not touch it. state.current = the purchase in use, state.ended = { purchaseId: date it was used up }.
   *
   * Returns { items: {id: state}, usageByDate: {date: {itemId: {qty, cost}}} }
   * where state = { onHand, avgCost, value, belowZero, history: [{date,onHand,value}] }.
   */
  function stockLedger(data) {
    var items = {};
    live(data.stockItems).forEach(function (s) {
      items[s.id] = { item: s, onHand: 0, avgCost: 0, lastEach: 0, value: 0, belowZero: false, everBelowZero: false, priced: false, uncounted: [], history: [], buys: [], current: null, ended: {} };
    });
    var events = [];
    var seq = 0;
    live(data.stockPurchases).forEach(function (p) {
      var st = items[p.stockItemId];
      if (!st || !(num(p.qty) > 0)) return;
      if (st.item.byBuy) { st.buys.push(p); return; }
      var got = stockQty(p, st.item, data.stockPurchases);
      if (!got) { st.uncounted.push(p); return; } // bought by weight, and the pieces are not counted yet
      st.priced = true;
      events.push({ date: p.date, order: 0, seq: seq++, itemId: p.stockItemId, type: 'purchase', qty: got.qty, est: got.est, cost: num(p.totalCost), ref: p });
    });
    var rulesByMenu = {};
    live(data.usageRules).forEach(function (r) {
      if (!items[r.stockItemId]) return;
      (rulesByMenu[r.menuItemId] = rulesByMenu[r.menuItemId] || []).push(r);
    });
    var handPacked = {};
    live(data.receipts).forEach(function (r) {
      if (!Array.isArray(r.packing)) return; // older receipts: the usage rules apply as before
      handPacked[r.id] = true;
      if (r.status === 'void') return;
      r.packing.forEach(function (p) {
        var q = num(p && p.qty);
        if (items[p.stockItemId] && q > 0) events.push({ date: r.date, order: 1, seq: seq++, itemId: p.stockItemId, type: 'usage', source: 'receipt', qty: -q, ref: r });
      });
    });
    live(data.sales).forEach(function (l) {
      if (l.receiptId && handPacked[l.receiptId]) return;
      if (num(l.pieces)) return; // loose pieces take no box by the rules (a third of a box makes no sense)
      (rulesByMenu[l.menuItemId] || []).forEach(function (r) {
        var q = num(l.qty) * num(r.qtyPerUnit);
        if (q) events.push({ date: l.date, order: 1, seq: seq++, itemId: r.stockItemId, type: 'usage', source: 'sales', qty: -q, ref: l });
      });
    });
    live(data.stockAdjust).forEach(function (a) {
      if (!items[a.stockItemId] || !num(a.qty)) return;
      if (a.kind === 'packing') events.push({ date: a.date, order: 1, seq: seq++, itemId: a.stockItemId, type: 'usage', source: 'extra', qty: -Math.abs(num(a.qty)), ref: a });
      else events.push({ date: a.date, order: 2, seq: seq++, itemId: a.stockItemId, type: 'adjust', qty: num(a.qty), ref: a });
    });
    events.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      if (a.order !== b.order) return a.order - b.order;
      var ca = (a.ref && a.ref.createdAt) || '', cb = (b.ref && b.ref.createdAt) || '';
      if (ca !== cb) return ca < cb ? -1 : 1;
      return a.seq - b.seq;
    });

    var usageByDate = {};
    Object.keys(items).forEach(function (id) {
      var st = items[id];
      st.buys.sort(function (a, b) {
        var ca = a.createdAt || '', cb = b.createdAt || '';
        return a.date !== b.date ? (a.date < b.date ? -1 : 1) : ca < cb ? -1 : ca > cb ? 1 : 0;
      });
      st.buys.forEach(function (p) {
        var was = st.current, cost = num(p.totalCost), unit = p.unit || st.item.unit || 'pcs', f = unitFactor(unit, 'pcs');
        if (was) {
          st.ended[was.id] = p.date;
          var d = usageByDate[p.date] = usageByDate[p.date] || {}, u = d[id] = d[id] || newUse();
          u.cost += num(was.totalCost);
          u.finished.push(was);
        }
        st.current = p; st.onHand = num(p.qty); st.value = cost; st.avgCost = cost / st.onHand;
        if (f && cost > 0) { st.lastEach = cost / (st.onHand * f); st.priced = true; }
        var last = st.history[st.history.length - 1];
        if (last && last.date === p.date) st.history.pop();
        st.history.push({ date: p.date, onHand: st.onHand, value: st.value, avgCost: st.avgCost, unit: unit });
      });
    });
    events.forEach(function (ev) {
      var st = items[ev.itemId];
      if (st.item.byBuy) return;
      if (ev.type === 'purchase') {
        if (ev.cost > 0) st.lastEach = ev.cost / ev.qty; // what one costs on the newest bill
        var newQty = st.onHand + ev.qty;
        var newValue = st.value + ev.cost;
        if (newQty > 0) { st.avgCost = newValue / newQty; st.value = newValue; }
        else { st.avgCost = ev.cost / ev.qty; st.value = newQty * st.avgCost; }
        st.onHand = newQty;
      } else {
        // usage (negative) or adjustment (+/-): valued at the current average cost
        var cost = -ev.qty * st.avgCost; // positive when stock goes out
        st.onHand += ev.qty;
        st.value -= cost;
        if (Math.abs(st.onHand) < 1e-9) { st.onHand = 0; st.value = 0; }
        ev.cost = cost;
        var d = usageByDate[ev.date] = usageByDate[ev.date] || {};
        var u = d[ev.itemId] = d[ev.itemId] || newUse();
        u.qty += -ev.qty;
        u.cost += cost;
        if (ev.type === 'usage') {
          u.usedQty += -ev.qty;
          if (ev.source === 'receipt') {
            u.receiptQty += -ev.qty;
            u.receipts[ev.ref.number] = (u.receipts[ev.ref.number] || 0) - ev.qty;
          } else if (ev.source === 'extra') u.extraQty += -ev.qty;
          else u.salesQty += -ev.qty;
        } else u.adjustQty += ev.qty;
      }
      ev.onHand = st.onHand;
      st.belowZero = st.onHand < -1e-9;
      if (st.belowZero) st.everBelowZero = true;
      var last = st.history[st.history.length - 1];
      if (last && last.date === ev.date) { last.onHand = st.onHand; last.value = st.value; }
      else st.history.push({ date: ev.date, onHand: st.onHand, value: st.value, avgCost: st.avgCost });
    });
    return { items: items, usageByDate: usageByDate, events: events };
  }

  function newUse() { return { qty: 0, cost: 0, usedQty: 0, adjustQty: 0, salesQty: 0, receiptQty: 0, extraQty: 0, receipts: {}, finished: [] }; }

  /** Stock position of every item at the end of a date. */
  function stockAt(ledger, date) {
    var out = [];
    Object.keys(ledger.items).forEach(function (id) {
      var st = ledger.items[id];
      var h = null;
      for (var i = st.history.length - 1; i >= 0; i--) if (st.history[i].date <= date) { h = st.history[i]; break; }
      out.push({ item: st.item, onHand: h ? h.onHand : 0, value: h ? h.value : 0, avgCost: h ? h.avgCost : 0, unit: (h && h.unit) || countUnit(st.item) });
    });
    return out;
  }

  /** Packing used between two dates (inclusive), per stock item. */
  function packingUsed(ledger, fromDate, toDate) {
    var per = {};
    Object.keys(ledger.usageByDate).forEach(function (d) {
      if (d < fromDate || d > toDate) return;
      var day = ledger.usageByDate[d];
      Object.keys(day).forEach(function (id) {
        var p = per[id] = per[id] || Object.assign(newUse(), { item: ledger.items[id].item });
        var u = day[id];
        p.qty += u.qty; p.cost += u.cost; p.usedQty += u.usedQty; p.adjustQty += u.adjustQty;
        p.salesQty += u.salesQty; p.receiptQty += u.receiptQty; p.extraQty += u.extraQty;
        p.finished = p.finished.concat(u.finished);
        Object.keys(u.receipts).forEach(function (n) { p.receipts[n] = (p.receipts[n] || 0) + u.receipts[n]; });
      });
    });
    var list = Object.keys(per).map(function (k) {
      var p = per[k]; p.cost = round2(p.cost);
      p.receiptList = Object.keys(p.receipts).sort().map(function (n) { return { number: n, qty: p.receipts[n] }; });
      return p;
    });
    list.sort(function (a, b) { return a.item.name < b.item.name ? -1 : 1; });
    return { items: list, total: fromPaise(list.reduce(function (a, p) { return a + toPaise(p.cost); }, 0)) };
  }

  // ---------------------------------------------------------------- money from apps
  /*
   * 2.9: Swiggy, Zomato and the like: only the amount that reached us, on the date it came. No fees, taxes or
   * estimates. Sales on an app count pieces, stock and packing, but bring no money by themselves.
   */
  /** The amount of one app entry. Statements typed before 2.9 (A to F) count as what reached the bank. */
  function appAmount(p) {
    if (num(p.amount) > 0) return num(p.amount);
    if (num(p.bankAmount) > 0) return num(p.bankAmount);
    return fromPaise(['customerPaid', 'commission', 'paymentCharges', 'complaints', 'gstDeduct', 'tds', 'gst18', 'ads', 'other']
      .reduce(function (a, k) { return a + toPaise(num(p[k])); }, 0));
  }
  function appDate(p) { return isISODate(p.payoutDate) ? p.payoutDate : p.toDate || p.fromDate || ''; }
  /** Every amount from an app between two dates: [{ channelId, date, amount, entry or receipt }]. */
  function appMoney(data, from, to) {
    var out = live(data.payouts).map(function (p) { return { channelId: p.channelId, date: appDate(p), amount: appAmount(p), entry: p }; });
    live(data.receipts).forEach(function (r) { // 2.5 to 2.8: typed on the receipt of one online order
      if (r.paymentMode !== 'App' || r.status === 'void' || !(num(r.received) > 0)) return;
      // a statement from before 2.9 that covered this day already has the order in it
      var had = live(data.payouts).some(function (p) { return p.channelId === r.appChannelId && p.fromDate && r.date >= p.fromDate && r.date <= (p.toDate || p.fromDate); });
      if (!had) out.push({ channelId: r.appChannelId, date: r.date, amount: num(r.received), receipt: r });
    });
    return out.filter(function (x) { return x.date >= from && x.date <= to; });
  }
  /** Sales lines as money: the ones on an app have none (see appMoney). */
  function moneyLines(data) {
    var app = {};
    (data.channels || []).forEach(function (c) { if (isPlatform(c)) app[c.id] = true; });
    return live(data.sales).map(function (l) { return app[l.channelId] && num(l.price) ? Object.assign({}, l, { price: 0 }) : l; });
  }

  /** Number of days from a to b, counting both. */
  function daysBetween(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000) + 1; }

  /**
   * Is this channel a platform (an app with payout statements)? Channels saved before 1.3 have
   * no type: then the shop is direct and every other channel was a delivery app.
   */
  function isPlatform(ch) {
    if (!ch) return false;
    if (ch.kind === 'platform') return true;
    if (ch.kind === 'direct') return false;
    return !ch.isShop;
  }
  /** Money from sales for from..to: direct sales (after any fee of the channel) and what each app paid. */
  function salesMoney(data, from, to) {
    var chans = live(data.channels), app = {}, direct = [];
    chans.forEach(function (c, i) { if (isPlatform(c)) app[c.id] = { channelId: c.id, name: c.name, order: i, plates: 0, paise: 0, entries: 0 }; });
    moneyLines(data).forEach(function (l) {
      if (l.date < from || l.date > to) return;
      if (app[l.channelId]) app[l.channelId].plates += soldQty(l); else direct.push(l);
    });
    appMoney(data, from, to).forEach(function (x) {
      var a = app[x.channelId] = app[x.channelId] || { channelId: x.channelId, name: 'App', order: 999, plates: 0, paise: 0, entries: 0 };
      a.paise += toPaise(x.amount); a.entries++;
    });
    var counter = salesSummary(direct, chans), appPaise = 0;
    var delivery = Object.keys(app).map(function (k) { return app[k]; }).filter(function (a) { return a.plates || a.entries; })
      .sort(function (a, b) { return a.order - b.order; })
      .map(function (a) { appPaise += a.paise; return { channelId: a.channelId, name: a.name, order: a.order, plates: a.plates, entries: a.entries, net: fromPaise(a.paise) }; });
    var counterPlates = counter.channels.reduce(function (a, c) { return a + c.qty; }, 0);
    return {
      counter: counter, counterPlates: counterPlates, delivery: delivery, appsTotal: fromPaise(appPaise),
      plates: counterPlates + delivery.reduce(function (a, c) { return a + c.plates; }, 0),
      money: fromPaise(toPaise(counter.net) + appPaise),
      channels: counter.channels.map(function (c) { return { channelId: c.channelId, name: c.name, order: c.order, qty: c.qty, money: c.net }; })
        .concat(delivery.map(function (d) { return { channelId: d.channelId, name: d.name, order: d.order, qty: d.plates, money: d.net }; }))
        .sort(function (a, b) { return a.order - b.order; })
    };
  }

  // ---------------------------------------------------------------- reports

  function salesSummary(lines, channels) {
    var byCh = {};
    (channels || []).forEach(function (c, i) { byCh[c.id] = { channelId: c.id, name: c.name, order: i, qty: 0, gross: 0, commission: 0, net: 0 }; });
    var gross = 0, comm = 0;
    lines.forEach(function (l) {
      var t = saleLine(l);
      var c = byCh[l.channelId] = byCh[l.channelId] || { channelId: l.channelId, name: l.channelName || 'Other', order: 999, qty: 0, gross: 0, commission: 0, net: 0 };
      c.qty += soldQty(l);
      c.gross += toPaise(t.gross); c.commission += toPaise(t.commission);
      gross += toPaise(t.gross); comm += toPaise(t.commission);
    });
    var list = Object.keys(byCh).map(function (k) {
      var c = byCh[k];
      return { channelId: c.channelId, name: c.name, order: c.order, qty: c.qty, gross: fromPaise(c.gross), commission: fromPaise(c.commission), net: fromPaise(c.gross - c.commission) };
    }).filter(function (c) { return c.qty || c.gross; });
    list.sort(function (a, b) { return a.order - b.order; });
    return { channels: list, gross: fromPaise(gross), commission: fromPaise(comm), net: fromPaise(gross - comm) };
  }

  function itemSummary(lines) {
    var by = {};
    lines.forEach(function (l) {
      var k = l.menuItemId || ('name:' + l.itemName);
      var x = by[k] = by[k] || { name: l.itemName, qty: 0, sets: 0, pieces: 0, net: 0 };
      x.qty += soldQty(l);
      if (num(l.pieces)) x.pieces += num(l.pieces); else x.sets += soldQty(l);
      x.net += toPaise(saleLine(l).net);
    });
    return Object.keys(by).map(function (k) { by[k].net = fromPaise(by[k].net); return by[k]; })
      .sort(function (a, b) { return b.net - a.net; });
  }

  /**
   * Day view.
   * Today's earning = money from sales + other income - everyday expenses - packing used.
   * Money from sales = direct sales + what the apps paid on that day.
   * (Before rent and other monthly costs.)
   */
  function dayReport(data, date, ledger) {
    ledger = ledger || stockLedger(data);
    var lines = moneyLines(data).filter(function (l) { return l.date === date; });
    var sales = salesSummary(lines, live(data.channels));
    var other = live(data.otherIncome).filter(function (o) { return o.date === date; });
    var otherTotal = fromPaise(sumPaise(other, function (o) { return o.amount; }));
    var everyday = live(data.expenses).filter(function (e) { return e.kind === 'everyday' && e.date === date; });
    var everydayTotal = fromPaise(sumPaise(everyday, function (e) { return e.amount; }));
    var packing = packingUsed(ledger, date, date);
    var sm = salesMoney(data, date, date);
    var earning = fromPaise(toPaise(sm.money) + toPaise(otherTotal) - toPaise(everydayTotal) - toPaise(packing.total));
    return {
      date: date, sales: sales, money: sm, plates: sm.plates, salesMoney: sm.money, channelMoney: sm.channels,
      items: itemSummary(lines), otherIncome: other, otherTotal: otherTotal,
      everyday: everyday, everydayTotal: everydayTotal, packing: packing, earning: earning
    };
  }

  /** The part of a month's cost (in paise) that falls between two dates, shared by days. The days of a month add up to it exactly. */
  function monthPart(paise, month, from, to) {
    var n = daysInMonth(month), first = month + '-01', last = month + '-' + pad2(n);
    if (from > last || to < first) return 0;
    var a = from <= first ? 0 : Number(from.slice(8)) - 1, b = to >= last ? n : Number(to.slice(8));
    return Math.round(paise * b / n) - Math.round(paise * a / n);
  }
  /** Bills and one-time purchases between two dates, shared by days: { bills, billsTotal, oneTime, oneTimeTotal }. */
  function monthlyCosts(data, from, to) {
    var m1 = monthOf(from), m2 = monthOf(to), by = {}, billsP = 0, oneP = 0, one = [];
    live(data.bills).forEach(function (b) {
      if (b.month < m1 || b.month > m2) return;
      var p = monthPart(toPaise(b.amount), b.month, from, to), k = b.templateId || b.name;
      by[k] = by[k] || { name: b.name, paise: 0 };
      by[k].paise += p; billsP += p;
    });
    live(data.expenses).forEach(function (e) {
      if (e.kind !== 'onetime' || !isISODate(e.date)) return;
      var sched = spreadOf(e), p = 0, hit = false;
      sched.forEach(function (x) { if (x.month >= m1 && x.month <= m2) { hit = true; p += monthPart(toPaise(x.amount), x.month, from, to); } });
      if (hit) { oneP += p; one.push({ expense: e, amount: fromPaise(p), from: sched[0].month, to: sched[sched.length - 1].month }); }
    });
    return {
      bills: Object.keys(by).map(function (k) { return { name: by[k].name, amount: fromPaise(by[k].paise) }; }).sort(function (a, b) { return b.amount - a.amount; }),
      billsTotal: fromPaise(billsP), oneTime: one.sort(function (a, b) { return b.amount - a.amount; }), oneTimeTotal: fromPaise(oneP)
    };
  }
  /** The totals of any dates: { sales, other, income, everyday, packing, bills, oneTime, spent, profit }. */
  function rangeTotals(data, from, to, ledger) {
    var hit = function (r) { return r.date >= from && r.date <= to; };
    var sm = salesMoney(data, from, to), mc = monthlyCosts(data, from, to), o = {
      sales: sm.money, plates: sm.plates,
      other: fromPaise(sumPaise(live(data.otherIncome).filter(hit), function (x) { return x.amount; })),
      everyday: fromPaise(sumPaise(live(data.expenses).filter(function (e) { return e.kind === 'everyday' && hit(e); }), function (x) { return x.amount; })),
      packing: packingUsed(ledger, from, to).total, bills: mc.billsTotal, oneTime: mc.oneTimeTotal
    };
    o.income = fromPaise(toPaise(o.sales) + toPaise(o.other));
    o.spent = fromPaise(toPaise(o.everyday) + toPaise(o.packing) + toPaise(o.bills) + toPaise(o.oneTime));
    o.profit = fromPaise(toPaise(o.income) - toPaise(o.spent));
    return o;
  }
  /**
   * 2.9: the report for any dates: one day, some days, a month or a year.
   * Profit = money from sales + other income - everyday expenses - packing used - bills - one-time purchases.
   * Bills and one-time purchases belong to a month and are shared by its days, so days add up to weeks and months exactly.
   */
  function rangeReport(data, from, to, partners, shareMode, ledger) {
    ledger = ledger || stockLedger(data);
    var hit = function (r) { return r.date >= from && r.date <= to; };
    var lines = moneyLines(data).filter(hit), other = live(data.otherIncome).filter(hit);
    var t = rangeTotals(data, from, to, ledger), mc = monthlyCosts(data, from, to), sm = salesMoney(data, from, to), ps = paySplit(data, from, to);
    var by = {}, everyday = live(data.expenses).filter(function (e) { return e.kind === 'everyday' && hit(e); });
    everyday.forEach(function (e) {
      var name = String(e.description).trim(), k = name.toLowerCase(), g = by[k] = by[k] || { name: name, count: 0, paise: 0 };
      g.count++; g.paise += toPaise(e.amount);
    });
    var closing = stockAt(ledger, to);
    // how it went, day by day (up to 62 days) or month by month
    var parts = [], byMonth = daysBetween(from, to) > 62;
    if (from !== to) for (var a = from; a <= to;) {
      var b = a;
      if (byMonth) { b = monthOf(a) + '-' + pad2(daysInMonth(monthOf(a))); if (b > to) b = to; }
      var x = rangeTotals(data, a, b, ledger);
      parts.push({ from: a, to: b, income: x.income, spent: x.spent, profit: x.profit });
      a = addDays(b, 1);
    }
    return {
      from: from, to: to, totals: t, money: sm, pay: ps, items: itemSummary(lines), otherIncome: other, everyday: everyday,
      everydayGroups: Object.keys(by).map(function (k) { return { name: by[k].name, count: by[k].count, amount: fromPaise(by[k].paise) }; }).sort(function (p, q) { return q.amount - p.amount; }),
      packing: packingUsed(ledger, from, to), bills: mc.bills, oneTime: mc.oneTime, profit: t.profit,
      beforeMonthly: fromPaise(toPaise(t.profit) + toPaise(t.bills) + toPaise(t.oneTime)),
      shares: partnerShares(t.profit, shareMode === 'invested' ? withInvested(data, partners) : partners || [], shareMode), parts: parts, byMonth: byMonth,
      invested: investedSoFar(data, to), closingStock: closing, closingValue: fromPaise(closing.reduce(function (n, s) { return n + toPaise(s.value); }, 0))
    };
  }
  /** One-time purchases up to a date: all that was put in, what was counted as a cost so far, what is still to be counted, and apart from
   *  these the investments and deposits, which are never a cost. */
  function investedSoFar(data, date) {
    var put = 0, used = 0, dep = 0, assets = 0;
    live(data.expenses).forEach(function (e) {
      if (e.kind !== 'onetime' || !isISODate(e.date) || e.date > date) return;
      if (isDeposit(e)) { dep += toPaise(e.amount); return; }
      if (isInvestment(e)) { assets += toPaise(e.amount); return; }
      put += toPaise(e.amount);
      spreadOf(e).forEach(function (x) { used += monthPart(toPaise(x.amount), x.month, '0000-01-01', date); });
    });
    return { put: fromPaise(put), used: fromPaise(used), left: fromPaise(put - used), deposits: fromPaise(dep), assets: fromPaise(assets) };
  }
  /** A whole month (see rangeReport). */
  function monthReport(data, month, partners, shareMode, ledger) {
    return Object.assign(rangeReport(data, month + '-01', month + '-' + pad2(daysInMonth(month)), partners, shareMode, ledger), { month: month });
  }

  /**
   * Split profit (or loss) between partners.
   *   'equal':    equal parts.
   *   'custom':   each partner's sharePct (they add up to 100).
   *   'invested': by the amount each partner put in (shown as %). If nobody has
   *               an amount yet, equal parts.
   * Any rounding remainder (leftover paise) goes to the last partner, so the
   * shares always add up to the profit exactly.
   * Each share: { partnerId, userId (the linked login, if any), name, pct, amount }.
   */
  function partnerShares(profit, partners, shareMode) {
    var list = (partners || []).filter(function (p) { return p && p.active !== false && p.isPartner !== false && !p.deleted; });
    if (!list.length) return [];
    var total = toPaise(profit);
    var weights = null;
    if (shareMode === 'custom') weights = list.map(function (p) { return toPaise(p.sharePct); });
    if (shareMode === 'invested') {
      weights = list.map(function (p) { return Math.max(0, toPaise(p.invested)); });
      if (!weights.some(function (w) { return w > 0; })) weights = null;
    }
    var amounts, pcts;
    if (!weights) {
      amounts = splitEven(total, list.length);
      pcts = list.map(function () { return round2(100 / list.length); });
    } else {
      var sum = weights.reduce(function (a, w) { return a + w; }, 0) || 1;
      var used = 0;
      amounts = weights.map(function (w, i) {
        if (i === list.length - 1) return total - used;
        var a = Math.round(total * w / sum); used += a; return a;
      });
      pcts = weights.map(function (w) { return round2(100 * w / sum); });
    }
    return list.map(function (p, i) {
      return {
        partnerId: p.id, userId: p.userId !== undefined ? (p.userId || '') : p.id, name: p.name,
        pct: pcts[i], amount: fromPaise(amounts[i])
      };
    });
  }

  /** What is still to share out (in %) when typing custom shares: 100 minus the total so far. */
  function sharesLeft(partners) {
    var t = (partners || []).reduce(function (a, p) { return a + toPaise(p.sharePct); }, 0);
    return fromPaise(10000 - t);
  }

  /** Check custom shares add up to 100. */
  function sharesValid(partners) {
    var t = (partners || []).reduce(function (a, p) { return a + toPaise(p.sharePct); }, 0);
    return t === 10000;
  }

  // --------------------------------------------------------------- receipts
  /**
   * Receipt totals. `offer` is {type: 'flat' | 'percent', value} (from 1.3), or a plain number:
   * the ₹ discount of receipts made before 1.3.
   *   flat:    takes off `value` rupees.
   *   percent: takes off value% of the subtotal, rounded to the nearest paisa (0 to 100%).
   * Never more than the subtotal, so the total never goes below ₹0.
   */
  /**
   * Cash change (2.0). received: what the customer handed over (rupees).
   * Worked out in paise, so ₹100 for ₹48.99 is exactly ₹51.01 change.
   * { received, change, short, exact }: change when they gave more, short when they gave less.
   */
  function cashChange(total, received) {
    var t = toPaise(total), r = toPaise(received);
    if (isNaN(r) || r < 0) return null;
    var d = r - t;
    return { received: fromPaise(r), change: fromPaise(Math.max(d, 0)), short: fromPaise(Math.max(-d, 0)), exact: d === 0 };
  }

  function receiptTotals(lines, offer) {
    var sub = 0;
    var out = (lines || []).map(function (l) {
      var amt = toPaise(num(l.qty) * num(l.rate));
      sub += amt;
      return { amount: fromPaise(amt) };
    });
    var o = normalOffer(offer);
    var off = o.type === 'percent' ? Math.round(sub * o.value / 100) : toPaise(o.value);
    off = Math.min(Math.max(off, 0), sub);
    return {
      lineAmounts: out.map(function (x) { return x.amount; }), subtotal: fromPaise(sub), discount: fromPaise(off), total: fromPaise(sub - off),
      offerType: o.type, offerValue: o.value
    };
  }
  function normalOffer(offer) {
    var type = offer && typeof offer === 'object' && offer.type === 'percent' ? 'percent' : 'flat';
    var value = num(offer && typeof offer === 'object' ? offer.value : offer);
    if (!(value > 0)) value = 0;
    if (type === 'percent') value = Math.min(value, 100);
    return { type: type, value: Math.round(value * 100) / 100 };
  }
  /**
   * The offer line's words: "Offer at flat ₹10", "Offer at 10% off". The label is editable
   * ("Offer at" when empty). Receipts made before 1.3 say "Discount".
   */
  function offerText(label, type, value) {
    label = String(label === null || label === undefined ? '' : label).trim() || 'Offer at';
    var v = num(value);
    if (type === 'percent') return label + ' ' + formatQty(v) + '% off';
    return label + ' flat ' + formatINR(v, { noDecimals: toPaise(v) % 100 === 0 });
  }
  function receiptNumber(prefix, seq) {
    var s = String(seq);
    while (s.length < 4) s = '0' + s;
    return (prefix ? String(prefix) + '-' : '') + s;
  }

  /** Amount in words, Indian system. 39 -> "Rupees Thirty Nine Only" */
  var ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
    'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  var TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  function below100(n) { return n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : ''); }
  function below1000(n) {
    var h = Math.floor(n / 100), r = n % 100;
    return (h ? ONES[h] + ' Hundred' + (r ? ' ' : '') : '') + (r ? below100(r) : '');
  }
  function intWords(n) {
    if (n === 0) return 'Zero';
    var parts = [];
    var crore = Math.floor(n / 10000000); n %= 10000000;
    var lakh = Math.floor(n / 100000); n %= 100000;
    var thousand = Math.floor(n / 1000); n %= 1000;
    if (crore) parts.push(intWords(crore) + ' Crore');
    if (lakh) parts.push(below100(lakh) + ' Lakh');
    if (thousand) parts.push(below100(thousand) + ' Thousand');
    if (n) parts.push(below1000(n));
    return parts.join(' ');
  }
  function amountInWords(amount) {
    var p = Math.abs(toPaise(amount));
    var rupees = Math.floor(p / 100), paise = p % 100;
    var s = 'Rupees ' + intWords(rupees);
    if (paise) s += ' and ' + below100(paise) + ' Paise';
    return (toPaise(amount) < 0 ? 'Minus ' : '') + s + ' Only';
  }

  return {
    num: num, toPaise: toPaise, fromPaise: fromPaise, round2: round2, splitEven: splitEven,
    formatINR: formatINR, formatQty: formatQty, formatDate: formatDate, formatMonth: formatMonth, MONTHS: MONTHS,
    todayISO: todayISO, monthOf: monthOf, addMonths: addMonths, compareMonths: compareMonths, monthsRange: monthsRange,
    daysInMonth: daysInMonth, addDays: addDays, isISODate: isISODate, isMonth: isMonth,
    saleLine: saleLine, priceFor: priceFor, setsLeft: setsLeft, piecePrice: piecePrice, homeFood: homeFood, spreadOf: spreadOf, businessStart: businessStart, yearSpread: yearSpread, paidParts: paidParts, payerKey: payerKey, payOf: payOf, paySplit: paySplit, setsAndPieces: setsAndPieces, soldQty: soldQty, DEFAULT_LOW_SETS: DEFAULT_LOW_SETS, packingFromRules: packingFromRules, spreadMonths: spreadMonths, oneTimeCharges: oneTimeCharges,
    missingBills: missingBills, orphanBills: orphanBills, live: live,
    stockLedger: stockLedger, stockAt: stockAt, packingUsed: packingUsed,
    salesSummary: salesSummary, dayReport: dayReport,
    appAmount: appAmount, appDate: appDate, appMoney: appMoney, moneyLines: moneyLines, moneyOut: moneyOut, putParts: putParts, partnerMoney: partnerMoney, businessCash: businessCash, wallet: wallet, UNITS: UNITS, unitInfo: unitInfo, usesPieces: usesPieces, countUnit: countUnit, unitFactor: unitFactor, stockQty: stockQty, itemMargin: itemMargin, withInvested: withInvested, PUT_KINDS: PUT_KINDS, isDeposit: isDeposit, isInvestment: isInvestment, fitSpread: fitSpread, rangeReport: rangeReport, rangeTotals: rangeTotals,
    salesMoney: salesMoney, daysBetween: daysBetween, monthReport: monthReport,
    partnerShares: partnerShares, sharesValid: sharesValid, sharesLeft: sharesLeft,
    isPlatform: isPlatform, receiptTotals: receiptTotals, cashChange: cashChange, offerText: offerText, receiptNumber: receiptNumber, amountInWords: amountInWords
  };
}

// Server side (Apps Script): a ready-made instance.
var Calc = CalcFactory();
// Node (unit tests): export it.
if (typeof module !== 'undefined' && module.exports) module.exports = Calc;
