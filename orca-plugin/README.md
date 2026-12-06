# Snapmaker Orca 插件（AI 参数化模型 + Snapmaker Lab + 腾讯混元 3D）

把 ParametricModelMakerPlugin4SM_orca、Snapmaker 官方 Lab 与腾讯混元 3D 作为三个左侧标签集成进 Snapmaker Orca 的 Flutter Web 界面。

> 这不是 Snapmaker 官方插件 API。Orca 的 Flutter 界面是编译后的 canvas，没有 DOM 级扩展点；
> 本插件通过修改 `resources/web/flutter_web/index.html`，在左侧原生标签下方叠加三个固定定位标签：
> 「AI 参数化模型」（同源 iframe）、「Snapmaker Lab」与「腾讯混元 3D」（外部 iframe）。
> 插件标签整体下移 3 个标签高度，为官网后续新增原生标签预留槽位。
> 安装需要管理员权限，卸载会恢复备份。

## 环境

- Snapmaker Orca（已在 2.4.2 验证）
- Windows 10/11 + WebView2 Runtime
- Node.js 18+（本地 AI 代理 + 缺少 `dist` 时自动构建）
- 管理员权限（写入 Program Files）

## 安装

双击 `install.bat`（会自动 UAC 提权）。脚本依次执行：

1. 如缺少 `dist/`，自动 `npm install` + `npm run build`
2. 自动查找 Orca：运行中进程 → 卸载注册表 → 常见安装路径 → 手动输入
3. 部署本地 AI 代理到 `%LOCALAPPDATA%\ParametricModelMaker4SM_orca`，启动并加入开机启动
4. 备份 `index.html` 为 `index.html.model-lab-backup`，复制静态资源、`plugin.js`
   与同源 `model-lab-sw.js` 到 `resources\web\flutter_web\model-lab\`；
   复制 WebView2 SDK 并用系统 `csc.exe` 编译原生 WebView2 容器到
   `%LOCALAPPDATA%\ParametricModelMaker4SM_orca\ModelLabNative.exe`
5. 注入 `<script src="/web/flutter_web/model-lab/plugin.js"></script>`
6. 校验并重启 Orca

安装完成后左侧栏原生标签下方依次出现 **AI 参数化模型**（英文界面为 **AI Parametric Model**）、
**Snapmaker Lab**、**腾讯混元 3D**（英文界面为 **Tencent Hunyuan 3D**）三个标签。

## 卸载

双击 `uninstall.bat`：恢复备份、删除插件资源、停止本地代理、移除开机启动项、重启 Orca。

## Orca 升级后

Orca 升级通常会覆盖 `index.html` 并清除 `resources\web\flutter_web\model-lab\`。
重新双击 `install.bat` 即可。

## 不修改 Program Files 的验证方式

```bash
npm run build
npm run orca:proxy
```

打开 `http://127.0.0.1:31001/web/flutter_web/home?locale=zh-CN&dark_model=1`。
代理会转发到正在运行的 `127.0.0.1:30996`，注入 `plugin.js`，并从 `dist` 提供静态资源。

## 本地 AI 代理

`local-proxy.mjs` 监听 `127.0.0.1:17329`，提供两类接口：

```json
POST /proxy
{ "url": "https://token.sensenova.cn/v1/chat/completions", "headers": { "...": "..." }, "body": "{...}" }
```

`/proxy` 只允许转发到 AI 白名单域名，不存储 API Key。`GET /health` 可用于探活。

```json
POST /open
{ "url": "https://space.snapmaker.cn/lab" }
```

`/open` 用系统默认浏览器打开外部生 3D 站点（Snapmaker Lab / 腾讯混元 3D / MakerWorld /
Hyper3D / Meshy），用于持久登录；只接受 https + 白名单主机，不接受任意 URL。
安装脚本会把它复制到 `%LOCALAPPDATA%\ParametricModelMaker4SM_orca`，通过 `wscript.exe` 隐藏启动，
并在启动目录创建 `Parametric Model Maker Proxy.lnk`。

## 关键实现

