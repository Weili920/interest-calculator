// Checks the math section of src/ui.html against closed-form formulas.  Run: node tests/math.test.js
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui.html'), 'utf8');
const code = html.split('// ---------- math (pure: no DOM) ----------')[1].split('// ---------- page ----------')[0];
const M = new Function(code + '; return { savings, payout, deposit, premium, monthsToReach, loan, maxLoan, firstTrue,'
  + ' effectiveRate, group, niceScale, sum, toward, leastAmount, leastRate, splitCount, incomeTax, earlyClose, apr,'
  + ' drawdown, maxDraw, checkRules, BUILTIN_RULES };')();

// The tests use fixed rules (those of 2026), not whatever rules.json says now.
const NHI = { rate: 0.0211, from: 20000, cap: 1e7 }, TAX_FREE = 270000, EARLY = 0.8;
const prem = x => M.premium(x, NHI);

let fails = 0;
const near = (name, got, want, tol = 0.01) => {
  const ok = Math.abs(got - want) <= tol;
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: got ${got.toFixed(4)} want ${want.toFixed(4)}`);
};
const is = (name, cond) => { if (!cond) fails++; console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}`); };
const end = rows => rows[rows.length - 1];

// ---- savings ----
const r = 0.017, i = r / 12;
near('lump sum, monthly compounding, 10y', end(M.savings(1e6, 0, r, 120, 'month')).value, 1e6 * (1 + i) ** 120);
near('lump sum, yearly compounding, 10y', end(M.savings(1e6, 0, r, 120, 'year')).value, 1e6 * (1 + r) ** 10);
near('lump sum, quarterly compounding, 18m', end(M.savings(1e6, 0, r, 18, 'quarter')).value, 1e6 * (1 + r / 4) ** 6);
near('lump sum, daily compounding, 10y', end(M.savings(1e6, 0, r, 120, 'day')).value, 1e6 * (1 + r / 365) ** 3650);
near('lump sum, hourly compounding, 10y', end(M.savings(1e6, 0, r, 120, 'hour')).value, 1e6 * (1 + r / 8760) ** 87600);
near('lump sum, simple, 10y', end(M.savings(1e6, 0, r, 120, 'simple')).value, 1e6 * (1 + r * 10));
// 零存整付 (annuity due): C(1+i)((1+i)^n - 1)/i
near('monthly deposits, monthly compounding, 12m', end(M.savings(0, 10000, r, 12, 'month')).value,
     10000 * (1 + i) * ((1 + i) ** 12 - 1) / i);
near('monthly deposits, monthly compounding, 10y', end(M.savings(0, 10000, r, 120, 'month')).value,
     10000 * (1 + i) * ((1 + i) ** 120 - 1) / i);
// simple with deposits: deposit k (k = 1..n, at the start of month k) earns (n - k + 1) months
let simple = 0;
for (let k = 1; k <= 24; k++) simple += 5000 * (1 + i * (24 - k + 1));
near('monthly deposits, simple, 24m', end(M.savings(0, 5000, r, 24, 'simple')).value, simple);
const sv = M.savings(1e6, 10000, r, 120, 'month');
near('paid adds up', end(sv).paid, 1e6 + 10000 * 120);
near('interest column sums to total interest', M.sum(sv, 'interest'), end(sv).value - end(sv).paid, 1e-6);
near('zero rate keeps the money', end(M.savings(1e6, 1000, 0, 60, 'month')).value, 1e6 + 60000);
near('effective rate, monthly', M.effectiveRate(r, 'month'), (1 + i) ** 12 - 1, 1e-12);
near('effective rate, hourly', M.effectiveRate(r, 'hour'), (1 + r / 8760) ** 8760 - 1, 1e-12);
near('effective rate, yearly and simple', M.effectiveRate(r, 'year') + M.effectiveRate(r, 'simple'), 2 * r, 1e-12);

