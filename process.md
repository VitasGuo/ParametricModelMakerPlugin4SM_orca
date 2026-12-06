# Snapmaker Orca WebView 侧栏集成插件 进度

## 项目目标

把 Snapmaker 官方站点、腾讯混元 3D 与用户自定义网页作为**原生 WebView2 标签**
集成进 Snapmaker Orca 左侧栏，统一持久登录、无 iframe；同时内置「AI 参数化模型」
工作台（一句话生成可打印的 OpenSCAD 模型，浏览器内真实编译、3D 预览、调参、
导出 STL / 3MF），并保留可独立部署的静态网页工作台。

## 当前版本：v1.0.9（事件驱动跟随 Orca 标签）

### v1.0.9 已完成

用户指出 v1.0.8 的 300ms 焦点轮询是较差的兜底；正确方向是让 WebView 的可见性
跟随 Orca 页面状态，而不是定时探测。

1. **NativeHost.cs 改为事件驱动**
   - `SetWinEventHook(EVENT_OBJECT_FOCUS, WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS)`；
   - 用户点击 Orca 顶部 / 左侧标签、菜单、侧栏时，焦点事件到达，记录
     `pendingHideAt = now + 350ms`；
   - Tick 只保留命令文件轮询（JSON 协议本身需要）；到期仍未收到新的 `/native/open`
     才 `HideAll`；
   - 切换插件标签时，新的 open 命令会调用 `ShowTarget` 取消待收起，避免闪烁；
   - 删除 `GetGUIThreadInfo` / `CheckOrcaFocus` / 900ms 宽限 / 两拍计数。
2. **plugin.js 去掉页面判定轮询**
   - 删除 500ms 路由轮询与 700ms `/native/status` 轮询；
   - 保留 `pushState` / `replaceState` / `popstate` / `hashchange` 路由事件；
   - 保留 `pointerdown` / `focus` / `keydown` 兜底；由 Orca 焦点触发的收起会同步
     清掉标签高亮与底栏。
3. 版本 1.0.9；`plugin.js` 的 `appBuildTag` 与 `package.json` 同步。

**验证**
- `csc` 编译 `NativeHost.cs` ✓
- `node --check` 插件与代理 ✓
- `npm run typecheck` ✓
- `npm test` ✓
- `npm run build` ✓
- 用户实机确认：切到「准备 / 预览」后 WebView 自动收起；当前约有 0.5~1s 延迟
  （350ms 延迟 + 300ms Tick），后续再优化。

### v1.0.8 已完成（已被 v1.0.9 的事件驱动方案取代）

用户反馈：打开 Space 后切到 Orca 的「准备 / 预览」页，原生 WebView 仍盖在 Orca 上。
根因是 Orca 是 Flutter canvas，内部切页不一定改 URL，也不一定派发 DOM pointerdown，
插件缺少「当前 Orca 在哪个页面」的可靠信号。

1. **NativeHost.cs 增加原生焦点感知**
   - 显示网页时 `SetFocus` 让活动 WebView2 接管键盘焦点；
   - Tick 每 300ms 检查：Orca 在前台且焦点不在活动 WebView2 内，连续两拍（约 600ms）
     后自动 `HideAll`；
   - 显示后 900ms 宽限期，避免打开瞬间误收起；切换插件标签时新的 `/native/open`
     会刷新宽限期。
2. **plugin.js 增加兜底**
   - `window focus`：Orca 页面重新获得焦点时收起；点击插件自身 UI 后 1.2s 内不触发；
   - `keydown`：Orca 页面收到键盘操作（如 Ctrl+1/2/3 切页）时收起；
   - 轮询 `/native/status`：helper 自行收起后同步清掉标签高亮 / 底栏；
   - 保留 URL 路由轮询与 pointerdown。
3. 版本 1.0.8；`plugin.js` 的 `appBuildTag` 与 `package.json` 同步。

**验证**
- `csc` 编译 `NativeHost.cs` ✓
- `npm run typecheck` ✓
- `npm test` ✓
- `npm run build` ✓
- 测试断言：`CheckOrcaFocus` / `GetForegroundWindow` / `GetGUIThreadInfo` / `SetFocus`，
  以及 `focus` / `keydown` 兜底

