/**
 * Snapmaker Orca WebView 侧栏集成插件 — 左侧标签脚本。
 *
 * 由 install.ps1 注入到 /web/flutter_web/index.html。
 * Flutter 的标签栏是 canvas 绘制，没有 DOM 插件 API，所以这里用
 * 固定定位的 overlay 在左侧原生标签（登录后共 4 项）下方增加十个标签：
 * - Snapmaker Space：https://space.snapmaker.com/
 * - Snapmaker Lab：https://space.snapmaker.cn/lab
 * - Snapmaker 论坛：https://forum.snapmaker.com/
 * - 腾讯混元 3D：腾讯混元 3D 创作工作台
 * - AI 参数化模型：本地 /web/flutter_web/model-lab/index.html
 * - 自定义 1~5：用户点击后填写名称与网址，配置保存在 Orca 页面 localStorage。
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

  var ICON_SPACE =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' +
    '<circle cx="12" cy="12" r="6.2"></circle>' +
    '<ellipse cx="12" cy="12" rx="10.4" ry="4.1" transform="rotate(-18 12 12)"></ellipse>' +
    '</svg>';

  var ICON_EDIT =
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' +
    '<path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3Z"></path>' +
    '<path d="m13.5 5.5 3 3"></path>' +
    '</svg>';

  var CONFIG = {
    sidebarWidth: 262, // CSS px，来自 Orca 1.8.5 截图测量（物理 327 / DPR 1.25）
    nativeTabsBottom: 359, // Orca 2.4.2 登录后 4 个原生标签底部：171 + 4 * 47
    reservedSlots: 3, // 为官网后续新增原生标签预留 3 个槽位
    tabHeight: 47,
    tabs: [
      {
        id: 'snapmaker-space',
        label: 'Snapmaker Space',
        labelEn: 'Snapmaker Space',
        url: 'https://space.snapmaker.cn/',
        urlEn: 'https://space.snapmaker.com/en',
        local: false,
        icon: ICON_SPACE,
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
        id: 'model-lab',
        label: 'AI 参数化模型',
        labelEn: 'AI Parametric Model',
        url: '/web/flutter_web/model-lab/index.html',
        local: true,
        icon: ICON_APP,
      },
    ],
  };

  // 五个用户自定义标签：名称 / 网址保存在 Orca 页面的 localStorage。
  for (var customIndex = 0; customIndex < 5; customIndex++) {
    CONFIG.tabs.push({
      id: 'custom-' + (customIndex + 1),
      label: '自定义 ' + (customIndex + 1),
      labelEn: 'Custom ' + (customIndex + 1),
      url: '',
      local: false,
      custom: true,
      icon: ICON_WORLD,
    });
  }

  var TAB_TOP = CONFIG.nativeTabsBottom + CONFIG.reservedSlots * CONFIG.tabHeight;

  var pageLocale = new URLSearchParams(window.location.search).get('locale') || '';
  var orcaLocale = pageLocale || (typeof navigator !== 'undefined' && navigator.language) || '';
  var english = !isChineseLocale(orcaLocale);
  // 本地代理地址；开发/测试时可用 window.__modelLabProxyBase 覆盖
  var PROXY_BASE = window.__modelLabProxyBase || 'http://127.0.0.1:17329';
  var REPO_URL = 'https://github.com/VitasGuo/snapmaker-orca-webview-sidebar-plugin';

  var container = null;
  var footerEl = null;
  var entries = [];
  var active = null;
  var openSeq = 0;
  var errorCard = null;
  var customDialog = null;
  var booting = false;
  var bootObserver = null;
  var routeHome = null;
  var routeWatcherInstalled = false;
  var stateWatcherInstalled = false;
  // 点击插件自身 UI 时，Orca 页面会重新获得焦点；短暂抑制 focus 收起。
  var suppressFocusHideUntil = 0;
  // helper 自己因 Orca 焦点变化收起后，同步清掉标签高亮 / 底栏
  var activeSeenVisible = false;
  var CUSTOM_TABS_KEY = 'model-lab-orca:custom-tabs';
  var customTabs = loadCustomTabs();

  function isChineseLocale(locale) {
    return /^zh/i.test(String(locale || ''));
  }

  /** 中文 → 中文；其他任何语言 → 英文。 */
  function applyLocale(locale) {
    orcaLocale = locale || pageLocale || (typeof navigator !== 'undefined' && navigator.language) || '';
    english = !isChineseLocale(orcaLocale);
  }

  /** 优先读 Orca 软件偏好里的 language；读不到再退回页面 locale / navigator。 */
  function detectOrcaLocale() {
    return new Promise(function (resolve) {
      var settled = false;
      var timer = window.setTimeout(function () {
        if (settled) return;
        settled = true;
        resolve('');
      }, 900);
      fetch(PROXY_BASE + '/orca/locale', { method: 'GET' })
        .then(function (response) {
          if (!response.ok) return null;
          return response.json();
        })
        .then(function (data) {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          resolve(
            data && typeof data.locale === 'string'
              ? data.locale
              : data && typeof data.language === 'string'
                ? data.language
                : ''
          );
        })
        .catch(function () {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          resolve('');
        });
    });
  }

  function boot() {
    if (document.getElementById('model-lab-orca-tabs')) return true;
    if (!document.body) return false;
    // Flutter 首帧挂载后再插入，避免被 flt-glass-pane 的初始层覆盖
    if (!document.querySelector('flt-glass-pane') && !document.querySelector('flutter-view')) {
      return false;
    }
    if (booting) return false;
    booting = true;
    detectOrcaLocale().then(function (locale) {
      applyLocale(locale);
      try {
        createUi();
        if (bootObserver) {
          bootObserver.disconnect();
          bootObserver = null;
        }
        // 旧版本注册过同源 Service Worker（给 iframe 补 COEP）；现在已无 iframe，顺手清理。
        unregisterLegacyServiceWorkers();
        // 页面刷新后先收起可能残留的原生 WebView2 窗口，等用户点标签再显示
        nativeHide();
        installRouteWatcher();
        installNativeStateWatcher();
      } finally {
        booting = false;
      }
    });
    return false;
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
      '  font:400 13px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;',
      '  cursor:pointer;text-align:left;-webkit-tap-highlight-color:transparent;transition:background .15s,color .15s,opacity .15s;',
      '}',
      '.ml-orca-tab:hover{background:#f3f6fb;}',
      '.ml-orca-tab.active{background:#e3ecf9;color:#2f5fa8;}',
      '.ml-orca-tab[aria-busy="true"]{opacity:.6;}',
      '.ml-orca-tab .ml-icon{width:18px;height:18px;display:flex;align-items:center;justify-content:center;flex:0 0 18px;opacity:.78;}',
      '.ml-orca-tab.active .ml-icon{opacity:1;}',
      '.ml-orca-tab .ml-label{line-height:1.4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.ml-orca-tab.unconfigured .ml-label{opacity:.72;}',
      '.ml-orca-tab .ml-tab-edit{',
      '  margin-left:auto;flex:0 0 auto;width:22px;height:22px;padding:0;border:0;border-radius:5px;',
      '  background:transparent;color:inherit;opacity:.42;display:flex;align-items:center;justify-content:center;',
      '  cursor:pointer;',
      '}',
      '.ml-orca-tab:hover .ml-tab-edit,.ml-orca-tab.active .ml-tab-edit{opacity:.9;}',
      '.ml-orca-tab .ml-tab-edit:hover{background:rgba(47,95,168,.12);opacity:1;}',
      '#model-lab-orca-footer{',
      '  position:fixed;left:' + CONFIG.sidebarWidth + 'px;right:0;bottom:0;height:24px;box-sizing:border-box;',
      '  display:none;align-items:center;gap:8px;padding:0 14px;overflow:hidden;white-space:nowrap;',
      '  background:#11171f;border-top:1px solid #232d3a;color:#8b949e;',
      '  font:400 10.5px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;',
      '  z-index:2147483000;',
      '}',
      '#model-lab-orca-footer.visible{display:flex;}',
      '#model-lab-orca-footer .spacer{flex:1 1 auto;}',
      '#model-lab-orca-footer a{color:#4a9eff;text-decoration:none;}',
      '#model-lab-orca-footer a:hover{text-decoration:underline;}',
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
      '.ml-orca-modal{',
      '  position:fixed;inset:0;z-index:2147483003;box-sizing:border-box;padding:24px;',
      '  display:flex;align-items:center;justify-content:center;background:rgba(10,15,22,.38);',
      '  font:400 12px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;',
      '}',
      '.ml-orca-modal-card{',
      '  width:min(420px,100%);box-sizing:border-box;padding:18px 20px;border-radius:12px;',
      '  background:#fff;box-shadow:0 24px 70px rgba(0,0,0,.28);color:#3b3f46;',
      '}',
      '.ml-orca-modal-card h3{margin:0 0 4px;font-size:15px;line-height:1.4;color:#22303f;}',
      '.ml-orca-modal-card .ml-sub{margin:0 0 6px;font-size:12px;color:#6b7684;line-height:1.5;}',
      '.ml-orca-modal-card label{display:block;margin:12px 0 4px;font-size:12px;color:#5b6472;}',
      '.ml-orca-modal-card input{',
      '  width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid #c9d4e3;border-radius:7px;',
      '  background:#fff;color:#22303f;font-size:13px;outline:none;',
      '}',
      '.ml-orca-modal-card input:focus{border-color:#2f5fa8;box-shadow:0 0 0 3px rgba(47,95,168,.12);}',
      '.ml-orca-modal-error{margin:8px 0 0;min-height:17px;font-size:12px;color:#b03a34;}',
      '.ml-orca-modal .ml-actions{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:14px;}',
      '.ml-orca-modal .ml-actions button{',
      '  border:1px solid #c9d4e3;background:#fff;border-radius:6px;padding:5px 10px;',
      '  font-size:12px;color:#2f5fa8;cursor:pointer;',
      '}',
      '.ml-orca-modal .ml-actions button:hover{background:#f5f9ff;}',
      '.ml-orca-modal .ml-actions button.primary{background:#2f5fa8;border-color:#2f5fa8;color:#fff;}',
      '.ml-orca-modal .ml-actions button.primary:hover{filter:brightness(1.08);}',
      '.ml-orca-modal .ml-actions button.danger{color:#b03a34;border-color:#e3c2c2;}',
      '@media (max-width:700px){#model-lab-orca-tabs{display:none;}.ml-orca-error{left:16px;}}',
    ].join('');

    container = document.createElement('div');
    container.id = 'model-lab-orca-tabs';
    document.head.appendChild(style);
    document.body.appendChild(container);

    // 统一底栏：外部页面 / 自定义页面显示；App 页使用自身底栏
    footerEl = document.createElement('div');
    footerEl.id = 'model-lab-orca-footer';
    var footerTitle = document.createElement('span');
    footerTitle.textContent =
      (english ? 'WebView Sidebar Plugin v' : 'WebView 侧栏集成插件 v') + appBuildTag;
    var footerSpacer = document.createElement('span');
    footerSpacer.className = 'spacer';
    var footerAuthor = document.createElement('span');
    footerAuthor.textContent = (english ? 'Developer ' : '开发者 ') + 'VitasGuo · GPL-2.0';
    var footerSep = document.createElement('span');
    footerSep.textContent = '·';
    var footerLink = document.createElement('a');
    footerLink.href = REPO_URL;
    footerLink.target = '_blank';
    footerLink.rel = 'noreferrer noopener';
    footerLink.textContent = 'GitHub';
    footerLink.title = REPO_URL;
    footerLink.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      openInBrowser(REPO_URL);
    });
    footerEl.appendChild(footerTitle);
    footerEl.appendChild(footerSpacer);
    footerEl.appendChild(footerAuthor);
    footerEl.appendChild(footerSep);
    footerEl.appendChild(footerLink);
    document.body.appendChild(footerEl);

    CONFIG.tabs.forEach(function (config) {
      var isCustom = !!config.custom;
      var customIndex = isCustom ? parseInt(config.id.replace('custom-', ''), 10) - 1 : -1;
      var initialLabel = english ? config.labelEn : config.label;

      // 自定义标签用 div + role=button，便于在标签内再放一个配置按钮
      var tab = document.createElement(isCustom ? 'div' : 'button');
      tab.id = 'model-lab-orca-tab-' + config.id;
      tab.className = 'ml-orca-tab';
      if (isCustom) {
        tab.setAttribute('role', 'button');
        tab.setAttribute('tabindex', '0');
      } else {
        tab.type = 'button';
      }
      tab.title = config.local ? initialLabel : initialLabel + ' · ' + resolveTabUrl(config);
      tab.setAttribute('aria-label', initialLabel);
      tab.setAttribute('aria-pressed', 'false');
      tab.innerHTML =
        '<span class="ml-icon">' + config.icon + '</span><span class="ml-label"></span>';
      var labelEl = tab.querySelector('.ml-label');
      labelEl.textContent = initialLabel;
      container.appendChild(tab);

      var entry = { config: config, tab: tab, labelEl: labelEl, customIndex: customIndex };
      entries.push(entry);
      if (isCustom) applyCustomConfig(entry);

      if (isCustom) {
        var editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'ml-tab-edit';
        editBtn.title = english ? 'Configure this tab' : '配置此标签';
        editBtn.setAttribute('aria-label', editBtn.title);
        editBtn.innerHTML = ICON_EDIT;
        editBtn.addEventListener('click', function (event) {
          event.preventDefault();
          event.stopPropagation();
          openCustomDialog(entry);
        });
        tab.appendChild(editBtn);

        tab.addEventListener('keydown', function (event) {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            tab.click();
          }
        });
      }

      tab.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        if (active === entry) {
          // 再次点击当前标签：收起原生窗口，回到 Orca 自己的页面
          setActive(null);
          nativeHide();
        } else if (isCustom && !entry.config.url) {
          // 未配置的自定义标签：先弹出配置框
          openCustomDialog(entry);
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
        if (customDialog) return;
        if (container && container.contains(target)) {
          suppressFocusHideUntil = Date.now() + 1200;
          return;
        }
        if (footerEl && footerEl.contains(target)) {
          suppressFocusHideUntil = Date.now() + 1200;
          return;
        }
        if (errorCard && errorCard.contains(target)) {
          suppressFocusHideUntil = Date.now() + 1200;
          return;
        }
        if (active) {
          setActive(null);
          nativeHide();
        }
        hideError();
      },
      true
    );

    // 焦点回到 Orca 页面：用户点了顶部/左侧标签、菜单或其它 Orca 区域。
    // Flutter 不一定派发 pointerdown，但窗口焦点变化一定会发生。
    window.addEventListener(
      'focus',
      function () {
        if (!active) return;
        if (Date.now() < suppressFocusHideUntil) return;
        window.setTimeout(function () {
          if (!active) return;
          if (Date.now() < suppressFocusHideUntil) return;
          if (!document.hasFocus()) return;
          setActive(null);
          nativeHide();
        }, 0);
      },
      true
    );

    // 键盘操作（例如 Orca 的 Ctrl+1/2/3 切页）同样说明用户已回到 Orca。
    window.addEventListener(
      'keydown',
      function (event) {
        if (!active || customDialog) return;
        if (Date.now() < suppressFocusHideUntil) return;
        var target = event.target;
        if (container && container.contains(target)) return;
        if (footerEl && footerEl.contains(target)) return;
        if (errorCard && errorCard.contains(target)) return;
        setActive(null);
        nativeHide();
      },
      true
    );
  }

  /** 只在 Orca 主页显示插件标签；设备 / 准备 / 预览 / 项目页隐藏。 */
  function isHomeRoute() {
    var hash = window.location.hash.replace(/^#!?/, '').split('?')[0];
    var path = window.location.pathname.replace(/\/+$/, '');
    var route = (hash || path).toLowerCase();
    return (
      route === '' ||
      route === '/' ||
      /\/home$/.test(route) ||
      /\/web\/flutter_web$/.test(route)
    );
  }

  function updateRouteVisibility() {
    var home = isHomeRoute();
    if (home === routeHome) return;
    routeHome = home;
    if (container) container.style.display = home ? '' : 'none';
    if (home) return;
    // 离开主页：收起错误卡 / 配置框 / 原生窗口，避免盖住设备页
    hideError();
    closeCustomDialog();
    if (active) setActive(null);
    nativeHide();
    if (footerEl) footerEl.classList.remove('visible');
  }

  function installRouteWatcher() {
    if (routeWatcherInstalled) return;
    routeWatcherInstalled = true;
    updateRouteVisibility();
    window.addEventListener('popstate', updateRouteVisibility);
    window.addEventListener('hashchange', updateRouteVisibility);
    var originalPush = history.pushState;
    var originalReplace = history.replaceState;
    history.pushState = function () {
      var result = originalPush.apply(this, arguments);
      window.setTimeout(updateRouteVisibility, 0);
      return result;
    };
    history.replaceState = function () {
      var result = originalReplace.apply(this, arguments);
      window.setTimeout(updateRouteVisibility, 0);
      return result;
    };
    window.setInterval(updateRouteVisibility, 500);
  }

  function installNativeStateWatcher() {
    if (stateWatcherInstalled) return;
    stateWatcherInstalled = true;
    window.setInterval(function () {
      if (!active) return;
      fetch(PROXY_BASE + '/native/status', { method: 'GET' })
        .then(function (response) {
          return response.ok ? response.json() : null;
        })
        .then(function (data) {
          if (!active || !data) return;
          if (data.visible === true) {
            activeSeenVisible = true;
            return;
          }
          // 见过 helper 显示后再变为不可见，说明是原生侧因 Orca 焦点变化自行收起
          if (activeSeenVisible && data.visible === false) setActive(null);
        })
        .catch(function () {});
    }, 700);
  }

  /** 按当前界面语言选择标签入口：中文用 cn 站，其他语言用 global / en 站。 */
  function resolveTabUrl(config) {
    if (config.urlEn && english) return config.urlEn;
    return config.url;
  }

  /** 打开某个标签对应的页面（全部走原生 WebView2）。 */
  function openEntry(entry) {
    if (entry.config.custom && !entry.config.url) {
      openCustomDialog(entry);
      return;
    }
    var seq = ++openSeq;
    hideError();
    setActive(entry);
    entry.tab.setAttribute('aria-busy', 'true');

    var isApp = !!entry.config.local;
    var isCustom = !!entry.config.custom;
    var url = isApp ? appEntryUrl() : resolveTabUrl(entry.config);
    var ready = isApp ? seedNativeAppOnce() : Promise.resolve(true);

    ready
      .then(function () {
        return requestProxy('/native/open', {
          target: isApp ? 'app' : isCustom ? 'custom' : 'external',
          url: url,
        });
      })
      .then(function (result) {
        if (seq !== openSeq) return;
        entry.tab.removeAttribute('aria-busy');
        if (!result.ok) {
          setActive(null);
          // 原生窗口可能停在上一个页面并盖住错误卡，先收起
          nativeHide();
          showError(entry, result.error);
        }
      });
  }

  function setActive(entry) {
    active = entry;
    activeSeenVisible = false;
    entries.forEach(function (item) {
      var on = !!entry && item === entry;
      item.tab.classList.toggle('active', on);
      item.tab.setAttribute('aria-pressed', on ? 'true' : 'false');
      // 切换/失败时清掉上一次的忙碌态，避免旧标签一直灰着
      if (!on) item.tab.removeAttribute('aria-busy');
    });
    if (footerEl) {
      footerEl.classList.toggle('visible', !!entry && !entry.config.local);
    }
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
  var appBuildTag = '1.0.8';

  function appEntryUrl() {
    var url = new URL('/web/flutter_web/model-lab/index.html', window.location.href);
    if (orcaLocale) url.searchParams.set('locale', orcaLocale);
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

  // ---------------- 自定义标签 ----------------

  function loadCustomTabs() {
    try {
      var raw = localStorage.getItem(CUSTOM_TABS_KEY);
      var list = raw ? JSON.parse(raw) : [];
      if (!list || !list.length) return [];
      return list.slice(0, 5).map(function (item) {
        if (!item || typeof item.url !== 'string') return null;
        var parsed;
        try {
          parsed = new URL(item.url);
        } catch (e) {
          return null;
        }
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
        return {
          name: typeof item.name === 'string' ? item.name : '',
          url: parsed.href,
        };
      });
    } catch (e) {
      return [];
    }
  }

  function saveCustomTabs() {
    try {
      localStorage.setItem(CUSTOM_TABS_KEY, JSON.stringify(customTabs));
    } catch (e) {
      // localStorage 不可用时只影响持久化，不影响本次打开
    }
  }

  function defaultCustomLabel(index) {
    return english ? 'Custom ' + (index + 1) : '自定义 ' + (index + 1);
  }

  /** 把保存的配置应用到标签文案与入口 URL。 */
  function applyCustomConfig(entry) {
    var index = entry.customIndex;
    var saved = customTabs[index];
    var hasUrl = !!(saved && saved.url);
    var label = hasUrl && saved.name ? saved.name : defaultCustomLabel(index);
    entry.config.url = hasUrl ? saved.url : '';
    entry.config.label = label;
    entry.config.labelEn = label;
    entry.labelEl.textContent = label;
    entry.tab.title = hasUrl
      ? label + ' · ' + saved.url
      : english
        ? 'Click to configure a URL'
        : '点击配置网址';
    entry.tab.setAttribute('aria-label', label);
    entry.tab.classList.toggle('unconfigured', !hasUrl);
  }

  /** 自定义标签配置框：名称 + 网址，保存到 Orca 页面 localStorage。 */
  function openCustomDialog(entry) {
    closeCustomDialog();
    hideError();
    // 原生 WebView2 是独立 HWND，会盖住 Orca 页面里的配置框；先收起
    if (active) {
      setActive(null);
      nativeHide();
    }

    var index = entry.customIndex;
    var saved = customTabs[index] || null;
    var backdrop = document.createElement('div');
    backdrop.className = 'ml-orca-modal';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');

    var card = document.createElement('div');
    card.className = 'ml-orca-modal-card';

    var title = document.createElement('h3');
    title.textContent = english ? 'Custom tab ' + (index + 1) : '自定义标签 ' + (index + 1);

    var sub = document.createElement('p');
    sub.className = 'ml-sub';
    sub.textContent = english
      ? 'The page opens in the native WebView2 profile, so its login persists. Use http or https.'
      : '页面将在原生 WebView2 中打开，登录会持久保存。支持 http / https 网址。';

    var nameLabel = document.createElement('label');
    nameLabel.textContent = english ? 'Name' : '名称';
    var nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.maxLength = 40;
    nameInput.value = saved && saved.name ? saved.name : '';
    nameInput.placeholder = defaultCustomLabel(index);

    var urlLabel = document.createElement('label');
    urlLabel.textContent = english ? 'URL' : '网址';
    var urlInput = document.createElement('input');
    urlInput.type = 'url';
    urlInput.value = saved && saved.url ? saved.url : '';
    urlInput.placeholder = 'https://example.com/';

    var error = document.createElement('p');
    error.className = 'ml-orca-modal-error';

    var actions = document.createElement('div');
    actions.className = 'ml-actions';

    if (saved && saved.url) {
      var clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'danger';
      clearBtn.textContent = english ? 'Clear' : '清除';
      clearBtn.addEventListener('click', function () {
        customTabs[index] = null;
        saveCustomTabs();
        applyCustomConfig(entry);
        closeCustomDialog();
        if (active === entry) {
          setActive(null);
          nativeHide();
        }
      });
      actions.appendChild(clearBtn);
    }

    var cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.textContent = english ? 'Cancel' : '取消';
    cancelBtn.addEventListener('click', closeCustomDialog);
    actions.appendChild(cancelBtn);

    var saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'primary';
    saveBtn.textContent = english ? 'Save & open' : '保存并打开';

    function commit() {
      var rawUrl = urlInput.value.trim();
      var parsed;
      try {
        parsed = new URL(rawUrl);
      } catch (e) {
        error.textContent = english ? 'Enter a valid URL.' : '请输入有效网址。';
        urlInput.focus();
        return;
      }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        error.textContent = english ? 'Only http / https URLs are supported.' : '只支持 http / https 网址。';
        urlInput.focus();
        return;
      }
      if (parsed.username || parsed.password) {
        error.textContent = english ? 'URLs with credentials are not allowed.' : '网址不能包含用户名或密码。';
        urlInput.focus();
        return;
      }
      var name = nameInput.value.trim() || defaultCustomLabel(index);
      customTabs[index] = { name: name, url: parsed.href };
      saveCustomTabs();
      applyCustomConfig(entry);
      closeCustomDialog();
      openEntry(entry);
    }

    saveBtn.addEventListener('click', commit);
    actions.appendChild(saveBtn);

    [nameInput, urlInput].forEach(function (input) {
      input.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') {
          event.preventDefault();
          commit();
        }
      });
    });

    card.appendChild(title);
    card.appendChild(sub);
    card.appendChild(nameLabel);
    card.appendChild(nameInput);
    card.appendChild(urlLabel);
    card.appendChild(urlInput);
    card.appendChild(error);
    card.appendChild(actions);
    backdrop.appendChild(card);
    backdrop.addEventListener('click', function (event) {
      if (event.target === backdrop) closeCustomDialog();
    });
    backdrop.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') closeCustomDialog();
    });

    document.body.appendChild(backdrop);
    customDialog = backdrop;
    window.setTimeout(function () {
      (saved && saved.url ? urlInput : nameInput).focus();
      if (saved && saved.url) urlInput.select();
    }, 0);
  }

  function closeCustomDialog() {
    if (!customDialog) return;
    if (customDialog.parentNode) customDialog.parentNode.removeChild(customDialog);
    customDialog = null;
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

    if (entry.config.custom) {
      // 自定义网址不在系统浏览器白名单里，提供复制而不是 /open
      var copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.textContent = english ? 'Copy URL' : '复制网址';
      copyBtn.addEventListener('click', function () {
        if (!navigator.clipboard) return;
        navigator.clipboard.writeText(entry.config.url).then(function () {
          copyBtn.textContent = english ? 'Copied' : '已复制';
        }).catch(function () {});
      });
      actions.appendChild(copyBtn);
    } else if (!entry.config.local) {
      var openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.textContent = english ? 'Open in browser' : '在浏览器打开';
      openBtn.addEventListener('click', function () {
        openInBrowser(resolveTabUrl(entry.config));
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
    bootObserver = new MutationObserver(function () {
      if (boot()) {
        bootObserver.disconnect();
        bootObserver = null;
      }
    });
    bootObserver.observe(document.documentElement, { childList: true, subtree: true });
    window.setTimeout(boot, 1500);
    window.setTimeout(boot, 4000);
    window.setTimeout(boot, 8000);
  }
})();
