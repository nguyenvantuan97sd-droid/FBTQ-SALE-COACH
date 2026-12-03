/* =====================================================================
   FBTQ Sales Coach — "Đường niềm tin" của khách theo thời gian thực
   - Sau mỗi lượt khách ảo trả lời, một lệnh AI riêng (chạy ngầm, model nhanh)
     chấm mức niềm tin 0–100 của khách và lý do ngắn.
     Không sửa lời khách ảo, không sửa phần chấm điểm.
   - Phòng luyện: thanh niềm tin hiện tại + thay đổi của lượt vừa rồi.
   - Phiếu kết quả (nhân viên) và trang Buổi luyện tập (Leader): đường niềm tin,
     câu làm khách quay lưng nhiều nhất, câu kéo khách lại nhiều nhất, chi tiết từng lượt.
   - Lượt nào AI không đo được thì để trống, không tự bịa số.
   Rollback: xoá khối <script id="fbtq-trust-js"> và <style id="fbtq-trust-css">.
   ===================================================================== */
(function () {
  'use strict';
  if (typeof R === 'undefined' || typeof deliver !== 'function' || typeof finish !== 'function' || typeof show !== 'function') return;
  var E = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var plain = function (h) { var d = document.createElement('div'); d.innerHTML = String(h || ''); return (d.textContent || '').replace(/\s+/g, ' ').trim(); };
  var K = window.FBTQ_AIKB || {};
  var careOf = function (i) { try { return !!(K.isCare && K.isCare(i)); } catch (e) { return false; } };
  var MAXP = 40, WAIT_MS = 9000;

  /* ---------- 1. Trạng thái buổi luyện ---------- */
  var TR = null, chain = Promise.resolve(), pending = 0;
  function reset() { TR = { sid: Date.now() + Math.random(), s: cur, b: careOf(cur) ? 60 : 35, p: [] }; chain = Promise.resolve(); pending = 0; }
  var _start = start;
  start = function () { var r = _start.apply(this, arguments); reset(); paintLive(); return r; };
  var last = function (t) { for (var k = t.p.length - 1; k >= 0; k--) if (t.p[k] && typeof t.p[k].v === 'number') return t.p[k].v; return t.b; };
  window.FBTQ_trustNow = function () { return TR; };

  /* ---------- 2. Đo niềm tin sau mỗi lượt khách trả lời ---------- */
  function prompt(t, k, tr, prev) {
    var s = S[t.s] || ['', '', '', '', ''];
    var pf = ''; try { pf = K.profileText ? K.profileText() : ''; } catch (e) {}
    return 'Bạn là chuyên gia đánh giá tâm lý khách hàng trong cuộc gọi Telesale của nhà thuốc nam gia truyền (sản phẩm hỗ trợ hiếm muộn), dùng để đào tạo nhân viên.\n' +
      'Tình huống: ' + s[0] + ' (' + s[1] + ').' + (pf ? '\nHồ sơ khách: ' + pf : '') + '\n' +
      'Mức niềm tin của khách với nhân viên TRƯỚC lượt này: ' + prev + '/100.\n' +
      'Thang điểm: 0 = muốn cúp máy, hoàn toàn không tin; 50 = trung lập, còn nghi ngờ; 100 = rất tin, sẵn sàng làm theo tư vấn.\n' +
      'Tăng khi nhân viên: chào hỏi lịch sự, xin phép, hỏi han tình trạng cả hai vợ chồng, lắng nghe, đồng cảm, trả lời đúng câu khách hỏi, giải thích rõ theo công dụng và thành phần, minh bạch.\n' +
      'Giảm khi nhân viên: vào thẳng giá hoặc bán hàng, hỏi dồn, ép mua, nói chung chung, né câu hỏi, ngắt lời, nói xấu nơi khác; hứa chắc chắn khỏi bệnh/có thai/hiệu quả 100% là vi phạm tuân thủ, phải giảm mạnh.\n' +
      'Căn cứ chủ yếu vào lượt nói CUỐI của nhân viên (lượt thứ ' + k + ') và câu khách vừa đáp. Mỗi lượt thường thay đổi trong khoảng -25 đến +20; giữ nguyên nếu lượt nói không ảnh hưởng.\n' +
      'Trả về DUY NHẤT JSON: {"trust": số nguyên 0-100, "why": "lý do ngắn tối đa 15 từ, nêu hành vi cụ thể của nhân viên, không ghi số điểm"}\n\nHội thoại:\n' + tr;
  }
  function parse(text) {
    var t = String(text || '').replace(/```json|```/g, ''), a = t.indexOf('{'), z = t.lastIndexOf('}');
    if (a < 0 || z <= a) return null;
    try { var j = JSON.parse(t.slice(a, z + 1)), v = Math.round(Number(j.trust)); if (!isFinite(v)) return null; return { v: Math.max(0, Math.min(100, v)), w: String(j.why || '').replace(/\s+/g, ' ').trim().slice(0, 140) }; } catch (e) { return null; }
  }
  function measure(t, k, q, tr) {
    var slot = { v: null, w: '', q: q.slice(0, 160) };
    t.p[k - 1] = slot;
    pending++; paintLive();
    chain = chain.then(async function () {
      if (TR !== t) return;
      var out = null;
      try { var r = await cl.sample(prompt(t, k, tr, last({ b: t.b, p: t.p.slice(0, k - 1) })), { cache: false, modelTier: 'quick' }); out = parse(r && r.text); } catch (e) { out = null; }
      if (out) { slot.v = out.v; slot.w = out.w; } else slot.err = 1;
    }).catch(function () {}).then(function () { pending = Math.max(0, pending - 1); if (TR === t) paintLive(); });
  }
  var _deliver = deliver;
  deliver = async function (h) {
    var t = TR, k = turn + 1, q = plain(h);
    var r = await _deliver.apply(this, arguments);
    if (!t || TR !== t || !cl.sample || k > MAXP) return r;
    var reply = msgs[msgs.length - 1]; if (!reply || reply[0] !== 'c' || reply[1] === '…') return r;
    var tr = msgs.filter(function (m) { return m[1] !== '…'; }).map(function (m) { return (m[0] === 's' ? 'Nhân viên: ' : 'Khách: ') + plain(m[1]); }).join('\n');
    measure(t, k, q, tr);
    return r;
  };

  /* ---------- 3. Thanh niềm tin trong phòng luyện ---------- */
  var lvl = function (v) { return v >= 70 ? ['Tin tưởng', 'tr-hi'] : v >= 45 ? ['Đang cân nhắc', 'tr-mid'] : v >= 25 ? ['Nghi ngờ', 'tr-lo'] : ['Muốn cúp máy', 'tr-out']; };
  var dTag = function (d) { return d > 0 ? '<span class="tr-d up">▲' + d + '</span>' : d < 0 ? '<span class="tr-d dn">▼' + (-d) + '</span>' : '<span class="tr-d eq">=</span>'; };
  function liveHTML(t) {
    var v = last(t), L = lvl(v), lastP = null, prev = t.b;
    for (var k = 0; k < t.p.length; k++) { var x = t.p[k]; if (x && typeof x.v === 'number') { lastP = { x: x, d: x.v - prev }; prev = x.v; } }
    return '<div class="tr-live-h"><b>💗 Niềm tin của khách</b><span class="tr-lv ' + L[1] + '">' + v + '/100 · ' + L[0] + '</span>' + (pending ? '<span class="tr-wait">đang đo…</span>' : '') + '</div>' +
      '<div class="tr-meter" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + v + '" aria-label="Niềm tin của khách"><i class="' + L[1] + '" style="width:' + v + '%"></i></div>' +
      (lastP ? '<div class="tr-why">' + dTag(lastP.d) + ' ' + E(lastP.x.w || 'Không đổi') + '</div>' : '<div class="tr-why mu">Khách mới nghe máy, chưa tin. Niềm tin thay đổi theo từng câu bạn nói.</div>');
  }
  function paintLive() {
    if (typeof page === 'undefined' || page !== 'chat' || !TR || !cl.sample) return;
    var box = document.getElementById('tr-live');
    if (!box) {
      var anchor = document.getElementById('rv-note') || document.getElementById('aikb-pf') || document.querySelector('#v .card .tip'); if (!anchor) return;
      anchor.insertAdjacentHTML('afterend', '<div class="tr-live" id="tr-live" aria-live="polite"></div>');
      box = document.getElementById('tr-live');
    }
    box.innerHTML = liveHTML(TR);
  }
  var _chat = R.chat;
  R.chat = function () { var r = _chat.apply(this, arguments); paintLive(); return r; };

  /* ---------- 4. Lưu cùng kết quả ---------- */
  function pack(t) {
    if (!t || !t.p.some(function (x) { return x && typeof x.v === 'number'; })) return null;
    var p = []; for (var k = 0; k < t.p.length; k++) { var x = t.p[k] || {}; p.push({ v: typeof x.v === 'number' ? x.v : null, w: x.w || '', q: x.q || '' }); }
    return { b: t.b, p: p };
  }
  var waiting = false, finish0 = finish;
  finish = async function () {
    if (busy || (typeof vr !== 'undefined' && vr) || waiting) return;
    var t = TR, hasS = msgs.some(function (m) { return m[0] === 's'; });
    if (t && hasS && pending) {
      waiting = true;
      $('#v').innerHTML = hd('Đang chấm điểm') + '<div class="card"><p>AI đang đọc hội thoại và chấm điểm, vui lòng chờ vài giây…</p></div>';
      await Promise.race([chain, new Promise(function (ok) { setTimeout(ok, WAIT_MS); })]);
      waiting = false;
    }
    var snap = pack(t), before = st.hist[0];
    var r = await finish0.apply(this, arguments);
    if (snap && st.hist[0] && st.hist[0] !== before) { st.hist[0].tr = snap; sync(); show(0); }
    return r;
  };

  /* ---------- 5. Vẽ đường niềm tin ---------- */
  function series(tr) {
    var pts = [{ k: 0, v: tr.b, d: 0, w: 'Lúc khách nghe máy', q: '' }], prev = tr.b;
    (tr.p || []).forEach(function (x, i) {
      if (x && typeof x.v === 'number') { pts.push({ k: i + 1, v: x.v, d: x.v - prev, w: x.w, q: x.q }); prev = x.v; }
      else pts.push({ k: i + 1, v: null, d: 0, w: '', q: x ? x.q : '' });
    });
    return pts;
  }
  function svg(pts) {
    var nar = (window.innerWidth || 1024) < 640, W = nar ? 340 : 640, H = nar ? 210 : 200, L = 30, Rr = 12, T = 14, B = 28, n = Math.max(1, pts.length - 1);
    var X = function (k) { return L + (W - L - Rr) * k / n; }, Y = function (v) { return T + (H - T - B) * (1 - v / 100); };
    var grid = [0, 25, 50, 75, 100].map(function (g) { return '<line x1="' + L + '" x2="' + (W - Rr) + '" y1="' + Y(g) + '" y2="' + Y(g) + '" class="tr-g"/><text x="' + (L - 6) + '" y="' + (Y(g) + 4) + '" class="tr-ax" text-anchor="end">' + g + '</text>'; }).join('');
    var known = pts.filter(function (p) { return p.v !== null; });
    var path = known.map(function (p, i) { return (i ? 'L' : 'M') + X(p.k).toFixed(1) + ' ' + Y(p.v).toFixed(1); }).join(' ');
    var area = known.length > 1 ? '<path class="tr-area" d="' + path + ' L' + X(known[known.length - 1].k).toFixed(1) + ' ' + Y(0) + ' L' + X(known[0].k).toFixed(1) + ' ' + Y(0) + ' Z"/>' : '';
    var step = n > (nar ? 8 : 16) ? Math.ceil(n / (nar ? 6 : 12)) : 1;
    var xl = pts.map(function (p) { return p.k % step === 0 || p.k === n ? '<text x="' + X(p.k) + '" y="' + (H - 8) + '" class="tr-ax" text-anchor="middle">' + (p.k ? 'L' + p.k : 'Đầu') + '</text>' : ''; }).join('');
    var dots = pts.map(function (p) {
      if (p.v === null) return '';
      var c = p.k === 0 ? 'tr-st' : p.d <= -5 ? 'dn' : p.d >= 5 ? 'up' : 'eq';
      return '<g class="tr-pt ' + c + '" tabindex="0" data-k="' + p.k + '"><circle cx="' + X(p.k) + '" cy="' + Y(p.v) + '" r="' + (c === 'dn' || c === 'up' ? 6 : 4.5) + '"/>' +
        (p.k && Math.abs(p.d) >= 5 ? '<text x="' + X(p.k) + '" y="' + (Y(p.v) + (p.d < 0 ? 18 : -10)) + '" text-anchor="middle" class="tr-dl ' + c + '">' + (p.d > 0 ? '+' : '') + p.d + '</text>' : '') +
        '<title>' + E((p.k ? 'Lượt ' + p.k + ': ' : '') + p.v + '/100' + (p.k ? ' (' + (p.d > 0 ? '+' : '') + p.d + ')' : '') + (p.w ? ' · ' + p.w : '')) + '</title></g>';
    }).join('');
    return '<svg class="tr-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Đường niềm tin của khách qua từng lượt">' + grid + area + '<path class="tr-line" d="' + path + '"/>' + dots + xl + '</svg>';
  }
  function trustHTML(tr) {
    if (!tr || !tr.p || !tr.p.length) return '';
    var pts = series(tr), known = pts.filter(function (p) { return p.v !== null && p.k > 0; });
    if (!known.length) return '';
    var end = known[known.length - 1].v, tot = end - tr.b;
    var drop = known.slice().sort(function (a, b) { return a.d - b.d; })[0], rise = known.slice().sort(function (a, b) { return b.d - a.d; })[0];
    var moment = function (p, cls, title) {
      return '<div class="tr-mo ' + cls + '"><div class="tr-mo-h">' + title + ' · Lượt ' + p.k + ' ' + dTag(p.d) + '</div>' + (p.q ? '<div class="tr-q">“' + E(p.q) + '”</div>' : '') + (p.w ? '<div class="tr-w">' + E(p.w) + '</div>' : '') + '</div>';
    };
    var miss = pts.filter(function (p) { return p.k > 0 && p.v === null; }).length;
    var rows = pts.slice(1).map(function (p) {
      return '<li class="' + (p.v === null ? 'na' : p.d <= -5 ? 'dn' : p.d >= 5 ? 'up' : 'eq') + '"><span class="tr-k">L' + p.k + '</span><span class="tr-v">' + (p.v === null ? '—' : p.v) + '</span>' + (p.v === null ? '<span class="tr-d na">?</span>' : dTag(p.d)) +
        '<span class="tr-t">' + (p.q ? '“' + E(p.q) + '”' : '') + '<small>' + (p.v === null ? 'AI không đo được lượt này' : E(p.w || '')) + '</small></span></li>';
    }).join('');
    return '<div class="tr-card">' +
      '<div class="tr-h"><h3>💗 Đường niềm tin của khách</h3><span class="tr-sum">Bắt đầu <b>' + tr.b + '</b> → kết thúc <b>' + end + '</b> ' + dTag(tot) + '</span></div>' +
      '<p class="tr-sub">Mỗi điểm là mức tin tưởng của khách sau một lượt bạn nói (0 = muốn cúp máy, 100 = rất tin). Rê chuột hoặc chạm vào điểm để xem lý do.</p>' +
      svg(pts) +
      '<div class="tr-mos">' + (drop && drop.d < 0 ? moment(drop, 'dn', '📉 Câu làm khách quay lưng nhiều nhất') : '<div class="tr-mo eq"><div class="tr-mo-h">📉 Không có câu nào làm khách giảm niềm tin</div></div>') +
      (rise && rise.d > 0 ? moment(rise, 'up', '📈 Câu kéo khách lại nhiều nhất') : '<div class="tr-mo eq"><div class="tr-mo-h">📈 Chưa có câu nào làm khách tin hơn</div></div>') + '</div>' +
      '<details class="tr-all"><summary>Chi tiết từng lượt (' + (pts.length - 1) + ')</summary><ol class="tr-list">' + rows + '</ol></details>' +
      '<p class="tr-note">Chỉ số do AI ước lượng để luyện tập, không phải điểm chấm chính thức.' + (miss ? ' ' + miss + ' lượt AI không đo được nên để trống.' : '') + '</p></div>';
  }
  window.FBTQTrust = { html: trustHTML, series: series };
  function mark(root, tr) {
    if (!root || !tr || !tr.p) return;
    var pts = series(tr), rows = root.querySelectorAll('.rv-row.s');
    rows.forEach(function (row, i) {
      var p = pts[i + 1]; if (!p || p.v === null || row.querySelector('.tr-d')) return;
      var m = row.querySelector('.m'); if (p.q && m && m.textContent.slice(0, 20) !== p.q.slice(0, 20)) return;
      var who = row.querySelector('.rv-who'); if (who) who.insertAdjacentHTML('beforeend', ' ' + dTag(p.d) + '<span class="tr-rv">niềm tin ' + p.v + '</span>');
    });
  }

  /* ---------- 6. Phiếu kết quả của nhân viên ---------- */
  var _show = show;
  show = function (i) {
    var r = _show.apply(this, arguments), h = st.hist[i];
    if (!h || !h.tr) return r;
    var card = document.querySelector('#v .card'); if (!card || card.querySelector('.tr-card')) return r;
    var html = trustHTML(h.tr); if (!html) return r;
    var at = card.querySelector('.rv-box') || card.querySelector('button.btn');
    if (at) at.insertAdjacentHTML('beforebegin', html); else card.insertAdjacentHTML('beforeend', html);
    mark(card.querySelector('.rv-box'), h.tr);
    return r;
  };

  /* ---------- 7. Trang Buổi luyện tập của Leader ---------- */
  function decorate() {
    var d = document.getElementById('rv-detail'); if (!d || d.querySelector('.tr-card') || typeof TM === 'undefined' || !TM) return;
    var o = window.__trOpen; if (!o) return;
    var r = TM.filter(function (x) { return x.id === o.uid; })[0], h = r && r.hist && r.hist[o.i]; if (!h || !h.tr) return;
    var html = trustHTML(h.tr); if (!html) return;
    var hh = [].slice.call(d.querySelectorAll('h3')).filter(function (x) { return x.textContent.indexOf('Hội thoại') >= 0; })[0];
    if (hh) hh.insertAdjacentHTML('beforebegin', html); else d.insertAdjacentHTML('beforeend', html);
    mark(d, h.tr);
  }
  if (window.FBTQReview) {
    var RV = window.FBTQReview, _open = RV.open, _go = RV.go;
    RV.open = function (uid, i) { window.__trOpen = { uid: uid, i: i }; var r = _open.apply(this, arguments); decorate(); return r; };
    RV.go = function (uid, i) { window.__trOpen = i == null ? null : { uid: uid, i: i }; return _go.apply(this, arguments); };
    ['who', 'flag', 'close'].forEach(function (f) { var o = RV[f]; RV[f] = function () { var r = o.apply(this, arguments); decorate(); return r; }; });
    if (R.m_sess) { var _ms = R.m_sess; R.m_sess = async function () { var r = await _ms.apply(this, arguments); decorate(); return r; }; }
  }
})();
