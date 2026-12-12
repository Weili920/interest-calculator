# interest-calculator

A small Windows app that works out deposits, loans and withdrawals the way Taiwanese banks do,
with the 二代健保 premium and income tax on interest included. The interface is in Traditional
Chinese.

- **One exe, nothing installed.** About 300 KB, using the WebView2 that ships with Windows 11. It
  remembers your inputs and window in `%LOCALAPPDATA%\InterestCalculator`.
- **Follows the latest rules.** The premium rate, the 儲蓄投資特別扣除額 and the tax brackets come
  from [`rules.json`](rules.json) in this repo, which the app reads at start. When a rule changes,
  updating that file updates every copy of the app, with no new release. You can also set each
  rule yourself.
- **Nothing else goes online.** Reading `rules.json` from GitHub is the app's only network request.

## Use

1. Download `interest-calculator.exe` from [Releases](../../releases) and run it.
2. Pick a tab, fill in the fields on the left, and the results update as you type.

Windows SmartScreen may warn about an unknown publisher the first time, because the exe isn't
signed. Click "More info", then "Run anyway".

To uninstall, delete the exe and the `%LOCALAPPDATA%\InterestCalculator` folder.

**Requirements:** Windows 10 or 11 (x64) with the
[Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/).
Windows 11 already has it.

## What it works out

- **存款 (savings):** 零存整付, 整存整付 and 存本取息, with simple or compound interest (yearly to
  hourly), rate changes over the term, inflation, the 二代健保 premium and how to split a deposit
  to avoid it, income tax at your bracket, what closing early gives back, and what it takes to
  reach a target.
- **貸款 (loans):** equal payments or equal principal, a grace period, rate changes, prepayments
  (shorter term or lower payment), fees and the 總費用年百分率, or the most you can borrow on a
  monthly budget.
- **提領 (withdrawals):** how long a sum lasts at a monthly draw that rises with inflation, or the
  most you can draw each month for a number of years.

Every tab has a chart, a table by year or month that copies to Excel or saves as CSV, and a pinned
baseline to compare against. [docs/PLAN.md](docs/PLAN.md) has every rule the math follows.

## The rules: `rules.json`

| Field | Meaning | Now |
|---|---|---|
| `schema` | The shape of the math. Change it only together with the app's code. | `1` |
| `updated` | The date the values were last checked, as `YYYY-MM-DD`. | `2026-12-12` |
| `nhiRate` | 二代健保補充保費 rate, in %. | `2.11` |
| `nhiFrom` | The smallest single interest payment the premium applies to, in 元. | `20000` |
| `nhiCap` | The most of one payment the premium counts, in 元. | `10000000` |
| `taxFree` | 儲蓄投資特別扣除額, in 元. | `270000` |
| `taxRates` | The income tax brackets, in %. | `[5, 12, 20, 30, 40]` |
| `earlyRate` | The share of the rate a deposit closed early earns, in % (banks' practice). | `80` |

**When a rule changes:** edit `rules.json` on GitHub (the pencil icon), change the value and
`updated`, and commit. The app picks it up the next time anyone opens it. The
[test workflow](.github/workflows/test.yml) checks the file on every push: a red ✗ on the commit
means a value is missing or out of range, and the app keeps using the last good rules until it's
fixed.

The premium's rules are announced by the National Health Insurance Administration
([nhi.gov.tw](https://www.nhi.gov.tw)); the deduction and brackets by the Ministry of Finance
([eTax](https://www.etax.nat.gov.tw)).

**If a rule changes how it works**, not just its numbers (say the premium were charged on a
year's interest instead of each payment), the app's code has to change. Raise `schema` in both
`rules.json` and `RULES_SCHEMA` in `src/ui.html`, and release a new version: older copies then
say a new version is needed and keep the rules they had.

**Your own rules:** under the savings inputs, open 計算規則 and choose 自訂. A field left blank
follows the latest value.

## Build

You need Visual Studio 2022 or later, or just the Build Tools, with the
**Desktop development with C++** workload. Then run:

```powershell
powershell -ExecutionPolicy Bypass -File build.ps1
```

The script downloads the WebView2 SDK from nuget.org into `third_party\` the first time, then
builds `out\interest-calculator.exe`. The whole interface is [`src/ui.html`](src/ui.html),
embedded in the exe; [`src/main.cpp`](src/main.cpp) is the window around it.

Tests (Node.js): `node tests/math.test.js`.

## Disclaimer

The results are estimates to plan with. Your bank's figures can differ by its own rounding,
rates for closing early, and fees.
