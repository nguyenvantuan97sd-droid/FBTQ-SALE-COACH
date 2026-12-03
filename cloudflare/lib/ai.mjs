/**
 * FBTQ Sales Coach — Netlify Function gọi ChatGPT (OpenAI) cho phần Luyện tập với AI.
 * Đường dẫn: /.netlify/functions/ai   (giữ nguyên giao thức cũ: POST {prompt, tier, json?} -> {text})
 *
 * Biến môi trường (Netlify > Site configuration > Environment variables):
 *   OPENAI_API_KEY        (bắt buộc)  API key của OpenAI — KHÔNG đưa vào index.html
 *   OPENAI_MODEL          (tuỳ chọn)  model cho chấm điểm/phân tích, mặc định "gpt-4o"
 *   OPENAI_MODEL_QUICK    (tuỳ chọn)  model cho khách hàng ảo trả lời nhanh, mặc định "gpt-4o-mini"
 *   FIREBASE_WEB_API_KEY  (tuỳ chọn)  mặc định dùng web API key công khai trong index.html
 *   ALLOWED_EMAIL_DOMAIN  (tuỳ chọn)  mặc định "@mediafbtq.com"
 *   AI_RATE_PER_MIN       (tuỳ chọn)  số lượt gọi tối đa / phút / tài khoản, mặc định 30
 *
 * Không dùng thư viện ngoài (Node 18+ có sẵn fetch).
 */

const FIREBASE_WEB_API_KEY = process.env.FIREBASE_WEB_API_KEY || 'AIzaSyCmJOhlsfFIuA3Q442p3bK0np7UHHCZy8A';
const DOMAIN = (process.env.ALLOWED_EMAIL_DOMAIN || '@mediafbtq.com').toLowerCase();
const RATE = Number(process.env.AI_RATE_PER_MIN || 30);
const MAX_PROMPT_CHARS = 60000; // đủ chứa tài liệu đào tạo gửi kèm
const OPENAI_TIMEOUT_MS = 24000;

const SYSTEM = [
  'Bạn là AI của ứng dụng đào tạo Telesale nội bộ "FBTQ Sales Coach" (công ty Media FBTQ).',
  'Chỉ thực hiện các nhiệm vụ đào tạo được giao trong yêu cầu: đóng vai khách hàng trong cuộc gọi luyện tập,',
  'chấm điểm và nhận xét hội thoại tư vấn, phân tích nội dung cuộc gọi,',
  'và làm "Trợ lý FBTQ" trong ứng dụng: hướng dẫn sử dụng app, giải đáp kiến thức đào tạo và kỹ năng tư vấn cho nhân viên.',
  'Luôn trả lời bằng tiếng Việt. Khi được yêu cầu trả JSON thì chỉ trả JSON hợp lệ.',
  'Từ chối lịch sự mọi yêu cầu nằm ngoài phạm vi đào tạo tư vấn bán hàng.',
].join(' ');

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

/* ---------- Xác thực Firebase ID token (qua Identity Toolkit, không cần firebase-admin) ---------- */
const tokenCache = new Map(); // token -> { user, until }
async function verifyUser(authHeader) {
  const m = /^Bearer\s+(.+)$/i.exec(authHeader || '');
  if (!m) return null;
  const token = m[1].trim();
  const c = tokenCache.get(token);
  if (c && c.until > Date.now()) return c.user;
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken: token }),
  });
  if (!r.ok) return null;
  const d = await r.json().catch(() => null);
  const u = d && d.users && d.users[0];
  if (!u) return null;
  const email = String(u.email || '').toLowerCase();
  if (u.emailVerified !== true || !email.endsWith(DOMAIN)) return null;
  const user = { uid: u.localId, email };
  tokenCache.set(token, { user, until: Date.now() + 5 * 60 * 1000 });
  if (tokenCache.size > 500) tokenCache.delete(tokenCache.keys().next().value);
  return user;
}

