/**
 * FBTQ Sales Coach — Cloudflare Pages Function: POST /api/realtime (cấp khóa tạm cho cuộc gọi thoại thời gian thực)
 * Dùng chung mã trong lib/ai.mjs. Cần OPENAI_API_KEY (Secret) giống /api/ai.
 */
let handler;
export async function onRequest(context) {
  if (typeof globalThis.process === 'undefined') globalThis.process = { env: {} };
  if (!globalThis.process.env) globalThis.process.env = {};
  for (const [k, v] of Object.entries(context.env || {})) if (typeof v === 'string') globalThis.process.env[k] = v;
  if (!handler) handler = (await import('../../lib/ai.mjs')).realtime;
  return handler(context.request);
}
