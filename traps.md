# Model Lab Web 踩坑记录

编号递增。三段式：现象（错误原文/表现）→ 根因（源码行号/配置项）→ 解决方案（改哪个文件哪个值）。
用 `---` 分隔。

---

## #60 切到 Orca「准备 / 预览」后原生 WebView 仍盖住页面：Flutter canvas 没有页面级 DOM/HWND ✅ 已修

**现象**
打开 Space 后点 Orca 顶部的「准备」或「预览」，原生 WebView2 仍覆盖在 Orca 上；
`%TEMP%\model-lab-native.log` 里没有任何 `hide` 命令，插件标签也仍保持高亮。

**根因**
Orca 是 Flutter canvas：主页 / 设备 / 准备 / 预览共用同一个 Web 页面和一个
`flt-glass-pane`，内部切页不保证更新 URL，也不保证向 DOM 派发 `pointerdown`，
更没有可以挂载原生窗口的「每页容器 HWND」。v1.0.6 的 URL 轮询 + pointerdown
在模拟页面上能通过，但在真实 Orca 里两条信号都可能不出现。

**解决方案**
- `NativeHost.cs` 显示网页时用 `MoveFocus` / `SetFocus` 让活动 WebView2 接管键盘焦点；
- `SetWinEventHook(EVENT_OBJECT_FOCUS, WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS)`
  监听焦点事件：用户点 Orca 顶部 / 左侧标签、菜单或侧栏时焦点回到 Orca UI，
  记录 `pendingHideAt = now + 350ms`；
- 350ms 内如果收到新的 `/native/open`（说明点的是插件标签），`ShowTarget` 取消
  `pendingHideAt`，避免闪烁；Tick 只保留 JSON 命令文件轮询；
- `plugin.js` 保留 `pushState` / `popstate` / `hashchange` 路由事件与
  `pointerdown` / `focus` / `keydown`，删除 500ms 路由轮询和 700ms 状态轮询；
- 实测生效（用户确认）；剩余延迟约 0.5~1s，来自 350ms 延迟 + 300ms Tick。
  后续若要更快，可在焦点事件回调里用一次性定时器直接 `HideAll`，或把延迟降到
  150~200ms。

---

## #59 `git push` 连不上 github.com:443，但 api.github.com / ssh.github.com 正常 ✅ 已绕过

**现象**
`git push origin main` 报
`fatal: unable to access 'https://github.com/VitasGuo/...git/': Failed to connect to github.com:443 after 21065 ms`；
`curl https://github.com` 超时或 `Recv failure: Connection was reset`，
`Test-NetConnection github.com -Port 443` 返回的地址不可达；
但 `https://api.github.com` 返回 200，`ssh.github.com:443` 可建立连接。

**根因**
本机网络对 `github.com` 域名（含 TLS SNI）阻断 / 重置；GitHub 的 API 域名与 SSH
域名走不同入口，未受影响。`git push` 走 `github.com`，所以必失败；
SSH 公钥未注册到 GitHub（`Permission denied (publickey)`），也不能改走 SSH。

**解决方案**
临时用 GitHub Git Data API 上传对象并更新 ref（token 取自 Git Credential Manager）：
- `GET /repos/{owner}/{repo}/git/ref/heads/main` 取远端 HEAD 与 tree；
- 对每个待推送 commit：`POST /git/blobs` 上传变更文件 → `POST /git/trees`
  （`base_tree` = 远端父 tree，删除项 `sha: null`）→ `POST /git/commits`
  （message / author / committer 与本地 `git cat-file commit` 完全一致，SHA 可逐位校验）；
- `PATCH /git/refs/heads/main` 更新远端，再 `git update-ref refs/remotes/origin/main <sha>`；
- 校验点：blob / tree / commit 的 SHA 必须与本地完全一致，再更新 ref。
网络恢复后直接 `git push` 即可；如遇非快进，先确认远端 HEAD 是否已是本地 HEAD。

---

## #58 双击 bat 报 `'nul' 不是内部或外部命令` / `'ker' 不是...`：bat 是 LF-only ✅ 已修

**现象**
双击 `install.bat` / `uninstall.bat`，命令窗口在安装器启动前先报两条错误：
`'nul' 不是内部或外部命令，也不是可运行的程序或批处理文件。`
`'ker' 不是内部或外部命令，也不是可运行的程序或批处理文件。`

**根因**
bat 文件被保存为 **LF-only**（没有 CRLF）。cmd.exe 按行解析时把
`chcp 65001 >nul` 的重定向拆成 `nul` 命令，把
`title Snapmaker ...` 拆成 `ker` 等片段。

**解决方案**
- 四个 bat（根目录 `install.bat` / `uninstall.bat` 与 `orca-plugin\install.bat` /
  `uninstall.bat`）全部用 **CRLF + ASCII 标题** 重写；
- 根目录 bat 直接调用 `orca-plugin\install.ps1` / `uninstall.ps1`，作为一级入口；
- 新增 `.gitattributes`：`*.bat -text diff`，保证仓库和下载包中的 bat 保持 CRLF；
- 中文项目名保留在 PowerShell 横幅里，bat 标题使用
  `Snapmaker Orca WebView Sidebar Plugin - Install / Uninstall`，避免编码问题。

---

## #57 去 iframe 后点击标签 Orca 界面冻结 1~4.5 秒：同步 XHR 等 helper ready ✅ 已修

**现象**
点击左栏插件标签后，Orca 的 Flutter 界面整段卡住（鼠标无响应），最长约 4.5 秒；
首次启动 helper 时最明显，之后偶发。

**根因**
旧 `plugin.js` 用同步 `XMLHttpRequest` 调 `POST /native/open`，目的是保住用户手势
以便回退 `window.open`。但 `local-proxy.mjs` 的 `respondWhenNativeReady()` 要等
helper 写入 `ready` 才响应（最长 4500ms）；同步 XHR 期间浏览器渲染主线程被完全阻塞，
Flutter 页面无法重绘/响应输入。

**解决方案**
- `orca-plugin/plugin.js`：`/native/open`、`/native/hide`、`/native/seed` 全部改用
  异步 `fetch`（`requestProxy`），打开期间只给标签加 `aria-busy`，不阻塞界面。
- 只有 `/open`（系统浏览器兜底）保留同步 XHR：该接口立即返回，且需要用户手势
  才能回退 `window.open`。

---

## #56 删除 iframe/Service Worker 后旧 SW 仍控制 `/web/flutter_web/model-lab/` ✅ 已修

**现象**
beta.13 已不再创建 iframe、也不再注册 `model-lab-sw.js`，但 Orca 内该路径的请求
仍可能显示 `(from ServiceWorker)`，或旧缓存/COEP 补头继续生效；即使手动删掉
`resources\web\flutter_web\model-lab\model-lab-sw.js`，刷新后依旧。

**根因**
Service Worker 的 registration 由浏览器 profile 持久保存，**不随源文件删除而消失**；
旧插件的 scope 是 `/web/flutter_web/model-lab/`，注册脚本 URL 指向已删除的
`model-lab-sw.js`，浏览器仍会按旧 registration 拦截该 scope 的请求。

**解决方案**
- `orca-plugin/plugin.js` 启动时调用 `navigator.serviceWorker.getRegistrations()`，
  对 `scriptURL` 含 `model-lab-sw.js` 或 scope 含 `/web/flutter_web/model-lab/` 的
  registration 执行 `unregister()`（见 `unregisterLegacyServiceWorkers()`）。
- `orca-plugin/install.ps1` 在复制新资源后删除目标目录残留的 `model-lab-sw.js`，
  安装校验额外断言该文件不存在。

---

## #55 App 也迁原生 WebView2：单 controller 导航会重载丢状态；种子注入/下载/缓存 ✅ 已修

**现象/风险**
把「AI 参数化模型」也放进原生 WebView2 时，若和外部站点共用一个 controller：
- 切 App ↔ 外部标签需要 Navigate，App 整页重载；Store 不会自动持久化当前源码/对话，
  未保存内容丢失。
- App 旧 iframe 的 localStorage（API Key/项目/历史）在新 profile 里不存在。
- 直接 `AddScriptToExecuteOnDocumentCreatedAsync(...).Result` 在 UI 线程可能死锁。
- 原生 App 的导出/新窗口/缓存需要额外处理。

**解决方案**
- `NativeHost.cs` 同一 helper 内 **两个 controller**：`appController`（profile
  `native-webview2-app`）与 `extController`（profile `native-webview2`）；
  切标签只 `IsVisible`/`ShowWindow`，不 Navigate。App 当前状态完整保留。
- 种子迁移：插件收集 `model-lab-web:*` → `POST /native/seed` →
  helper 在首次 App 导航前 `await AddScriptToExecuteOnDocumentCreatedAsync`
  写入 localStorage；首次 `NavigationCompleted` 成功后
  `RemoveScriptToExecuteOnDocumentCreated`（同步方法，不是 Async），删除 seed、
  写 `native-seed-applied.txt`；插件用 `model-lab-native:app-seeded` 防重复发送。
- App URL 只允许本机 `/web/flutter_web/model-lab/index.html`；每次页面加载加
  `v=<build tag>` 防 WebView2 缓存旧 index；旧 hash 资源被删时不会白屏。
- 两个 controller 都监听 `DownloadStarting`（`ResultFilePath` + `Handled=true`，
  自动存到 Downloads）与 `NewWindowRequested`（系统浏览器打开）。
- 已知边界：CJK 字体 IndexedDB 不迁移；旧 iframe 与原生 profile 不双向同步；
  WebView2 默认文件选择器未专项回归。

---

