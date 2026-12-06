/**
 * Lightweight DOM i18n (zh ↔ en) without a UI framework.
 *
 * The UI is authored in Chinese. On English mode we translate existing text
 * nodes/attributes and observe future DOM changes. Original Chinese strings are
 * kept in WeakMaps so switching back restores them without reloading (and thus
 * without losing the current project / compile state).
 */

import { logger } from './core/logger.js';

export type Lang = 'zh' | 'en';

const STORAGE_KEY = 'model-lab-web:lang';

const en: Record<string, string> = {
  // topbar / common
  'AI 参数化模型': 'AI Parametric Model',
  文件: 'File',
  视图: 'View',
  帮助: 'Help',
  新建: 'New',
  新建项目: 'New Project',
  打开: 'Open',
  '打开…': 'Open…',
  '打开 SCAD 文件…': 'Open SCAD File…',
  保存: 'Save',
  保存项目: 'Save Project',
  '保存当前版本到历史': 'Save Version to History',
  快照: 'Snapshot',
  历史: 'History',
  '历史版本…': 'History…',
  导出: 'Export',
  '导出 STL': 'Export STL',
  '导出 3MF': 'Export 3MF',
  '导出 .scad（含当前参数）': 'Export .scad (with current params)',
  '导出项目 JSON': 'Export project JSON',
  '分件导出': 'Export parts',
  '分件导出…': 'Export parts…',
  图片转像素画: 'Image → pixel art',
  '从图片生成像素画': 'Image to pixel art',
  '从图片生成像素画…': 'Image to pixel art…',
  '打开已保存的项目（Ctrl/⌘ + O）': 'Open a saved project (Ctrl/⌘ + O)',
  '保存项目（Ctrl/⌘ + S）': 'Save project (Ctrl/⌘ + S)',
  '按零件导出 STL（装配体）': 'Export each part as STL (assemblies)',
  '3D 预览': '3D Preview',
  源代码: 'Source Code',
  '可直接编辑，Ctrl/⌘ + S 保存项目': 'Editable · Ctrl/⌘ + S saves the project',
  运行日志: 'Logs',
  关于: 'About',
  'SCAD 源码': 'SCAD Source',
  范例: 'Examples',
  设置: 'Settings',
  代码: 'Code',
  关闭: 'Close',
  取消: 'Cancel',
  确认: 'Confirm',
  '清空全部历史版本？此操作不可撤销。': 'Clear all history? This cannot be undone.',
  重新编译: 'Recompile',
  线框: 'Wireframe',
  截图: 'Screenshot',
  正: 'Front',
  顶: 'Top',
  右: 'Right',
  参数: 'Parameters',
  重置为源码默认值: 'Reset to source defaults',
  等待生成: 'Ready',
  未配置模型: 'Not configured',
  需代理: 'Proxy required',
  '编译中…': 'Compiling…',
  编译失败: 'Compile failed',
  等待编译: 'Waiting',
  '编译成功，无警告。': 'Compiled with no warnings.',
  浏览全部范例: 'Browse all examples',
  '用一句话生成可打印的模型': 'Generate a printable model in one sentence',
  '直接告诉 AI 你想要什么，或从范例开始改。所有模型在浏览器内用 OpenSCAD 编译，导出 STL / 3MF。':
    'Tell AI what you want, or start from an example. Models are compiled in your browser with OpenSCAD and exported as STL / 3MF.',

  // chat
  'AI 建模助手': 'AI Modeling Assistant',
  清空: 'Clear',
  发送: 'Send',
  '思考中…': 'Thinking…',
  'Enter 发送 · Shift+Enter 换行': 'Enter to send · Shift+Enter for newline',
  '描述你想要的模型，或说「再大一点」「碗口做成花瓣形」…':
    'Describe the model you want, or say “make it bigger”…',
  '告诉我你想要什么，例如「做一个仿瓷器的高足碗」，或先从范例库挑一个改。':
    'Tell me what you want, e.g. “make a porcelain-style high-foot bowl”, or start from an example.',
  '先改右侧参数看效果，或在左侧直接说想要什么模型，例如「做一个仿瓷器的高足碗」。':
    'Adjust the parameters on the right, or just describe the model you want on the left, e.g. “make a porcelain-style high-foot bowl”.',
  验证通过: 'Passed',
  验证未通过: 'Failed verification',
  '未验证（跳过）': 'Not verified (skipped)',
  重抽: 'Retry',
  '按验证反馈重抽…': 'Retrying with verification feedback…',
  图片: 'Image',
  '最多 3 张参考图': 'Up to 3 reference images',
  '请参考我上传的图片生成模型': 'Please generate a model from the images I uploaded',
  '当前模型不支持图片输入，图片不会被读取；请换用 Claude / GPT-4o / GLM-4V 等视觉模型':
    'This model cannot read images; switch to a vision model such as Claude / GPT-4o / GLM-4V.',

  // params
  '当前源码没有 Customizer 参数。': 'No Customizer parameters in the current source.',
  '在源码里写 `/* [分组] */` 和 `name = 10; // [1:100]` 注释，参数面板会自动生成滑杆。':
    'Add `/* [Group] */` and `name = 10; // [1:100]` comments to generate controls automatically.',
  '#RRGGBB 或 red': '#RRGGBB or red',
  '字体名，如 Liberation Sans': 'Font name, e.g. Liberation Sans',

  // examples
  建模范例库: 'Example Library',
  '搜索名称、用途、思路…': 'Search name, use, idea…',
  全部: 'All',
  复制代码: 'Copy code',
  载入: 'Load',
  '没有匹配的范例。': 'No matching examples.',
  代码已复制: 'Code copied',
  复制失败: 'Copy failed',
  简单: 'Basic',
  经典: 'Classic',
  进阶: 'Advanced',
  轴对称容器: 'Axisymmetric containers',
  平滑曲线容器: 'Smooth curved containers',
  '2D 形状容器': '2D shape containers',
  '方盒/箱子': 'Boxes',
  '多格/阵列': 'Grids / arrays',
  带盖容器: 'Containers with lids',
  文字铭牌: 'Text plaques',
  球形物体: 'Spheres',
  螺纹件: 'Threaded parts',
  有机形状: 'Organic shapes',
  '山形/景观': 'Mountains / landscapes',
  '水波/波浪': 'Waves',
  瓶罐类: 'Bottles / jars',
  杯壶类: 'Cups / mugs',
  圆角方盒: 'Rounded boxes',
  堆叠收纳: 'Stackable storage',
  花盆园艺: 'Planters',
  斜面支撑: 'Stands',
  分格收纳: 'Compartment storage',
  沥水用品: 'Drainers',
  数学曲线: 'Mathematical curves',
  建筑营造: 'Architecture',
  艺术风格: 'Art styles',

  // projects
  项目: 'Projects',
  保存当前项目: 'Save current project',
  '导入项目 JSON': 'Import project JSON',
  '导入 SCAD 文件': 'Import SCAD file',
  'SCAD 文件为空': 'SCAD file is empty',
  '检测到 include/use 外部库引用：浏览器内没有第三方库，引用的模块会静默丢失':
    'This file references third-party libraries (include/use), which are not available in the browser — those modules will be silently missing',
  '还没有保存的项目。点上方"保存当前项目"即可。':
    'No saved projects yet. Click “Save current project” above.',
  删除: 'Delete',
  项目已保存到本机: 'Project saved locally',
  导入失败: 'Import failed',

  // batch
  批量变体: 'Batch variants',
  '正在用真实引擎并行编译各组变体…': 'Compiling variants with the real engine…',
  变体: 'Variant',
  应用此组: 'Apply this set',
  '导出全部 STL': 'Export all STL',
  没有可导出的变体: 'No variants to export',

  // logs / history / about
  信息: 'Info',
  警告: 'Warnings',
  错误: 'Errors',
  复制: 'Copy',
  '导出 .log': 'Export .log',
  '暂无日志。': 'No logs yet.',
  日志已复制: 'Logs copied',
  日志已清空: 'Logs cleared',
  历史版本: 'History',
  'AI 生成': 'AI generated',
  手动保存: 'Manual save',
  项目快照: 'Project snapshot',
  'SCAD 导入': 'SCAD import',
  清空历史: 'Clear history',
  '历史版本已清空': 'History cleared',
  '当前代码已在历史中': 'This code is already in history',
  '还没有历史版本。AI 生成、载入范例、导入 SCAD 时会自动命名保存；也可以在「文件 → 保存当前版本到历史」手动快照。':
    'No history yet. AI generations, loaded examples, and imported SCAD files are auto-named and saved; you can also use File → Save Version to History for a manual snapshot.',
  版本: 'Version',
  开发者: 'Developer',
  许可证: 'License',
  仓库: 'Repository',
  '用自然语言生成可打印的 OpenSCAD 参数化模型：浏览器内真实编译、3D 预览、调参、导出 STL / 3MF。':
    'Generate printable OpenSCAD parametric models from natural language: real in-browser compilation, 3D preview, parameter tuning, STL / 3MF export.',

  // settings
  模型设置: 'Model Settings',
  保存设置: 'Save settings',
  '显示 Key': 'Show key',
  模型: 'Model',
  '默认使用官方地址': 'Use official endpoint',
  '模型名，如 deepseek-chat': 'Model name, e.g. deepseek-chat',
  'https://你的代理.workers.dev': 'https://your-proxy.workers.dev',
  'none（推荐，结构化输出更快）': 'none (recommended, faster structured output)',
  '思考力度（SenseNova）': 'Reasoning effort (SenseNova)',
  'Base URL（可选）': 'Base URL (optional)',
  'API Key 以明文保存在本机浏览器的 localStorage，只会发送给你选择的 provider；本应用没有后端。本机泄露风险由你自行承担。':
    'The API key is stored in plain text in this browser’s localStorage and is only sent to your chosen provider. This app has no backend; local exposure risk is yours to accept.',
  '当前模型支持图片输入：形状审核会把 ISO / FRONT / TOP 三视图直接发给它。':
    'This model accepts images: the ISO / FRONT / TOP views are sent to it directly for shape review.',
  '当前模型不支持图片输入：形状审核只能依据网格摘要与设计计划。需要视觉审核请换用支持图片的模型（如 SenseNova 6.8 / GLM-4V / GPT-4o / Claude / Gemini）。':
    'This model does not accept images: shape review relies on the mesh summary and design plan only. For visual review, choose a vision-capable model (e.g. SenseNova 6.8 / GLM-4V / GPT-4o / Claude / Gemini).',
  '中文字体（可选）': 'CJK font (optional)',
  移除字体: 'Remove font',
  选择字体文件: 'Choose font file',
  '中文 text()：OpenSCAD 内置字体不含 CJK。上传系统字体（如 simhei.ttf / msyh.ttc）后，在源码里用 font="SimHei" 引用。字体文件只存在本机 IndexedDB。':
    'Chinese text(): bundled fonts have no CJK. Upload a system font (simhei.ttf / msyh.ttc) and reference it with font="SimHei". The file stays in local IndexedDB.',
  '当前没有加载中文字体（text() 只能显示拉丁字符）':
    'No CJK font loaded (text() only renders Latin characters)',
  'API 代理地址（可选）': 'API proxy URL (optional)',
  '填写后所有 provider 请求都经此代理转发；仓库附带 Cloudflare Worker 模板':
    'When set, all provider requests go through this proxy (Cloudflare Worker template included)',
  '该 provider 支持浏览器直连（或由你自己的端点放行 CORS）。':
    'This provider supports direct browser access (or your endpoint allows CORS).',
  '浏览器直连该 provider 会因 CORS 失败。请填写代理地址，或改用 OpenRouter / DeepSeek / Kimi / MiniMax / Anthropic。':
    'Direct browser access is blocked by CORS. Set a proxy URL, or use OpenRouter / DeepSeek / Kimi / MiniMax / Anthropic.',
  '自定义 provider 需要填写 Base URL。': 'Custom provider requires a Base URL.',
  '自定义 provider 需要填写 Base URL': 'Custom provider requires a Base URL',
  '请填写模型名': 'Please enter a model name',
  设置已保存: 'Settings saved',
  中文字体已移除: 'CJK font removed',
  '先配置模型和 API Key': 'Configure a model and API key first',
  当前没有模型: 'No model available',
  当前没有源码: 'No source available',
  '当前没有可导出的 STL，请先编译成功': 'No STL to export; compile successfully first',
  'STL 已开始下载': 'STL download started',
  '3MF 已开始下载': '3MF download started',
  'SCAD 已开始下载': 'SCAD download started',
  '截图已开始下载': 'Screenshot download started',
  '正在编译 3MF…': 'Compiling 3MF…',
  '3MF 导出失败': '3MF export failed',
  参数已更新: 'Parameters updated',
  已应用该组参数: 'Applied this parameter set',
  已写入源码并重新编译: 'Source applied and recompiled',
  '已写入源码，但真实引擎验证未通过；可点「重抽」':
    'Source applied, but real-engine verification failed. Use “Retry”.',
  已新建项目: 'New project created',
  '新建项目会清空当前编辑内容，继续？': 'Create a new project and clear the current content?',
  '尚未配置模型：点右上角「设置」填入 Provider / 模型 / API Key。纯静态网页，Key 只存在本机浏览器。':
    'No model configured: open “Settings” (top right) and enter Provider / Model / API Key. This is a static page; the key stays in your browser.',

  // provider labels
  '商汤 SenseNova': 'SenseNova',
  '智谱 GLM': 'Zhipu GLM',
  '自定义 OpenAI 兼容端点': 'Custom OpenAI-compatible endpoint',

  // provider notes
  '国内直连，纯文本，价格低': 'Direct in China, text-only, low cost',
  '一个 Key 聚合多家模型，含视觉模型；适合作为通用入口':
    'One key for many models including vision; good general entry',
  '国内直连': 'Direct in China',
  '浏览器直连需 anthropic-dangerous-direct-browser-access 头（已自动添加）':
    'Browser access needs the anthropic-dangerous-direct-browser-access header (added automatically)',
  '官方 API 不建议浏览器直连；请填写代理地址，或改用 OpenRouter':
    'Official API discourages browser access; set a proxy URL or use OpenRouter',
  '预检 CORS 不通过，浏览器直连会失败；请填写代理地址，或改用 OpenRouter':
    'CORS preflight fails; set a proxy URL or use OpenRouter',
  '预检 CORS 不通过，浏览器直连会失败；请填写代理地址':
    'CORS preflight fails; set a proxy URL',
  'Ollama / LM Studio / vLLM 等；需自行确认端点允许 CORS':
    'Ollama / LM Studio / vLLM etc.; make sure the endpoint allows CORS',
  模型名: 'Model name',
  自定义: 'Custom',

  // external AI 3D tools
  '外部生 3D': 'External 3D',
  '外部 AI 生 3D 工具': 'External AI 3D tools',
  '外部生 3D 工具': 'External 3D tools',
  '混元 / MakerWorld / Hyper3D / Meshy 等外部生 3D 工具':
    'External 3D tools: Hunyuan / MakerWorld / Hyper3D / Meshy',
  刷新: 'Refresh',
  全屏: 'Fullscreen',
  在浏览器中打开: 'Open in browser',
  返回建模: 'Back to modeling',
  复制链接: 'Copy link',
  链接已复制: 'Link copied',
  当前环境不支持全屏: 'Fullscreen is not supported in this environment',
  '第三方页面 · 内嵌登录不会跨刷新保存，需要持久登录请用「在浏览器中打开」':
    'Third-party page · embedded login does not survive a refresh; use “Open in browser” for a persistent session',
  '腾讯混元 3D': 'Tencent Hunyuan 3D',
  '文生 3D / 图生 3D · 腾讯混元 3D 创作工作台':
    'Text-to-3D / image-to-3D · Tencent Hunyuan 3D studio',
  'MakerWorld MakerLab': 'MakerWorld MakerLab',
  '文字 / 图片生成 3D 模型 · 拓竹 MakerWorld 创作实验室':
    'Text / image to 3D · Bambu Lab MakerWorld MakerLab',
  'Hyper3D Rodin': 'Hyper3D Rodin',
  '文字 / 图片生成高精度 3D 模型 · Hyper3D 工作台':
    'Text / image to high-fidelity 3D · Hyper3D workspace',
  Meshy: 'Meshy',
  '文字 / 图片生成 3D 模型 · Meshy 工作台': 'Text / image to 3D · Meshy workspace',
  '该站点禁止被内嵌（X-Frame-Options: SAMEORIGIN + Cloudflare 校验），请用浏览器打开。':
    'This site cannot be embedded (X-Frame-Options: SAMEORIGIN + Cloudflare check); open it in your browser.',
  '该站点在部分网络下不可达，或不允许内嵌；若页面空白请用「在浏览器中打开」。':
    'This site may be unreachable on some networks or disallow embedding; if the page is blank, use “Open in browser”.',
  '该站点禁止被内嵌。': 'This site cannot be embedded.',

  // bench
  '评测基准…': 'Benchmark…',
  停止: 'Stop',
  '评测已停止': 'Benchmark stopped',
  '点击查看评测面板': 'Click to view the benchmark panel',
  '关闭浮窗': 'Close the floating card',
  '这是本地评测基准：题目与参考答案只用于判分，永远不会进入 AI 生成提示（防透题）。评测使用你在设置里配置的模型，结果受模型能力、网络与配额影响。关闭本面板不会中止运行，进度显示在右下角浮窗。':
    'Local benchmark: prompts and answer keys are used for scoring only and never enter the AI generation prompt (no leakage). It runs on the model configured in Settings; results depend on model capability, network, and quota. Closing this panel does not stop the run — progress stays in the bottom-right floating card.',
  '点击「开始评测」运行全部 20 题：每道题走完整生成链路（含自动修复与形状审核），再用人工参考答案判分。关闭面板后会在右下角浮窗继续运行。':
    'Click “Run benchmark” to run all 20 cases: each goes through the full generation loop (auto-repair + shape review) and is scored against the human-written answer key. Closing the panel keeps it running in the bottom-right floating card.',
  '生成中…': 'Generating…',
  '模型未产出代码': 'The model produced no code',
  收起思考过程: 'Collapse reasoning',
};

