# Snapmaker Orca WebView 侧栏集成插件

> **English**: WebView Sidebar Integration Plugin for Snapmaker Orca

把 Snapmaker 官方站点、腾讯混元 3D 与用户自己配置的网页，作为**原生 WebView2 标签**
嵌进 Snapmaker Orca 左侧栏：统一持久登录、无 iframe、无额外窗口；同时内置
「AI 参数化模型」工作台（自然语言 → OpenSCAD → 真实编译 → 3D 预览 → STL / 3MF）。

**版本 / Version**: v1.0.7<br>
**仓库 / Repository**: https://github.com/VitasGuo/snapmaker-orca-webview-sidebar-plugin<br>
**开发者 / Developer**: VitasGuo · **许可证 / License**: [GPL-2.0-only](LICENSE)

---

## 标签 / Tabs

插件在 Orca 原生标签下方叠加 **10 个标签**（5 个固定 + 5 个自定义），全部由同一个
原生 WebView2 helper 承载：

| # | 标签 | 页面 | 说明 |
|---|---|---|---|
| 1 | **Snapmaker Space** | 中文：`https://space.snapmaker.cn/`<br>其他语言：`https://space.snapmaker.com/en` | Snapmaker Space 社区入口，随 Orca 语言切换 |
| 2 | **Snapmaker Lab** | `https://space.snapmaker.cn/lab` | Snapmaker 官方 Lab；登录跨 Orca 刷新 / 重启保留 |
| 3 | **Snapmaker 论坛**<br>Snapmaker Forum | `https://forum.snapmaker.com/` | Snapmaker 官方社区；第一方上下文，登录持久 |
| 4 | **腾讯混元 3D**<br>Tencent Hunyuan 3D | `https://3d.hunyuan.tencent.com/studio/creation/model/high` | 腾讯混元文 / 图生 3D 工作台 |
| 5 | **AI 参数化模型**<br>AI Parametric Model | `/web/flutter_web/model-lab/index.html` | 内置工作台：自然语言生成 OpenSCAD、真实编译、3D 预览、调参、导出 STL / 3MF |
| 6-10 | **自定义 1~5**<br>Custom 1-5 | 用户配置 | 点击标签填写名称与网址；配置保存在 Orca 页面 localStorage |

- 点击标签打开对应页面；再次点击当前标签收起原生窗口，回到 Orca 自己的页面。
- 点击 Orca 原生标签或左下其它区域也会收起原生窗口。
- **只在 Orca 主页显示**：切到「设备 / 准备 / 预览 / 项目」等页面时，插件标签和原生窗口
  自动隐藏；回到主页后重新出现，不会遮挡设备控制页。
- 自定义标签：未配置时点击弹出配置框；已配置时点击直接打开，标签右侧铅笔按钮可
  重新配置 / 清除。支持 http / https 网址，不允许带用户名 / 密码。
- 固定标签只集成 Snapmaker 官方站点、腾讯混元 3D 与本项目内置的 AI 工作台；
  其他第三方站点由用户通过自定义标签自行添加，插件不预置第三方模型站。

## 为什么用原生 WebView2

1. **Orca 的 Flutter 界面是 canvas**，没有 DOM 插件 API；本插件通过 overlay 标签注入 DOM。
2. **Orca 主页面强制 `COEP: credentialless`**。`credentialless` iframe 是「空 Cookie /
   临时存储」上下文，刷新必丢登录与 localStorage；普通 iframe 又过不了 COEP。
3. **原生 WebView2 是独立第一方上下文**：每个站点有自己的持久 profile，Cookie /
   localStorage 跨 Orca 刷新与重启保留，也不受 Orca 页面 COEP 影响。
4. **切标签只 show / hide，不导航**：AI 工作台的当前项目 / 对话、外部站点的页面状态
   不会因切标签而重载。

插件不使用 iframe，也不注册 Service Worker；旧版本遗留的 SW 会在插件启动时注销，
安装脚本也会删除旧的 `model-lab-sw.js`。

