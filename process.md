# Snapmaker Orca WebView 侧栏集成插件 进度

## 项目目标

把 Snapmaker 生态与常用 3D 网页作为原生 WebView2 标签集成进 Snapmaker Orca 左侧栏，
统一持久登录、无 iframe；同时内置「AI 参数化模型」工作台（一句话生成可打印的
OpenSCAD 模型，浏览器内真实编译、3D 预览、调参、导出 STL / 3MF），并保留可独立部署的
静态网页工作台。

## 当前版本：v0.8.0-beta.14（六标签 + 仓库重定位）

### v0.8.0-beta.14 已完成

用户要求集成 Snapmaker 论坛，并把仓库改名为「webview 侧栏集成插件」、按新定位重写文档。

- 新增 Snapmaker 论坛标签：`https://forum.snapmaker.com/`
  - 标签顺序：AI 参数化模型 → Snapmaker Lab → Snapmaker 论坛 → 腾讯混元 3D →
    MakerWorld → MakerLab
  - `local-proxy.mjs` 的 `OPEN_HOSTS` 增加 `forum.snapmaker.com`
- 仓库重定位：
  - GitHub 仓库改名为 `snapmaker-orca-webview-sidebar-plugin`
    （GitHub 仓库名只允许 ASCII，故使用英文名；描述同步更新）
  - `package.json` / `package-lock.json` 的 name、version、repository 同步
  - `src/version.ts` 的 `REPO_URL`、README 链接同步
- 文档重写：
  - 顶层 `README.md` 按「WebView 侧栏集成插件」重写：六标签、原生 WebView2 架构、
    安装 / 使用 / 开发 / 限制
  - `orca-plugin/README.md` 按新定位重写技术说明（标签表、helper、协议、定位、错误卡）
- 版本 0.8.0-beta.14；`plugin.js` 的 `appBuildTag` 与 `package.json` 同步

**验证**
- `npm run typecheck` ✓
- `npm test` ✓（24 个测试文件 / 184 项）
- `npm run build` ✓
- 测试断言：六标签 ID / 论坛 URL / 白名单包含 `forum.snapmaker.com` /
  build tag 与 package.json 同步

### v0.8.0-beta.13 已完成

用户要求「不需要 iframe 了」，并把 MakerLab / MakerWorld 也放进 Orca 左栏，
形成 Snapmaker 相关网页的插件矩阵。

- `orca-plugin/plugin.js` 重写为纯原生：
  - 删除 iframe、`.ml-orca-panel`、`.ml-orca-external-bar`、`.ml-orca-frame`、
    `loadAppIframe`、`registerAppServiceWorker`、`appSwReady`
  - 五个标签统一 `POST /native/open`（App: `target=app` + build tag；
    外部: `target=external`）；切标签只让 helper show/hide
  - 打开请求改为异步 `fetch`，不再用同步 XHR 等待 helper ready，避免主线程冻结（traps #57）
  - helper 失败显示错误卡：重试 / 在浏览器打开 / 关闭；不再回退 iframe
  - 标签容器加 `max-height` + 纵向滚动，小窗口下 5 个标签不越界
  - 启动时取消旧 `model-lab-sw.js` 注册（traps #56）；`install.ps1` 删除目标目录旧 SW 文件
- 新增两个标签：
  - MakerWorld：`https://makerworld.com.cn/zh`
  - MakerLab：`https://makerworld.com.cn/zh/makerlab?from=navbar`
- 删除 `orca-plugin/model-lab-sw.js`；`install.ps1` / `dev-proxy.mjs` / 测试同步清理
- App 内「外部生 3D 工具」页移除（`src/ui/external-tools.ts`、`src/core/external-tools.ts`、
  样式、i18n、测试）；外部工具只通过 Orca 左栏原生标签进入
- 版本 0.8.0-beta.13；`plugin.js` 的 `appBuildTag` 与 `package.json` 同步

**验证**
- `npm run typecheck` ✓
- `npm test` ✓：24 个测试文件 / **184 项**（删除 4 项 external-tools，插件测试 5→6）
- `npm run build` ✓（dist 已含 beta.13）
- 断言：插件无 iframe / credentialless / SW 注册；五标签 URL 齐全；
  build tag 与 package.json 同步；安装脚本清理旧 SW
- Orca 2.4.2 实机（beta.13 安装后）：
  - 左侧原生标签下方显示五个插件标签，顶部「文件 / 准备 / 预览」工具栏保留
  - AI 参数化模型正常加载（默认模型 3D 预览可见，build tag `0.8.0-beta.13`）
  - MakerWorld `https://makerworld.com.cn/zh` 与 MakerLab
    `https://makerworld.com.cn/zh/makerlab?from=navbar` 均在原生 WebView2 中正常渲染
  - 安装目录无 `model-lab-sw.js`；`plugin.js` / `local-proxy.mjs` 与工作区哈希一致

**已知边界**：旧 iframe 数据仍只迁移一次 `model-lab-web:*`；CJK 字体需重新上传；
五个标签全部依赖原生 helper，helper 不可用时只有错误卡，无网页降级。
**后续方向（未实现）**：允许用户自行添加网页标签——动态 tab 配置 + URL 白名单/用户确认 + 持久化设置。

### v0.8.0-beta.12 已完成

用户提出「AI 参数化模型也挪到 WebView2，这样都转移到 WebView2 基座」。落地为
**同一 helper 进程内两个 controller**：

- `NativeHost.cs`：
  - `appController`：本地 `/web/flutter_web/model-lab/index.html`，
    profile `native-webview2-app`
  - `extController`：Snapmaker Lab / 混元，profile `native-webview2`（沿用 beta.10 登录）
  - 切换标签只 show/hide，不导航；App 当前项目/对话不会因切 tab 重载
  - 顶部 66 CSS 偏移保留 Orca 工具栏（beta.11）
  - `DownloadStarting` 自动保存导出文件到系统「下载」目录；
    `NewWindowRequested` 用系统浏览器打开
- 数据迁移：
  - 插件收集旧页面 `model-lab-web:*`（config/projects/history/lang，不含 logs/corrupt）
    发给 `POST /native/seed`
  - helper 首次加载 App 前用 `AddScriptToExecuteOnDocumentCreatedAsync` 注入
    localStorage，首次导航成功后删除脚本与 seed 文件，写 `native-seed-applied.txt`
  - 插件用 `model-lab-native:app-seeded` 防止重复发送
  - App URL 增加每次页面加载变化的 `v=` build tag，避免 WebView2 缓存旧 index
- 代理：`/native/open` 支持 `target: app|external`；App URL 只允许本机
  `/web/flutter_web/model-lab/index.html`；新增 `/native/seed`（8MB）
- 插件：App 标签优先 `tryNativeOpen('app', appEntryUrl())`，失败回退同源 iframe + SW；
  外部标签保持 `target: external`

**验证**
- 同一 helper 成功创建两个 controller（appChild / extChild），App 与 Lab 各自 profile
- 用种子写入测试 config：原生 App 正常加载，配置徽章不再显示「未配置模型」，
  3D 预览显示模型（OpenSCAD worker 正常）
- 切换 app → external → app：日志无二次 `navigate app`，页面不重载；
  hide 后 visible=false；close 后 helper 退出
- 截图确认原生 App 从 Orca 工具栏下沿开始、左侧标签可见、顶栏不再被覆盖
- `node --check` plugin/local-proxy、helper csc 编译通过；
  `npm run typecheck` ✓、25 个测试文件 / **187 项** ✓、`npm run build` ✓
  （dist 已含 beta.12，版本先于构建更新；插件 build tag 与 package.json 同步有静态断言）

**已知边界**：CJK 字体 IndexedDB 不迁移（需在原生 App 重新上传）；旧 iframe 与原生
profile 不双向同步；文件选择器沿用 WebView2 默认行为，未做专门回归。

### v0.8.0-beta.11 已完成

用户反馈：原生 WebView2 页面占据了右侧整个高度，不利于使用。根因是 helper
用 Orca 客户区坐标从 y=0 开始，把 Orca 顶部「文件 / 准备 / 预览」工具栏盖住了；
而插件的页面 viewport 实际从工具栏下沿开始（截图量测客户区内约 83px @ DPI 120）。
修复：`NativeHost.cs` 的 `CalcBounds()` 从 **66 CSS px**（按 DPI 缩放）开始，
高度改为 `clientHeight - top`；与插件面板、Orca 工具栏下沿对齐，底部仍铺满。
原生页不再遮挡 Orca 顶栏；左侧三个插件标签保持可见。

### v0.8.0-beta.10 已完成

用户要求外部站点「内嵌预览 + 跨刷新保持登录」，并询问能否捞浏览器 Cookie。
调研结论：Cookie 按域名隔离 + credentialless iframe 规范上不携带 Cookie，捞 Cookie
无法直接生效；去掉 Orca 的 COEP 会让 Flutter 失去 crossOriginIsolated 并显示
「加载失败」（已实测）。因此按用户选择落地**原生 WebView2 子窗口**：

- `orca-plugin/native/NativeHost.cs`（新增）：独立进程 helper，用
  `CoreWebView2Environment.CreateCoreWebView2ControllerAsync(Orca 主窗口 HWND)`
  把 WebView2 直接嵌进 Orca 内容区（x=侧栏 262 CSS，其余铺满）；
  独立持久 profile `%LOCALAPPDATA%\...\native-webview2`，外部站点是**第一方上下文**，
  Cookie/localStorage 跨 Orca 刷新/重启保留。
- helper 控制：`local-proxy.mjs` 新增 `POST /native/open|hide|close` 与
  `GET /native/status`；通过 `native-command.json` / `native-status.json`
  文件协议（seq + 300ms 轮询）控制。open 等待 ready 再回 200；
  helper 不可用 / WebView2 初始化失败时插件回退 credentialless iframe。
- `plugin.js`：外部标签优先 `tryNativeOpen(url)`，成功则 iframe 保持 about:blank；
  切回应用标签 / 关闭面板调用 `/native/hide`（保留页面与登录）；
  启动时先 hide 残留窗口；外部栏文案区分「原生 WebView2 · 登录可持久保存」
  与回退的「内嵌预览 · 登录仅本次会话有效」。
- `install.ps1`：安装时复制 WebView2 SDK DLL，并用 Windows 自带 `csc.exe`
  编译 helper 到 `%LOCALAPPDATA%\ParametricModelMaker4SM_orca\ModelLabNative.exe`；
  编译失败只警告，插件回退 iframe。`install-common.psm1` 的重启 Orca 改为
  通过 `explorer.exe` 以普通用户身份启动（高完整性 Orca 无法被用户级 helper 嵌入），
  并修复隐藏代理命令行读不到时无法停止旧代理的问题。

**验证**
- 原生 helper 成功嵌入 `example.com` 与 `https://space.snapmaker.cn/lab`：
  截图确认覆盖 Orca 内容区、左侧三个插件标签仍可见；WebView2 子窗口
  `Chrome_WidgetWin_0` 已置顶；open/hide/close 指令与 status 文件全部正常。
- `POST /native/open` 经代理启动 helper 并等待 ready；`/native/hide` 后
  status.visible=false；`/native/close` 后进程退出。
- 插件 mock 验证：Snapmaker Lab 面板提示「原生 WebView2 · 登录可持久保存」，
  外部 iframe src=about:blank（未加载 credentialless 页面）；切 AI 标签后
  native 隐藏，切回后恢复。
- `node --check` plugin.js / model-lab-sw.js / local-proxy.mjs ✓；
  `NativeHost.cs` 用 .NET Framework csc 编译通过（生成的 exe 不入库，安装时编译）
- `npm run typecheck` ✓、25 个测试文件 / **187 项** ✓（orca-plugin 静态回归 5 项）、
  `npm run build` ✓（dist 已含 beta.10，版本先于构建更新）；
  `install.ps1` / `install-common.psm1` Parser 校验通过且保持 UTF-8 BOM

**遗留**：原生 helper 需要 Orca 以普通用户权限运行；安装器已改为 explorer 启动，
用户从开始菜单手动启动也满足。若 Orca 未来改进程名/窗口结构，helper 需同步调整。

### v0.8.0-beta.9 已完成

用户反馈：Snapmaker Lab / 混元 3D 需要登录，但整个页面一刷新登录就掉；
我们的 AI API 配置也有同样问题；并且页面经常卡。

**1. 根因：credentialless iframe 是临时存储（traps #52）**

Orca 主页面强制 `COEP: credentialless`，插件原先给所有 iframe 加 `credentialless`。
Chromium 规范中 credentialless iframe 是「空 cookie / 临时 storage」上下文，
localStorage 在刷新后必然丢失——API Key、项目、历史、外部站点登录都会掉。
这不是第三方 Cookie 策略，而是 credentialless 本身的语义。

**2. 应用 iframe：同源 SW 补 COEP，去掉 credentialless**

- 新增 `orca-plugin/model-lab-sw.js`：只给 `/web/flutter_web/model-lab/` 范围内的
  导航文档、Worker 脚本（`destination: worker/sharedworker`）和普通脚本补
  `Cross-Origin-Embedder-Policy: credentialless`。
- `plugin.js`：应用 iframe 不再设置 credentialless；启动时注册 SW，并等新 SW
  **activated** 后才加载应用（更新场景要等新版本激活，不能直接用旧 active）；
  注册失败回退 credentialless。
- **关键坑**：只给文档补 COEP 不够，Worker 脚本响应也必须带 COEP，否则
  `new Worker(..., {type:'module'})` 静默失败（error 事件无 message），
  表现为「OpenSCAD 引擎异常：Worker 加载失败」。SW 现在覆盖 script/worker。
- 效果：应用 iframe 是普通同源上下文，localStorage / IndexedDB 正常持久化。

**3. 外部站点：内嵌预览保留，登录仅本次会话；持久登录走系统浏览器**