const patterns: Array<[RegExp, string]> = [
  [/^AI 参数化模型 v(.+)$/, 'AI Parametric Model v$1'],
  [/^开发者 (.+) · GPL-2\.0$/, 'Developer $1 · GPL-2.0'],
  [/^已保存历史版本「(.+)」$/, 'Saved history version “$1”'],
  [/^已载入「(.+)」$/, 'Loaded “$1”'],
  [/^已载入范例：(.+)$/, 'Loaded example: $1'],
  [/^已打开「(.+)」$/, 'Opened “$1”'],
  [/^已导入「(.+)」$/, 'Imported “$1”'],
  [/^已导入 SCAD 文件：(.+)$/, 'Imported SCAD file: $1'],
  [/^字体已保存：(.+)$/, 'Font saved: $1'],
  [/^当前字体：(.+)$/, 'Current font: $1'],
  [/^删除项目「(.+)」？$/, 'Delete project “$1”?'],
  [/^已导出 (\d+) 个 STL$/, 'Exported $1 STLs'],
  [/^批量变体（(\d+) 组）$/, 'Batch variants ($1)'],
  [/^变体 (\d+)$/, 'Variant $1'],
  [/^正在编译 (\d+) 组变体…$/, 'Compiling $1 variants…'],
  [/^编译成功 (\d+) ms$/, 'Compiled in $1 ms'],
  [/^(.*) · (\d+) 面$/, '$1 · $2 faces'],
  [/^\[第 (\d+) 行\] /, 'Line $1: '],
  [/^(\d+) 字符$/, '$1 chars'],
  [/^验证通过([\s\S]*)$/, 'Passed$1'],
  [/^验证未通过([\s\S]*)$/, 'Failed verification$1'],
  [/^未验证（跳过）([\s\S]*)$/, 'Not verified (skipped)$1'],
  [/^(.+) 在浏览器里需要代理；请填写代理地址，或改用 OpenRouter$/,
    '$1 needs a browser proxy; set a proxy URL or use OpenRouter'],
  [/^评测基准（(\d+) 题）$/, 'Benchmark ($1 cases)'],
  [/^开始评测（(\d+) 题）$/, 'Run benchmark ($1 cases)'],
  [/^进度 (\d+)\/(\d+) · 通过 (\d+) · 通过率 (\d+)%$/, 'Progress $1/$2 · Passed $3 · Pass rate $4%'],
  [/^进度 (\d+)\/(\d+) · 通过 (\d+) · 通过率 (\d+)% · 运行中…$/, 'Progress $1/$2 · Passed $3 · Pass rate $4% · running…'],
  [/^评测完成：通过 (\d+)\/(\d+)（(\d+)%）· 点击查看详情$/, 'Benchmark done: $1/$2 passed ($3%) · click for details'],
  [/^评测待开始：(\d+) 题 · 点击打开面板$/, '$1 cases ready · click to open'],
  [/^思考过程（(\d+) 字）$/, 'Reasoning ($1 chars)'],
];