## 功能 / Features

- **5 个固定标签 + 5 个自定义标签**：Snapmaker Space、Snapmaker Lab、Snapmaker 论坛、
  腾讯混元 3D、AI 参数化模型，以及 5 个可自行配置网址的自定义标签。
- **持久登录**：AI 工作台与外部站点各用一个 WebView2 controller + 独立持久 profile；
  切标签只 show / hide。
- **中英双语跟随 Orca**：插件读取 Orca 软件偏好里的 language——中文显示中文，
  其他任何语言一律显示英文；标签、自定义配置框、错误卡、底栏全部覆盖。
  Snapmaker Space 入口也随语言切换（中文 `space.snapmaker.cn`、其他语言
  `space.snapmaker.com/en`）。AI 工作台默认也跟随 Orca，并保留右上角中 / EN 手动切换。
- **统一底栏**：外部 / 自定义页面底部显示与 AI 工作台同款的状态栏：
  「WebView 侧栏集成插件 v… · 开发者 VitasGuo · GPL-2.0 · GitHub」；
  ext controller 底部让出 24 CSS px，底栏不会被网页遮挡，GitHub 可直接点击。
- **AI 参数化模型**：自然语言生成可打印的 OpenSCAD 模型；浏览器内用 OpenSCAD WASM
  真实编译；Customizer 参数滑杆；Three.js 预览；STL / 3MF / 分件 STL / `.scad` /
  项目 JSON 导出；50 个范例；历史版本；图片转像素画；批量变体。
- **首次数据迁移**：升级时把旧页面的 `model-lab-web:*`（API Key、项目、历史、语言）
  一次性注入原生 App profile；CJK 字体 IndexedDB 不迁移，需要重新上传。
- **下载 / 新窗口**：两个 controller 都监听 `DownloadStarting`，导出文件保存到系统
  「下载」目录；`NewWindowRequested` 用系统浏览器打开。
- **错误可见**：原生 helper 不可用时显示错误卡（重试 / 在浏览器打开 / 复制网址 / 关闭），
  不会静默失败，也不会回退 iframe。
- **本地 AI 代理**：`127.0.0.1:17329` 解决 SenseNova / GLM / OpenAI 等浏览器 CORS 限制；
  API Key 只由页面在每次请求时携带，代理不存储。
- **一键安装 / 卸载**：自动定位 Orca、复制静态资源、编译原生 helper、注入脚本、
  备份与恢复 `index.html`。

## 安装 / Install

### 环境要求

- Snapmaker Orca（已在 2.4.2 验证）
- Windows 10/11 + WebView2 Runtime（Orca 自带）
- Node.js 18+（本地 AI 代理；缺少 `dist` 时安装器会自动构建）
- Windows 自带的 .NET Framework 4.x `csc.exe`（编译原生 WebView2 helper）
- 管理员权限（写入 `Program Files`）

### 步骤

1. 下载或克隆本仓库。
2. 双击仓库根目录的 **`install.bat`**，在 UAC 提示中允许提权。
   （`orca-plugin\install.bat` 也保留，作用相同。）