外部站点响应头不受我们控制，只能 credentialless，登录无法跨刷新保留——
这是当前架构的硬限制，已向用户说明。落地：
- 外部标签面板顶部新增说明条 +「在浏览器打开」按钮；
- `local-proxy.mjs` 新增 `POST /open`：只接受 https + 白名单主机
  （Snapmaker Lab / 混元 / MakerWorld / Hyper3D / Meshy），用系统默认浏览器打开；
- 插件与工作台外部工具页都优先走 `/open`，代理未运行时回退 `window.open`；
- 工作台外部工具页离开时清空 iframe（释放 WebGL）；插件同一时间只保留一个外部
  iframe，切到另一个外部标签才释放上一个，切回应用标签保留当前外部页（本次会话内
  来回切换不掉登录）。

**4. 性能：3D 预览按需渲染 + 释放后台页面**

- `src/viewer/viewer.ts`：删除常驻 rAF 循环与 damping；OrbitControls `change`
  触发 `requestRender`，同一帧合并一次绘制；静态模型不再持续占用 GPU。
- 像素比上限 2 → 1.5（Orca DPR 1.25 不受影响）。
- 外部工具页 hide 时清空 stage；插件切外部标签时释放旧 iframe。

**验证**
- `node --check` plugin.js / model-lab-sw.js / local-proxy.mjs ✓
- mock 宿主 `COEP: credentialless` + 真实 app：
  - SW active；应用 iframe 无 credentialless；外部 iframe 仍 credentialless ✓
  - localStorage 写入后 reload iframe 仍保留 ✓
  - 载入「高足碗」范例：编译 173 ms，模型 120×120×84 mm / 79.72 cm³ / 942 面，
    无 Worker 加载失败 ✓
  - 外部标签：Lab → 混元 时 Lab src 变 about:blank；混元 → 应用 → 混元 不重新加载 ✓
  - 工作台外部工具页切回 3D 预览后 iframe 从 DOM 移除 ✓
- 独立页面 5173：载入范例编译 159 ms，3D 模型正常，视图切换正常 ✓
- `/open`：非法 JSON 400、非白名单 403、http / 域名伪装 / 非 443 端口 403 ✓
- `npm run typecheck` ✓、25 个测试文件 / **186 项** ✓（新增 `tests/orca-plugin.test.ts` 4 项）、
  `npm run build` ✓（dist 已含 beta.9，版本先于构建更新）；
  `install.ps1` Parser 校验通过且保持 UTF-8 BOM

### v0.8.0-beta.8 已完成

用户要求：腾讯混元 3D 生成网页作为第三个插件标签；同时把新增标签整体下移
两三个标签高度，给官网后续新增原生标签留空间，避免再次重叠。

- `orca-plugin/plugin.js`：
  - 新增 `CONFIG.nativeTabsBottom = 359` 与 `CONFIG.reservedSlots = 3`；
    `TAB_TOP = 359 + 3 × 47 = 500`，三个插件标签位于 **500 / 547 / 594**，
    在原生标签（171~359）与插件标签之间留出 141px 空槽
  - 第三个标签 `hunyuan-3d`：腾讯混元 3D，外部 iframe 加载
    `https://3d.hunyuan.tencent.com/studio/creation/model/high`，
    魔棒星芒图标；与前两个标签一样懒加载、互斥切换、再次点击关闭
  - 文件头注释、`orca-plugin/README.md` 关键实现表、`install.ps1` 完成提示同步
- 版本 0.8.0-beta.8（版本先于构建更新）

**验证**：
- `node --check orca-plugin/plugin.js` ✓
- Chrome headless `--dump-dom`：全新 mock 页面自动生成 3 个 `.ml-orca-tab`
  （AI 参数化模型 / Snapmaker Lab / 腾讯混元 3D）及三个独立 panel ✓
- mock 宿主带 `COEP: credentialless`，浏览器实测：标签 y=500 / 547 / 594、
  间距 47；点腾讯混元 3D 后 iframe 真实显示官方登录欢迎页
  （欢迎来到腾讯混元 3D / 登录按钮）✓；三标签互斥切换、再次点击关闭 ✓
- 踩坑：headless `--virtual-time-budget` 截图会在外部 iframe 网络加载前完成，
  显示纯白空白；真实等待 15 秒后才看到登录页（traps #51）
- `npm run typecheck` ✓、24 个测试文件 / **182 项** ✓、
  `npm run build` ✓（dist 已含 beta.8，版本先于构建更新）；
  `install.ps1` Parser 校验通过且保持 UTF-8 BOM

### v0.8.0-beta.7 已完成

用户提出把 Snapmaker 官方 Lab（`https://space.snapmaker.cn/lab`）做成 Orca 主页
左栏原生标签下方的新标签。插件从「单标签」重构为「多标签」：

- `orca-plugin/plugin.js`：`CONFIG.tabs` 数组定义两个标签——
  「AI 参数化模型」（同源 `/web/flutter_web/model-lab/index.html`）与
  「Snapmaker Lab」（外部 `https://space.snapmaker.cn/lab`）；
  `#model-lab-orca-tabs` 纵向容器，标签均 262×47，分别位于 y=359 / 406；
  每个标签独立懒加载 iframe 面板，同一时间只开一个；再次点当前标签关闭；
  点击标签/面板之外（如 Orca 原生标签）关闭；两个 iframe 都带 `credentialless` 通过 COEP
- 修复重构时漏 `container.appendChild(tab)` 的 bug（traps #50）：
  headless DOM dump 发现容器与面板已建、标签按钮数为 0；此前截图看似正常，
  是因为验证脚本手动注入了标签，掩盖了真实问题
- `orca-plugin/install.ps1` 完成提示、`orca-plugin/README.md` 的关键实现表与已知限制同步；
  版本 0.8.0-beta.7（版本先于构建更新）

**验证**：
- `node --check orca-plugin/plugin.js` ✓
- Chrome headless `--dump-dom`（全新 mock 页面）：自动生成 2 个 `.ml-orca-tab`，
  文本为「AI 参数化模型」/「Snapmaker Lab」，y=359 / 406、262×47 ✓
- mock 宿主带 `COEP: credentialless`，浏览器实测：点击 Snapmaker Lab 后 iframe 显示
  官方页面（snapmaker Lab Beta / 今天想一起创作些什么呢？ / 彩色透光浮雕 / 登录）；
  两个标签互斥切换、再次点击关闭 ✓
- `npm run typecheck` ✓、24 个测试文件 / **182 项** ✓、
  `npm run build` ✓（dist 已含 beta.7，版本先于构建更新）
- `install.ps1` 用 PowerShell Parser 校验通过（UTF-8 BOM 保持）

### v0.8.0-beta.6 已完成

用户提出不必重复造轮子：保留自有 AI 参数化建模页面，同时把现成的
文生 / 图生 3D 网页集成进来，先解决「可用性」问题。按「外部网页分级接入」落地：

- `src/core/external-tools.ts`（新增）：四个工具的数据清单——
  腾讯混元 3D / MakerWorld MakerLab / Hyper3D Rodin / Meshy；
  `embed: 'yes' | 'no' | 'unknown'` 分级记录 iframe 嵌入能力（实测见 traps #49）
- `src/ui/external-tools.ts`（新增）：「外部 AI 生 3D 工具」页——
  横向工具标签、刷新、全屏、在浏览器中打开、返回建模；
  可嵌站点懒加载 iframe（只保留当前一个，避免四个 WebGL 页面同时吃内存/GPU）；
  禁止嵌入站点（MakerWorld）显示说明卡片 + 浏览器打开 / 复制链接；
  未知站点（Meshy）尝试内嵌并叠加浏览器打开提示；
  仅在宿主 iframe 内加 `credentialless`（Orca COEP），独立网页保留 Cookie 登录态
- `src/ui/app.ts`：中心区新增第三个标签「外部生 3D」；进入后隐藏左右聊天/参数面板、
  中心占满全宽；视图菜单、ribbon、空状态卡片均加入入口；`updateCenterView`
  统一处理预览 / 源码 / 外部工具三态并暂停被遮挡时的 rAF
- `src/styles/app.css`：外部工具页头部、标签、iframe 舞台、禁止嵌入卡片；
  ≤700px 时外部模式用 72vh 保证 iframe 可用高度
- `src/i18n.ts`：补齐外部工具页与四个站点的中英词条
- `tests/external-tools.test.ts`（新增 4 项）：清单完整性、id 唯一、https 域名、
  MakerWorld 禁止嵌入 / Meshy 未知标记

**实测**（dev server 5173，浏览器截图为准）：
- 腾讯混元 3D iframe 显示「欢迎来到腾讯混元 3D / 登录」页 ✓
- Hyper3D Rodin iframe 显示 Rodin 工作台 ✓（跨域 DOM 不可读属正常，不能据此判失败）
- MakerWorld 标签显示禁止嵌入说明卡片，DOM 无 iframe ✓
- 「返回建模」恢复左聊天 / 中预览 / 右参数三栏 ✓

**验证**：typecheck ✓、24 个测试文件 / 182 项 ✓（新增 4 项）、build ✓
（版本先于构建更新，dist 已含 beta.6）。

### v0.8.0-beta.5 已完成

用户反馈：orca-snapmaker 更新后首页左侧默认变成 4 个标签，我们新增的标签
和第 4 个标签重叠了。逆向定位：新版（2.4.2，此前验证版本 1.8.5）登录后
左侧原生标签为 近期文件 / 在线模型 / 我的设备 / 打印历史 共 4 项，插件
overlay 标签写死的 top=312px 正好是第 4 项「打印历史」的槽位（未登录时
「打印历史」不出现，所以平时看不出重叠）。

- `orca-plugin/plugin.js`：CONFIG.tabTop 312 → 359（171 + 4 × 47，第 4 个
  标签底部）；实测 2.4.2 未登录界面标签起点 171、行高 47 的版式未变，
  登录后只多一行，挪一格即可（traps #48）
- 图标横向对齐：dev-proxy 截图列密度量测（物理 px ÷ DPR 1.25），原生标签
  图标左缘 ≈41.6 CSS、文本左缘 ≈64.8 CSS；overlay 原 padding-left 48 /
  gap 10（图标 48、文本 76）改为 **padding-left 42 / gap 5**（图标 42、
  文本 65），两个锚点均与原生对齐
- 注入样式与文件头注释同步更新（"左侧原生标签（登录后共 4 项）下方"）

**验证**：dev-proxy 实测注入样式 `top:359px;width:262px;height:47px` ✓；
dist 版本号 beta.5 ✓（版本号先于构建更新）。插件是静态注入脚本，无单测
覆盖面；Orca 侧需重跑 install.bat 后在真实登录态目检一次。

### v0.8.0-beta.4 已完成

用户反馈：「当前的打开里面不支持导入本地 SCAD 代码，这个感觉要支持的」。
原来「打开…」（工具栏 / 文件菜单）只支持本机保存的项目与项目 JSON 导入，
本地 `.scad` 源码没有入口。按"文件导入与导出对称"补齐：

- `src/storage/projects.ts`：新增 `readScadFile`（读文本，空文件报错）与
  `scadBaseName`（去 `.scad` 扩展名做项目名，容忍首尾空格，空名回退
  「导入的 SCAD」）
- `src/ui/projects.ts`：导出 `promptScadFile` 助手（隐藏 file input，
  accept=.scad，读失败 toast）；项目抽屉工具栏新增「导入 SCAD 文件」按钮
- `src/ui/app.ts`：文件菜单新增「打开 SCAD 文件…」（直接弹文件选择器）；
  新增 `loadScadFile`：文件名成为项目名 → replaceSource 整块替换源码
  （参数重置为新源码默认值，traps #40 语义）→ 历史快照 → 聊天标注 →
  预览清空；源码含 `include`/`use` 外库引用时明确 error toast 提示
  （traps #23：浏览器内没有第三方库，引用模块会静默丢失）
- `src/storage/history.ts` HistoryAction 增 `'file'`；`src/ui/history.ts`
  标签「SCAD 导入」；`src/i18n.ts` 补齐中英词条与 1 条 pattern

**验证**：新增 `tests/scad-import.test.ts`（5 项：读文件/空文件报错/
扩展名剥离/非 scad 原样/裸扩展名回退）；typecheck ✓、全量测试 ✓
（23 文件 / 178 项）、build ✓（dist 已含 beta.4，版本号先于构建更新）。

### v0.8.0-beta.3 已完成

用户反馈：只能看到「思考中…」，看不到模型思考内容，没法定位生成问题。
排查发现 provider 层早已解析 OpenAI 兼容协议的 `reasoning_content`（CallResult
带回 reasoning），但 pipeline 只取 `.text` 把思考丢掉了。修复：**把 reasoning
透出到聊天界面**。

- `src/ai/pipeline.ts`：callProvider 返回的 reasoning 不再丢弃；首轮 + 各修复轮
  按「【第 N 轮】」分段聚合进 AiResponse.reasoning（parse 失败 / 非 replaceSource /
  pass / failed 全部 return 路径都带）
- `src/core/types.ts` AiResponse + `src/state/store.ts` ChatEntry 增 `reasoning?`；
  仅用于展示与排查，不进历史回灌（避免下一轮被自己的思考干扰）
- `src/ui/chat.ts`：assistant 消息加「思考过程（N 字）」折叠按钮（默认收起），
  展开显示等宽 pre 面板（最大高 320px 可滚动）；err为空的非思考模型不出现按钮
- `src/styles/app.css` `.msg-reasoning*`；`src/i18n.ts` 词条 + 1 条 pattern

**验证**：typecheck ✓、pipeline/prompts 回归 ✓、build ✓（dist 已含 beta.3）。
注意：deepseek-flash 等模型若不返回 reasoning_content，按钮不会出现（界面无
空态噪音）；换用支持思考输出的模型（如 DeepSeek-R1 系 / 带 reasoning 的端点）
即可看到。