| 项 | 值 |
|---|---|
| 左侧栏宽度 | 262 CSS px（截图 327 物理 px / DPR 1.25） |
| 原生标签底部 | 359 CSS px（Orca 2.4.2 登录后 4 个原生标签：171 + 4 × 47） |
| 预留槽位 | 3 个标签高度（3 × 47 = 141 CSS px） |
| 插件标签 top | 500 / 547 / 594 CSS px（即 359 + 141 起，依次 47px） |
| 标签高度 | 47 CSS px |
| 图标左边距 | 42 CSS px；文本左缘 65 CSS px（与 Orca 原生标签对齐） |
| 标签容器 | `#model-lab-orca-tabs`，纵向排列三个 `.ml-orca-tab` |
| 面板 | `#model-lab-orca-panel-model-lab` / `-snapmaker-lab` / `-hunyuan-3d`，同一时间只开一个 |
| iframe 地址 | `/web/flutter_web/model-lab/index.html` / `https://space.snapmaker.cn/lab` / `https://3d.hunyuan.tencent.com/studio/creation/model/high` |
| 三个标签（默认） | 同一原生 helper 内两个 WebView2 controller：App profile + 外部 profile；切标签只 show/hide，不重载；从顶部工具栏下沿（66 CSS px）开始 |
| App（回退） | 原生 helper 不可用时用同源 iframe；`model-lab-sw.js` 给文档 / Worker / 脚本补 COEP，localStorage 持久 |
| 外部站点（回退） | 原生 helper 不可用时用 `credentialless` iframe；登录仅本次 Orca 会话有效 |
| 原生数据迁移 | 首次 App 原生加载前把本地 `model-lab-web:*` 通过 SW 注入 app profile；CJK 字体需重新上传 |
| 导出 | WebView2 `DownloadStarting` 自动保存到系统「下载」目录 |

**为什么放在 `flutter_web/model-lab`**：Orca 的本地静态服务只映射已知顶层目录
（`homepage` / `model` / `flutter_web` 等），新增 `web/model-lab` 顶层目录会 404。
放进已映射的 `flutter_web/` 子目录即可被服务。

**COEP 与存储**：Orca 的主页面响应带 `Cross-Origin-Embedder-Policy: credentialless`，
嵌套 iframe 必须自行声明 COEP 或使用 `credentialless`。但 Chromium 的 `credentialless`
iframe 是「空 cookie / 临时存储」上下文，刷新后 localStorage 必然丢失，所以应用 iframe
不再使用该属性，而是由同源 `model-lab-sw.js` 给 **文档、Worker 脚本和普通脚本**补
`COEP: credentialless`，这样既能通过 Orca 的 COEP，又能保持正常同源存储。

注意 Worker 脚本也必须带 COEP：只给文档补头时，`new Worker(..., {type:'module'})` 会
静默失败（error 事件没有 message），表现为「Worker 加载失败」。

**三个标签统一原生 WebView2**：`NativeHost.cs` 在同一个 helper 进程里创建两个 controller：
- `appController` → `%LOCALAPPDATA%\...\native-webview2-app`，加载本地
  `/web/flutter_web/model-lab/index.html`；
- `extController` → `%LOCALAPPDATA%\...\native-webview2`，加载 Snapmaker Lab / 混元。
两者都通过 `CreateCoreWebView2ControllerAsync(Orca 主窗口 HWND)` 嵌入 Orca 内容区，
各自独立持久 profile；切标签只 show/hide，**不导航**，所以 App 的当前项目/对话不会因
切换而重载。外部站点在独立 WebView2 里是第一方上下文，Cookie / localStorage 跨刷新/
重启保留。helper 不可用时 App 回退同源 iframe（SW 持久化），外部站点回退
credentialless iframe（会话级登录）。

