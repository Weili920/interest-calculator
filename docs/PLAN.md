# Interest Calculator — plan

## v0.2 (2026-12-12)

### Savings (存款)
- Three kinds:
  - 零存整付: initial principal plus a monthly deposit.
  - 整存整付: one deposit.
  - 存本取息: one deposit whose interest is paid out every month.
- Inputs: principal, monthly deposit (零存整付 only), annual rate, rate changes (up to 5: "from year N, rate R", as on the loan tab), inflation rate, term in years or months (switching the unit converts the value), compounding (not for 存本取息): simple / yearly / quarterly / monthly / daily / hourly, an optional target with what it measures (本利和: the amount back at maturity, or 利息: the interest alone; 存本取息 always the monthly payment), an income tax bracket (不計 / 5 / 12 / 20 / 30 / 40%), and whether to deduct the 二代健保 premium (on by default).
- Rules: every deposit goes in at the start of its month, the initial amount together with the first monthly one. Interest accrues monthly on the credited balance and is credited at the chosen frequency; any interest still uncredited is paid at maturity. Simple interest earns on the deposits only. Daily and hourly compounding grow the balance by 365/12 days (8,760/12 hours) each month. 存本取息 pays principal × rate ÷ 12, rounded to 元, each month. Each month uses the rate in force then. Other amounts are rounded to 元 only for display.
- 二代健保 premium: 零存整付 and 整存整付 pay all their interest at maturity in one payment, 存本取息 one payment a month. A payment of at least 20,000 元 loses 2.11% of itself (counting at most 1,000 萬元), rounded to 元. The rate lives in `PREMIUM_RATE`.
- Shows:
  - 零存整付 and 整存整付: what comes back at maturity (after the premium), total deposited, interest, total return.
  - 存本取息: the monthly payment, the principal, yearly interest, total interest. With rate changes the monthly and yearly figures are the first year's.
- Facts under the summary:
  - The effective annual rate (quarterly, monthly, daily or hourly compounding), with one rate throughout.
  - 存本取息 with rate changes: each later payment change.
  - With a target: the monthly deposit (零存整付) or deposit (整存整付) that reaches it, the yearly rate the current plan needs (rounded up to 0.001%; only with one rate throughout), and how long the current plan takes. For 存本取息 the target is a monthly payment every month must reach: it shows the deposit and the rate needed. All of these count after the premium; where the premium starts, the search takes the smallest amount that still reaches the target.
  - With inflation above 0: what the maturity amount (or, for 存本取息, the principal) is worth in today's money, and the real annual rate (with one rate throughout).
  - The premium deducted, if any, and how to avoid it: split the deposit into k equal certificates (零存整付: k accounts each taking 1/k of the principal and the monthly deposit), with k the fewest that keep every interest payment under 2 萬. It saves the whole premium.
  - Income tax: with a bracket, the tax on each year's interest past the 270,000 元 儲蓄投資特別扣除額 (taken to be unused by any other income) and the interest left after the premium and the tax. 零存整付 and 整存整付 count all their interest in the year they mature; 存本取息 counts each run of 12 months. The tax is not taken off the summary, since banks don't withhold it. With no bracket, a note when interest paid in one year passes the deduction.
- Comparison beside the chart: interest under every compounding mode, plus 存本取息 for a single deposit, with the difference from the current choice. Clicking a row switches to it.
- The line chart has two lines: total deposited and total value (for 存本取息, the principal and the principal plus interest received). The gap between them is the interest. It has one point per year end, or per month end when the term is 24 months or less. The table can show each year or each month.
- Closing early: a table column shows what comes back if the deposit is closed at the end of that row. The time it ran earns 80% of the rate (banks use 80% of the posted rate for the shorter term, which is usually lower still, so this is an upper estimate). 零存整付 and 整存整付 return the deposits with that interest, less the premium (解約可領); 存本取息 returns the principal less what it was paid above that (解約退回本金). The last row is maturity, which pays in full.

### Loan (貸款)
- Two ways in:
  - Known amount: shows the payment.
  - Known monthly budget: shows the most that can be borrowed, so that no month's payment passes the budget. The last month is not counted, since it only clears rounding.
- Inputs: amount or budget, annual rate, rate changes (up to 5: "from year N, rate R"), term in years, grace period in years, optional fees (開辦費, 帳管費 and the like, paid up front), repayment method: equal payments (本息平均攤還) or equal principal (本金平均攤還), and prepayments (up to 5: "at the end of year N, amount A") with what happens after them: shorten the term (keep the payment) or lower the payment (keep the term).
- Rules: each month's interest = remaining principal × that month's rate ÷ 12, rounded to 元. During the grace period only interest is paid. When the grace period ends, the rate changes, or a prepayment lowers the payment, the payment is worked out again from the remaining principal and months. A prepayment in the grace period always lowers the later payment, since none is set yet. Equal payments: the payment is rounded to 元, and the last month clears what rounding left. Equal principal: principal per month = what is left ÷ the months left, rounded.
- Shows:
  - Known amount: the payment (equal payments) or the first payment (equal principal), counted after any grace period, plus total interest and total repaid. The third figure is the interest share (equal payments, no grace period), the payment during the grace period (equal payments with a grace period), or the last payment (equal principal).
  - Known budget: the amount, the payment, total interest, total repaid.