### v0.8.0-beta.2 已完成

用户反馈：评测跑到一半点面板外，抽屉关闭，评测被中止，重开又得从头跑。
交互缺陷根因：运行状态（AbortController + items）放在抽屉局部，抽屉关闭即
abort。修复：**运行与面板生命周期解耦**。

- `src/ui/bench.ts` 重构：运行状态提升为模块级 `BenchSession`（items / running /
  abort / report）；抽屉关闭不再 abort，只移除面板 DOM；只有显式「停止」按钮才中止
- 右下角浮窗 `bench-float`：运行中显示进度条 + 「进度 X/20 · 通过 Y · 通过率 Z% · 运行中…」，
  完成变绿显示「评测完成：通过 X/Y（Z%）· 点击查看详情」，待开始显示提示；
  点击浮窗回到面板（无需重启）；右上 × 可关浮窗（完成态）
- 重开面板自动续显上次结果/进行中进度（render 由模块级 items 驱动）；
  「开始评测」显式重置新一轮
- `src/i18n.ts` 补词条与 2 条 patterns；`app.css` 补 `.bench-float*` 样式

**验证**：typecheck ✓、prompts/pipeline 回归 ✓、build ✓（dist 已含 beta.2）。
其余行为与 beta.1 相同（173 项全量测试基线不变）。

### v0.8.0-beta.1 已完成

用户判定"建筑/雕塑/设计感造型仍普遍做不像"，要求按 harness 调研
（docs/agent-harness-research.md，两轮：VeriHarness/CRAFT/AlloSpatial/3DCodeBench）
立即实施改造 + 建立"用户配好模型即可跑、且不透题"的评测基准。核心理念：
**把"像不像"从审美判断变成数值契约**。本版落地 P0 全部 + P1 的修复分层：

**1. Shape IR：可测量的形状规格（`src/core/shape-ir.ts`，新增）**

- `ShapeSpec`：归一化 z/r 关键点采样（z∈[0,1]，r∈[0,1]）、`waist_at` 腰位、
  `avoid` 负向签名（monotonic 单调锥 / setbacks 退台锥）、method 手法提示
- `validateShapeSpec`：写代码之前就能校验（点数/递增/端点/幅度/腰位）
- `parseProfileConstant`：从源码提取 `PROFILE = [[z,r],...]` 常量（括号计数匹配）
- `profilePairRmse` / `specFingerprint`：比对与不透题守卫的指纹

**2. 确定性形状度量（`src/engine/mesh-profile.ts`，新增）**

- `measureProfile`：STL 按 z 切 32 带，三角形与带中截面求交取最大水平半径
  （实测推翻"顶点所在带"采样——STL 侧面三角形跨多带无内部顶点，traps #47）
- 派生描述量：高宽比、最细腰位、退台数、单调签名
- `compareToSpec`：归一化剖面 RMSE + 侧影 IoU(64×64) + 腰位/avoid 断言，
  输出「h=60% 期望 r=0.32 实测 r=0.71」式偏差表——纯文本模型的"视觉"

**3. 验证集成（`src/ai/verify.ts`）**

- `shape_spec` 三层检查进 problems：规格 schema 校验；计划-代码一致（PROFILE
  常量与规格逐点比对 RMSE≤0.08）；真实网格实测比对（RMSE≤0.18 / IoU≥0.45 /
  腰位 / avoid 签名）
- 实测发现：退台锥 vs 收腰塔的整体 RMSE 仅 0.114——**签名判据才是判别主力**，
  RMSE 是辅助（已写进测试注释）

**4. 提示词（`src/core/prompts.ts`）**

- OUTPUT_SCHEMA 增 `shape_spec` 示例（示例主体改为随手数值，防与评测题重合）
- 决策树建筑段：点名地标/塔/柱状雕塑必交 shape_spec + 代码写 PROFILE 常量，
  两处漂移都会被打回

**5. 修复循环升级（`src/ai/pipeline.ts`）**

- 修复轮 2→3（3DCodeBench：多轮确定性执行反馈是主驱动力）
- buildRerollFeedback 加分层修复指令：数值偏差先改 shape_spec 再同步 PROFILE，
  编译/结构只改出错构造
- 审核对抗化：先列 3 条"可能错在哪"假设再验证；解析失败/调用失败**不再默认
  放行**（ReTAS 自评偏差），进修复轮

**6. 本地评测基准（`src/bench/` + `src/ui/bench.ts`，新增）**

- 20 题（12 地标 / 4 雕塑 / 4 器物），题目+人工参考答案存 `bench/cases.ts`
- **不透题**：cases 只进判分器；守卫测试断言每题 prompt 与参考答案指纹
  （如 "0.00|0.70,0.15|1.00,…"）不出现在 system prompt / 范例库
- 设置抽屉加「评测基准…」入口：一键跑 20 题（每题走完整生成链路含修复审核），
  按人工参考答案判分（编译+结构+形状度量全过才 pass），显示通过率/轮数/结论
- i18n 补齐词条与 patterns；bench 面板样式进 app.css

**验证**：22 个测试文件 / **173 项**全通过（新增 shape-metrics 8 项：spec 校验 /
插值 / PROFILE 解析 / 指纹 + 真实引擎收腰塔通过、退台锥命中签名；prompts
防透题守卫与 shape_spec 断言）；typecheck ✓、build ✓（dist 已含 beta.1）。

**遗留（记录在案）**
- mesh-profile 按回转体建模：横向展开的建筑/雕塑（鸟巢、动态雕塑）暂不在
  度量范围内，kind 扩展（sections/mask）留到 P1
- 评分阈值（RMSE 0.18 / IoU 0.45 / 计划-代码 0.08）是初值，等第一轮 bench
  数据回来校准
- 基准尚未跑数据（需用户配真实 Key），基线 pass@1 待测；held-out 机制保留位

### v0.7.0-beta.13 已完成

用户报「体素广州塔」仍生成退台锥形塔（像哈利法塔）——beta.11 的轮廓优先方法论
只防住了「哈利法塔→中式塔」方向，反方向「广州塔→哈利法塔」没防住。逆向定位
三层锚定（详见 traps #46）：决策树把哈利法塔参数体系当通用地标指令、范例 69
的函数结构只能表达退台锥形塔 + 范例库「照着改」指令、审核员只信 design_plan
（计划本身被锚定写错则审核必过）。四层去锚定：

**1. 决策树重写（`src/core/prompts.ts`）**

- 删掉「高宽比 8:1~12:1、退台次数、尖塔占比 15%~25%」这套哈利法塔参数体系
- 改为「三座塔 = 三种函数结构」显式对照：哈利法塔=线性收腰+退台+尖塔；
  埃菲尔=拱脚+指数收腰+横平台；广州塔=半径先减后增双曲面收腰（最细腰约
  60% 高、比底顶都细）+细天线；广州塔/小蛮腰进识别词
- 「轮廓张冠李戴 = 形状审核直接 fail」双向列举（广州塔/埃菲尔→退台锥形、
  哈利法塔/铁塔→中式楼阁塔）
- `OUTPUT_SCHEMA.design_plan` ④：点名地标时写目标自己的轮廓数字
  （底/腰/顶宽度比、腰位高度），禁止照抄范例默认轮廓

**2. 范例 69 定位改造（`src/core/examples.ts`）**

- points + 轮廓段代码注释显式标注：默认参数是哈利法塔**演示**；换地标必须
  **重写 body_r/spire_r 的函数结构**（广州塔=半径先减后增），调参数调不出
  另一座塔
- 范例库 header 加唯一例外：「方法类范例（如 69）只借方法、不借参数」

**3. 工作流（`src/knowledge/workflow.ts`）**

- 轮廓优先小节新增：轮廓数字来自对目标本身的知识，不是来自范例默认参数；
  先独立写目标在底/腰/顶的特征宽度，再挑实现手法

**4. 审核员升级（`src/ai/pipeline.ts`）**

- 点名真实地标时先**凭审核员自己的知识独立写出**标志性轮廓特征，再核对计划
  与三视图；design_plan 本身把目标轮廓写错也判 fail
- 典型 fail 例句补「体素广州塔做成退台锥形摩天楼」

**验证**：21 个测试文件 / **163 项**全通过（新增 prompts 防锚定 6 条断言、
pipeline 审核员独立回忆断言）；typecheck ✓、build ✓（dist 已含 beta.13，
升版本先于构建）。

### v0.7.0-beta.12 已完成

用户提出范例库要有更高要求：范例不能是普通简单范例，必须是「有复杂需求、
可拆解、可迁移」的技术手法，并要剔除"非典型（死胡同、无法拆解复用）"与
"重复（同一技术冗余）"的范例。据此对 68 个范例按三档精简到 50 个：

**A 组剔除 7 个非典型/死胡同**（29 六角凉亭、30 楼阁式塔、31 立体主义头像、
32 构成主义雕塑、33 新造型浮雕、45 多肉标签牌、47 XYZ校准块）。
其中 30 楼阁式塔既在 PROMPT_FULL_IDS 全文注入里、又是 beta.11 刚禁掉的
「中式塔」错误模式，是首要删除对象。

**B 组合并删 11 个**（技术并入保留项，不留技术空白）：
- 3.5 肾形 → 3；23 黄金螺旋 / 26 心形线 / 27 玫瑰线 → 24；28 梯形齿 → 66；
  38 内六角扳手架 → 53；21 分格笔筒 → 46；35 横放支架 → 20
- 40 杯垫套装、41 书立、22 沥水皂盒：直接删（技术已由其它范例覆盖）
- 6 处保留项 enrich（applies/points 补入被并技巧，尤其 24 补三种曲线公式、
  46 补放射分格、53 补扳手架变体）

**C 组 4 个仅保持目录**（本就不全文注入）：43 纸巾盒、52 香薰烛台、12 梯田山、25 高斯钟。

**配套修改**：PROMPT_FULL_IDS 23 → 21；决策树 11 处路由重写（删空分类
建筑营造/艺术风格的路由指向，改用「轮廓优先」方法论兜底）；environment.ts
齿轮提示改指第十章 spur_gear；MULTI_PART_OK 删 40；prompts.test.ts 清理
`e.id === 3.5 ? '3b'` 死代码；README 计数同步。

**验证**：21 个测试文件 / 162 项全通过（50 个范例真实引擎编译 + 结构审计：
开放边 0、贴床、除有意多件外单实体）；typecheck ✓、build ✓（dist 已含 beta.12）。

### v0.7.0-beta.11 已完成

用户报两个泛化失败的典型：「多格子的收纳盒 → 生成普通盒子」（特征丢失）、
「体素哈利法塔 → 生成佛塔」（风格错位）。定位：前者是路由+特征约束缺失，
后者是"地标塔"没有范例可套（决策树里唯一的塔是中式楼阁塔）。按三处修复：

**1. 范例与路由（`src/core/examples.ts` + 决策树）**

- 范例 5 从「多肉架（重复阵列）」重做为 **网格分格收纳盒**：cell = (外廓−(n+1)×壁厚)/n
  公式反推 + difference 一次成形，进全文注入；identify 词补"多格/几格/分格/分隔盒"，
  并写明 ⚠️"多格/分格必须出带隔板的格子，禁止退化成单腔盒子"
- 新增 **范例 69 体素地标塔（轮廓参数化）**：r(z) 轮廓函数（收腰+大退台+尖塔）+
  逐列采样体素化；默认参数即哈利法塔轮廓（3 次退台 + 顶部 20% 尖塔）；
  4 组参数扫掠全部 0 开放边、单实体、贴床
- 决策树：建筑营造条目并入地标塔/摩天楼（哈利法塔/埃菲尔/广州塔…），
  ⚠️"不要把哈利法塔/铁塔做成中式楼阁塔"；体素条目区分「噪声地形 → 58」与
  「有明确轮廓的建筑/器物 → 轮廓函数采样 69」
- PROMPT_FULL_IDS 平衡预算：降级 54 线轴、41 书立、22 沥水为目录，升 5 / 69 全文（23 个）

**2. 特征清单防丢失（OUTPUT_SCHEMA + workflow）**

- design_plan 强制四部分，新增 ③特征清单：用户点名的每个特征逐个写明实现方式，缺一不可
- 工作流第 1 步插入"特征清单"环节；新增「创意造型：轮廓优先」小节：
  先把"像不像"翻译成 r(z)/h(x,y) 轮廓与比例数字，风格词是后处理

**3. 形状审核升级 + 审核失败进修复循环（`src/ai/pipeline.ts`）**

- 审核员任务改为三件：列全用户点名特征 → 对照三视图逐项核对（可数特征要数出来）→
  核对整体轮廓比例；"多格只有单腔""体素哈利法塔做成佛塔"列为典型 fail
- 审核失败不再直接交回用户：与机械失败一样带理由自动重抽（共享 2 轮预算），
  连败才交回用户（路线图口径"形状审核连败才交回"落地）

**测试**：21 个文件 / **163 项**全通过，新增 prompt 路由防退化回归
（禁止退化成单腔盒子 / 轮廓优先 / 不要把哈利法塔做成中式楼阁塔）与
pipeline 审核修复循环 2 项；typecheck ✓、build ✓（dist 已含 beta.11）。

**已知边界（记录在案）**
- 文本模型的形状审核没有视觉输入，只能核自洽性——特征核对依赖模型诚实书写
  design_plan；视觉模型（GPT-4o/Claude/GLM-4V 等）才能从三视图数格子/数层
- 评估基准（路线图 P1）仍未落地：下一步建 20 条验收集（含本例两题）做 pass@1 回归

### v0.7.0-beta.10 已完成