## #54 原生 WebView2 嵌入 Orca：WinForms 重父化失败、UI 线程报错、被 Flutter 盖住 ✅ 已修

**现象**
为了让 Snapmaker Lab / 混元 3D 内嵌且持久登录，尝试启动一个 WebView2 helper 嵌进 Orca：
1. 用 WinForms Form + `SetParent(form.Handle, orcaHwnd)`：`GetParent` 返回的不是 Orca，
   而是一个 595526 之类的隐藏窗口；窗体不显示或只出现 100×100 空白。
2. 直接用 `CreateCoreWebView2ControllerAsync(orcaHwnd)` 后设置 `RasterizationScale`：
   `NotImplementedException: Unable to cast to ICoreWebView2Controller3`。
3. 在 `Application.Run()` 之前调用 async 初始化：设置 `Bounds` 报
   `CoreWebView2Controller members can only be accessed from the UI thread`。
4. 初始化成功后页面仍被 Orca 的 Flutter 内容盖住，看不到 WebView2。

**根因**
- .NET WinForms 会把 Form 挂到线程的 **parking window**，跨进程 `SetParent` 不能
  真正把 Form 变成 Orca 的子窗口；不要用 Form 做宿主。
- `RasterizationScale` 需要 `ICoreWebView2Controller3`，本机 WebView2 Runtime
  （158.0.4370.61）与 SDK 1.0.4370.26 组合下不支持；`Bounds` 已经能按物理像素定位。
- `CoreWebView2Controller` 是 UI 线程对象；在 WinForms 消息循环/SynchronizationContext
  建立之前调用 async，await 后会被调度到线程池。
- WebView2 创建的真正子窗口是 `Chrome_WidgetWin_0`，默认 Z-order 在 Flutter
  的 WebView2 之后。

**解决方案**
`orca-plugin/native/NativeHost.cs`：
- 不使用 Form 重父化，直接
  `CoreWebView2Environment.CreateCoreWebView2ControllerAsync(orcaHwnd)`。
- 用隐藏的 1×1 pump Form + `pump.Load` 里启动 async 初始化，保证 await 回到 UI 线程；
  去掉 `RasterizationScale`。
- `EnumChildWindows(orcaHwnd)` 按当前进程 ID 找类名 `Chrome_WidgetWin_0`，
  `SetWindowPos(hwnd, HWND_TOP, ..., SWP_NOMOVE|SWP_NOSIZE|SWP_NOACTIVATE)` 置顶；
  每 300ms 重新定位/置顶。
- 宿主窗口最小化时客户区为 0，helper 启动前需确保 Orca 可见；安装器重启 Orca 改用
  `explorer.exe <exe>`，避免管理员安装器把 Orca 拉成高完整性进程（用户级 helper 无法嵌入）。
- 原生页不能从客户区 y=0 开始：Orca 顶部工具栏占客户区约 66 CSS px（截图量测 83px
  @ DPI 120），插件页面 viewport 从工具栏下沿开始。`CalcBounds()` 需
  `top = 66 * dpi / 96`、`height = clientHeight - top`，否则会盖住文件/准备/预览。
- 控制用 `native-command.json` / `native-status.json` 文件协议；代理在 spawn 新 helper
  前先删除旧 status，避免旧 `ready:true` 让 `/native/open` 误判成功。

---

## #52 Orca 内刷新丢 API Key / 项目 / 登录：credentialless iframe 是临时存储；只给文档补 COEP 还不行 ✅ 已修

**现象**
- Orca 内使用工作台，刷新后 API Key、项目、历史全部消失，AI 需要重新配置。
- Snapmaker Lab / 腾讯混元 3D 内嵌登录后，刷新 Orca 立即退出登录。
- 给应用文档补 `COEP: credentialless`、去掉 iframe `credentialless` 后存储恢复，
  但 OpenSCAD 报「引擎异常：Worker 加载失败」，`worker.onerror` 只有 `isTrusted`，
  没有 message / filename / lineno。

**根因**
1. Chromium 规范里 `credentialless` iframe 是「新的临时网络 / 存储 / cookie 上下文」，
   文档 reload 后之前的 cookie 与 localStorage 都不可用。Orca 主页面强制
   `COEP: credentialless`，嵌套 iframe 必须 credentialless（traps #10），
   所以应用 iframe 的 localStorage 一直被丢。
2. COEP 不只检查文档，也检查 dedicated Worker 脚本的响应。只给导航文档补 COEP 时，
   Worker 脚本响应仍没有 COEP，`new Worker(..., {type:'module'})` 静默失败。
3. 第三方站点响应头不受我们控制，同源 SW 也无法改写，所以外部 iframe 只能继续
   credentialless，登录无法跨刷新保留——这是规范限制，不是实现 bug。

**解决方案**
- 新增 `orca-plugin/model-lab-sw.js`，scope `/web/flutter_web/model-lab/`：
  对 `mode: navigate` 以及 `destination: worker / sharedworker / script` 的请求
  fetch 后补 `Cross-Origin-Embedder-Policy: credentialless`。
- `orca-plugin/plugin.js`：应用 iframe 不再设置 credentialless；boot 时注册 SW，
  等新 SW **activated** 后才设置 src（更新场景必须等 installing/waiting，
  旧 active 直接放行仍会按旧 SW 加载）；注册失败回退 credentialless。
- 外部 iframe 保持 credentialless；面板加「在浏览器打开」；`local-proxy.mjs`
  新增 `POST /open`（https + 域名白名单，`explorer.exe` 调系统浏览器），
  插件与工作台外部工具页都优先走它，持久登录。
- beta.10 起外部标签默认改用**原生 WebView2 子窗口**（独立持久 profile，登录可持久），
  只有原生 helper 不可用时才回退 credentialless iframe（见 #54）。
- 验证：mock COEP 页面中 app iframe 无 credentialless、localStorage 跨 reload 保留；
  「高足碗」编译 173 ms / 942 面；外部 iframe 仍带 credentialless。

---

## #53 工作台待机也卡：Viewer 常驻 rAF + damping 每帧重绘 ✅ 已修

**现象**
Orca 内切到 3D 预览后即使不操作，机器占用偏高、切换标签发卡；
再打开外部 WebGL 页面（Lab / 混元）更明显。

**根因**
`src/viewer/viewer.ts` 的 `animate` 每帧 `requestAnimationFrame` +
`controls.update()` + `renderer.render()`；OrbitControls 开了 damping，
必须持续刷帧，静态模型也全速渲染。插件此前还会同时保留多个重型外部 iframe。

**解决方案**
- Viewer 改按需渲染：`controls.addEventListener('change', requestRender)`；
  `requestRender` 合并同一帧内的多次请求；移除 damping 与常驻 rAF；
  `pixelRatio` 上限从 2 降到 1.5（Orca DPR 1.25 不受影响）。
- 工作台外部工具页 `hide()` 时清空 stage；插件同一时间只保留一个外部 iframe，
  切回应用标签时保留当前外部页，切到另一个外部标签才释放旧页。
- 验证：高足碗在嵌入环境与独立页面均正常渲染，视图切换/旋转正常。

---

## #51 headless `--virtual-time-budget` 截图把外部 iframe 判成空白（需真实等待）✅ 已规避

**现象**
验证腾讯混元 3D 标签时，用 Edge headless
`--screenshot --virtual-time-budget=15000 http://127.0.0.1:31003/mock?auto=hunyuan`
截出来的右侧 iframe 是纯白空白，误以为混元页面在 COEP 下被拒绝；
换成浏览器自动化**真实等待 15 秒**后再截图，iframe 完整显示
「欢迎来到腾讯混元 3D / 登录」页。另外本机 Chrome headless 的 `--screenshot`
直接不产出文件（无报错），Edge 正常。

**根因**
`--virtual-time-budget` 只快进页面定时器，不会等待跨域 iframe 的真实网络请求与渲染；
截图在外部页面加载完成之前就执行了。Chrome headless 的截图失败则是独立的环境问题。

**解决方案**
外部 iframe 的可视验证一律用真实等待（10~15 秒）的浏览器自动化或 CDP 截图；
headless virtual-time 的空白结果只能记为"未证实"，不能判定站点拒绝嵌入。
本机截图优先用 Edge headless，Chrome headless 只用来 `--dump-dom` 做结构检查。

---

## #50 插件多标签重构后容器和面板都在、标签按钮为 0：漏了 appendChild ✅ 已修

**现象**
把 Orca 插件从单标签改成双标签（AI 参数化模型 + Snapmaker Lab）后，
浏览器截图里左栏「看起来」有两个标签，点击也能打开面板；但用 Chrome headless
`--dump-dom` 检查全新 mock 页面时，`#model-lab-orca-tabs` 存在却是空的，
`document.querySelectorAll('.ml-orca-tab').length === 0`——标签按钮根本没进 DOM。
更早的自动化截图之所以显示标签，是因为验证 agent 手动注入了标签按钮，掩盖了问题。

**根因**
`orca-plugin/plugin.js` 的 `createUi()` 在 `CONFIG.tabs.forEach` 里创建了 `tab` 按钮并绑定
点击事件，但漏了 `container.appendChild(tab)`；`panel` 直接 append 到 `body`，所以
style、两个 panel、两个 iframe 都正常存在，唯独标签容器为空。视觉验证容易被
"面板能打开"误导，必须检查按钮父节点的子元素。

**解决方案**
在 `tab.innerHTML` 之后补 `container.appendChild(tab)`。
验证改为确定性检查：Chrome headless `--dump-dom` 统计 `.ml-orca-tab` 必须为 2，
且 y=359 / 406、262×47；不要只用截图判断，测试脚本手动注入 DOM 会产生假阳性。

---

