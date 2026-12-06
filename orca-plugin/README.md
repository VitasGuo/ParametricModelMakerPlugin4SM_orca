# Snapmaker Orca WebView 侧栏集成插件（技术说明）

把 Snapmaker 生态与常用 3D 网页作为**原生 WebView2 标签**集成进 Snapmaker Orca 的
Flutter Web 界面。插件不修改 Flutter JS，只在 `resources/web/flutter_web/index.html`
注入一个 overlay 脚本，并通过本地代理控制一个原生 WebView2 helper。

> 这不是 Snapmaker 官方插件 API。Orca 的 Flutter 界面是编译后的 canvas，没有 DOM 级
> 扩展点；本插件通过固定定位的标签模拟原生标签。安装需要管理员权限，卸载会恢复备份。

## 标签

| # | 标签 | 地址 |
|---|---|---|
| 1 | AI 参数化模型 / AI Parametric Model | `/web/flutter_web/model-lab/index.html`（本地） |
| 2 | Snapmaker Lab | `https://space.snapmaker.cn/lab` |
| 3 | Snapmaker 论坛 / Snapmaker Forum | `https://forum.snapmaker.com/` |
| 4 | 腾讯混元 3D / Tencent Hunyuan 3D | `https://3d.hunyuan.tencent.com/studio/creation/model/high` |
| 5 | MakerWorld | `https://makerworld.com.cn/zh` |
| 6 | MakerLab | `https://makerworld.com.cn/zh/makerlab?from=navbar` |

英文界面显示英文标签。标签表集中在 `plugin.js` 的 `CONFIG.tabs`；新增站点时还要把域名
加入 `local-proxy.mjs` 的 `OPEN_HOSTS`（`/open` 系统浏览器兜底使用同一白名单）。

## 安装

1. 如缺少 `dist/`，自动 `npm install` + `npm run build`；否则直接使用仓库内置 `dist/`。
2. 自动查找 Orca：运行中进程 → 卸载注册表 → 常见安装路径 → 手动输入。
3. 部署本地 AI 代理到 `%LOCALAPPDATA%\ParametricModelMaker4SM_orca`，启动并加入开机启动。
4. 复制静态资源与 `plugin.js` 到 `resources\web\flutter_web\model-lab\`；
   复制 WebView2 SDK，并用系统 `csc.exe` 编译 `ModelLabNative.exe` 到
   `%LOCALAPPDATA%\ParametricModelMaker4SM_orca`。
5. 备份 `index.html` 为 `index.html.model-lab-backup`，注入：
   `<script src="/web/flutter_web/model-lab/plugin.js"></script>`。
6. 校验（包括确认旧的 `model-lab-sw.js` 已删除）并重启 Orca。

卸载时恢复 `index.html` 备份、删除插件资源、停止代理、移除开机启动项。

## 为什么完全不用 iframe / Service Worker

Orca 主页面响应带 `Cross-Origin-Embedder-Policy: credentialless`，嵌套 iframe 必须自行
声明 COEP 或使用 `credentialless`。但 Chromium 的 `credentialless` iframe 是
「空 Cookie / 临时存储」上下文，刷新后 localStorage 与登录必然丢失；普通同源 iframe
又过不了 Orca 的 COEP。

beta.9 曾用同源 Service Worker 给 App iframe 补 COEP，但外部站点无法修改响应头，登录
仍只能维持一个会话。beta.13 起所有标签都直接由原生 WebView2 承载：

- 外部站点是独立第一方上下文，Cookie / localStorage 跨刷新 / 重启保留；
- 不再需要 Service Worker；
- helper 不可用时显示错误卡（重试 / 在浏览器打开），不回退 iframe。

旧版本注册的 `model-lab-sw.js` 会在插件启动时通过
`navigator.serviceWorker.getRegistrations()` 注销；安装脚本也会删除目标目录中的旧文件。

## 原生 WebView2 helper

`native/NativeHost.cs` 是安装时用 `csc.exe` 编译的 WinForms 消息泵程序，
在同一个进程里创建两个 `CoreWebView2Controller`：

| controller | profile | 加载内容 |
|---|---|---|
| `appController` | `%LOCALAPPDATA%\...\native-webview2-app` | 本地 `/web/flutter_web/model-lab/index.html` |
| `extController` | `%LOCALAPPDATA%\...\native-webview2` | Snapmaker Lab / 论坛 / 混元 / MakerWorld / MakerLab |

关键实现：

- 直接 `CoreWebView2Environment.CreateAsync(null, profile)` +
  `CreateCoreWebView2ControllerAsync(Orca 主窗口 HWND)`，不用 WinForms `SetParent`
  （.NET 会把 Form 挂到线程 parking window，父窗口不是 Orca）。
- WebView2 子窗口类名是 `Chrome_WidgetWin_0`；helper 按进程 ID 在 Orca 子窗口中查找，
  并用 `SetWindowPos(HWND_TOP, SWP_NOMOVE|SWP_NOSIZE|SWP_NOACTIVATE)` 置顶，
  否则会被 Flutter 内容盖住。
- **定位**：左侧让出 262 CSS px 侧栏；顶部从 66 CSS px（Orca 工具栏下沿）开始；
  高度 = 客户区高度 - top；宽度 = 客户区宽度 - 侧栏。所有尺寸按 DPI 缩放。
- **切标签**：只 `IsVisible` / `ShowWindow`，不导航；App 当前项目 / 对话不会重载。
- 同一个外部 controller 在切换不同外部站点时会导航：登录 profile 保留，但该站点页面
  内状态会重置。
- `DownloadStarting`：保存到系统「下载」目录（`ResultFilePath` + `Handled=true`）。
- `NewWindowRequested`：交给系统默认浏览器打开。
- Orca 最小化时客户区尺寸为 0，helper 不能可靠定位；因此安装器用
  `explorer.exe` 以普通用户身份重启 Orca，避免管理员（高完整性）进程导致无法嵌入。

## 控制协议

本地代理与 helper 通过 `%LOCALAPPDATA%\ParametricModelMaker4SM_orca` 下的 JSON 文件通信：

- `native-command.json`：`{ seq, action: "open" | "hide" | "close", target: "app" | "external", url }`
- `native-status.json`：
  `{ pid, ready, visible, target, url, error, seedApplied, ts }`
- `native-seed.json`：首次 App 加载前注入的 localStorage 数据
- `native-seed-applied.txt`：seed 已应用标记

helper 每 300 ms 轮询指令并回写状态。插件只与本地代理通信：

- `POST /native/open`：校验 `target` 与 URL，必要时启动 helper，等待 `ready` 后返回。
- `POST /native/hide` / `/native/close`：收起 / 关闭原生窗口。
- `POST /native/seed`：写入一次性迁移数据（上限 8 MB）。
- `GET /native/status`：读取 helper 状态。

### 首次数据迁移

插件从 Orca 页面的 localStorage 收集旧 `model-lab-web:*`（config / projects / history /
lang，排除 logs 与 corrupt-backup），发给 `/native/seed`。helper 在首次加载 App 前用
`AddScriptToExecuteOnDocumentCreatedAsync` 写入新 profile 的 localStorage，首次
`NavigationCompleted` 成功后删除注入脚本与 seed 文件，并写 `native-seed-applied.txt`。
插件用 `model-lab-native:app-seeded` 防止重复发送。CJK 字体的 IndexedDB 不在迁移范围，
需要在原生 App 中重新上传。

## 标签定位

| 项 | 值 |
|---|---|
| 左侧栏宽度 | 262 CSS px（截图 327 物理 px / DPR 1.25） |
| 原生标签底部 | 359 CSS px（Orca 2.4.2 登录后 4 个原生标签：171 + 4 × 47） |
| 预留槽位 | 3 个标签高度（3 × 47 = 141 CSS px） |
| 插件标签 top | 500 / 547 / 594 / 641 / 688 / 735 CSS px |
| 标签高度 | 47 CSS px |
| 图标左边距 | 42 CSS px；文本左缘 65 CSS px（与 Orca 原生标签对齐） |
| 标签容器 | `#model-lab-orca-tabs`；窗口较矮时 `max-height` + 纵向滚动 |
| 页面承载 | 全部为原生 WebView2（无 iframe、无 panel） |