用户反馈「M8 螺丝范例能生成，改成 M4 就没办法用」。实测复现（traps #42）：
M4 螺栓螺母 1479 条开放边、错半牙距装配交集体积只有 0.297mm³（M8 9.77），
全部"验证通过"——因为 `parts.ts` 里是一组围绕 M8 调出的绝对常数，且运行时
验证不查网格结构。按"逆向分析、正向解决"分三层修：

**1. 标准件模块全尺寸泛化（`src/knowledge/parts.ts`）**

- 牙宽 `w = min(max(轴向宽, 0.8), 0.64×牙距)`：钳进牙距内，M8 恰好仍是 0.8 不变
- 间隙缺省 `c = min(0.3, 0.24×P)`：间隙占牙深比例恒定，全尺寸啮合深度一致
- 圈数只留完整圈段（`count = floor((length-w)/step)+1`），首尾牙不骑端面
- 螺母刀路下移整牙距 P 保相位 + 半步长 P/96 防棱角贴端面
- 新增 std_pitch / std_waf / std_head_h / std_nut_h 查表：`std_bolt(d, length)`、
  `std_nut(d)` 只传两个参数，M3~M12 自动取标准牙距与六角外形
- 实测：M3~M12 全部 0 开放边、2 件、贴床；对齐交集 0~2.2mm³、
  错半牙距交集 1.3~84mm³（比值 >250），全尺寸真正"能拧"

**2. 运行时裁判升级（路线图 P0 前两项）**

- `src/engine/mesh-structure.ts`：网格审计（开放边/连通分量/体积）从
  tests/helpers 提升为运行时模块，测试与验证共用同一份代码
- `src/ai/verify.ts`：结构审计进运行时——开放边 >0、minZ 埋床/悬空、
  未声明 parts 的多实体都进 problems，带实测值（如"1479 条开放边"）回灌 AI

**3. 自动修复循环（路线图 P0 第三项，`src/ai/pipeline.ts`）**

- 机械性失败（JSON 不可解析 / 静态检查 / 编译 / 几何 / 结构 / 尺寸核验）
  自动带实测问题重抽，最多 2 轮，每轮记入运行日志
- 形状审核是视觉判断，失败不自动重抽，交回用户手动「重抽」
- 重抽源码回灌上限从 4000 → 12000 字符（长源码不再丢要修的那段）

**4. 知识库与范例**

- 第九章使用规则重写：二参调用、间隙自动缩放、全尺寸可用
- P15（自制螺纹）文案指向第九章标准件
- 环境章 0.5 紧固件速查加"螺纹件走第九章"、精简 M2/M2.5 行
- 范例 9 滑杆范围扩到 M3~M12，points 同步；提示词体积回到 80k 守卫线内

**测试**：21 个测试文件 / **161 项**全通过（新增 M3~M12 全尺寸扫掠、
装配阈值、verify 结构审计 6 项、pipeline 自动修复 4 项）；typecheck ✓、build ✓。

**遗留（记录在案）**：非标准直径（如 d=11）配非常规厚度的螺母，刀路棱角
仍有 1e-4 概率与端面对齐产生 2 条开放边；运行时审计会把这类模型打回，
自动修复轮通常换标准尺寸即收敛。彻底解法是螺旋刀路改用单段连续 polyhedron
扫掠，留到曲面章升级时一并处理。

### v0.7.0-beta.9 已完成

对全部 51 个 src 模块 + orca-plugin + tests 做了四路并行全量 review，修掉 8 个确认 bug、
10+ 项风险与若干优化；首次为 providers/config 补上协议级单测。

**1. AI 链路（review 结论：Claude provider 之前基本不可用）**

- Claude 协议：history 以 assistant 开头、或 reroll 时尾部出现连续 user 都会 400。
  `callClaude` 现在在「history + 当前消息」拼完后统一合并相邻同角色并保证 user 起始
  （`normalizeClaudeTurns`，测试抓出"合并必须在拼当前消息之后"这个顺序问题）
- 空 assistant 消息（AI 调用失败的 error 条目）不再进 history：`store.aiHistory` 过滤空文本，
  `callProvider` 再兜一层——否则空 content 会被 Claude/部分兼容端点持续拒绝
- 「重抽」不受 aiBusy 门控 → 生成中可并发两条 runAi：handleReroll 加守卫，chat.ts 统一启停重抽按钮
- AI 响应无代际守卫：生成中新建/载入项目后响应会写进新项目。runAi 记录 projectId，不一致丢弃（与编译 generation 对等）
- 原图缓存键从 userMessage 文本改为聊天条目 id（同文本两次带图发送互相覆盖）

**2. UI/状态**

- `params.ts`：聚焦守卫原来是"任一控件聚焦就冻结全部 binding"，改为按 binding.focusEl 只跳过正在输入的那一个；
  color/font 文本框补上同样的守卫
- `projects.ts`：抽屉闭包捕获打开时刻的 project 快照，期间继续编辑再点"保存/导出"存的是旧内容 → 改传 getter
- `dom.ts` drawer：加幂等 close + 活动抽屉栈，Esc 只关最上层
- `chat.ts`：附件压缩异步竞态可突破 3 张上限（push 前复查）；消息列表前缀一致时增量 append，不再整列重建
- `store.ts`：删除抽屉改造后的死代码（examplesOpen/settingsOpen/lastAiMessage/updateChat/toggleCode 等）
- `replaceSource`（AI 生成/范例/图片导入）改用新源码默认值，不再沿用上个项目同名旧参数；
  setSource（手改）保持 merge 语义
- `viewer.ts`：源码页签遮挡时暂停 rAF 渲染循环（setVisible），dispose 取消 rAF
- `renameProject` change+blur 双触发改为只留 change

**3. 存储/引擎/核心**

- localStorage 项目/历史 JSON 损坏时先备份原文到 `*:corrupt-backup` 再按空列表处理，不再静默抹掉
- `openscad.worker.ts`：字体文件名过滤规则 `[^\w]` 会把纯中文名坍缩成同名互相覆盖 → 只过滤路径分隔符/控制字符 + 重名加序号
- `compiler.ts`：Worker 构造挪进 Promise executor（CSP 禁用 Worker 时 reject 而非同步 throw）；
  字体 buffer 复制后 transfer，不再对几 MB CJK 字体做结构化克隆；compileBatch 支持中止
- `logs.ts`：`^CGAL` 噪声规则吞掉真实的 `CGAL ERROR: assertion violation` → 负向先行排除
- `scad-parser.ts`：赋值行改引号感知扫描器，`name = "a;b";` 不再丢参数；
  color/font 特殊标记只在整条注释恰好是该词时生效（`// base color` 误判取色器）
- `defines.ts`：单引号字符串剥引号后按双引号序列化（OpenSCAD 不支持单引号）
- `prompts.ts`：JSON 前后混入说明文字时回退提取第一个平衡的 `{...}`（extractBalancedJson）
- `part-spec.ts`：castRay 加每三角形 AABB slab 预筛（大网格射线测量明显提速）；
  pitch 偶数间距取中位均值；center 检查增加"轴点在包围盒内"校验
- `image-grid.ts`：rows 受 MAX_ROWS(200)+总格数(4096) 双重上限，竖长图不再生成几万格编译超时；
  实体数文案改为"底板 + N 个像素块"（连通实体实际是 1 个）；image-import load/refresh 重复计算合并
- `config.ts`：loadConfig 逐字段类型校验，坏档不再让 .trim() 抛 TypeError
- `i18n.ts`：观察 attributes（title/placeholder/aria-label/alt），程序化写入的动态文案基线自适应，自写守卫防死循环
- 清理 core/types.ts、engine/types.ts 的 Chrome 扩展时代残留注释与失效的 traps 引用

**4. orca-plugin / proxy（用户感知：AI 代理静默死亡）**

- `local-proxy.mjs`：上游响应流无 error 监听会未捕获崩溃进程（隐藏服务死了无人知晓）；
  headersSent 后二次 writeHead 崩溃；413 先销毁 socket 客户端收不到；上游 60s 超时。四处全修
- `install-common.psm1`：端口 17329 只停命令行含 local-proxy.mjs 的进程，其它占用者警告并中止，不再误杀
- `uninstall.ps1`：恢复备份前检查当前 index.html 仍含注入 marker（Orca 升级覆盖后不再回写旧版页面）
- `install.ps1`：UAC 提权 `-PassThru` 透传子进程退出码，install.bat 的 errorlevel 判断生效
- `proxy/worker.js`：可选 PROXY_TOKEN 共享密钥（设置后必须带 x-proxy-token），wrangler.toml 加部署警告
- `package.json`：加 `engines: node>=18`

**5. 测试**

- 新增 tests/providers.test.ts（9 项：Claude 合并/user 起始/空文本过滤/重试策略）
- 新增 tests/config.test.ts（6 项：坏档容错/__proto__/字段类型）
- scad-parser / defines / logs / prompts 各补 beta.9 回归用例
- 20 个测试文件 / 144 项全通过（含 67 范例真实引擎编译 + 结构审计）；typecheck ✓、build ✓

**review 后确认不修的项（留档）**

- plugin.js 标签定位常量（262/312/47）是 CSS 逻辑像素，DPR 无关，无需换算
- postJson 无整体超时：生成式请求时长不可预估，固定超时会误杀长生成；待 UI 加取消按钮后一并做
- ui/logs.ts 全量重建：仅在抽屉打开时刷新，500 条上限成本可接受
- app.ts 拆分 ai-controller 留到独立版本

**踩坑**：先 `npm run build` 后才升版本号，dist 里底栏还是旧版本（`__APP_VERSION__` 是构建时从
package.json 注入的）→ **升版本必须在 build 之前**，发布顺序固定为：改 package.json → build → 验证产物版本 → 提交。

### v0.7.0-beta.8 已完成

交互层第二轮：所有居中浮窗改成贴边滑入的侧栏，确认操作改成底部确认条。

**1. 抽屉组件（`src/ui/dom.ts`）**

- `modal()` 删除，改为 `drawer(title, body, onClose, { side, width })`
- 全高贴边面板：left / right 两侧滑入（220ms），点击面板外或 Esc 关闭，无深色遮罩
- 宽度默认 460px，窄屏自动 `min(width, 94vw)`；`drawer-body` 负责滚动
- 调用方函数统一改名 `openXxxPanel`，`modal-body / modal-actions` 改成 `drawer-body / drawer-actions`

**2. 各面板归属**

- 左侧（浏览类）：范例库（620）、历史版本（440）、项目（460）
- 右侧（工具类）：模型设置（460）、图片转像素画（440）、分件导出（460）、运行日志（600）、批量变体（780）、关于（380）

**3. 确认条（`src/ui/toast.ts` 的 `confirmBar`）**

- 替换 3 处 `window.confirm`：新建项目覆盖、清空历史、删除项目
- 底部操作条 + 确认 / 取消，6 秒自动收起；不再弹系统对话框

**4. 样式**

- `.modal-*` 整段删除，新增 `.drawer-*` 与 `.confirm-bar`，浅色主题同步

**验证**：typecheck ✓、build ✓、18 个文件 / 120 项测试 ✓；
浏览器实测：范例 / 历史从左滑入、设置从右滑入、点击面板外关闭，全部 PASS。

### v0.7.0-beta.7 已完成

交互层调整：把「文件」菜单里的常用项提到常驻工具栏，单击可达。

**1. 顶栏结构：菜单 + 工具栏**

- 新增 `.header`（顶栏 + ribbon 两行），`.app` 网格首行由固定 52px 改为 `auto`
- `.topbar` 保留 文件 / 视图 / 帮助 菜单与项目名、状态；移除右侧「保存 / 历史 / 导出」三个重复按钮
- 新增 `.ribbon` 常驻工具栏，按组用竖线分隔：
  - 项目组：新建 / 打开 / 保存 / 历史 / 快照
  - 创作组：图片转像素画（原来只能从「文件」二级进入）
  - 导出组：导出 STL（主色）/ 分件导出 / 3MF / SCAD / JSON
- 窄屏（≤980px）整条工具栏 `overflow-x:auto` 横向滚动，不挤压主界面；≤700px 时网格行改为 `auto auto auto`
- 浅色主题补 `.ribbon` 背景；删除已无用的 `.topbar-actions` 样式

**2. 文案与 i18n**

- 新增「快照 / 历史 / 图片转像素画 / 分件导出 / 从图片生成像素画…」等中英词条
- 按钮 tooltip 标注快捷键（打开 Ctrl/⌘+O、保存 Ctrl/⌘+S）

**验证**：typecheck ✓、build ✓；浏览器实测 1302×1030 下工具栏 11 个按钮无重叠，点「图片转像素画」正常弹出对话框。

**说明**：菜单仍保留全部入口（含保存快照、导出各格式、图片导入），工具栏只是把高频操作提到一级，后续加功能直接往 ribbon 分组里放。

### v0.7.0-beta.6 已完成

阶段 3 的第二部分：补上"截面在变"和"内部是网格"两类造型，阶段 3 至此收尾。

**1. 曲面与点阵模块库（`src/knowledge/surfaces.ts`，第十二章）**

- `loft(sections)`：多层点列（`[z, [[x,y],…]]`）用 polyhedron 缝成封闭曲面，首尾自动封盖
- `sweep(path, profile)`：截面沿平面折线扫掠，切向取中心差分（转角自动做斜接）
- `rows_mesh(rows)`：loft/sweep 共用的底层网格器；四边形侧面 + 反向底盖 + 正向顶盖
- `rod(p1, p2, r)`：两点圆杆，`tilt = atan2(水平投影, dz)` 保证杆指向 p2（不是镜像方向）
- `lattice_block(size, cell, strut, diag)`：立方晶格 + 可选体对角线；每个节点补同半径球，
  杆件在节点处实重叠，union 后仍流形；最后 `intersection` 裁到精确尺寸、底面贴床
