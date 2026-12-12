# Interest Calculator — plan

## v0.1 (2026-12-12)

### Savings (存款)
- Inputs: initial principal, monthly deposit, annual rate, term in years or months (switching the unit converts the value), compounding: simple / yearly / quarterly / monthly / daily.
- Rules: every deposit goes in at the start of its month, the initial amount together with the first monthly one (like a bank's 零存整付). Interest accrues monthly on the credited balance and is credited at the chosen frequency; any interest still uncredited is paid at maturity. Simple interest earns on the deposits only. Daily compounding grows the balance by 365/12 days each month. Amounts are rounded to 元 only for display.
- Shows: maturity value, total deposited, interest earned, total return. For quarterly, monthly and daily compounding it also shows the effective annual rate. The chart shows principal and interest stacked at each year end, or each month end when the term is 24 months or less. The table can show each year or each month.

### Loan (貸款)
- Inputs: amount, annual rate, term in years, grace period in years, repayment method: equal payments (本息平均攤還) or equal principal (本金平均攤還).
- Rules: each month's interest = remaining principal × rate ÷ 12, rounded to 元. During the grace period only interest is paid. Equal payments: the payment is rounded to 元, and the last month clears what rounding left. Equal principal: principal per month = amount ÷ months after the grace period, rounded.
- Shows: the monthly payment (equal payments) or the first payment (equal principal), counted after any grace period, plus total interest and total repaid. The third figure depends on the case: the interest share (equal payments, no grace period), the payment during the grace period (equal payments with a grace period), or the last payment (equal principal). The chart shows principal and interest paid each year, or each month for terms of 24 months or less. The table can show each year or each month.

### Input
- Accepts commas, full-width digits, a 萬/億 suffix, and % in rates. Leaving a field tidies it (100萬 → 1,000,000). ↑/↓ change the value by one step, Shift by 10 steps. Focusing a field selects its text.
- A wrong field turns red and shows what is wrong; the results show — until it is fixed.

### App shell
- Browser behavior is off: no F5, Ctrl+F/P or zoom, no DevTools, and file drops are ignored. Right-click opens a menu only in text fields.
- The window opens centered at 1120×760 CSS px, with a minimum of 900×600. On Windows 11 the title bar takes the page's dark color.

## Open questions (2026-12-12)
- Remember the last inputs between launches?
- More calculators, such as prepayment or comparing a time deposit with monthly deposits?
