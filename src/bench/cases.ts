/**
 * 本地评测基准题面（v0.8.0-beta.1）。
 *
 * ⚠️ 不透题约定：本文件的 prompt 与 reference 只用于评测判分，
 *   永远不得进入 system prompt / 范例库 / 决策树路由。
 */
import type { ShapeSpec } from '../core/shape-ir.js';

export interface BenchCase {
  id: string;
  category: 'landmark' | 'sculpture' | 'object';
  /** 用户向 AI 说的话（模拟真实用户输入，中文）。 */
  prompt: string;
  /** 人工编写的参考答案（判定标准），z/r 全部归一化。 */
  reference: ShapeSpec;
}

export const BENCH_CASES: BenchCase[] = [
  // ───────────────────────── landmarks（塔/碑/柱） ─────────────────────────
  {
    id: 'canton-tower',
    category: 'landmark',
    prompt:
      '帮我做一个广州塔的可3D打印模型，能竖着立在桌面上。塔身要是那种中间细、上下两头张开的曲线轮廓，别做成一层层退台的锥形塔。',
    reference: {
      subject: '广州塔',
      kind: 'tower_profile',
      height_mm: 180,
      max_radius_mm: 24,
      profile: [
        { z: 0, r: 0.7, note: '底部基座略收' },
        { z: 0.15, r: 1.0, note: '塔身最宽（约15%高）' },
        { z: 0.38, r: 0.55, note: '向上收腰中段' },
        { z: 0.6, r: 0.33, note: '最细腰（约60%高，约为最宽处1/3）' },
        { z: 0.8, r: 0.5, note: '腰以上重新张开' },
        { z: 0.92, r: 0.42, note: '顶部体块略收' },
        { z: 1, r: 0.06, note: '顶端细天线' },
      ],
      waist_at: 0.6,
      avoid: ['monotonic', 'setbacks'],
    },
  },
  {
    id: 'eiffel-tower',
    category: 'landmark',
    prompt:
      '做一座埃菲尔铁塔的3D打印模型。底部四条拱脚张开、往上带弧形渐渐收细成尖，不要做成一层层退台的阶梯塔。',
    reference: {
      subject: '埃菲尔铁塔',
      kind: 'tower_profile',
      height_mm: 200,
      max_radius_mm: 30,
      profile: [
        { z: 0, r: 1.0, note: '四脚外张最宽' },
        { z: 0.17, r: 0.55, note: '第一观景台，腿部内收' },
        { z: 0.35, r: 0.32, note: '第二观景台' },
        { z: 0.55, r: 0.2, note: '塔身继续凹弧收敛' },
        { z: 0.75, r: 0.12, note: '上段细塔身' },
        { z: 0.9, r: 0.06, note: '顶部小塔楼' },
        { z: 1, r: 0.015, note: '顶尖' },
      ],
      avoid: ['setbacks'],
    },
  },
  {
    id: 'burj-khalifa',
    category: 'landmark',
    prompt:
      '做一个哈利法塔的可打印模型：底部最宽，向上分几段逐层收窄退台，顶端是又细又长的尖塔。',
    reference: {
      subject: '哈利法塔',
      kind: 'tower_profile',
      height_mm: 220,
      max_radius_mm: 26,
      profile: [
        { z: 0, r: 1.0, note: '底部最宽' },
        { z: 0.18, r: 0.72, note: '第一次退台' },
        { z: 0.35, r: 0.52, note: '第二次退台' },
        { z: 0.5, r: 0.38, note: '第三次大退台（主体三段）' },
        { z: 0.66, r: 0.26, note: '上部楼层继续收窄' },
        { z: 0.82, r: 0.12, note: '尖塔起' },
        { z: 1, r: 0.015, note: '顶端尖塔' },
      ],
    },
  },
  {
    id: 'oriental-pearl',
    category: 'landmark',
    prompt:
      '做一个东方明珠塔的3D打印摆设：上下两个大圆球、中间是带小球的细塔身，顶部还有一根天线。',
    reference: {
      subject: '东方明珠塔',
      kind: 'tower_profile',
      height_mm: 190,
      max_radius_mm: 22,
      profile: [
        { z: 0, r: 0.18, note: '底部塔身细柱' },
        { z: 0.19, r: 1.0, note: '下球体最宽' },
        { z: 0.28, r: 0.2, note: '下球上方收窄' },
        { z: 0.48, r: 0.24, note: '塔身与装饰小珠' },
        { z: 0.58, r: 0.9, note: '上球体' },
        { z: 0.73, r: 0.14, note: '上球后收窄（太空舱）' },
        { z: 1, r: 0.03, note: '天线尖顶' },
      ],
      avoid: ['monotonic', 'setbacks'],
    },
  },
  {
    id: 'leaning-tower-pisa',
    category: 'landmark',
    prompt:
      '做一个比萨斜塔的可3D打印模型：圆塔身微微倾斜、从上到下差不多一样粗，顶部接一个小一点的钟楼。',
    reference: {
      subject: '比萨斜塔',
      kind: 'tower_profile',
      height_mm: 140,
      max_radius_mm: 16,
      profile: [
        { z: 0, r: 0.92, note: '底层基座' },
        { z: 0.12, r: 1.0, note: '塔身柱廊最宽' },
        { z: 0.5, r: 0.98, note: '塔身基本等径' },
        { z: 0.72, r: 0.95, note: '上部略收' },
        { z: 0.78, r: 0.72, note: '钟楼退台（直径变小）' },
        { z: 0.9, r: 0.66, note: '钟楼柱廊' },
        { z: 1, r: 0.5, note: '穹顶封口' },
      ],
    },
  },
  {
    id: 'washington-monument',
    category: 'landmark',
    prompt:
      '做一个华盛顿纪念碑的可打印模型：细细高高的方尖碑，塔身几乎是直筒略收，顶部收成尖的金字塔形。',
    reference: {
      subject: '华盛顿纪念碑',
      kind: 'tower_profile',
      height_mm: 180,
      max_radius_mm: 18,
      profile: [
        { z: 0, r: 1.0, note: '基座最宽' },
        { z: 0.35, r: 0.88, note: '方尖碑身轻微收窄' },
        { z: 0.7, r: 0.78, note: '塔身继续缓缓收窄' },
        { z: 0.9, r: 0.68, note: '塔身顶部（金字塔尖起点）' },
        { z: 1, r: 0.03, note: '金字塔尖顶' },
      ],
      avoid: ['setbacks'],
    },
  },
  {
    id: 'tokyo-skytree',
    category: 'landmark',
    prompt:
      '做一个东京晴空塔的3D打印模型：细长的塔身，底部外张，靠上的位置有微微外凸的观景台，再往上收细成天线。',
    reference: {
      subject: '东京晴空塔',
      kind: 'tower_profile',
      height_mm: 200,
      max_radius_mm: 18,
      profile: [
        { z: 0, r: 0.45, note: '底部' },
        { z: 0.1, r: 0.8, note: '三脚汇合处外张最宽' },
        { z: 0.3, r: 0.5, note: '收成细塔身' },
        { z: 0.5, r: 0.42, note: '塔身持续收细' },
        { z: 0.72, r: 0.48, note: '观景台处微微外凸' },
        { z: 0.88, r: 0.3, note: '观景台以上收细' },
        { z: 1, r: 0.04, note: '天线' },
      ],
      avoid: ['monotonic', 'setbacks'],
    },
  },
  {
    id: 'cn-tower',
    category: 'landmark',
    prompt:
      '做一个多伦多CN塔的可打印模型：一根很细的主塔，偏上位置有个大大的圆形观景舱，再往上接一根细天线。',
    reference: {
      subject: '多伦多CN塔',
      kind: 'tower_profile',
      height_mm: 200,
      max_radius_mm: 22,
      profile: [
        { z: 0, r: 0.5, note: '基座' },
        { z: 0.08, r: 0.55, note: '基座最宽' },
        { z: 0.4, r: 0.16, note: '细塔身（很细）' },
        { z: 0.55, r: 0.3, note: '观景舱下沿' },
        { z: 0.62, r: 1.0, note: '圆形观景舱最宽' },
        { z: 0.72, r: 0.4, note: '观景舱上收' },
        { z: 1, r: 0.05, note: '顶部天线' },
      ],
      avoid: ['monotonic', 'setbacks'],
    },
  },
  {
    id: 'big-ben',
    category: 'landmark',
    prompt:
      '用体素风格做一个大本钟塔的可3D打印模型：方方的塔楼几乎直上直下，顶部带钟楼和尖顶。',
    reference: {
      subject: '大本钟塔（伊丽莎白塔）',
      kind: 'tower_profile',
      height_mm: 160,
      max_radius_mm: 18,
      profile: [
        { z: 0, r: 0.85, note: '底部基座' },
        { z: 0.15, r: 1.0, note: '塔身最宽' },
        { z: 0.55, r: 0.95, note: '塔身基本垂直' },
        { z: 0.8, r: 0.85, note: '檐口收边' },
        { z: 0.9, r: 0.5, note: '尖塔基座' },
        { z: 1, r: 0.03, note: '尖顶' },
      ],
      avoid: ['monotonic'],
      method: 'voxel_sample',
    },
  },
  {
    id: 'beijing-cctv-tower',
    category: 'landmark',
    prompt:
      '做一个北京中央广播电视塔的可3D打印模型：底下是塔架基座、塔身向上张开，中上部有个碗碟一样的观景层最宽，再往上急收成细塔柱和天线。',
    reference: {
      subject: '北京中央广播电视塔',
      kind: 'tower_profile',
      height_mm: 200,
      max_radius_mm: 24,
      profile: [
        { z: 0, r: 0.35, note: '塔架基座（底窄）' },
        { z: 0.2, r: 0.55, note: '塔身渐粗上扩' },
        { z: 0.42, r: 0.8, note: '塔身继续外扩' },
        { z: 0.53, r: 1.0, note: '碗/碟状观景层最宽' },
        { z: 0.62, r: 0.5, note: '碗檐上方急收' },
        { z: 0.8, r: 0.3, note: '细塔柱' },
        { z: 1, r: 0.05, note: '天线尖顶' },
      ],
      avoid: ['monotonic'],
    },
  },
  {
    id: 'supertree-grove',
    category: 'landmark',
    prompt:
      '用体素风格做一棵新加坡滨海湾花园擎天大树的可3D打印模型：细高的树干，顶部向外张开的伞状树冠，树冠在最高处最宽。',
    reference: {
      subject: '新加坡擎天大树（滨海湾花园）',
      kind: 'tower_profile',
      height_mm: 200,
      max_radius_mm: 16,
      profile: [
        { z: 0, r: 0.25, note: '树基座/树干底' },
        { z: 0.3, r: 0.22, note: '树干' },
        { z: 0.7, r: 0.18, note: '树干最细（腰）' },
        { z: 0.8, r: 0.25, note: '树冠下沿、分叉开始' },
        { z: 0.88, r: 0.6, note: '树冠伞骨外张' },
        { z: 0.95, r: 0.92, note: '树冠近顶' },
        { z: 1, r: 1.0, note: '树冠顶部最宽（伞状）' },
      ],
      waist_at: 0.7,
      avoid: ['monotonic'],
      method: 'voxel_sample',
    },
  },
  {
    id: 'maya-pyramid',
    category: 'landmark',
    prompt:
      '用体素风格做一个玛雅金字塔（奇琴伊察）的可打印模型：一层层向上退台的方锥，顶部有一个小神庙。',
    reference: {
      subject: '玛雅金字塔（奇琴伊察）',
      kind: 'tower_profile',
      height_mm: 120,
      max_radius_mm: 30,
      profile: [
        { z: 0, r: 1.0, note: '底层最宽' },
        { z: 0.2, r: 0.82, note: '台阶退台' },
        { z: 0.4, r: 0.62, note: '中段台阶' },
        { z: 0.6, r: 0.42, note: '上段台阶' },
        { z: 0.8, r: 0.24, note: '接近顶部' },
        { z: 0.9, r: 0.16, note: '顶部神庙基座' },
        { z: 1, r: 0.12, note: '神庙顶（近平顶）' },
      ],
      method: 'voxel_sample',
    },
  },

  // ───────────────────────── sculptures（柱状雕塑/器形） ─────────────────────────
  {
    id: 'endless-column',
    category: 'sculpture',
    prompt:
      '做一根布朗库西无尽柱风格的可3D打印柱子：上下几乎一样粗，由重复的菱形珠节堆叠而成，不要做成越往上越尖的方尖碑。',
    reference: {
      subject: '布朗库西无尽柱',
      kind: 'tower_profile',
      height_mm: 200,
      max_radius_mm: 14,
      profile: [
        { z: 0, r: 0.8, note: '柱础' },
        { z: 0.08, r: 1.0, note: '首节珠最宽' },
        { z: 0.5, r: 0.95, note: '柱身节间（包络近等径）' },
        { z: 0.75, r: 0.9, note: '上部节间' },
        { z: 0.9, r: 0.88, note: '末节' },
        { z: 1, r: 0.8, note: '柱顶收口' },
      ],
      avoid: ['monotonic'],
    },
  },
  {
    id: 'totem-pole',
    category: 'sculpture',
    prompt:
      '用体素风格做一根图腾柱的可3D打印模型：顺着柱子从上到下堆叠几个神脸，柱身微微向上收细，顶部近似平顶。',
    reference: {
      subject: '图腾柱',
      kind: 'tower_profile',
      height_mm: 160,
      max_radius_mm: 15,
      profile: [
        { z: 0, r: 1.0, note: '底部最宽' },
        { z: 0.25, r: 0.95, note: '柱身' },
        { z: 0.5, r: 0.9, note: '微微收窄' },
        { z: 0.75, r: 0.85, note: '上部柱身' },
        { z: 0.9, r: 0.82, note: '顶部人物' },
        { z: 1, r: 0.8, note: '柱顶（近平顶）' },
      ],
      method: 'voxel_sample',
    },
  },
  {
    id: 'nordic-trophy',
    category: 'sculpture',
    prompt:
      '做一个北欧极简风格奖杯的可3D打印模型：细长的杯柄，向上外张成一个喇叭口的杯身，底部有杯座。',
    reference: {
      subject: '北欧极简奖杯',
      kind: 'tower_profile',
      height_mm: 150,
      max_radius_mm: 15,
      profile: [
        { z: 0, r: 0.7, note: '杯座最宽' },
        { z: 0.15, r: 0.3, note: '杯脚收窄' },
        { z: 0.35, r: 0.14, note: '细柄最细（腰）' },
        { z: 0.55, r: 0.22, note: '杯身底' },
        { z: 0.78, r: 0.85, note: '杯身外扩' },
        { z: 0.9, r: 0.95, note: '杯口' },
        { z: 1, r: 0.9, note: '杯口沿' },
      ],
      waist_at: 0.35,
      avoid: ['monotonic'],
    },
  },
  {
    id: 'moai',
    category: 'sculpture',
    prompt:
      '用体素风格做一个摩艾石像的可3D打印模型：大头宽肩，向下渐渐收窄、没有腿，顶部近似平头。',
    reference: {
      subject: '摩艾石像',
      kind: 'tower_profile',
      height_mm: 150,
      max_radius_mm: 16,
      profile: [
        { z: 0, r: 0.45, note: '底座/下半身窄' },
        { z: 0.25, r: 0.7, note: '躯干渐宽' },
        { z: 0.55, r: 0.95, note: '肩部' },
        { z: 0.7, r: 1.0, note: '头部最宽' },
        { z: 0.85, r: 0.95, note: '颅顶' },
        { z: 1, r: 0.7, note: '头顶略收圆（近平顶）' },
      ],
      avoid: ['monotonic'],
      method: 'voxel_sample',
    },
  },

  // ───────────────────────── objects（回转体设计器物） ─────────────────────────
  {
    id: 'tall-vase',
    category: 'object',
    prompt:
      '做一个细颈高脚花瓶的可3D打印模型：有高脚圈足，肚子鼓起来，往上收成细长的瓶颈，口沿微微外翻。',
    reference: {
      subject: '细颈高脚花瓶',
      kind: 'tower_profile',
      height_mm: 180,
      max_radius_mm: 17,
      profile: [
        { z: 0, r: 0.35, note: '圈足' },
        { z: 0.15, r: 0.6, note: '高脚外张' },
        { z: 0.35, r: 1.0, note: '腹部最宽' },
        { z: 0.5, r: 0.5, note: '肩部内收' },
        { z: 0.65, r: 0.22, note: '细颈最细（腰）' },
        { z: 0.88, r: 0.32, note: '口外翻' },
        { z: 1, r: 0.34, note: '口沿' },
      ],
      waist_at: 0.65,
      waist_tol: 0.1,
      avoid: ['monotonic'],
    },
  },
  {
    id: 'champagne-glass',
    category: 'object',
    prompt:
      '做一个香槟杯（长笛型高脚杯）的可3D打印模型：细细的杯脚，接一个细长竖直的杯身。',
    reference: {
      subject: '香槟杯（长笛高脚杯）',
      kind: 'tower_profile',
      height_mm: 180,
      max_radius_mm: 14,
      profile: [
        { z: 0, r: 0.7, note: '杯脚底' },
        { z: 0.08, r: 0.75, note: '杯脚最宽' },
        { z: 0.2, r: 0.18, note: '细杆起点' },
        { z: 0.6, r: 0.18, note: '细杆（腰段）' },
        { z: 0.72, r: 0.32, note: '杯身起' },
        { z: 1, r: 0.45, note: '细长杯口' },
      ],
      waist_at: 0.4,
      avoid: ['monotonic'],
    },
  },
  {
    id: 'bowling-pin',
    category: 'object',
    prompt:
      '用体素风格做一个保龄球瓶的可3D打印模型：底部粗、中段收成细脖子、顶部有个圆头。',
    reference: {
      subject: '保龄球瓶',
      kind: 'tower_profile',
      height_mm: 160,
      max_radius_mm: 15,
      profile: [
        { z: 0, r: 1.0, note: '瓶底最宽' },
        { z: 0.2, r: 0.9, note: '瓶身' },
        { z: 0.5, r: 0.55, note: '收腰过渡' },
        { z: 0.7, r: 0.3, note: '瓶颈最细（腰）' },
        { z: 0.82, r: 0.7, note: '瓶头最宽' },
        { z: 0.95, r: 0.4, note: '瓶头圆顶' },
        { z: 1, r: 0.15, note: '顶部' },
      ],
      waist_at: 0.7,
      avoid: ['monotonic'],
      method: 'voxel_sample',
    },
  },
  {
    id: 'table-lamp',
    category: 'object',
    prompt:
      '用体素风格做一个简约台灯的可3D打印模型：竖直的灯柱加底座，顶部灯罩明显向外张开。',
    reference: {
      subject: '简约台灯',
      kind: 'tower_profile',
      height_mm: 160,
      max_radius_mm: 17,
      profile: [
        { z: 0, r: 0.55, note: '灯座' },
        { z: 0.12, r: 0.4, note: '灯柱根部' },
        { z: 0.45, r: 0.3, note: '灯柱（腰）' },
        { z: 0.65, r: 0.34, note: '灯罩下沿' },
        { z: 0.85, r: 0.8, note: '灯罩外扩' },
        { z: 1, r: 1.0, note: '灯罩上沿' },
      ],
      waist_at: 0.45,
      avoid: ['monotonic'],
      method: 'voxel_sample',
    },
  },
];

export const BENCH_HELD_OUT_IDS: string[] = []; // 保留位：将来放 hold-out 题 id