3. 安装器会：
   - 自动查找 Snapmaker Orca（运行中进程 → 卸载注册表 → 常见路径 → 手动输入）；
   - 使用仓库内置的 `dist/`（缺失时才 `npm install` + `npm run build`）；
   - 部署并启动本地代理，加入开机启动；
   - 复制 WebView2 SDK，并用 `csc.exe` 编译 `ModelLabNative.exe` 到
     `%LOCALAPPDATA%\ParametricModelMaker4SM_orca`；
   - 把静态资源与 `plugin.js` 复制到
     `resources\web\flutter_web\model-lab\`；
   - 备份 `index.html` 为 `index.html.model-lab-backup`，注入
     `<script src="/web/flutter_web/model-lab/plugin.js"></script>`；
   - 校验并重启 Orca。
4. 打开 Orca，左侧原生标签下方出现 10 个插件标签。

> 如果 Orca 以管理员（高完整性）身份运行，用户级 helper 无法嵌入它；安装器会用
> `explorer.exe` 以普通用户身份重启 Orca。

### 卸载

双击仓库根目录的 **`uninstall.bat`**：恢复 `index.html` 备份、删除插件资源、停止本地
代理并移除开机启动项。

### Orca 升级后

Orca 升级会覆盖 `index.html` 并清空插件目录，重新双击根目录的 `install.bat` 即可。

## 使用 / Usage

- **AI 参数化模型**：首次点右上角「设置」选择 Provider、填写模型与 API Key；
  API 代理地址保持 `http://127.0.0.1:17329/proxy`（安装器已启动）。
  在左侧对话描述需求，右侧调参，满意后「文件 → 导出 STL / 3MF」。
- **Snapmaker Space / Lab / 论坛 / 混元**：首次在窗口内登录，登录状态会保存在各自的
  WebView2 profile 中；下次打开无需重复登录。
- **自定义标签**：点击未配置的标签，填写名称与网址后「保存并打开」；之后再次点击
  直接打开。右侧铅笔按钮可修改或清除配置。
- **界面语言**：跟随 Orca 软件偏好设置。中文偏好显示中文，其他语言一律显示英文；
  更改 Orca 语言后重启 / 刷新 Orca 生效。AI 工作台也可用右上角 EN / 中文手动切换。
- **收起**：再次点击当前标签，或点击 Orca 原生标签即可收起原生窗口。

### AI Provider 与 CORS

| Provider | 浏览器直连 | 说明 |
|---|---|---|
| DeepSeek / Kimi / MiniMax | 可用 | 国内直连，纯文本 |
| OpenRouter | 可用 | 一个 Key 聚合多家模型，含视觉模型 |
| Anthropic Claude | 可用 | 自动添加 `anthropic-dangerous-direct-browser-access` |
| 自定义 OpenAI 兼容端点 | 视端点 | Ollama、LM Studio、vLLM 等 |
| OpenAI / 智谱 GLM / 商汤 SenseNova | 需代理 | 安装器已内置本地代理 |

也可以用仓库里的 `proxy/`（Cloudflare Worker 模板）部署到自己的域名，然后在设置里填写
代理地址。代理只转发白名单域名，不会变成任意 HTTP 代理。

## 架构 / Architecture

```
Snapmaker Orca（Flutter Web，COEP: credentialless）
  └─ plugin.js：左侧 DOM overlay 10 标签 + 底部统一状态栏
        │  POST /native/open | /native/hide | /native/seed
        ▼
  local-proxy.mjs  127.0.0.1:17329
        │  native-command.json / native-status.json / native-seed.json
        ▼
  ModelLabNative.exe（WebView2 helper）
        ├─ appController  → profile native-webview2-app
        │                  本地 /web/flutter_web/model-lab/index.html
        └─ extController  → profile native-webview2
                           Space / Lab / 论坛 / 混元 / 自定义标签
```

- **定位**：helper 直接以 Orca 主窗口 HWND 创建 WebView2 controller；左侧让出
  262 CSS px 侧栏，顶部从 68 CSS px（与 Orca 工具栏下沿对齐）开始。
  App 页铺满到底部；外部页面底部让出 24 CSS px，用于插件统一底栏。
- **标签位置**：原生标签底部 359 px + 预留 3 × 47 px = 500 px 起，每个标签 47 px；
  窗口较矮时标签容器可滚动。
- **控制协议**：插件只与本地代理通信；代理校验 URL、写指令文件、等待 helper `ready`。
  helper 每 300 ms 轮询指令并回写状态。
- **数据目录**：`%LOCALAPPDATA%\ParametricModelMaker4SM_orca`（沿用旧目录名以保留
  已登录 profile 与配置）。

