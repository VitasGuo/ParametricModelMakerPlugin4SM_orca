/**
 * Snapmaker Orca WebView 侧栏集成插件 - 原生 WebView2 宿主。
 *
 * 一个进程内两个 WebView2 controller，均嵌入 Orca 内容区：
 * - app：AI 参数化模型（本地 /web/flutter_web/model-lab/index.html，持久 profile）
 * - external：Snapmaker Lab / 腾讯混元 3D 等外部站点（独立持久 profile）
 * 切换标签只 show/hide，不导航，避免 App 重新加载丢当前项目/对话。
 *
 * 控制协议（%LOCALAPPDATA%\ParametricModelMaker4SM_orca）：
 * - native-command.json：{ seq, action: "open"|"hide"|"close", target: "app"|"external", url? }
 * - native-status.json：{ pid, ready, visible, target, url, error, ts }
 * - native-seed.json（可选）：首次加载 App 前注入的 localStorage { key: value }
 *
 * 设计要点见 traps #54：不要用 WinForms Form 重父化；直接拿 Orca HWND 创建
 * CoreWebView2Controller；在 WinForms 消息循环里初始化以保证 UI 线程。
 */
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

class ModelLabNativeHost
{
    [StructLayout(LayoutKind.Sequential)]
    struct RECT { public int Left, Top, Right, Bottom; }

    // GetGUIThreadInfo 用：判断键盘焦点是否还在插件自己的 WebView2 里。
    [StructLayout(LayoutKind.Sequential)]
    struct GUITHREADINFO
    {
        public int cbSize;
        public int flags;
        public IntPtr hwndActive;
        public IntPtr hwndFocus;
        public IntPtr hwndCapture;
        public IntPtr hwndMenuOwner;
        public IntPtr hwndMoveSize;
        public IntPtr hwndCaret;
        public RECT rcCaret;
    }

    [DllImport("user32.dll")]
    static extern bool GetClientRect(IntPtr hWnd, out RECT rect);
    [DllImport("user32.dll")]
    static extern uint GetDpiForWindow(IntPtr hWnd);
    [DllImport("user32.dll")]
    static extern bool IsWindow(IntPtr hWnd);
    [DllImport("user32.dll")]
    static extern bool IsIconic(IntPtr hWnd);
    [DllImport("user32.dll")]
    static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")]
    static extern IntPtr GetFocus();
    [DllImport("user32.dll")]
    static extern IntPtr SetFocus(IntPtr hWnd);
    [DllImport("user32.dll")]
    static extern bool IsChild(IntPtr hWndParent, IntPtr hWnd);
    [DllImport("user32.dll")]
    static extern bool GetGUIThreadInfo(uint idThread, ref GUITHREADINFO info);
    [DllImport("user32.dll")]
    static extern bool ShowWindow(IntPtr hWnd, int cmd);
    [DllImport("user32.dll")]
    static extern bool SetProcessDpiAwarenessContext(IntPtr value);
    [DllImport("user32.dll")]
    static extern bool EnumChildWindows(IntPtr parent, EnumProc callback, IntPtr param);
    [DllImport("user32.dll")]
    static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern int GetClassName(IntPtr hWnd, StringBuilder name, int max);
    [DllImport("user32.dll")]
    static extern bool SetWindowPos(IntPtr hWnd, IntPtr insertAfter, int x, int y, int cx, int cy, uint flags);

    delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);

    const uint SWP_NOSIZE = 0x0001;
    const uint SWP_NOMOVE = 0x0002;
    const uint SWP_NOACTIVATE = 0x0010;
    const uint SWP_SHOWWINDOW = 0x0040;
    const int SW_HIDE = 0;
    const int SW_SHOW = 5;
    const double TopChromeCss = 68.0;
    const double SidebarCss = 262.0;
    // 外部页面底部让出插件统一底栏（24 CSS px）；App 页用自带底栏，不额外让位
    const double FooterCss = 24.0;

    static IntPtr orcaHwnd;
    static CoreWebView2Controller appController;
    static CoreWebView2Controller extController;
    static IntPtr appChild;
    static IntPtr extChild;
    static Timer timer;
    static readonly JavaScriptSerializer json = new JavaScriptSerializer();
    static readonly string appDir = Environment.GetEnvironmentVariable("MODEL_LAB_NATIVE_DIR")
        ?? Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "ParametricModelMaker4SM_orca");
    static readonly string commandPath = Path.Combine(appDir, "native-command.json");
    static readonly string statusPath = Path.Combine(appDir, "native-status.json");
    static readonly string seedPath = Path.Combine(appDir, "native-seed.json");
    static readonly string seedAppliedFlag = Path.Combine(appDir, "native-seed-applied.txt");
    static readonly string appProfile = Path.Combine(appDir, "native-webview2-app");
    static readonly string extProfile = Path.Combine(appDir, "native-webview2");
    static readonly string logPath = Path.Combine(Path.GetTempPath(), "model-lab-native.log");

    static bool ready;
    static bool visible;
    static string activeTarget = "";
    static string appUrl = "";
    static string extUrl = "";
    static bool appLoaded;
    static bool extLoaded;
    static string appSeedScriptId;
    static long lastSeq;
    static string lastError = "";
    // 显示网页后先给 WebView2 焦点；用户点击 Orca 自己的标签/侧栏时焦点会移走。
    static DateTime lastShowUtc = DateTime.MinValue;
    static int orcaFocusTicks;
    // SetFocus 失败时不启用原生焦点收起，避免一显示就误隐藏。
    static bool focusAcquired;

    [STAThread]
    static void Main(string[] args)
    {
        try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch { }
        Log("start pid=" + Process.GetCurrentProcess().Id);
        Directory.CreateDirectory(appDir);
        // 已应用过种子的旧 seed 文件不再需要，避免明文配置长期残留
        if (File.Exists(seedPath) && File.Exists(seedAppliedFlag))
        {
            try { File.Delete(seedPath); } catch { }
        }
        WriteStatus();

        orcaHwnd = FindOrcaWindow();
        Log("orca=" + orcaHwnd);
        if (orcaHwnd == IntPtr.Zero)
        {
            lastError = "Snapmaker Orca window not found";
            WriteStatus();
            return;
        }

        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);

        timer = new Timer();
        timer.Interval = 300;
        timer.Tick += delegate { Tick(); };
        timer.Start();

        var pump = new Form();
        pump.ShowInTaskbar = false;
        pump.FormBorderStyle = FormBorderStyle.None;
        pump.StartPosition = FormStartPosition.Manual;
        pump.Location = new Point(-4000, -4000);
        pump.Size = new Size(1, 1);
        pump.Opacity = 0;
        pump.Load += delegate { InitWebViews(); };
        Application.Run(pump);
    }

    static IntPtr FindOrcaWindow()
    {
        IntPtr fallback = IntPtr.Zero;
        foreach (Process p in Process.GetProcessesByName("snapmaker-orca"))
        {
            if (p.MainWindowHandle != IntPtr.Zero)
            {
                if (p.MainWindowTitle.IndexOf("Snapmaker", StringComparison.OrdinalIgnoreCase) >= 0)
                    return p.MainWindowHandle;
                fallback = p.MainWindowHandle;
            }
        }
        return fallback;
    }

    static async void InitWebViews()
    {
        try
        {
            Directory.CreateDirectory(appProfile);
            Directory.CreateDirectory(extProfile);
            var known = GetChildHandles();
            Log("creating app controller");
            appController = await CreateController(appProfile, "app");
            appChild = FindNewChild(known);
            if (appChild != IntPtr.Zero) known.Add(appChild);
            Log("creating external controller");
            extController = await CreateController(extProfile, "external");
            extChild = FindNewChild(known);
            ready = appController != null && extController != null;
            lastError = ready ? "" : "WebView2 controller creation failed";
            Log("controllers ready appChild=" + appChild + " extChild=" + extChild);
            WriteStatus();
        }
        catch (Exception ex)
        {
            lastError = ex.Message;
            ready = false;
            Log("webview error: " + ex);
            WriteStatus();
            Application.Exit();
        }
    }

    static async System.Threading.Tasks.Task<CoreWebView2Controller> CreateController(string profile, string tag)
    {
        var env = await CoreWebView2Environment.CreateAsync(null, profile);
        var controller = await env.CreateCoreWebView2ControllerAsync(orcaHwnd);
        controller.IsVisible = false;
        controller.Bounds = CalcBounds(tag == "external");
        AttachEvents(controller, tag);
        Log("controller " + tag + " created");
        return controller;
    }

    static void AttachEvents(CoreWebView2Controller controller, string tag)
    {
        controller.GotFocus += delegate { focusAcquired = true; };
        var core = controller.CoreWebView2;
        core.NewWindowRequested += delegate(object sender, CoreWebView2NewWindowRequestedEventArgs e)
        {
            e.Handled = true;
            OpenInSystemBrowser(e.Uri);
        };
        core.DownloadStarting += delegate(object sender, CoreWebView2DownloadStartingEventArgs e)
        {
            try
            {
                e.ResultFilePath = UniqueDownloadPath(e.ResultFilePath);
                e.Handled = true;
                Log("download " + e.ResultFilePath);
            }
            catch (Exception ex)
            {
                Log("download error: " + ex.Message);
            }
        };
    }

    static string UniqueDownloadPath(string suggested)
    {
        string name = string.IsNullOrEmpty(suggested) ? "model-lab-download" : Path.GetFileName(suggested);
        if (string.IsNullOrEmpty(name)) name = "model-lab-download";
        string dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads");
        Directory.CreateDirectory(dir);
        string path = Path.Combine(dir, name);
        if (!File.Exists(path)) return path;
        string stem = Path.GetFileNameWithoutExtension(name);
        string ext = Path.GetExtension(name);
        for (int i = 1; i < 1000; i++)
        {
            path = Path.Combine(dir, stem + " (" + i + ")" + ext);
            if (!File.Exists(path)) return path;
        }
        return Path.Combine(dir, Guid.NewGuid().ToString("N") + ext);
    }

    static void OpenInSystemBrowser(string url)
    {
        try
        {
            Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
        }
        catch (Exception ex)
        {
            Log("open browser error: " + ex.Message);
        }
    }

    static void Tick()
    {
        if (!IsWindow(orcaHwnd))
        {
            Shutdown();
            return;
        }
        if (ready)
        {
            ProcessCommand();
            if (appChild == IntPtr.Zero || extChild == IntPtr.Zero)
            {
                var known = new HashSet<IntPtr>();
                if (appChild != IntPtr.Zero) known.Add(appChild);
                if (extChild != IntPtr.Zero) known.Add(extChild);
                IntPtr found = FindNewChild(known);
                if (found != IntPtr.Zero)
                {
                    if (appChild == IntPtr.Zero) appChild = found;
                    else if (extChild == IntPtr.Zero) extChild = found;
                }
            }
            if (visible && !IsIconic(orcaHwnd))
            {
                ApplyBounds();
                BringActiveToFront();
                CheckOrcaFocus();
            }
        }
        WriteStatus();
    }

    static void ProcessCommand()
    {
        if (!File.Exists(commandPath)) return;
        string text;
        try { text = File.ReadAllText(commandPath); }
        catch { return; }
        if (string.IsNullOrWhiteSpace(text)) return;

        Dictionary<string, object> cmd;
        try { cmd = json.Deserialize<Dictionary<string, object>>(text); }
        catch (Exception ex) { lastError = "Invalid command: " + ex.Message; return; }
        if (cmd == null) return;

        long seq = 0;
        object seqValue;
        if (cmd.TryGetValue("seq", out seqValue)) long.TryParse(Convert.ToString(seqValue), out seq);
        if (seq != 0 && seq == lastSeq) return;
        lastSeq = seq;

        string action = Convert.ToString(cmd.ContainsKey("action") ? cmd["action"] : "");
        string target = Convert.ToString(cmd.ContainsKey("target") ? cmd["target"] : "external");
        string url = Convert.ToString(cmd.ContainsKey("url") ? cmd["url"] : "");
        Log("command " + action + " target=" + target + " url=" + url);

        if (action == "open")
        {
            if (target == "app") OpenApp(url);
            else OpenExternal(url);
        }
        else if (action == "hide")
        {
            HideAll();
        }
        else if (action == "close")
        {
            Shutdown();
        }
    }

    static async void OpenApp(string url)
    {
        if (appController == null || string.IsNullOrEmpty(url)) return;
        if (!appLoaded)
        {
            appLoaded = true;
            appUrl = url;
            await ApplySeedBeforeAppLoad();
            appController.CoreWebView2.Navigate(url);
            Log("navigate app " + url);
        }
        else if (!string.Equals(appUrl, url, StringComparison.OrdinalIgnoreCase))
        {
            appUrl = url;
            appController.CoreWebView2.Navigate(url);
            Log("navigate app " + url);
        }
        ShowTarget("app");
    }

    static void OpenExternal(string url)
    {
        if (extController == null || string.IsNullOrEmpty(url)) return;
        if (!extLoaded)
        {
            extLoaded = true;
            extUrl = url;
            extController.CoreWebView2.Navigate(url);
            Log("navigate external " + url);
        }
        else if (!string.Equals(extUrl, url, StringComparison.OrdinalIgnoreCase))
        {
            extUrl = url;
            extController.CoreWebView2.Navigate(url);
            Log("navigate external " + url);
        }
        ShowTarget("external");
    }

    static async System.Threading.Tasks.Task ApplySeedBeforeAppLoad()
    {
        if (!File.Exists(seedPath) || File.Exists(seedAppliedFlag)) return;
        try
        {
            string text = File.ReadAllText(seedPath);
            var seed = json.Deserialize<Dictionary<string, object>>(text);
            if (seed == null || seed.Count == 0) return;
            var data = new Dictionary<string, string>();
            foreach (var pair in seed)
            {
                if (pair.Value != null) data[pair.Key] = Convert.ToString(pair.Value);
            }
            if (data.Count == 0) return;
            string script = "(function(){try{var s=" + json.Serialize(data) +
                ";for(var k in s){localStorage.setItem(k,s[k]);}}catch(e){}})();";
            var core = appController.CoreWebView2;
            var navHandler = default(EventHandler<CoreWebView2NavigationCompletedEventArgs>);
            navHandler = delegate(object sender, CoreWebView2NavigationCompletedEventArgs e)
            {
                core.NavigationCompleted -= navHandler;
                if (!e.IsSuccess) return;
                try
                {
                    if (!string.IsNullOrEmpty(appSeedScriptId))
                        core.RemoveScriptToExecuteOnDocumentCreated(appSeedScriptId);
                }
                catch { }
                appSeedScriptId = null;
                try
                {
                    File.WriteAllText(seedAppliedFlag, DateTime.Now.ToString("s"));
                    File.Delete(seedPath);
                }
                catch { }
                Log("app seed applied");
            };
            core.NavigationCompleted += navHandler;
            appSeedScriptId = await core.AddScriptToExecuteOnDocumentCreatedAsync(script);
            Log("app seed prepared keys=" + data.Count);
        }
        catch (Exception ex)
        {
            lastError = "Seed: " + ex.Message;
            Log("seed error: " + ex);
        }
    }

    static void ShowTarget(string target)
    {
        activeTarget = target;
        visible = true;
        orcaFocusTicks = 0;
        lastShowUtc = DateTime.UtcNow;
        focusAcquired = false;
        ApplyBounds();
        if (appChild != IntPtr.Zero) ShowWindow(appChild, target == "app" ? SW_SHOW : SW_HIDE);
        if (extChild != IntPtr.Zero) ShowWindow(extChild, target == "external" ? SW_SHOW : SW_HIDE);
        try { if (appController != null) appController.IsVisible = target == "app"; } catch { }
        try { if (extController != null) extController.IsVisible = target == "external"; } catch { }
        BringActiveToFront();
        FocusActive(target);
        Log("show " + target + " appChild=" + appChild + " extChild=" + extChild);
    }

    /** 让 WebView2 接管键盘焦点，用户之后点 Orca 标签时焦点会移回 Orca UI。 */
    static void FocusActive(string target)
    {
        IntPtr child = target == "app" ? appChild : extChild;
        if (child == IntPtr.Zero) return;
        CoreWebView2Controller controller = target == "app" ? appController : extController;
        try
        {
            if (controller != null) controller.MoveFocus(CoreWebView2MoveFocusReason.Programmatic);
        }
        catch { }
        try { SetFocus(child); } catch { }
        focusAcquired = FocusInside(child, GetFocus());
        Log("focus " + target + " acquired=" + focusAcquired);
    }

    /**
     * 只有“插件网页占据焦点”时才保持显示。
     * Orca 是 Flutter canvas，内部切标签不一定改 URL，也不一定派发 DOM pointerdown；
     * 但用户点击 Orca 顶部/左侧标签时键盘焦点一定回到 Orca UI，这里据此收起。
     * 连续两拍（约 600ms）确认，避免切换插件标签时误收起。
     */
    static void CheckOrcaFocus()
    {
        if (!visible) { orcaFocusTicks = 0; return; }
        if ((DateTime.UtcNow - lastShowUtc).TotalMilliseconds < 900) { orcaFocusTicks = 0; return; }
        if (GetForegroundWindow() != orcaHwnd) { orcaFocusTicks = 0; return; }

        IntPtr activeChild = activeTarget == "app" ? appChild : extChild;
        if (FocusInside(activeChild, GetForegroundFocus()) || FocusInside(activeChild, GetFocus()))
        {
            focusAcquired = true;
            orcaFocusTicks = 0;
            return;
        }
        // SetFocus 没成功时不要自动收起，退回插件侧 pointerdown / focus / keydown 兜底。
        if (!focusAcquired) { orcaFocusTicks = 0; return; }
        orcaFocusTicks++;
        if (orcaFocusTicks < 2) return;
        orcaFocusTicks = 0;
        Log("hide: orca ui focused");
        HideAll();
    }

    static bool FocusInside(IntPtr root, IntPtr focus)
    {
        if (root == IntPtr.Zero || focus == IntPtr.Zero) return false;
        return focus == root || IsChild(root, focus);
    }

    static IntPtr GetForegroundFocus()
    {
        IntPtr fg = GetForegroundWindow();
        if (fg == IntPtr.Zero) return IntPtr.Zero;
        uint pid;
        uint tid = GetWindowThreadProcessId(fg, out pid);
        if (tid == 0) return IntPtr.Zero;
        GUITHREADINFO info = new GUITHREADINFO();
        info.cbSize = Marshal.SizeOf(typeof(GUITHREADINFO));
        if (!GetGUIThreadInfo(tid, ref info)) return IntPtr.Zero;
        return info.hwndFocus;
    }

    static void HideAll()
    {
        visible = false;
        try { if (appController != null) appController.IsVisible = false; } catch { }
        try { if (extController != null) extController.IsVisible = false; } catch { }
        if (appChild != IntPtr.Zero) ShowWindow(appChild, SW_HIDE);
        if (extChild != IntPtr.Zero) ShowWindow(extChild, SW_HIDE);
        Log("hide all");
    }

    static void Shutdown()
    {
        try { if (appController != null) appController.Close(); } catch { }
        try { if (extController != null) extController.Close(); } catch { }
        try { timer.Stop(); } catch { }
        WriteStatus();
        Application.Exit();
    }

    static Rectangle CalcBounds(bool reserveFooter)
    {
        RECT r;
        GetClientRect(orcaHwnd, out r);
        uint dpi = GetDpiForWindow(orcaHwnd);
        int top = (int)Math.Round(TopChromeCss * dpi / 96.0);
        int sidebar = (int)Math.Round(SidebarCss * dpi / 96.0);
        int footer = reserveFooter ? (int)Math.Round(FooterCss * dpi / 96.0) : 0;
        int w = Math.Max(200, r.Right - sidebar);
        int h = Math.Max(200, r.Bottom - top - footer);
        return new Rectangle(sidebar, top, w, h);
    }

    static void ApplyBounds()
    {
        var appBounds = CalcBounds(false);
        var extBounds = CalcBounds(true);
        try { if (appController != null) appController.Bounds = appBounds; } catch (Exception ex) { lastError = "app bounds: " + ex.Message; }
        try { if (extController != null) extController.Bounds = extBounds; } catch (Exception ex) { lastError = "external bounds: " + ex.Message; }
    }

    static HashSet<IntPtr> GetChildHandles()
    {
        var set = new HashSet<IntPtr>();
        uint self = (uint)Process.GetCurrentProcess().Id;
        EnumChildWindows(orcaHwnd, delegate(IntPtr hWnd, IntPtr lParam)
        {
            uint pid;
            GetWindowThreadProcessId(hWnd, out pid);
            if (pid == self)
            {
                var sb = new StringBuilder(256);
                GetClassName(hWnd, sb, sb.Capacity);
                if (sb.ToString().IndexOf("Chrome_WidgetWin", StringComparison.OrdinalIgnoreCase) >= 0)
                    set.Add(hWnd);
            }
            return true;
        }, IntPtr.Zero);
        return set;
    }

    static IntPtr FindNewChild(HashSet<IntPtr> known)
    {
        foreach (IntPtr handle in GetChildHandles())
        {
            if (!known.Contains(handle)) return handle;
        }
        return IntPtr.Zero;
    }

    static void BringActiveToFront()
    {
        IntPtr child = activeTarget == "app" ? appChild : extChild;
        if (child == IntPtr.Zero) return;
        SetWindowPos(child, IntPtr.Zero, 0, 0, 0, 0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW);
    }

    static void WriteStatus()
    {
        try
        {
            var status = new Dictionary<string, object>();
            status["pid"] = Process.GetCurrentProcess().Id;
            status["ready"] = ready;
            status["visible"] = visible;
            status["target"] = activeTarget;
            status["url"] = activeTarget == "app" ? appUrl : extUrl;
            status["error"] = lastError;
            status["seedApplied"] = File.Exists(seedAppliedFlag);
            status["ts"] = (long)(DateTime.UtcNow - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalMilliseconds;
            File.WriteAllText(statusPath, json.Serialize(status));
        }
        catch { }
    }

    static void Log(string s)
    {
        try
        {
            File.AppendAllText(logPath,
                DateTime.Now.ToString("HH:mm:ss") + " " + s + Environment.NewLine);
        }
        catch { }
    }
}
