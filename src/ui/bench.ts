/**
 * 评测基准面板（右侧抽屉）+ 后台运行浮窗。
 *
 * 运行状态在模块级（不在抽屉内）：关闭抽屉不中止评测——右上/右下角会保留
 * 一个迷你进度浮窗，点击随时回到面板；只在显式点「停止」时中止。
 * 题面与参考答案不进生成链路（不透题），详见 bench/cases.ts 文件头注释。
 */

import type { WebModelConfig } from '../ai/providers.js';
import { runBench, type BenchItemState } from '../bench/runner.js';
import { BENCH_CASES } from '../bench/cases.js';
import { button, drawer, el } from './dom.js';
import { toast } from './toast.js';

interface BenchSession {
  items: BenchItemState[];
  running: boolean;
  abort: AbortController | null;
  report: { passCount: number; total: number; passRate: number } | null;
}

let session: BenchSession | null = null;
let floatEl: HTMLElement | null = null;

function newSession(): BenchSession {
  return {
    items: BENCH_CASES.map((c) => ({ id: c.id, label: c.id, status: 'pending', detail: '' })),
    running: false,
    abort: null,
    report: null,
  };
}

function ensureSession(): BenchSession {
  if (!session) session = newSession();
  return session;
}

/** 合成进度一行（与 i18n patterns 对拍）。 */
function progressText(): string {
  const s = ensureSession();
  const done = s.items.filter((i) => i.status === 'pass' || i.status === 'fail');
  const passed = s.items.filter((i) => i.status === 'pass').length;
  const rate = done.length ? ((passed / done.length) * 100).toFixed(0) : '0';
  const base = `进度 ${done.length}/${s.items.length} · 通过 ${passed} · 通过率 ${rate}%`;
  return s.running ? `${base} · 运行中…` : base;
}

// ---------------- 浮窗 ----------------

function updateFloat(): void {
  const s = ensureSession();
  if (!floatEl) return;
  const bar = floatEl.querySelector<HTMLElement>('.bench-float-bar i');
  const txt = floatEl.querySelector<HTMLElement>('.bench-float-txt');
  const done = s.items.filter((i) => i.status === 'pass' || i.status === 'fail').length;
  if (bar) bar.style.width = `${(done / s.items.length) * 100}%`;
  if (txt) {
    txt.textContent = s.running
      ? progressText()
      : s.report
        ? `评测完成：通过 ${s.report.passCount}/${s.report.total}（${(s.report.passRate * 100).toFixed(0)}%）· 点击查看详情`
        : `评测待开始：${s.items.length} 题 · 点击打开面板`;
  }
  floatEl.classList.toggle('done', !s.running && !!s.report);
}

function ensureFloat(onOpen: () => void): void {
  if (floatEl) {
    updateFloat();
    return;
  }
  const s = ensureSession();
  const closeX = el('span', 'bench-float-x', ['×']);
  closeX.title = '关闭浮窗';
  closeX.addEventListener('click', (e) => {
    e.stopPropagation();
    removeFloat();
  });
  floatEl = el('div', `bench-float ${s.running ? '' : 'done'}`, [
    closeX,
    el('div', 'bench-float-bar', [el('i', '')]),
    el('div', 'bench-float-txt', ['']),
  ]);
  floatEl.title = '点击查看评测面板';
  floatEl.addEventListener('click', () => {
    onOpen();
  });
  document.body.appendChild(floatEl);
  updateFloat();
}

function removeFloat(): void {
  floatEl?.remove();
  floatEl = null;
}

// ---------------- 面板 ----------------

export function openBenchPanel(cfg: WebModelConfig | null): void {
  const s = ensureSession();
  const list = el('div', 'bench-list');
  const summary = el('div', 'bench-summary');
  const startButton = button('开始评测（20 题）', 'btn btn-accent', () => void run());
  const stopButton = button('停止', 'btn btn-ghost', () => {
    s.abort?.abort();
    toast('评测已停止');
  });
  stopButton.disabled = !s.running;
  startButton.disabled = s.running;

  const rows = new Map<string, HTMLElement>();

  function render(items: BenchItemState[]): void {
    for (const item of items) {
      let row = rows.get(item.id);
      if (!row) {
        row = el('div', 'bench-row', [
          el('span', 'bench-id', [item.id]),
          el('span', 'bench-detail', ['']),
        ]);
        rows.set(item.id, row);
        list.appendChild(row);
      }
      row.className = `bench-row ${item.status}`;
      const detail = row.querySelector('.bench-detail');
      if (detail) detail.textContent = item.detail;
    }
    const sNow = ensureSession();
    const done = items.filter((i) => i.status === 'pass' || i.status === 'fail');
    const passed = items.filter((i) => i.status === 'pass').length;
    summary.textContent = done.length
      ? `进度 ${done.length}/${items.length} · 通过 ${passed} · 通过率 ${((passed / done.length) * 100).toFixed(0)}%${sNow.running ? ' · 运行中…' : ''}`
      : '点击「开始评测」运行全部 20 题：每道题走完整生成链路（含自动修复与形状审核），再用人工参考答案判分。关闭面板后会在右下角浮窗继续运行。';
    summary.className = `bench-summary ${done.length ? (passed === done.length ? 'all-pass' : 'has-fail') : ''}`;
    startButton.disabled = sNow.running;
    stopButton.disabled = !sNow.running;
  }

  async function run(): Promise<void> {
    if (!cfg) {
      toast('请先在设置里配置 Provider / 模型 / API Key', 'error');
      return;
    }
    if (s.running) return;
    // 重置为新一轮（显式点开始才允许顶掉上次结果）
    session = newSession();
    const cur = ensureSession();
    cur.running = true;
    cur.abort = new AbortController();
    rows.clear();
    list.replaceChildren();
    ensureFloat(openBenchPanel.bind(null, cfg));
    render(cur.items);
    try {
      const report = await runBench(cfg, (items) => {
        cur.items = items;
        render(items);
        if (list.scrollHeight > list.clientHeight) {
          const runningRow = list.querySelector('.bench-row.running');
          runningRow?.scrollIntoView({ block: 'nearest' });
        }
        updateFloat();
      }, cur.abort.signal);
      cur.report = { passCount: report.passCount, total: report.total, passRate: report.passRate };
    } catch (e) {
      summary.textContent = `评测中断：${e instanceof Error ? e.message : String(e)}`;
    } finally {
      cur.running = false;
      render(cur.items);
      updateFloat();
    }
  }

  render(s.items);
  if (s.running) ensureFloat(openBenchPanel.bind(null, cfg));

  const body = el('div', 'drawer-body', [
    el('div', 'settings-note', [
      '这是本地评测基准：题目与参考答案只用于判分，永远不会进入 AI 生成提示（防透题）。评测使用你在设置里配置的模型，结果受模型能力、网络与配额影响。关闭本面板不会中止运行，进度显示在右下角浮窗。',
    ]),
    el('div', 'bench-actions', [startButton, stopButton]),
    summary,
    list,
  ]);

  drawer(`评测基准（${BENCH_CASES.length} 题）`, body, () => {
    // 面板关闭 ≠ 停止：运行状态在模块级保留，浮窗继续汇报进度
  }, { side: 'right', width: 620 });
}