## 错误处理

- 打开失败（代理未运行 / helper 未编译 / WebView2 初始化失败 / URL 不在白名单）时，
  内容区显示错误卡：错误详情 + 「重试」；外部站点额外提供「在浏览器打开」。
- 再次点击当前标签或点击 Orca 其它区域会收起原生窗口。
- 错误卡不使用 iframe，因此不会触发 COEP，也不会造成登录态分裂。

## 本地 AI 代理

`local-proxy.mjs` 监听 `127.0.0.1:17329`：

- `POST /proxy`：`{ url, headers, body }`，只转发 AI 白名单域名，不存储 API Key。
- `POST /open`：`{ url }`，用系统默认浏览器打开白名单站点。
- `GET /health`：探活。
- 原生 helper 控制接口见上文。

安装器把它复制到 `%LOCALAPPDATA%\ParametricModelMaker4SM_orca`，通过
`wscript.exe` 隐藏启动，并在启动目录创建快捷方式。

## 不修改 Program Files 的开发验证

```bash
npm run build
npm run orca:proxy
```

打开 `http://127.0.0.1:31001/web/flutter_web/home?locale=zh-CN&dark_model=1`。
开发代理转发到正在运行的 `127.0.0.1:30996`，注入 `plugin.js`，并从 `dist` 提供静态资源。

## 已知限制

- 标签是 DOM overlay，不是 Flutter 内部导航状态；Orca 改版或侧栏宽度变化时需要调整
  `plugin.js` 里的 `sidebarWidth` / `nativeTabsBottom` / `reservedSlots`。
- 所有标签依赖原生 helper；`csc.exe` 或 WebView2 Runtime 缺失时无法打开页面。
- App 与外部站点各一个 controller；外部站点之间切换会导航。
- 深色主题：当前按浅色 Orca 主题适配。
- 第三方站点的可用性、登录策略与页面结构由站点自身决定。

## 文件

- `plugin.js`：六个 overlay 标签，调用本地代理打开 / 收起原生 WebView2。
- `native/NativeHost.cs`：原生 WebView2 宿主源码（安装时编译）。
- `native/Microsoft.Web.WebView2.Core.dll` / `native/WebView2Loader.dll`：WebView2 SDK
  运行库（BSD-3-Clause，许可证与 NOTICE 见同目录）。
- `install.ps1` / `uninstall.ps1`：提权、自动检测、备份 / 恢复。
- `install-common.psm1`：路径检测、Node/npm 解析、本地代理安装。
- `local-proxy.mjs`：本地 AI 中继 + 原生 helper 控制接口。
- `dev-proxy.mjs`：不改 Program Files 的开发代理。
- `embed-test.html`：853px 嵌入宽度回归页。
