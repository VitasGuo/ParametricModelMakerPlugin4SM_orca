/**
 * 外部 AI 生 3D 工具页：把第三方的「文字 / 图片 → 3D」网页以标签页形式接入工作台。
 *
 * 嵌入策略见 core/external-tools.ts 与 traps.md #49/#52。补充两点：
 * - 外部 iframe 在 Orca 内必须 credentialless，否则被 COEP 拦截；该上下文是
 *   空 cookie / 临时存储，登录无法跨刷新保存，因此统一提供「在浏览器中打开」。
 * - 只保留当前工具的 iframe，离开页面时释放：这些站点多为 WebGL 重应用，
 *   同时挂载会白占内存和 GPU。
 */

import { EXTERNAL_TOOLS, type ExternalTool } from '../core/external-tools.js';
import { logger } from '../core/logger.js';
import { button, clear, el } from './dom.js';
import { toast } from './toast.js';

/**
 * 在系统浏览器里打开：优先走本地代理 /open（Orca 内 window.open 不可靠，
 * 且系统浏览器能保留登录 Cookie），代理未运行时回退 window.open。
 */
export function openExternalUrl(url: string): void {
  try {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', 'http://127.0.0.1:17329/open', false);
    xhr.setRequestHeader('Content-Type', 'text/plain;charset=UTF-8');
    xhr.send(JSON.stringify({ url }));
    if (xhr.status >= 200 && xhr.status < 300) return;
  } catch {
    // 本地代理未安装 / 未运行：回退到 window.open
  }
  const win = window.open(url, '_blank', 'noopener,noreferrer');
  if (win) return;
  // 弹窗被拦截时退化为一次带用户手势的锚点点击
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

async function copyLink(url: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(url);
    toast('链接已复制');
  } catch {
    toast('复制失败', 'error');
  }
}

export class ExternalToolsPane {
  /** 根节点由 App 放入中心区域，显隐由 show / hide 控制。 */
  readonly root: HTMLElement;

  private readonly tabsEl: HTMLElement;
  private readonly stageEl: HTMLElement;
  private readonly onBack: () => void;
  private activeId: string;

  constructor(onBack: () => void) {
    this.onBack = onBack;
    const first = EXTERNAL_TOOLS[0];
    if (!first) throw new Error('外部工具列表为空');
    this.activeId = first.id;

    this.tabsEl = el('div', 'external-tabs');
    this.stageEl = el('div', 'external-stage');
    this.root = el('div', 'external-pane hidden', [
      el('div', 'external-head', [
        el('span', 'external-title', ['外部 AI 生 3D 工具']),
        el('div', 'external-actions', [
          button('刷新', 'btn btn-sm btn-ghost', () => this.refresh()),
          button('全屏', 'btn btn-sm btn-ghost', () => void this.toggleFullscreen()),
          button('在浏览器中打开', 'btn btn-sm', () => this.openActiveExternally()),
          button('返回建模', 'btn btn-sm btn-ghost', () => this.onBack()),
        ]),
      ]),
      el('div', 'external-tabbar', [
        this.tabsEl,
        el('span', 'external-cookie-hint', [
          '第三方页面 · 内嵌登录不会跨刷新保存，需要持久登录请用「在浏览器中打开」',
        ]),
      ]),
      this.stageEl,
    ]);

    this.renderTabs();
  }

  show(): void {
    this.root.classList.remove('hidden');
    if (!this.stageEl.firstElementChild) this.activate(this.activeId);
  }

  hide(): void {
    this.root.classList.add('hidden');
    // 离开外部工具页时释放当前 iframe，避免 WebGL 页面在后台继续占用 GPU/内存
    clear(this.stageEl);
  }

  private activate(toolId: string): void {
    const tool = EXTERNAL_TOOLS.find((item) => item.id === toolId);
    if (!tool) return;
    this.activeId = tool.id;
    for (const child of Array.from(this.tabsEl.children)) {
      child.classList.toggle('active', (child as HTMLElement).dataset.toolId === tool.id);
    }
    this.renderStage(tool);
    logger.info('external', '切换外部工具', tool.name);
  }

  private renderTabs(): void {
    clear(this.tabsEl);
    for (const tool of EXTERNAL_TOOLS) {
      const tab = button(tool.name, 'external-tab', () => this.activate(tool.id));
      tab.dataset.toolId = tool.id;
      tab.title = tool.url;
      tab.classList.toggle('active', tool.id === this.activeId);
      this.tabsEl.appendChild(tab);
    }
  }

  private renderStage(tool: ExternalTool): void {
    clear(this.stageEl);
    if (tool.embed === 'no') {
      this.stageEl.appendChild(this.blockedCard(tool));
      return;
    }

    const frame = el('iframe', 'external-frame');
    frame.title = tool.name;
    frame.loading = 'lazy';
    frame.setAttribute('allow', 'clipboard-write; fullscreen; autoplay');
    frame.setAttribute('referrerpolicy', 'no-referrer');
    // Orca 嵌入场景需要 credentialless 才能通过 COEP；独立网页保留 Cookie 登录态
    if (window.self !== window.top) frame.setAttribute('credentialless', '');
    frame.src = tool.url;

    const wrap = el('div', 'external-frame-wrap', [frame]);
    if (tool.embed === 'unknown' && tool.note) {
      wrap.appendChild(el('div', 'external-float-note', [tool.note]));
    }
    this.stageEl.appendChild(wrap);
  }

  private blockedCard(tool: ExternalTool): HTMLElement {
    return el('div', 'external-blocked', [
      el('div', 'external-card', [
        el('h2', '', [tool.name]),
        el('p', '', [tool.tagline]),
        el('p', 'external-card-reason', [tool.note ?? '该站点禁止被内嵌。']),
        el('div', 'external-card-actions', [
          button('在浏览器中打开', 'btn btn-accent', () => openExternalUrl(tool.url)),
          button('复制链接', 'btn btn-ghost', () => void copyLink(tool.url)),
        ]),
      ]),
    ]);
  }

  private refresh(): void {
    const tool = EXTERNAL_TOOLS.find((item) => item.id === this.activeId);
    if (!tool) return;
    logger.info('external', '刷新外部工具', tool.name);
    this.renderStage(tool);
  }

  private openActiveExternally(): void {
    const tool = EXTERNAL_TOOLS.find((item) => item.id === this.activeId);
    if (!tool) return;
    logger.info('external', '浏览器打开外部工具', tool.name);
    openExternalUrl(tool.url);
  }

  private async toggleFullscreen(): Promise<void> {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await this.root.requestFullscreen();
      }
    } catch {
      toast('当前环境不支持全屏', 'error');
    }
  }
}
