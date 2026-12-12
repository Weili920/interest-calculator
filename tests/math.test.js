// Checks the math section of src/ui.html against closed-form formulas.  Run: node tests/math.test.js
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui.html'), 'utf8');
const code = html.split('// ---------- math (pure: no DOM) ----------')[1].split('// ---------- page ----------')[0];
const M = new Function(code + '; return { savings, loan, effectiveRate, group, niceScale, sum };')();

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

// ---- helpers ----
is('group: 30 months by 12 -> 12,12,6', M.group(Array(30).fill(0), 12).map(g => g.length).join() === '12,12,6');
const s1 = M.niceScale(13456789, 4);
is(`niceScale(13,456,789) -> step ${s1.step}, top ${s1.top}`, s1.top >= 13456789 && s1.top / s1.step <= 6);
const s2 = M.niceScale(400, 4);
is(`niceScale(400) -> step ${s2.step}, top ${s2.top}`, s2.top === 400 && s2.step === 100);

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