// ---- loan ----
const A = 1e7, lr = 0.022 / 12, n = 360;
const eq = M.loan(A, 0.022, n, 0, 'equal');
const pay = Math.round(A * lr * (1 + lr) ** n / ((1 + lr) ** n - 1));
near('equal: first payment', eq[0].payment, pay, 0);
is('equal: same payment until the last', eq.slice(0, -1).every(x => x.payment === pay));
near('equal: last payment within a few 元', end(eq).payment, pay, 50);
near('equal: principal repaid', M.sum(eq, 'principal'), A, 0);
near('equal: ends at 0', end(eq).balance, 0, 0);
near('equal: first interest', eq[0].interest, Math.round(A * lr), 0);
console.log(`     equal: pay ${pay}, total interest ${M.sum(eq, 'interest')}, last ${end(eq).payment}`);

const pr = M.loan(A, 0.022, n, 0, 'principal');
near('principal: first payment', pr[0].payment, Math.round(A / n) + Math.round(A * lr), 0);
is('principal: payments never rise', pr.every((x, k) => k === 0 || x.payment <= pr[k - 1].payment));
near('principal: repaid', M.sum(pr, 'principal'), A, 0);
near('principal: ends at 0', end(pr).balance, 0, 0);
near('principal: total interest (closed form, ±rounding)', M.sum(pr, 'interest'), A * lr * (n + 1) / 2, 400);

const gr = M.loan(A, 0.022, n, 24, 'equal');
is('grace: first 24 months interest only', gr.slice(0, 24).every(x => x.principal === 0 && x.payment === Math.round(A * lr)));
near('grace: payment after grace', gr[24].payment,
     Math.round(A * lr * (1 + lr) ** 336 / ((1 + lr) ** 336 - 1)), 0);
near('grace: ends at 0', end(gr).balance, 0, 0);

const z = M.loan(1200000, 0, 120, 0, 'equal');
is('zero rate: 10,000 a month, no interest', z.every(x => x.payment === 10000 && x.interest === 0));

// rate changes: from month 25 the payment is worked out again from the balance over the 336 left
const tiers = [{ from: 1, rate: 0.02 }, { from: 25, rate: 0.025 }];
const tr = M.loan(A, tiers, n, 0, 'equal'), r1 = 0.02 / 12, r2 = 0.025 / 12;
const pay1 = Math.round(A * r1 / (1 - (1 + r1) ** -n));
is('tiers: first 24 months at the first rate', tr.slice(0, 24).every(x => x.payment === pay1));
near('tiers: month 25 interest at the new rate', tr[24].interest, Math.round(tr[23].balance * r2), 0);
near('tiers: payment from month 25', tr[24].payment, Math.round(tr[23].balance * r2 / (1 - (1 + r2) ** -336)), 0);
near('tiers: 360 months, ends at 0', tr.length + end(tr).balance, 360, 0);
const trp = M.loan(A, tiers, n, 0, 'principal');
near('tiers, principal: same principal before and after', trp[30].principal, trp[3].principal, 1);
near('tiers, principal: month 25 interest at the new rate', trp[24].interest, Math.round(trp[23].balance * r2), 0);

// prepayments: 100 萬 after month 60
const pre = [{ at: 60, amount: 1e6 }];
const sh = M.loan(A, 0.022, n, 0, 'equal', pre, 'shorten');
is('shorten: payment unchanged until the last', sh.slice(0, -1).every(x => x.payment === pay));
is(`shorten: ends sooner (${sh.length} months)`, sh.length < n && sh.length > 300);
near('shorten: principal + prepayment repay the loan', M.sum(sh, 'principal') + M.sum(sh, 'extra'), A, 0);
near('shorten: ends at 0', end(sh).balance, 0, 0);
is('shorten: less interest', M.sum(sh, 'interest') < M.sum(eq, 'interest'));
near('shorten: last payment at most one payment', Math.min(end(sh).payment, pay), end(sh).payment, 0);
const lo = M.loan(A, 0.022, n, 0, 'equal', pre, 'lower');
near('lower: still 360 months', lo.length, n, 0);
near('lower: payment from month 61', lo[60].payment, Math.round(lo[59].balance * lr / (1 - (1 + lr) ** -300)), 0);
is('lower: payment drops', lo[60].payment < pay);
near('lower: ends at 0', end(lo).balance, 0, 0);
const shp = M.loan(A, 0.022, n, 0, 'principal', pre, 'shorten');
is('shorten, principal: same principal part after', shp[61].principal === shp[10].principal);
near('shorten, principal: repaid', M.sum(shp, 'principal') + M.sum(shp, 'extra'), A, 0);
const off = M.loan(A, 0.022, n, 0, 'equal', [{ at: 12, amount: 2e7 }]);
near('prepaying more than is owed pays it off that month', off.length, 12, 0);
near('  and only what was owed', M.sum(off, 'principal') + M.sum(off, 'extra'), A, 0);
const gp = M.loan(A, 0.022, n, 24, 'equal', [{ at: 12, amount: 1e6 }], 'shorten');
near('prepaying in the grace period lowers the payment after it', gp[24].payment,
     Math.round(9e6 * lr / (1 - (1 + lr) ** -336)), 0);