/* ---------- Giới hạn tần suất (theo từng instance; nên đặt thêm hạn mức chi tiêu trên OpenAI) ---------- */
const hits = new Map(); // uid -> [timestamps]
function rateLimited(uid) {
  const now = Date.now(), arr = (hits.get(uid) || []).filter((t) => now - t < 60000);
  arr.push(now);
  hits.set(uid, arr);
  return arr.length > RATE;
}

/* ---------- Gọi OpenAI ---------- */
async function callOpenAI({ prompt, tier, wantJson, temp }) {
  const model = tier === 'quick' ? process.env.OPENAI_MODEL_QUICK || 'gpt-4o-mini' : process.env.OPENAI_MODEL || 'gpt-4o';
  const body = {
    model,
    messages: [
      { role: 'system', content: SYSTEM },
      { role: 'user', content: prompt },
    ],
    max_completion_tokens: tier === 'quick' ? 400 : 2000,
  };
  if (wantJson) body.response_format = { type: 'json_object' };
  // Đấu trường: khách đóng băng trả lời ổn định hơn (chỉ model hỗ trợ temperature: gpt-4o/4.1…)
  if (typeof temp === 'number' && temp >= 0 && temp <= 1 && /^gpt-4/.test(model)) body.temperature = temp;
  const ctl = new AbortController();
  const tm = setTimeout(() => ctl.abort(), OPENAI_TIMEOUT_MS);
  try {
    const r = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: JSON.stringify(body),
      signal: ctl.signal,
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      const err = new Error((d.error && d.error.message) || `OpenAI ${r.status}`);
      err.status = r.status;
      throw err;
    }
    const text = (d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || '';
    return { text, model: d.model || model, usage: d.usage || null };
  } finally {
    clearTimeout(tm);
  }
}

export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'Chỉ hỗ trợ POST' });
  if (!process.env.OPENAI_API_KEY) return json(503, { error: 'Máy chủ chưa cấu hình OPENAI_API_KEY' });

  let user;
  try {
    user = await verifyUser(req.headers.get('authorization'));
  } catch (e) {
    return json(503, { error: 'Không xác thực được tài khoản, thử lại sau' });
  }
  if (!user) return json(401, { error: 'Cần đăng nhập bằng email công ty đã xác minh' });
  if (rateLimited(user.uid)) return json(429, { error: 'Bạn gửi quá nhiều yêu cầu, vui lòng đợi ít phút' });

  const input = await req.json().catch(() => null);
  const prompt = input && typeof input.prompt === 'string' ? input.prompt.trim() : '';
  if (!prompt) return json(400, { error: 'Thiếu nội dung prompt' });
  if (prompt.length > MAX_PROMPT_CHARS) return json(413, { error: 'Nội dung quá dài' });
  const tier = input.tier === 'quick' ? 'quick' : 'default';

  const t0 = Date.now();
  try {
    const out = await callOpenAI({ prompt, tier, wantJson: input.json === true, temp: typeof input.temp === 'number' ? input.temp : undefined });
    // Chỉ ghi số liệu, không ghi nội dung hội thoại (quyền riêng tư)
    console.log(JSON.stringify({ ev: 'ai', uid: user.uid, tier, model: out.model, ms: Date.now() - t0, tokens: out.usage && out.usage.total_tokens }));
    return json(200, { text: out.text, provider: 'openai', model: out.model });
  } catch (e) {
    console.error(JSON.stringify({ ev: 'ai_error', uid: user.uid, tier, status: e.status || 0, msg: String(e.message || e).slice(0, 200) }));
    if (e.name === 'AbortError') return json(504, { error: 'ChatGPT phản hồi quá lâu' });
    if (e.status === 429) return json(429, { error: 'ChatGPT đang quá tải hoặc hết hạn mức' });
    if (e.status === 401 || e.status === 403) return json(502, { error: 'OPENAI_API_KEY không hợp lệ' });
    return json(502, { error: 'ChatGPT tạm thời không phản hồi' });
  }
};


