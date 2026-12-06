/**
 * Model Lab — Snapmaker Orca 侧边栏集成插件。
 *
 * 由 install.ps1 注入到 /web/flutter_web/index.html。
 * Flutter 的标签栏是 canvas 绘制，没有 DOM 插件 API，所以这里用
 * 固定定位的 overlay 在左侧原生标签（登录后共 4 项）下方增加六个标签：
 * - AI 参数化模型：本地 /web/flutter_web/model-lab/index.html；
 * - Snapmaker Lab：https://space.snapmaker.cn/lab；
 * - Snapmaker 论坛：https://forum.snapmaker.com/；
 * - 腾讯混元 3D：腾讯混元 3D 创作工作台；
 * - MakerWorld：https://makerworld.com.cn/zh；
 * - MakerLab：https://makerworld.com.cn/zh/makerlab?from=navbar。
 * 插件标签整体下移 3 个标签高度，为官网后续新增原生标签留出槽位，避免重叠。
 *
 * 设计约束：
 * - 不修改 Flutter JS，只叠加 DOM，Orca 升级后重跑 install.ps1 即可。
 * - 不拦截 Flutter 内部导航：点击其它标签会收起原生窗口（window pointerdown）。
 * - 所有页面都通过本地代理交给原生 WebView2 helper（ModelLabNative.exe）：
 *   独立第一方 profile，登录 / localStorage 跨刷新持久，且不受 Orca 页 COEP 影响。
 * - 不再使用 iframe：credentialless iframe 是「空 cookie / 临时存储」上下文，
 *   刷新必丢登录；普通 iframe 又过不了 Orca 的 COEP。
 * - helper 不可用时显示错误卡（可重试 / 在浏览器打开），不回退 iframe。
 */
