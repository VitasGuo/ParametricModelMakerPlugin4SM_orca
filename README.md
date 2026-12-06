# Snapmaker Orca WebView 侧栏集成插件

> WebView Sidebar Integration Plugin for Snapmaker Orca

给 Snapmaker Orca 的左侧栏补上一层网页标签：Snapmaker Space、Lab、论坛、腾讯混元 3D，
以及你自己配置的任意网页，全部用原生 WebView2 嵌进 Orca 窗口。登录一次长期有效，
切标签不重载，安装可逆，卸载后 Orca 恢复原样。

仓库里还有一个「AI 参数化模型」工作台：用一句话描述需求，生成可在本地真实编译的
OpenSCAD，预览、调参后导出 STL / 3MF。它既是插件的第 5 个标签，也能单独部署成一个
普通网页。

**版本** v1.0.9 · **开发者** VitasGuo · **许可证** [GPL-2.0-only](LICENSE) ·
**仓库** https://github.com/VitasGuo/snapmaker-orca-webview-sidebar-plugin

---

## 设计理念

这个项目不是「用 iframe 把网页塞进 Orca」那么简单。Orca 的界面是 Flutter canvas，
没有插件 API；主页面又强制 `COEP: credentialless`，普通 iframe 会被浏览器拦掉，
`credentialless` iframe 则是空 Cookie、临时存储的上下文，刷新一次登录就丢。围绕这两条
硬约束，项目做了几个明确的取舍。

### 不改 Orca，只加一层壳

插件对 Orca 原有文件的改动只有一处：在 `resources/web/flutter_web/index.html` 末尾注入
一个 `<script>`；插件自己的资源放在同级的 `model-lab/` 目录里。Flutter 的 JS、资源和
业务逻辑一行不动。

这样做的直接好处是抗升级。Orca 的小版本更新通常碰不到插件；即使改版导致侧栏宽度或
工具栏高度变化，也只需要调 `plugin.js` 里的几个像素常量，不用逆向新的 Flutter 产物。
代价是标签只能作为固定定位的 DOM 浮在页面之上，无法真正进入 Flutter 的组件树。
实测下来，用户需要的显示、收起、切换这几件事，overlay 都能做到，不值得为此去改
Flutter bundle。

### 网页必须跑在第一方上下文里

所有标签都由一个原生 WebView2 helper 承载，而不是 iframe。外部页面跑在与 Orca 隔离的
持久 profile 里，Cookie、localStorage、登录态在 Orca 刷新和重启后都还在，也不受
Orca 页面 COEP 的影响。

早期版本试过同源 Service Worker 给 iframe 补 COEP，结论是只能维持一个会话，刷新后
依旧掉登录。v1.0 起彻底删掉 iframe 和 SW，helper 不可用时显示错误卡，而不是悄悄退回
一个会丢登录的 iframe。

这条路的代价是平台锁定：只支持 Windows，安装时要用系统自带的 `csc.exe` 现场编译
helper，并且依赖 WebView2 Runtime（Orca 自带）。对 Orca 用户来说，这个前提是成立的。

### 切换标签是 show / hide，不是重新打开

helper 在同一个进程里创建两个 `CoreWebView2Controller`：

- `appController` 加载内置 AI 工作台，切标签时只切换可见性，当前项目、对话、参数
  都不会重载；
- `extController` 承载所有外部站点，复用同一个登录 profile。

外部站点之间切换会导航，这是有意为之：一个 controller 换站点比每个站点一个 controller
更省内存，登录 profile 仍然保留，但页面内的临时状态会重置。这个边界写在「已知限制」里，
不藏着。

### 安装必须能撤干净

安装器只做可逆操作：备份 `index.html`，复制插件资源，写入开机启动项。卸载时恢复备份、
删除资源、停掉代理。代理只转发 AI 白名单域名和固定站点，不会变成任意 HTTP 代理；
API Key 由页面在每次请求时携带，代理不落盘。项目没有遥测。

