// Kiểm thử ai.mjs với fetch giả lập (không gọi Firebase/OpenAI thật). Chạy: node cloudflare/ai.test.mjs
const calls = [];
let openaiMode = 'ok';
globalThis.fetch = async (url, init) => {
  const body = init && init.body ? JSON.parse(init.body) : null;
  calls.push({ url: String(url), body, headers: init && init.headers });
  if (String(url).includes('identitytoolkit')) {
    const users = {
      good: { localId: 'u1', email: 'An@MediaFBTQ.com', emailVerified: true },
      unverified: { localId: 'u2', email: 'b@mediafbtq.com', emailVerified: false },
      outsider: { localId: 'u3', email: 'x@gmail.com', emailVerified: true },
    };
    const u = users[body.idToken];
    return new Response(JSON.stringify(u ? { users: [u] } : { error: { message: 'INVALID_ID_TOKEN' } }), { status: u ? 200 : 400 });
  }
  if (String(url).includes('api.openai.com')) {
    if (openaiMode === '401') return new Response(JSON.stringify({ error: { message: 'bad key' } }), { status: 401 });
    if (openaiMode === '429') return new Response(JSON.stringify({ error: { message: 'rate' } }), { status: 429 });
    return new Response(JSON.stringify({ model: body.model, choices: [{ message: { content: body.response_format ? '{"sc":[8,15,12,12,15,8,10]}' : 'Giá bên em cao quá.' } }], usage: { total_tokens: 42 } }), { status: 200 });
  }
  throw new Error('unexpected ' + url);
};
const { onRequest } = await import('./functions/api/ai.js');
const handler = (request) => onRequest({ request, env: { OPENAI_API_KEY: 'sk-test', AI_RATE_PER_MIN: '5' } });
const req = (token, body, method = 'POST') => new Request('http://x/.netlify/functions/ai', {
  method, headers: token ? { authorization: 'Bearer ' + token, 'content-type': 'application/json' } : {}, body: method === 'POST' ? JSON.stringify(body) : undefined });
let fail = 0;
const ok = async (name, p, status, check) => { const r = await p; const d = await r.json(); const pass = r.status === status && (!check || check(d)); if (!pass) fail++; console.log((pass ? 'PASS ' : 'FAIL ') + name + ' -> ' + r.status + ' ' + JSON.stringify(d).slice(0, 80)); };

await ok('GET bị chặn', handler(req('good', null, 'GET')), 405);
await ok('không token -> 401', handler(req(null, { prompt: 'a' })), 401);
await ok('token sai -> 401', handler(req('bogus', { prompt: 'a' })), 401);
await ok('email chưa xác minh -> 401', handler(req('unverified', { prompt: 'a' })), 401);
await ok('email ngoài công ty -> 401', handler(req('outsider', { prompt: 'a' })), 401);
await ok('prompt rỗng -> 400', handler(req('good', { prompt: '  ' })), 400);
await ok('prompt quá dài -> 413', handler(req('good', { prompt: 'x'.repeat(60001) })), 413);
calls.length = 0;
await ok('khách hàng ảo (quick)', handler(req('good', { prompt: 'Đóng vai khách', tier: 'quick' })), 200, d => d.text === 'Giá bên em cao quá.' && d.provider === 'openai');
const oc = calls.find(c => c.url.includes('openai'));
console.log((oc.body.model === 'gpt-4o-mini' && !oc.body.response_format && oc.body.messages[0].role === 'system' && oc.headers.Authorization === 'Bearer sk-test' ? 'PASS' : 'FAIL') + ' quick dùng gpt-4o-mini, có system prompt, key chỉ ở header server');
await ok('chấm điểm JSON mode', handler(req('good', { prompt: 'Chấm điểm, trả JSON', tier: 'default', json: true })), 200, d => JSON.parse(d.text).sc.length === 7);
console.log((calls.filter(c => c.url.includes('identitytoolkit')).length === 0 ? 'PASS' : 'FAIL') + ' token được cache, không gọi lại Firebase');
await ok('vượt giới hạn tần suất -> 429', (async () => { let r; for (let i = 0; i < 5; i++) r = await handler(req('good', { prompt: 'a', tier: 'quick' })); return r; })(), 429);
process.env.AI_RATE_PER_MIN = '999';
openaiMode = '401';
const { default: h2 } = await import('./lib/ai.mjs?b');
await ok('key OpenAI sai -> 502 thông báo rõ', h2(req('good', { prompt: 'a' })), 502, d => /OPENAI_API_KEY/.test(d.error));
openaiMode = '429';
await ok('OpenAI quá tải -> 429', h2(req('good', { prompt: 'a' })), 429);
delete process.env.OPENAI_API_KEY;
await ok('chưa cấu hình key -> 503', h2(req('good', { prompt: 'a' })), 503);
console.log(fail ? `\n${fail} FAIL` : '\nTẤT CẢ PASS');
process.exitCode = fail ? 1 : 0;
