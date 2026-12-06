import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function readPluginFile(name: string): string {
  return readFileSync(new URL(`../orca-plugin/${name}`, import.meta.url), 'utf8');
}

describe('Orca 插件资源（v1.0.9 纯原生 WebView2，5 固定 + 5 自定义 + 中英跟随）', () => {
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

  it('十个标签按 Space → Lab → 论坛 → 混元 → AI → 自定义 1~5 排列', () => {
    const plugin = readPluginFile('plugin.js');
    const fixedIds = [
      'snapmaker-space',
      'snapmaker-lab',
      'snapmaker-forum',
      'hunyuan-3d',
      'model-lab',
    ];
    let last = -1;
    for (const id of fixedIds) {
      const at = plugin.indexOf(`id: '${id}'`);
      expect(at, id).toBeGreaterThan(last);
      last = at;
    }
    // 五个自定义标签追加在固定标签之后
    expect(plugin.indexOf("id: 'custom-' + (customIndex + 1)")).toBeGreaterThan(last);
    expect(plugin).toContain('customIndex < 5');
    expect(plugin).toContain('slice(0, 5)');
    expect(plugin).toContain('custom: true');

    // Snapmaker Space 随语言切换：中文 cn 站 / 其他语言 global en 站
    expect(plugin).toContain("url: 'https://space.snapmaker.cn/'");
    expect(plugin).toContain("urlEn: 'https://space.snapmaker.com/en'");
    expect(plugin).toContain('if (config.urlEn && english) return config.urlEn;');
    expect(plugin).toContain("url: 'https://space.snapmaker.cn/lab'");
    expect(plugin).toContain("url: 'https://forum.snapmaker.com/'");
    expect(plugin).toContain('label: \'Snapmaker Space\'');
    expect(plugin).toContain('自定义 ');
    expect(plugin).toContain('model-lab-orca:custom-tabs');
    // MakerWorld / MakerLab 因法律风险移除，源码中不应再出现
    expect(plugin).not.toContain('makerworld');
    expect(plugin).not.toContain('MakerWorld');
    expect(plugin).not.toContain('MakerLab');
    // 外部 / 自定义页面统一底栏：作者、协议、仓库
    expect(plugin).toContain('model-lab-orca-footer');
    expect(plugin).toContain('开发者 ');
    expect(plugin).toContain('GPL-2.0');
    expect(plugin).toContain('https://github.com/VitasGuo/snapmaker-orca-webview-sidebar-plugin');
    expect(plugin).toContain('footerEl.classList.toggle');
    // 只在 Orca 主页显示标签；设备 / 准备 / 预览 / 项目页隐藏
    expect(plugin).toContain('function isHomeRoute()');
    expect(plugin).toContain('installRouteWatcher');
    expect(plugin).toContain('updateRouteVisibility');
    expect(plugin).toContain("container.style.display = home ? '' : 'none'");
    expect(plugin).toContain('设备 / 准备 / 预览 / 项目页隐藏');
    // Orca 内部切页不一定改 URL / 派发 pointerdown，补 focus + keydown 兜底
    expect(plugin).toContain('suppressFocusHideUntil');
    expect(plugin).toContain('document.hasFocus()');
    expect(plugin).toContain("'keydown'");
    // 页面判定不再靠定时轮询
    expect(plugin).not.toContain('setInterval(updateRouteVisibility');
    expect(plugin).not.toContain('installNativeStateWatcher');
    // 预留槽位与标签高度不变；行高 1.4 避免中文字形底部被 overflow:hidden 裁切
    expect(plugin).toContain('reservedSlots: 3');
    expect(plugin).toContain('tabHeight: 47');
    expect(plugin).toContain('font:400 13px/1.4');
    expect(plugin).toContain('.ml-orca-tab .ml-label{line-height:1.4;');
  });

  it('语言跟随 Orca：中文偏好中文，其他语言一律英文', () => {
    const plugin = readPluginFile('plugin.js');
    expect(plugin).toContain("fetch(PROXY_BASE + '/orca/locale'");
    expect(plugin).toContain('isChineseLocale');
    expect(plugin).toContain('applyLocale');
    expect(plugin).toContain("url.searchParams.set('locale', orcaLocale)");
    const i18n = readFileSync(new URL('../src/i18n.ts', import.meta.url), 'utf8');
    expect(i18n).toContain("if (query) return /^zh/i.test(query) ? 'zh' : 'en';");
    // AI 参数化模型页底栏与插件底栏保持同一项目定义
    const appUi = readFileSync(new URL('../src/ui/app.ts', import.meta.url), 'utf8');
    expect(appUi).toContain('WebView 侧栏集成插件 v${APP_VERSION}');
    expect(i18n).toContain('WebView 侧栏集成插件 v(.+)$');
  });

  it('安装 / 卸载文案与项目定义同步', () => {
    const install = readPluginFile('install.ps1');
    const uninstall = readPluginFile('uninstall.ps1');
    const common = readPluginFile('install-common.psm1');
    const plugin = readPluginFile('plugin.js');

    const rootInstall = readFileSync(new URL('../install.bat', import.meta.url), 'utf8');
    const rootUninstall = readFileSync(new URL('../uninstall.bat', import.meta.url), 'utf8');

    expect(readPluginFile('install.bat')).toContain('Snapmaker Orca WebView Sidebar Plugin - Install');
    expect(readPluginFile('uninstall.bat')).toContain('Snapmaker Orca WebView Sidebar Plugin - Uninstall');
    // 一级目录入口：用户下载后直接可见
    expect(rootInstall).toContain('orca-plugin\\install.ps1');
    expect(rootUninstall).toContain('orca-plugin\\uninstall.ps1');
    // cmd.exe 必须使用 CRLF，否则 >nul / title 会被拆成错误命令
    for (const text of [
      rootInstall,
      rootUninstall,
      readPluginFile('install.bat'),
      readPluginFile('uninstall.bat'),
    ]) {
      expect(text.replace(/\r\n/g, '')).not.toContain('\n');
    }
    expect(install).toContain('Snapmaker Orca WebView 侧栏集成插件 - 安装');
    expect(install).not.toContain('AI 参数化模型 - Snapmaker Orca 插件安装');
    expect(uninstall).toContain('Snapmaker Orca WebView 侧栏集成插件 - 卸载');
    expect(uninstall).not.toContain('卸载「AI 参数化模型」');
    expect(common).toContain('Snapmaker Orca WebView Sidebar Proxy.lnk');
    expect(common).toContain('Snapmaker Orca WebView sidebar local proxy');
    // 旧快捷方式仍要清理
    expect(common).toContain('Parametric Model Maker Proxy.lnk');
    expect(plugin).toContain('Snapmaker Orca WebView 侧栏集成插件 — 左侧标签脚本');
    expect(plugin).not.toContain('Model Lab —');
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
      'space.snapmaker.com',
      'space.snapmaker.cn',
      'forum.snapmaker.com',
      '3d.hunyuan.tencent.com',
      'github.com',
    ]) {
      expect(proxy).toContain(`'${host}'`);
    }
    // 已移除站点的白名单条目不再保留
    expect(proxy).not.toContain('makerworld.com.cn');
    expect(proxy).not.toContain('hyper3d.ai');
    expect(proxy).not.toContain('www.meshy.ai');
    expect(proxy).toContain("req.url === '/open'");
    expect(proxy).toContain("req.url === '/native/open'");
    expect(proxy).toContain("req.url === '/native/hide'");
    expect(proxy).toContain("req.url === '/native/seed'");
    expect(proxy).toContain("req.url === '/orca/locale'");
    expect(proxy).toContain('readOrcaLocale');
    expect(proxy).toContain('validateAppUrl');
    expect(proxy).toContain('validateCustomUrl');
    expect(proxy).toContain("payload.target === 'custom'");
    expect(proxy).toContain('ensureNativeHost');
    expect(proxy).toContain('respondWhenNativeReady');
    expect(proxy).toContain('Snapmaker Orca WebView proxy listening');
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
    // 顶栏对齐 68 CSS px；外部 controller 底部让出 24 CSS px 统一底栏
    expect(native).toContain('const double TopChromeCss = 68.0');
    expect(native).toContain('const double FooterCss = 24.0');
    expect(native).toContain('CalcBounds(bool reserveFooter)');
    // Orca 是 Flutter canvas：用 WinEvent 焦点事件跟随 Orca 标签切换，不轮询
    expect(native).toContain('SetWinEventHook');
    expect(native).toContain('EVENT_OBJECT_FOCUS');
    expect(native).toContain('OnFocusChanged');
    expect(native).toContain('pendingHideAt');
    expect(native).toContain('GetForegroundWindow');
    expect(native).toContain('SetFocus');
    expect(native).toContain('MoveFocus');
    expect(native).toContain('hide: focus returned to orca ui');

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
