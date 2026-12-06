import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function readPluginFile(name: string): string {
  return readFileSync(new URL(`../orca-plugin/${name}`, import.meta.url), 'utf8');
}

describe('Orca 插件资源（beta.14 纯原生 WebView2，六标签）', () => {
  it('插件不再创建 iframe / 不再注册 Service Worker', () => {
    const plugin = readPluginFile('plugin.js');
    expect(plugin).not.toContain("createElement('iframe')");
    expect(plugin).not.toContain("setAttribute('credentialless'");
    expect(plugin).not.toContain('ml-orca-panel');
    expect(plugin).not.toContain('ml-orca-external-bar');
    expect(plugin).not.toContain('ml-orca-frame');
    expect(plugin).not.toContain('.register(');
    // 旧 SW 文件已删除，安装目录里也会清理
    expect(existsSync(new URL('../orca-plugin/model-lab-sw.js', import.meta.url))).toBe(false);
  });

  it('六个标签齐全，MakerWorld / MakerLab / Snapmaker 论坛地址正确', () => {
    const plugin = readPluginFile('plugin.js');
    for (const id of [
      'model-lab',
      'snapmaker-lab',
      'snapmaker-forum',
      'hunyuan-3d',
      'makerworld',
      'makerlab',
    ]) {
      expect(plugin).toContain(`id: '${id}'`);
    }
    expect(plugin).toContain("url: 'https://makerworld.com.cn/zh'");
    expect(plugin).toContain("url: 'https://makerworld.com.cn/zh/makerlab?from=navbar'");
    expect(plugin).toContain("url: 'https://forum.snapmaker.com/'");
    expect(plugin).toContain('MakerWorld');
    expect(plugin).toContain('MakerLab');
    expect(plugin).toContain('Snapmaker 论坛');
    // 预留槽位与标签高度不变
    expect(plugin).toContain('reservedSlots: 3');
    expect(plugin).toContain('tabHeight: 47');
  });

  it('所有标签只走原生 WebView2，失败时显示错误卡而不是回退 iframe', () => {
    const plugin = readPluginFile('plugin.js');
    expect(plugin).toContain("requestProxy('/native/open'");
    expect(plugin).toContain("'/native/hide'");
    expect(plugin).toContain('seedNativeAppOnce');
    expect(plugin).toContain("requestProxy('/native/seed'");
    expect(plugin).toContain('ml-orca-error');
    expect(plugin).toContain('不再回退 iframe');
    expect(plugin).toContain('openInBrowser');

    // build tag 必须与 package.json 版本同步，否则升级后原生 App 可能继续用旧缓存
    const pkg = JSON.parse(
      readFileSync(new URL('../package.json', import.meta.url), 'utf8')
    ) as { version: string; name: string; repository: { url: string } };
    expect(plugin).toContain(`var appBuildTag = '${pkg.version}'`);
    expect(pkg.name).toBe('snapmaker-orca-webview-sidebar-plugin');
    expect(pkg.repository.url).toContain('snapmaker-orca-webview-sidebar-plugin');
  });

  it('安装脚本不再复制 model-lab-sw.js，并清理旧文件', () => {
    const install = readPluginFile('install.ps1');
    expect(install).not.toContain('$SwSrc');
    expect(install).not.toContain('Copy-Item $SwSrc');
    expect(install).toContain("$OldSw = Join-Path $Dest 'model-lab-sw.js'");
    expect(install).toContain('Remove-Item $OldSw -Force');
    expect(install).toContain('ModelLabNative.exe');
    expect(install).toContain('Microsoft.Web.WebView2.Core.dll');
  });

  it('/open 只允许白名单站点，代理提供原生 helper 接口', () => {
    const proxy = readPluginFile('local-proxy.mjs');
    for (const host of [
      'space.snapmaker.cn',
      'forum.snapmaker.com',
      '3d.hunyuan.tencent.com',
      'makerworld.com.cn',
      'hyper3d.ai',
      'www.meshy.ai',
    ]) {
      expect(proxy).toContain(`'${host}'`);
    }
    expect(proxy).toContain("req.url === '/open'");
    expect(proxy).toContain("req.url === '/native/open'");
    expect(proxy).toContain("req.url === '/native/hide'");
    expect(proxy).toContain("req.url === '/native/seed'");
    expect(proxy).toContain('validateAppUrl');
    expect(proxy).toContain('ensureNativeHost');
    expect(proxy).toContain('respondWhenNativeReady');
  });

  it('原生 WebView2 helper 具备双 controller、seed 与下载转发', () => {
    const native = readPluginFile('native/NativeHost.cs');
    expect(native).toContain('CreateCoreWebView2ControllerAsync');
    expect(native).toContain('native-command.json');
    expect(native).toContain('native-status.json');
    expect(native).toContain('native-seed.json');
    expect(native).toContain('appController');
    expect(native).toContain('extController');
    expect(native).toContain('DownloadStarting');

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