代价是需要管理员权限写 `Program Files`；Orca 升级覆盖 `index.html` 后，需要重新跑一次
安装脚本。

### 四层结构，一层一职责

整个项目刻意拆成四层，每层都可以单独替换：

```
plugin.js（界面 overlay） → local-proxy.mjs（HTTP + 控制协议）
                          → NativeHost.cs（原生窗口）
                          → src/（AI 工作台）
```

想加标签，只动第一层；想换 AI 网关，只动第四层和代理白名单；想改窗口位置，只动第三层。
下面的「二次开发」按这个结构展开。

## 应用场景

### 从灵感走到打印

在 Snapmaker Space 里看到别人的作品，切到混元 3D 生成一个变体，文件下载到系统下载目录，
再回 Orca 切片。如果只是想改尺寸、加个孔、换个螺纹，不必重新建模：在 AI 工作台里用一句
话改参数，导出 STL 直接进 Orca。

整个过程不需要离开 Orca，也不需要维护四五个浏览器标签页和登录状态。

### 切片间隙查资料

论坛里的参数讨论、Space 上的材料说明、混元的使用文档，都挂在侧栏。遇到问题时点一下
标签就能查，查完点回当前标签继续切片。登录态跟着 profile 走，关掉 Orca 再打开也不用
重新登录。

### 把内部工具挂进侧栏

5 个自定义标签可以放任何 http / https 页面：公司 wiki、Notion、内部模型库、局域网里的
打印监控页（Mainsail / Fluidd）、订单系统，甚至一张自己写的静态看板。名称和网址保存在
Orca 页面的 localStorage，不需要改代码，也不需要重新打包。

### 把 Orca 当成 Web 应用容器

如果你在做面向打印流程的内部系统，这个插件可以当作一个现成的「Orca 内嵌浏览器」底座：
固定标签、自定义标签、原生窗口定位、持久登录、语言跟随都已经处理好。你可以只替换
`CONFIG.tabs` 里的条目，把侧栏变成自己系统的入口，而不必研究 Flutter Web 的注入方式。

需要接受的前提：Windows + WebView2、标签是 DOM overlay、只跟随 Orca 主页显示
（路由 + 页面焦点双重判断）。

### 单独使用 AI 工作台

AI 工作台本身是一个独立的 Vite 应用。不装 Orca 的同事可以直接 `npm run dev`，或者把
`dist/` 丢到任意静态服务器上使用。它不依赖后端，除了 AI 请求之外没有外部服务。

## 二次开发

常见改动对应的入口：

| 想做什么 | 改哪里 | 备注 |
|---|---|---|
| 新增固定标签 | `orca-plugin/plugin.js` 的 `CONFIG.tabs` | 填 `label` / `labelEn` / `url` / `urlEn` / `local` / `icon`；外部域名还要加入 `local-proxy.mjs` 的 `OPEN_HOSTS` |
| 让用户自己加网页 | 无需改代码 | 点击自定义标签填写名称和网址，最多 5 个 |
| 接自己的 AI 服务 | `src/ai/providers.ts` + `local-proxy.mjs` 的 `ALLOWED_HOSTS` | OpenAI 兼容端点可直接填；自定义协议在 `src/ai/pipeline.ts` 加适配 |
| 改生成策略 / 提示词 | `src/core/prompts.ts`、`src/knowledge/*`、`src/core/examples.ts` | `npm test` 会用真实引擎编译全部范例 |
| 改编译或预览 | `src/engine/*`、`src/viewer/*` | OpenSCAD WASM Worker 与 Three.js 彼此独立 |
| 改原生窗口行为 | `orca-plugin/native/NativeHost.cs` | 定位常量 `TopChromeCss` / `FooterCss` / `CalcBounds` |
| 改代理或控制协议 | `orca-plugin/local-proxy.mjs` | `/proxy`、`/open`、`/native/*`、`/orca/locale` |
| 移植到别的宿主 | `plugin.js` 顶部 `CONFIG` | 需要能注入脚本、能跑本地代理和原生 helper |
| 改语言或主题 | `src/i18n.ts`、`plugin.js` 的 `applyLocale`、CSS | 中英已覆盖；深色主题尚未适配 |

