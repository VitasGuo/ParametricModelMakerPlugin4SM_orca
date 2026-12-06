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
   与同源 `model-lab-sw.js` 到 `resources\web\flutter_web\model-lab\`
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
| 应用 iframe | 普通同源 iframe；`model-lab-sw.js` 给文档 / Worker / 脚本补 `COEP: credentialless`，localStorage 持久 |
| 外部 iframe | `credentialless`（必须，否则 COEP 拦截）；登录仅本次 Orca 会话有效 |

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

**外部站点为什么无法保持登录**：第三方响应头不受我们控制，也无法通过同源 SW 改写，
只能使用 `credentialless` iframe，因此 cookie/storage 是临时的；刷新 Orca 后需要重新登录。
面板顶部的「在浏览器打开」会走 `POST /open` 启动系统浏览器，用于持久登录。

## 已知限制

- 标签是 DOM overlay，不是 Flutter 内部导航状态；点击其它 Orca 标签会关闭面板（脚本监听
  `pointerdown`），再次点击任一插件标签会恢复该标签之前的 iframe 状态。
- 左侧栏尺寸按 Orca 2.4.2 登录后布局测量；如果 Orca 改版或侧边栏宽度变化，需要调整
  `plugin.js` 里的 `sidebarWidth` / `nativeTabsBottom` / `reservedSlots`。
- Snapmaker Lab 与腾讯混元 3D 是外部页面，嵌在 `credentialless` iframe 里；登录只在当前
  Orca 会话内有效，刷新后需重新登录。需要持久登录请用面板顶部「在浏览器打开」。
- 外部标签同一时间只保留一个 iframe，切到另一个外部标签会释放上一个；切回应用标签不会
  释放当前外部页，避免来回切换丢登录。应用 iframe 始终保活。
- 深色主题：当前按浅色 Orca 主题适配；Orca 切换深色时需要补 CSS。
- iframe 内下载（STL/3MF）依赖 WebView2 的下载策略；若被拦截，后续可接原生桥接保存文件。

## 文件

- `plugin.js`：三个 overlay 标签 + 各自 iframe 面板（多标签配置见 `CONFIG.tabs`）
- `model-lab-sw.js`：同源 Service Worker，为 Model Lab 文档 / Worker / 脚本补 COEP，保持 localStorage 持久化
- `install.ps1` / `uninstall.ps1`：提权、自动检测、备份 / 恢复
- `install-common.psm1`：路径检测、Node/npm 解析、本地代理安装
- `local-proxy.mjs`：本地 AI 中继
- `dev-proxy.mjs`：不改 Program Files 的开发代理
- `embed-test.html`：853px 嵌入宽度回归页
