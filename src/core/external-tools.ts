/**
 * 外部「文字 / 图片 → 3D」工具清单。
 *
 * embed 来自实测响应头（见 traps.md #49）：
 * - yes：无 X-Frame-Options / CSP frame-ancestors，可直接 iframe；
 * - no：明确禁止嵌入（MakerWorld：X-Frame-Options: SAMEORIGIN + Cloudflare 校验）；
 * - unknown：当前网络不可达、无法确认，界面尝试内嵌并保留浏览器打开入口。
 *
 * 本模块保持纯数据，方便单测与后续增删工具。
 */

export type ExternalToolEmbed = 'yes' | 'no' | 'unknown';

export interface ExternalTool {
  id: string;
  /** 中文名（英文界面由 i18n 词典翻译）。 */
  name: string;
  url: string;
  /** 一句话用途说明。 */
  tagline: string;
  embed: ExternalToolEmbed;
  /** 不可嵌入的原因或网络提示（可选）。 */
  note?: string;
}

export const EXTERNAL_TOOLS: ExternalTool[] = [
  {
    id: 'hunyuan',
    name: '腾讯混元 3D',
    url: 'https://3d.hunyuan.tencent.com/studio/creation/model/high',
    tagline: '文生 3D / 图生 3D · 腾讯混元 3D 创作工作台',
    embed: 'yes',
  },
  {
    id: 'makerworld',
    name: 'MakerWorld MakerLab',
    url: 'https://makerworld.com.cn/zh/makerlab?from=navbar',
    tagline: '文字 / 图片生成 3D 模型 · 拓竹 MakerWorld 创作实验室',
    embed: 'no',
    note: '该站点禁止被内嵌（X-Frame-Options: SAMEORIGIN + Cloudflare 校验），请用浏览器打开。',
  },
  {
    id: 'hyper3d',
    name: 'Hyper3D Rodin',
    url: 'https://hyper3d.ai/workspace',
    tagline: '文字 / 图片生成高精度 3D 模型 · Hyper3D 工作台',
    embed: 'yes',
  },
  {
    id: 'meshy',
    name: 'Meshy',
    url: 'https://www.meshy.ai/',
    tagline: '文字 / 图片生成 3D 模型 · Meshy 工作台',
    embed: 'unknown',
    note: '该站点在部分网络下不可达，或不允许内嵌；若页面空白请用「在浏览器中打开」。',
  },
];