### 加一个固定标签

在 `CONFIG.tabs` 里追加一项即可，字段参考现有标签：

```js
{
  id: 'my-tool',
  label: '我的工具',
  labelEn: 'My Tool',
  url: 'https://example.com/',
  local: false,
  icon: ICON_WORLD,
}
```

如果这个域名还需要「在系统浏览器打开」兜底，把它加进 `local-proxy.mjs` 的
`OPEN_HOSTS`。完成后跑 `npm test`：`tests/orca-plugin.test.ts` 会检查标签顺序、
URL、协议和版本号同步，避免只改了一处。

### 自定义标签是零代码扩展

用户点击未配置的标签，填写名称和网址；配置保存在
`localStorage["model-lab-orca:custom-tabs"]`。代理只校验协议和凭据（禁止 `file:`、
禁止用户名密码），不限制主机，因此可以放内网地址。标签右侧的铅笔按钮负责修改和清除。

清除 Orca 站点数据会丢失这些配置，这是 localStorage 方案的固有代价。

### 接自己的 AI 网关

AI 请求的链路是：工作台 → `http://127.0.0.1:17329/proxy` → 上游。代理存在的唯一原因是
浏览器 CORS，它只转发 `ALLOWED_HOSTS` 里的域名，不存 Key，也不做任何模型逻辑。

三种接法：

1. 上游是 OpenAI 兼容协议：在 `src/ai/providers.ts` 里加一个 provider，或在设置里直接
   填自定义端点；
2. 上游有 CORS：把代理地址改成你的网关，绕过本地代理；
3. 想部署到公网：用 `proxy/` 下的 Cloudflare Worker 模板，改白名单后部署，再在设置里
   填写自己的代理地址。

### 改提示词、知识库和范例

`src/core/prompts.ts` 定义系统提示词，`src/knowledge/` 按主题拆成规则、零件、齿轮、
装配、表面等模块，`src/core/examples.ts` 是 50 个可编译范例。改这些不会影响界面，
但会影响生成质量；`npm test` 里的真实引擎冒烟会编译全部范例，新增范例最好同时补断言。

### 改原生 helper

`NativeHost.cs` 负责创建 WebView2、定位、下载转发和窗口置顶。最常改的是三个常量：

- `TopChromeCss = 68.0`：顶部让出的 Orca 工具栏高度；
- `FooterCss = 24.0`：底部统一状态栏高度；
- `CalcBounds(bool reserveFooter)`：侧栏宽度、App 与外部页面的高度差。

helper 在安装时由 `csc.exe` 编译，源码和 WebView2 SDK 都在 `orca-plugin/native/`，
不需要 Visual Studio。

### 改代理和控制协议

插件与 helper 不直接通信，而是通过 `%LOCALAPPDATA%\ParametricModelMaker4SM_orca`
下的 JSON 文件：代理写 `native-command.json`，helper 每 300ms 轮询并回写
`native-status.json`。要加新动作，在这两个文件和 `local-proxy.mjs` 的 `/native/*`
路由上同步扩展即可。详细字段见 [orca-plugin/README.md](orca-plugin/README.md)。

### 移植到别的宿主

`plugin.js` 是一个自包含的 IIFE，只依赖 DOM、`fetch` 和本地代理。移植时主要改
`CONFIG` 里的布局参数：

```js
sidebarWidth: 262,
nativeTabsBottom: 359,
reservedSlots: 3,
tabHeight: 47,
```

同时要确认宿主允许注入脚本、能启动本地代理、有对应的原生窗口 helper。宿主如果不是
Orca，`isHomeRoute()` 的路由白名单也需要按实际路径调整。

## 安装

### 环境要求

