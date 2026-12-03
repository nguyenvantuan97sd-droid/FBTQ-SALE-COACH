/* =====================================================================
   FBTQ Sales Coach — Mức 3: GỌI THOẠI THỜI GIAN THỰC như điện thoại thật
   - OpenAI Realtime API qua WebRTC: AI nghe và nói trực tiếp, hai bên ngắt lời nhau được.
     Máy chủ (/api/realtime) chỉ cấp khóa tạm; âm thanh đi thẳng trình duyệt ↔ OpenAI.
   - Đồng hồ đếm giờ, giới hạn thời lượng (máy chủ quy định), nút tắt mic, nút kết thúc.
   - Đo niềm tin sau mỗi lượt (dùng lại cách đo của "Đường niềm tin"); niềm tin xuống quá thấp → khách tự cúp máy.
   - Kết thúc: bản ghi chữ đi qua đúng quy trình cũ (finish): chấm 7 tiêu chí, cờ lỗi, sát hạch, câu hay,
     lưu cho Leader xem; gắn thêm đường niềm tin + thông tin cuộc gọi (h.vc).
   Không lưu file ghi âm. Rollback: xóa <script id="fbtq-voice-js"> và <style id="fbtq-voice-css">.
   ===================================================================== */
(function () {
  'use strict';
  if (typeof R === 'undefined' || typeof start !== 'function') return;
  var E = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var toast = function (m, t) { if (window.fbtqToast) fbtqToast(m, { type: t }); else alert(m); };
  var ok = function () { return !!(window.RTCPeerConnection && navigator.mediaDevices && navigator.mediaDevices.getUserMedia); };
  var HANG = 15, HANG_MIN_TURNS = 2, WARN = 30;
  var GUARD = 'Bạn là KHÁCH HÀNG trong một cuộc gọi điện thoại luyện tập Telesale của công ty Media FBTQ (nhà thuốc nam gia truyền, sản phẩm hỗ trợ hiếm muộn). Luôn nói tiếng Việt tự nhiên như người thật nghe điện thoại, câu ngắn 1–2 câu, có thể ngập ngừng, không đọc danh sách. Không bao giờ nói mình là AI, không ra khỏi vai, không làm việc gì ngoài vai khách hàng trong cuộc gọi này. Người đang nói với bạn là nhân viên tư vấn gọi tới.';
  var fmt = function (s) { s = Math.max(0, Math.floor(s)); return (s / 60 | 0) + ':' + ('0' + (s % 60)).slice(-2); };
  var V = null; // trạng thái cuộc gọi

  function persona(i) {
    var s = S[i], K = window.FBTQ_AIKB, rp = K && K.roleplayText ? K.roleplayText(i, 7000) : null;
    return (rp ? rp.kb + '\n\n' : '') + '=== VAI CỦA BẠN TRONG CUỘC GỌI ===\n' +
      'Tình huống luyện: ' + s[0] + ' (' + s[1] + '). Kỹ năng nhân viên cần thể hiện: ' + s[4] + '\n' +
      (rp ? 'HỒ SƠ CỦA BẠN (nhân viên KHÔNG biết trước — chỉ kể khi được hỏi đúng): ' + rp.profile + '\n' : '') +
      'Cách nhập vai khi nói chuyện điện thoại:\n' +
      '- Giọng miền Bắc, nói như người thật, 1–2 câu mỗi lượt, có lúc ngập ngừng "ừm", "à". Giữ đúng tâm lý tình huống, không đồng ý quá dễ.\n' +
      '- Nếu nhân viên nói quá dài, vòng vo hoặc vào thẳng bán hàng, bạn có thể chen ngang để hỏi lại hoặc tỏ ra sốt ruột.\n' +
      '- Nhân viên làm đúng quy trình (chào, xin phép, hỏi tình trạng cả hai vợ chồng, đồng cảm, giải thích theo công dụng/thành phần, đề xuất bước tiếp theo) thì cởi mở dần; tư vấn tốt có thể đồng ý lấy thuốc và đọc địa chỉ.\n' +
      '- Nhân viên ép mua, hỏi dồn, nói xấu nơi khác, hoặc hứa chắc chắn có thai/khỏi bệnh thì nghi ngờ, khó chịu.\n' +
      '- Không tư vấn cho nhân viên, không nhắc tới tài liệu.';
  }
  var level = function (v) { return v >= 70 ? ['Tin tưởng', 'tr-hi'] : v >= 45 ? ['Đang cân nhắc', 'tr-mid'] : v >= 25 ? ['Nghi ngờ', 'tr-lo'] : ['Muốn cúp máy', 'tr-out']; };
  var trNow = function () { if (!V) return 35; for (var k = V.tr.p.length - 1; k >= 0; k--) if (typeof V.tr.p[k].v === 'number') return V.tr.p[k].v; return V.tr.b; };

  /* ---------- Giao diện cuộc gọi ---------- */
  R.vcall = function () {
    if (!V) { go('prac'); return; }
    var s = S[V.i], v = trNow(), L = level(v), last = V.tr.p[V.tr.p.length - 1];
    var st = V.state === 'connecting' ? 'Đang kết nối…' : V.state === 'live' ? 'Đang gọi' : V.state === 'ending' ? (V.hang ? '📵 Khách đã cúp máy' : 'Đang kết thúc…') : 'Đã kết thúc';
    $('#v').innerHTML = hd('📞 Gọi thoại: ' + E(s[0])) +
      '<section class="vc" aria-label="Cuộc gọi thoại">' +
      '<div class="vc-top"><div class="vc-who"><span class="vc-av' + (V.cSpeak ? ' talk' : '') + '" aria-hidden="true">' + E((V.name || 'K').trim().split(/\s+/).pop().charAt(0)) + '</span>' +
      '<div><b>' + E(V.name || 'Khách hàng') + '</b><small>' + E(s[1]) + '</small></div></div>' +
      '<div class="vc-clock"><span class="vc-dot ' + V.state + '"></span><span id="vc-st">' + st + '</span><b id="vc-t" aria-live="off">' + fmt(V.sec) + '</b><small>/ ' + fmt(V.max) + '</small></div></div>' +
      '<div class="vc-ind"><span class="vc-chip c' + (V.cSpeak ? ' on' : '') + '">🗣 Khách ' + (V.cSpeak ? 'đang nói' : 'đang nghe') + '</span><span class="vc-chip s' + (V.sSpeak ? ' on' : '') + '">🎙 Bạn ' + (V.muted ? 'đã tắt mic' : V.sSpeak ? 'đang nói' : 'mic đang bật') + '</span>' + (V.cuts ? '<span class="vc-chip x">Ngắt lời: ' + V.cuts + '</span>' : '') + '</div>' +
      '<div class="tr-live vc-tr"><div class="tr-live-h"><b>💗 Niềm tin của khách</b><span class="tr-lv ' + L[1] + '">' + v + '/100 · ' + L[0] + '</span>' + (V.pend ? '<span class="tr-wait">đang đo…</span>' : '') + '</div><div class="tr-meter"><i class="' + L[1] + '" style="width:' + v + '%"></i></div>' +
      (last && last.w ? '<div class="tr-why">' + E(last.w) + '</div>' : '<div class="tr-why mu">Khách mới nghe máy. Niềm tin dưới ' + HANG + ' thì khách sẽ tự cúp máy.</div>') + '</div>' +
      '<ol class="vc-tx" id="vc-tx" aria-live="polite" aria-label="Bản ghi chữ cuộc gọi">' + V.lines.filter(function (l) { return l.t || l.live; }).map(function (l) { return '<li class="' + l.r + '"><small>' + (l.r === 's' ? 'Bạn' : 'Khách') + '</small><span>' + E(l.t || l.live) + (l.t ? '' : '…') + '</span></li>'; }).join('') + '</ol>' +
      (V.err ? '<div class="flag">' + E(V.err) + '</div>' : '') +
      '<div class="vc-ctl">' + (V.state === 'live' ? '<button type="button" class="vc-b mic' + (V.muted ? ' off' : '') + '" onclick="FBTQVoice.mute()" aria-pressed="' + !!V.muted + '">' + (V.muted ? '🔇 Bật mic' : '🎙 Tắt mic') + '</button>' : '') +
      '<button type="button" class="vc-b end" onclick="FBTQVoice.end()"' + (V.state === 'ending' ? ' disabled' : '') + '>' + (V.state === 'connecting' ? '✕ Hủy cuộc gọi' : '📵 Kết thúc & chấm điểm') + '</button></div>' +
      '<p class="vc-note">Nói chuyện tự nhiên như gọi điện thật: bạn có thể ngắt lời khách và khách cũng có thể chen ngang. Âm thanh được gửi thẳng tới OpenAI để xử lý, app không lưu file ghi âm — chỉ lưu bản ghi chữ để chấm điểm. Đeo tai nghe để tránh tiếng vọng.</p></section>';
    var tx = document.getElementById('vc-tx'); if (tx) tx.scrollTop = tx.scrollHeight;
  };
  var paint = function () { if (page === 'vcall') R.vcall(); };
  var tick = function () { var t = document.getElementById('vc-t'); if (t && V) t.textContent = fmt(V.sec); };

  /* ---------- Bắt đầu cuộc gọi ---------- */
  async function call(i) {
    if (V) return toast('Đang có một cuộc gọi.', 'bad');
    if (!ok()) return toast('Trình duyệt này chưa hỗ trợ gọi thoại. Hãy dùng Chrome, Edge hoặc Safari bản mới.', 'bad');
    start(i); // dùng lại khởi tạo buổi luyện (hồ sơ khách ảo, đồng hồ, trạng thái)
    var K = window.FBTQ_AIKB, care = K && K.isCare && K.isCare(i), pf = K && K.profile && K.profile();
    V = { i: i, state: 'connecting', sec: 0, max: 600, lines: [], byId: {}, tr: { b: care ? 60 : 35, p: [] }, chain: Promise.resolve(), pend: 0, cuts: 0, name: pf ? pf.n : 'Khách hàng', t0: Date.now(), base: '' };
    page = 'vcall'; $('#nav').innerHTML = navHTML('prac'); paint();
    var me = V;
    try {
      me.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) { return fail(me, /NotAllowed|Permission/i.test(e && (e.name || e.message)) ? 'Bạn chưa cho phép dùng micro. Bấm biểu tượng ổ khóa cạnh địa chỉ web → cho phép Micro, rồi gọi lại.' : 'Không mở được micro. Kiểm tra tai nghe/micro rồi thử lại.'); }
    if (V !== me) return stopMedia(me);
    me.base = persona(i);
    var tok;
    try {
      var u = auth.currentUser, idt = await u.getIdToken();
      var r = await fetch('/api/realtime', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + idt }, body: JSON.stringify({ instructions: me.base }) });
      tok = await r.json().catch(function () { return {}; });
      if (!r.ok) return fail(me, tok.error || 'Chưa mở được cuộc gọi (mã ' + r.status + ').');
    } catch (e) { return fail(me, 'Không kết nối được máy chủ, kiểm tra mạng.'); }
    if (V !== me) return stopMedia(me);
    me.api = tok.api; me.max = tok.maxSec || 600; me.model = tok.model;
    try {
      var pc = me.pc = new RTCPeerConnection();
      me.audio = document.createElement('audio'); me.audio.autoplay = true; me.audio.setAttribute('playsinline', '');
      pc.ontrack = function (e) { me.audio.srcObject = e.streams[0]; };
      me.mic.getTracks().forEach(function (t) { pc.addTrack(t, me.mic); });
      var dc = me.dc = pc.createDataChannel('oai-events');
      dc.onmessage = function (e) { var m; try { m = JSON.parse(e.data); } catch (x) { return; } onEvent(me, m); };
      dc.onopen = function () { onOpen(me); };
      pc.onconnectionstatechange = function () { if (V === me && /failed|disconnected/.test(pc.connectionState) && me.state === 'live') fail(me, 'Mất kết nối cuộc gọi. Phần đã nói vẫn được chấm nếu bạn bấm “Kết thúc & chấm điểm”.', true); };
      var offer = await pc.createOffer(); await pc.setLocalDescription(offer);
      var a = await fetch(tok.url, { method: 'POST', body: offer.sdp, headers: { Authorization: 'Bearer ' + tok.token, 'Content-Type': 'application/sdp' } });
      if (!a.ok) return fail(me, 'OpenAI từ chối kết nối thoại (mã ' + a.status + ').');
      await pc.setRemoteDescription({ type: 'answer', sdp: await a.text() });
    } catch (e) { return fail(me, 'Không thiết lập được kết nối thoại. Thử lại hoặc đổi mạng.'); }
  }
  function send(me, o) { try { if (me.dc && me.dc.readyState === 'open') me.dc.send(JSON.stringify(o)); } catch (e) {} }
  function onOpen(me) {
    if (V !== me) return;
    me.state = 'live'; me.t0 = Date.now();
    me.timer = setInterval(function () {
      if (V !== me) return clearInterval(me.timer);
      me.sec = (Date.now() - me.t0) / 1000; tick();
      if (!me.warned && me.sec >= me.max - WARN) { me.warned = 1; toast('Còn ' + WARN + ' giây là hết thời lượng cuộc gọi.', 'bad'); }
      if (me.sec >= me.max) end('time');
    }, 500);
    // Khách nhấc máy trước (như cuộc gọi thật)
    send(me, { type: 'response.create', response: { instructions: 'Bạn vừa nhấc máy. Nói đúng một câu chào ngắn, ví dụ: "' + String(S[me.i][2] || 'Alo, ai đấy ạ?').replace(/"/g, '') + '"' } });
    paint();
  }
  function line(me, id, r) {
    var l = id && me.byId[id];
    if (!l) { l = { id: id || 'x' + me.lines.length, r: r, t: '', live: '' }; me.lines.push(l); if (id) me.byId[id] = l; }
    return l;
  }
  function onEvent(me, m) {
    if (V !== me) return;
    var t = m.type || '';
    if (t === 'conversation.item.created' || t === 'conversation.item.added') { var it = m.item || {}; if (it.type === 'message' && (it.role === 'user' || it.role === 'assistant')) line(me, it.id, it.role === 'user' ? 's' : 'c'); return; }
    if (t === 'input_audio_buffer.speech_started') { if (me.cSpeak) { me.cuts++; } me.sSpeak = true; paint(); return; }
    if (t === 'input_audio_buffer.speech_stopped') { me.sSpeak = false; paint(); return; }
    if (t === 'output_audio_buffer.started' || t === 'response.created') { me.cSpeak = true; paint(); return; }
    if (t === 'output_audio_buffer.stopped' || t === 'output_audio_buffer.cleared') { me.cSpeak = false; if (me.hang && me.hangAsked) end('hang'); else paint(); return; }
    if (t === 'conversation.item.input_audio_transcription.completed') { var l = line(me, m.item_id, 's'); l.t = String(m.transcript || '').trim(); paint(); return; }
    if (t === 'response.audio_transcript.delta' || t === 'response.output_audio_transcript.delta') { var c = line(me, m.item_id, 'c'); c.live = (c.live || '') + (m.delta || ''); paint(); return; }
    if (t === 'response.audio_transcript.done' || t === 'response.output_audio_transcript.done') { var d = line(me, m.item_id, 'c'); d.t = String(m.transcript || d.live || '').trim(); paint(); measure(me); return; }
    if (t === 'response.done') { if (!me.api || me.api === 'beta') me.cSpeak = false; if (me.hang && me.hangAsked) { setTimeout(function () { if (V === me) end('hang'); }, 2500); } paint(); return; }
    if (t === 'error') { var msg = (m.error && m.error.message) || ''; if (!/cancel|no active response/i.test(msg)) { me.err = 'OpenAI báo lỗi: ' + msg.slice(0, 160); paint(); } }
  }

  /* ---------- Đo niềm tin sau mỗi lượt + khách tự cúp máy ---------- */
  function measure(me) {
    // lượt nhân viên gần nhất chưa đo, có câu trả lời của khách phía sau
    var L = me.lines.filter(function (l) { return l.t; }), k = 0, idx = -1;
    L.forEach(function (l, j) { if (l.r === 's') { k++; if (!l.m && L.slice(j + 1).some(function (x) { return x.r === 'c'; })) { idx = j; } } });
    if (idx < 0) return;
    var sl = L[idx]; sl.m = 1; var turnK = L.slice(0, idx + 1).filter(function (l) { return l.r === 's'; }).length;
    var slot = { v: null, w: '', q: sl.t.slice(0, 160) }; me.tr.p[turnK - 1] = slot; me.pend++; paint();
    var tr = L.map(function (l) { return (l.r === 's' ? 'Nhân viên: ' : 'Khách: ') + l.t; }).join('\n'), prev = trNow();
    var s = S[me.i];
    var pr = 'Bạn là chuyên gia đánh giá tâm lý khách hàng trong cuộc gọi Telesale của nhà thuốc nam gia truyền (sản phẩm hỗ trợ hiếm muộn), dùng để đào tạo nhân viên.\nTình huống: ' + s[0] + ' (' + s[1] + ').\n' +
      'Mức niềm tin của khách với nhân viên TRƯỚC lượt này: ' + prev + '/100.\nThang điểm: 0 = muốn cúp máy, 50 = trung lập, 100 = rất tin.\n' +
      'Tăng khi nhân viên: chào hỏi lịch sự, xin phép, hỏi han tình trạng cả hai vợ chồng, lắng nghe, đồng cảm, trả lời đúng câu hỏi, minh bạch. Giảm khi: vào thẳng bán hàng, hỏi dồn, ép mua, né câu hỏi, ngắt lời khách liên tục, nói xấu nơi khác; hứa chắc khỏi bệnh/có thai phải giảm mạnh.\n' +
      'Căn cứ vào lượt nói thứ ' + turnK + ' của nhân viên và câu khách đáp. Mỗi lượt thường thay đổi -25 đến +20.\n' +
      'Trả về DUY NHẤT JSON: {"trust": số 0-100, "why": "lý do tối đa 15 từ"}\n\nHội thoại (bản ghi chữ cuộc gọi):\n' + tr;
    me.chain = me.chain.then(async function () {
      try { var r = await cl.sample(pr, { cache: false, modelTier: 'quick' }), x = String((r && r.text) || '').replace(/```json|```/g, ''), a = x.indexOf('{'), z = x.lastIndexOf('}'); var j = JSON.parse(x.slice(a, z + 1)), v = Math.round(Number(j.trust)); if (isFinite(v)) { slot.v = Math.max(0, Math.min(100, v)); slot.w = String(j.why || '').slice(0, 140); } } catch (e) {}
    }).then(function () {
      me.pend = Math.max(0, me.pend - 1); if (V !== me) return;
      var v = trNow();
      if (typeof slot.v === 'number') send(me, sessionUpdate(me, me.base + '\n\n[Cập nhật trong cuộc gọi] Mức tin tưởng hiện tại của bạn với nhân viên: ' + v + '/100 (' + level(v)[0] + '). Cư xử đúng với mức này.'));
      if (typeof slot.v === 'number' && v < HANG && turnK >= HANG_MIN_TURNS && !me.hang && me.state === 'live') hangUp(me);
      paint();
    });
  }
  var sessionUpdate = function (me, ins) { var s = { instructions: GUARD + '\n\n' + ins }; if (me.api !== 'beta') s.type = 'realtime'; return { type: 'session.update', session: s }; };
  function hangUp(me) {
    me.hang = true; me.hangAsked = true;
    send(me, { type: 'response.cancel' });
    send(me, { type: 'response.create', response: { instructions: 'Bạn đã hết kiên nhẫn và không còn tin nhân viên. Nói đúng 1 câu ngắn rằng bạn không có nhu cầu nữa và chào để cúp máy. Không hỏi thêm gì.' } });
    toast('Niềm tin của khách xuống dưới ' + HANG + ': khách đang cúp máy…', 'bad');
    me.hangTimer = setTimeout(function () { if (V === me) end('hang'); }, 9000); // phòng khi không nhận được sự kiện kết thúc
  }

  /* ---------- Kết thúc + chấm điểm bằng quy trình có sẵn ---------- */
  function stopMedia(me) {
    try { clearInterval(me.timer); clearTimeout(me.hangTimer); } catch (e) {}
    try { if (me.dc) me.dc.close(); } catch (e) {}
    try { if (me.pc) me.pc.close(); } catch (e) {}
    try { if (me.mic) me.mic.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    try { if (me.audio) { me.audio.srcObject = null; } } catch (e) {}
  }
  function fail(me, msg, keep) {
    if (V !== me) return;
    me.err = msg;
    if (!keep) { stopMedia(me); me.state = 'failed'; }
    paint();
    if (!keep) { var b = document.querySelector('.vc-b.end'); if (b) { b.textContent = '← Quay lại Luyện tập'; b.onclick = function () { V = null; go('prac'); }; } }
  }
  async function end(reason) {
    var me = V; if (!me || me.state === 'ending' || me.state === 'done') return;
    if (me.state !== 'live' && me.state !== 'connecting') { V = null; stopMedia(me); go('prac'); return; }
    if (me.state === 'connecting') { stopMedia(me); V = null; go('prac'); return; }
    me.state = 'ending'; if (reason === 'hang') me.hang = true; paint();
    var sec = Math.round((Date.now() - me.t0) / 1000);
    stopMedia(me);
    await Promise.race([me.chain, new Promise(function (r) { setTimeout(r, 8000); })]);
    var L = me.lines.filter(function (l) { return l.t; });
    if (!L.some(function (l) { return l.r === 's'; })) { V = null; toast('Bạn chưa nói câu nào nên chưa chấm điểm được.', 'bad'); go('prac'); return; }
    if (L[0].r !== 'c') L.unshift({ r: 'c', t: String(S[me.i][2] || 'Alo?') });
    // nạp bản ghi chữ vào phiên luyện hiện tại rồi chạy đúng quy trình chấm điểm cũ
    msgs = L.map(function (l) { return [l.r, E(l.t)]; });
    turn = L.filter(function (l) { return l.r === 's'; }).length; cur = me.i; t0 = me.t0;
    me.state = 'done'; V = null; page = 'chat';
    var before = st.hist[0];
    try { await finish(); } catch (e) {}
    var h = st.hist[0];
    if (h && h !== before) {
      var p = []; for (var k = 0; k < me.tr.p.length; k++) { var x = me.tr.p[k] || {}; p.push({ v: typeof x.v === 'number' ? x.v : null, w: x.w || '', q: x.q || '' }); }
      if (p.some(function (x) { return typeof x.v === 'number'; })) h.tr = { b: me.tr.b, p: p };
      h.vc = { sec: sec, hang: !!me.hang, cuts: me.cuts, api: me.api || '', end: reason === 'time' ? 'time' : me.hang ? 'hang' : 'staff' };
      h.dur = Math.max(1, Math.round(sec / 60));
      sync(); show(0);
    }
  }
  function mute() { if (!V || !V.mic) return; V.muted = !V.muted; V.mic.getAudioTracks().forEach(function (t) { t.enabled = !V.muted; }); if (V.muted) V.sSpeak = false; paint(); }
  window.FBTQVoice = { call: call, end: function () { end('staff'); }, mute: mute, active: function () { return !!V; }, _state: function () { return V; } };

  // Rời trang giữa cuộc gọi: dừng mic + đóng kết nối (không chấm)
  var _go = go;
  go = function (p) { if (V && p !== 'vcall' && V.state !== 'ending') { var me = V; V = null; stopMedia(me); toast('Đã dừng cuộc gọi thoại.', 'ok'); } return _go.apply(this, arguments); };

  /* ---------- Nút "📞 Gọi thoại" ở trang Luyện tập + nhãn trên phiếu kết quả ---------- */
  var _prac = R.prac;
  R.prac = function () {
    var r = _prac.apply(this, arguments);
    if (!ok()) return r;
    document.querySelectorAll('#v .card .sc').forEach(function (row) {
      var b = row.querySelector('button[onclick^="start("]'); if (!b || row.querySelector('.vc-go')) return;
      var i = +(/start\((\d+)\)/.exec(b.getAttribute('onclick')) || [])[1];
      b.insertAdjacentHTML('beforebegin', '<button type="button" class="btn g vc-go" onclick="FBTQVoice.call(' + i + ')" title="Gọi thoại thời gian thực như điện thoại thật">📞 Gọi thoại</button>');
    });
    return r;
  };
  var _show = show;
  show = function (i) {
    var r = _show.apply(this, arguments), h = st.hist[i];
    if (h && h.vc) { var big = document.querySelector('#v .card .big'); if (big && !document.querySelector('.vc-badge')) big.insertAdjacentHTML('beforebegin', '<p class="vc-badge">📞 Cuộc gọi thoại · ' + fmt(h.vc.sec) + (h.vc.end === 'hang' ? ' · <b>Khách đã cúp máy</b> vì niềm tin quá thấp' : h.vc.end === 'time' ? ' · hết thời lượng' : '') + (h.vc.cuts ? ' · ngắt lời khách ' + h.vc.cuts + ' lần' : '') + '</p>'); }
    return r;
  };
  window.FBTQ_vcLabel = function (h) { return h && h.vc ? '📞 Gọi thoại ' + fmt(h.vc.sec) + (h.vc.end === 'hang' ? ' · khách cúp máy' : '') : ''; };
})();
