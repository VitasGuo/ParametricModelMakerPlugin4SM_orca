# 【开源分享】给 Snapmaker Orca 装上 10 个侧栏标签：Space、Lab、论坛、混元、AI 建模与 5 个自定义网页

> 论坛发布稿 · 基于 v1.0.6 · 2026-12-06
> 发布时建议配 4~6 张截图：① Orca 左侧 10 个插件标签；② Snapmaker Space；
> ③ Snapmaker Lab / 论坛；④ AI 参数化模型工作台；⑤ 自定义标签配置框；⑥ 统一下方状态栏。

---

## 它是什么

一个给 **Snapmaker Orca** 用的开源侧栏集成插件：在 Orca 左侧原生标签下方增加 10 个标签，
把 Snapmaker 官方站点、腾讯混元 3D 与你自己配置的网页直接放进打印机软件里：

1. **Snapmaker Space**：中文 `space.snapmaker.cn`，其他语言 `space.snapmaker.com/en`；
2. **Snapmaker Lab**：`space.snapmaker.cn/lab`；
3. **Snapmaker 论坛**：`forum.snapmaker.com`；
4. **腾讯混元 3D**：文 / 图生 3D 工作台；
5. **AI 参数化模型**：一句话生成可打印的 OpenSCAD 模型，真实编译、3D 预览、调参、导出；
6-10. **自定义 1~5**：点击后自己填名称和网址，想加什么网页就加什么。

所有页面都跑在**原生 WebView2** 里，登录状态跨 Orca 刷新 / 重启保留，不丢配置、不丢账号。
插件标签只在 Orca 主页显示，切到设备 / 准备 / 预览 / 项目页会自动隐藏，不会遮挡操作。
每个外部页面底部都有一条与 AI 工作台一致的状态栏：版本、开发者、GPL-2.0 与 GitHub 链接。
界面会跟随 Orca 语言：中文偏好显示中文，其他语言一律显示英文。

## 为什么不是 iframe

Orca 的界面是 Flutter canvas，且主页面强制 `COEP: credentialless`。普通 iframe 过不了 COEP；
`credentialless` iframe 又是「空 Cookie / 临时存储」上下文，刷新必丢登录——这正是很多内嵌
方案「一刷新就退出登录」的原因。

这个插件换了一个基座：本地代理启动一个原生 WebView2 helper，直接嵌进 Orca 内容区：

- AI 工作台与外部站点各一个 WebView2 controller + 独立持久 profile；
- 切标签只 show / hide，不导航，不重载；
- 外部站点是独立第一方上下文，Cookie / localStorage 正常持久；
- 不再使用 iframe，也不再需要 Service Worker；
- helper 不可用时显示错误卡（重试 / 在浏览器打开 / 复制网址），不会静默失败。

## AI 参数化模型

这是插件里唯一一个「自己写的网页」，也是项目的起点：

> 「做一个仿瓷器的高足碗，碗口直径 90mm，带参数可以调高度和碗口大小」

得到的不是一张效果图，而是一份**带参数面板的 OpenSCAD 源码**：右边拖滑杆实时改模型，
切到源码页可以直接改，全程真实编译、真实预览，最后导出 STL / 3MF。

核心思路是让模型对结果负责：

- **真引擎验证**：每次生成都用 OpenSCAD WASM 真实编译，编译失败 / 空模型自动重试；
- **网格结构审计**：开放边、埋床 / 悬空、未声明多实体都会带实测值打回修复；
- **特征清单与形状审核**：AI 先列每个特征怎么实现，再用三视图逐项核对；
- **标准件模块库**：M3~M12 螺栓 / 螺母 / 垫圈经过装配校验，牙距与间隙自动查表；
- **装配体分件导出**：多件模型自动拆成独立实体，逐件导出 STL。

此外还有 50 个真实引擎回归过的范例、图片转像素画、批量变体、历史版本、中英双语。

## 自定义标签

1. 点击「自定义 1~5」中的任意一个；
2. 填写名称和网址（http / https），点「保存并打开」；
3. 之后点击标签直接打开；右侧铅笔按钮可以修改或清除。

配置保存在 Orca 页面的 localStorage，刷新 Orca 不会丢；清除 Orca 站点数据会重置。
自定义网页由你自己确认来源与合规性，插件不预置第三方模型站。

## 上手：3 分钟

1. 下载仓库，双击根目录的 `install.bat`（Windows 10/11，需 Node.js 18+，UAC 提权）；
2. 脚本自动定位 Orca、安装本地代理、编译原生 WebView2 helper、注入插件并重启；
3. 打开 Orca，左侧出现 10 个标签；
4. 外部站点首次在窗口内登录即可，之后会一直记住；
5. AI 参数化模型首次点右上角「设置」，填 Provider / 模型 / API Key。

API Key 用你自己的（BYOK）：

- 国内直连可用：DeepSeek、Kimi、MiniMax；
- 聚合：OpenRouter（含视觉模型）；
- 视觉模型：GPT-4o、Claude、Gemini、GLM-4V、SenseNova 6.8 等；
- 自定义：Ollama / LM Studio / vLLM 等 OpenAI 兼容端点。

SenseNova、GLM、OpenAI 有浏览器 CORS 限制，安装脚本内置本机代理
（`127.0.0.1:17329`，只转发白名单域名、不存 Key）自动解决。

卸载双击根目录的 `uninstall.bat` 即可恢复备份、清理干净。Orca 升级覆盖页面后重跑一次
根目录的 `install.bat`。

## 技术栈

Vite + TypeScript · OpenSCAD WASM（Manifold 后端）· CodeMirror 6 · Three.js ·
C# / WebView2（原生 helper）· Node.js（本地代理）。

## 诚实的说明

- 当前是 **v1.0.6**：10 个标签已在 Orca 2.4.2 实机验证；
- 这是**非官方社区项目**，与 Snapmaker 无隶属关系；安装脚本会改 Orca 安装目录下的
  `index.html`（有备份、可恢复），请自行评估风险；
- 为避免法律与合规风险，固定标签不预置第三方模型站；需要的话请通过自定义标签自行添加；
- 所有标签依赖 WebView2 Runtime 与系统 `csc.exe`；helper 编译失败时只会显示错误卡；
- API Key 明文存本机 WebView2 profile，建议只在个人设备使用；
- `openscad.wasm` 约 10.6MB，首次加载需下载；中文 `text()` 需要上传系统字体。

## 链接

- GitHub：https://github.com/VitasGuo/snapmaker-orca-webview-sidebar-plugin
- 许可证：GPL-2.0-only
- 作者：VitasGuo

欢迎 Star、提 Issue、报 Bug。如果你把 Orca 改成了更顺手的「3D 工作台」，也欢迎回帖晒图。
