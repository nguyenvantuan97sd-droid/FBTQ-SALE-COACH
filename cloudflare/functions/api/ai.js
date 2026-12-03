/**
 * FBTQ Sales Coach — Cloudflare Pages Function: POST /api/ai
 * Dùng chung đúng mã của hàm AI (lib/ai.mjs = netlify/functions/ai.mjs), chỉ thêm lớp chuyển biến môi trường.
 * Biến môi trường: Cloudflare > Workers & Pages > fbtq-sales-coach > Settings > Variables and Secrets
 *   OPENAI_API_KEY (bắt buộc, chọn loại Secret) và các biến tùy chọn giống bản Netlify.
 */
let handler;
export async function onRequest(context) {
  if (typeof globalThis.process === 'undefined') globalThis.process = { env: {} };
  if (!globalThis.process.env) globalThis.process.env = {};
  for (const [k, v] of Object.entries(context.env || {})) if (typeof v === 'string') globalThis.process.env[k] = v;
  if (!handler) handler = (await import('../../lib/ai.mjs')).default;
  return handler(context.request);
}