// 總費用年百分率
near('apr: no fees is the loan rate', M.apr(A, 0, eq), 0.022, 2e-6);
const fee = 30000, aprF = M.apr(A, fee, eq);
let pv = 0;
eq.forEach((x, k) => { pv += x.payment / (1 + aprF / 12) ** (k + 1); });
near('apr: with fees, the payments are worth the amount less the fees', pv, A - fee, 1);
is(`apr: fees raise it (${(aprF * 100).toFixed(3)}%)`, aprF > 0.022);
near('apr: prepayments count as payments', M.apr(A, 0, sh), 0.022, 2e-6);

// the most that can be borrowed
const most = M.maxLoan(30000, 0.022, n, 0, 'equal');
const regular = rows => rows.slice(0, -1);  // the last month only clears the rounding
is(`maxLoan(30,000/month) = ${most}: fits`, regular(M.loan(most, 0.022, n, 0, 'equal')).every(x => x.payment <= 30000));
is('  one more 元 does not', regular(M.loan(most + 1, 0.022, n, 0, 'equal')).some(x => x.payment > 30000));
near('  close to the closed form', most, 30000 * (1 - (1 + lr) ** -n) / lr, 300);
const mostP = M.maxLoan(30000, 0.022, n, 0, 'principal');
is(`maxLoan, principal (${mostP}): the first payment is the most`, M.loan(mostP, 0.022, n, 0, 'principal')[0].payment <= 30000
   && M.loan(mostP + 1, 0.022, n, 0, 'principal')[0].payment > 30000);
is('firstTrue: smallest x with x*x >= 50 is 8', M.firstTrue(0, 100, x => x * x >= 50) === 8);
is('firstTrue: none -> hi + 1', M.firstTrue(0, 10, () => false) === 11);

// ---- 存本取息, premium, what a saver gets ----
const po = M.payout(5e6, 0.017, 24);
is('payout: interest each month rounded to 元', po.every(x => x.interest === Math.round(5e6 * 0.017 / 12)));
near('payout: value is principal + interest so far', end(po).value, 5e6 + 24 * Math.round(5e6 * 0.017 / 12), 0);
is('premium: none under 2 萬', prem(19999) === 0);
is('premium: 2.11% from 2 萬', prem(20000) === 422);
is('premium: on at most 1,000 萬', prem(2e7) === 211000);
is('premium: none without the rule', M.premium(5e6, null) === 0);
const base = { principal: 1e6, monthly: 0, rate: r, months: 120, mode: 'month' };
const lump = M.deposit({ ...base, kind: 'lump', nhi: NHI }), gross = 1e6 * (1 + i) ** 120 - 1e6;
near('deposit, lump: premium on the interest at maturity', lump.cut, prem(Math.round(gross)), 0);
near('deposit, lump: value after the premium', lump.value, 1e6 + gross - lump.cut);
const reg = M.deposit({ ...base, kind: 'regular', monthly: 10000, nhi: null });
near('deposit, regular: no premium when off', reg.value, end(M.savings(1e6, 10000, r, 120, 'month')).value);
const big = M.deposit({ kind: 'payout', principal: 2e7, rate: 0.017, months: 12, nhi: NHI });
near('deposit, payout: premium on each monthly payment', big.each, 28333 - prem(28333), 0);
const reach = M.monthsToReach({ ...base, kind: 'lump', nhi: null }, 1.2e6);
near('monthsToReach: first month at 1.2 x', reach, Math.ceil(Math.log(1.2) / Math.log(1 + i)), 0);
is('monthsToReach: null when out of reach', M.monthsToReach({ ...base, rate: 0, kind: 'lump' }, 2e6) === null);
const lump1 = { kind: 'lump', principal: 1e6, monthly: 0, rate: r, months: 12, mode: 'month', nhi: NHI };
near('monthsToReach, interest: first month with 2 萬 after the premium', M.monthsToReach(lump1, 20000, 'interest'),
     Math.ceil(Math.log(1 + 20000 / 1e6 / (1 - 0.0211)) / Math.log(1 + i)), 0);

