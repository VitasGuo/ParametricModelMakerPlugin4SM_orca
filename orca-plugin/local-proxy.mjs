/**
 * Local relay for the Snapmaker Orca WebView sidebar plugin.
 *
 * - POST /proxy: forwards AI requests to an allowlisted host and adds CORS headers.
 * - GET /orca/locale: reads Orca's language preference for the bilingual UI.
 * - /native/*: controls the native WebView2 helper (open / hide / seed / status).
 *
 * The API key is supplied by the browser on every request; this server does not
 * store it.
 */

import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const PORT = Number(process.env.MODEL_LAB_PROXY_PORT || 17329);
const HOST = '127.0.0.1';
const ALLOWED_HOSTS = new Set([
  'token.sensenova.cn',
  'api.deepseek.com',
  'openrouter.ai',
  'api.moonshot.cn',
  'api.minimax.chat',
  'open.bigmodel.cn',
  'api.openai.com',
  'api.anthropic.com',
]);
/** /open 只允许打开这些固定站点 + 底栏 GitHub，避免变成任意 URL 启动器。 */
const OPEN_HOSTS = new Set([
  'space.snapmaker.com',
  'space.snapmaker.cn',
  'forum.snapmaker.com',
  '3d.hunyuan.tencent.com',
  'github.com',
]);

/** 原生 WebView2 helper（安装脚本编译）与指令/状态文件。 */
const APP_DIR =
  process.env.MODEL_LAB_NATIVE_DIR ||
  path.join(process.env.LOCALAPPDATA || process.env.USERPROFILE || '.', 'ParametricModelMaker4SM_orca');
const NATIVE_EXE =
  process.env.MODEL_LAB_NATIVE_EXE || path.join(APP_DIR, 'ModelLabNative.exe');
const NATIVE_COMMAND = path.join(APP_DIR, 'native-command.json');
const NATIVE_STATUS = path.join(APP_DIR, 'native-status.json');
const NATIVE_SEED = path.join(APP_DIR, 'native-seed.json');

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-api-key, anthropic-version, anthropic-dangerous-direct-browser-access, http-referer, x-title',
  'Access-Control-Max-Age': '86400',
};