(function () {
  'use strict';

  if (window.__modelLabOrcaPlugin) return;
  window.__modelLabOrcaPlugin = true;

  var ICON_APP =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' +
    '<path d="M12 2.6 3.4 7.4v9.2L12 21.4l8.6-4.8V7.4L12 2.6Z"></path>' +
    '<path d="m3.7 7.5 8.3 4.7 8.3-4.7M12 12.2v9"></path>' +
    '<path d="M18.6 2.2v3.2M17 3.8h3.2"></path>' +
    '</svg>';

  var ICON_LAB =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' +
    '<path d="M9 3h6M10 3v5.2L4.9 17a2 2 0 0 0 1.7 3h10.8a2 2 0 0 0 1.7-3L14 8.2V3"></path>' +
    '<path d="M7.4 14h9.2"></path>' +
    '</svg>';

  var ICON_AI =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' +
    '<path d="m4 20 10-10"></path>' +
    '<path d="m14 3 1 2.2 2.2 1-2.2 1L14 9.4l-1-2.2-2.2-1 2.2-1L14 3Z"></path>' +
    '<path d="m19 12 .7 1.4 1.4.7-1.4.7L19 16.2l-.7-1.4-1.4-.7 1.4-.7L19 12Z"></path>' +
    '</svg>';

  var ICON_WORLD =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' +
    '<circle cx="12" cy="12" r="9"></circle>' +
    '<path d="M3 12h18M12 3c2.4 2.5 3.6 5.5 3.6 9s-1.2 6.5-3.6 9c-2.4-2.5-3.6-5.5-3.6-9S9.6 5.5 12 3Z"></path>' +
    '</svg>';

  var ICON_FORUM =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' +
    '<path d="M21 11.6a8.4 8.4 0 0 1-8.5 8.3 9.2 9.2 0 0 1-3.1-.6L4 21l1.5-4.1A8 8 0 0 1 3.6 11.6 8.4 8.4 0 0 1 12 3.3a8.4 8.4 0 0 1 9 8.3Z"></path>' +
    '<path d="M8.4 9.6h7.2M8.4 13.2h4.6"></path>' +
    '</svg>';

  var ICON_CUBE =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' +
    '<path d="M12 2.8 3.8 7.5v9L12 21.2l8.2-4.7v-9L12 2.8Z"></path>' +
    '<path d="m4.1 7.6 7.9 4.5 7.9-4.5M12 12.1v9"></path>' +
    '</svg>';

  var CONFIG = {
    sidebarWidth: 262, // CSS px，来自 Orca 1.8.5 截图测量（物理 327 / DPR 1.25）
    nativeTabsBottom: 359, // Orca 2.4.2 登录后 4 个原生标签底部：171 + 4 * 47
    reservedSlots: 3, // 为官网后续新增原生标签预留 3 个槽位
    tabHeight: 47,
    tabs: [
      {
        id: 'model-lab',
        label: 'AI 参数化模型',
        labelEn: 'AI Parametric Model',
        url: '/web/flutter_web/model-lab/index.html',
        local: true,
        icon: ICON_APP,
      },
      {
        id: 'snapmaker-lab',
        label: 'Snapmaker Lab',
        labelEn: 'Snapmaker Lab',
        url: 'https://space.snapmaker.cn/lab',
        local: false,
        icon: ICON_LAB,
      },
      {
        id: 'snapmaker-forum',
        label: 'Snapmaker 论坛',
        labelEn: 'Snapmaker Forum',
        url: 'https://forum.snapmaker.com/',
        local: false,
        icon: ICON_FORUM,
      },
      {
        id: 'hunyuan-3d',
        label: '腾讯混元 3D',
        labelEn: 'Tencent Hunyuan 3D',
        url: 'https://3d.hunyuan.tencent.com/studio/creation/model/high',
        local: false,
        icon: ICON_AI,
      },
      {
        id: 'makerworld',
        label: 'MakerWorld',
        labelEn: 'MakerWorld',
        url: 'https://makerworld.com.cn/zh',
        local: false,
        icon: ICON_WORLD,
      },
      {
        id: 'makerlab',
        label: 'MakerLab',
        labelEn: 'MakerLab',
        url: 'https://makerworld.com.cn/zh/makerlab?from=navbar',
        local: false,
        icon: ICON_CUBE,
      },
    ],
  };

  var TAB_TOP = CONFIG.nativeTabsBottom + CONFIG.reservedSlots * CONFIG.tabHeight;

  var pageLocale = new URLSearchParams(window.location.search).get('locale') || '';
  var english = /^en/i.test(pageLocale);
  // 本地代理地址；开发/测试时可用 window.__modelLabProxyBase 覆盖
  var PROXY_BASE = window.__modelLabProxyBase || 'http://127.0.0.1:17329';

  var container = null;
  var entries = [];
  var active = null;
  var openSeq = 0;
  var errorCard = null;

  function boot() {
    if (document.getElementById('model-lab-orca-tabs')) return true;
    if (!document.body) return false;
    // Flutter 首帧挂载后再插入，避免被 flt-glass-pane 的初始层覆盖
    if (!document.querySelector('flt-glass-pane') && !document.querySelector('flutter-view')) {
      return false;
    }
    createUi();
    // 旧版本注册过同源 Service Worker（给 iframe 补 COEP）；现在已无 iframe，顺手清理。
    unregisterLegacyServiceWorkers();
    // 页面刷新后先收起可能残留的原生 WebView2 窗口，等用户点标签再显示
    nativeHide();
    return true;
  }

  function createUi() {
    if (entries.length) return;

    var style = document.createElement('style');
    style.id = 'model-lab-orca-style';
    style.textContent = [
      '#model-lab-orca-tabs{',
      '  position:fixed;left:0;top:' + TAB_TOP + 'px;width:' + CONFIG.sidebarWidth + 'px;',
      '  max-height:calc(100vh - ' + TAB_TOP + 'px - 8px);overflow-y:auto;overflow-x:hidden;',
      '  z-index:2147483001;display:flex;flex-direction:column;',
      '}',
      '#model-lab-orca-tabs::-webkit-scrollbar{width:4px;}',
      '#model-lab-orca-tabs::-webkit-scrollbar-thumb{background:rgba(0,0,0,.18);border-radius:2px;}',
      '.ml-orca-tab{',
      '  width:100%;height:' + CONFIG.tabHeight + 'px;box-sizing:border-box;flex:0 0 auto;',
      '  border:0;border-radius:0 8px 8px 0;background:transparent;color:#35373b;',
      '  display:flex;align-items:center;gap:5px;padding:0 16px 0 42px;',
      '  font:400 13px/1 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;',
      '  cursor:pointer;text-align:left;-webkit-tap-highlight-color:transparent;transition:background .15s,color .15s,opacity .15s;',
      '}',
      '.ml-orca-tab:hover{background:#f3f6fb;}',
      '.ml-orca-tab.active{background:#e3ecf9;color:#2f5fa8;}',
      '.ml-orca-tab[aria-busy="true"]{opacity:.6;}',
      '.ml-orca-tab .ml-icon{width:18px;height:18px;display:flex;align-items:center;justify-content:center;flex:0 0 18px;opacity:.78;}',
      '.ml-orca-tab.active .ml-icon{opacity:1;}',
      '.ml-orca-tab .ml-label{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.ml-orca-error{',
      '  position:fixed;left:' + (CONFIG.sidebarWidth + 24) + 'px;right:24px;top:96px;max-width:560px;margin:0 auto;',
      '  z-index:2147483002;box-sizing:border-box;padding:14px 16px;border-radius:10px;',
      '  background:#fff;border:1px solid #e3c2c2;box-shadow:0 18px 50px rgba(0,0,0,.18);color:#3b3f46;',
      '  font:400 12px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;',
      '}',
      '.ml-orca-error h3{margin:0 0 6px;font-size:14px;line-height:1.4;color:#a3352f;}',
      '.ml-orca-error p{margin:0 0 12px;word-break:break-word;color:#5b6472;}',
      '.ml-orca-error .ml-actions{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;}',
      '.ml-orca-error button{',
      '  border:1px solid #c9d4e3;background:#fff;border-radius:6px;padding:5px 10px;',
      '  font-size:12px;color:#2f5fa8;cursor:pointer;',
      '}',
      '.ml-orca-error button:hover{background:#f5f9ff;}',
      '.ml-orca-error button.primary{background:#2f5fa8;border-color:#2f5fa8;color:#fff;}',
      '.ml-orca-error button.primary:hover{filter:brightness(1.08);}',
      '@media (max-width:700px){#model-lab-orca-tabs{display:none;}.ml-orca-error{left:16px;}}',
    ].join('');

    container = document.createElement('div');
    container.id = 'model-lab-orca-tabs';
    document.head.appendChild(style);
    document.body.appendChild(container);

    CONFIG.tabs.forEach(function (config) {
      var label = english ? config.labelEn : config.label;

      var tab = document.createElement('button');
      tab.id = 'model-lab-orca-tab-' + config.id;
      tab.className = 'ml-orca-tab';
      tab.type = 'button';
      tab.title = label + ' · ' + (config.local ? 'Model Lab' : config.url);
      tab.setAttribute('aria-label', label);
      tab.setAttribute('aria-pressed', 'false');
      tab.innerHTML =
        '<span class="ml-icon">' + config.icon + '</span><span class="ml-label">' + label + '</span>';
      container.appendChild(tab);

      var entry = { config: config, tab: tab };
      entries.push(entry);

      tab.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        if (active === entry) {
          // 再次点击当前标签：收起原生窗口，回到 Orca 自己的页面
          setActive(null);
          nativeHide();
        } else {
          openEntry(entry);
        }
      });
    });

    // 点击标签之外（例如 Flutter 的其它标签）时收起原生窗口 / 错误卡
    document.addEventListener(
      'pointerdown',
      function (event) {
        var target = event.target;
        if (container && container.contains(target)) return;
        if (errorCard && errorCard.contains(target)) return;
        if (active) {
          setActive(null);
          nativeHide();
        }
        hideError();
      },
      true
    );
  }

  /** 打开某个标签对应的页面（全部走原生 WebView2）。 */
  function openEntry(entry) {
    var seq = ++openSeq;
    hideError();
    setActive(entry);
    entry.tab.setAttribute('aria-busy', 'true');

    var isApp = !!entry.config.local;
    var url = isApp ? appEntryUrl() : entry.config.url;
    var ready = isApp ? seedNativeAppOnce() : Promise.resolve(true);

    ready
      .then(function () {
        return requestProxy('/native/open', { target: isApp ? 'app' : 'external', url: url });
      })
      .then(function (result) {
        if (seq !== openSeq) return;
        entry.tab.removeAttribute('aria-busy');
        if (!result.ok) {
          setActive(null);
          showError(entry, result.error);
        }
      });
  }

  function setActive(entry) {
    active = entry;
    entries.forEach(function (item) {
      var on = !!entry && item === entry;
      item.tab.classList.toggle('active', on);
      item.tab.setAttribute('aria-pressed', on ? 'true' : 'false');
      // 切换/失败时清掉上一次的忙碌态，避免旧标签一直灰着
      if (!on) item.tab.removeAttribute('aria-busy');
    });
  }

  /** 通过本地代理控制原生 WebView2 helper。 */
  function requestProxy(path, payload) {
    return fetch(PROXY_BASE + path, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify(payload || {}),
    })
      .then(function (response) {
        return response.text().then(function (text) {
          var data = null;
          try {
            data = text ? JSON.parse(text) : null;
          } catch (e) {
            // 非 JSON 响应按 HTTP 状态处理
          }
          return {
            ok: response.ok,
            status: response.status,
            error: (data && data.error) || (response.ok ? '' : 'HTTP ' + response.status),
          };
        });
      })
      .catch(function (error) {
        return { ok: false, status: 0, error: error && error.message ? error.message : 'proxy unreachable' };
      });
  }

  function nativeHide() {
    requestProxy('/native/hide', {});
  }

  // 固定 build tag：普通 Orca 页面刷新不换 URL，原生 App 不重载；
  // 只有插件升级（install.bat 替换 plugin.js）时才改变，顺便刷掉旧 index 缓存。
  var appBuildTag = '0.8.0-beta.14';

  function appEntryUrl() {
    var url = new URL('/web/flutter_web/model-lab/index.html', window.location.href);
    if (pageLocale) url.searchParams.set('locale', pageLocale);
    url.searchParams.set('v', appBuildTag);
    return url.href;
  }

  /** 把旧 iframe/页面里的配置、项目、历史迁移到原生 App profile（helper 只应用一次）。 */
  var seedPromise = null;
  var NATIVE_SEEDED_KEY = 'model-lab-native:app-seeded';
  function seedNativeAppOnce() {
    if (seedPromise) return seedPromise;
    seedPromise = new Promise(function (resolve) {
      try {
        if (localStorage.getItem(NATIVE_SEEDED_KEY)) {
          resolve(true);
          return;
        }
        var data = {};
        var count = 0;
        for (var i = 0; i < localStorage.length; i++) {
          var key = localStorage.key(i);
          if (!key || key.indexOf('model-lab-web:') !== 0) continue;
          if (key === 'model-lab-web:logs' || key.indexOf(':corrupt-backup') !== -1) continue;
          data[key] = localStorage.getItem(key);
          count++;
        }
        if (!count) {
          localStorage.setItem(NATIVE_SEEDED_KEY, '1');
          resolve(true);
          return;
        }
        requestProxy('/native/seed', { data: data }).then(function (result) {
          if (result.ok) {
            localStorage.setItem(NATIVE_SEEDED_KEY, '1');
            resolve(true);
            return;
          }
          // 失败后允许下次点击重试（例如代理刚启动、seed 过大）
          seedPromise = null;
          resolve(false);
        });
      } catch (e) {
        seedPromise = null;
        resolve(false);
      }
    });
    return seedPromise;
  }

  /** 拦截旧版插件注册的 model-lab Service Worker（已无 iframe，不再需要 COEP 补头）。 */
  function unregisterLegacyServiceWorkers() {
    if (!('serviceWorker' in navigator) || !navigator.serviceWorker.getRegistrations) return;
    navigator.serviceWorker
      .getRegistrations()
      .then(function (registrations) {
        registrations.forEach(function (registration) {
          var script = registration.active && registration.active.scriptURL;
          var ours =
            (script && script.indexOf('model-lab-sw.js') !== -1) ||
            (registration.scope && registration.scope.indexOf('/web/flutter_web/model-lab/') !== -1);
          if (ours) registration.unregister().catch(function () {});
        });
      })
      .catch(function () {});
  }

  // ---------------- 错误卡 ----------------

  function showError(entry, message) {
    hideError();
    var label = english ? entry.config.labelEn : entry.config.label;
    var title = english ? 'Could not open ' + label : '无法打开「' + label + '」';
    var detail = message || (english ? 'Unknown error' : '未知错误');
    var hint = english
      ? 'Make sure the WebView2 Runtime is installed and re-run install.bat. No fallback iframe is used because it would lose login state.'
      : '请确认已安装 WebView2 Runtime，并重新运行 install.bat。为避免登录丢失，不再回退 iframe。';

    var card = document.createElement('div');
    card.className = 'ml-orca-error';
    card.setAttribute('role', 'alert');

    var heading = document.createElement('h3');
    heading.textContent = title;
    var body = document.createElement('p');
    body.textContent = detail + ' · ' + hint;

    var actions = document.createElement('div');
    actions.className = 'ml-actions';

    if (!entry.config.local) {
      var openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.textContent = english ? 'Open in browser' : '在浏览器打开';
      openBtn.addEventListener('click', function () {
        openInBrowser(entry.config.url);
      });
      actions.appendChild(openBtn);
    }

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = english ? 'Close' : '关闭';
    closeBtn.addEventListener('click', function () {
      hideError();
    });
    actions.appendChild(closeBtn);

    var retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'primary';
    retryBtn.textContent = english ? 'Retry' : '重试';
    retryBtn.addEventListener('click', function () {
      openEntry(entry);
    });
    actions.appendChild(retryBtn);

    card.appendChild(heading);
    card.appendChild(body);
    card.appendChild(actions);
    document.body.appendChild(card);
    errorCard = card;
  }

  function hideError() {
    if (!errorCard) return;
    if (errorCard.parentNode) errorCard.parentNode.removeChild(errorCard);
    errorCard = null;
  }

  /**
   * 在系统浏览器打开：优先走本地代理 /open（Orca 内 window.open 不可靠），
   * 代理未安装时回退 window.open。同步 XHR 保持用户手势，便于回退弹窗。
   */
  function openInBrowser(url) {
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('POST', PROXY_BASE + '/open', false);
      xhr.setRequestHeader('Content-Type', 'text/plain;charset=UTF-8');
      xhr.send(JSON.stringify({ url: url }));
      if (xhr.status >= 200 && xhr.status < 300) return;
    } catch (e) {
      // 代理未运行：回退 window.open
    }
    try {
      window.open(url, '_blank', 'noopener');
    } catch (e) {
      console.warn('无法自动打开浏览器，请手动访问：' + url);
    }
  }

  if (!boot()) {
    var observer = new MutationObserver(function () {
      if (boot()) observer.disconnect();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    window.setTimeout(boot, 1500);
    window.setTimeout(boot, 4000);
    window.setTimeout(boot, 8000);
  }
})();
