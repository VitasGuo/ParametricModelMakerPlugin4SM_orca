/**
 * Model Lab 同源 Service Worker。
 *
 * Orca 的主页面带 `COEP: credentialless`，嵌套 iframe 必须自行声明 COEP，
 * 否则会被拦截。直接给 iframe 加 `credentialless` 虽然能加载，但 Chromium
 * 会把它放进「空 cookie / 临时存储」上下文，localStorage 在刷新后丢失
 * （API Key、项目、历史都会没）。本 SW 只做一件事：给 Model Lab 的文档响应
 * 补上 `Cross-Origin-Embedder-Policy: credentialless`，这样 iframe 可以
 * 作为普通同源上下文加载，localStorage 正常持久化。
 *
 * 作用域：/web/flutter_web/model-lab/（由 install.ps1 复制到该目录）
 */
'use strict';

self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', function (event) {
  var dest = event.request.destination;
  var needsCoep =
    event.request.mode === 'navigate' ||
    dest === 'worker' ||
    dest === 'sharedworker' ||
    dest === 'script';
  if (!needsCoep) return;

  var url;
  try {
    url = new URL(event.request.url);
  } catch (e) {
    return;
  }
  if (url.pathname.indexOf('/web/flutter_web/model-lab/') !== 0) return;

  event.respondWith(
    (async function () {
      var response = await fetch(event.request);
      var headers = new Headers(response.headers);
      // 文档与 Worker 脚本都必须声明 COEP，否则 COEP 页面里的 Worker
      // 会被静默拒绝（error 事件没有 message）。普通脚本加此头无副作用。
      headers.set('Cross-Origin-Embedder-Policy', 'credentialless');
      headers.delete('Cross-Origin-Embedder-Policy-Report-Only');
      // 重新包装 Response：body 已是解码后的流，不能沿用旧的长度/编码头
      headers.delete('Content-Encoding');
      headers.delete('Content-Length');
      headers.delete('Transfer-Encoding');
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: headers,
      });
    })()
  );
});