const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS);
    res.end();
    return;
  }
  if (req.method === 'GET' && req.url === '/health') {
    json(res, 200, { ok: true, service: 'snapmaker-orca-webview-proxy' });
    return;
  }
  if (req.method === 'GET' && req.url === '/orca/locale') {
    json(res, 200, readOrcaLocale());
    return;
  }
  if (req.method === 'GET' && req.url === '/native/status') {
    json(res, 200, readNativeStatus() || { ready: false });
    return;
  }
  if (req.method === 'POST' && req.url === '/native/seed') {
    readBody(req, res, 8 * 1024 * 1024, (text) => {
      let payload;
      try {
        payload = JSON.parse(text || '{}');
      } catch {
        json(res, 400, { error: 'Invalid JSON' });
        return;
      }
      const data = payload && payload.data;
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        json(res, 400, { error: 'Expected {data: object}' });
        return;
      }
      try {
        fs.mkdirSync(APP_DIR, { recursive: true });
        fs.writeFileSync(NATIVE_SEED, JSON.stringify(data), 'utf8');
        json(res, 200, { ok: true });
      } catch (error) {
        json(res, 500, { error: error instanceof Error ? error.message : String(error) });
      }
    });
    return;
  }
  if (req.method === 'POST' && req.url === '/native/open') {
    readSmallBody(req, res, (text) => {
      let payload;
      try {
        payload = JSON.parse(text || '{}');
      } catch {
        json(res, 400, { error: 'Invalid JSON' });
        return;
      }
      const raw = payload && typeof payload.url === 'string' ? payload.url : '';
      const targetName =
        payload && payload.target === 'app'
          ? 'app'
          : payload && payload.target === 'custom'
            ? 'custom'
            : 'external';
      const target =
        targetName === 'app'
          ? validateAppUrl(raw)
          : targetName === 'custom'
            ? validateCustomUrl(raw)
            : validateOpenUrl(raw);
      if (!target) {
        json(res, 403, { error: `URL not allowed: ${raw}` });
        return;
      }
      if (!ensureNativeHost()) {
        json(res, 503, { error: 'Native WebView2 helper unavailable' });
        return;
      }
      // helper 只有 app / external 两个 controller；自定义标签复用 external profile
      writeNativeCommand('open', target.href, targetName === 'app' ? 'app' : 'external');
      // 首次启动 helper 需要 1~2 秒初始化 WebView2；等 ready 再回 200，
      // 超时返回 503，插件显示错误卡（不再回退 iframe）。
      respondWhenNativeReady(res, Date.now() + 4500);
    });
    return;
  }
  if (req.method === 'POST' && (req.url === '/native/hide' || req.url === '/native/close')) {
    const action = req.url === '/native/hide' ? 'hide' : 'close';
    writeNativeCommand(action);
    json(res, 200, { ok: true });
    return;
  }
  if (req.method === 'POST' && req.url === '/open') {
    readSmallBody(req, res, (text) => {
      let payload;
      try {
        payload = JSON.parse(text || '{}');
      } catch {
        json(res, 400, { error: 'Invalid JSON' });
        return;
      }
      const raw = payload && typeof payload.url === 'string' ? payload.url : '';
      const target = validateOpenUrl(raw);
      if (!target) {
        json(res, 403, { error: `URL not allowed: ${raw}` });
        return;
      }
      const explorer = `${process.env.SystemRoot || 'C:\\Windows'}\\explorer.exe`;
      try {
        const child = spawn(explorer, [target.href], { detached: true, stdio: 'ignore' });
        // explorer 可能异步报错；监听避免未捕获 'error' 拖垮代理
        child.on('error', () => {});
        child.unref();
        console.log(`[open] ${target.href}`);
        json(res, 200, { ok: true });
      } catch (error) {
        json(res, 500, { error: error instanceof Error ? error.message : String(error) });
      }
    });
    return;
  }
  if (req.method !== 'POST' || req.url !== '/proxy') {
    json(res, 404, { error: 'Not found' });
    return;
  }

  const chunks = [];
  let size = 0;
  let tooLarge = false;
  req.on('data', (chunk) => {
    size += chunk.length;
    if (tooLarge) return;
    if (size > 2_000_000) {
      tooLarge = true;
      // 先回 413，等响应写完再断开 socket；先销毁 socket 客户端会收不到响应
      json(res, 413, { error: 'Request too large' });
      res.on('finish', () => req.destroy());
      return;
    }
    chunks.push(chunk);
  });
  req.on('end', () => {
    if (tooLarge) return;
    let payload;
    try {
      payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      json(res, 400, { error: 'Invalid JSON' });
      return;
    }
    const { url, headers, body } = payload ?? {};
    if (typeof url !== 'string' || typeof body !== 'string' || !headers || typeof headers !== 'object') {
      json(res, 400, { error: 'Expected {url, headers, body}' });
      return;
    }
    let target;
    try {
      target = new URL(url);
    } catch {
      json(res, 400, { error: 'Invalid url' });
      return;
    }
    if (target.protocol !== 'https:' || !ALLOWED_HOSTS.has(target.hostname)) {
      json(res, 403, { error: `Host not allowed: ${target.hostname}` });
      return;
    }

    const outgoing = {};
    for (const [key, value] of Object.entries(headers)) {
      if (typeof value === 'string') outgoing[key] = value;
    }

    const upstream = https.request(
      {
        hostname: target.hostname,
        port: 443,
        path: target.pathname + target.search,
        method: 'POST',
        headers: outgoing,
      },
      (upstreamRes) => {
        // 上游流中途出错（连接被重置等）不能成为未捕获 'error' 事件，否则 Node 进程直接崩溃
        upstreamRes.on('error', (error) => {
          if (res.headersSent) {
            res.destroy();
            return;
          }
          json(res, 502, { error: `Upstream error: ${error.message}` });
        });
        // 上游（如 SenseNova）自己也会带 ACAO；与本地 CORS 头重复会让浏览器判定非法
        const responseHeaders = {};
        for (const [key, value] of Object.entries(upstreamRes.headers)) {
          const lower = key.toLowerCase();
          if (lower.startsWith('access-control-')) continue;
          if (lower === 'content-encoding' || lower === 'content-length' || lower === 'transfer-encoding') continue;
          responseHeaders[key] = value;
        }
        Object.assign(responseHeaders, CORS);
        res.writeHead(upstreamRes.statusCode ?? 502, responseHeaders);
        upstreamRes.pipe(res);
      }
    );
    // 连接与响应空闲总超时：destroy 带 Error 会触发下方 error 处理，返回 502
    upstream.setTimeout(60_000, () => upstream.destroy(new Error('Upstream timeout')));
    upstream.on('error', (error) => {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      json(res, 502, { error: `Upstream error: ${error.message}` });
    });
    upstream.end(body);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`Snapmaker Orca WebView proxy listening on http://${HOST}:${PORT}/proxy`);
});