let lang: Lang = detectLang();
let translating = false;

const textOriginals = new WeakMap<Text, string>();
const attrOriginals = new WeakMap<Element, Record<string, string>>();
const selfWrites = new WeakSet<Node>();
/** i18n 自己写的属性（element → attr 名集合），防止 attributes 观察死循环。 */
const selfAttrWrites = new WeakMap<Element, Set<string>>();

export function getLang(): Lang {
  return lang;
}

export function detectLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'zh' || saved === 'en') return saved;
  } catch {
    // ignore
  }
  const query = new URLSearchParams(window.location.search).get('locale') ?? '';
  if (/^zh/i.test(query)) return 'zh';
  if (/^en/i.test(query)) return 'en';
  return navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en';
}

export function toggleLang(): void {
  lang = lang === 'zh' ? 'en' : 'zh';
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // ignore
  }
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  applyTranslations();
  updateLangToggles();
  logger.info('i18n', `切换语言：${lang === 'zh' ? '中文' : 'English'}`);
}

export function langToggleLabel(): string {
  return lang === 'zh' ? 'EN' : '中文';
}

export function setupI18n(): void {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  applyTranslations();
  updateLangToggles();
  const observer = new MutationObserver((records) => {
    if (translating) return;
    for (const record of records) {
      if (record.type === 'characterData') {
        const node = record.target as Text;
        if (selfWrites.has(node)) {
          selfWrites.delete(node);
          continue;
        }
        textOriginals.set(node, node.data);
        translateText(node);
      } else if (record.type === 'childList') {
        for (const node of Array.from(record.addedNodes)) {
          if (node instanceof Text) {
            textOriginals.set(node, node.data);
            translateText(node);
          } else if (node instanceof Element) {
            translateTree(node);
          }
        }
      } else if (record.type === 'attributes') {
        // 程序化 setAttribute 的 title/placeholder 也要跟上语言切换
        const element = record.target as Element;
        const attr = record.attributeName;
        if (!attr) continue;
        const mine = selfAttrWrites.get(element);
        if (mine?.has(attr)) {
          mine.delete(attr);
          continue;
        }
        translateAttributes(element);
      }
    }
  });
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributeFilter: ['title', 'placeholder', 'aria-label', 'alt'],
  });
}

