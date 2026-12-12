// Interest Calculator: one Win32 window hosting one WebView2 that shows src/ui.html, embedded in
// the exe as resource 2 (res/app.rc). All the calculating happens in that page; this file makes
// the window and the view, keeps the view behaving like an app rather than a browser, and does
// what a page can't do on its own: keep its state and the window's place between runs (in
// %LOCALAPPDATA%\InterestCalculator), put text on the clipboard, and save a CSV where the user picks.
#define NOMINMAX
#include <windows.h>
#include <commdlg.h>
#include <dwmapi.h>
#include <shlobj.h>
#include <wrl.h>

#include <algorithm>
#include <cstring>
#include <string>

#include "WebView2.h"

using Microsoft::WRL::Callback;
using Microsoft::WRL::ComPtr;

namespace {

constexpr wchar_t kAppName[] = L"利息計算器";
constexpr COLORREF kBg = RGB(14, 16, 20);  // the page's background: no white flash while it loads
constexpr int kUiResource = 2;             // res/app.rc
// Client sizes in CSS pixels: on opening, and the smallest the page lays out well in.
constexpr int kStartW = 1120, kStartH = 760, kMinW = 900, kMinH = 600;
constexpr wchar_t kNeedRuntime[] =
    L"這個程式需要 Microsoft Edge WebView2 Runtime（Windows 11 已內建）。請先安裝，再重新開啟。";

constexpr UINT kExportMsg = WM_APP + 1;  // the page asked for a CSV: ask where once its callback is done

HWND g_hwnd = nullptr;
ComPtr<ICoreWebView2Controller> g_ctl;
ComPtr<ICoreWebView2> g_view;
std::wstring g_dir;     // DataDir()
std::wstring g_export;  // "<file name>\n<CSV text>" waiting for kExportMsg

void Fatal(const wchar_t* msg) { MessageBoxW(g_hwnd, msg, kAppName, MB_ICONERROR); }

int Scale(int css, UINT dpi) { return MulDiv(css, dpi, 96); }

// %LOCALAPPDATA%\InterestCalculator, where WebView2 keeps its cache and this file its state.json
// and window.bin: away from the exe, so the exe can sit anywhere on its own. Empty if Windows can't
// say (WebView2 then picks a folder itself, and nothing is remembered).
std::wstring DataDir() {
  PWSTR base = nullptr;
  std::wstring dir;
  if (SUCCEEDED(SHGetKnownFolderPath(FOLDERID_LocalAppData, 0, nullptr, &base)))
    dir = std::wstring(base) + L"\\InterestCalculator";
  CoTaskMemFree(base);
  return dir;
}

std::wstring Wide(const char* p, int n) {
  const int len = MultiByteToWideChar(CP_UTF8, 0, p, n, nullptr, 0);
  std::wstring w(len, L'\0');
  MultiByteToWideChar(CP_UTF8, 0, p, n, w.data(), len);
  return w;
}

std::string Utf8(const std::wstring& w) {
  const int len = WideCharToMultiByte(CP_UTF8, 0, w.data(), (int)w.size(), nullptr, 0, nullptr, nullptr);
  std::string s(len, '\0');
  WideCharToMultiByte(CP_UTF8, 0, w.data(), (int)w.size(), s.data(), len, nullptr, nullptr);
  return s;
}

// The whole file, or empty if it can't be read.
std::string ReadAll(const std::wstring& path) {
  HANDLE f = CreateFileW(path.c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, 0, nullptr);
  if (f == INVALID_HANDLE_VALUE) return {};
  std::string s;
  LARGE_INTEGER size;
  if (GetFileSizeEx(f, &size) && size.QuadPart < (1 << 24)) {
    s.resize((size_t)size.QuadPart);
    DWORD got = 0;
    if (!ReadFile(f, s.data(), (DWORD)s.size(), &got, nullptr) || got != s.size()) s.clear();
  }
  CloseHandle(f);
  return s;
}

// Writes through a temporary file, so the old file stays whole if this fails halfway.
bool WriteAll(const std::wstring& path, const void* data, size_t n) {
  const std::wstring tmp = path + L".tmp";
  HANDLE f = CreateFileW(tmp.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, 0, nullptr);
  if (f == INVALID_HANDLE_VALUE) return false;
  DWORD put = 0;
  const bool ok = WriteFile(f, data, (DWORD)n, &put, nullptr) && put == n;
  CloseHandle(f);
  if (ok && MoveFileExW(tmp.c_str(), path.c_str(), MOVEFILE_REPLACE_EXISTING)) return true;
  DeleteFileW(tmp.c_str());
  return false;
}

void SaveData(const wchar_t* name, const void* data, size_t n) {
  if (g_dir.empty()) return;
  CreateDirectoryW(g_dir.c_str(), nullptr);
  WriteAll(g_dir + L"\\" + name, data, n);
}

// Puts the saved state into the page's SAVED_STATE line (src/ui.html) as a JS string literal.
void PutState(std::wstring& page) {
  const std::wstring mark = L"const SAVED_STATE = '';";
  const size_t at = page.find(mark);
  const std::string saved = g_dir.empty() ? std::string() : ReadAll(g_dir + L"\\state.json");
  if (at == std::wstring::npos || saved.empty()) return;
  std::wstring js = L"const SAVED_STATE = '";
  for (const wchar_t c : Wide(saved.data(), (int)saved.size())) {
    switch (c) {
      case L'\\': js += L"\\\\"; break;
      case L'\'': js += L"\\'"; break;
      case L'<': js += L"\\x3c"; break;  // so it can never close the <script>
      case L'\n': js += L"\\n"; break;
      case L'\r': js += L"\\r"; break;
      case 0x2028: js += L"\\u2028"; break;
      case 0x2029: js += L"\\u2029"; break;
      default: js += c;
    }
  }
  page.replace(at, mark.size(), js + L"';");
}

// The page, decoded from the UTF-8 resource, with the saved state in it.
std::wstring LoadUi() {
  HRSRC res = FindResourceW(nullptr, MAKEINTRESOURCEW(kUiResource), RT_RCDATA);
  HGLOBAL mem = res ? LoadResource(nullptr, res) : nullptr;
  const char* p = mem ? static_cast<const char*>(LockResource(mem)) : nullptr;
  if (!p) return {};
  int n = (int)SizeofResource(nullptr, res);
  if (n >= 3 && std::memcmp(p, "\xEF\xBB\xBF", 3) == 0) {
    p += 3;
    n -= 3;
  }
  std::wstring page = Wide(p, n);
  PutState(page);
  return page;
}

void CopyText(const std::wstring& text) {
  if (!OpenClipboard(g_hwnd)) return;
  EmptyClipboard();
  const size_t bytes = (text.size() + 1) * sizeof(wchar_t);
  if (HGLOBAL mem = GlobalAlloc(GMEM_MOVEABLE, bytes)) {
    std::memcpy(GlobalLock(mem), text.c_str(), bytes);
    GlobalUnlock(mem);
    if (!SetClipboardData(CF_UNICODETEXT, mem)) GlobalFree(mem);
  }
  CloseClipboard();
}

// Asks where to save g_export's CSV, saves it as UTF-8 with a BOM (so Excel reads the Chinese
// right), and tells the page how that went.
void ExportCsv() {
  const size_t nl = g_export.find(L'\n');
  if (nl == std::wstring::npos) return;
  wchar_t file[MAX_PATH] = {};
  g_export.copy(file, std::min<size_t>(nl, MAX_PATH - 1));
  const std::string csv = "\xEF\xBB\xBF" + Utf8(g_export.substr(nl + 1));
  g_export.clear();
  OPENFILENAMEW ofn{sizeof ofn};
  ofn.hwndOwner = g_hwnd;
  ofn.lpstrFilter = L"CSV 檔案 (*.csv)\0*.csv\0";
  ofn.lpstrFile = file;
  ofn.nMaxFile = MAX_PATH;
  ofn.lpstrDefExt = L"csv";
  ofn.Flags = OFN_OVERWRITEPROMPT | OFN_PATHMUSTEXIST | OFN_NOCHANGEDIR;
  if (!GetSaveFileNameW(&ofn)) return;
  const bool ok = WriteAll(file, csv.data(), csv.size());
  if (g_view) g_view->PostWebMessageAsString(ok ? L"exported" : L"export-failed");
}

// Messages from the page: "state:<json>" to remember, "copy:<text>", "export:<name>\n<csv>".
HRESULT OnPageMessage(ICoreWebView2*, ICoreWebView2WebMessageReceivedEventArgs* e) {
  LPWSTR raw = nullptr;
  if (FAILED(e->TryGetWebMessageAsString(&raw)) || !raw) return S_OK;
  const std::wstring m = raw;
  CoTaskMemFree(raw);
  if (m.starts_with(L"state:")) {
    const std::string json = Utf8(m.substr(6));
    SaveData(L"state.json", json.data(), json.size());
  } else if (m.starts_with(L"copy:")) {
    CopyText(m.substr(5));
  } else if (m.starts_with(L"export:")) {  // a modal dialog inside a WebView2 callback can hang it
    g_export = m.substr(7);
    PostMessageW(g_hwnd, kExportMsg, 0, 0);
  }
  return S_OK;
}

// Only text fields get a context menu (cut, copy, paste); a right click elsewhere does nothing,
// as in a native app.
HRESULT OnContextMenu(ICoreWebView2*, ICoreWebView2ContextMenuRequestedEventArgs* e) {
  ComPtr<ICoreWebView2ContextMenuTarget> target;
  BOOL editable = FALSE;
  if (SUCCEEDED(e->get_ContextMenuTarget(&target))) target->get_IsEditable(&editable);
  if (!editable) e->put_Handled(TRUE);
  return S_OK;
}

HRESULT OnController(HRESULT hr, ICoreWebView2Controller* raw) {
  if (SUCCEEDED(hr) && raw) {
    g_ctl = raw;
    g_ctl->get_CoreWebView2(&g_view);
  }
  if (!g_view) {
    Fatal(L"WebView2 無法啟動。");
    PostQuitMessage(1);
    return S_OK;
  }
  ComPtr<ICoreWebView2Controller2> c2;
  if (SUCCEEDED(g_ctl.As(&c2))) c2->put_DefaultBackgroundColor({255, GetRValue(kBg), GetGValue(kBg), GetBValue(kBg)});
  ComPtr<ICoreWebView2Controller4> c4;
  if (SUCCEEDED(g_ctl.As(&c4))) c4->put_AllowExternalDrop(FALSE);  // a dropped file would replace the page

  ComPtr<ICoreWebView2Settings> s;
  if (SUCCEEDED(g_view->get_Settings(&s))) {
    s->put_AreDevToolsEnabled(FALSE);
    s->put_IsStatusBarEnabled(FALSE);
    s->put_IsZoomControlEnabled(FALSE);
    ComPtr<ICoreWebView2Settings3> s3;  // no F5, Ctrl+F, Ctrl+P...; copy and paste still work
    if (SUCCEEDED(s.As(&s3))) s3->put_AreBrowserAcceleratorKeysEnabled(FALSE);
  }
  ComPtr<ICoreWebView2_11> v11;
  EventRegistrationToken token;
  if (SUCCEEDED(g_view.As(&v11)))
    v11->add_ContextMenuRequested(Callback<ICoreWebView2ContextMenuRequestedEventHandler>(OnContextMenu).Get(), &token);
  g_view->add_WebMessageReceived(Callback<ICoreWebView2WebMessageReceivedEventHandler>(OnPageMessage).Get(), &token);

  RECT rc;
  GetClientRect(g_hwnd, &rc);
  g_ctl->put_Bounds(rc);
  g_view->NavigateToString(LoadUi().c_str());
  g_ctl->MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
  return S_OK;
}

HRESULT OnEnvironment(HRESULT hr, ICoreWebView2Environment* env) {
  if (SUCCEEDED(hr) && env)
    hr = env->CreateCoreWebView2Controller(
        g_hwnd, Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler>(OnController).Get());
  if (FAILED(hr) || !env) {
    Fatal(kNeedRuntime);
    PostQuitMessage(1);
  }
  return S_OK;
}

LRESULT CALLBACK WndProc(HWND h, UINT m, WPARAM w, LPARAM l) {
  switch (m) {
    case WM_SIZE:
      if (g_ctl) {
        RECT rc;
        GetClientRect(h, &rc);
        g_ctl->put_Bounds(rc);
      }
      return 0;
    case WM_MOVE:  // keeps the page's popups (such as an input's context menu) by the window
      if (g_ctl) g_ctl->NotifyParentWindowPositionChanged();
      return 0;
    case WM_SETFOCUS:
      if (g_ctl) g_ctl->MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
      return 0;
    case WM_GETMINMAXINFO: {
      const UINT dpi = GetDpiForWindow(h);
      RECT r{0, 0, Scale(kMinW, dpi), Scale(kMinH, dpi)};
      AdjustWindowRectExForDpi(&r, WS_OVERLAPPEDWINDOW, FALSE, 0, dpi);
      reinterpret_cast<MINMAXINFO*>(l)->ptMinTrackSize = {r.right - r.left, r.bottom - r.top};
      return 0;
    }
    case WM_DPICHANGED: {
      const RECT* r = reinterpret_cast<const RECT*>(l);
      SetWindowPos(h, nullptr, r->left, r->top, r->right - r->left, r->bottom - r->top,
                   SWP_NOZORDER | SWP_NOACTIVATE);
      return 0;
    }
    case kExportMsg:
      ExportCsv();
      return 0;
    case WM_DESTROY: {
      WINDOWPLACEMENT wp{sizeof wp};
      if (GetWindowPlacement(h, &wp)) SaveData(L"window.bin", &wp, sizeof wp);
      if (g_ctl) g_ctl->Close();
      PostQuitMessage(0);
      return 0;
    }
  }
  return DefWindowProcW(h, m, w, l);
}

}  // namespace