// ---- reaching a target ----
const viaP = goal => p => M.toward({ ...lump1, principal: p }, goal);
near('toward, interest: interest after the premium', viaP('interest')(2e6)[1],
     2e6 * ((1 + i) ** 12 - 1) - prem(Math.round(2e6 * ((1 + i) ** 12 - 1))));
near('toward, value: principal + interest before the premium', viaP('value')(1e6)[0], 1e6 * (1 + i) ** 12);
const least = (name, target, f, hi = 1e12) => {
  const x = M.leastAmount(target, hi, f);
  is(`${name}: ${x} reaches ${target}, ${x - 1} does not`, f(x)[1] >= target && f(x - 1)[1] < target);
  return x;
};
least('leastAmount, interest 17,000 (no premium)', 17000, viaP('interest'));
const below = least('leastAmount, interest 19,900 (just under the premium)', 19900, viaP('interest'));
is('  and stays under 2 萬, where no premium is taken', viaP('interest')(below)[0] < 20000);
const past = least('leastAmount, interest 20,000 (past the premium)', 20000, viaP('interest'));
near('  needs about 20,000 / (1 - 2.11%) before the premium', viaP('interest')(past)[0], 20000 / (1 - 0.0211), 1);
least('leastAmount, value 1,050,000', 1050000, viaP('value'), 1050000);
least('leastAmount, regular: monthly deposit for 50 萬 of interest',
      500000, c => M.toward({ ...base, kind: 'regular', monthly: c, nhi: NHI }, 'interest'));
least('leastAmount, payout: 3 萬 a month', 30000,
      p => M.toward({ kind: 'payout', principal: p, rate: r, months: 12, nhi: NHI }, 'payout'));
is('leastAmount: hi + 1 when out of reach', M.leastAmount(1, 100, () => [0, 0]) === 101);
const viaR = rr => M.toward({ ...lump1, rate: rr, nhi: null }, 'interest');
const need = M.leastRate(20000, viaR);
near('leastRate: 2 萬 on 100 萬 in a year, monthly compounding', need, 12 * (1.02 ** (1 / 12) - 1), 1e-5);
is('  rounded up to 0.001 個百分點, and reaches it', Math.abs(need * 1e5 - Math.round(need * 1e5)) < 1e-6 && viaR(need)[1] >= 20000);
is('leastRate: 0 when no interest is needed', M.leastRate(5e5, rr => M.toward({ ...lump1, rate: rr }, 'value')) === 0);
is('leastRate: null past 100%', M.leastRate(5e6, viaR) === null);
const viaRp = rr => M.toward({ ...lump1, rate: rr }, 'interest');
const needP = M.leastRate(20000, viaRp);
is(`leastRate past the premium (${needP}): reaches 2 萬 after it`, viaRp(needP)[1] >= 20000 && viaRp(needP - 2e-5)[1] < 20000);