**迁移与下载**：首次加载 App controller 时，helper 读取 `native-seed.json`，用
`AddScriptToExecuteOnDocumentCreatedAsync` 在 App 脚本之前写入 `localStorage`，
并在首次导航成功后删除注入脚本与 seed 文件（`native-seed-applied.txt` 记录已应用）。
插件从旧页面收集 `model-lab-web:*`（不含 logs/corrupt-backup）发给 `/native/seed`。
CJK 字体 IndexedDB 不迁移。两个 controller 都监听 `DownloadStarting`，把文件保存到
系统「下载」目录；`NewWindowRequested` 用系统浏览器打开。

**helper 控制协议**：`local-proxy.mjs` 通过 JSON 文件与 helper 通信——
`native-command.json`（`{seq, action: open|hide|close, target: app|external, url}`）、
`native-status.json`（`pid / ready / visible / target / url / error / seedApplied`）
与可选的 `native-seed.json`。插件调用 `POST /native/open|hide|close|seed`；代理校验
App URL（仅本机 model-lab index）或外部白名单 URL，写入指令并等待 `ready` 后返回；
helper 每 300ms 轮询。隐藏时保留两个页面与登录，切回标签只 show/hide。

**为什么不用 WinForms Form / SetParent**：.NET 会把 `Form` 挂到线程 parking window，
`GetParent` 不是 Orca；必须直接用 Orca HWND 创建 CoreWebView2Controller。WebView2 的
子窗口类名是 `Chrome_WidgetWin_0`，需要在 Orca 的子窗口里找到它并 `SetWindowPos`
置顶，否则会被 Flutter 内容盖住。另：安装器必须用 `explorer.exe` 以普通用户身份
重启 Orca；如果 Orca 以管理员高完整性运行，用户级 helper 无法嵌入它。

## 已知限制

- 标签是 DOM overlay，不是 Flutter 内部导航状态；点击其它 Orca 标签会关闭面板（脚本监听
  `pointerdown`），再次点击任一插件标签会恢复该标签之前的 iframe 状态。
- 左侧栏尺寸按 Orca 2.4.2 登录后布局测量；如果 Orca 改版或侧边栏宽度变化，需要调整
  `plugin.js` 里的 `sidebarWidth` / `nativeTabsBottom` / `reservedSlots`。
- 三个标签默认都走原生 WebView2；helper 编译失败或 WebView2 Runtime 缺失时，App 回退
  同源 iframe、外部站点回退 credentialless iframe。旧 iframe 数据不会与原生 profile
  双向同步；CJK 字体需要在原生 App 里重新上传。
- App 与外部站点各一个 controller：切到另一个标签只 show/hide；同一个外部 controller
  在切换不同外部站点时会导航，登录 profile 保留但该站点页面状态会重置。
- 原生 App 导出文件保存到系统「下载」目录；`NewWindowRequested` 用系统浏览器打开。
  文件选择器沿用 WebView2 默认行为。
- 原生 helper 依赖 Windows 自带 .NET Framework 与 WebView2 Runtime；安装器会用
  `explorer.exe` 以普通用户身份重启 Orca，避免高完整性进程导致无法嵌入。
- 深色主题：当前按浅色 Orca 主题适配；Orca 切换深色时需要补 CSS。
- iframe 内下载（STL/3MF）依赖 WebView2 的下载策略；若被拦截，后续可接原生桥接保存文件。

## 文件

- `plugin.js`：三个 overlay 标签 + 各自 iframe 面板（多标签配置见 `CONFIG.tabs`）
- `model-lab-sw.js`：同源 Service Worker，为 Model Lab 文档 / Worker / 脚本补 COEP，保持 localStorage 持久化
- `native/NativeHost.cs`：原生 WebView2 宿主源码（安装时用 `csc.exe` 编译）
- `native/Microsoft.Web.WebView2.Core.dll` / `native/WebView2Loader.dll`：WebView2 SDK 运行库（BSD-3-Clause，许可证与 NOTICE 见同目录）
- `install.ps1` / `uninstall.ps1`：提权、自动检测、备份 / 恢复
- `install-common.psm1`：路径检测、Node/npm 解析、本地代理安装
- `local-proxy.mjs`：本地 AI 中继
- `dev-proxy.mjs`：不改 Program Files 的开发代理
- `embed-test.html`：853px 嵌入宽度回归页