- Snapmaker Orca（已在 2.4.2 验证）
- Windows 10/11 + WebView2 Runtime（Orca 自带）
- Node.js 18+（本地代理；缺少 `dist/` 时安装器会自动构建）
- .NET Framework 4.x 自带的 `csc.exe`（编译原生 helper）
- 管理员权限（写入 `Program Files`）

### 步骤

1. 下载或克隆本仓库。
2. 双击仓库根目录的 `install.bat`，在 UAC 提示中允许提权
   （`orca-plugin\install.bat` 也保留，作用相同）。
3. 安装器会定位 Orca、部署本地代理、编译 `ModelLabNative.exe`、复制静态资源、
   备份并注入 `index.html`，最后重启 Orca。
4. 打开 Orca，左侧原生标签下方出现 10 个插件标签。

如果 Orca 以管理员身份运行，用户级 helper 无法嵌入；安装器会用 `explorer.exe`
以普通用户身份重启 Orca。

### 卸载与升级

- 卸载：双击根目录 `uninstall.bat`，恢复 `index.html` 备份、删除插件资源、停止代理、
  移除开机启动项。
- Orca 升级：升级会覆盖 `index.html` 并清空插件目录，重新运行 `install.bat` 即可。

## 日常使用

- **AI 参数化模型**：首次点右上角「设置」选择 Provider、填写模型与 API Key；代理地址
  保持 `http://127.0.0.1:17329/proxy`。在左侧对话描述需求，右侧调参，满意后导出。
- **外部站点**：首次在窗口内登录，之后由 WebView2 profile 保持。
- **自定义标签**：点击未配置的标签填写名称和网址；铅笔按钮修改或清除。
- **收起**：再次点击当前标签，或点击 Orca 原生标签。
- **语言**：跟随 Orca 软件偏好。中文偏好显示中文，其他语言一律英文；改语言后重启
  Orca 生效。AI 工作台也可以用右上角 EN / 中文手动切换。

### AI Provider 与 CORS

| Provider | 浏览器直连 | 说明 |
|---|---|---|
| DeepSeek / Kimi / MiniMax | 可用 | 国内直连，纯文本 |
| OpenRouter | 可用 | 一个 Key 聚合多家模型，含视觉模型 |
| Anthropic Claude | 可用 | 自动添加 `anthropic-dangerous-direct-browser-access` |
| 自定义 OpenAI 兼容端点 | 视端点 | Ollama、LM Studio、vLLM 等 |
| OpenAI / 智谱 GLM / 商汤 SenseNova | 需代理 | 安装器已内置本地代理 |

## 架构

```
Snapmaker Orca（Flutter Web，COEP: credentialless）
  └─ plugin.js：左侧 DOM overlay 10 标签 + 底部统一状态栏
        │  POST /native/open | /native/hide | /native/seed
        ▼
  local-proxy.mjs  127.0.0.1:17329
        │  native-command.json / native-status.json / native-seed.json
        ▼
  ModelLabNative.exe（WebView2 helper）
        ├─ appController → profile native-webview2-app
        │                  本地 /web/flutter_web/model-lab/index.html
        └─ extController → profile native-webview2
                           Space / Lab / 论坛 / 混元 / 自定义标签
```

- **定位**：helper 直接以 Orca 主窗口 HWND 创建 controller。左侧让出 262 CSS px，
  顶部从 68 CSS px 开始；App 页铺满到底部，外部页面底部再让出 24 CSS px 给统一底栏。
- **标签位置**：Orca 原生标签底部 359 px + 预留 3 × 47 px，从 500 px 开始，
  每个标签 47 px；窗口较矮时容器可滚动。
- **只显示在主页**：`/home`、`/`、`/web/flutter_web` 显示；设备、准备、预览、项目页
  自动隐藏标签和原生窗口。Orca 内部切页不一定改 URL，所以页面监听
  `pointerdown` / `focus` / `keydown`，原生 helper 再用
  `SetWinEventHook(EVENT_OBJECT_FOCUS)` 监听焦点事件；三条路径都来自真实事件，
  不做定时轮询。