### v1.0.7 已完成

1. **AI 工作台底栏与插件底栏统一**
   - `src/ui/app.ts` 的 `.statusbar` 首标签从 `AI 参数化模型 v…` 改为
     `WebView 侧栏集成插件 v…`，右侧保持 `开发者 VitasGuo · GPL-2.0 · GitHub`；
   - `src/i18n.ts` 新增 `[/^WebView 侧栏集成插件 v(.+)$/, 'WebView Sidebar Plugin v$1']`，
     英文界面显示 `WebView Sidebar Plugin v…`；
   - 插件侧 `#model-lab-orca-footer` 与 AI 工作台底栏现在使用同一项目定义。
2. 版本 1.0.7；`plugin.js` 的 `appBuildTag` 与 `package.json` 同步。
3. **README 重写（纯文档，版本不变）**
   - 用户反馈原 README「有点水、AI 味儿」；改为从设计理念、应用场景、二次开发三个
     角度组织；
   - 设计理念：不改 Orca 只加壳、网页必须第一方上下文、show/hide 而非重开、
     安装可逆、四层可替换结构；
   - 应用场景：灵感→打印、切片间隙查资料、内部工具侧栏、Orca 当 Web 容器、
     独立使用 AI 工作台；
   - 二次开发：固定/自定义标签、AI 网关、提示词与知识库、原生 helper、控制协议、
     移植到其他宿主，并给出改动入口表。

**验证**
- `npm run typecheck` ✓
- `npm test` ✓（24 个测试文件 / 186 项）
- `npm run build` ✓
- 测试断言：`app.ts` 包含 `WebView 侧栏集成插件 v${APP_VERSION}`，
  `i18n.ts` 包含对应英译正则
- README 不参与构建与测试；人工核对接口、端口、路径与源码一致

### v1.0.6 已完成

1. **WebView 顶部再下移 2px**
   - `NativeHost.cs` 的 `TopChromeCss` 从 66.0 调到 68.0；
   - 底栏 `FooterCss = 24.0` 保持不变。
2. **插件标签只在 Orca 主页显示**
   - 根因：Orca 的「主页 / 设备 / 准备 / 预览 / 项目」共用同一个 Flutter 页面，
     固定定位的 overlay 会在所有页面出现；
   - 从 `main.dart.js` 确认路由：`/home`、`/device_control`、`/prepare_print`、
     `/index`、`/desktop`；
   - 新增 `isHomeRoute()`：`/home`、`/`、`/web/flutter_web` 视为主页；
   - `updateRouteVisibility()`：离开主页时隐藏标签容器，并收起错误卡、自定义配置框、
     原生 WebView2 窗口；回主页后标签重新出现；
   - `installRouteWatcher()`：监听 `popstate` / `hashchange`，包装
     `history.pushState` / `replaceState`，并加 500ms 轮询兜底。
3. 版本 1.0.6；`plugin.js` 的 `appBuildTag` 与 `package.json` 同步。

**验证**
- `npm run typecheck` ✓
- `npm test` ✓（24 个测试文件 / 186 项）
- `npm run build` ✓
- `csc` 编译 `NativeHost.cs` ✓
- 测试断言：`TopChromeCss = 68.0`、`isHomeRoute`、`installRouteWatcher`、
  `updateRouteVisibility`、主页隐藏逻辑

### v1.0.5 已完成

用户反馈双击 bat 出现两条错误：`'nul' 不是内部或外部命令`、
`'ker' 不是内部或外部命令`；同时希望 `install.bat` 放在仓库一级目录。

- **根因**：bat 文件被保存为 LF-only，cmd.exe 按行解析时把
  `chcp 65001 >nul` 的 `>nul` 和 `title Snapmaker...` 拆成错误命令。
- **修复**：
  - 根目录新增 `install.bat` / `uninstall.bat`，直接调用
    `orca-plugin\install.ps1` / `orca-plugin\uninstall.ps1`；
  - 原有 `orca-plugin\install.bat` / `uninstall.bat` 保留，内容同步；
  - 四个 bat 全部改写为 **CRLF + ASCII 标题**
    （`Snapmaker Orca WebView Sidebar Plugin - Install / Uninstall`），
    中文项目名仍由 PowerShell 横幅显示；
  - 新增 `.gitattributes`：`*.bat -text diff`，保证仓库与下载包中的 bat 保持 CRLF。