- `circle_pts` / `round_pts` / `sect`：统一截面点数与绕向的生成器

**2. 范例 67 / 68（新分类「曲面与点阵」）**

- 67 放样花瓶：外层 loft 减内层 loft；内层按每一层的实际外轮廓内缩 2×wall，
  壁厚是常数（不是整体缩放，见 traps #35）
- 68 点阵晶格块：`lattice_block` + 可选外框；默认 diag=true，单一流形实体

**3. 提示词**

- 第十二章插入在第十一章之后；决策树新增「曲面与点阵」条目；补充执行细则加一条
- 预算从 78,716 涨到 78,939（守卫 80k）：为腾空间把范例 51（六边形壁架）、64（螺旋楼梯）
  从"附源码"降为目录条目（全源码范例 27→25，目录条目 40→42），技巧在 63/37 中已覆盖

**验证**：18 个测试文件 / 120 项 ✓、typecheck ✓、build ✓；67 个范例全部真实引擎编译通过；
新增 `tests/surfaces.test.ts`（5 项：loft 体积与封闭性 / rod 方向 / sweep 弯梁 / 点阵流形 / 体对角线点阵）。

**踩坑**：内层放样用"整体缩放"会在瓶口处涨出外壁 → traps.md #35（已修）。

**阶段 3 完成**。下一步候选（v0.8 方向，待定）：三维路径 sweep、点阵与外壳的夹芯自动生成、曲面细分质量评估。

### v0.7.0-beta.5 已完成

阶段 3 的第一部分：装配体从"能并排摆"走到"能分件导出 + 能核验件数"。

**1. 网格分件（`src/core/mesh-parts.ts`）**

- 二进制 STL → 顶点按 1e-3mm 量化焊接 → 并查集 → 连通实体
- 每件输出包围盒 / 尺寸 / 体积 / 三角形数；`splitMeshParts` 同时生成逐件二进制 STL（法线重算）
- 上限 30 万三角形：超过不拆（避免建几十万字符串键卡 UI）；零件穿插被布尔并集烘成一件后不可逆
- `analyzeMeshParts` 只统计不生成 STL，供验证用

**2. `part_spec` 新增 `parts` 检查**

- `{ "kind": "parts", "count": 2 }`：按连通实体数核对装配件数；件数不符会提示"穿插被烘成一件"
- 只有声明了 parts 检查才做分件统计，其它规格的验证成本不变

**3. 分件导出（UI）**

- 文件菜单新增「分件导出…」：弹窗列出每件尺寸 / 体积 / 面数，可单件导出或「全部导出」（间隔 300ms，防浏览器合并下载）
- 文件名 `<项目名>_part01.stl` 起

**4. 提示词：第十一章「装配体与分件」**

- 每个零件一个 module、并列摆放、间隙 ≥0.5mm、贴床；件数写进 parts 检查
- OUTPUT_SCHEMA 增加 parts 示例；补充执行细则加一条
- system prompt 78,115 → 78,716 字符（守卫 80k，余量约 1.3k）

**验证**：17 个测试文件 / 115 项 ✓、typecheck ✓、build ✓；
新增 `tests/mesh-parts.test.ts`（4 项：两件拆分尺寸体积 / 分件 STL 可重解析 / 穿插合并成一件 / 齿轮对件数）。

**踩坑**：`noUncheckedIndexedAccess` 下 TypedArray 复合赋值与读取 → traps.md #34（已修）。

**下一步（阶段 3 剩余）**：曲面与点阵（loft/sweep 放样 + 点阵填充）。→ 已在 beta.6 完成。

### v0.7.0-beta.4 已完成

三阶段计划的第二阶段：让模型对"关键尺寸"负责，而不只是"能编译、看着像"。

**1. `part_spec`：AI 声明关键尺寸，引擎实测复核（`src/core/part-spec.ts`）**

- `replaceSource` 新增可选 `part_spec` 数组（3~8 条），进 `normalizePartSpecs` 清洗
  （丢弃非法坐标/非正数/未知 kind，最多 12 条）
- 五类检查：`size`（包围盒）、`hole`（孔心径向第一条实体面 → 孔径）、
  `pitch`（沿 +Z 射线穿过牙型区的实体间距中位数 → 牙距）、
  `teeth`（分度圆绕圈采样，数实体连通段 → 齿数）、`center`（两轴距 + 两处轴孔通透）
- 底层是 Möller–Trumbore 射线求交 + 法线朝向判定进入/离开，二进制 STL 直接解析
- 默认公差：size/hole 1.0mm、pitch 0.15mm、teeth 精确、center 0.5mm
- 失败项写进 `problems`（带实测值），随 `rerollContext` 回灌给 AI 重抽；
  报告同时进 `summaryText`，纯文本模型也能看到实测值

**2. 渐开线齿轮模块（`src/knowledge/gears.ts`，第十章）**

- `inv_deg(r, rb)`：渐开线函数 `inv(a)=tan(a)-a`，按半径反算角度
- `gear_tooth` / `gear_outline` / `spur_gear(z, m, thickness, bore)`
- `gear_center(m, z1, z2) = m(z1+z2)/2`：中心距硬约束
- 压力角 20°、齿顶 m、齿根 1.25m、基圆 rb=rp·cos20°
- 网格验证：20 齿 m=2 → 外径 44、openEdges 0、单实体；12 齿 m=2.4 也能数准
- 内齿圈仍用范例 62 的梯形近似（内齿渐开线方向相反，暂不做）

**3. 范例 66 渐开线齿轮对**

两只齿轮按拆解图并列，`center_distance` 由公式算出写进注释与 points；
加入 `MULTI_PART_OK`。范例 28 更名"齿轮（梯形齿近似，只适合装饰）"，
决策树明确"要能转起来的齿轮用 66"。

**4. 提示词**

- OUTPUT_SCHEMA 增加 `part_spec` 示例
- 第十章：齿轮规则 + part_spec 写法 + 螺纹孔按公称直径写
- 决策树：机械传动指向 66；紧固件提示声明 hole+pitch
- system prompt 71.0k → 78.1k 字符（守卫线 80k，余量约 1.9k，下次加内容要先精简目录条目）

**验证**：16 个测试文件 / 111 项 ✓、typecheck ✓、build ✓。

**踩坑**：齿轮首版齿廓炸成散点（弧度/度数混算）→ traps.md #33（已修）。

**下一步（阶段 3）**：装配体工作流（零件表 + 位姿 + 分件导出）、曲面/点阵（loft/sweep + gyroid）。

### v0.7.0-beta.3 已完成

复杂需求的第一刀：把"每次重画牙型"换成分级标准件。三阶段计划中的第一阶段（机械精度）。

**1. 标准件模块库（第九章，注入 system prompt）**

`src/knowledge/parts.ts`（`PARTS_CODE` 可被范例复用）：

- `thread_ridge`：可打印梯形牙，48 段/圈叠成右旋螺旋；牙高 0.55P
- `std_bolt`：六角头 + 螺杆芯 + 螺旋牙，默认 M8×1.25
- `std_nut`：同一螺旋径向/轴向各放大 clearance 后当刀具挖掉 → 牙型成对
- `std_screw_hole` / `std_washer`
- 提示词写明公制粗牙牙距表、M6 以下不推荐、打印方向与"靠拧不靠插"

**2. 装配级校验（不是只看网格完整）**

`tests/parts-library.test.ts` 用布尔交集验证配合：

- 拆解件：0 开放边、2 个实体、贴床
- 螺母按整牙距对齐套在螺杆上：交集体积 < 2.5 mm³（0.3 间隙能套进去）
- 错开半牙距：交集体积 > 8 mm³（证明牙型真的在啮合，不是两根光柱）

**3. 范例 9 重做**

从"视觉螺栓（一摞圆盘）"换成 `M8 螺栓螺母套件（可拧）`：螺栓 + 螺母两件，
牙型、间隙、相位、打印方向都在 points 里写清楚；加入 MULTI_PART_OK。

**验证**：14 个测试文件 / 100 项 ✓、typecheck ✓、build ✓；
system prompt 仍在 80k 字符守卫线以内。

**下一步（三阶段计划的阶段 2/3）**

1. `part_spec` 特征级校验：螺栓/齿轮/轴孔在运行时按标准尺寸核验（孔径、牙距、齿数、中心距）
2. 装配体工作流：零件表 + 位姿 + 分件验证/导出
3. 曲面与点阵：loft/sweep 放样 + gyroid 点阵，与 CSG 外壳做 intersection

### v0.7.0-beta.2 已完成

用户反馈：只能靠文字描述，遇到"按这张图做"的场景，AI 只能反问或要 GeoJSON。给对话加参考图附件：

- 输入框新增「图片」按钮 + 隐藏 file input，支持多选、粘贴、拖拽；最多 3 张
- 上传时在浏览器内压到最长边 1024 的 JPEG（透明铺白），并生成 160px 缩略图；
  完整图只进请求，聊天记录只存缩略图，避免 localStorage 被大图撑爆
- `AiRequest` 新增 `images?: string[]`；`callProvider` 改为接收图片数组：
  OpenAI 兼容接口发多条 `image_url`，Claude 按 dataURL 自动识别 media_type
- 视觉模型：用户附件在前、当前模型预览截图在后，并注入【附件】说明，
  要求把图片当形状参考、不要当作可 import 的文件
- 纯文本模型：不发送图片，注入"看不到图片"的说明，并在发送时 toast 提醒换视觉模型
- 「重抽」会按原始用户消息找回附件原图（内存缓存最近 10 条，不落盘）
- 聊天消息渲染缩略图；新增中英文文案；新增 2 项 pipeline 单测（纯文本 / 视觉两种路径）

验证：typecheck ✓、13 个测试文件 / 97 项 ✓、build ✓。

### v0.7.0-beta.1 已完成

发布前做了一轮全量代码与逻辑 review（AI/引擎、UI/状态/存储、构建/插件/测试三路并行），
修掉以下真问题后打 beta：

- `scad-parser`：`/* [组] */ size = 30;` 同行变量原来会被整行跳过；字符串里的
  `http://…` 原来会被当成行注释截断。两处都修了，并新增 2 项回归测试
- `lint`：`$fn` / `while` 检查原来扫全文，注释或字符串里出现就误报；改为先
  `stripCommentsAndStrings()` 再匹配，重复赋值扫描同源。新增 2 项测试
- `ai/providers`：fetch 网络失败原来直接抛错不重试（与 429/5xx 的重试策略不一致），
  改为同样按指数退避重试，最后一次才报错
- `ai/config`：`provider in PROVIDERS` 会把 `__proto__` / `constructor` 判成合法
  provider，改用 `Object.hasOwn`
- `state/store`：`loadProject` 直接信任存档里的 paramValues，源码被外部改过时参数会失配；
  改为 `mergeParamValues(parsed.params, saved)`
- `core/prompts` + `knowledge/workflow`：self_check 还写着 S01~S06，但规则表已扩到 S01~S08

review 后仍保留的已知取舍（不算 bug，写在这里避免下次重复报）：

- `reviewDesign` 审核调用失败默认放行：审核只是二次校验，不能让厂商接口故障阻断出图
- localStorage 写入失败静默：避免存储满时阻断编辑；历史/项目仍有内存态可用
- `compiler` 超时 terminate 无法中断 WASM 同步执行：这是 WASM 的硬限制，超时只能杀 Worker

验证：typecheck ✓、13 个测试文件 / 95 项 ✓、64 个范例真实引擎 + 结构审计 ✓、build ✓。
版本 0.6.6 → 0.7.0-beta.1，打 tag `v0.7.0-beta.1` 并推送到 GitHub。

### v0.6.6 已完成

用户反馈：部分范例"结构缺失 / 衔接不顺 / 偏移"，点名 9 个。为了不靠猜，
先写了离线 STL 软件光栅器（临时脚本，已删除），把全部 66 个范例编译成 STL、
按 4×4 拼图渲染逐个目检，再回到代码定位。

**删掉（救不回来）**

| id | 名称 | 原因 |
| --- | --- | --- |
| 55 | 便签弹簧夹 | 只是两块平行板，没有弹性夹持结构，用户"看不懂、不会好用" |
| 66 | 平面关节机械臂 | 销轴长度不匹配、无垫圈/轴肩，装配顺序混乱，用户判定"不好组装" |

**重做 / 修复（14 个）**

| id | 问题 | 修法 |
| --- | --- | --- |
| 3 月牙盒 | 内腔用原始尖角轮廓内缩，凹口处壁厚归零 | 先 offset(+fillet) 出外形，内腔从同一轮廓 offset(-wall) |
| 3.5 肾形盒 | 同上 | 同上 |
| 4 方盒 | minkowski 圆角导致拐角壁厚变薄、参数极端时穿孔 | 改成直角厚壁方盒，圆角需求指向范例 17 |
| 7 铭牌 | 用户报"编译失败"；实测是中文/字体名问题 | 去掉 font 参数，参数说明标注仅拉丁字符 |
| 9 螺栓 | 只有一叠圆盘，没有螺旋牙 | 36 段/圈 rotate_extrude 叠成真实螺旋 + 六角头；内缘埋 0.6mm 消除 58 条开放边 |
| 11 群山 | 峰底半径超出底板，山脚悬空 | 峰径由底座反推，副峰排椭圆且扣半径 |
| 16 马克杯 | 把手是整环，半圈穿进杯内 | 半环 rotate_extrude(180) + 先 union 后挖内腔 + 环径 32→50 |
| 20 手机支架 | 背板转成 -72°，几乎平躺 | rotate([-tilt,0,0])，18° 后仰 |
| 23 黄金螺旋盘 | 只有一条悬空螺旋带，没有盘 | 加圆底板；带宽夹到 r0-3，消除中心自交（2 条开放边） |
| 24 香薰盘 | 把螺旋"凸起带"当槽，看着像同心环 | 改成盘面挖螺旋槽（6° 分段梯形）+ 中心烛槽 |
| 25 高斯钟 | 比例太瘦，像女巫帽 | 高 40 / 宽 120 / σ=宽/5，肩部饱满 |
| 57 螺旋桨 | 桨叶太窄，像一根长枪 | 默认 3 叶、弦长 24、毂径 26 |
| 60 像素画 | 2 级像素只露出 0.5mm，肉眼是平面 | 方块露出高度 = 等级×layer；`image-grid.ts` 同步 |
| 48 螺旋花瓶 | 扭曲过强、口沿破碎感 | 默认 twist 120→90、波纹 0.12→0.06 |

