# 利息計算器

Windows 桌面利息計算器。目標是 exe 越小越好、介面有質感。功能與規則見 [docs/PLAN.md](docs/PLAN.md)。

## 結構
- `src/main.cpp`：存讀狀態和視窗位置、剪貼簿、另存 CSV 對話框（先 `PostMessage(kExportMsg)` 再開）。不放計算邏輯
  - 頁面和 C++ 用字串訊息溝通（格式見 PLAN.md 的 App shell）。啟動時 C++ 把 `state.json` 填進頁面的 `const SAVED_STATE = '';` 這一行，改這行要同步改 `PutState`。沒有 C++ 時（一般瀏覽器、headless）頁面改用 localStorage
- `src/ui.html`：整個介面與計算
  - 純函式區是 `// ---------- math (pure: no DOM) ----------` 到 `// ---------- page ----------`，`tests/math.test.js` 測它
  - 分頁（存款、貸款、提領）在 `TABS` 註冊名稱、id 前綴和計算函式。各分頁輸入的 id 用前綴 `s-`／`l-`／`d-`，「恢復預設值」靠前綴找出要重設的欄位；新增欄位照用，新增分頁要選一個新前綴
  - 存款用到的法規數字（補充保費、扣除額、稅率級距、解約打折）不寫死：計算函式從參數拿，頁面用 `activeRules()` 決定用最新規定還是自訂。計算規則欄位的 id 前綴是 `r-`，不屬於任何分頁，所以「恢復預設值」不會動到
- `rules.json`：上面那些數字的最新版。app 啟動時從 GitHub（`RULES_URL`）抓，這是 app 唯一的網路請求
  - `src/ui.html` 的 `BUILTIN_RULES` 是第一次開又沒網路時的備用。發新版前把 `rules.json` 抄過去；兩邊不同時，測試會印 note 提醒
  - 規則的算法變了（不只數字）：`rules.json` 的 `schema` 和 `RULES_SCHEMA` 一起加 1。舊版 app 看到比自己新的 schema 會提示下載新版
- 版號在 `res/app.rc`
- 資料在 `%LOCALAPPDATA%\InterestCalculator`：`state.json`（輸入）、`window.bin`（視窗位置）

## 建置與驗證
- 建置 → `out\interest-calculator.exe`（約 300 KB）；測試 `node tests/math.test.js`
- headless 截圖視窗用 `1120,760`。首次 `ResizeObserver` 會重畫圖表、收掉提示框 → 要模擬滑鼠，就在之後註冊的 ResizeObserver 回呼裡觸發
  - 測抓規則：副本把 `RULES_URL` 換成本機 node 小伺服器（回應要帶 `Access-Control-Allow-Origin: *`），加 `--virtual-time-budget=4000` 等它回來
  - exe 裡的抓取已驗證過：從 `NavigateToString` 的頁面跨來源讀 `raw.githubusercontent.com` 沒問題

## 慣例
- 介面文字目前只有繁體中文
- 圖表配色：本金 `--s1 #338ced`、利息 `--s2 #e76624`，已用 dataviz validator 在卡片底色 `#1e2128` 上驗證過；改色要重驗
- 金額：貸款逐月以「元」四捨五入（同銀行做法）；存款內部不捨入，只在顯示時四捨五入