## #49 外部生 3D 站点嵌入能力实测：MakerWorld 明确拒绝、Hyper3D 跨域 DOM 不可读 ✅ 已按站点分级

**现象**
把四个外部「文字 / 图片 → 3D」工具接进中心「外部生 3D」页，需要判断哪些能 iframe 内嵌。
实测（curl 响应头 + 浏览器截图）：
- 腾讯混元 3D：200，无 `X-Frame-Options` / CSP `frame-ancestors`；截图确认 iframe 显示登录页。
- MakerWorld MakerLab：403（Cloudflare 挑战）+ `X-Frame-Options: SAMEORIGIN`，无法内嵌。
- Hyper3D Rodin：200，响应头无拒绝；浏览器自动化读 iframe 的 `contentDocument.body`
  为 null 且 `innerText` 为空，但截图可见 Rodin 工作台——**跨域 iframe 的 DOM 本来不可读**。
- Meshy：`www.meshy.ai` 与裸域名、IPv4 均超时，当前网络不可达，无法确认。

**根因**
不同站点对 iframe 的策略不同；用 `contentDocument.body === null` 判断"页面没渲染"是错的，
跨域 iframe 永远读不到 DOM，只能以截图 / 像素为准。

**解决方案**
`src/core/external-tools.ts` 用 `embed: 'yes' | 'no' | 'unknown'` 分级：
hunyuan / hyper3d → `yes` 直接内嵌；makerworld → `no` 展示说明卡片 + 在浏览器中打开 / 复制链接；
meshy → `unknown` 尝试内嵌并叠加浏览器打开提示。
`src/ui/external-tools.ts` 只在宿主 iframe 内（`window.self !== window.top`）加 `credentialless`，
满足 Orca 的 COEP；独立网页不加，保留第三方 Cookie 登录态。

---

## #48 Orca 2.4.2 登录后左侧出现第 4 个原生标签「打印历史」，overlay 标签 312px 与其重叠 ✅ 已修

**现象**
Orca 升级到 2.4.2 后（首次验证版本 1.8.5 → 2.4.2），登录状态下左侧栏原生标签
从 3 个变 4 个（近期文件 / 在线模型 / 我的设备 / 打印历史）。插件 overlay 标签
固定在 top=312px，正好压在第四个原生标签「打印历史」上，两个标签重叠。
未登录时「打印历史」不出现，重叠不明显，容易漏测。

**根因**
`orca-plugin/plugin.js` 的 CONFIG.tabTop 写死 `312`（= 171 + 3 × 47，旧版
3 个原生标签的底部）。标签栏是 canvas 绘制无法 DOM 测量，位置常量按旧版
UI 截图量出；新版加了第 4 个标签后没有跟随。

**解决方案**
`orca-plugin/plugin.js`：CONFIG.tabTop 312 → **359**（171 + 4 × 47，第 4 个
标签底部）。实测 2.4.2 未登录界面：标签起点 171、行高 47 的版式没变，只是
登录后多一行，所以只挪一格即可。重跑 install.bat（或 dev-proxy 刷新）生效。
横向对齐顺手修：截图列密度量出原生图标左缘 ≈41.6 CSS / 文本左缘 ≈64.8 CSS
（物理 52 / 81 ÷ DPR 1.25），overlay `padding-left 48→42、gap 10→5`，
图标与文本两个锚点均与原生对齐。

---

**现象**
写 `src/engine/mesh-profile.ts` 首版时，measureProfile 把每个顶点按 z 归入
32 个高度带、取带内最大水平半径。对真实编译的圆柱（h=100, r1=20, r2=6）比对
线性规格：剖面 RMSE 0.65（应≈0）；广州塔测试里大量带实测 r=0.00 而期望 0.99，
很多带完全没有采样值。

**根因**
STL 网格的侧面是直接从底圈连到顶圈的大三角形——三角形内部**没有任何顶点**。
圆柱/锥台只有底、顶两圈顶点，除这两圈所在带外，其余 30 个带一个顶点都没有，
r 全是 0。顶点采样对"每层都有环"的分层 STL 能凑合，对光滑几何完全失效。

**解决方案**
`src/engine/mesh-profile.ts` 的 measureProfile 改为**三角形-截面求交**：对每个
三角形，遍历它 z 范围覆盖的所有带，与该带中截面求交——收集平面与三条边的
线性插值交点 + 恰在平面上的顶点，取最大水平距离。圆柱退化为精确线性插值，
实测回归：线性锥 vs 线性规格 RMSE < 0.12、IoU > 0.5。

**副产品发现（写进测试注释）**：退台锥 vs 广州塔的整体剖面 RMSE 只有 0.114
（整体锥形相似），靠 RMSE 容差 0.18 抓不住"形状张冠李戴"——**腰位/avoid 签名
（monotonic/setbacks）才是判别主力**，RMSE 只能做辅助。这也是 shape_spec 里
`waist_at` 与 `avoid` 字段存在的测量依据。

**同轮次坑（一并记录）**
- `parseProfileConstant` 首版正则 `PROFILE\s*=\s*\[([^\]]*)\]\s*;` 的 `[^\]]*`
  在嵌套数组首个 `]` 就停止（截到的内容只有 `[[0, 0.9`），匹配不出 ≥2 点返回
  null。改为括号计数找配对 `]);`，再对内部逐项匹配 `[num, num]`。
- i18n 词条键名 `生成中…`（含 U+2026）不能裸写（TS1127 Invalid character），
  带 `…` 的键必须加引号——i18n.ts 现有词条一律带引号正是这个原因。
- 修复轮 2→3 与审核"不再默认放行"会连锁改变 pipeline 测试的 mock 调用次数
  （gen+review 交叉计数从 3/6 次变 4/8 次）：改 harness 参数时，计数类断言
  要按"首轮 + N 修复 + 每轮一次审核"重推。

---

## #46 「体素广州塔」仍生成退台锥形塔：三层范例锚定（决策树参数体系 / 范例函数结构 / 审核只信计划） ✅ 已修

**现象**
用户请求「体素广州塔」→ 生成结果仍是退台锥形塔（像哈利法塔）。beta.11 已加
范例 69 与「轮廓优先」方法论，但只防住了「哈利法塔→中式塔」方向；本轮编译、
结构审计、形状审核全部放行。

**根因**
三层锚定，层层放行：
1. 决策树「地标塔轮廓优先」条款把「高宽比 8:1~12:1、退台次数、尖塔占比
   15%~25%」当通用地标指令——这些全是退台锥形塔（哈利法塔）的参数体系，
   模型照此写 design_plan，方向一开始就锚定
2. 范例 69 的 `body_r = 线性收腰 × 退台幂次` 乘积结构只能表达退台锥形塔；
   范例库 header 又要求「附源码的范例要照着改」——照着改 = 只调数字不改
   函数结构，广州塔「半径先减后增的双曲面收腰」在该函数结构下不可表达
3. 审核员只对照 design_plan 核对——计划本身被范例锚定写错（把退台锥形当
   广州塔轮廓），对照错误计划审核当然 pass；审核员没有「独立回忆地标真实
   轮廓」的任务

**解决方案**（四层去锚定）
- `src/core/prompts.ts` 决策树重写：删掉哈利法塔参数体系，改为「三座塔 =
  三种函数结构」显式对照（哈利法塔=线性收腰+退台+尖塔；埃菲尔=拱脚+指数
  收腰+横平台；广州塔=半径先减后增双曲面收腰、最细腰约 60% 高+细天线）；
  广州塔/小蛮腰进识别词；轮廓张冠李戴 = 审核直接 fail
- `src/core/examples.ts` 范例 69 定位改造：points + 轮廓段代码注释标注
  「默认参数是哈利法塔演示；换地标必须重写 body_r/spire_r 的函数结构，
  调参数调不出另一座塔」；范例库 header 加唯一例外「方法类范例只借方法、
  不借参数」
- `OUTPUT_SCHEMA.design_plan` ④ 与 `workflow.ts` 轮廓优先：轮廓数字必须
  来自对目标本身的知识（底/腰/顶宽度比、腰位高度），禁止照抄范例默认轮廓
- `src/ai/pipeline.ts` 审核员升级：点名真实地标时先凭自己的知识独立写出
  标志性轮廓特征再核对三视图与计划，design_plan 本身把目标轮廓写错也判
  fail；典型 fail 例句补「体素广州塔做成退台锥形摩天楼」
回归：prompts.test.ts 新增 beta.13 防锚定断言（6 条字符串），pipeline.test.ts
断言审核员 sys 含独立回忆指令；163 项测试全过（+1）。

---

## #45 另一台电脑安装提示「未找到 dist，自动构建前端」：dist 被 .gitignore 排除 ✅ 已修

**现象**
从 GitHub 下载/克隆到另一台电脑后运行 `install.bat`，控制台打印
「[1/6] 未找到 dist，正在自动构建前端...」，需要 `npm install` + `npm run build`
（数分钟且依赖 npm 网络）。用户期望的是下载即装、开箱即用。

**根因**
`.gitignore` 第 2 行 `dist/` 把构建产物排除在版本库外，所以仓库/下载包里从来没有 dist；
`install.ps1#L64` 的兜底逻辑检测到缺 `dist/index.html` 就现场构建——行为正确，但
违背"开箱即用"。dist 约 28MB（最大 `openscad.wasm` 10.6MB），此前为省仓库体积故意不入库。