function applyTranslations(): void {
  translating = true;
  try {
    translateTree(document.body);
    updateLangToggles();
  } finally {
    translating = false;
  }
}

function translateTree(root: Element): void {
  if (root.matches('[data-i18n-skip]')) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    if (node instanceof Text) translateText(node);
    node = walker.nextNode();
  }
  const elements = root.querySelectorAll('*');
  for (const element of elements) {
    translateAttributes(element);
  }
  translateAttributes(root);
}

function translateText(node: Text): void {
  const parent = node.parentElement;
  if (!parent || shouldSkip(parent)) return;
  const raw = node.data;
  const trimmed = raw.trim();
  if (!trimmed) return;

  if (lang === 'zh') {
    const original = textOriginals.get(node);
    if (original !== undefined && node.data !== original) setText(node, original);
    return;
  }

  if (!textOriginals.has(node)) textOriginals.set(node, raw);
  const translated = translateString(trimmed);
  if (translated !== trimmed) {
    setText(node, raw.replace(trimmed, translated));
  }
}

function setText(node: Text, value: string): void {
  if (node.data === value) return;
  selfWrites.add(node);
  node.data = value;
}

function translateAttributes(element: Element): void {
  if (element.matches('[data-i18n-skip]')) return;
  for (const attr of ['placeholder', 'title', 'aria-label', 'alt']) {
    const value = element.getAttribute(attr);
    if (!value) continue;
    let originals = attrOriginals.get(element);
    if (!originals) {
      originals = {};
      attrOriginals.set(element, originals);
    }
    const original = originals[attr];
    if (original === undefined) {
      originals[attr] = value;
    } else if (value !== original && value !== translateString(original)) {
      // 程序写入的新动态文案（如状态徽章 title）：以它为新基线，避免被旧基线回退覆盖
      originals[attr] = value;
    }
    if (lang === 'zh') {
      // 中文是源语言：只有当前值是自己翻译出的英文时才回退到基线
      const current = element.getAttribute(attr)!;
      if (current !== originals[attr] && current === translateString(originals[attr]!)) {
        setAttr(element, attr, originals[attr]!);
      }
      continue;
    }
    const translated = translateString(value);
    if (translated !== value) setAttr(element, attr, translated);
  }
}

function setAttr(element: Element, attr: string, value: string): void {
  if (element.getAttribute(attr) === value) return;
  let mine = selfAttrWrites.get(element);
  if (!mine) {
    mine = new Set();
    selfAttrWrites.set(element, mine);
  }
  mine.add(attr);
  element.setAttribute(attr, value);
}

function shouldSkip(element: Element): boolean {
  return !!element.closest(
    'code, pre, textarea, script, style, .cm-editor, .cm-content, .msg.user, .param-name, .param-desc, ' +
      '.param-group-title, .log-list, .history-head strong, .history-note, .history-meta, [data-i18n-skip]'
  );
}

function translateString(value: string): string {
  const exact = en[value];
  if (exact) return exact;
  for (const [regex, replacement] of patterns) {
    if (regex.test(value)) return value.replace(regex, replacement);
  }
  return value;
}

function updateLangToggles(): void {
  for (const element of document.querySelectorAll<HTMLElement>('[data-lang-toggle]')) {
    element.textContent = langToggleLabel();
    element.title = lang === 'zh' ? 'Switch to English' : '切换到中文';
  }
}
