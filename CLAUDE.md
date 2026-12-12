# 利息計算器

Windows 桌面利息計算器：C++ Win32 視窗 + WebView2，介面寫在 HTML。目標是 exe 越小越好、介面有質感，做法參考 `e:\Projects\valorant-store`。功能與規則見 [docs/PLAN.md](docs/PLAN.md)。

## 結構
- `src/main.cpp`：開視窗、建 WebView2、載入頁面，並關掉瀏覽器行為（快捷鍵、DevTools、右鍵選單、拖放）。也負責頁面自己做不到的事：存讀狀態和視窗位置、剪貼簿、另存 CSV 對話框。不放計算邏輯
  - 頁面和 C++ 用字串訊息溝通（格式見 PLAN.md 的 App shell）。啟動時 C++ 把 `state.json` 填進頁面的 `const SAVED_STATE = '';` 這一行，改這行要同步改 `PutState`
  - 開對話框不能在 WebView2 回呼裡直接做：先 `PostMessage` 給視窗再處理（見 `kExportMsg`）
- `src/ui.html`：整個介面與計算，CSS／JS 全內嵌；`res/app.rc` 以 RCDATA 嵌進 exe，用 `NavigateToString` 顯示
  - `// ---------- math (pure: no DOM) ----------` 到 `// ---------- page ----------` 之間只放純函式。`tests/math.test.js` 靠這兩行標題切出程式碼，別改標題
  - 分頁（存款、貸款、提領）在 `TABS` 註冊名稱、id 前綴和計算函式。各分頁輸入的 id 用前綴 `s-`／`l-`／`d-`，「恢復預設值」靠前綴找出要重設的欄位；新增欄位照用，新增分頁要選一個新前綴
  - CSS class 全頁共用、沒有作用域：新增 class 前先搜尋有沒有撞名（`.mini`、`.empty` 都撞過，症狀是元素被撐滿或飛到別處）
- `res/app.rc`：圖示、頁面、版本資訊（FileDescription 就是工作管理員顯示的名稱）
- `tools/make-icon.ps1`：產生 `res/app.ico`
- WebView2 快取和 `state.json`（輸入）、`window.bin`（視窗位置）都放在 `%LOCALAPPDATA%\InterestCalculator`，exe 旁邊不產生任何檔案。測試前後若動到這兩個檔，記得還原或刪掉

## 建置與驗證
- 建置：`powershell -ExecutionPolicy Bypass -File build.ps1` → `out\interest-calculator.exe`（約 290 KB）。改 `ui.html` 也要重建；exe 開著時會連結失敗（LNK1104），先關掉
- 計算：`node tests/math.test.js`
- 看介面不必開 exe：用 headless Edge 截 `src/ui.html`（`msedge --headless=new --force-device-scale-factor=1 --window-size=1120,760 --screenshot=<png> <file url>`）
  - 截圖常停在動畫中途 → 在副本注入 `*{animation:none!important;transition:none!important}`
  - setTimeout 驅動的操作常趕不上截圖；首次 ResizeObserver 會重畫圖表、收掉提示框 → 要模擬滑鼠，就在之後註冊的 ResizeObserver 回呼裡觸發
  - 想確認狀態用 `--dump-dom`（用 `Start-Process -RedirectStandardOutput` 接輸出）
- 實際 exe 截圖：`PrintWindow(hwnd, hdc, 2)`（PW_RENDERFULLCONTENT）拍得到 WebView2 內容，視窗被擋住也可以
- 按 exe 裡的按鈕：UI Automation 用按鈕文字當 Name 找，再 Invoke（分頁是 role=tab，要用 SelectionItem）。中文名稱從命令列參數傳，別寫進 `.ps1`。視窗不在前景時 Chromium 常不給無障礙樹（找到 0 個元素），這時改用截圖和 `state.json` 驗證

## 慣例
- 介面文字用繁體中文；code、註解用英文
- `.ps1` 只用 ASCII（PowerShell 5.1 會把無 BOM 的檔案當 ANSI 讀）
- 圖表配色：本金 `--s1 #338ced`、利息 `--s2 #e76624`，已用 dataviz validator 在卡片底色 `#1e2128` 上驗證過；改色要重驗
- 金額：貸款逐月以「元」四捨五入（同銀行做法）；存款內部不捨入，只在顯示時四捨五入
