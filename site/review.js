/* =====================================================================
   FBTQ Sales Coach — Xem lại hội thoại buổi luyện tập
   - Lưu hội thoại (chữ, đã giới hạn độ dài) cùng kết quả lên Firestore.
   - Nhân viên: phiếu kết quả có mục "Xem lại hội thoại".
   - Leader/Quản lý: trang "Buổi luyện tập" — lọc theo nhân viên, mở từng buổi
     xem điểm, nhận xét của AI, hồ sơ khách ảo và toàn bộ hội thoại.
   - Sửa: cờ lỗi nhầm khi nhân viên nói "không cam kết…"; ẩn câu mẫu AI chép lại.
   Không đụng tới phần gọi AI. Rollback: xoá khối <script id="fbtq-review-js">.
   ===================================================================== */
(function () {
  'use strict';
  if (typeof R === 'undefined' || typeof show !== 'function') return;
  var E = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var LIM = { msg: 800, n: 60, total: 12000 };
  var txt = function (h) { var d = document.createElement('div'); d.innerHTML = String(h || ''); return (d.textContent || '').replace(/\s+/g, ' ').trim(); };

  /* ---------- 1. Đóng gói hội thoại để lưu (chỉ chữ, bỏ file ghi âm) ---------- */
  window.FBTQ_packChat = function (chat) {
    if (!Array.isArray(chat)) return null;
    var out = [], used = 0;
    chat.forEach(function (m) {
      if (!m || out.length >= LIM.n) return;
      if (!Array.isArray(m)) m = [m.r, m.t, m.v ? 1 : 0]; // dạng lưu trên Firestore: {r,t,v}
      var packed = m.length === 3 && typeof m[2] === 'number';
      var t = packed ? String(m[1] || '') : txt(m[1]); if (!t || t === '…') return;
      t = t.slice(0, Math.min(LIM.msg, Math.max(0, LIM.total - used))); if (!t) return;
      used += t.length; out.push([m[0] === 's' ? 's' : 'c', t, m[2] ? 1 : 0]);
    });
    return out.length ? out : null;
  };
  // Firestore không nhận mảng lồng mảng -> lưu mỗi tin nhắn thành {r, t, v}
  window.FBTQ_chatOut = function (chat) {
    var p = window.FBTQ_packChat(chat);
    return p ? p.map(function (m) { return { r: m[0], t: m[1], v: m[2] }; }) : null;
  };

  /* ---------- 2. Cờ lỗi theo từ khoá: bỏ qua câu phủ định ("không cam kết…") ---------- */
  if (typeof grade === 'function') {
    var _grade = grade;
    var NEG = /(không|chưa|chẳng|ko|đâu)((\s+(thể|dám|được|hề|bao giờ|có))*)\s+(cam kết|chữa khỏi|đảm bảo khỏi|chắc chắn khỏi|chẩn đoán|phải mua ngay|nói xấu)/gi;
    grade = function (t) {
      var g = _grade.apply(this, arguments), clean = String(t || '').replace(NEG, ' ');
      if (clean !== t) { var g2 = _grade(clean); g.flags = g2.flags; g.sc[6] = g2.sc[6]; }
      return g;
    };
  }

  /* ---------- 3. Bỏ câu mẫu mà AI chép lại từ khung JSON ---------- */
  var PH = /^(câu của nhân viên cần sửa|câu cần sửa|cách nói tốt hơn( theo tài liệu)?|gợi ý (cách diễn đạt )?tốt hơn|tối đa 3 điểm.*|lỗi nghiêm trọng nếu có|tên lỗi nghiêm trọng nếu có)\.?$/i;
  var real = function (x) { return x && !PH.test(String(x).trim()); };
  function cleanAI(a) {
    if (!a) return a;
    a.fixes = (a.fixes || []).filter(function (f) { return f && real(f.quote) && real(f.better); });
    a.good = (a.good || []).filter(real); a.improve = (a.improve || []).filter(real);
    return a;
  }
  window.FBTQ_cleanAI = cleanAI;
  if (typeof aiGrade === 'function') {
    var _ag = aiGrade;
    aiGrade = async function () { var j = await _ag.apply(this, arguments); cleanAI(j); j.flags = (j.flags || []).filter(real); return j; };
  }

  /* ---------- 4. Hiển thị hội thoại ---------- */
  function chatHTML(chat, who) {
    if (!chat || !chat.length) return '<div class="rv-none">Buổi luyện này được thực hiện trước khi có tính năng lưu hội thoại, nên không có nội dung để xem lại.</div>';
    var n = chat.filter(function (m) { return m[0] === 's'; }).length;
    return '<div class="rv-meta">' + chat.length + ' tin nhắn · nhân viên trả lời ' + n + ' lượt</div><div class="rv-chat">' +
      chat.map(function (m) {
        var s = m[0] === 's';
        return '<div class="rv-row ' + (s ? 's' : 'c') + '"><span class="rv-who">' + (s ? E(who || 'Nhân viên') : 'Khách ảo') + (m[2] ? ' · 🎤 voice' : '') + '</span><div class="m ' + (s ? 's' : 'c') + '">' + E(m[1]) + '</div></div>';
      }).join('') + '</div>';
  }
  var scName = function (h) { return h.sn || (S[h.s] ? S[h.s][0] : 'Tình huống'); };

  /* ---------- 5. Phiếu kết quả của nhân viên: thêm "Xem lại hội thoại" ---------- */
  var _show = show;
  show = function (i) {
    var h = st.hist[i]; if (h && h.ai) cleanAI(h.ai);
    _show.apply(this, arguments);
    if (!h) return;
    var card = document.querySelector('#v .card'); if (!card || card.querySelector('.rv-box')) return;
    var chat = window.FBTQ_packChat(h.chat);
    var d = document.createElement('details'); d.className = 'rv-box'; d.open = true;
    d.innerHTML = '<summary>💬 Xem lại hội thoại</summary>' + (h.pf ? '<div class="tip"><b>Hồ sơ khách ảo:</b> ' + E(h.pf) + '</div>' : '') + chatHTML(chat, st.name);
    var btn = card.querySelector('button.btn'); card.insertBefore(d, btn ? btn : null);
  };

  /* ---------- 6. Ghi chú trong phòng luyện ---------- */
  var _chat = R.chat;
  R.chat = function () {
    _chat.apply(this, arguments);
    var tip = document.querySelector('#v .card .tip'); if (!tip || document.getElementById('rv-note')) return;
    var anchor = document.getElementById('aikb-pf') || tip;
    anchor.insertAdjacentHTML('afterend', '<p class="rv-note" id="rv-note">Hội thoại luyện tập sẽ được lưu để Leader xem lại và kèm cặp. Không nhập thông tin của khách hàng thật.</p>');
  };

  /* =================== 7. Trang "Buổi luyện tập" (Leader) =================== */
  if (typeof MN !== 'undefined' && !MN.some(function (x) { return x[0] === 'm_sess'; })) {
    var at = MN.findIndex(function (x) { return x[0] === 'm_staff'; });
    MN.splice(at < 0 ? MN.length : at + 1, 0, ['m_sess', 'Buổi luyện tập']);
  }
  if (typeof NI !== 'undefined') NI.m_sess = 'chat';
  var V = { who: '', flagged: false, open: null };
  var pd = function (d) { var x = String(d || '').split('/'); return x.length === 3 ? new Date(+x[2], +x[1] - 1, +x[0]).getTime() : 0; };
  var rk = function (s) { return s >= 90 ? ['Xuất sắc', 'r-ex'] : s >= 80 ? ['Tốt', 'r-gd'] : s >= 65 ? ['Đạt', 'r-ok'] : ['Cần luyện lại', 'r-lo']; };
  var pill = function (s) { var r = rk(s); return '<span class="pill ' + r[1] + '">' + s + '<small>' + r[0] + '</small></span>'; };
  function sessions(t) {
    var L = [];
    (t || []).forEach(function (r) { (r.hist || []).forEach(function (h, i) { L.push({ r: r, h: h, i: i }); }); });
    return L.sort(function (a, b) { return (b.h.t || pd(b.h.date)) - (a.h.t || pd(a.h.date)) || a.i - b.i; });
  }
  function detail(r, h) {
    var a = cleanAI(h.ai ? JSON.parse(JSON.stringify(h.ai)) : null), L = function (t, arr) { return arr && arr.length ? '<div class="lbl">' + t + '</div>' + arr.map(function (x) { return '<div class="tip">' + E(x) + '</div>'; }).join('') : ''; };
    return '<section class="bx rv-detail" id="rv-detail"><div class="rv-dh"><button class="btn g sm" onclick="FBTQReview.close()">← Danh sách buổi luyện</button><button class="btn g sm" onclick="window.print()">🖨 In phiếu</button></div>' +
      '<h3>' + E(scName(h)) + '</h3><p class="sub rv-who2">' + (window.FBTQ_av ? FBTQ_av(r.name, r.av, 'sm') : '') + E(r.name) + (r.email ? ' · ' + E(r.email) : '') + ' · ' + E(h.date) + ' · ' + (h.dur || 1) + ' phút' + (window.FBTQ_vcLabel && h.vc ? ' · <b>' + E(FBTQ_vcLabel(h)) + '</b>' : '') + '</p>' +
      '<div class="rv-score"><div class="big">' + h.total + '<small style="font-size:20px">/100</small></div>' + pill(h.total) + '<span class="mu">' + (a ? 'Chấm bởi AI' : 'Chấm tự động theo từ khoá') + '</span></div>' +
      (h.flags || []).map(function (f) { return '<div class="flag">⚠ Lỗi nghiêm trọng: ' + E(f) + '</div>'; }).join('') +
      '<div class="rv-g2"><div>' + C.map(function (c, k) { var v = (h.sc || [])[k] || 0; return '<div class="row"><span>' + c[0] + '</span><b>' + v + '/' + c[1] + '</b></div><div class="bar"><i style="width:' + (v / c[1] * 100) + '%"></i></div>'; }).join('') + '</div><div>' +
      (a ? L('Điểm làm tốt', a.good) + L('Cần cải thiện', a.improve) + (a.fixes.length ? '<div class="lbl">Câu cần sửa</div>' + a.fixes.map(function (f) { return '<div class="tip">“' + E(f.quote) + '”<br><b>→ Gợi ý:</b> ' + E(f.better) + '</div>'; }).join('') : '') + (a.relearn ? '<div class="lbl">Gợi ý luyện lại</div><div class="tip">' + E(a.relearn) + '</div>' : '') : '<p class="mu">Buổi này không có nhận xét của AI.</p>') +
      '</div></div>' +
      (h.tone && typeof toneHTML === 'function' ? '<div class="rv-tone">' + toneHTML(h.tone) + '</div>' : '') +
      '<h3 style="margin-top:18px">💬 Hội thoại</h3>' + (h.pf ? '<div class="tip"><b>Hồ sơ khách ảo:</b> ' + E(h.pf) + '</div>' : '') + chatHTML(window.FBTQ_packChat(h.chat), r.name) + '</section>';
  }
  function page_(t) {
    var staff = t.filter(function (r) { return (r.hist || []).length; }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'vi'); });
    var L = sessions(t).filter(function (x) { return (!V.who || x.r.id === V.who) && (!V.flagged || (x.h.flags && x.h.flags.length)); });
    var open = V.open && t.filter(function (r) { return r.id === V.open.uid; })[0], oh = open && open.hist[V.open.i];
    var bar = '<div class="rv-bar"><label>Nhân viên <select onchange="FBTQReview.who(this.value)"><option value="">Tất cả (' + staff.length + ')</option>' +
      staff.map(function (r) { return '<option value="' + E(r.id) + '"' + (V.who === r.id ? ' selected' : '') + '>' + E(r.name) + ' (' + r.hist.length + ')</option>'; }).join('') + '</select></label>' +
      '<label class="tg"><input type="checkbox"' + (V.flagged ? ' checked' : '') + ' onchange="FBTQReview.flag(this.checked)"> Chỉ buổi có cờ lỗi</label><span class="mu">' + L.length + ' buổi</span></div>';
    var rows = L.slice(0, 200).map(function (x) {
      var on = V.open && V.open.uid === x.r.id && V.open.i === x.i, n = (x.h.chat || []).length;
      return '<tr class="' + (on ? 'on' : '') + '"><td>' + E(x.h.date) + '</td><td class="wr nm-cell">' + (window.FBTQ_av ? FBTQ_av(x.r.name, x.r.av, 'sm') : '') + '<b>' + E(x.r.name) + '</b></td><td class="wr">' + E(scName(x.h)) + '</td><td>' + pill(x.h.total) + '</td><td>' + (x.h.flags && x.h.flags.length ? '<span class="st bad">⚠ ' + E(x.h.flags.join(', ')) + '</span>' : '<span class="st good">✓</span>') + '</td><td class="num">' + (n ? n + ' tin' : '<span class="mu">Chưa lưu</span>') + '</td><td><button class="btn' + (on ? '' : ' g') + ' sm" onclick="FBTQReview.open(\'' + E(x.r.id) + '\',' + x.i + ')">Xem</button></td></tr>';
    }).join('');
    return (oh ? detail(open, oh) : '') + '<section class="bx">' + bar +
      (L.length ? '<div class="tbw"><table class="tb dt rv-tb"><thead><tr><th>Ngày</th><th>Nhân viên</th><th>Tình huống</th><th>Điểm</th><th>Cờ lỗi</th><th>Hội thoại</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' + (L.length > 200 ? '<p class="mu">Hiển thị 200 buổi gần nhất.</p>' : '')
        : '<div class="dash-empty"><b>Chưa có buổi luyện nào</b><p>Buổi luyện của nhân viên sẽ hiện ở đây sau khi họ bấm “Kết thúc & chấm điểm”.</p></div>') + '</section>';
  }
  var paint = function () { if (page === 'm_sess' && typeof TM !== 'undefined' && TM) { $('#v').innerHTML = hd('Buổi luyện tập') + '<p class="sub" style="margin:-6px 0 14px">Xem lại điểm, nhận xét của AI và toàn bộ hội thoại từng buổi luyện của nhân viên để kèm cặp.</p>' + page_(TM); } };
  window.FBTQReview = {
    who: function (v) { V.who = v; V.open = null; paint(); },
    flag: function (v) { V.flagged = v; paint(); },
    open: function (uid, i) { V.open = { uid: uid, i: i }; paint(); var d = document.getElementById('rv-detail'); if (d) d.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    close: function () { V.open = null; paint(); },
    go: function (uid, i) { V.who = uid || ''; V.open = i == null ? null : { uid: uid, i: i }; go('m_sess'); }
  };
  R.m_sess = function () {
    if (!isLead()) { go('home'); return; }
    return mview('Buổi luyện tập', function (t) { return '<p class="sub" style="margin:-6px 0 14px">Xem lại điểm, nhận xét của AI và toàn bộ hội thoại từng buổi luyện của nhân viên để kèm cặp.</p>' + page_(t); });
  };

  /* ---------- 8. Lối tắt từ trang Nhân viên và Cờ lỗi ---------- */
  var _ms = R.m_staff;
  R.m_staff = async function () {
    await _ms.apply(this, arguments);
    if (!TM) return;
    document.querySelectorAll('#v table.tb tr').forEach(function (tr) {
      var c = tr.querySelectorAll('td'); if (c.length < 2 || tr.querySelector('.rv-link')) return;
      var r = TM.filter(function (x) { return (x.email || '') === c[1].textContent; })[0]; if (!r || !r.n) return;
      c[0].insertAdjacentHTML('beforeend', ' <a class="rv-link" role="button" tabindex="0" onclick="FBTQReview.go(\'' + E(r.id) + '\')">Xem buổi luyện →</a>');
    });
  };
  var _mf = R.m_flags;
  R.m_flags = async function () {
    await _mf.apply(this, arguments);
    if (!TM) return;
    var L = TM.flatMap(function (r) { return r.hist.map(function (h, i) { return { r: r, h: h, i: i }; }).filter(function (x) { return x.h.flags && x.h.flags.length; }); });
    document.querySelectorAll('#v .card .sc').forEach(function (row, k) {
      var x = L[k]; if (!x || row.querySelector('.rv-link')) return;
      row.insertAdjacentHTML('beforeend', '<button class="btn g sm rv-link" onclick="FBTQReview.go(\'' + E(x.r.id) + '\',' + x.i + ')">Xem hội thoại</button>');
    });
  };
})();