// ---- splitting to stay under the premium ----
const splitIn = (name, o) => {
  const goal = o.kind === 'payout' ? 'payout' : 'interest', k = M.splitCount(o);
  const gross = kk => Math.round(M.toward({ ...o, principal: o.principal / kk, monthly: o.monthly / kk }, goal)[0]);
  is(`splitCount, ${name}: ${k} (${gross(k)} each, ${k > 1 ? gross(k - 1) : '-'} with one fewer)`,
     gross(k) < 20000 && (k === 1 || gross(k - 1) >= 20000));
};
splitIn('lump 100 萬, 10 years', { ...base, kind: 'lump', nhi: NHI });
splitIn('lump 100 萬, 1 year (under 2 萬 already)', { ...lump1 });
splitIn('regular 100 萬 + 1 萬 a month, 10 years', { ...base, kind: 'regular', monthly: 10000, nhi: NHI });
splitIn('payout 2,000 萬', { kind: 'payout', principal: 2e7, monthly: 0, rate: 0.017, months: 12, nhi: NHI });

// ---- income tax ----
const lumpBig = M.deposit({ ...base, kind: 'lump', principal: 5e6, nhi: NHI });
near('incomeTax, lump: interest past 27 萬 at maturity, 12%', M.incomeTax(lumpBig, 'lump', 0.12, TAX_FREE),
     Math.round((lumpBig.interest - 270000) * 0.12), 0);
is('incomeTax: none under 27 萬', M.incomeTax(lump, 'lump', 0.4, TAX_FREE) === 0);
const poBig = M.deposit({ kind: 'payout', principal: 3e7, rate: 0.017, months: 30, nhi: NHI });
const perYear = Math.round(3e7 * 0.017 / 12);
near('incomeTax, payout: each 12 months past 27 萬, the last 6 months under it', M.incomeTax(poBig, 'payout', 0.2, TAX_FREE),
     Math.round(2 * (perYear * 12 - 270000) * 0.2 + Math.max(0, perYear * 6 - 270000) * 0.2), 0);

// ---- closing early ----
const ec = M.earlyClose({ ...base, kind: 'lump', nhi: null }, EARLY);
near('earlyClose, lump: after 5 years, 80% of the rate', ec[59], 1e6 * (1 + i * 0.8) ** 60);
near('earlyClose, lump: maturity pays in full', ec[119], 1e6 * (1 + i) ** 120);
const ecp = M.earlyClose({ kind: 'payout', principal: 1e6, monthly: 0, rate: 0.017, months: 24 }, EARLY);
near('earlyClose, payout: 20% of a year of interest comes back off the principal', ecp[11],
     1e6 - 12 * (Math.round(1e6 * 0.017 / 12) - Math.round(1e6 * 0.017 * 0.8 / 12)), 0);

// ---- savings with rate changes ----
const st = [{ from: 1, rate: 0.01 }, { from: 13, rate: 0.02 }];
near('tiers, lump: a year at 1% then a year at 2%', end(M.savings(1e6, 0, st, 24, 'month')).value,
     1e6 * (1 + 0.01 / 12) ** 12 * (1 + 0.02 / 12) ** 12);
near('tiers, daily: a year at 1% then a year at 2%', end(M.savings(1e6, 0, st, 24, 'day')).value,
     1e6 * (1 + 0.01 / 365) ** 365 * (1 + 0.02 / 365) ** 365);
near('tiers, one tier is the same as the rate', end(M.savings(1e6, 1e4, [{ from: 1, rate: r }], 60, 'quarter')).value,
     end(M.savings(1e6, 1e4, r, 60, 'quarter')).value, 1e-6);
const pt = M.deposit({ kind: 'payout', principal: 2e7, rate: st, months: 24, nhi: NHI });
is('tiers, payout: the payment follows the rate', pt.rows[11].interest === Math.round(2e7 * 0.01 / 12)
   && pt.rows[12].interest === Math.round(2e7 * 0.02 / 12));