更细的实现、测量值和故障排查见 [orca-plugin/README.md](orca-plugin/README.md)。

## 目录结构 / Repository layout

```
snapmaker-orca-webview-sidebar-plugin/
├── install.bat / uninstall.bat  # 一级入口（推荐，双击即可）
├── src/                      # AI 参数化模型工作台（独立网页 / 内置 App）
│   ├── core/                 # 类型、SCAD 解析、提示词、范例、形状契约
│   ├── engine/               # OpenSCAD WASM 编译 Worker / 主线程 API
│   ├── viewer/               # Three.js 预览与三视图截图
│   ├── ai/                   # Provider、配置、生成管线、验证
│   ├── storage/              # 项目、历史、字体、下载
│   └── ui/                   # 布局、对话、参数、侧栏
├── orca-plugin/              # Orca 插件
│   ├── plugin.js             # 左侧 overlay 10 标签 + 自定义标签 + 统一底栏
│   ├── native/NativeHost.cs  # 原生 WebView2 helper 源码 + SDK
│   ├── local-proxy.mjs       # 本地 AI 中继 + helper 控制接口
│   ├── install.ps1 / uninstall.ps1 / install-common.psm1
│   └── dev-proxy.mjs         # 不改 Program Files 的开发代理
├── proxy/                    # 可选 Cloudflare Worker CORS 代理
├── tests/                    # 单元测试 + 真实引擎范例冒烟
├── dist/                     # 预构建静态资源（安装器直接使用）
├── index.html
├── vite.config.ts
└── package.json
```

## 本地开发 / Development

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

### 本地代理接口

- `POST /proxy`：`{ url, headers, body }`，只转发 AI 白名单域名。
- `POST /open`：`{ url }`，用系统默认浏览器打开固定白名单站点（含底栏 GitHub）。
- `POST /native/open`：`{ target: "app" | "external" | "custom", url }`，校验后交给 helper；
  `custom` 允许用户配置的 http / https 任意主机，复用外部 profile。
- `POST /native/hide` / `/native/close` / `/native/seed`。
- `GET /orca/locale`：读取 Orca 软件偏好里的 language，供插件与 AI 工作台跟随中 / 英。
- `GET /native/status` / `GET /health`。

## 已知限制 / Known limitations

- 标签是 DOM overlay，不是 Flutter 内部导航；Orca 改版导致侧栏尺寸变化时需要调整
  `plugin.js` 里的 `sidebarWidth` / `nativeTabsBottom` / `reservedSlots`。
- 所有标签依赖原生 WebView2；helper 编译失败或 WebView2 Runtime 缺失时只显示错误卡，
  不再回退 iframe。
- 同一个外部 controller 在切换不同外部站点时会导航：登录 profile 保留，但该站点
  页面内状态会重置；自定义标签也复用这个 controller。
- 自定义标签的名称 / 网址保存在 Orca 页面的 localStorage；清除 Orca 站点数据会丢失配置。
  自定义网址允许任意 http / https 主机，由用户自行确认来源；系统浏览器 `/open` 仍只接受
  固定白名单站点。
- 旧 iframe 的未保存源码 / 对话不会迁移；CJK 字体 IndexedDB 需要在新 App 中重新上传。
- 第三方站点（Space / Lab / 论坛 / 混元）的可用性、登录与页面行为由站点自身决定。
- 当前按浅色 Orca 主题适配；深色主题需要补 CSS。
- AI 参数化模型的 API Key 以明文保存在本机 WebView2 profile / localStorage；本机泄露
  风险由用户自行承担。

## 免责声明 / Disclaimer

本项目是非官方社区项目，与 Snapmaker 无隶属关系。安装脚本会修改 Orca 安装目录下的
`index.html`（可逆，卸载时恢复备份），请自行评估风险。固定标签只集成 Snapmaker 官方
站点与腾讯混元 3D；用户通过自定义标签添加的第三方网页由用户自行确认授权与合规性。
