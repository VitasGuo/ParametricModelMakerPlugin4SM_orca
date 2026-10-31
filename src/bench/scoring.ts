/**
 * 基准判分：最终生成的源码用人工参考答案（reference ShapeSpec）重新做
 * 完整验证。pass = 编译 + 结构审计 + 形状度量（RMSE / IoU / 腰位 / avoid）全过。
 *
 * 评分与生成链路使用的 shape_spec（模型自述）无关——评分只信人工参考答案，
 * 这是"不透题"的另一面：题目答案从不喂给生成过程。
 */

import { verifyScad } from '../ai/verify.js';
import type { BenchCase } from './cases.js';

export interface BenchScore {
  pass: boolean;
  /** 硬性问题（编译/结构/形状度量偏差表）。 */
  problems: string[];
  /** 摘要备注（网格/形状度量数字）。 */
  notes: string[];
  /** 人读的一句话结论。 */
  summary: string;
}

export async function scoreCase(scad: string, c: BenchCase): Promise<BenchScore> {
  const outcome = await verifyScad(scad, {}, { partSpec: [], screenshot: false, shapeSpec: c.reference });
  const summary =
    outcome.ok
      ? `通过（${outcome.summaryText || '编译成功'}; 形状度量在容差内）`
      : outcome.problems.slice(0, 2).join('；');
  return { pass: outcome.ok, problems: outcome.problems, notes: outcome.notes, summary };
}