- **文档**：README / orca-plugin README / forum-post 的安装、卸载、升级入口
  全部改为仓库根目录的 `install.bat` / `uninstall.bat`。
- 版本 1.0.5；`plugin.js` 的 `appBuildTag` 与 `package.json` 同步。

**验证**
- `npm run typecheck` ✓
- `npm test` ✓（24 个测试文件 / 186 项）
- `npm run build` ✓
- bat 解析冒烟：CRLF + ASCII 的临时 bat 输出 `BATCH_OK`，无 `nul` / `ker` 报错
- 测试断言：根目录 bat 存在、调用 orca-plugin 下 PS 脚本、四个 bat 均为 CRLF

### v1.0.4 已完成

- Snapmaker Space 入口随语言切换：中文 `https://space.snapmaker.cn/`，
  其他语言 `https://space.snapmaker.com/en`；
- `plugin.js` Space 配置增加 `urlEn`，新增 `resolveTabUrl(config)`；
- 标签 title、打开入口、错误卡「在浏览器打开」都使用 resolve 后的 URL；
- 代理白名单原本就同时包含 `.com` 与 `.cn`，无需改动。

### v1.0.3 已完成

用户指出安装 bat 对软件的描述仍是旧项目定义。全面检查安装 / 卸载 / 快捷方式 / 日志 /
源码头部，统一为 README 的项目定义：

- **安装器**
  - `install.bat` 控制台标题：`Snapmaker Orca WebView 侧栏集成插件 - 安装`；
  - `install.ps1` 横幅：`Snapmaker Orca WebView 侧栏集成插件 - 安装` +
    `5 个固定标签 + 5 个自定义标签 · 原生 WebView2`；
  - 代理描述改为「本地代理（AI 中继 / 语言 / 原生控制）」。
- **卸载器**
  - `uninstall.bat` 控制台标题：`... - 卸载`；
  - `uninstall.ps1` 横幅与卸载文案同步，不再写「卸载 AI 参数化模型」。
- **开机快捷方式**
  - 新名称 `Snapmaker Orca WebView Sidebar Proxy.lnk`；
  - 描述 `Snapmaker Orca WebView sidebar local proxy`；
  - 安装时清理旧 `Parametric Model Maker Proxy.lnk`，卸载时新旧都删。
- **日志 / 源码头部**
  - `local-proxy.mjs`：`Snapmaker Orca WebView proxy listening...`；
  - `dev-proxy.mjs`：`Snapmaker Orca WebView dev proxy...`；
  - `plugin.js` / `NativeHost.cs` 头部改为项目定义；
  - 插件 App 标签不再用旧名 `Model Lab` 作 title。
- **其他用户可见文案**
  - 项目 JSON 错误提示改为「不是有效的 AI 参数化模型项目文件」；
  - OpenRouter `X-Title` 改为 `Snapmaker Orca WebView Sidebar`；
  - Worker / embed-test 页头同步。
- 版本 1.0.3；`plugin.js` 的 `appBuildTag` 与 `package.json` 同步。

**验证**
- `npm run typecheck` ✓
- `npm test` ✓（24 个测试文件 / 186 项）
- `npm run build` ✓
- `csc` 编译 `NativeHost.cs` ✓
- 测试断言：安装 / 卸载 bat 标题、install.ps1 / uninstall.ps1 横幅、
  新快捷方式名、旧快捷方式清理、插件头部项目定义

### v1.0.2 已完成

1. **WebView 顶部下移 2px**
   - `NativeHost.cs` 的 `TopChromeCss` 从 64.0 调回 66.0；
   - 底栏 `FooterCss = 24.0` 保持不变。
2. **侧栏标签文字被裁切**
   - 根因：标签 `font` 行高为 `1`（13px），而 `.ml-label` 又有
     `overflow:hidden`，中文字形底部超出 line box 被裁掉；
   - 修复：标签 font 改为 `13px/1.4`，`.ml-label` 增加 `line-height:1.4`；
     47px 行高内仍垂直居中，文字完整显示。
