/**
 * 基准 runner：用户配置好 provider/模型后，在应用内一键跑题。
 *
 * 每题走完整生成链路 chat()（含修复循环 + 形状审核），随后用人工参考答案
 * 判分（scoreCase）。跑题过程中不向生成链路注入任何题目信息——题目只在
 * 本题作为 userMessage 出现，参考答案只进判分器。
 */

import { chat, type VerifyFn } from '../ai/pipeline.js';
import { verifyScad } from '../ai/verify.js';
import type { WebModelConfig } from '../ai/providers.js';
import type { AiResponse, EditorState } from '../core/types.js';
import { logger } from '../core/logger.js';
import { BENCH_CASES, type BenchCase } from './cases.js';
import { scoreCase } from './scoring.js';

export interface BenchItemState {
  id: string;
  label: string;
  status: 'pending' | 'running' | 'pass' | 'fail';
  /** 该题验证轮数（≈生成 + 修复轮）与结论。 */
  detail: string;
}

export interface BenchReport {
  results: BenchItemState[];
  passCount: number;
  total: number;
  passRate: number;
}

const EMPTY_STATE: EditorState = {
  scadSource: '',
  paramValues: {},
  previewScreenshot: '',
  capturedAt: 0,
};

/** 包装 verify 统计本题实际验证轮数（首轮 + 修复轮）。 */
function countingVerify(
  verifyRounds: { value: number }
): VerifyFn {
  return async (source, values, specs, shapeSpec) => {
    verifyRounds.value += 1;
    return verifyScad(source, values, { screenshot: false, partSpec: specs, shapeSpec });
  };
}

/** 生成失败（解析失败等）时兜底判分：答案是"没交出来"，直接 fail。 */
function failedItem(c: BenchCase, detail: string, rounds: number): BenchItemState {
  return { id: c.id, label: `${c.id} ${c.prompt.slice(0, 18)}`, status: 'fail', detail: `${detail}（${rounds} 轮）` };
}

async function runOne(
  cfg: WebModelConfig,
  c: BenchCase
): Promise<BenchItemState> {
  const rounds = { value: 0 };
  try {
    const response: AiResponse = await chat(
      {
        userMessage: c.prompt,
        state: { ...EMPTY_STATE, capturedAt: Date.now() },
        images: [],
        history: [],
      },
      cfg,
      countingVerify(rounds)
    );
    if (!response.action || response.action.type !== 'replaceSource') {
      return failedItem(c, response.error ?? '模型未产出代码', rounds.value);
    }
    const score = await scoreCase(response.action.scad, c);
    return {
      id: c.id,
      label: c.id,
      status: score.pass ? 'pass' : 'fail',
      detail: `${rounds.value} 轮 · ${score.summary}`,
    };
  } catch (e) {
    return failedItem(c, `调用失败：${e instanceof Error ? e.message : String(e)}`, rounds.value);
  }
}

export async function runBench(
  cfg: WebModelConfig,
  onTick: (items: BenchItemState[], runningIndex: number) => void,
  signal?: AbortSignal
): Promise<BenchReport> {
  const items: BenchItemState[] = BENCH_CASES.map((c) => ({
    id: c.id,
    label: c.id,
    status: 'pending',
    detail: '',
  }));
  for (let i = 0; i < BENCH_CASES.length; i += 1) {
    if (signal?.aborted) break;
    const c = BENCH_CASES[i]!;
    items[i] = { ...items[i]!, status: 'running', detail: '生成中…' };
    onTick(items, i);
    try {
      items[i] = await runOne(cfg, c);
    } catch (e) {
      items[i] = failedItem(c, `异常：${e instanceof Error ? e.message : String(e)}`, 0);
    }
    logger.info('bench', `#${i + 1}/${BENCH_CASES.length} ${c.id} → ${items[i]!.status}`, items[i]!.detail);
    onTick(items, i);
  }
  const finished = items.filter((i) => i.status === 'pass' || i.status === 'fail');
  const passCount = items.filter((i) => i.status === 'pass').length;
  return { results: items, passCount, total: finished.length, passRate: finished.length ? passCount / finished.length : 0 };
}