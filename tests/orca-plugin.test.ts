import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function readPluginFile(name: string): string {
  return readFileSync(new URL(`../orca-plugin/${name}`, import.meta.url), 'utf8');
}

describe('Orca 插件资源（beta.9 存储与性能修复）', () => {
  it('同源 SW 给文档、Worker 与脚本补 COEP', () => {
    const sw = readPluginFile('model-lab-sw.js');
    expect(sw).toContain("headers.set('Cross-Origin-Embedder-Policy', 'credentialless')");
    expect(sw).toContain("event.request.mode === 'navigate'");
    expect(sw).toContain("dest === 'worker'");
    expect(sw).toContain("dest === 'script'");
  });

  it('插件注册 SW；应用 iframe 不再强制 credentialless，外部 iframe 仍强制', () => {
    const plugin = readPluginFile('plugin.js');
    expect(plugin).toContain('model-lab-sw.js');
    expect(plugin).toContain("if (!config.local) iframe.setAttribute('credentialless', '')");
    expect(plugin).toContain("if (!ok) entry.iframe.setAttribute('credentialless', '')");
    expect(plugin).toContain('ml-orca-external-bar');
  });

  it('安装脚本复制并校验 model-lab-sw.js', () => {
    const install = readPluginFile('install.ps1');
    expect(install).toContain('model-lab-sw.js');
    expect(install).toContain('Copy-Item $SwSrc');
  });

  it('/open 只允许外部生 3D 白名单站点', () => {
    const proxy = readPluginFile('local-proxy.mjs');
    for (const host of [
      'space.snapmaker.cn',
      '3d.hunyuan.tencent.com',
      'makerworld.com.cn',
      'hyper3d.ai',
      'www.meshy.ai',
    ]) {
      expect(proxy).toContain(`'${host}'`);
    }
    expect(proxy).toContain("req.url === '/open'");
    expect(proxy).toContain("target.protocol !== 'https:'");
  });
});