- Facts under the summary:
  - How much the payment drops each month (equal principal).
  - Each later payment change (equal payments with rate changes or prepayments).
  - With prepayments: the interest saved, how much sooner the loan ends, and that prepaying earns the loan rate, so it beats saving at any lower rate.
  - With fees: the 總費用年百分率, 12 × the monthly rate at which the payments (prepayments included) are worth the amount less the fees.
- Comparison beside the chart: both methods' first payment and total interest, with how much less interest equal principal costs. Clicking a row switches the method.
- The line chart shows principal repaid and interest paid each year, or each month for loans of 24 months or less. A last year shorter than 12 months shows as a drop at the end. Prepayments are not plotted: they show in the tooltip and as their own table column.

### Withdrawal (提領)
- Two ways in:
  - Known monthly draw: shows how long the money lasts (領不完 past 100 years).
  - Known number of years: shows the most per month (in 元) that lasts that long.
- Inputs: principal, monthly draw or years, yearly return, yearly raise of the draw (to keep up with inflation).
- Rules: each month the balance earns return ÷ 12, then the draw comes out; every 12 months the draw goes up by the raise. The last draw may be only what is left. No tax or fees.
- Shows: how long it lasts or the monthly draw (the first year's, with a raise), total drawn, interest earned, and what drawing only the interest would give each month.
- Facts: what the last month gets when it is short, that the money never runs out, and with a raise, the last year's monthly draw.
- Comparison beside the chart: draws 10% and 20% either side (rounded to 1,000 元) with how long each lasts, or 5 and 10 years either side with the most per month. Clicking a row switches to it.
- The line chart shows what is left and the total drawn, per year end, or per month end when it lasts 24 months or less. The table adds each period's draw and interest.

### Chart (all tabs)
- Lines are 2px with an 8px dot at the end, and the legend uses line keys. On hover, a vertical crosshair snaps to the nearest point, a dot marks each line there, and the tooltip lists every value at that point.

### All tabs
- Pin to compare: 釘選比較 keeps the current result as a baseline. The summary then shows how far each figure is from it, green when better and red when worse, until it is cleared with 取消比較. There is one baseline per tab.
- 複製 copies the table, as shown (each year or each month), as tab-separated text that pastes into Excel. 匯出 CSV saves it as UTF-8 CSV with a BOM, so Excel reads the Chinese; the app asks where to save it. Numbers go out without thousands separators.
- 恢復預設值 resets the current tab's inputs. It keeps the pinned baseline.
- Everything is remembered between launches: inputs, tabs, choices, rows, the pinned baselines, and the window's position and size (maximized too). It lives in `%LOCALAPPDATA%\InterestCalculator\state.json` and `window.bin`; deleting them starts fresh.

### Input
- Accepts commas, full-width digits, a 萬/億 suffix, and % in rates. Leaving a field tidies it (100萬 → 1,000,000). ↑/↓ change the value by one step, Shift by 10 steps. Focusing a field selects its text.
- A wrong field turns red and shows what is wrong; the results show — until it is fixed. In the rate-change and prepayment rows, the wrong cell turns red and the row's error shows on the list's label.

### App shell
- Browser behavior is off: no F5, Ctrl+F/P or zoom, no DevTools, and file drops are ignored. Right-click opens a menu only in text fields.
- The first launch opens the window centered at 1120×760 CSS px. Later launches open it where it was last closed. The minimum size is 900×600. On Windows 11 the title bar takes the page's dark color.
- The page talks to the app by string messages: `state:<json>`, `copy:<text>`, `export:<file name>\n<csv>`. The app answers an export with `exported` or `export-failed`. At startup the app writes the saved state into the page's `const SAVED_STATE = '';` line.

## Roadmap (2026-12-12): make it calculate everything
Done in this order, one commit each:
1. [x] Savings target as interest: the target can be the amount back at maturity or the interest alone; also the yearly rate that reaches the target.
2. [x] Split deposits to avoid the premium: how many certificates keep each payment under 2 萬, and what that saves.
3. [x] Income tax at a chosen bracket on interest above the 27 萬 deduction.
4. [x] Early termination: a table column with what comes back if the deposit is closed at that row (80% of the rate).
5. [x] Savings rate changes ("from year N, rate R"), like the loan's.
6. [x] Loan fees and the APR (總費用年百分率); prepayment earns the loan rate, compared with saving.
7. [x] Withdrawal tab (提領): how long a sum lasts at a monthly withdrawal, or the most per month for a number of years.