int WINAPI wWinMain(HINSTANCE inst, HINSTANCE, PWSTR, int show) {
  SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
  if (FAILED(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED))) return 1;

  WNDCLASSEXW wc{sizeof wc};
  wc.lpfnWndProc = WndProc;
  wc.hInstance = inst;
  wc.hCursor = LoadCursorW(nullptr, IDC_ARROW);
  wc.hIcon = LoadIconW(inst, MAKEINTRESOURCEW(1));  // res/app.rc
  wc.hIconSm = (HICON)LoadImageW(inst, MAKEINTRESOURCEW(1), IMAGE_ICON, GetSystemMetrics(SM_CXSMICON),
                                 GetSystemMetrics(SM_CYSMICON), 0);
  wc.hbrBackground = CreateSolidBrush(kBg);
  wc.lpszClassName = L"InterestCalculator";
  RegisterClassExW(&wc);

  // Centered in the primary monitor's work area, shrunk to fit it.
  const UINT dpi = GetDpiForSystem();
  RECT r{0, 0, Scale(kStartW, dpi), Scale(kStartH, dpi)};
  AdjustWindowRectExForDpi(&r, WS_OVERLAPPEDWINDOW, FALSE, 0, dpi);
  RECT work{0, 0, r.right - r.left, r.bottom - r.top};
  SystemParametersInfoW(SPI_GETWORKAREA, 0, &work, 0);
  const int w = std::min<int>(r.right - r.left, work.right - work.left);
  const int h = std::min<int>(r.bottom - r.top, work.bottom - work.top);
  g_hwnd = CreateWindowExW(0, wc.lpszClassName, kAppName, WS_OVERLAPPEDWINDOW,
                           work.left + (work.right - work.left - w) / 2, work.top + (work.bottom - work.top - h) / 2,
                           w, h, nullptr, nullptr, inst, nullptr);
  if (!g_hwnd) return 1;
  BOOL dark = TRUE;
  DwmSetWindowAttribute(g_hwnd, 20 /* DWMWA_USE_IMMERSIVE_DARK_MODE */, &dark, sizeof dark);
  COLORREF caption = kBg;  // Windows 11: the title bar takes the page's color; ignored on Windows 10
  DwmSetWindowAttribute(g_hwnd, 35 /* DWMWA_CAPTION_COLOR */, &caption, sizeof caption);

  // Back where it was last closed (Windows pulls it onto a screen if that one is gone), and
  // maximized again if it was, unless the shortcut asks for something else.
  g_dir = DataDir();
  const std::string place = g_dir.empty() ? std::string() : ReadAll(g_dir + L"\\window.bin");
  WINDOWPLACEMENT wp{};
  if (place.size() == sizeof wp) std::memcpy(&wp, place.data(), sizeof wp);
  if (wp.length == sizeof wp) {
    if (wp.showCmd == SW_SHOWMAXIMIZED && (show == SW_SHOWNORMAL || show == SW_SHOWDEFAULT)) show = SW_SHOWMAXIMIZED;
    wp.showCmd = SW_HIDE;
    wp.flags = 0;
    SetWindowPlacement(g_hwnd, &wp);
  }
  ShowWindow(g_hwnd, show);
  UpdateWindow(g_hwnd);

  HRESULT hr = CreateCoreWebView2EnvironmentWithOptions(
      nullptr, g_dir.empty() ? nullptr : g_dir.c_str(), nullptr,
      Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler>(OnEnvironment).Get());
  if (FAILED(hr)) {
    Fatal(kNeedRuntime);
    return 1;
  }

  MSG msg;
  while (GetMessageW(&msg, nullptr, 0, 0)) {
    TranslateMessage(&msg);
    DispatchMessageW(&msg);
  }
  return (int)msg.wParam;
}