**验证**

- 64 个范例全部真实引擎编译 + 结构审计（开放边 / 连通分量 / 贴床）通过
- typecheck ✓、13 个测试文件 / 91 项 ✓、build ✓
- 新踩的 5 个坑全部写进 traps #28~#32

### v0.6.5 已完成

用户反馈：范例要再梳理，只把真正有效的部分作为输入，非关键内容不放进 prompt。

**做法：范例拆成「附源码」与「目录」两级**

- `examples.ts` 新增 `PROMPT_FULL_IDS`（26 个）：只给模板价值高、技巧不可替代的范例
  附完整源码，每个主要工艺手法至少保留一个
- 其余 40 个在 prompt 里变成 3 行目录：`范例 N：名称（分类·难度）｜目录 / 适用 / 思路`，
  不给代码——模型知道这类东西有解、有思路，但不占上下文
- UI 范例库不受影响：66 个仍然全部可用、可一键载入
- 效果：system prompt 117,828 → **68,567 字符（-42%）**，其中范例段约 50k

**附源码的 26 个（模板清单）**

1 高足碗 · 2 花瓶 · 3 月牙盒 · 3b 肾形盒 · 6 卡扣盒 · 7 铭牌 · 9 螺纹 · 10 hull 有机体
11 群山 · 16 马克杯 · 17 圆角盒 · 20 手机支架 · 22 沥水 · 30 塔 · 37 挂钩 · 41 书立
49 燕尾榫 · 51 六壁架 · 54 线轴 · 57 螺旋桨 · 58 体素 · 59 蜂窝板 · 60 像素画 · 62 齿轮组
63 桁架桥 · 64 螺旋楼梯

**测试守门（新增 4 项，共 91 项）**

- prompt 总长 < 80k，且标题里的「N 个附源码」与常量一致
- 66 个范例在 prompt 里都有条目；「｜目录」标记数 = 40
- 代码块数量 = 26；`PROMPT_FULL_IDS` 编号都存在
- 所有范例源码仍逐一真实编译 + 结构审计（原有回归不变）

### v0.6.4 已完成

用户反馈：不要过度考虑可打印性，优先满足设计意图与功能；并且要支持复杂模型——这是 AI 的优势。

**1. 提示词重新定级：可打印性从"硬约束"降为"参考"**

- `src/knowledge/rules.ts` 文件头与渲染标题改为「八、结构正确性（硬）与工艺参考（软）」，
  明确优先级：设计意图 > 功能实现 > 结构正确 > 工艺便利
- 结构类 S01~S06 仍是引擎复核的硬约束；工艺类 P 改为「挑 1~3 条最相关的写进 self_check」，
  并写明"不要为了好打印删功能、砍尺寸、换器物；冲突时保留功能，说明需要支撑即可"
- S05 超热床条款软化：在 design_plan 注明可分两段，不擅自缩小用户尺寸
- `OUTPUT_SCHEMA.self_check` 说明同步放宽（工艺类不再要求 ≥3 条）

**2. 复杂模型显式支持**

- `src/knowledge/workflow.ts` 新增「复杂模型：把结构做全，不要为了省事降级」小节：
  机构按真实运动关系建模（齿数比/中心距/行程），装配体按拆解图输出，结构件用循环 + module
- 单文件行数上限从"≤300 行，超过 400 行算过于复杂"改为"600~800 行都正常"
- 新增「工艺让步」：深悬垂/大跨度保留功能，只在 narration 说明需要支撑或分件
- 补充执行细则新增两条：设计意图优先、复杂模型是优势

**3. 新增复杂范例 62~66（全部过真实引擎 + 结构审计）**

| id | 范例 | 类别 | 关键点 |
| --- | --- | --- | --- |
| 62 | 行星齿轮组 | 机械传动·复杂 | 齿数约束 ring=sun+2×planet、中心距、梯形齿、内齿圈反齿槽、拆解排布（5 件） |
| 63 | 桁架桥摆件 | 工程结构·复杂 | 两点式 beam 模块、Warren 交替斜杆、横向连系、可调节间数（单件，1530 tri） |
| 64 | 螺旋楼梯 | 工程结构·复杂 | 扇形踏步 polygon、踏步 6% 咬合、beam3d 螺旋扶手（单件，4706 tri） |
| 65 | DNA 双螺旋摆件 | 科学造型 | 重叠球链（球心距 < 2r）、对径双链、躺平圆柱横档（单件，$fn=20 控制面数） |
| 66 | 平面关节机械臂 | 机械装配·复杂 | hull 胶囊臂、销孔 clearance、端帽销轴、开口槽夹爪（多件平铺） |

- 决策树补 3 类：机械传动与机构 / 工程结构 / 科学与抽象造型
- 复合物体补充"先列部件表，再给每类部件挑范例"
- `MULTI_PART_OK` 扩到 `{6, 19, 40, 49, 62, 66}`
- 87 项测试全通过（66 个范例逐个真实编译 + 开放边/连通性/贴床审计）

### v0.6.3 已完成

**1. 图片 → 像素画能力（借鉴外部"敲豆豆"案例的思路，自写实现）**

引擎读不到图片文件，所以整条链路在浏览器里完成：

- `src/tools/image-grid.ts`：`gridFromImage()` 区域平均降采样 + 透明度按白底合成 +
  色阶量化；`gridToScad()` 生成完整 Customizer 源码；`countParts()` 估算实体数
- 编码方式：像素数据写成 **字符串常量**，SCAD 端用 `[for (c = pixels) ord(c) - 48]`
  还原成数字数组（OpenSCAD 没有字符串下标，但可以直接迭代字符串）
- `src/ui/image-import.ts`：文件菜单「从图片生成像素画」→ 选图、网格宽度、色阶、
  样式（分层浮雕 / 拼豆空心珠）、反相、实时预览、生成
- 生成后自动写入历史（新增 `image` 动作类型），可直接调参、导出
- 测试：`tests/image-grid.test.ts` 6 项，含"生成源码丢进真实引擎编译 + 结构审计"

**2. 范例 60 / 61**

- 60 像素画 / 拼豆板（新分类「像素与图案」）：16×16 心形内置图案 + 字符串解码 +
  浮雕/拼豆双模式
- 61 磁吸收纳条（「墙面收纳」）：圆角长条 + 背面一排盲孔磁铁槽，孔朝上打印不桥接

**3. 历史入口（用户反馈：路径藏得深）**

- 顶栏新增「历史」按钮（保存 / 历史 / 导出）
- 每个历史条目新增「查看代码」，点开才创建节点渲染源码（避免几十条全量预渲染）

**4. 知识库同步**

- SCAD 语言参考新增「字符串」小节（`str / len / chr / ord`、可迭代字符串、无下标）
- 决策树补「像素与图片类」「磁吸收纳」两类
- 是否删除旧范例：61 个全部通过真实引擎 + 结构审计，没有结构性问题；
  三个艺术风格范例（31/32/33）与重复度较高的 35 保留，作为"风格迁移"参考，
  删掉反而会打乱 id 引用（决策树、MULTI_PART_OK、用户历史）

### v0.6.2 已完成

外部案例里三个值得吸收的技术点，做成范例 57~59（全部自写，不复制第三方代码）：

- [x] 57 螺旋桨（机械零件·复杂）：翼型截面 `hull(两圆)` + `linear_extrude(twist, scale)` + 桨距旋转 + 绕毂阵列
- [x] 58 体素地形摆件（体素造型·经典）：`fract(sin(n+seed)*43758.5)` 值噪声 + 方块柱阵列 + 底座
- [x] 59 蜂窝穿孔减重板（机械零件·经典）：`intersection(内缩区, 六边形阵列)` 一次减掉，边框完整
- [x] 决策树补 3 类：叶片与流体件 / 体素与像素风 / 减重与透气板
- [x] 常见错误补 38（hull 链式放样）；规则 0.3 与 S02 按实测改写
- [x] 59/59 范例真实引擎回归通过；版本 0.6.1 → 0.6.2

**两个被实测推翻的直觉**（详见 traps #26 #27）

1. **体素不是"越小重叠越好"**：整片规则网格严格相邻反而 0 开放边（Manifold 合并共面），
   加 0.01mm 缩放会在角上留退化重叠，开放边 0 → 14；错位时才要 ≥0.2mm 实重叠。
2. **hull 链式放样不能稳定用于叶片**：叶片本体 0 开放边，但并进桨毂后随步长在 0~40 条之间跳
   （根因是圆角翼型与柱面近乎相切）。改用 twist 挤出后 6 组参数全 0。

### v0.6.1 已完成

用户提供 12 份第三方 SCAD 案例（`外部代码案例/`，已 gitignore、绝不入库/推送）。
逐份阅读 + 真实引擎实测，得到四条可复用结论，并落进知识库：

- [x] `src/knowledge/environment.ts` 新增「零、运行环境与硬限制」章，排在工作流程之前：
      无第三方库 / 无 CJK 字形 / minkowski 性能红线 / 无外部文件 / M 规格速查表
- [x] 常见错误清单补 34~37（include 库、中文 text、minkowski 圆角、体素对角共棱）
- [x] S02 反例补「体素方块边对边、角对角接触」
- [x] `tests/knowledge-environment.test.ts`：章节内容、插入顺序、错误清单编号、S02 反例
- [x] 版本 0.6.0 → 0.6.1；typecheck / 测试 / build 全通过

**实测结论（12 份案例的可用性分级）**

| 案例 | 能否直接用 | 结论 |
| --- | --- | --- |
| ChainMaker / 齿轮生成器 / 复合齿轮 / 螺丝螺母垫圈 / 敲豆豆 / BULLONE | ✗ | 全部依赖 BOSL2，include 只 warning，函数变 unknown module |
| Propeller | ⚠️ | 可用但 34 条开放边、埋床 5mm；`hull` 链式放样思路值得学 |
| 我的世界地形 | ⚠️ | 可用但 559 条开放边（对角方块只共棱）+ 编译 3.1s |
| hooks | ✓ | 1 实体、0 开放边、贴床；蜂窝穿孔 + 交错 peg 值得学 |
| Chicken | ⚠️ | 2 件 + 埋床 16mm；scale 亲子款思路可爱但技术含量低 |
| 更多的字体 | ✗ | 单个圆角字实测编译 338 秒（minkowski + $fn=100） |
| 拉链拉片 v17 | ✗ | 依赖 MakerWorld 专用字体 + SVG 资产；但 `missing_glyphs()` 缺字自检思路很好 |

**三个技术点已在 v0.6.2 落地成范例 57~59**（叶片改用 twist 挤出，详见 traps #27）
1. `hull` 链式放样（Propeller）：切片逐段 hull → 叶片/螺旋桨/船体，现有范例只有 hull 团块
2. hash 噪声体素地形（我的世界）：`fract(sin(n+seed)*43758.5)` + 值噪声，全新品类
3. 六边形穿孔减重（hooks）：`intersection()` + 蜂窝阵列，现有范例没有减重镂空

### v0.6.0 已完成（prompt 重构 + 范例扩充 + 端到端试跑）

**A. prompt 质量整改**
- [x] A1 清除陈旧描述：范例库头部与决策树的 "hull/minkowski 本地不支持、验证会跳过"
      全部替换为真实引擎口径；`verifiable` 字段已无消费者，整列删除（48 处）
- [x] A2 新增「一、工作流程」章（`src/knowledge/workflow.ts`）：判 action 类型 →
      replaceSource 五段流程（选范例/数值演算/写码/自检/输出）→ updateParams → 输出纪律 → clarify
- [x] A3 章节重排：输出 schema → 工作流程 → 语言 → Customizer → 编辑器 → 范例 →
      决策树 → 常见错误 → 硬约束（rules.ts）→ 补充细则；尾部的判定规则整段迁走
- [x] A4 决策树补全缺口：原树只映射到范例 33，现补齐 35~56 共 9 个新分类
      （桌面理线 / 细长收纳 / 盒盖配合 / 抽屉分隔 / 壁挂承重 / 装配配合 / 照明香氛 / 卷材线轴 / 纸张票据）
- [x] A5 不做 COMMON_ERRORS 激进去重：重复对 LLM 合规有正向作用，只清矛盾与过时内容

**B. 范例扩充（48 → 56）**
- [x] 49 燕尾榫拼接块（装配结构，两件套）/ 50 卡扣式圆盖 / 51 六边形壁架（钥匙孔）/
      52 香薰烛台 / 53 批头收纳座 / 54 线轴支架 / 55 便签弹簧夹 / 56 直角角码（沉头孔+螺母槽）
- [x] 原计划里的"线缆夹/抽屉分隔/卡扣盖"已有 36/42/6，改补真正缺的技术点
      （悬臂轴、楔形夹缝、沉头孔+螺母槽、钥匙孔挂孔）
- [x] 8 个新范例一次通过 `tests/examples-real-engine.test.ts`：56/56 编译成功、
      开放边 0、minZ=0、单连通体（49 为两件套，已加入 MULTI_PART_OK）

