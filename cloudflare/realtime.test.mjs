// Kiểm thử /api/realtime với OpenAI & Firebase GIẢ LẬP (không gọi dịch vụ thật). Chạy: node realtime.test.mjs
process.env.OPENAI_API_KEY = 'sk-test';
let mode = 'ga', calls = [];
globalThis.fetch = async (url, init) => {
  url = String(url);
  if (url.includes('identitytoolkit')) {
    const tok = JSON.parse(init.body).idToken;
    if (tok === 'bad') return new Response(JSON.stringify({ users: [] }));
    return new Response(JSON.stringify({ users: [{ localId: tok, email: tok === 'out' ? 'x@gmail.com' : tok + '@mediafbtq.com', emailVerified: true }] }));
  }
  calls.push({ url, body: JSON.parse(init.body), auth: init.headers.Authorization });
  if (url.endsWith('/v1/realtime/client_secrets')) {
    if (mode === 'ga') return new Response(JSON.stringify({ value: 'ek_ga', expires_at: 1 }));
    if (mode === 'down') return new Response(JSON.stringify({ error: { message: 'x' } }), { status: 500 });
    if (mode === 'key') return new Response(JSON.stringify({ error: { message: 'x' } }), { status: 401 });
    return new Response(JSON.stringify({ error: { message: 'not found' } }), { status: 404 });
  }
  if (url.endsWith('/v1/realtime/sessions')) return new Response(JSON.stringify({ client_secret: { value: 'ek_beta' } }));
  return new Response('{}', { status: 404 });
};
const { realtime } = await import('./lib/ai.mjs');
let fail = 0; const ok = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) fail++; };
const req = (tok, body, method = 'POST') => new Request('https://x/api/realtime', { method, headers: { authorization: tok ? 'Bearer ' + tok : '', 'content-type': 'application/json' }, body: method === 'POST' ? JSON.stringify(body) : undefined });
const P = { instructions: 'Hồ sơ khách: Chị Thu, 31 tuổi, ngại giá.' };
let r = await realtime(req('', P)); ok('chưa đăng nhập → 401', r.status === 401);
r = await realtime(req('bad', P)); ok('token sai → 401', r.status === 401);
r = await realtime(req('out', P)); ok('email ngoài công ty → 401', r.status === 401);
r = await realtime(req('u1', {})); ok('thiếu hồ sơ khách → 400', r.status === 400);
r = await realtime(req('u1', { instructions: 'x'.repeat(16001) })); ok('hồ sơ quá dài → 413', r.status === 413);
calls = []; r = await realtime(req('u1', P)); let d = await r.json();
ok('GA: trả khóa tạm + URL WebRTC /v1/realtime/calls', r.status === 200 && d.token === 'ek_ga' && d.url.startsWith('https://api.openai.com/v1/realtime/calls') && d.api === 'ga' && d.maxSec === 600);
const b = calls[0].body;
ok('GA: khóa tạm hết hạn sau 120 giây', b.expires_after.seconds === 120);
ok('GA: phiên realtime, nhận dạng giọng nói tiếng Việt, cho phép ngắt lời', b.session.type === 'realtime' && b.session.audio.input.transcription.language === 'vi' && b.session.audio.input.turn_detection.interrupt_response === true);
ok('GA: thêm lời dặn giữ vai khách hàng trước hồ sơ', b.session.instructions.startsWith('Bạn là KHÁCH HÀNG') && b.session.instructions.includes('Chị Thu'));
ok('khóa thật chỉ dùng ở máy chủ (không trả về trình duyệt)', calls[0].auth === 'Bearer sk-test' && !JSON.stringify(d).includes('sk-test'));
mode = 'beta'; calls = []; r = await realtime(req('u2', P)); d = await r.json();
ok('tài khoản chưa có bản GA → tự chuyển sang bản beta', r.status === 200 && d.token === 'ek_beta' && d.api === 'beta' && d.url.includes('/v1/realtime?model=') && calls[1].body.input_audio_transcription.language === 'vi');
mode = 'key'; r = await realtime(req('u3', P)); ok('OPENAI_API_KEY sai → 502 thông báo rõ', r.status === 502 && (await r.json()).error.includes('OPENAI_API_KEY'));
mode = 'down'; r = await realtime(req('u3', P)); ok('OpenAI lỗi → 502', r.status === 502);
mode = 'ga'; process.env.REALTIME_PER_HOUR = '3';
for (let i = 0; i < 3; i++) await realtime(req('u9', P));
r = await realtime(req('u9', P)); ok('quá 3 cuộc/giờ → 429', r.status === 429);
r = await realtime(req('u8', P)); ok('giới hạn tính riêng từng người', r.status === 200);
process.env.REALTIME_MAX_SEC = '90'; r = await realtime(req('u7', P)); ok('thời lượng tối đa lấy từ REALTIME_MAX_SEC', (await r.json()).maxSec === 90);
process.env.REALTIME_ENABLED = '0'; r = await realtime(req('u6', P)); ok('REALTIME_ENABLED=0 → tắt tính năng', r.status === 503);
delete process.env.REALTIME_ENABLED;
r = await realtime(req('u6', P, 'GET')); ok('chỉ nhận POST', r.status === 405);
console.log(fail ? fail + ' FAIL' : 'TẤT CẢ PASS'); process.exit(fail ? 1 : 0);