near('tiers, payout: the premium only once a payment reaches 2 萬', pt.cut, 12 * prem(Math.round(2e7 * 0.02 / 12)), 0);
near('tiers, payout: each is the first payment', pt.each, Math.round(2e7 * 0.01 / 12), 0);
const et = M.earlyClose({ kind: 'lump', principal: 1e6, monthly: 0, rate: st, months: 36, mode: 'month', nhi: null }, EARLY);
near('tiers, earlyClose: 80% of each rate', et[23], 1e6 * (1 + 0.008 / 12) ** 12 * (1 + 0.016 / 12) ** 12);
near('earlyClose, payout: maturity returns the principal', ecp[23], 1e6, 0);

// ---- drawing down ----
const dz = M.drawdown(1.2e6, 10000, 0, 0);
is(`drawdown, no interest: 120 months of 10,000 (${dz.length})`, dz.length === 120 && dz.every(x => x.draw === 10000));
const di = 0.03 / 12, dn = 360, dP = 1e7;
const dW = M.maxDraw(dP, 0.03, 0, dn);
near('maxDraw: the annuity payment, to the 元 below', dW, Math.floor(dP * di / (1 - (1 + di) ** -dn)), 0);
const dd = M.drawdown(dP, dW, 0.03, 0, dn);
is(`  lasts all ${dn} months (${Math.round(end(dd).balance)} left)`, dd.length === dn && dd.every(x => x.draw === dW) && end(dd).balance >= 0);
is('  one 元 more runs out sooner', M.drawdown(dP, dW + 1, 0.03, 0).length === dn && end(M.drawdown(dP, dW + 1, 0.03, 0)).draw < dW + 1);
is('drawdown: drawing only the interest never runs out', M.drawdown(dP, dP * di, 0.03, 0).length === 1200);
const dr = M.drawdown(dP, 30000, 0.03, 0.02, 36);
near('drawdown: the draw goes up 2% after 12 months', dr[12].draw, 30000 * 1.02, 1e-6);
near('drawdown: and again after 24', dr[24].draw, 30000 * 1.02 ** 2, 1e-6);
const dRaise = M.maxDraw(dP, 0.03, 0.02, dn);
is(`maxDraw with a raise (${dRaise}): lasts, one more does not`,
   M.drawdown(dP, dRaise, 0.03, 0.02).length >= dn && M.drawdown(dP, dRaise + 1, 0.03, 0.02).length <= dn);

// ---- rules: rules.json (which the app fetches from GitHub) and the built-in copy ----
const rulesFile = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'rules.json'), 'utf8'));
is('rules.json is valid', !!M.checkRules(rulesFile));
is('the built-in rules are valid', !!M.checkRules(M.BUILTIN_RULES));
const B = M.BUILTIN_RULES, R0 = M.checkRules({ ...B, nhiRate: 2.11, taxRates: [40, 5, 12, 12], earlyRate: 80 });
is('checkRules: % to fractions, brackets sorted and unique',
   R0.nhi.rate === 0.0211 && R0.taxRates.join() === '0.05,0.12,0.4' && R0.early === 0.8 && R0.nhi.from === B.nhiFrom);
const wrong = [null, 'x', { ...B, schema: 2 }, { ...B, updated: '2026/12/12' }, { ...B, nhiRate: '2.11' }, { ...B, nhiFrom: 0 },
               { ...B, taxRates: [] }, { ...B, taxRates: [5, 120] }, { ...B, earlyRate: undefined }];
is('checkRules: rejects a wrong schema, date, type or range', wrong.every(j => M.checkRules(j) === null));
const canon = o => JSON.stringify(o, Object.keys(o).sort());
if (canon(rulesFile) !== canon(B)) console.log('note: BUILTIN_RULES in src/ui.html differs from rules.json: copy it over before the next release');

// ---- helpers ----
is('group: 30 months by 12 -> 12,12,6', M.group(Array(30).fill(0), 12).map(g => g.length).join() === '12,12,6');
const s1 = M.niceScale(13456789, 4);
is(`niceScale(13,456,789) -> step ${s1.step}, top ${s1.top}`, s1.top >= 13456789 && s1.top / s1.step <= 6);
const s2 = M.niceScale(400, 4);
is(`niceScale(400) -> step ${s2.step}, top ${s2.top}`, s2.top === 400 && s2.step === 100);

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
