/**
 * 用真实 OpenSCAD WASM 引擎验证 AI 生成的源码。
 *
 * 和插件的 scad-eval 近似求值不同：这里以编译 exit code、空模型检测、
 * 网格 bbox/体积为准，并用离屏三视图截图供支持图片输入的主模型审核。
 */

import { compile } from '../engine/compiler.js';
import type { CompileResult, MeshSummary, ParamValues } from '../engine/types.js';
import { analyzeMesh } from '../engine/mesh-structure.js';
import { compareToSpec, formatShapeCompare, measureProfile } from '../engine/mesh-profile.js';
import {
  parseProfileConstant,
  profilePairRmse,
  validateShapeSpec,
  type ProfilePoint,
  type ShapeSpec,
} from '../core/shape-ir.js';
import {
  describeSpecReport,
  measurePartSpecs,
  type PartCheck,
  type SpecReport,
} from '../core/part-spec.js';
import { getCjkFont } from '../storage/fonts.js';
import { renderContactSheet } from '../viewer/headless.js';

export interface VerifyOutcome {
  /** 编译成功且非空。 */
  ok: boolean;
  empty: boolean;
  summary?: MeshSummary;
  /** 硬性问题（会触发重抽）。 */
  problems: string[];
  /** 供 UI/AI 参考的警告与摘要。 */
  notes: string[];
  /** ISO/FRONT/TOP 三视图拼图（dataURL，失败为空串）。 */
  screenshot: string;
  /** 网格摘要文本，用于重抽上下文。 */
  summaryText: string;
  /** part_spec 的特征级尺寸核验报告（无声明或未编译成功时不存在）。 */
  specReport?: SpecReport;
}

export async function verifyScad(
  source: string,
  values: ParamValues,
  options: {
    timeoutMs?: number;
    screenshot?: boolean;
    partSpec?: PartCheck[];
    shapeSpec?: ShapeSpec;
  } = {}
): Promise<VerifyOutcome> {
  const font = getCjkFont();
  const result = await compile({
    source,
    defines: values,
    format: 'stl',
    timeoutMs: options.timeoutMs ?? 20_000,
    fonts: font ? [{ name: font.name, data: font.data }] : undefined,
  });

  return outcomeFromCompile(result, options.screenshot !== false, options.partSpec ?? [], source, options.shapeSpec);
}

