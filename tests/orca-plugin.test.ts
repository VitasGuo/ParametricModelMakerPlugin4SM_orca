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

  it('原生 WebView2 helper、代理接口与插件调用齐全', () => {
    const native = readPluginFile('native/NativeHost.cs');
    expect(native).toContain('CreateCoreWebView2ControllerAsync');
    expect(native).toContain('native-command.json');
    expect(native).toContain('native-status.json');
    expect(native).toContain('native-seed.json');
    expect(native).toContain('appController');
    expect(native).toContain('extController');
    expect(native).toContain('DownloadStarting');

    const proxy = readPluginFile('local-proxy.mjs');
    expect(proxy).toContain("req.url === '/native/open'");
    expect(proxy).toContain("req.url === '/native/hide'");
    expect(proxy).toContain("req.url === '/native/seed'");
    expect(proxy).toContain('validateAppUrl');
    expect(proxy).toContain('ensureNativeHost');
    expect(proxy).toContain('respondWhenNativeReady');

    const plugin = readPluginFile('plugin.js');
    expect(plugin).toContain("tryNativeOpen('app'");
    expect(plugin).toContain("tryNativeOpen('external'");
    expect(plugin).toContain('seedNativeAppOnce');
    expect(plugin).toContain("postProxy('/native/seed'");
    expect(plugin).toContain('entry.nativeActive');
    // build tag 必须与 package.json 版本同步，否则升级后原生 App 可能继续用旧缓存
    const pkg = JSON.parse(
      readFileSync(new URL('../package.json', import.meta.url), 'utf8')
    ) as { version: string };
    expect(plugin).toContain(`var appBuildTag = '${pkg.version}'`);

    const install = readPluginFile('install.ps1');
    expect(install).toContain('ModelLabNative.exe');
    expect(install).toContain('Microsoft.Web.WebView2.Core.dll');

    const core = readFileSync(
      new URL('../orca-plugin/native/Microsoft.Web.WebView2.Core.dll', import.meta.url)
    );
    const loader = readFileSync(
      new URL('../orca-plugin/native/WebView2Loader.dll', import.meta.url)
    );
    expect(core.byteLength).toBeGreaterThan(100_000);
    expect(loader.byteLength).toBeGreaterThan(50_000);
  });
});