3. 版本 1.0.2；`plugin.js` 的 `appBuildTag` 与 `package.json` 同步。

**验证**
- `npm run typecheck` ✓
- `npm test` ✓（24 个测试文件 / 185 项）
- `npm run build` ✓
- `csc` 编译 `NativeHost.cs` ✓
- 测试断言：`TopChromeCss = 66.0`、`FooterCss = 24.0`、
  `font:400 13px/1.4`、`.ml-label{line-height:1.4`

### v1.0.1 已完成

用户要求插件根据 Orca 软件偏好自动切换中英文：中文偏好显示中文，其他语言一律英文；
所有界面都要有中英文。

- 语言来源：
  - `local-proxy.mjs` 新增 `GET /orca/locale`，读取
    `%APPDATA%\Snapmaker_Orca\Snapmaker_Orca.conf` 的 `"language"`（兼容 `Orca.conf`，
    可用 `ORCA_CONF` 覆盖）；
  - 插件启动时先请求该接口，再创建 UI，避免先中文后英文的闪烁；
  - 代理 / 配置文件不可用时，退回页面 URL `locale` 与 `navigator.language`。
- 判定规则：language 以 `zh` 开头 → 中文；**其他任何语言 → 英文**。
- 覆盖范围：
  - 左侧 10 个标签（固定标签 label / labelEn；自定义标签默认名）；
  - 自定义标签配置框、错误卡、底部统一状态栏；
  - AI 工作台 URL 带上检测到的 `locale`，`detectLang()` 改为「有 locale 时，
    非 zh 一律 en」；工作台仍保留右上角 EN / 中文手动切换（手动选择优先）。
- 版本 1.0.1；`plugin.js` 的 `appBuildTag` 与 `package.json` 同步。

**验证**
- `npm run typecheck` ✓
- `npm test` ✓（24 个测试文件 / 185 项）
- `npm run build` ✓
- 测试断言：`/orca/locale`、`isChineseLocale`、`applyLocale`、app URL 使用
  `orcaLocale`、`detectLang` 非 zh → en
- 代理实测：读取 `"language": "zh_CN"` / `"ja_JP"` 均返回正确 locale
- DOM 冒烟：`ja_JP` 时标签为英文，`zh_CN` 时标签为中文

### v1.0.0 已完成

1. **移除 MakerWorld / MakerLab**
   - 为避免第三方平台商标与内容合规风险，固定标签不再预置这两个站点；
   - `plugin.js` 删除对应配置与 `ICON_CUBE`；
   - `local-proxy.mjs` 的 `/open` 白名单移除 `makerworld.com.cn`、
     `hyper3d.ai`、`www.meshy.ai` 等未使用条目。
2. **自定义标签 3 → 5 个**
   - 仍保存在 `localStorage["model-lab-orca:custom-tabs"]`；
   - 未配置时点击弹配置框，已配置时点击直接打开，铅笔按钮可修改 / 清除；
   - `target: "custom"` 允许 http / https，禁止凭据，复用外部 controller。
3. **统一底栏**
   - 外部 / 自定义页面底部显示 24 CSS px 状态栏：
     `WebView 侧栏集成插件 v1.0.0 · 开发者 VitasGuo · GPL-2.0 · GitHub`；
   - `NativeHost.cs` ext controller 底部预留 `FooterCss = 24.0`，App controller 不受影响；
   - 点击底栏不会收起原生页面；GitHub 链接走 `/open` 系统浏览器。
4. **顶栏对齐**
   - `TopChromeCss` 从 66.0 调为 64.0，消除原生页顶部与 Orca 工具栏的 1~2px 缝隙。
5. **仓库与文档**
   - GitHub 仓库改名为 `snapmaker-orca-webview-sidebar-plugin`；
   - `package.json` / `package-lock.json` / `src/version.ts` / `README` 链接同步；
   - 顶层 `README.md`、`orca-plugin/README.md`、`process.md` 全部按 v1.0 重写；
   - `traps.md` 保留历史踩坑记录不变。

## 插件构成

### 标签（10 个）