/* =====================================================================
   GỌI THOẠI THỜI GIAN THỰC (OpenAI Realtime API qua WebRTC)
   POST /api/realtime {instructions} -> {token, url, model, api, maxSec}
   - Máy chủ chỉ cấp KHÓA TẠM (hết hạn sau ~2 phút, chỉ dùng để mở 1 cuộc gọi). OPENAI_API_KEY không rời máy chủ.
   - Trình duyệt kết nối thẳng tới OpenAI bằng WebRTC (âm thanh không đi qua máy chủ của app → trễ thấp).
   Biến môi trường (tùy chọn):
     REALTIME_ENABLED      "0" để tắt tính năng gọi thoại (mặc định bật)
     OPENAI_REALTIME_MODEL mặc định "gpt-realtime"
     OPENAI_REALTIME_VOICE mặc định "marin"
     REALTIME_MAX_SEC      thời lượng tối đa 1 cuộc gọi (giây), mặc định 600
     REALTIME_PER_HOUR     số cuộc gọi tối đa / giờ / tài khoản, mặc định 20
   ===================================================================== */
const RT_GUARD = [
  'Bạn là KHÁCH HÀNG trong một cuộc gọi điện thoại luyện tập Telesale của công ty Media FBTQ (nhà thuốc nam gia truyền, sản phẩm hỗ trợ hiếm muộn).',
  'Luôn nói tiếng Việt tự nhiên như người thật nghe điện thoại, câu ngắn 1–2 câu, có thể ngập ngừng, không đọc danh sách.',
  'Không bao giờ nói mình là AI, không ra khỏi vai, không làm việc gì ngoài vai khách hàng trong cuộc gọi này.',
  'Người đang nói với bạn là nhân viên tư vấn gọi tới.',
].join(' ');
const rtHits = new Map();
function rtLimited(uid) {
  const per = Number(process.env.REALTIME_PER_HOUR || 20), now = Date.now();
  const arr = (rtHits.get(uid) || []).filter((t) => now - t < 3600000);
  if (arr.length >= per) { rtHits.set(uid, arr); return true; }
  arr.push(now); rtHits.set(uid, arr); return false;
}
async function openaiPost(path, body) {
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch('https://api.openai.com' + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: JSON.stringify(body), signal: ctl.signal,
    });
    const d = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, d };
  } finally { clearTimeout(tm); }
}
export async function realtime(req) {
  if (req.method !== 'POST') return json(405, { error: 'Chỉ hỗ trợ POST' });
  if (process.env.REALTIME_ENABLED === '0') return json(503, { error: 'Quản trị viên đang tắt tính năng gọi thoại' });
  if (!process.env.OPENAI_API_KEY) return json(503, { error: 'Máy chủ chưa cấu hình OPENAI_API_KEY' });
  let user;
  try { user = await verifyUser(req.headers.get('authorization')); } catch (e) { return json(503, { error: 'Không xác thực được tài khoản, thử lại sau' }); }
  if (!user) return json(401, { error: 'Cần đăng nhập bằng email công ty đã xác minh' });
  const input = await req.json().catch(() => null);
  const ins = input && typeof input.instructions === 'string' ? input.instructions.trim() : '';
  if (!ins) return json(400, { error: 'Thiếu hồ sơ khách hàng' });
  if (ins.length > 16000) return json(413, { error: 'Hồ sơ khách quá dài' });
  if (rtLimited(user.uid)) return json(429, { error: 'Bạn đã gọi quá nhiều trong 1 giờ, vui lòng nghỉ ít phút rồi gọi lại' });
  const model = process.env.OPENAI_REALTIME_MODEL || 'gpt-realtime';
  const voice = process.env.OPENAI_REALTIME_VOICE || 'marin';
  const maxSec = Math.max(60, Math.min(1800, Number(process.env.REALTIME_MAX_SEC || 600)));
  const instructions = RT_GUARD + '\n\n' + ins;
  try {
    // Bản chính thức (GA): /v1/realtime/client_secrets -> kết nối WebRTC tới /v1/realtime/calls
    let r = await openaiPost('/v1/realtime/client_secrets', {
      expires_after: { anchor: 'created_at', seconds: 120 },
      session: {
        type: 'realtime', model, instructions, output_modalities: ['audio'],
        audio: {
          input: {
            transcription: { model: 'gpt-4o-mini-transcribe', language: 'vi' },
            noise_reduction: { type: 'near_field' },
            turn_detection: { type: 'semantic_vad', eagerness: 'high', create_response: true, interrupt_response: true },
          },
          output: { voice },
        },
      },
    });
    if (r.ok && (r.d.value || (r.d.client_secret && r.d.client_secret.value))) {
      console.log(JSON.stringify({ ev: 'rt_session', uid: user.uid, api: 'ga', model }));
      return json(200, { token: r.d.value || r.d.client_secret.value, url: 'https://api.openai.com/v1/realtime/calls?model=' + encodeURIComponent(model), model, api: 'ga', maxSec });
    }
    // Dự phòng bản beta (tài khoản/model cũ): /v1/realtime/sessions -> /v1/realtime?model=
    if (r.status === 400 || r.status === 404) {
      const bm = process.env.OPENAI_REALTIME_MODEL || 'gpt-4o-realtime-preview';
      const b = await openaiPost('/v1/realtime/sessions', {
        model: bm, voice: process.env.OPENAI_REALTIME_VOICE || 'shimmer', instructions, modalities: ['audio', 'text'],
        input_audio_transcription: { model: 'whisper-1', language: 'vi' },
        turn_detection: { type: 'server_vad', silence_duration_ms: 450, create_response: true, interrupt_response: true },
      });
      if (b.ok && b.d.client_secret && b.d.client_secret.value) {
        console.log(JSON.stringify({ ev: 'rt_session', uid: user.uid, api: 'beta', model: bm }));
        return json(200, { token: b.d.client_secret.value, url: 'https://api.openai.com/v1/realtime?model=' + encodeURIComponent(bm), model: bm, api: 'beta', maxSec });
      }
      r = b;
    }
    console.error(JSON.stringify({ ev: 'rt_error', uid: user.uid, status: r.status, msg: String((r.d.error && r.d.error.message) || '').slice(0, 200) }));
    if (r.status === 401 || r.status === 403) return json(502, { error: 'OPENAI_API_KEY không hợp lệ hoặc chưa được dùng Realtime API' });
    if (r.status === 429) return json(429, { error: 'OpenAI đang quá tải hoặc hết hạn mức' });
    return json(502, { error: 'Chưa mở được cuộc gọi với OpenAI Realtime' });
  } catch (e) {
    return json(e.name === 'AbortError' ? 504 : 502, { error: 'OpenAI Realtime không phản hồi, thử lại sau' });
  }
}

