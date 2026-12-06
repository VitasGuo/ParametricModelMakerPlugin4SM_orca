/**
 * Model Lab 原生 WebView2 宿主。
 *
 * 由 install.ps1 用 .NET Framework csc 编译，local-proxy.mjs 按需启动。
 * 用 CreateCoreWebView2ControllerAsync(Orca 主窗口句柄) 把独立的 WebView2
 * 直接嵌入 Orca 内容区：外部站点因此是「第一方」上下文，Cookie / localStorage
 * 存在独立持久 profile 中，刷新 Orca 或重启 helper 都不会丢登录。
 *
 * 与代理的约定（都在 %LOCALAPPDATA%\ParametricModelMaker4SM_orca）：
 * - native-command.json：{ seq, action: "open"|"hide"|"close", url? }
 * - native-status.json：{ pid, ready, visible, url, error? }
 *
 * 不能使用 WinForms Form 重父化：.NET 会把 Form 挂到线程 parking window，
 * 必须直接拿 Orca HWND 创建 WebView2 controller（见 traps #54）。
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

    [DllImport("user32.dll")]
    static extern bool GetClientRect(IntPtr hWnd, out RECT rect);
    [DllImport("user32.dll")]
    static extern uint GetDpiForWindow(IntPtr hWnd);
    [DllImport("user32.dll")]
    static extern bool IsWindow(IntPtr hWnd);
    [DllImport("user32.dll")]
    static extern bool IsIconic(IntPtr hWnd);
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

    static IntPtr orcaHwnd;
    static IntPtr webviewChild;
    static CoreWebView2Controller controller;
    static Timer timer;
    static readonly JavaScriptSerializer json = new JavaScriptSerializer();
    static readonly string appDir = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "ParametricModelMaker4SM_orca");
    static readonly string commandPath = Path.Combine(appDir, "native-command.json");
    static readonly string statusPath = Path.Combine(appDir, "native-status.json");
    static readonly string profileDir = Path.Combine(appDir, "native-webview2");
    static readonly string logPath = Path.Combine(Path.GetTempPath(), "model-lab-native.log");

    static bool ready;
    static bool visible;
    static string currentUrl = "";
    static string lastError = "";
    static long lastSeq;
    static string initialUrl = "";

    [STAThread]
    static void Main(string[] args)
    {
        try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch { }
        if (args.Length > 0) initialUrl = args[0];
        Log("start pid=" + Process.GetCurrentProcess().Id + " initial=" + initialUrl);
        Directory.CreateDirectory(appDir);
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
        pump.Load += delegate { InitWebView(); };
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

    static async void InitWebView()
    {
        try
        {
            Directory.CreateDirectory(profileDir);
            Log("creating env");
            var env = await CoreWebView2Environment.CreateAsync(null, profileDir);
            Log("creating controller");
            controller = await env.CreateCoreWebView2ControllerAsync(orcaHwnd);
            controller.IsVisible = false;
            FindWebViewChild();
            ready = true;
            lastError = "";
            Log("controller ready");
            WriteStatus();
            if (!string.IsNullOrEmpty(initialUrl)) OpenUrl(initialUrl);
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
            if (visible && !IsIconic(orcaHwnd))
            {
                ApplyBounds();
                if (webviewChild == IntPtr.Zero) FindWebViewChild();
                BringToFront();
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
        string url = Convert.ToString(cmd.ContainsKey("url") ? cmd["url"] : "");
        Log("command " + action + " " + url);

        if (action == "open")
        {
            if (!string.IsNullOrEmpty(url)) OpenUrl(url);
        }
        else if (action == "hide")
        {
            Hide();
        }
        else if (action == "close")
        {
            Shutdown();
        }
    }

    static void OpenUrl(string url)
    {
        try
        {
            if (controller == null) return;
            if (!string.Equals(currentUrl, url, StringComparison.OrdinalIgnoreCase))
            {
                controller.CoreWebView2.Navigate(url);
                currentUrl = url;
            }
            visible = true;
            controller.IsVisible = true;
            if (webviewChild != IntPtr.Zero) ShowWindow(webviewChild, SW_SHOW);
            ApplyBounds();
            BringToFront();
            Log("open " + url);
        }
        catch (Exception ex)
        {
            lastError = ex.Message;
            Log("open error: " + ex);
        }
    }

    static void Hide()
    {
        visible = false;
        try { if (controller != null) controller.IsVisible = false; } catch { }
        if (webviewChild != IntPtr.Zero) ShowWindow(webviewChild, SW_HIDE);
        Log("hide");
    }

    static void Shutdown()
    {
        try { if (controller != null) controller.Close(); } catch { }
        try { timer.Stop(); } catch { }
        WriteStatus();
        Application.Exit();
    }

    static Rectangle CalcBounds()
    {
        RECT r;
        GetClientRect(orcaHwnd, out r);
        uint dpi = GetDpiForWindow(orcaHwnd);
        // Orca 2.4.2 顶部工具栏约 66 CSS px（截图量测：客户区内 83px @ DPI 120）。
        // 原生 WebView2 从工具栏下沿开始，保留 Orca 的文件/准备/预览等控件。
        int top = (int)Math.Round(66.0 * dpi / 96.0);
        int sidebar = (int)Math.Round(262.0 * dpi / 96.0);
        int w = Math.Max(200, r.Right - sidebar);
        int h = Math.Max(200, r.Bottom - top);
        return new Rectangle(sidebar, top, w, h);
    }

    static void ApplyBounds()
    {
        if (controller == null) return;
        try { controller.Bounds = CalcBounds(); }
        catch (Exception ex) { lastError = "Bounds: " + ex.Message; }
    }

    static void FindWebViewChild()
    {
        uint self = (uint)Process.GetCurrentProcess().Id;
        EnumChildWindows(orcaHwnd, delegate(IntPtr hWnd, IntPtr lParam)
        {
            uint pid;
            GetWindowThreadProcessId(hWnd, out pid);
            if (pid == self)
            {
                var sb = new StringBuilder(256);
                GetClassName(hWnd, sb, sb.Capacity);
                string cls = sb.ToString();
                if (cls.IndexOf("Chrome_WidgetWin", StringComparison.OrdinalIgnoreCase) >= 0)
                {
                    webviewChild = hWnd;
                    Log("child=" + hWnd + " class=" + cls);
                }
            }
            return true;
        }, IntPtr.Zero);
    }

    static void BringToFront()
    {
        if (webviewChild == IntPtr.Zero) return;
        SetWindowPos(webviewChild, IntPtr.Zero, 0, 0, 0, 0,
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
            status["url"] = currentUrl;
            status["error"] = lastError;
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
