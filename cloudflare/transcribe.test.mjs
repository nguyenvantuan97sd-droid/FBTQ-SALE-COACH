// Kiểm thử /api/transcribe với OpenAI & Firebase GIẢ LẬP. Chạy: node transcribe.test.mjs
process.env.OPENAI_API_KEY = 'sk-test';
let mode = 'ok', calls = [];
globalThis.fetch = async (url, init) => {
  url = String(url);
  if (url.includes('identitytoolkit')) { const t = JSON.parse(init.body).idToken; return new Response(JSON.stringify({ users: t === 'bad' ? [] : [{ localId: t, email: t + '@mediafbtq.com', emailVerified: true }] })); }
  const fd = init.body, m = fd.get('model'); calls.push({ url, model: m, lang: fd.get('language'), prompt: fd.get('prompt'), name: fd.get('file').name, auth: init.headers.Authorization });
  if (mode === 'nomodel' && m !== 'whisper-1') return new Response(JSON.stringify({ error: { message: 'The model gpt-4o-transcribe does not exist' } }), { status: 404 });
  if (mode === 'bad') return new Response(JSON.stringify({ error: { message: 'Invalid file format.' } }), { status: 400 });
  if (mode === 'key') return new Response('{}', { status: 401 });
  return new Response(JSON.stringify({ text: '  Dạ em chào chị,   chị cần tư vấn gì ạ? ' }));
};
const { transcribe } = await import('./lib/ai.mjs');
let fail = 0; const ok = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) fail++; };
const req = (tok, file, name, method = 'POST') => { const fd = new FormData(); if (file) fd.append('file', file, name); return new Request('https://x/api/transcribe', { method, headers: { authorization: tok ? 'Bearer ' + tok : '' }, body: method === 'POST' ? fd : undefined }); };
const A = new Blob([new Uint8Array(2000)], { type: 'audio/mpeg' });
let r = await transcribe(req('', A, 'a.mp3')); ok('chưa đăng nhập → 401', r.status === 401);
r = await transcribe(req('bad', A, 'a.mp3')); ok('token sai → 401', r.status === 401);
r = await transcribe(req('u1', null)); ok('thiếu file → 400', r.status === 400);
r = await transcribe(req('u1', A, 'a.amr')); ok('định dạng không hỗ trợ → 415', r.status === 415);
r = await transcribe(req('u1', new Blob([new Uint8Array(25 * 1024 * 1024)]), 'big.wav')); ok('file > 24 MB → 413', r.status === 413);
calls = []; r = await transcribe(req('u1', A, 'cuoc-goi.m4a')); let d = await r.json();
ok('chuyển thành chữ, gọn khoảng trắng', r.status === 200 && d.text === 'Dạ em chào chị, chị cần tư vấn gì ạ?' && d.model === 'gpt-4o-transcribe');
ok('gửi OpenAI: tiếng Việt, gợi ý từ chuyên ngành, khóa thật chỉ ở máy chủ', calls[0].url.endsWith('/v1/audio/transcriptions') && calls[0].lang === 'vi' && calls[0].prompt.includes('AMH') && calls[0].auth === 'Bearer sk-test' && calls[0].name === 'cuoc-goi.m4a' && !JSON.stringify(d).includes('sk-test'));
mode = 'nomodel'; calls = []; r = await transcribe(req('u2', A, 'a.mp3')); d = await r.json();
ok('tài khoản chưa có gpt-4o-transcribe → tự dùng whisper-1', r.status === 200 && d.model === 'whisper-1' && calls.length === 2);
mode = 'bad'; r = await transcribe(req('u2', A, 'a.mp3')); ok('OpenAI không đọc được file → 422', r.status === 422);
mode = 'key'; r = await transcribe(req('u2', A, 'a.mp3')); ok('khóa sai → 502 báo rõ', r.status === 502 && (await r.json()).error.includes('OPENAI_API_KEY'));
mode = 'ok'; process.env.TRANSCRIBE_PER_HOUR = '2';
await transcribe(req('u9', A, 'a.mp3')); await transcribe(req('u9', A, 'a.mp3'));
r = await transcribe(req('u9', A, 'a.mp3')); ok('quá giới hạn/giờ → 429', r.status === 429);
process.env.TRANSCRIBE_ENABLED = '0'; r = await transcribe(req('u8', A, 'a.mp3')); ok('TRANSCRIBE_ENABLED=0 → 503', r.status === 503); delete process.env.TRANSCRIBE_ENABLED;
r = await transcribe(req('u8', null, null, 'GET')); ok('chỉ nhận POST', r.status === 405);
console.log(fail ? fail + ' FAIL' : 'TẤT CẢ PASS'); process.exit(fail ? 1 : 0);