| # | 标签 | 地址 |
|---|---|---|
| 1 | Snapmaker Space | `https://space.snapmaker.com/` |
| 2 | Snapmaker Lab | `https://space.snapmaker.cn/lab` |
| 3 | Snapmaker 论坛 | `https://forum.snapmaker.com/` |
| 4 | 腾讯混元 3D | `https://3d.hunyuan.tencent.com/studio/creation/model/high` |
| 5 | AI 参数化模型 | `/web/flutter_web/model-lab/index.html`（本地） |
| 6-10 | 自定义 1~5 | 用户配置，保存在 Orca 页面 localStorage |

### 架构

```
Snapmaker Orca（Flutter Web，COEP: credentialless）
  └─ plugin.js：左侧 DOM overlay 10 标签 + 底部统一状态栏
        │  POST /native/open | /native/hide | /native/seed
        ▼
  local-proxy.mjs  127.0.0.1:17329
        │  native-command.json / native-status.json / native-seed.json
        ▼
  ModelLabNative.exe（WebView2 helper）
        ├─ appController  → profile native-webview2-app（铺满，App 自带底栏）
        └─ extController  → profile native-webview2（底部让出 24px）
                           Space / Lab / 论坛 / 混元 / 自定义
```

### 关键实现

- **原生嵌入**：`CreateCoreWebView2ControllerAsync(Orca 主窗口 HWND)`，不用 WinForms
  `SetParent`；子窗口 `Chrome_WidgetWin_0` 用 `SetWindowPos(HWND_TOP)` 置顶。
- **定位**：侧栏 262 CSS px；顶部 66 CSS px；外部 controller 底部 24 CSS px 给底栏；
  全部按 DPI 缩放。
- **标签切换**：只 show / hide，不导航；App 当前项目 / 对话不重载。
- **持久登录**：App 与外部站点各一个持久 profile；外部站点是第一方上下文。
- **首次迁移**：旧 `model-lab-web:*` 通过 `/native/seed` 注入 App profile；
  CJK 字体 IndexedDB 不迁移。
- **下载 / 新窗口**：`DownloadStarting` 保存到系统「下载」；
  `NewWindowRequested` 用系统浏览器打开。
- **错误卡**：helper 不可用时显示重试 / 在浏览器打开 / 复制网址，不回退 iframe。
- **旧 SW 清理**：插件启动时注销 `model-lab-sw.js` 注册，安装脚本删除旧文件。

## 验证

- `npm run typecheck` ✓
- `npm test` ✓：24 个测试文件 / **186 项**
- `npm run build` ✓（dist 已含 v1.0.7）
- `csc` 编译 `NativeHost.cs` ✓
- 测试断言：
  - 10 标签顺序：Space → Lab → 论坛 → 混元 → AI → 自定义 1~5
  - 源码不包含 `makerworld` / `MakerWorld` / `MakerLab`
  - 自定义标签数量 5、配置键、`target: custom`、`validateCustomUrl`
  - 统一底栏 DOM / 作者 / GPL-2.0 / GitHub URL
  - `TopChromeCss = 68.0`、`FooterCss = 24.0`、`CalcBounds(bool reserveFooter)`
  - 主页路由限制：`isHomeRoute` / `updateRouteVisibility` / `installRouteWatcher`
  - 标签 `font:400 13px/1.4` 与 `.ml-label{line-height:1.4}`
  - 语言跟随 `/orca/locale`、`isChineseLocale`、`applyLocale`；
    `detectLang` 非 zh → en
  - build tag 与 package.json 版本同步
- 代理实测：
  - 固定白名单站点与 GitHub 放行；非白名单返回 403
  - `custom` 允许任意 http / https；`file:` 与带凭据 URL 返回 403
  - `/orca/locale` 读取 `zh_CN` → `zh-CN`；`ORCA_CONF` 覆盖 `ja_JP` → `ja-JP`
- 本地 DOM 冒烟：
  - 自定义标签配置框弹出 / 保存 / 刷新后恢复；
  - 外部页面底栏显示 / 隐藏；helper 不可用时错误卡正常显示；
  - `ja_JP` 标签全英文、`zh_CN` 标签全中文。

## 已知边界

- 标签是 DOM overlay，不是 Flutter 内部导航；Orca 改版或侧栏尺寸变化时需要调整
  `sidebarWidth` / `nativeTabsBottom` / `reservedSlots`。