**解决方案**
移除 `.gitignore` 的 `dist/`，提交预构建 `dist`（12 个文件），[install.ps1](orca-plugin/install.ps1#L64-L82)
的自动构建保留为残缺兜底；README 安装说明同步改为「使用内置 dist，缺失时才构建」。
⚠️ 代价：Vite 产物文件名带 hash，每次 `npm run build` 会删除旧文件、写入新文件，
git 历史每次仍累积约 15–25MB 不可回收；后续若要控体积，可改走 GitHub Release 托管 dist zip。

---

## #44 范例库精简 68→50：id 引用残留 + 删空分类后路由指向悬空 ✅ 已修

**现象**
删例必须防两类残留，否则会产生"生成时指向不存在范例"或"分类路由悬空"的隐性 bug：
① 删掉的范例 id 仍被 prompt 决策树、环境章、测试、README 引用；②「建筑营造」
「艺术风格」两个分类在删例后被删空，决策树里的路由指向不存在的范例。

**根因**
范例集中在 `src/core/examples.ts` 单一数据源，但 id 散落引用在
`src/core/prompts.ts` 决策树、`src/knowledge/environment.ts` 齿轮提示、
`tests/examples-real-engine.test.ts` 的 `MULTI_PART_OK`、`tests/prompts.test.ts`
的 `e.id === 3.5 ? '3b'` 特判、`README.md` 的计数处。只删 examples.ts 会留下悬空引用，
而 `tests/prompts.test.ts` 的"每个范例都有条目"断言会为已删的 3.5 生成 `范例 3b：`
的期望字符串，导致测试失败。

**解决方案**
一次扫全 68 个范例 id 引用后同步清理：决策树 11 处路由重写（删空分类改为
「无专用范例，用『轮廓优先』方法论 / 组合其它范例」，建筑营造删 29/30 保留 69，
数学曲线删 23/26/27/28 保留 24+25）；environment.ts 齿轮提示由"参数方程多边形"
改指"第十章 spur_gear（范例 66）"；MULTI_PART_OK 删 40；prompts.test.ts 死代码改
`String(e.id)`；README 计数 68/67 → 50、注入 23 → 21、目录 45 → 29。
回归：typecheck ✓、162 项测试 ✓（50 范例真实引擎编译 + 结构审计）、build ✓。

---

## #43 「多格收纳盒变普通盒」「体素哈利法塔变佛塔」：路由缺失 + 特征无约束 ✅ 已修

**现象**
用户实测两类泛化失败：①「生成一个多格子的收纳盒」→ 出来的是普通单腔盒；
②「生成体素的迪拜哈利法塔」→ 出来一座中式楼阁塔。两者编译、结构审计全部通过，
只有形状不对——机械裁判查不出来，用户完全无法信任生成结果。

**根因**
① 决策树里「多格」条目指向的范例 5 名叫「多肉架」，而"收纳盒"同时命中
方盒/圆角盒/带盖盒多个条目，模型就近套了单腔盒方案；更底层的问题是
`OUTPUT_SCHEMA.design_plan` 只要求"套范例+算数值+描述轮廓"，**没有任何机制
强制模型兑现用户点名的每一个特征**，特征在生成过程中被静默丢弃。
② 决策树「建筑营造」条目里唯一的塔就是范例 30 中式楼阁塔（识别词含"塔"），
模型只能套它 → 哈利法塔变佛塔；体素条目（58）只教了噪声地形，
没有"明确轮廓 → 体素量化"的方法论。
③ 形状审核不核对具体特征，只笼统问"形状是否相符"，漏判后交给用户。

**解决方案**
- `src/core/examples.ts`：范例 5 重做为**网格分格收纳盒**（cell=(外廓−(n+1)×壁厚)/n
  公式反推 + difference 一次成形）并进全文注入；新增**范例 69 体素地标塔**：
  r(z) 轮廓函数（塔身收腰 + 大退台 + 尖塔）→ 逐列采样体素化。
  PROMPT_FULL_IDS 降 54/41/22 为目录，升 5/69 全文，预算守 80k。
- `src/core/prompts.ts` 决策树：多格条目补识词与 ⚠️"禁止退化成单腔盒子"；
  建筑营造并入地标塔/摩天楼（哈利法塔/埃菲尔/广州塔…），
  ⚠️"不要把哈利法塔/铁塔做成中式楼阁塔"；体素条目区分「噪声地形→58」
  与「有明确轮廓→轮廓函数采样 69」。
- `OUTPUT_SCHEMA.design_plan` 强制四部分，新增 ③**特征清单**（点名特征逐个写
  实现方式，缺一不可）；`workflow.ts` 第 1 步插入特征清单环节，新增
  「创意造型：轮廓优先」小节（先定轮廓与比例数字，风格词是后处理）。
- `src/ai/pipeline.ts`：审核员逐项核对特征清单（可数特征要数出来），
  审核失败与机械失败一样带理由进自动修复循环（2 轮），连败才交回用户。

---

## #42 M8 螺纹换成 M4 就废：上千条开放边 + 螺母啮合不上（泛化失败的根因） ✅ 已修

**现象**
用户反馈「范例里的 M8 螺栓能正常生成，改成 M4 生成的代码没法用」。实测把
`std_bolt(8,...)` 换成 `std_bolt(4,...)`：编译 exit=0、运行时验证通过，
但网格有 **1479 条开放边**（M3 1023、M5 577、M6/M10 各 2、M8 0）；
错半牙距装配交集体积只有 **0.297mm³**（M8 为 9.77），螺母基本不啮合。
坏模型全部「验证通过」，用户拿到手才发现不能用。

**根因**
`src/knowledge/parts.ts` 的 `thread_ridge` 是围绕 M8 调的一组**绝对常数**，换规格就失效：
1. 牙宽下限写死 0.8mm（`w = max(axial_width, 0.8)`）：M4 牙距 0.7 < 0.8，
   相邻圈段沿轴向互相穿插，布尔并集退化成千级开放边
2. 间隙 clearance 默认 0.3mm 不随规格缩放：M4 牙深 0.55×0.7 = 0.385mm，
   0.3 间隙吃掉 78% 牙深（M8 只吃 44%），错半牙距交集体积 0.297mm³ ≈ 两根光柱
3. `count = ceil(length/pitch×seg)` 让螺尾半圈骑在芯柱顶面上；螺母刀路棱角
   恰好落在端面上（M6 th=5、M10 th=8 时 (th+P)/step 是二进制精确整数）
4. 运行时 `verify.ts` 只判 exit/空模型/bbox/体积，**不查网格结构**，坏模型全部放行

**解决方案**
`src/knowledge/parts.ts`（所有常数改为随牙距 P 缩放，M8 数值不变）：
- 牙宽 `w = min(max(axial_width, 0.8), 0.64 * pitch)`（M8 恰好 0.8 不变，小牙距被钳进牙距内）
- 间隙缺省 `c = min(0.3, 0.24 * P)`：间隙占牙深比例恒定，全尺寸啮合深度一致；牙宽不再受此影响
- 圈数只留完整圈段 `count = floor((length - w) / step) + 1`，首尾牙不骑端面
- 螺母刀路下移整牙距 P（相位不变，牙距周期）+ 半步长 P/96（刀路棱角远离上/下端面）
- 新增 `std_pitch / std_waf / std_head_h / std_nut_h` 查表：`std_bolt(d, length)` 与
  `std_nut(d)` 只传两个参数，M3~M12 自动取标准牙距与六角外形
`src/ai/verify.ts`：网格结构审计进运行时（见 traps #21 的推广）——开放边 >0、
minZ 埋床/悬空、未声明 parts 的多实体都进 problems，带实测值回灌给模型修复。
`src/engine/mesh-structure.ts`：audit 代码从 tests/helpers 提升为运行时模块，测试与验证共用。
回归：`tests/parts-library.test.ts` M3~M12 全尺寸扫掠（0 开放边、2 件、贴床、
对齐交集 <2.5mm³、错半牙距 > max(aligned×10, 0.5)mm³）全过。

---

## #36 Claude /v1/messages 消息角色不交替或以 assistant 开头，直接 400 ✅ 已修

**现象**
选 Claude provider 后对话几轮必然失败，报错指向 messages 结构；本地 curl 单条请求却正常。

**根因**
`src/ai/pipeline.ts` 把 `history.slice(-10)` 原样送出（首条可能是 assistant）；
reroll 时又在尾部追加 assistant + user，而当前 user 消息由 callClaude 再追加一次——
于是出现 [user(反馈), user(当前消息)] 连续两条 user。Anthropic 对首条非 user / 相邻同角色会 400。

**解决方案**
`src/ai/providers.ts` 的 `normalizeClaudeTurns` 在「history + 当前消息」**拼完之后**统一
合并相邻同角色、丢弃开头 assistant。注意合并顺序：只在 history 上合并不够，
测试（providers.test.ts reroll 用例）会抓出尾部连续 user。`store.aiHistory` 同时过滤空文本 assistant。

---

## #37 本地代理上游响应流没有 error 监听，进程静默崩溃 ✅ 已修

**现象**
浏览器偶发 `TypeError: Failed to fetch`（代理 17329 不再响应）；进程没日志、没恢复，
用户感知是「AI 全部请求失败」，重启 Orca 才恢复。

**根因**
`orca-plugin/local-proxy.mjs` 的 `upstreamRes.pipe(res)` 不转发 error；上游连接中途重置时
未捕获 'error' 事件使 Node 进程退出。另外 `upstream.on('error')` 在响应头已发出后调
`json(res,502)` 会 writeHead 抛 ERR_HTTP_HEADERS_SENT，同样崩。

**解决方案**
- 给 `upstreamRes.on('error')` 加 handler：headersSent 后 `res.destroy()`，否则回 502
- `upstream.on('error')` 前加 headersSent 守卫
- `upstream.setTimeout(60_000, () => upstream.destroy(new Error('Upstream timeout')))` 兜底挂起

---

## #38 参数面板"任一控件聚焦就冻结全部同步" ✅ 已修

**现象**
正在编辑某个滑杆的数字输入框时，AI 的 updateParams 或其它参数变化都不刷新，
整个参数面板停留在旧值直到失焦。

**根因**
`src/ui/params.ts` 的 render 同步循环用模块级 `this.focused` 判断，命中就 `continue` 跳过**全部**
binding，而不是只跳过聚焦的那一个。

**解决方案**
把 focus 记到每个 binding 上（`binding.focusEl`），render 里只 skip
`document.activeElement === binding.focusEl` 的那一个；color/font 文本框补上同样守卫。

---

## #39 中文字体文件名被 `[^\w]` 过滤坍缩成同名，互相覆盖 ✅ 已修

**现象**
上传多个中文名字体（如「黑体.ttf」「宋体.ttf」），先传的字体族消失，`font="黑体"` 编译时找不到。

**根因**
`src/engine/openscad.worker.ts` 的 `sanitizeFileName` 用 `[^\w.\-]` 替换，中文字符全部变 `_`，
不同名字坍缩成同一个 `/fonts/__.ttf`，后者覆盖前者。fontconfig 从文件内容读族名，
文件名只需唯一、不需要 ASCII。

**解决方案**
只过滤路径分隔符与控制字符（`[\\/:*?"<>|\u0000-\u001F]`），保留中文；重名时加 `_N` 序号。

---

## #40 AI 全新生成沿用上个项目的同名旧参数值 ✅ 已修

**现象**
把 size 调到 100 后让 AI 重新生成一个新模型，新源码默认 size=40 却按 100 编译，"感觉 AI 没听话"。

**根因**
`store.replaceSource` 内部调 `setSource`，后者一律 `mergeParamValues` 保留同名旧值。
该语义只该用于"手改源码"，不该用于"整块替换源码"。

**解决方案**
`src/state/store.ts`：`replaceSource`（AI replaceSource / 载入范例 / 图片导入）改用
`valuesFromParams` 重置为默认值；`setSource`（编辑器手改）保持 merge。

---

## #41 项目抽屉闭包捕获打开时刻的快照 ✅ 已修

**现象**
打开「项目」抽屉后继续编辑源码，再点抽屉里的「保存当前项目 / 导出项目 JSON」，
落盘的是抽屉打开那一刻的旧内容。

**根因**
`src/ui/projects.ts` 的 `openProjectsPanel(current, ...)` 按值捕获 ProjectState。

**解决方案**
参数改为 `getCurrent: () => ProjectState`，保存/导出按钮调用时取实时状态；
调用方 `app.ts` 传 `() => this.store.state.project`。

---

## #1 玫瑰线范例 5 瓣在真实 OpenSCAD 中为空模型，本地求值器误判通过 ✅ 已解决

**现象**
插件版 `examples.ts` 的 ex27「玫瑰线杯垫」默认 `petals = 5`：
- `@lofcz/openscad-wasm` 编译 `exit=1`，stderr `ERROR: Current top level object is empty.`，STL 0 字节
- 插件 `examples-smoke`（`scad-eval`）却通过

**根因**
`rose_r = a*cos(k*t)`；k 为奇数时 θ 扫 0→360°，负半径把点翻到对侧，同一花瓣被反向重描，
`polygon(rose_pts)` 点序自重叠、绕数互相抵消。插件本地求值器的 nonzero 填充没有复现绕数抵消。

**解决方案**
`src/core/examples.ts`：`rose_r(a,k,t) = abs(a*cos(k*t))`，并在 `points` 写明原因。
`tests/examples-real-engine.test.ts` 对 34 个范例全部跑真实引擎冒烟，杜绝求值器自证。

---

## #2 OpenSCAD WASM 实例只能 callMain 一次，复用即崩溃 ✅ 已规避

**现象**
同一实例先编译 `cube(10);` 成功，第二次 `callMain` 编译 `sphere(r=10);` 抛 C++ 异常
（abort，整段 emscripten 堆栈），进程退出。

**根因**
OpenSCAD 全局静态状态在 `callMain` 后不复位；`@lofcz/openscad-wasm` 的 d.ts 也注明
"A fresh instance per run is recommended"。

**解决方案**
`src/engine/compiler.ts`：每次编译 `new Worker(...)`，结束/超时 `worker.terminate()`；
Worker 内每次 `createOpenSCAD()`。批量变体用 `compileBatch` 并发池（默认 2）。

---

## #3 浏览器直连 AI API 的 CORS 矩阵 ✅ 已落地

**现象**（浏览器 origin `http://127.0.0.1:8765`，假 Key 实测）

| Provider | 结果 | 说明 |
|---|---|---|
| DeepSeek | 可用 | 401，CORS 头正常 |
| Kimi / MiniMax | 可用 | 401 |
| OpenRouter | 可用 | `/models` 200 |
| Anthropic | 文档支持 | 需 `anthropic-dangerous-direct-browser-access: true` |
| GLM | 不可用 | 预检 OPTIONS 200 但无 ACAO |
| SenseNova | 不可用 | 预检 OPTIONS 404 |
| OpenAI | 需代理 | 本机网络不可达；官方 SDK 默认禁止浏览器 |

**根因**
部分网关只在真实响应加 CORS 头，OPTIONS 不返回 ACAO；各家预检实现不一致。

**解决方案**
`src/ai/providers.ts` 给每个 provider 标 `cors: 'direct' | 'proxy'`；设置页显示提示；
需要代理的 provider 走 `proxyUrl` 通用转发协议。`proxy/worker.js` 是白名单 Cloudflare Worker 模板。

---

## #4 openscad.fonts 体积 7.79MB，且不含中文字体 ✅ 已按需加载

**现象**
- `@lofcz/openscad-wasm/fonts` 解包 7.79MB（内嵌 Liberation 字体 hex）
- `text("你好")` 不挂字体时输出极小/豆腐块 STL（约 3.2KB）
- 把 `simhei.ttf` 写入 `/fonts/` 后 `font="SimHei"` 正常（约 62KB STL）

**根因**
字体以 hex 内嵌进 JS 模块；WASM 内 fontconfig 只扫描 `/fonts`；Liberation 无 CJK。

**解决方案**
`src/engine/openscad.worker.ts`：仅当源码匹配 `/\btext\s*\(/` 时动态
`import('@lofcz/openscad-wasm/fonts')`；请求可带 `fonts` 数组写入 `/fonts`。
`src/storage/fonts.ts` + 设置页提供 `.ttf/.ttc` 上传（IndexedDB 存储，模块级 cache 供编译同步读取）；
源码里用 `font="SimHei"` 这类字体族名引用，文件名不一定是字体族名。

---

## #5 OpenSCAD `-D` 覆盖参数：字符串必须带引号 ✅ 已解决

**现象**
`-D name=green` → `WARNING: Ignoring unknown variable "green"`，变量变 `undef`；
`-D name="green"` 正常。数字/布尔/向量可直接写。

**根因**
`-D` 值按 OpenSCAD 表达式解析，裸字符串被当变量名。

**解决方案**
`src/engine/defines.ts` 的 `serializeDefineValue`：number/boolean 原样，
string 用 `JSON.stringify` 加引号，vector/expression 原样；parser 的 `valueKind` 提供判别依据。
`tests/defines.test.ts` 覆盖 5 种字面量。

---

## #6 Vite 构建把 openscad 包内未使用资产一起 emit，dist 偏大 📌 已知

**现象**
`npm run build` 产物含：
- `openscad.fonts-*.js` 两份（各约 7.79MB）：一份是动态 import，一份是包内 asset map 引用
- `openscad.mcad-*.js` 491KB、`COPYING` 18KB 等未使用资产

**根因**
`@lofcz/openscad-wasm` 的 `openscad.wasm.js` 用 `new URL(Object.assign({...全部文件})[path], import.meta.url)`
建立虚拟文件映射，Vite 会把映射里的所有文件都 emit。

**解决方案**
当前接受（未使用资产不会被浏览器请求）。后续可在构建后脚本里删除确定未引用的
`openscad.fonts-<map hash>.js` / `openscad.mcad-*.js` / `COPYING`，或在 `locateFile` 层绕过 asset map。
删除前必须确认动态 import 的字体 chunk 仍保留。

---

## #7 设置弹窗在 body 未挂载时访问 parentElement 导致 null.style ✅ 已解决

**现象**
点右上角「设置」，弹窗打开但没有 Provider/模型字段，console 报：
`TypeError: Cannot read properties of null (reading 'style')`（settings.ts refreshProviderHints）。

**根因**
`refreshProviderHints()` 在 `modal()` 把 body 插入 DOM 之前调用，
`reasonSelect.parentElement` 还是 null，`!.style.display` 抛错，后续字段构造中断。

**解决方案**
`src/ui/settings.ts`：`refreshProviderHints()` 移到 `modal()` 之后调用；
访问 parentElement 时先判空。浏览器回归已通过。

---

## #8 Web Worker 编译超时/崩溃会留下孤儿实例 📌 约束

**现象**
模型过于复杂或递归函数无限展开时，WASM 可能长时间不返回或 abort，页面无法感知。

**根因**
`callMain` 是同步阻塞，主线程无法中断 Worker 内部执行；WASM abort 有时来不及 postMessage。

**解决方案**
`src/engine/compiler.ts`：25s 超时后 `worker.terminate()` 并 reject `CompileTimeoutError`；
`worker.onerror` / `onmessageerror` 统一转 `CompileCrashError`；UI 捕获后显示中文错误，不阻塞后续编译。

---

## #9 Snapmaker Orca Flutter UI 是 canvas 渲染，没有 DOM 插件 API ✅ 已用 overlay 方案落地

**现象**
Orca 1.8.5 的 `/web/flutter_web/home` 左侧有「模型库 / 我的设备 / 近期文件」三个标签。
浏览器探测：`flt-glass-pane` 存在，但 `flt-semantics` 数量 0、`document.body.innerText` 为空；
`main.dart.js` 是编译后的 Dart，没有 iframe/tab 扩展点；`index.html` 里也没有插件清单。

**根因**
Flutter Web 用 canvas/CanvasKit 绘制整个界面，标签栏不是 DOM 元素，无法通过普通 DOM 查询/点击
或官方插件 API 增加标签。

**解决方案**
`orca-plugin/plugin.js`：在 body 上叠加一个 fixed 定位的「AI 建模」按钮 + 右侧 iframe 面板。
- 尺寸来自截图：侧边栏宽 262 CSS px；前三个标签从 171px 开始、每个 47px；第四个 top=312px、高 47px。
- 点击其它 Orca 标签时通过 `document` 的 `pointerdown` 捕获关闭面板（Flutter canvas 的事件会冒泡到 document）。
- 不改 Flutter JS，只 patch `index.html` 注入 script；Orca 升级后重跑 install.ps1。

---

## #10 Orca 的 COEP 导致 iframe/worker 被 ERR_BLOCKED_BY_RESPONSE ✅ credentialless 解决

**现象**
在 Orca 页面里直接 `<iframe src="/web/model-lab/index.html">`：
- 控制台 `net::ERR_BLOCKED_BY_RESPONSE http://.../web/model-lab/index.html`
- 改用 `srcdoc` 后主 UI 能加载，但 OpenSCAD worker 仍被 `ERR_BLOCKED_BY_RESPONSE` 拦截，编译失败

**根因**
Orca 的 `index.html` 响应带：
`X-Frame-Options: SAMEORIGIN`、`Cross-Origin-Opener-Policy: same-origin`、
`Cross-Origin-Embedder-Policy: credentialless`。iframe 未声明 credentialless 时，COEP 会拦截子文档/worker；
srcdoc 虽然绕过了导航响应头，但 worker 仍受父文档 COEP 约束。

**解决方案**
`orca-plugin/plugin.js` 的 iframe 加 `credentialless` 属性并直接 `src` 加载同源页面：
```html
<iframe credentialless src="/web/model-lab/index.html"></iframe>
```
用 dev-proxy 保留 Orca 原始响应头回归：标签/面板/WASM/worker 全部正常，编译 224ms。
不要用 srcdoc 作为兜底（worker 仍会挂）。

---

## #11 嵌入 853px 宽度触发移动端断点，3D 预览被压扁 ✅ 已修

**现象**
Orca 1115px 窗口减去 262px 侧边栏后，iframe 约 853px。原 CSS 在 `max-width:920px`
切到移动端单栏，DOM 顺序把聊天面板放在 56vh 行、3D 视图放 auto 行，
结果 3D 预览只剩一条细条，参数面板堆在下面。

**根因**
`src/styles/app.css` 的 `@media (max-width:920px)` 使用 `grid-template-rows:56vh auto auto`，
而 DOM 顺序是 chat → viewer → params，viewer 落在 auto 行。

**解决方案**
- 移动端断点 920px → 700px
- 新增 `@media (max-width:980px)` 紧凑三栏：`260px minmax(0,1fr) 230px`
- `orca-plugin/embed-test.html` 以 853×970 iframe 回归：三栏、3D 可见、顶部栏无溢出

---

## #12 Program Files 不可写：非提权 PowerShell 无法 patch index.html ✅ 安装器 UAC 解决

**现象**
直接写 `C:\Program Files\Snapmaker_Orca\resources\web\flutter_web\__write_test.tmp` 报
`访问被拒绝`；ACL 显示 `BUILTIN\Administrators` 对当前进程是 deny-only（UAC 未提权）。

**根因**
Orca 安装在 Program Files，用户进程默认非提权；需要管理员权限才能改 web 资源。

**解决方案**
`orca-plugin/install.ps1`：
- 检测非管理员后用 `Start-Process powershell.exe -Verb RunAs` 自提权并等待
- 安装前备份 `index.html` 为 `index.html.model-lab-backup`（每次未 patch 时都以当前文件重建备份）
- `robocopy dist -> resources\web\model-lab`
- 在 `flutter_bootstrap.js` 前注入 `<script src="/web/model-lab/plugin.js"></script>`
- `uninstall.ps1` 恢复备份并删除 `model-lab` 目录

---

## #13 Orca 升级会覆盖 index.html 和插件资源 📌 约束

**现象**
Orca 升级安装会替换 `resources/web/flutter_web/index.html`，并可能清掉 `resources/web/model-lab/`，
插件标签消失。

**根因**
插件资源写在 Orca 安装目录，而不是用户数据目录；升级程序按自身文件清单覆盖。

**解决方案**
升级后重新运行 `orca-plugin/install.ps1`（脚本会以新的 index.html 重建备份）。
Model Lab 本身更新时需要先 `npm run build`，再重跑安装脚本。卸载脚本始终可恢复当前备份。

---

## #14 Orca 本地静态服务只映射已知顶层目录，/web/model-lab 一直 404 ✅ 已修

**现象**
把 `dist` 复制到 `resources\web\model-lab\`、重启 Orca 后：
`/web/model-lab/plugin.js` 和 `/web/model-lab/index.html` 仍返回 404；
但 `/web/homepage/`、`/web/model/`、`/web/flutter_web/` 正常。

**根因**
Orca 的本地 Web 服务不是对 `resources\web` 做任意目录静态映射，而是按已知顶层目录
（homepage / model / guide / flutter_web / login / orca / preset_bind / include / data 等）注册路由。
新增顶层目录不会自动加入路由表，重启也不生效。

**解决方案**
把插件资源放到已注册的 `flutter_web/` 子目录：
- 目标：`resources\web\flutter_web\model-lab\`
- iframe：`/web/flutter_web/model-lab/index.html`
- 脚本：`/web/flutter_web/model-lab/plugin.js`
- 安装器同时删除早期顶层 `resources\web\model-lab\`，卸载器两条路径都清理
验证：真实 30996 服务返回 plugin 200、app 200（跟随 `?locale=zh-CN` 302），点击标签后 Model Lab 编译成功 116ms。

---

## #15 install.ps1 的 robocopy 参数被空格路径截断，首次安装静默失败 ✅ 已修

**现象**
首次运行 install.ps1：备份文件已生成，但 `resources\web\model-lab\` 不存在、index.html 没有 marker；
UAC 子进程窗口关闭后主进程只返回 0，看不到错误。

**根因**
`Start-Process robocopy.exe -ArgumentList @($Dist, $Dest, ...)` 的数组参数不会自动给含空格的路径
（`C:\Program Files\...`）加引号，robocopy 把 `C:\Program` 和 `Files\...` 当成两个参数，退出码 >=8。

**解决方案**
- 改用 PowerShell 原生 `Copy-Item`：先删除目标目录，再 `Copy-Item (Join-Path $Dist '*') $Dest -Recurse -Force`
- 脚本顶部加 `trap { 打印错误; Read-Host 等待; exit 1 }`，避免提权窗口闪退看不到失败原因
- 重装验证：真实 Program Files 安装成功，重启 Orca 后标签/面板/编译均正常

---

## #16 PowerShell 5.1 读取无 BOM 的 UTF-8 脚本把中文解析成乱码，报"意外的标记" ✅ 已解决

**现象**
`install.ps1` / `uninstall.ps1` 加入中文提示后，`[Parser]::ParseFile` 报
"表达式或语句中包含意外的标记“npm”"、"字符串缺少终止符"，但文件本身没有语法错误。

**根因**
Windows PowerShell 5.1 对 `.ps1` 的默认解码是系统 ANSI 代码页（中文系统为 GBK）。
文件写成 UTF-8 无 BOM 时，中文字符被按 GBK 误解码，字节跨度吞掉了后面的引号/括号。

**解决方案**
- `.ps1` / `.psm1` 一律保存为 **UTF-8 with BOM**（`New-Object System.Text.UTF8Encoding($true)`）
- 修改脚本后用 `[System.Management.Automation.Language.Parser]::ParseFile()` 做语法校验，不要等到运行才发现
- 验证：3 个安装脚本均解析通过

---

## #17 SenseNova Token Plan 会出现瞬时限流 429（rps exhausted）✅ 已加退避重试

**现象**
同一个 Key、同一端点，curl 首次返回 429
`{"error":{"message":"rps exhausted","type":"quota_exceeded_error","code":"8"}}`，
隔几分钟后同样请求返回 200。

**根因**
SenseNova 的 Token Plan 按 RPM/RPS 限流，短时间连续测试会触发
`ModelAccountRpmRateLimitExceeded` / `rps exhausted`；不是 Key 或模型名错误。

**解决方案**
- `src/ai/providers.ts` 的 `postJson` 对 429 / 5xx 最多重试 3 次
- 优先读 `Retry-After`，否则指数退避（1.2s / 2.4s，上限 8s）
- 429 最终失败时保留状态码，UI 显示"请求过于频繁 / 额度用尽"

---

## #18 853px 嵌入宽度下顶栏按钮换行/重叠 ✅ 已修

**现象**
Orca 侧边栏 iframe 内约 853px 宽，原来的「新建 / 打开 / 保存 / 导出」加「范例 / 设置 / 代码」
共 8 个按钮，顶栏放不下，按钮换行并与品牌文字重叠。

**根因**
`.btn` 默认会被 flex 收缩，`.topbar-group` 允许换行；项目名 `min-width:120px` 又不可压缩。

**解决方案**
- 新建 / 打开 / 保存 / 导出合并成单个「文件」下拉菜单（`.menu-wrap`）
- `.btn` 加 `white-space:nowrap; flex-shrink:0`
- ≤980px：隐藏品牌文字只留 `PM` 图标，项目名 `flex:1 1 90px; min-width:70px`，徽章 `max-width:132px` 省略号
- 853px 回归：顶栏无换行、无重叠、无溢出

---

## #19 OpenSCAD 日志 `Status: NoError` 被误判为 error，验证徽章假失败 ✅ 已解决

**现象**
AI 生成成功的模型（编译正常、3D 预览正确、助手消息说已生成），验证徽章却显示
`验证未通过 · [编译] Status: NoError`，并让用户重抽。

**根因**
`openscad.worker.ts` 的 `classifyLogs` 用 `lower.includes('error')` 判定错误；
OpenSCAD 正常结束会打印 `Status: NoError`，子串 `error` 命中，被当成编译错误。
`outcomeFromCompile` 再把任意 error 消息计入 problems，触发验证失败。

**解决方案**
- 抽出 `src/engine/logs.ts`：`Status: NoError` 归入统计噪声，错误判定改为词边界
  `/\berror\b|can't parse|\babort(ed)?\b/i`
- 新增 `tests/logs.test.ts` 覆盖 NoError / 真错误 / 警告 / 噪声
- 验证：单测通过，真实生成徽章恢复正常

---

## #20 本地代理把上游 CORS 头与自身 CORS 头重复返回，浏览器直接 Failed to fetch ✅ 已解决

**现象**
网页里 `GET http://127.0.0.1:17329/health` 正常，但 `POST /proxy` 报
`TypeError: Failed to fetch`，控制台 `net::ERR_FAILED`；同一请求用 curl 却返回 200。

**根因**
SenseNova 上游响应自带 `access-control-allow-origin: *`，`local-proxy.mjs` 又合并了自己的
`Access-Control-Allow-Origin: *`，Node 把两个同名头都发出（大小写不同）。
浏览器按规范只允许一个 ACAO，重复值视为非法 CORS，于是整个响应被丢弃。

**解决方案**
- 转发上游响应时先剔除所有 `access-control-*` 头，再统一附加本地 CORS 头
- 验证：响应头只剩一个 `Access-Control-Allow-Origin: *`，浏览器 POST 返回 200

---

## #21 范例「编译成功且非空」≠ 结构完整：断件、埋床、破面、悬空 ✅ 已修

**现象**
用户反馈部分范例结构不完整。写脚本对全部 48 个范例做 STL 结构分析后发现：
- ex1 高足碗：碗体与足部是 2 个互不相连的实体，且整体最低点 z=-35（全部埋到热床下）
- ex8 镂空球 / ex10 有机形状 / ex25 高斯钟形：模型最低点低于 z=0（一半埋床）
- ex18 可堆叠收纳盒：底部裙环与盒身之间留了 0.4mm 缝，是独立零件；修好后又有 4 条开放边
- ex31 立体主义头像：前脸板一半在床下，底座与头板不相连
- ex37 墙壁挂钩：弯钩与臂/球面相切，产生 4~6 条开放边（破面）
- ex39 SD 卡收纳盒：卡槽多切 0.5~1mm，侧壁只剩 0.5mm
- ex47 XYZ 校准块：中间公差柱正好落在中心通孔里，成为悬空零件

**根因**
原有测试只断言 `exit === 0` 且 STL 非空。OpenSCAD 对「两个实体只在平面相切」「布尔结果非流形」
仍然返回成功，所以断件/埋床/破面全部漏过。

**解决方案**
- 新增 `tests/helpers/mesh-structure.ts`：解析二进制 STL，按顶点合并三角形做并查集，统计
  连通分量、开放边（不是恰好 2 个三角形共享的边）、Z 范围
- `examples-real-engine.test.ts` 增加结构断言：开放边必须为 0；最低点必须在 [-0.1, 0.2]mm；
  除有意多件打印的 ex6（盒+盖）、ex19（盆+托盘）、ex40（4 个杯垫）外，必须是 1 个连通实体
- 逐个修复：隐藏连接柱/整体抬升/裙环内缩 0.5mm 并上移 0.2mm/关节柱包裹/卡槽收短/公差柱避开孔
- 验证：48 个范例全部通过编译 + 结构断言

---

## #22 lint 把「wall_clearance」当壁厚误报过薄，端到端试跑时误伤配合件 ✅ 已修

**现象**
子 agent 端到端试跑产出的卡扣圆盖，`wall_clearance = 0.3; // [0.15:0.6]` 被 lint 判为
「参数 wall_clearance 默认值 0.3mm 过薄（<0.8mm），FDM 打印难以成型」。
该参数是盒体与裙边之间的**装配间隙**，0.3mm 正是正确值，与"壁厚"无关。

**根因**
`src/core/lint.ts` 第 4 条规则用 `/thickness|wall/i` 匹配壁厚参数，
`wall_clearance` 同时命中 `wall`，而间隙类参数本来就该小于 0.8mm。

**解决方案**
- `src/core/lint.ts`：命中壁厚关键字后再排除 `/clearance|gap|tolerance|fit/i`
- `tests/lint.test.ts` 增加用例：`wall_clearance` / `slider_gap` 不再产生 warn
- 命名约定沿用：间隙参数一律带 clearance / gap / tolerance / fit 字样，既自解释又不会被误判

---

## #23 include 第三方库只报 warning，库函数静默变 unknown module ✅ 已写进 prompt

**现象**
把外部案例（ChainMaker、BOSL2 齿轮生成器、螺丝螺母生成器、BULLONE、敲豆豆）原样丢进引擎：
`include <BOSL2/std.scad>` 之后 `cube(10)` 仍能出模型，exit=0；换成 `include <MCAD/boxes.scad>`
+ `roundedBox()` 才 exit=1。也就是说 include 失败**不会报错**，只是后续库函数全都变成
unknown module，几何体悄悄消失。

**根因**
WASM 包只内嵌 Liberation 字体，没有 BOSL2 / MCAD 的 library 目录
（`@lofcz/openscad-wasm` 的 README 提到的 MCAD 扩展实际未随 `addFonts()` 注入）。
OpenSCAD 对找不到的 include 文件按 warning 处理，不是 error。

**解决方案**
- 知识库「零、运行环境与硬限制」明令禁止 include / use，并给等价原生写法
  （圆角 → offset+extrude、齿轮 → 参数方程、阵列 → for 循环）
- 常见错误清单第 34 条；范例 56 的六角螺母槽已改用 `r = S/(2·cos30)` 手算

---

## #24 text() 没有 CJK 字形，汉字静默渲染成 □ ✅ 已写进 prompt

**现象**
`linear_extrude(2) text("你好", size=20)` → exit=0、3284 字节、64 个三角形、2 个连通体；
英文 `text("AB")` 同尺寸是 17484 字节、348 个三角形。64 个三角形正好是两个空心方框，
即 FreeType 的 .notdef 豆腐块，编译不报错。

**根因**
字体包只有 Liberation Sans/Serif/Mono（traps #4），没有 CJK 字形；
`@lofcz/openscad-wasm/fonts` 不会带中文字体。

**解决方案**
- 知识库 0.2：默认不允许把中日韩文字放进 `text()`，改用拉丁字母/数字/几何图形，
  并在 narration 里说明原因
- 用户主动上传字体（`src/storage/fonts.ts` 的 IndexedDB → `/fonts`）后，才写 `font="SimHei"`
- 外部案例「拉链拉片 v17」的 `missing_glyphs()` + 字体 Unicode 区段表思路值得借鉴：
  先查缺字再 assert，比静默出豆腐块好

---

## #25 minkowski + 高 $fn 会把编译拖到分钟级 ✅ 已写进 prompt

**现象**
外部案例「更多的字体」原样编译：exit=0，但耗时 **338,186ms**（5.6 分钟），
文件里只有「一个圆角立方体 + 一行 3D 文字」。

**根因**
`rounded_cube()` 用 `minkowski(cube, sphere(r, $fn=100))`，Minkowski 和的计算量随
面数乘积增长；再加上 `text()` 的三角化，直接爆表。我们 UI 的编译超时是 25s。

**解决方案**
- 知识库 0.3 与常见错误 36：3D 圆角优先 `hull()`，2D 圆角优先 `offset + linear_extrude`
- 单模型实体数上限 200、全局 `$fn ≤ 96` 写进同一章

---

## #26 体素方块"边对边、角对角"接触会产生开放边 ✅ 已写进 prompt

**现象**
`cube(10); translate([10,10,0]) cube(10);`（只共一条竖棱）→ 24 个三角形、**1 条开放边**；
把第二块移到 `[9.99,9.99,0]` 重叠 0.01mm 后 → 32 个三角形、0 开放边。
外部案例「我的世界地形」20×20 网格因此产生 **559 条开放边**。

**根因**
两个立方体只在一条棱上相接时，该棱被 4 个面共用，STL 里不是流形边；
Manifold 的 union 不会替你把"仅共棱"的实体缝起来。

**解决方案**
- 知识库 0.3 / 常见错误 37：**整片规则网格可以严格相邻**（Manifold 会合并共面，
  实测 10×10 共 100 根柱 = 0 开放边）；只有孤立方块对角相接、或错位阵列才需要重叠
- 错位重叠必须 ≥0.2mm。实测给每块加 0.01mm 缩放（体积只重叠 0.01×0.01）反而更糟：
  gap=0 → 0 条；gap=0.01 → 14 条；gap=0.05 → 14 条；gap=0.2 → 0 条
- 第一版规则写的是"统一收缩 0.01mm"，被上面的对照实验推翻，已改正
- S02 反例保留"角对角"这一条

---

## #27 hull 逐段链式放样：叶片本体干净，和桨毂 union 后随机破面 ✅ 改用 twist 挤出

**现象**
照外部 Propeller 案例做"沿展向切片 → 相邻两片 hull → 链成叶片"。
单独编译叶片本体：0 开放边（1336 三角）。
把叶片 union 进桨毂圆柱后，同一份几何会随机冒出开放边，且与步长强相关：

| slice_step | 4 | 6 | 8 | 10 | 12 | 14 | 16 | 20 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 开放边 | 32 | 32 | 0 | 0 | 0 | 16 | 24 | 0 |

换桨叶数、桨长、桨根弦长都会让结果在 0~40 之间跳（3 桨 step=6 → 40，5 桨 step=8 → 8）。
把桨根压深 0.8mm、把桨毂加大到 26mm 都不稳定。

**根因**
原因不在 hull 链本身，而在"圆角翼型侧面 × 圆柱面"的相交几乎相切：
叶片根部的圆角边缘贴着桨毂柱面切出去，布尔运算只留下极薄的楔形碎片，
三角化后退化成非流形边。数值稍微一动，切点位置就变，所以表现为随机。

**解决方案**
- 范例 57 改成 **翼型截面 + linear_extrude(twist, scale) + 桨距旋转**：
  6 组参数（2/3/5 桨、110mm 长桨、细长桨、55° 大扭转）全部 0 开放边
- 知识库常见错误 + 决策树标注"不要逐段 hull 链式放样做叶片"
- 需要非凸（沿展向弯曲）的叶片时不能靠 hull，得上 polyhedron 手工放样

---

## #28 月牙/肾形盒：内腔对"原始尖角轮廓"内缩，尖角处壁厚归零 ✅ 已修

**现象**
范例 3 / 3.5 从渲染上看，弧形凹陷的尖角处像被开了个口子，壁不连续。
网格审计仍是 0 开放边、单连通体——结构检查查不出来。

**根因**
内腔写成 `offset(r = fillet - wall) offset(r = -wall) 原始轮廓`，
在尖角（曲率为负、接近 0° 夹角）处 `offset(-wall)` 会把轮廓切成两半，
内腔因此穿过外壁。外形却是 `offset(+fillet)` 平滑过的，两者的尖角处理不一致。

**解决方案**
先把外轮廓做成 module：`outline() = offset(r=fillet) 原始轮廓`；
内腔改成 `offset(r = -wall) outline()`——对同一个已平滑轮廓内缩，壁厚恒定。

---

## #29 螺纹内缘贴着螺杆芯放，58 条开放边 ✅ 已修

**现象**
范例 9 螺纹重写后（36 段/圈 rotate_extrude 叠螺旋），编译通过、看起来正常，
但网格有 58 条开放边。

**根因**
螺纹剖面内缘半径 = 螺杆芯半径，两个圆柱面完全共面；
布尔并集在共面处只留下零厚度接触，三角化后退化成非流形边。

**解决方案**
剖面内缘向螺杆芯内埋 0.6mm：`[inner_r - 0.6, 0]`。所有"贴面"处都改成实体穿插。

---

## #30 像素浮雕块从底板内部起算，2 级像素几乎看不见 ✅ 已修

**现象**
范例 60 的像素画渲染出来只有一层极浅的网格，看不出图案；
2 级像素只比底板高 0.5mm，肉眼看就是平面。

**根因**
方块写成 `translate([x, y, base_thickness - 0.5]) cube([... , v*layer + 0.5])`。
"露出高度"变成 `v*layer - base + 0.5`，等级越高越被底板吞掉。

**解决方案**
下沉 1mm、高度 `v*layer + 1`：`translate([x, y, base_thickness - 1]) cube([... , v*layer + 1])`
→ 露出高度正好等于 `v × layer`。`src/tools/image-grid.ts` 同步修正。

---

## #31 马克杯把手用整环 rotate_extrude，内圈伸进杯内 ✅ 已修

**现象**
范例 16 的把手看起来只剩壁外一小段，杯内壁还有一圈凸起；
把手顶部和底部不在杯壁上，握不住。

**根因**
`rotate_extrude()` 扫 360° 做整环，环心只埋进杯壁 2mm，
半圈在杯外、半圈直接穿进杯内腔（union 在内腔 difference 之后执行，没被切掉）。

**解决方案**
- `rotate_extrude(angle = 180)` + `rotate([0,0,-90])`，只留向外鼓的半环
- 先 `union(杯身, 把手)`，最后再 `difference` 内腔，伸进杯内的部分会被切掉
- 环径从 32 提到 50，把手高度才够握

---

## #32 手机支架背板用 `rotate([-(90 - tilt)])`，背板几乎平躺 ✅ 已修

**现象**
范例 20 的背板几乎贴着桌面，手机放上去等于没支撑；看起来像一块斜板。

**根因**
参数 `tilt_angle` 的语义是"从竖直向后仰"，但代码按"从水平抬起"来算，
写成 `rotate([-(90 - tilt_angle), 0, 0])`：tilt=18 时实际转了 -72°。

**解决方案**
改成 `rotate([-tilt_angle, 0, 0])`；把"角度从哪根轴量起"写进 params 注释和 design_plan。

---

## #33 渐开线齿轮函数把弧度与度数混算，齿廓炸成散点 ✅ 已修

**现象**
范例 66 的渐开线齿轮编译"成功"，但网格 46864 三角形、7624 条开放边；
`part_spec` 的 teeth 检查在分度圆上数出 40 个齿（声明 20），
r=19 处采样得到 140 个进入点，echo 打印出的轮廓点散在圆周上、连不成齿形。

**根因**
`src/knowledge/gears.ts` 的 `inv_deg` 写成 `(t - atan(t)) * 180 / PI`。
其中 `t = sqrt((r/rb)^2 - 1)` 是**弧度**（= tan α），而 OpenSCAD 的 `atan()` 返回**度数**。
两项单位不同不能直接相减；echo 实测 `inv_deg(20, 18.7939) = -1125.04`，
渐开线角偏移上千度，每个齿的点被甩到完全不同的方位。

**解决方案**
先统一到度数再相减：`function inv_deg(r, rb) = r <= rb ? 0 : let (t = sqrt(...)) t * 180 / PI - atan(t);`
（`atan(t)` 本身已是度数，只把 `t` 转成度数）。
判据：20 齿 m=2 齿轮应为 1392 三角形、`openEdges = 0`、单实体，`part_spec` teeth 检查通过。
同类风险：OpenSCAD 里 `atan/atan2/acos/asin` 全部返回度数，`sin/cos` 接受度数——涉及"弧度×180/PI"的写法都要先确认被转换的是哪个量。

---

## #34 noUncheckedIndexedAccess 下 TypedArray 的下标读写成片报错 ✅ 已修

**现象**
写 `src/core/mesh-parts.ts` 后 `npx tsc --noEmit` 一次报 30+ 条：
`TS2532: Object is possibly 'undefined'`（`if (ax < mins[slot])`、`rank[ra] < rank[rb]`）
与 `TS2322: Type 'number | undefined' is not assignable to type 'number'`（`const min: Vec3 = [mins[slot], ...]`）。

**根因**
tsconfig 开了 `noUncheckedIndexedAccess`：所有下标访问（包括 `Float64Array` / `Int32Array` / `Uint32Array`）
都被推断为 `T | undefined`。复合赋值 `triCounts[part] += 1` 的目标也按读取处理，
而赋值目标又不能写非空断言 `triCounts[part]! += 1`。

**解决方案**
- 纯读取加 `!`：`if (rank[ra]! < rank[rb]!)`、`[mins[slot]!, mins[slot + 1]!, ...]`
- 复合赋值拆成显式读写：`arr[i] = arr[i]! + 1`
- 更省事的写法：用 `Math.min/Math.max` 直接写回，`mins[s] = Math.min(mins[s]!, ax, bx, cx)`

参考：`src/core/mesh-parts.ts` 的 `measureParts` / `union`。

---

## #35 放样花瓶的内层用"整体缩放"，在瓶口处涨出外壁（20 条开放边）✅ 已修

**现象**
新范例 67（放样花瓶，圆角矩形截面 4×5=20 点）编译通过，但 `examples-real-engine.test.ts`
报「ex67 放样花瓶（多截面）有 20 条开放边」，开放边数正好等于单层截面的点数。
单独测试 `loft()` 模块（圆截面 32 点）却是 0 开放边。

**根因**
`src/core/examples.ts` 里内层写成"外层点列统一缩小 2×wall 后整体缩放"：
外层口部 `neck = 0.6`，内层却是在 `z = height` 处由「0.72h 的中间缩放」插值到「height+2 的 neck」，
到瓶口那一层的实际缩放约 `0.611 > 0.6`，内层截面反超外层，差集把外壁切穿，
留下 20 条开放边。

**解决方案**
内层不要整体缩放，改成按每一层的实际外轮廓内缩：
`function inner_pts(f) = round_pts(width*level_scale(f) - 2*wall, depth*level_scale(f) - 2*wall, corner_r*level_scale(f) - wall, n)`；
内层最后一层 `height + 2` 沿用 `height` 的缩放（`inner_pts(min(z, height)/height)`），
保证瓶口以上是直筒、严格位于外层内侧。判据：`openEdges = 0`、单实体、`minZ = 0`。
同类风险：任何"外层/内层各缩放一次"的写法都要检查最薄处（瓶颈、收腰）是否内层反超。

---
