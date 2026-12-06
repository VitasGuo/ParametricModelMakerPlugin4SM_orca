# 可选 AI 中转（Cloudflare Worker）

AI 参数化模型工作台默认直连 CORS 友好的 provider（DeepSeek / Kimi / MiniMax / OpenRouter /
Anthropic / 自定义端点）。如果你要用 **OpenAI / GLM / SenseNova**，浏览器预检会被拦截，
可以部署这个 Cloudflare Worker 作为中转。

Orca 插件安装器已经内置了本机代理 `local-proxy.mjs`（`127.0.0.1:17329`），
通常不需要再部署 Worker；本目录适合独立网页部署，或你希望把中转放到公网域名的场景。

## 部署

```bash
cd proxy
npx wrangler deploy
```

部署完成后，把 Worker URL（例如 `https://your-proxy.your-name.workers.dev`）填到
工作台 **设置 → API 代理地址**。

## 安全说明

- Worker 只转发到 `worker.js` 顶部的 `ALLOWED_HOSTS` 白名单；
- 只转发白名单请求头（Authorization / x-api-key 等），不能当任意 HTTP 代理；
- API Key 由浏览器随每次请求发送，Worker 不保存、不记录；
- 建议把 `wrangler.toml` 的 `ALLOW_ORIGIN` 改成你的网页域名，避免别人盗用你的 Worker。