- 所有标签依赖原生 WebView2；helper 编译失败或 WebView2 Runtime 缺失时只显示错误卡。
- 外部站点之间切换会导航；登录 profile 保留，但页面内状态重置。
- 自定义标签配置保存在 Orca 页面 localStorage；清除站点数据会丢失。
- 自定义网址允许任意 http / https，由用户自行确认来源与合规性；
  `/open` 系统浏览器仍只接受固定白名单。
- 旧 iframe 的未保存源码 / 对话不会迁移；CJK 字体需要重新上传。
- 深色 Orca 主题尚未适配。
- 第三方站点的可用性、登录与页面结构由站点自身决定。

## 版本历史

- **v1.0.9（2026-12-06）**：用 `SetWinEventHook` 监听焦点事件替代 300ms 轮询；
  去掉路由与 `/native/status` 轮询，切到 Orca 标签时事件驱动收起 WebView。
- **v1.0.8（2026-12-06）**：原生焦点感知 + focus / keydown 兜底，切到 Orca
  设备 / 准备 / 预览 / 项目页时自动收起 WebView（轮询方案，已被 v1.0.9 取代）。
- **v1.0.7（2026-12-06）**：AI 工作台底栏与插件底栏统一为「WebView 侧栏集成插件」，
  英文 `WebView Sidebar Plugin`。
- **v1.0.6（2026-12-06）**：WebView 顶部 66→68；插件标签只在 Orca 主页显示，
  设备 / 准备 / 预览 / 项目页自动隐藏。
- **v1.0.5（2026-12-06）**：根目录新增 `install.bat` / `uninstall.bat`；
  四个 bat 改为 CRLF + ASCII 标题，修复 `nul` / `ker` 报错；新增 `.gitattributes`。
- **v1.0.4（2026-12-06）**：Snapmaker Space 随语言切换站点（中文 cn / 其他语言 global en），
  不增加标签数量。
- **v1.0.3（2026-12-06）**：安装 / 卸载 / 快捷方式 / 日志 / 源码头部统一到
  「Snapmaker Orca WebView 侧栏集成插件」项目定义。
- **v1.0.2（2026-12-06）**：WebView 顶部下移 2px（64→66）；标签文字行高 1.4，
  修复中文底部被裁切。
- **v1.0.1（2026-12-06）**：界面语言跟随 Orca；中文偏好中文，其他语言英文；
  新增 `/orca/locale`；AI 工作台 locale 跟随；全 UI 中英覆盖。
- **v1.0.0（2026-12-06）**：移除第三方模型站；自定义标签 5 个；
  统一底栏；顶栏对齐 64 CSS px；仓库改名与文档重写。
- **v0.8.0-beta.16**：外部页面统一底栏；顶栏 66 → 64；ext controller 底部预留 24px。
- **v0.8.0-beta.15**：加入 Snapmaker Space；自定义标签 3 个；十标签排序。
- **v0.8.0-beta.14**：加入 Snapmaker 论坛；仓库改名为 WebView 侧栏集成插件；
  README 重写（当时仍含 MakerWorld / MakerLab）。
- **v0.8.0-beta.13**：去 iframe / 去 Service Worker；新增 MakerWorld / MakerLab；
  原生错误卡；异步打开（traps #56、#57）。
- **v0.8.0-beta.12**：App 也迁原生 WebView2；双 controller + 独立 profile；
  seed 迁移；下载 / 新窗口（traps #55）。
- **v0.8.0-beta.11**：原生窗口从 Orca 工具栏下沿开始，不再遮挡顶栏。
- **v0.8.0-beta.10**：外部站点改原生 WebView2，登录持久（traps #54）。
- **v0.8.0-beta.9**：同源 SW 给 iframe 补 COEP，修复 localStorage 刷新丢失（traps #52）。
- 更早的 AI 参数化模型开发记录见 git 历史与 `traps.md`。

## 相关文档

- `README.md`：项目入口、安装 / 使用 / 架构 / 限制。
- `orca-plugin/README.md`：插件技术说明（标签、helper、协议、定位、错误处理）。
- `traps.md`：历史踩坑记录（编号递增，保留不变）。
