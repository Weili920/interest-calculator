# 利息計算器

Windows 桌面利息計算器：C++ Win32 視窗 + WebView2，介面寫在 HTML。目標是 exe 越小越好、介面有質感，做法參考 `e:\Projects\valorant-store`。功能與規則見 [docs/PLAN.md](docs/PLAN.md)。

## 結構
- `src/main.cpp`：只開視窗、建 WebView2、載入頁面，並關掉瀏覽器行為（快捷鍵、DevTools、右鍵選單、拖放）。不放計算邏輯
- `src/ui.html`：整個介面與計算，CSS／JS 全內嵌；`res/app.rc` 以 RCDATA 嵌進 exe，用 `NavigateToString` 顯示
  - `// ---------- math (pure: no DOM) ----------` 到 `// ---------- page ----------` 之間只放純函式。`tests/math.test.js` 靠這兩行標題切出程式碼，別改標題
- `res/app.rc`：圖示、頁面、版本資訊（FileDescription 就是工作管理員顯示的名稱）
- `tools/make-icon.ps1`：產生 `res/app.ico`
- WebView2 快取放在 `%LOCALAPPDATA%\InterestCalculator`，exe 旁邊不產生任何檔案

## 建置與驗證
- 建置：`powershell -ExecutionPolicy Bypass -File build.ps1` → `out\interest-calculator.exe`（約 213 KB）。改 `ui.html` 也要重建
- 計算：`node tests/math.test.js`
- 看介面不必開 exe：用 headless Edge 截 `src/ui.html`（`msedge --headless=new --force-device-scale-factor=1 --window-size=1120,760 --screenshot=<png> <file url>`）
  - 截圖常停在動畫中途 → 在副本注入 `*{animation:none!important;transition:none!important}`
  - setTimeout 驅動的操作常趕不上截圖；首次 ResizeObserver 會重畫圖表、收掉提示框 → 要模擬滑鼠，就在之後註冊的 ResizeObserver 回呼裡觸發
  - 想確認狀態用 `--dump-dom`（用 `Start-Process -RedirectStandardOutput` 接輸出）
- 實際 exe 截圖：`PrintWindow(hwnd, hdc, 2)`（PW_RENDERFULLCONTENT）拍得到 WebView2 內容，視窗被擋住也可以

## 慣例
- 介面文字用繁體中文；code、註解用英文
- `.ps1` 只用 ASCII（PowerShell 5.1 會把無 BOM 的檔案當 ANSI 讀）
- 圖表配色：本金 `--s1 #338ced`、利息 `--s2 #e76624`，已用 dataviz validator 在卡片底色 `#1e2128` 上驗證過；改色要重驗
- 金額：貸款逐月以「元」四捨五入（同銀行做法）；存款內部不捨入，只在顯示時四捨五入