export function outcomeFromCompile(
  result: CompileResult,
  withScreenshot: boolean,
  partSpec: PartCheck[] = [],
  source = '',
  shapeSpec?: ShapeSpec
): VerifyOutcome {
  const problems: string[] = [];
  const notes: string[] = [];
  const summaryText = result.summary ? formatSummary(result.summary) : '';

  for (const message of result.messages) {
    if (message.level === 'error') {
      problems.push(`[编译] ${message.line ? `第 ${message.line} 行：` : ''}${cleanMessage(message.text)}`);
    } else if (message.level === 'warn') {
      notes.push(`[警告] ${cleanMessage(message.text)}`);
    }
  }

  if (!result.ok) {
    if (result.empty && problems.length === 0) problems.push('[几何] 模型为空：编译没有产生任何几何体');
    if (!result.empty && problems.length === 0) problems.push('[编译] 编译失败（exit != 0）');
  }

  if (result.summary) {
    const [x = 0, y = 0, z = 0] = result.summary.size;
    const maxDim = Math.max(x, y, z);
    const minDim = Math.min(x, y, z);
    if (maxDim > 2000) problems.push(`[几何] 尺寸异常：最大边 ${maxDim.toFixed(1)}mm > 2000mm`);
    if (minDim > 0 && minDim < 0.5) problems.push(`[几何] 尺寸异常：最小边 ${minDim.toFixed(2)}mm < 0.5mm`);
    if (result.summary.volumeMm3 <= 0.001) problems.push('[几何] 体积为 0：模型可能是退化面片');
  }

  // 网格结构审计（traps #21）：编译成功不代表结构正确——
  // 破面（非流形）、埋床/悬空、未声明的多实体都会被拦下，带实测值回灌给模型修复
  let structure: { openEdges: number; components: number; minZ: number } | null = null;
  if (result.ok && !result.empty && result.format === 'stl' && result.output) {
    try {
      structure = analyzeMesh(result.output);
    } catch {
      structure = null; // STL 解析失败按无审计处理，问题由编译结果兜底
    }
  }
  if (structure) {
    if (structure.openEdges > 0) {
      problems.push(
        `[结构] 网格有 ${structure.openEdges} 条开放边（破面/自交/共面贴死），切片会出错：` +
          '避免布尔件只在尖角/棱边/平面上相切，重叠至少 0.2mm'
      );
    }
    if (structure.minZ < -0.1) {
      problems.push(`[结构] 模型最低点 ${structure.minZ.toFixed(2)}mm 低于热床，埋入床面：请整体抬升或裁掉床面以下部分`);
    } else if (structure.minZ > 0.2) {
      problems.push(`[结构] 模型最低点 ${structure.minZ.toFixed(2)}mm 悬空：至少一个足部/底面要落在 z=0 热床上`);
    }
    const declaresParts = partSpec.some((s) => s.kind === 'parts');
    if (structure.components > 1 && !declaresParts) {
      problems.push(
        `[结构] 网格由 ${structure.components} 个互不相连的实体组成：` +
          '多件装配必须分列摆开、件与件留 ≥0.5mm 间隙，并在 part_spec 声明 parts 检查'
      );
    }
  }

  if (summaryText) notes.push(`[网格] ${summaryText}`);

  // 特征级尺寸核验：AI 声明的 part_spec 对真实网格做射线实测
  let specReport: SpecReport | undefined;
  if (result.ok && !result.empty && result.output && partSpec.length > 0) {
    try {
      specReport = measurePartSpecs(result.output, partSpec);
    } catch {
      specReport = undefined;
    }
  }
  let specText = '';
  if (specReport) {
    notes.push(describeSpecReport(specReport));
    for (const failure of specReport.failures) problems.push(`[尺寸核验] ${failure}`);
    specText = [describeSpecReport(specReport), ...specReport.failures].join('\n');
  }

  // 形状契约（调研 8.2）：shape_spec = 可测量的"像不像"定义。
  // ①规格本身 schema 校验；②计划-代码一致性（PROFILE 常量逐点比对）；
  // ③真实网格实测剖面 vs 规格（归一化 RMSE / 侧影 IoU / 腰位 / avoid 签名）。
  if (shapeSpec) {
    const specProblems = validateShapeSpec(shapeSpec);
    if (specProblems.length > 0) {
      problems.push(`[规格] shape_spec 非法：${specProblems.slice(0, 3).join('；')}`);
    } else {
      const codeProfileRaw = parseProfileConstant(source);
      if (source.trim() && !codeProfileRaw) {
        problems.push('[计划] 源码缺少 PROFILE 常量：轮廓必须以 PROFILE = [[z, r], ...]（归一化）常量落地，禁止只写在注释里');
      }
      if (codeProfileRaw) {
        const codeProfile: ProfilePoint[] = codeProfileRaw.map(([z, r]) => ({ z, r }));
        const rmse = profilePairRmse(shapeSpec.profile, codeProfile);
        if (rmse > 0.08) {
          problems.push(
            `[计划] 代码 PROFILE 与 shape_spec 漂移（RMSE ${rmse.toFixed(3)} > 0.08）：先改正规格数值，再同步代码常量，两边必须一致`
          );
        }
      }
      if (result.ok && !result.empty && result.format === 'stl' && result.output) {
        try {
          const meas = measureProfile(result.output);
          const cmp = compareToSpec(meas, shapeSpec);
          notes.push(`[形状] ${formatShapeCompare(meas, cmp)}`);
          for (const issue of cmp.issues) problems.push(issue);
        } catch {
          // 形状测量失败不阻断主验证（编译/结构才是硬门）
        }
      }
    }
  }

  const screenshot =
    withScreenshot && result.ok && result.output ? renderContactSheet(result.output) : '';

  return {
    ok: result.ok && problems.length === 0,
    empty: result.empty,
    summary: result.summary,
    problems,
    notes,
    screenshot,
    summaryText: specText ? `${summaryText}\n${specText}`.trim() : summaryText,
    ...(specReport ? { specReport } : {}),
  };
}

export function formatSummary(summary: MeshSummary): string {
  const [x = 0, y = 0, z = 0] = summary.size;
  return [
    `三角形 ${summary.triangles} 个`,
    `尺寸 ${x.toFixed(1)} × ${y.toFixed(1)} × ${z.toFixed(1)} mm`,
    `体积 ${(summary.volumeMm3 / 1000).toFixed(2)} cm³`,
    `包围盒 X[${summary.bbox.min[0].toFixed(1)}, ${summary.bbox.max[0].toFixed(1)}] ` +
      `Y[${summary.bbox.min[1].toFixed(1)}, ${summary.bbox.max[1].toFixed(1)}] ` +
      `Z[${summary.bbox.min[2].toFixed(1)}, ${summary.bbox.max[2].toFixed(1)}]`,
  ].join('；');
}

/** 去掉 OpenSCAD stderr 前缀，保留可读内容。 */
export function cleanMessage(text: string): string {
  return text
    .replace(/^ERROR:\s*/i, '')
    .replace(/^WARNING:\s*/i, '')
    .replace(/^ERR\s*/i, '')
    .trim();
}
