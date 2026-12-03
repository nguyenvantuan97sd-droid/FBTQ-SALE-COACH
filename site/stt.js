/* =====================================================================
   FBTQ Sales Coach — Tải file ghi âm: tự chuyển giọng nói thành chữ (AI)
   Áp dụng cho 3 chỗ "📁 Tải file ghi âm": phòng luyện (voice), ghi âm tư vấn trực tiếp,
   Phân tích cuộc gọi. File gửi tới /api/transcribe (OpenAI Speech-to-Text, tiếng Việt),
   kết quả điền vào ô nội dung để nhân viên đọc lại, sửa rồi bấm phân tích như cũ.
   - File ≤ 24 MB, ≤ 10 phút, đúng định dạng → gửi nguyên file.
   - File dài/lớn/định dạng lạ (AAC, OPUS…) → trình duyệt đổi sang WAV 16 kHz và chia phần 5 phút.
   Không lưu file ghi âm. Rollback: xóa <script id="fbtq-stt-js"> và <style id="fbtq-stt-css">.
   ===================================================================== */
(function () {
  'use strict';
  if (typeof fileToRec !== 'function') return;
  var E = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var MAXB = 24 * 1024 * 1024, ONE = 600, PART = 300, RATE = 16000;
  var EXT = /\.(mp3|mp4|mpeg|mpga|m4a|wav|webm|ogg|oga|flac)$/i;
  var OLD = 'File tải lên không tự chuyển';

  /* ---------- Chuẩn bị file: nguyên file hoặc chia phần WAV ---------- */
  function wav(f32) {
    var n = f32.length, b = new ArrayBuffer(44 + n * 2), v = new DataView(b), w = function (o, s) { for (var i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
    for (var i = 0, o = 44; i < n; i++, o += 2) { var x = Math.max(-1, Math.min(1, f32[i])); v.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7fff, true); }
    return new Blob([b], { type: 'audio/wav' });
  }
  async function parts(file, dur) {
    if (file.size <= MAXB && dur <= ONE && EXT.test(file.name || '')) return [{ blob: file, name: file.name }];
    var ac = new (window.AudioContext || window.webkitAudioContext)(), buf;
    try { buf = await ac.decodeAudioData(await file.arrayBuffer()); } finally { try { ac.close(); } catch (e) {} }
    var out = [], n = Math.max(1, Math.ceil(buf.duration / PART));
    for (var k = 0; k < n; k++) {
      var len = Math.min(PART, buf.duration - k * PART); if (len < 0.3) break;
      var oc = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, Math.ceil(len * RATE), RATE), src = oc.createBufferSource();
      src.buffer = buf; src.connect(oc.destination); src.start(0, k * PART, len);
      var r = await oc.startRendering();
      out.push({ blob: wav(r.getChannelData(0)), name: 'phan-' + (k + 1) + '.wav' });
    }
    return out;
  }
  async function send(p) {
    var u = auth && auth.currentUser; if (!u) throw new Error('Cần đăng nhập lại.');
    var fd = new FormData(); fd.append('file', p.blob, p.name);
    var ctl = new AbortController(), tm = setTimeout(function () { ctl.abort(); }, 150000), r, d;
    try { r = await fetch('/api/transcribe', { method: 'POST', headers: { Authorization: 'Bearer ' + (await u.getIdToken()) }, body: fd, signal: ctl.signal }); }
    catch (e) { throw new Error(e.name === 'AbortError' ? 'Quá thời gian chờ chuyển ghi âm.' : 'Không kết nối được máy chủ, kiểm tra mạng.'); }
    finally { clearTimeout(tm); }
    d = await r.json().catch(function () { return {}; });
    if (r.status === 404) throw new Error('Máy chủ chưa có chức năng chuyển ghi âm (/api/transcribe). Hãy cập nhật bản web mới nhất.');
    if (!r.ok) throw new Error(d.error || 'Chưa chuyển được ghi âm (mã ' + r.status + ').');
    return String(d.text || '').trim();
  }
  async function run(rec) {
    rec.stt = { st: 'busy', i: 0, n: 0 }; paint(rec);
    try {
      var P = await parts(rec.file, rec.dur), L = [];
      rec.stt.n = P.length; paint(rec);
      for (var i = 0; i < P.length; i++) { rec.stt.i = i + 1; paint(rec); var t = await send(P[i]); if (t) L.push(t); }
      var text = L.join(' ').trim();
      if (!text) throw new Error('Không nghe ra lời nói trong file (file im lặng hoặc quá nhỏ).');
      rec.stt = { st: 'done', w: text.split(/\s+/).length }; fill(rec, text);
    } catch (e) { rec.stt = { st: 'err', msg: (e && e.message) || 'Lỗi không xác định.' }; }
    paint(rec);
  }

  /* ---------- Gắn vào 3 chỗ tải file ---------- */
  // where: 'rc' (ghi âm tư vấn), 'vp' (voice trong phòng luyện), 'pc' (phân tích cuộc gọi)
  var CUR = { rc: null, vp: null, pc: null };
  var _f2r = fileToRec;
  fileToRec = async function (f) { var r = await _f2r.apply(this, arguments); if (r) r.file = f; return r; };
  var live = function (rec) { return (rec.where === 'rc' && typeof cv !== 'undefined' && cv === rec) || (rec.where === 'vp' && typeof vpv !== 'undefined' && vpv === rec) || (rec.where === 'pc' && typeof pv !== 'undefined' && pv === rec); };
  function hook(name, where, get) {
    var o = window[name]; if (typeof o !== 'function') return;
    window[name] = async function () {
      var res = await o.apply(this, arguments), rec = get();
      if (rec && rec.up && rec.file && !rec.stt) { rec.where = where; CUR[where] = rec; run(rec); }
      return res;
    };
  }
  hook('upRec', 'rc', function () { return typeof cv !== 'undefined' ? cv : null; });
  hook('upVoice', 'vp', function () { return typeof vpv !== 'undefined' ? vpv : null; });
  hook('pcUp', 'pc', function () { return typeof pv !== 'undefined' ? pv : null; });

  var box = { rc: 'rc', vp: 'vp', pc: 'pcr' };
  var ta = { rc: 'ctx', vp: 'vt', pc: 'pct' };
  function fill(rec, text) {
    if (!live(rec)) return;
    var el = document.getElementById(ta[rec.where]);
    if (rec.where === 'pc') { if (el) el.value = el.value.trim() ? el.value.trim() + '\n' + text : text; return; }
    if (!el || !el.value.trim()) { rec.txt = text; if (el) el.value = text; }
    else { rec.txt = el.value.trim() + ' ' + text; el.value = rec.txt; }
  }
  function noteHTML(rec) {
    var s = rec.stt || {};
    if (s.st === 'busy') return '<div class="stt-n busy" role="status"><span class="stt-sp" aria-hidden="true"></span>Đang chuyển giọng nói trong file thành chữ' + (s.n > 1 ? ' · phần ' + s.i + '/' + s.n : '') + '… File ' + Math.max(1, Math.round(rec.dur / 60)) + ' phút có thể mất ' + (rec.dur > 300 ? 'vài phút' : 'khoảng 10–40 giây') + '.</div>';
    if (s.st === 'done') return '<div class="stt-n ok" role="status">✅ AI đã chuyển file thành chữ (' + s.w + ' từ) vào ô bên dưới. Đọc lại, sửa chỗ nghe sai (tên riêng, số liệu) rồi bấm phân tích.</div>';
    if (s.st === 'err') return '<div class="stt-n err" role="alert">⚠️ ' + E(s.msg) + ' Bạn vẫn có thể gõ hoặc dán nội dung vào ô bên dưới. <button type="button" class="btn g sm" onclick="FBTQStt.retry(\'' + rec.where + '\')">Thử lại</button></div>';
    return '';
  }
  function paint(rec) {
    if (!live(rec)) return;
    var b = document.getElementById(box[rec.where]); if (!b) return;
    var old = b.querySelector('.stt-n');
    if (!old) [].forEach.call(b.querySelectorAll('p.sub'), function (p) { if ((p.textContent || '').indexOf(OLD) === 0) old = p; });
    var html = noteHTML(rec); if (!html) return;
    if (old) old.outerHTML = html;
    else { var a = b.querySelector('audio'); if (a) a.insertAdjacentHTML('afterend', html); }
    var dis = rec.stt && rec.stt.st === 'busy';
    var btn = rec.where === 'rc' ? b.querySelector('button[onclick^="analyzeRec"]') : rec.where === 'vp' ? b.querySelector('button[onclick^="micSend"]') : document.getElementById('pcgo');
    if (btn) { btn.disabled = dis; btn.title = dis ? 'Đang chuyển ghi âm thành chữ…' : ''; }
  }
  // Vẽ lại khung (ví dụ khi đổi trang rồi quay lại) → giữ đúng trạng thái
  ['rcDraw', 'vpDraw', 'pcDraw'].forEach(function (n, k) {
    var o = window[n], w = ['rc', 'vp', 'pc'][k]; if (typeof o !== 'function') return;
    window[n] = function () { var r = o.apply(this, arguments); var rec = CUR[w]; if (rec && rec.stt) paint(rec); return r; };
  });
  window.FBTQStt = { retry: function (w) { var rec = CUR[w]; if (rec && live(rec)) run(rec); }, _parts: parts, _wav: wav };
})();