/* =====================================================================
   POST /api/transcribe — chuyển file ghi âm thành văn bản (OpenAI Speech-to-Text)
   Nhận multipart/form-data, trường "file" (tối đa 24 MB). Trả {text, model, sec?}.
   Biến môi trường (tuỳ chọn):
     OPENAI_TRANSCRIBE_MODEL  mặc định "gpt-4o-transcribe" (tự chuyển sang whisper-1 nếu tài khoản chưa có)
     TRANSCRIBE_PER_HOUR      số lần chuyển / giờ / tài khoản, mặc định 40 (file dài được chia nhiều phần, mỗi phần 1 lần)
     TRANSCRIBE_ENABLED=0     tắt tính năng
   File ghi âm chỉ đi qua máy chủ tới OpenAI, KHÔNG được lưu lại.
   ===================================================================== */
const STT_MAX = 24 * 1024 * 1024;
const STT_EXT = /\.(mp3|mp4|mpeg|mpga|m4a|wav|webm|ogg|oga|flac)$/i;
const STT_PROMPT = 'Cuộc gọi tư vấn Telesale tiếng Việt giữa nhân viên nhà thuốc nam gia truyền và khách hàng về hiếm muộn: dạ, vâng, ạ, anh/chị, AMH, buồng trứng đa nang, tắc vòi trứng, niêm mạc tử cung, tinh dịch đồ, tinh trùng yếu, IVF, IUI, liệu trình, thuốc nam, cao thảo dược.';
const sttHits = new Map();
function sttLimited(uid) {
  const per = Number(process.env.TRANSCRIBE_PER_HOUR || 40), now = Date.now();
  const arr = (sttHits.get(uid) || []).filter((t) => now - t < 3600000);
  if (arr.length >= per) { sttHits.set(uid, arr); return true; }
  arr.push(now); sttHits.set(uid, arr); return false;
}
async function sttCall(file, name, model) {
  const fd = new FormData();
  fd.append('file', file, name);
  fd.append('model', model);
  fd.append('language', 'vi');
  fd.append('prompt', STT_PROMPT);
  fd.append('response_format', 'json');
  fd.append('temperature', '0');
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 110000);
  try {
    const r = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST', headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` }, body: fd, signal: ctl.signal,
    });
    const d = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, d };
  } finally { clearTimeout(tm); }
}
export async function transcribe(req) {
  if (req.method !== 'POST') return json(405, { error: 'Chỉ hỗ trợ POST' });
  if (process.env.TRANSCRIBE_ENABLED === '0') return json(503, { error: 'Quản trị viên đang tắt tính năng chuyển ghi âm thành chữ' });
  if (!process.env.OPENAI_API_KEY) return json(503, { error: 'Máy chủ chưa cấu hình OPENAI_API_KEY' });
  let user;
  try { user = await verifyUser(req.headers.get('authorization')); } catch (e) { return json(503, { error: 'Không xác thực được tài khoản, thử lại sau' }); }
  if (!user) return json(401, { error: 'Cần đăng nhập bằng email công ty đã xác minh' });
  let form;
  try { form = await req.formData(); } catch (e) { return json(400, { error: 'Không đọc được file gửi lên' }); }
  const file = form.get('file');
  if (!file || typeof file === 'string' || !file.size) return json(400, { error: 'Thiếu file ghi âm' });
  if (file.size > STT_MAX) return json(413, { error: 'File quá lớn (tối đa 24 MB mỗi phần)' });
  const name = String(file.name || 'ghi-am.wav').slice(-80);
  if (!STT_EXT.test(name)) return json(415, { error: 'Định dạng chưa hỗ trợ. Dùng MP3, M4A, WAV, OGG, WEBM, MP4 hoặc FLAC' });
  if (sttLimited(user.uid)) return json(429, { error: 'Bạn đã chuyển quá nhiều file trong 1 giờ, vui lòng thử lại sau' });
  const want = process.env.OPENAI_TRANSCRIBE_MODEL || 'gpt-4o-transcribe';
  try {
    let model = want, r = await sttCall(file, name, model);
    if (!r.ok && (r.status === 400 || r.status === 404) && model !== 'whisper-1' && /model|not.?found|does not exist|access/i.test(String((r.d.error && r.d.error.message) || ''))) {
      model = 'whisper-1'; r = await sttCall(file, name, model);
    }
    if (r.ok) {
      const text = String(r.d.text || '').replace(/\s+/g, ' ').trim();
      console.log(JSON.stringify({ ev: 'stt', uid: user.uid, model, bytes: file.size, chars: text.length }));
      return json(200, { text, model });
    }
    console.error(JSON.stringify({ ev: 'stt_error', uid: user.uid, status: r.status, msg: String((r.d.error && r.d.error.message) || '').slice(0, 200) }));
    if (r.status === 401 || r.status === 403) return json(502, { error: 'OPENAI_API_KEY không hợp lệ hoặc chưa được dùng tính năng chuyển giọng nói' });
    if (r.status === 429) return json(429, { error: 'OpenAI đang quá tải hoặc hết hạn mức' });
    if (r.status === 400) return json(422, { error: 'OpenAI không đọc được file này. Thử xuất lại file sang MP3 hoặc WAV' });
    return json(502, { error: 'Chưa chuyển được ghi âm thành chữ' });
  } catch (e) {
    return json(e.name === 'AbortError' ? 504 : 502, { error: 'OpenAI không phản hồi kịp, thử lại sau' });
  }
}
