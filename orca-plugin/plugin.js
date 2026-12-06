/**
 * Model Lab — Snapmaker Orca 侧边栏集成插件。
 *
 * 由 install.ps1 注入到 /web/flutter_web/index.html。
 * Flutter 的标签栏是 canvas 绘制，没有 DOM 插件 API，所以这里用
 * 固定定位的 overlay 在左侧原生标签（登录后共 4 项）下方增加三个标签：
 * - AI 参数化模型：同源 iframe 加载 /web/flutter_web/model-lab/；
 * - Snapmaker Lab：外部 iframe 加载 https://space.snapmaker.cn/lab；
 * - 腾讯混元 3D：外部 iframe 加载腾讯混元 3D 创作工作台。
 * 插件标签整体下移 3 个标签高度，为官网后续新增原生标签留出槽位，避免重叠。
 *
 * 设计约束：
 * - 不修改 Flutter JS，只叠加 DOM，Orca 升级后重跑 install.ps1 即可。
 * - 不拦截 Flutter 内部导航：点击其它标签会关闭面板（window pointerdown）。
 * - iframe 懒加载：首次点击才请求页面 / WASM。
 * - 应用 iframe 通过同源 Service Worker 补 COEP，不使用 credentialless：
 *   credentialless 在 Chromium 中是「空 cookie / 临时存储」上下文，
 *   localStorage 刷新即丢（API Key、项目、历史都会没）。
 * - 外部 iframe 仍必须 credentialless（无法修改第三方响应头），登录只在
 *   本次 Orca 会话有效；面板顶部提供「在浏览器打开」用于持久登录。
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
        id: 'hunyuan-3d',
        label: '腾讯混元 3D',
        labelEn: 'Tencent Hunyuan 3D',
        url: 'https://3d.hunyuan.tencent.com/studio/creation/model/high',
        local: false,
        icon: ICON_AI,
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
  var appSwReady = null;

  function boot() {
    if (document.getElementById('model-lab-orca-tabs')) return true;
    if (!document.body) return false;
    // Flutter 首帧挂载后再插入，避免被 flt-glass-pane 的初始层覆盖
    if (!document.querySelector('flt-glass-pane') && !document.querySelector('flutter-view')) {
      return false;
    }
    createUi();
    registerAppServiceWorker();
    // 页面刷新后先收起可能残留的原生 WebView2 窗口，等用户点外部标签再显示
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
      '  z-index:2147483001;display:flex;flex-direction:column;',
      '}',
      '.ml-orca-tab{',
      '  width:100%;height:' + CONFIG.tabHeight + 'px;box-sizing:border-box;',
      '  border:0;border-radius:0 8px 8px 0;background:transparent;color:#35373b;',
      '  display:flex;align-items:center;gap:5px;padding:0 16px 0 42px;',
      '  font:400 13px/1 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;',
      '  cursor:pointer;text-align:left;-webkit-tap-highlight-color:transparent;transition:background .15s,color .15s;',
      '}',
      '.ml-orca-tab:hover{background:#f3f6fb;}',
      '.ml-orca-tab.active{background:#e3ecf9;color:#2f5fa8;}',
      '.ml-orca-tab .ml-icon{width:18px;height:18px;display:flex;align-items:center;justify-content:center;flex:0 0 18px;opacity:.78;}',
      '.ml-orca-tab.active .ml-icon{opacity:1;}',
      '.ml-orca-tab .ml-label{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.ml-orca-panel{',
      '  position:fixed;left:' + CONFIG.sidebarWidth + 'px;top:0;right:0;bottom:0;z-index:2147483000;',
      '  display:none;background:#f5f6f8;border-left:1px solid rgba(0,0,0,.12);',
      '}',
      '.ml-orca-panel.open{display:flex;flex-direction:column;}',
      '.ml-orca-external-bar{',
      '  flex:0 0 34px;display:flex;align-items:center;gap:8px;padding:0 12px;box-sizing:border-box;',
      '  background:#eef2f8;border-bottom:1px solid rgba(0,0,0,.08);',
      '  font:400 12px/1.2 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;color:#5b6472;',
      '}',
      '.ml-orca-external-bar span{flex:1 1 auto;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.ml-orca-external-bar button{',
      '  flex:0 0 auto;border:1px solid #c9d4e3;background:#fff;border-radius:6px;padding:4px 8px;',
      '  font-size:12px;color:#2f5fa8;cursor:pointer;',
      '}',
      '.ml-orca-external-bar button:hover{background:#f5f9ff;}',
      '.ml-orca-frame{display:block;width:100%;height:0;flex:1 1 auto;min-height:0;border:0;background:#f5f6f8;}',
      '@media (max-width:700px){#model-lab-orca-tabs{display:none;}.ml-orca-panel{left:0;}}',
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
      tab.title = config.local ? label + ' · Model Lab' : label + ' · ' + config.url;
      tab.setAttribute('aria-label', config.local ? label + ' · Model Lab' : label);
      tab.innerHTML =
        '<span class="ml-icon">' + config.icon + '</span><span class="ml-label">' + label + '</span>';
      container.appendChild(tab);

      var panel = document.createElement('div');
      panel.id = 'model-lab-orca-panel-' + config.id;
      panel.className = 'ml-orca-panel';

      var note = null;
      if (!config.local) {
        var bar = document.createElement('div');
        bar.className = 'ml-orca-external-bar';
        note = document.createElement('span');
        note.textContent = english
          ? 'Native WebView2 · login persists'
          : '原生 WebView2 · 登录可持久保存';
        note.title = english
          ? 'Prefer the native WebView2 panel; if unavailable, this falls back to a credentialless iframe whose login lasts only this session.'
          : '优先使用原生 WebView2 面板；不可用时回退到 credentialless iframe，登录仅本次会话有效。';
        var openBtn = document.createElement('button');
        openBtn.type = 'button';
        openBtn.textContent = english ? 'Open in browser' : '在浏览器打开';
        openBtn.addEventListener('click', function () {
          openInBrowser(config.url);
        });
        bar.appendChild(note);
        bar.appendChild(openBtn);
        panel.appendChild(bar);
      }

      var iframe = document.createElement('iframe');
      iframe.id = 'model-lab-orca-frame-' + config.id;
      iframe.className = 'ml-orca-frame';
      iframe.title = config.local ? label + ' · Model Lab' : label;
      iframe.setAttribute('allow', 'clipboard-write; fullscreen; autoplay');
      // 外部页面必须 credentialless 才能通过 Orca 的 COEP；应用页面由 SW 补 COEP，
      // 保持普通同源上下文以持久化 localStorage。
      if (!config.local) iframe.setAttribute('credentialless', '');
      iframe.src = 'about:blank';
      panel.appendChild(iframe);
      document.body.appendChild(panel);

      var entry = {
        config: config,
        tab: tab,
        panel: panel,
        iframe: iframe,
        note: note,
        loaded: false,
        nativeActive: false,
      };
      entries.push(entry);

      tab.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        if (active === entry) closePanel();
        else openPanel(entry);
      });
    });

    // 点击 iframe / 标签之外（例如 Flutter 的其它标签）时关闭面板
    document.addEventListener(
      'pointerdown',
      function (event) {
        if (!active) return;
        var target = event.target;
        if ((container && container.contains(target)) || active.panel.contains(target)) return;
        closePanel();
      },
      true
    );
  }

  function openPanel(entry) {
    // 切回应用标签前先收起原生 WebView2，避免盖住工作台
    if (entry.config.local) nativeHide();
    // 外部站点只保留一个 iframe / 原生窗口：切到另一个外部标签时释放旧 iframe，
    // 避免多个 WebGL 页面同时占用内存/GPU；原生窗口由同一个 helper 复用。
    if (active && active !== entry && !active.config.local && !entry.config.local) {
      unloadExternal(active);
    }
    closePanel();
    entry.panel.classList.add('open');
    entry.tab.classList.add('active');
    active = entry;

    if (entry.config.local) {
      // App 优先走原生 WebView2（独立持久 profile，切 tab 不重载）；
      // helper 不可用时回退同源 iframe + 同源 SW。
      if (entry.loaded && entry.nativeActive) {
        if (!tryNativeOpen('app', appEntryUrl())) {
          entry.nativeActive = false;
          loadAppIframe(entry);
        }
        return;
      }
      if (entry.loaded) return;
      seedNativeAppOnce();
      if (tryNativeOpen('app', appEntryUrl())) {
        entry.nativeActive = true;
        entry.loaded = true;
        return;
      }
      entry.nativeActive = false;
      entry.loaded = true;
      loadAppIframe(entry);
      return;
    }

    // 外部站点优先走原生 WebView2（独立持久 profile，登录可跨刷新）；
    // 代理/helper 不可用时回退 credentialless iframe。
    if (tryNativeOpen('external', entry.config.url)) {
      entry.nativeActive = true;
      entry.loaded = true;
      setExternalNote(entry, true);
      if (entry.iframe.src && entry.iframe.src !== 'about:blank') entry.iframe.src = 'about:blank';
      return;
    }
    entry.nativeActive = false;
    setExternalNote(entry, false);
    if (!entry.loaded || !entry.iframe.src || entry.iframe.src === 'about:blank') {
      entry.iframe.src = entry.config.url;
      entry.loaded = true;
    }
  }

  function closePanel() {
    if (!active) return;
    if (!active.config.local && active.nativeActive) nativeHide();
    active.panel.classList.remove('open');
    active.tab.classList.remove('active');
    active = null;
  }

  /** 释放外部 iframe（不销毁应用 iframe；原生模式没有 iframe）。 */
  function unloadExternal(entry) {
    if (entry.config.local || entry.nativeActive) return;
    entry.iframe.src = 'about:blank';
    entry.loaded = false;
  }

  function setExternalNote(entry, nativeMode) {
    if (!entry.note) return;
    entry.note.textContent = nativeMode
      ? english
        ? 'Native WebView2 · login persists'
        : '原生 WebView2 · 登录可持久保存'
      : english
        ? 'Embedded preview · login lasts this session only'
        : '内嵌预览 · 登录仅本次会话有效';
  }

  /** 通过本地代理控制原生 WebView2 helper；同步 XHR 保持用户手势。 */
  function postProxy(path, payload) {
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('POST', PROXY_BASE + path, false);
      xhr.setRequestHeader('Content-Type', 'text/plain;charset=UTF-8');
      xhr.send(JSON.stringify(payload || {}));
      return xhr.status >= 200 && xhr.status < 300;
    } catch (e) {
      return false;
    }
  }

  function tryNativeOpen(target, url) {
    return postProxy('/native/open', { target: target, url: url });
  }

  function nativeHide() {
    postProxy('/native/hide', {});
  }

  // 固定 build tag：普通 Orca 页面刷新不换 URL，原生 App 不重载；
  // 只有插件升级（install.bat 替换 plugin.js）时才改变，顺便刷掉旧 index 缓存。
  var appBuildTag = '0.8.0-beta.12';

  function appEntryUrl() {
    var url = new URL('/web/flutter_web/model-lab/index.html', window.location.href);
    if (pageLocale) url.searchParams.set('locale', pageLocale);
    url.searchParams.set('v', appBuildTag);
    return url.href;
  }

  /** 把旧 iframe/页面里的配置、项目、历史迁移到原生 App profile（helper 只应用一次）。 */
  var nativeSeedSent = false;
  var NATIVE_SEEDED_KEY = 'model-lab-native:app-seeded';
  function seedNativeAppOnce() {
    if (nativeSeedSent) return;
    nativeSeedSent = true;
    try {
      if (localStorage.getItem(NATIVE_SEEDED_KEY)) return;
      var data = {};
      var count = 0;
      for (var i = 0; i < localStorage.length; i++) {
        var key = localStorage.key(i);
        if (!key || key.indexOf('model-lab-web:') !== 0) continue;
        if (key === 'model-lab-web:logs' || key.indexOf(':corrupt-backup') !== -1) continue;
        data[key] = localStorage.getItem(key);
        count++;
      }
      if (count > 0) {
        if (postProxy('/native/seed', { data: data })) {
          localStorage.setItem(NATIVE_SEEDED_KEY, '1');
        }
      } else {
        localStorage.setItem(NATIVE_SEEDED_KEY, '1');
      }
    } catch (e) {
      // localStorage 异常时仍继续打开原生 App
    }
  }

  function loadAppIframe(entry) {
    var target = appEntryUrl();
    var ready = appSwReady || registerAppServiceWorker();
    ready.then(function (ok) {
      // SW 注册失败时退回 credentialless：能加载，但 localStorage 不持久
      if (!ok) entry.iframe.setAttribute('credentialless', '');
      entry.iframe.src = target;
    });
  }

  /**
   * 同源 SW：只给 Model Lab 文档补 COEP，使 iframe 能以普通同源上下文运行，
   * localStorage / IndexedDB 在刷新后保留。
   */
  function registerAppServiceWorker() {
    if (appSwReady) return appSwReady;
    if (!('serviceWorker' in navigator)) {
      appSwReady = Promise.resolve(false);
      return appSwReady;
    }
    appSwReady = navigator.serviceWorker
      .register('/web/flutter_web/model-lab/model-lab-sw.js', {
        scope: '/web/flutter_web/model-lab/',
        updateViaCache: 'none',
      })
      .then(function (reg) {
        // 更新场景：旧 SW 仍 active、新 SW 正在安装；必须等新的激活，
        // 否则 app 会按旧 SW（只给文档补 COEP）加载，Worker 仍会失败。
        var worker = reg.installing || reg.waiting;
        if (!worker) return !!reg.active;
        return new Promise(function (resolve) {
          var timer = setTimeout(function () {
            resolve(!!reg.active);
          }, 4000);
          worker.addEventListener('statechange', function () {
            if (worker.state === 'activated') {
              clearTimeout(timer);
              resolve(true);
            } else if (worker.state === 'redundant') {
              clearTimeout(timer);
              resolve(false);
            }
          });
        });
      })
      .catch(function () {
        return false;
      });
    return appSwReady;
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