**C. 子 agent 端到端试跑（评测结论）**
- [x] C1 导出 system prompt（91,611 字符）+ user context 模板到临时目录
- [x] C2 子 agent 扮演模型，按 6 条需求产出 JSON（5 条 replaceSource + 1 条 clarify）
- [x] C3 真实引擎复测：**5/5 编译成功、开放边 0、minZ=0、4 个单连通体 + 1 个声明式两件套**，
      lint 全 clean（除 1 条误报，已修）。action 判定 6/6 与 prompt 规则一致
      （"好看的东西"→clarify；"圆盒+盖子"→两件并声明）
- [x] 试跑暴露的两个真问题，已回填 prompt / lint：
      1. `wall_clearance` 被 lint 当成壁厚误报（<0.8mm）→ lint 增加间隙类参数豁免 + 单测
      2. 400mm 分隔条一次打印不下，模型只改参数没拆件 → S05 判据补"单件最长边 ≤ 热床"，
         决策树抽屉分隔段补"超热床必须两件对插或分两段"
- [x] 版本 0.5.0 → 0.6.0；typecheck / 77 项测试 / build 全部通过

**v0.6.0 遗留观察**
- system prompt 已到 91.6k 字符（56 个范例全文注入）。当前模型能吃下，
  但下一步该评估「范例摘要常驻 + 命中类别再展开全文」的分级注入，否则范例继续增长会稀释注意力
- 裁判层仍是旧口径（只有 exit code / bbox / 体积），网格审计还在测试里，未进运行时

### v0.5.0 已完成

- [x] 新增 `src/knowledge/rules.ts`：26 条带编号的硬约束（S01~S08 结构、P01~P18 工艺），
      每条含 `判据 / 反例 / 修复`，并用 `autoDetect` 区分「引擎能自动判」与「只能写进自检清单」
- [x] system prompt 新增第七节「结构与可打印性硬约束」，由规则表渲染，不再手写散文
- [x] `self_check` 要求改为按规则编号作答（结构类 S01~S06 逐条，工艺类至少 3 条适用项）
- [x] 新增 `tests/knowledge-rules.test.ts`：编号唯一、字段非空、层级与 autoDetect 一致、渲染不漏条
- [x] 版本 0.4.2 → 0.5.0；typecheck / 75 项测试 / build 全部通过

### v0.4.2 已完成

- [x] 底部状态栏在版本/作者/许可证之后增加 GitHub 仓库链接（新窗口打开）
- [x] 仓库地址集中到 `src/version.ts`，关于弹窗与底栏共用
- [x] 版本 0.4.1 → 0.4.2
- [x] README 全文中英对照（面向 Snapmaker 海外用户；纯文档变更，不涉及应用代码，不升版本）

### 当前主攻：Agent 生成能力（用户确认，2026-10-29）

主要功能已基本具备；下一阶段重点：**优化模型生成的 Agent 能力**。

#### 设计理念（用户提出，2026-10-29）

生成本质接近抽奖，准备越多越可能抽到想要的代码。把它拆成三个可分别优化的乘数：

| 乘数 | 含义 | 我们的抓手 |
| --- | --- | --- |
| 采样质量 | 单张票的合格概率分布 | 完整知识基础 + 机器可校验的代码限制 |
| 裁判精度 | 能否自动判定合格 | 真实 OpenSCAD 引擎 + 网格结构审计 + 规则校验 |
| 采样次数 | 抽几次票 | best-of-K + 自动修复循环（受成本约束） |

关键判断：**裁判是我们的独特优势**。引擎已经在手，但目前只判了 exit code / 空模型 / bbox / 体积，
结构审计还锁在测试里。裁判不升级，「多抽几张」只会把废票转嫁给用户。

#### 现状诊断（读 src/ai/pipeline.ts、verify.ts、core/prompts.ts 得出）

1. **只有单轮闭环**：`chat()` → 解析 → lint → 编译验证 → 形状审核，不通过就把 `rerollContext`
   交回 UI，等用户手点「重抽」再跑一轮。没有自动修复。
2. **运行时不查网格结构**：`verify.ts` 只判 exit code / 空模型 / bbox 尺寸 / 体积。
   连通分量、开放边、埋床/悬空只在 `tests/helpers/mesh-structure.ts` 里用于范例回归，
   AI 生成的断件、破面、悬空模型会被判「验证通过」。
3. **诊断信息是自由文本**：`problems: string[]` 没有错误码，无法统计高频错误、
   无法做针对性修复提示、无法量化优化效果。
4. **重抽上下文被截断**：`pipeline.ts` 里 `previousRaw.slice(0, 4000)`，
   长源码修复时模型看不到真正要改的那段。
5. **无失败记忆**：同类错误跨会话重复，不积累。
6. **无评估基准**：改提示词全靠手感，没有 pass@1 之类的量化指标。
7. **生成式 max_tokens 仅 4096**：大模型容易截断，直接表现为「JSON 无法解析」。
8. **系统提示体积**：v0.6.5 把范例拆成「26 个附源码 + 目录条目」；v0.6.6 删掉 2 个后为 26 + 38，
   prompt 约 67k 字符。继续加范例时优先加目录，不要加源码级。

#### 优化路线（按优先级）

- [x] **P0 结构审计进运行时**（v0.7.0-beta.10）：`tests/helpers/mesh-structure.ts` 提升为
  `src/engine/mesh-structure.ts`，verify.ts 增加 openEdges / minZ / components 判定，
  未声明 parts 的多实体会被拦下（M3~M12 扫掠实测为证）
- [x] **P0 自动修复循环**（v0.7.0-beta.10 / beta.11）：机械性失败自动带实测值重抽 2 轮；
  形状审核升级为逐项核对特征清单后，审核失败同样进循环（beta.11），连败才交回用户
- [ ] P0 诊断结构化：`problems: string[]` → `Issue[] = { code, severity, line, detail, hint }`，
  统计高频错误、做针对性修复提示
- [x] P1 计划-实测对齐（v0.8.0-beta.1 升级版）：`shape_spec` 规格 + 计划-代码一致性
  （PROFILE 常量比对）+ 真实网格剖面实测（RMSE/IoU/腰位/avoid 签名）
- [x] P1 评估基准（v0.8.0-beta.1 落地 20 题，不透题，应用内一键跑）：12 地标 +
  4 雕塑 + 4 器物，设置 → 评测基准…；基线 pass@1 数据待用户配 Key 首跑
- [ ] P1 失败记忆：失败→修复对存 localStorage，修复时按需求相似度注入最近的成功修复
- [ ] P2 检索式范例注入：决策树匹配 top-2 范例注入完整代码，其余只给摘要
- [ ] P2 生成 token 预算：生成式调用放宽 max_tokens，并对超长输出（>40KB）主动要求精简

#### Harness 调研与改造（2026-11-01）

用户判定"建筑/雕塑/设计感造型仍普遍做不像"，要求调研最新 harness 技术并实施。
结论落成 [docs/agent-harness-research.md](docs/agent-harness-research.md)（两轮）。

- 根因：无形状中间表示、形状不可度量、审核自证且默认放行、单候选、79k 静态上下文。
  默认模型 deepseek-flash 为纯文本，三视图审核实际不存在。
- 借鉴：VeriHarness（对抗式双上下文裁决，禁止投票）、LangChain harness engineering、
  CRAFT（可校验 JSON IR + 五层恢复）、AlloSpatial（外挂结构化空间先验 5~18% 提升）、
  3DCodeBench（多轮确定性执行反馈是主驱动力）、ReTAS（自评偏差 → 作者不得自审）。
- **已实施（v0.8.0-beta.1）**：P0 全部——30 题基准落地 20 题（不透题+守卫）、
  mesh-profile 形状度量套件、shape_spec 规格化；P1 部分——修复轮 2→3 + 分层修复
  指令 + 审核对抗化且不放行。
- **未实施（按调研优先级排序）**：①规格空间采样 K=3（意图→IR 阶段分离）；
  ②方法技能库拆分 + 去主体名 + 检索注入；③两层恢复 L1~L4 完全自动化；
  ④验证技能从失败进化；⑤事实卡人工库；⑥kind 扩展（sections/mask，横向展开体）。

### v0.4.1 已完成

- [x] 移除红黄绿圆点（学习成本高），改为顶栏明确的「保存 / 导出」文字按钮，保留左侧菜单与居中项目名
- [x] 源代码模式只替换中间 3D 显示区域，左右聊天/参数面板保持可见
- [x] 新增 STL 结构审计：连通分量 / 开放边 / Z 范围，并纳入范例测试（traps #21）
- [x] 修复 ex1/8/10/18/25/31/37/39/47 的断件、埋床、破面、悬空、薄壁问题
- [x] 版本 0.4.0 → 0.4.1

### v0.4.0 已完成

- [x] 顶栏改为 macOS 风格：左侧红黄绿圆点（新建/保存/导出）、文件/视图/帮助菜单，项目名居中，右侧状态与设置齿轮
- [x] 页面底部状态栏显示版本与开发者；帮助菜单新增「关于」（版本 / 作者 / 许可证 / 仓库）
- [x] 新应用图标：蓝色等轴立方体 + AI 星芒（`public/icon.svg`，同时作为 favicon）
- [x] 源码编辑从底部横条改为中央「3D 预览 / 源代码」标签页，编辑器占满整个高度，可直接手改
- [x] 快捷键 Ctrl/Cmd + S 保存项目、Ctrl/Cmd + O 打开项目
- [x] 日志系统 `core/logger.ts`：编译、AI、导出、设置、项目事件；500 条环形缓冲 + localStorage；帮助 → 运行日志可查看/复制/导出/清空
- [x] 代码历史 `storage/history.ts`：AI 生成、载入范例、保存项目时自动命名快照；文件菜单可手动保存版本、打开历史版本（载入/导出/删除/清空）
- [x] 范例库 34 → 48 条，并修复 ex3/4/6/16/17/18/19/23/30/32 的几何或参数缺陷
- [x] 版本 0.3.2 → 0.4.0

### v0.4.0 验证

- `npm run typecheck` 通过
- `npm test` 71/71 通过（48 个范例全部真实引擎编译成功且结构完整：无开放边、不埋床、除有意多件外为单一实体）
- `npm run build` 通过
- 853px iframe Chromium 回归：
  - 蓝色立方体图标加载正常；顶栏无溢出/重叠，文件菜单左对齐
  - 底部状态栏显示 `AI 参数化模型 v0.4.0` 与 `开发者 VitasGuo · GPL-2.0`
  - 源代码标签：编辑器 853×全高（traps #21），输入后编译成功
  - 运行日志含 app/compile/i18n 记录；关于弹窗版本/作者/许可证/仓库正确
  - 保存圆点写入历史（同名源码自动去重）；中英切换覆盖菜单/标签/状态栏
- 历史自动命名单测 5 条、日志环形缓冲单测 3 条通过

### v0.3.2 已完成

- [x] 移除视觉子模型配置（Provider / 模型 / Key / Base URL 与开关）
- [x] 形状审核改为：主模型支持图片输入时直接附三视图；纯文本模型退化为网格摘要 + 设计计划
- [x] 设置弹窗新增动态提示：根据 provider 与模型名判断是否支持图片，并给出可用模型示例
- [x] 清理 `vision` 配置类型、pipeline 子模型调用与相关 i18n 文案
- [x] 版本 0.3.1 → 0.3.2

### v0.3.1 已完成

- [x] 移除「仅本次会话保存 Key」选项：API Key 始终以明文写入本机 `localStorage`
- [x] 设置弹窗改为明确提示：明文存储、只发给所选 provider、风险自负
- [x] 清理 `saveApiKey` 字段与会话内存回退逻辑（含 `maskKey` 死代码）
- [x] 真实 Orca 安装验证：标签「AI 参数化模型」、插件加载、本地代理开机启动均正常
- [x] 版本 0.3.0 → 0.3.1

### v0.3.0 已完成

- [x] 标签更名与对齐
  - 侧边栏标签改为「AI 参数化模型」（英文页面为 AI Parametric Model）
  - 标签 `padding-left:48px` 对齐 Orca 原生标签图标；宽度 262 / top 312 / 高 47 保持不变
- [x] 界面与 Orca 一致
  - 浅色主题：`#f5f6f8` 背景、`#fff` 面板、`#e5e6eb` 边框、`#4379fc` 强调色
  - CodeMirror 切浅色主题；Three.js 模型/网格配色同步
  - 顶栏精简：品牌 + 项目名 + 状态徽章 + 文件菜单（新建/打开/保存/导出）+ 范例/设置/语言/代码
  - ≤980px 嵌入布局：品牌只留图标、项目名可收缩、徽章省略，保证 853px 不换行
- [x] 中英文切换
  - `src/i18n.ts`：DOM 文本/placeholder 翻译 + MutationObserver，切换不重载、不丢项目状态
  - 顶栏 EN/中文 按钮；设置、范例、项目、批量变体、toast 文案均覆盖
  - 原生 file 控件改为「选择字体文件」按钮触发，避免浏览器自带中文文案漏翻
- [x] 安装脚本一键化
  - `install.bat` 双击 → UAC 提权 → 自动查找 Orca（进程/注册表/常见路径/手动）
  - 缺少 `dist/` 时自动 `npm install` + `npm run build`
  - 自动部署本地 AI 代理到 `%LOCALAPPDATA%\ParametricModelMaker4SM_orca`，加入开机启动
  - 中文提示；`uninstall.bat` 一键恢复
- [x] 本地 AI 代理（CORS）
  - `127.0.0.1:17329/proxy`，白名单域名转发，不存 Key；`/health` 探活
  - 应用默认配置：SenseNova + `deepseek-flash` + 本地代理地址
- [x] AI 稳定性
  - 429 / 5xx 自动退避重试（最多 3 次，优先 `Retry-After`）
  - SenseNova `reasoning_effort` 与 `response_format=json_object` 实测可用