/** 校验 App 自身 URL（仅本机 Orca 静态服务上的 model-lab index）。 */
function validateAppUrl(raw) {
  if (typeof raw !== 'string' || !raw) return null;
  let target;
  try {
    target = new URL(raw);
  } catch {
    return null;
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') return null;
  if (target.hostname !== '127.0.0.1' && target.hostname !== 'localhost') return null;
  if (target.pathname !== '/web/flutter_web/model-lab/index.html') return null;
  if (target.username || target.password) return null;
  return target;
}

/** 校验外部站点 URL（https + 白名单 + 默认端口）。 */
function validateOpenUrl(raw) {
  if (typeof raw !== 'string' || !raw) return null;
  let target;
  try {
    target = new URL(raw);
  } catch {
    return null;
  }
  if (
    target.protocol !== 'https:' ||
    !OPEN_HOSTS.has(target.hostname) ||
    target.username ||
    target.password ||
    (target.port && target.port !== '443')
  ) {
    return null;
  }
  return target;
}

/** 校验用户自定义标签 URL（http / https，禁止凭据；由用户显式配置）。 */
function validateCustomUrl(raw) {
  if (typeof raw !== 'string' || !raw) return null;
  let target;
  try {
    target = new URL(raw);
  } catch {
    return null;
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') return null;
  if (!target.hostname || target.username || target.password) return null;
  return target;
}

/** 读取原生 WebView2 helper 的状态文件。 */
function readNativeStatus() {
  try {
    return JSON.parse(fs.readFileSync(NATIVE_STATUS, 'utf8'));
  } catch {
    return null;
  }
}

/** 读取 Orca 语言偏好（软件偏好设置里的 language）。 */
function readOrcaLocale() {
  const appData = process.env.APPDATA || '';
  const candidates = [
    process.env.ORCA_CONF,
    path.join(appData, 'Snapmaker_Orca', 'Snapmaker_Orca.conf'),
    path.join(appData, 'Snapmaker_Orca', 'Orca.conf'),
  ].filter(Boolean);
  for (const file of candidates) {
    try {
      const text = fs.readFileSync(file, 'utf8');
      const match = text.match(/"language"\s*:\s*"([^"]+)"/);
      if (match) {
        const language = match[1];
        return { language, locale: language.replace('_', '-'), source: path.basename(file) };
      }
    } catch {
      // 尝试下一个候选路径
    }
  }
  return { language: '', locale: '', source: '' };
}

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** 确保原生 helper 在运行；缺失 exe 时返回 false，插件显示错误卡。 */
function ensureNativeHost() {
  if (!fs.existsSync(NATIVE_EXE)) return false;
  const status = readNativeStatus();
  if (status && isPidAlive(Number(status.pid)) && Date.now() - Number(status.ts || 0) < 5000) {
    return true;
  }
  // 旧状态文件可能停在 ready=true；先删掉，避免新 helper 初始化前误判成功
  try {
    fs.unlinkSync(NATIVE_STATUS);
  } catch {
    // ignore
  }
  try {
    fs.mkdirSync(APP_DIR, { recursive: true });
    const child = spawn(NATIVE_EXE, [], {
      cwd: APP_DIR,
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    // spawn 异步报错不能成为未捕获的 'error'
    child.on('error', (error) => console.error('[native] spawn error:', error.message));
    child.unref();
    return true;
  } catch (error) {
    console.error('[native] spawn failed:', error.message);
    return false;
  }
}

/** 等 helper 写完 ready 状态再响应；超时返回 503。 */
function respondWhenNativeReady(res, deadline) {
  const status = readNativeStatus();
  if (status && status.ready) {
    json(res, 200, { ok: true, mode: 'native' });
    return;
  }
  if (status && status.error) {
    json(res, 503, { error: status.error });
    return;
  }
  if (Date.now() > deadline) {
    json(res, 503, { error: 'Native WebView2 helper not ready' });
    return;
  }
  setTimeout(() => respondWhenNativeReady(res, deadline), 200);
}

let nativeSeq = 0;

/** 写指令文件（seq 递增，helper 每 300ms 轮询）。 */
function writeNativeCommand(action, url, target) {
  try {
    fs.mkdirSync(APP_DIR, { recursive: true });
    const seq = Date.now() * 1000 + (nativeSeq++ % 1000);
    const payload = JSON.stringify({ seq, action, url: url || '', target: target || 'external' });
    const tmp = `${NATIVE_COMMAND}.tmp`;
    fs.writeFileSync(tmp, payload, 'utf8');
    try {
      fs.renameSync(tmp, NATIVE_COMMAND);
    } catch {
      fs.writeFileSync(NATIVE_COMMAND, payload, 'utf8');
      try {
        fs.unlinkSync(tmp);
      } catch {
        // ignore
      }
    }
  } catch (error) {
    console.error('[native] command write failed:', error.message);
  }
}

/** 读取请求体（带大小上限）。 */
function readBody(req, res, limit, done) {
  const chunks = [];
  let size = 0;
  let tooLarge = false;
  req.on('data', (chunk) => {
    size += chunk.length;
    if (size > limit) {
      tooLarge = true;
      return;
    }
    chunks.push(chunk);
  });
  req.on('end', () => {
    if (tooLarge) {
      json(res, 413, { error: 'Request too large' });
      return;
    }
    done(Buffer.concat(chunks).toString('utf8'));
  });
}

/** 读取 /open 的小请求体（16KB 上限）。 */
function readSmallBody(req, res, done) {
  readBody(req, res, 16_384, done);
}

function json(res, status, value) {
  const body = Buffer.from(JSON.stringify(value));
  res.writeHead(status, {
    ...CORS,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': String(body.length),
  });
  res.end(body);
}