- **数据目录**：`%LOCALAPPDATA%\ParametricModelMaker4SM_orca`（沿用旧目录名以保留
  已登录 profile 和配置）。

更细的实现、测量值和故障排查见 [orca-plugin/README.md](orca-plugin/README.md)。

## 目录结构

```
snapmaker-orca-webview-sidebar-plugin/
├── install.bat / uninstall.bat  # 一级入口
├── src/                         # AI 工作台（独立网页 / 内置 App）
│   ├── core/                    # 类型、SCAD 解析、提示词、范例、形状契约
│   ├── knowledge/               # 生成规则：零件、齿轮、装配、表面、环境
│   ├── engine/                  # OpenSCAD WASM 编译 Worker
│   ├── viewer/                  # Three.js 预览与三视图截图
│   ├── ai/                      # Provider、配置、生成管线、验证
│   ├── storage/                 # 项目、历史、字体、下载
│   └── ui/                      # 布局、对话、参数、侧栏
├── orca-plugin/                 # Orca 插件
│   ├── plugin.js                # 标签 overlay、自定义标签、统一底栏
│   ├── native/NativeHost.cs     # 原生 WebView2 helper 源码 + SDK
│   ├── local-proxy.mjs          # AI 中继 + helper 控制接口
│   ├── install.ps1 / uninstall.ps1 / install-common.psm1
│   └── dev-proxy.mjs            # 不改 Program Files 的开发代理
├── proxy/                       # 可选的 Cloudflare Worker CORS 代理
├── tests/                       # 单元测试 + 真实引擎范例冒烟
├── dist/                        # 预构建静态资源
├── index.html
└── vite.config.ts
```

## 本地开发

```bash
npm install
npm run dev          # 独立网页开发
npm run build        # 生产构建
npm run preview      # 预览构建产物
npm run typecheck    # tsc --noEmit
npm test             # 单测 + 50 个范例真实引擎冒烟
```

不修改 Program Files 的插件验证方式：

```bash
npm run build
npm run orca:proxy
# 打开 http://127.0.0.1:31001/web/flutter_web/home?locale=zh-CN&dark_model=1
```

代理接口：

- `POST /proxy`：`{ url, headers, body }`，只转发 AI 白名单域名；
- `POST /open`：`{ url }`，用系统浏览器打开固定站点（含底栏 GitHub）；
- `POST /native/open`：`{ target: "app" | "external" | "custom", url }`；
- `POST /native/hide` / `/native/close` / `/native/seed`；
- `GET /orca/locale`：读取 Orca 软件偏好里的 language；
- `GET /native/status` / `GET /health`。

## 已知限制

这些是已知边界，不是待办清单的伪装：

- 标签是 DOM overlay，不是 Flutter 内部导航。Orca 侧栏尺寸变化时需要调
  `sidebarWidth` / `nativeTabsBottom` / `reservedSlots`。
- 依赖原生 WebView2。helper 编译失败或 Runtime 缺失时只显示错误卡，不回退 iframe。
- 外部站点之间切换会导航。登录 profile 保留，但页面内状态会重置；自定义标签也复用
  同一个 controller。
- 自定义标签配置存在 Orca 页面 localStorage，清除站点数据会丢失。自定义网址由用户
  自行确认来源；系统浏览器 `/open` 仍只接受固定白名单。
- 旧 iframe 版本未保存的源码和对话不会迁移；CJK 字体 IndexedDB 需要重新上传。
- 第三方站点的可用性、登录和页面行为由站点自身决定。
- 当前只适配浅色 Orca 主题。
- API Key 以明文保存在本机 WebView2 profile / localStorage，本机泄露风险由用户承担。

## 免责声明

本项目是非官方社区项目，与 Snapmaker 无隶属关系。安装脚本会修改 Orca 安装目录下的
`index.html`（可逆，卸载时恢复备份），请自行评估风险。固定标签只集成 Snapmaker 官方
站点与腾讯混元 3D；用户通过自定义标签添加的第三方网页由用户自行确认授权与合规性。