- [x] 测试与构建：typecheck 通过，单测 63/63，构建通过

### v0.3.0 验证

- `npm run typecheck` 通过
- `npm test` 63/63 通过（新增 `tests/logs.test.ts`；含 34 范例真实引擎冒烟）
- `npm run build` 通过
- 853px iframe 回归（dev 代理）：顶栏无溢出/换行/重叠；中英切换正常；设置弹窗英文覆盖
- Orca 标签对齐（真实 Flutter UI + dev 代理注入）：
  - 注入标签 rect x=0 y=312 w=262 h=47，与原生标签行一致
  - 文本起点 x=76，与 Orca 原生标签文本 x=76 完全对齐
  - 点击后 iframe 加载新 UI，3D 立方体可见，无 console error
- SenseNova `deepseek-flash` 经本地代理端到端生成：
  - 首次需求「40mm 立方体 + 2mm 圆角 + 8mm 贯穿孔」：模型生成并正确显示；徽章曾误报
    `[编译] Status: NoError`（traps #19），已修复
  - 修复后「30mm 立方体 + 1mm 圆角」：徽章 `验证通过 · [网格] 三角形 304 个；尺寸
    30.0 × 30.0 × 30.0 mm；体积 26.97 cm³`，模型可见
  - 429 限流由 `postJson` 退避重试覆盖（traps #17）
- 本地代理浏览器 POST 修复（traps #20）：单 ACAO 头，返回 200
- GitHub：`https://github.com/VitasGuo/snapmaker-orca-webview-sidebar-plugin`
  （public，main，GPL-2.0；原名 `ParametricModelMakerPlugin4SM_orca`）
- 真实 Program Files 安装：用户执行 install.bat 成功（UAC 提权），
  `resources/web/flutter_web/model-lab/plugin.js` 更新为 v0.3.0，index.html 注入 1 处 marker，
  本地代理已安装到 `%LOCALAPPDATA%\ParametricModelMaker4SM_orca` 并监听 17329；标签与加载正常

### 版本历史

#### v0.8.0-beta.14（2026-12-06）
- 新增 Snapmaker 论坛标签（`forum.snapmaker.com`），六标签纯原生 WebView2
- 仓库改名为 `snapmaker-orca-webview-sidebar-plugin`，package / REPO_URL 同步
- README 与 orca-plugin/README 按「WebView 侧栏集成插件」定位全部重写
- 详见顶部 v0.8.0-beta.14 小节

#### v0.8.0-beta.13（2026-12-06）
- 插件去 iframe / 去 Service Worker：五个标签全部走原生 WebView2，
  失败显示错误卡（traps #56、#57）
- 新增 MakerWorld / MakerLab 标签
- 删除 `model-lab-sw.js` 与 App 内「外部生 3D 工具」页
- 详见顶部 v0.8.0-beta.13 小节

#### v0.8.0-beta.12（2026-12-06）
- 三个标签统一到原生 WebView2：同一 helper 内 App / 外部两个 controller + 独立
  持久 profile；切 tab 只 show/hide，不重载（traps #55）
- 首次迁移旧 `model-lab-web:*` 到 App profile；导出走 WebView2 下载；新窗口走系统浏览器
- 新增 `/native/seed`、app URL 校验、build tag 防缓存
- 详见顶部 v0.8.0-beta.12 小节

#### v0.8.0-beta.11（2026-12-06）
- 原生 WebView2 从 Orca 顶部工具栏下沿（66 CSS px）开始，高度减去该偏移，
  不再遮挡文件/准备/预览工具栏；插件面板与原生窗口对齐
- 详见顶部 v0.8.0-beta.11 小节

#### v0.8.0-beta.10（2026-12-06）
- 外部站点改为原生 WebView2 子窗口：独立持久 profile，Snapmaker Lab / 混元 3D
  登录跨 Orca 刷新/重启保留；不可用时回退 credentialless iframe（traps #54）
- 本地代理新增 /native/open|hide|close|status；安装器用 csc 编译 helper 并复制
  WebView2 SDK；重启 Orca 改用 explorer 保持普通用户完整性
- 详见顶部 v0.8.0-beta.10 小节

#### v0.8.0-beta.9（2026-12-06）
- 修复 Orca 内刷新丢 API Key / 项目 / 登录：应用 iframe 改用同源 SW 补 COEP，
  不再 credentialless；SW 同时覆盖 Worker 脚本，OpenSCAD 编译恢复（traps #52）
- 外部站点内嵌登录仍为会话级（规范限制）；面板加「在浏览器打开」，本地代理新增
  白名单 `/open`，用于持久登录
- 性能：3D 预览改按需渲染，移除常驻 rAF；外部重型 iframe 在离开/切换时释放（traps #53）
- 详见顶部 v0.8.0-beta.9 小节

#### v0.8.0-beta.8（2026-12-06）
- Orca 左栏新增第三个插件标签「腾讯混元 3D」，内嵌官方创作工作台
- 三个插件标签整体下移 3 个标签高度（预留 3 个槽位），位于 y=500 / 547 / 594，
  避免官网后续新增原生标签时重叠
- 新增外部 iframe 渲染验证方法：真实等待 10~15 秒，headless virtual-time 截图
  可能在网络加载前完成（traps #51）
- 详见顶部 v0.8.0-beta.8 小节

#### v0.8.0-beta.7（2026-12-06）
- Orca 左栏新增「Snapmaker Lab」标签：插件改为多标签架构（CONFIG.tabs），
  两个标签 y=359 / 406，独立懒加载 iframe 面板，互斥切换（traps #50）
- 修复多标签重构漏 appendChild 导致标签不显示的问题；用 headless DOM dump 兜底验证
- 版本 0.8.0-beta.7；详见顶部 v0.8.0-beta.7 小节

#### v0.8.0-beta.6（2026-12-05）
- 新增「外部生 3D」工作区：腾讯混元 3D / MakerWorld MakerLab / Hyper3D Rodin /
  Meshy 四个外部文生 / 图生 3D 入口；可嵌站点 iframe 内嵌，禁止嵌入站点提供
  浏览器打开 / 复制链接，支持刷新、全屏、返回建模（traps #49）
- 中心标签、ribbon、视图菜单与空状态均加入入口；外部模式自动隐藏左右面板
- 新增 4 项 external-tools 测试，182 项全通过；typecheck / build ✓
- 详见顶部 v0.8.0-beta.6 小节

#### v0.8.0-beta.5（2026-12-01）
- 适配 Orca 2.4.2：登录后左侧出现第 4 个原生标签「打印历史」，插件标签
  top 312 → 359 消除重叠（traps #48）
- 详见顶部 v0.8.0-beta.5 小节

#### v0.8.0-beta.4（2026-11-01）
- 打开支持导入本地 SCAD 代码：文件菜单「打开 SCAD 文件…」+ 项目抽屉
  「导入 SCAD 文件」；文件名成为项目名、自动进历史；include/use 外库
  引用给出明确提示（traps #23）
- 178 项测试全通过；详见顶部 v0.8.0-beta.4 小节

#### v0.8.0-beta.3（2026-11-01）
- 思考过程透出：pipeline 聚合首轮+修复轮的 reasoning_content 按轮次分段进
  AiResponse/ChatEntry；聊天消息加「思考过程（N 字）」折叠面板（默认收起）
- typecheck / build / 回归通过；详见顶部 v0.8.0-beta.3 小节

#### v0.8.0-beta.2（2026-11-01）
- 评测基准后台运行：运行状态模块级化，面板关闭不再中止；右下角浮窗进度条
  （点击回到面板、× 可关）；重开面板续显进度/上次结果
- typecheck / build / 回归通过；详见顶部 v0.8.0-beta.2 小节

#### v0.8.0-beta.1（2026-11-01）
- 形状契约落地：Shape IR（shape_spec 可测量规格）+ mesh-profile 确定性度量
  （剖面 RMSE / 侧影 IoU / 腰位 / avoid 签名）+ 计划-代码一致性（PROFILE 常量）
- 修复轮 2→3、分层修复指令、审核对抗化且不放行（ReTAS）
- 本地评测基准 20 题（设置 → 评测基准…），防透题守卫测试
- 173 项测试全通过；详见顶部 v0.8.0-beta.1 小节与 traps #47

#### v0.7.0-beta.13（2026-10-31）
- 地标轮廓去锚定（用户案例：体素广州塔 → 生成成哈利法塔）：决策树删哈利法塔
  参数体系改「三塔=三种函数结构」对照；范例 69 标注为方法演示（换地标重写
  函数结构，调参数调不出另一座塔）；design_plan ④ 禁止照抄范例默认轮廓；
  审核员升级为独立回忆地标轮廓、计划写错也 fail
- 163 项测试全通过；详见顶部 v0.7.0-beta.13 小节与 traps #46

#### v0.7.0-beta.12（2026-10-31）
- 范例库治理：68 → 50 个范例，剔除非典型/死胡同 7 个、合并删减 11 个、4 个仅保持目录
- PROMPT_FULL_IDS 23 → 21；决策树 11 处路由重写，删掉建筑营造/艺术风格两个空分类的路由
- 范例 30 楼阁式塔（全文注入 + 已禁的中式塔错误模式）删除；多组技术并入保留项
- 162 项测试全通过；详见顶部 v0.7.0-beta.12 小节与 traps #44
- 分发修正：移除 `.gitignore` 的 `dist/`，把预构建 `dist` 入库，安装器开箱即用、无需 npm build；见 traps #45

#### v0.7.0-beta.11（2026-10-31）
- 强化生成泛化：范例 5 重做为网格分格收纳盒（进全文注入），新增范例 69 体素地标塔（轮廓函数 + 体素采样）
- 决策树路由防错位：多格禁止单腔、地标塔不平移成中式塔、体素区分噪声/轮廓两类
- design_plan 强制特征清单 + 工作流「轮廓优先」创意方法论
- 形状审核升级为逐项核对特征，审核失败进自动修复循环；163 项测试全通过
- 详见顶部 v0.7.0-beta.11 小节与 traps #43

#### v0.7.0-beta.10（2026-10-31）
- 生成泛化修复：std_bolt/std_nut 牙宽按牙距钳制、间隙按 0.24P 缩放、完整圈段收刀、
  刀路半步长偏移 + std_pitch/std_waf/std_head_h/std_nut_h 查表，M3~M12 全尺寸 0 开放边且真能拧
- 运行时裁判升级：网格结构审计进 verify.ts（开放边/埋床/悬空/多实体），
  mesh-structure 提升为运行时模块
- 自动修复循环：机械性失败自动带实测值重抽 2 轮；形状审核失败交回用户；重抽回灌 4000→12000 字符
- 161 项测试全通过（新增全尺寸扫掠 / verify 结构审计 / pipeline 修复循环）
- 详见顶部 v0.7.0-beta.10 小节与 traps #42

#### v0.7.0-beta.9（2026-10-31）
- 全量代码 review 修复轮：AI 链路（Claude 协议 400、空消息、重抽竞态、代际守卫）、
  UI（参数聚焦冻结、项目抽屉旧快照、抽屉栈）、引擎（中文字体名坍缩、Worker 构造、CGAL ERROR）、
  代理（上游流崩溃、端口误杀、卸载回写）
- 新增 providers / config 单测，144 项测试全通过
- 详见顶部 v0.7.0-beta.9 小节与 traps #36~#41

#### v0.5.0（2026-10-29）
- 新增 src/knowledge/rules.ts：26 条结构与可打印性硬约束，带编号、判据、反例、修复
- system prompt 接入规则表，self_check 改为按规则编号作答
- 新增规则表结构测试

#### v0.4.2（2026-10-29）
- 底栏增加 GitHub 仓库链接，仓库地址集中到 version.ts
- README 全文中英对照（面向 Snapmaker 海外用户）

#### v0.4.1（2026-10-29）
- 顶栏去掉红黄绿圆点，改为明确的保存/导出按钮
- 源码编辑器只替换中间 3D 区域，不再隐藏左右面板
- 范例结构审计（连通分量/开放边/Z 范围）并修复 9 个问题范例

#### v0.4.0（2026-10-29）
- macOS 风格顶栏（菜单 / 居中标题 / 状态）+ 底部版本与作者
- 中央 3D/源代码标签页，编辑器占满高度
- 日志系统与代码历史自动命名快照
- 新应用图标与范例库扩充

#### v0.3.2（2026-10-29）
- 移除视觉子模型，形状审核直接用支持图片输入的主模型
- 设置页按 provider / 模型名动态提示图片能力，并给出视觉模型示例

#### v0.3.1（2026-10-29）
- API Key 改为始终明文保存在本机 localStorage，风险由用户承担
- 移除 saveApiKey 开关与会话内存回退，设置页提示更新

#### v0.2.0（2026-10-28）
- Snapmaker Orca 侧边栏集成：overlay 标签 + iframe + 安装/卸载 + dev proxy
- iframe `credentialless` 解决 COEP 的 ERR_BLOCKED_BY_RESPONSE
- 853px 嵌入紧凑三栏布局；中文字体上传；3MF 导出修复

#### v0.1.0（2026-10-28）
- 独立建模工作台：OpenSCAD WASM、CodeMirror、Three.js、参数面板、范例库、批量变体、导出
- 9 个 AI provider、真实引擎验证闭环、60 个测试

### 已知问题（引用 traps.md）

- `openscad.fonts` / Vite 资产重复 emit，dist 体积约 28MB（#4、#6）
- 真实引擎单实例只能 callMain 一次（#2）
- Orca 资源必须放在 `flutter_web/model-lab`（#14）
- Orca 升级会覆盖 index.html，需重跑 install（#13）
- Node 18+ 是本地代理与自动构建的前置条件（README 已说明）
- API Key 明文存 localStorage 的固有风险，由用户自行承担（README 已提示）
