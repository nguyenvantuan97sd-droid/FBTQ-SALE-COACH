/* =====================================================================
   FBTQ Sales Coach — Sát hạch riêng theo từng nhân viên ("khóa nghe máy")
   - Leader nhập tỉ lệ chốt của nhân viên (nhập tay, app chưa nối CRM/tổng đài).
   - Leader giao "sát hạch lại" cho từng người: lý do, tình huống bắt buộc riêng, điểm đạt.
     Có nút giao nhanh cho tất cả nhân viên có tỉ lệ chốt dưới ngưỡng (mặc định 20%).
   - Trong thời gian sát hạch: nhân viên ở trạng thái "Tạm khóa nghe máy".
     Đạt đủ các tình huống (từ điểm đạt, không cờ lỗi, AI chấm, làm SAU ngày giao)
     → tự động "Được nghe máy" (khi bật Tự động xác nhận — mặc định), hoặc "Chờ Leader mở lại" → Leader xác nhận.
   - Sát hạch chung "Đủ điều kiện nghe máy" giữ nguyên, không bị ảnh hưởng.
   Dữ liệu: users/{uid}.ra (đang giao), .raHist (lịch sử), .cr (tỉ lệ chốt) — chỉ Quản lý ghi.
   cert_cfg/main.rt = {rate, scen, min} (mặc định khi giao). Rollback: xóa khối
   <script id="fbtq-retest-js"> và <style id="fbtq-retest-css">.
   ===================================================================== */
(function () {
  'use strict';
  if (typeof R === 'undefined' || typeof show !== 'function') return;
  var E = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var toast = function (m, t) { if (window.fbtqToast) fbtqToast(m, { type: t }); else alert(m); };
  var ask = function (m, o) { return window.fbtqAsk ? fbtqAsk(m, o) : Promise.resolve(confirm(m)); };
  var perm = function (e) { return /permission/i.test((e && (e.code || e.message)) || ''); };
  var RULES = 'Không có quyền lưu. Hãy cập nhật Firestore Rules theo file mới nhất (có phần sát hạch riêng).';
  var REASONS = ['Tỉ lệ chốt thấp', 'Vi phạm tuân thủ', 'Khách phản ánh', 'Nghỉ dài ngày quay lại', 'Khác'];
  var DEF = { rate: 20, scen: [10, 12, 13], min: 75 };
  var RT = JSON.parse(JSON.stringify(DEF));
  var DAY = 864e5;
  var pd = function (d) { var x = String(d || '').split('/'); return x.length === 3 ? new Date(+x[2], +x[1] - 1, +x[0]).getTime() : 0; };
  var tOf = function (h) { return h.t || pd(h.date); };
  var sName = function (i) { return S[i] ? S[i][0] : 'Tình huống #' + (i + 1); };
  var fmtD = function (t) { return t ? new Date(t).toLocaleDateString('vi-VN') : '—'; };
  var visible = function (i) { return S[i] && !(window.FBTQ_SHIDE && FBTQ_SHIDE[i]); };

  /* ---------- Cấu hình mặc định ---------- */
  var CFGRAW = null;
  async function loadCfg() {
    try {
      var d = await fdb.doc('cert_cfg/main').get(); CFGRAW = d.exists ? d.data() : null;
      var r = CFGRAW && CFGRAW.rt;
      if (r) { if (+r.rate >= 0) RT.rate = +r.rate; if (Array.isArray(r.scen) && r.scen.length) RT.scen = r.scen.map(Number); if (+r.min) RT.min = +r.min; }
    } catch (e) {}
    RT.scen = RT.scen.filter(visible); if (!RT.scen.length) RT.scen = DEF.scen.filter(visible);
  }
  if (typeof loadVD === 'function') { var _lv = loadVD; loadVD = async function () { await _lv.apply(this, arguments); await loadCfg(); }; }

  /* ---------- Tiến độ của một lượt giao ---------- */
  function progress(ra, pass, hist) {
    if (!ra || ra.status !== 'open') return null;
    var per = (ra.scen || []).map(function (s) {
      var best = 0, at = 0, tries = 0;
      ((pass || {})[String(s)] || []).forEach(function (x) { if (x.t >= ra.at && x.total >= ra.min && (!at || x.t < at)) at = x.t; if (x.t >= ra.at) best = Math.max(best, x.total); });
      (hist || []).forEach(function (h) {
        if (h.s !== s || tOf(h) < ra.at) return; tries++; best = Math.max(best, h.total || 0);
        if (h.ai && !(h.flags && h.flags.length) && h.total >= ra.min && (!at || tOf(h) < at)) at = tOf(h);
      });
      return { s: s, best: best, passT: at, tries: tries };
    });
    var done = per.filter(function (p) { return p.passT; }).length, all = done === per.length && per.length > 0;
    return { per: per, done: done, all: all, doneAt: all ? Math.max.apply(null, per.map(function (p) { return p.passT; })) : 0 };
  }
  var mine = function () { var p = cl.prof || {}, pr = progress(p.ra, window.FBTQ_pass ? FBTQ_pass() : st.pass, st.hist); return { ra: p.ra, pr: pr, auto: !!(pr && pr.all && AUTO()) }; };
  var AUTO = function () { var c = window.FBTQCert && FBTQCert.cfg ? FBTQCert.cfg() : null; return !c || c.auto !== false; };
  var stateOf = function (r) {
    var ra = r.ra; if (!ra || ra.status !== 'open') return { code: 'ok', label: 'Được nghe máy' };
    var p = progress(ra, r.pass, r.hist);
    if (p.all && AUTO()) return { code: 'ok', label: 'Được nghe máy', auto: true, p: p };
    return p.all ? { code: 'wait', label: 'Chờ Leader mở lại', p: p } : { code: 'lock', label: 'Tạm khóa nghe máy', p: p };
  };
  var lowRate = function (r) { return r.crate && typeof r.crate.v === 'number' && r.crate.v < RT.rate; };

  /* ---------- Thông báo ---------- */
  window.FBTQRetest = {
    items: function () {
      var L = [], m = mine(), p = cl.prof || {};
      if (m.auto) L.push({ k: 'rt', t: m.pr.doneAt, ic: '🔓', title: 'Bạn đã được mở lại nghe máy', body: 'Tự động xác nhận vì đã đạt đủ ' + m.pr.per.length + ' tình huống sát hạch lại' });
      else if (m.ra && m.ra.status === 'open') L.push({ k: 'rt', t: m.ra.at, ic: '🔒', title: 'Bạn được giao sát hạch lại trước khi nghe máy', body: (m.ra.reason || '') + ' · ' + m.ra.scen.length + ' tình huống, từ ' + m.ra.min + ' điểm' });
      var last = (p.raHist || [])[0];
      if (last && last.status === 'done' && last.doneAt) L.push({ k: 'rt', t: last.doneAt, ic: '🔓', title: 'Bạn đã được mở lại nghe máy', body: 'Xác nhận bởi ' + (last.doneByName || 'Leader') });
      if (isLead() && TM) TM.forEach(function (r) {
        var s = stateOf(r); if (s.code === 'wait') L.push({ k: 'rtq', t: s.p.doneAt, ic: '🔓', title: r.name + ' đã hoàn thành sát hạch lại', body: 'Chờ Leader xem hội thoại và mở lại nghe máy' });
      });
      return L;
    },
    progress: progress, cfg: function () { return RT; }
  };
  window.FBTQ_rtCfg = function () { return { rate: RT.rate, scen: RT.scen.slice(), min: RT.min }; };

  /* ---------- Phía nhân viên ---------- */
  function staffCard(m) {
    var ra = m.ra, pr = m.pr;
    var rows = pr.per.map(function (p) {
      return '<li class="' + (p.passT ? 'ok' : '') + '"><span class="ct-ck">' + (p.passT ? '✓' : '') + '</span><span class="ct-n"><b>' + E(sName(p.s)) + '</b><small>' + (p.passT ? 'Đạt ngày ' + fmtD(p.passT) : p.tries ? 'Đã luyện ' + p.tries + ' lần · cao nhất ' + p.best + ' điểm' : 'Chưa luyện') + '</small></span>' +
        (p.passT ? '<span class="pill r-ex">' + p.best + '</span>' : '<button class="btn sm" onclick="start(' + p.s + ')">▶ Luyện</button>') + '</li>';
    }).join('');
    return '<section class="bx rt-card' + (pr.all ? ' wait' : '') + '" id="rt-card"><div class="dp-h"><div><h3>' + (pr.all ? '⏳' : '🔒') + ' Sát hạch lại trước khi nghe máy</h3><p>Giao ngày ' + fmtD(ra.at) + ' bởi ' + E(ra.byName || 'Leader') + ' · ' + pr.done + '/' + pr.per.length + ' tình huống đạt</p></div><span class="kc-bar ct-bar"><i style="width:' + Math.round(pr.done / Math.max(1, pr.per.length) * 100) + '%"></i></span></div>' +
      '<div class="rt-why"><b>Lý do:</b> ' + E(ra.reason || '') + (typeof ra.rate === 'number' ? ' (tỉ lệ chốt ' + ra.rate + '%)' : '') + (ra.note ? '<br><b>Leader ghi chú:</b> ' + E(ra.note) : '') + '</div>' +
      (pr.all ? '<div class="ct-wait">⏳ Bạn đã đạt đủ. Đang chờ Leader xem lại hội thoại và mở lại nghe máy.</div>' : '<p class="sub" style="margin:0 0 10px">Mỗi tình huống cần đạt từ <b>' + ra.min + ' điểm</b>, không có cờ lỗi, do AI chấm và làm sau ngày được giao.</p>') +
      '<ul class="ct-list">' + rows + '</ul></section>';
  }
  var _home = R.home;
  R.home = function () {
    _home.apply(this, arguments);
    var m = mine(); if (!m.pr || m.auto || document.getElementById('rt-card')) return;
    var at = document.querySelector('#v .dk'); if (at) at.insertAdjacentHTML('afterend', staffCard(m));
  };
  var _prac = R.prac;
  R.prac = function () {
    _prac.apply(this, arguments);
    var m = mine(); if (!m.pr || m.auto) return;
    document.querySelectorAll('#v .card .sc').forEach(function (r) {
      var bt = r.querySelector('button[onclick]'), mm = bt && (bt.getAttribute('onclick') || '').match(/start\((\d+)\)/), b = r.querySelector('b');
      if (mm && m.ra.scen.indexOf(+mm[1]) >= 0 && b && !b.querySelector('.rt-tag')) b.insertAdjacentHTML('beforeend', ' <span class="aikb-tag rt-tag">🔒 Sát hạch lại</span>');
    });
  };
  var _show = show;
  show = function (i) {
    var r = _show.apply(this, arguments), h = st.hist[i], m = mine();
    if (!h || !m.pr || m.ra.scen.indexOf(h.s) < 0 || tOf(h) < m.ra.at) return r;
    var card = document.querySelector('#v .card'); if (!card || card.querySelector('.rt-note')) return r;
    var w = !h.ai ? 'Buổi này chấm tự động theo từ khóa (AI không phản hồi) nên chưa được tính sát hạch lại.' : (h.flags && h.flags.length) ? 'Có cờ lỗi nghiêm trọng nên chưa được tính sát hạch lại.' : h.total < m.ra.min ? 'Sát hạch lại cần từ ' + m.ra.min + ' điểm (buổi này ' + h.total + ').' : '';
    var big = card.querySelector('.big');
    if (big) big.insertAdjacentHTML('afterend', '<div class="ct-note rt-note ' + (w ? 'ct-no' : 'ct-yes') + '">' + (w ? '🔒 ' + E(w) : '🔒 Buổi này <b>đạt yêu cầu sát hạch lại</b> tình huống “' + E(sName(h.s)) + '”' + (m.pr.all ? (m.auto ? '. Bạn đã đủ và được <b>mở lại nghe máy</b>.' : '. Bạn đã đủ, chờ Leader mở lại nghe máy.') : '.')) + '</div>');
    return r;
  };

  /* ---------- Phía Leader: mục trong trang Sát hạch ---------- */
  var U = { f: '', form: null, busy: false };
  var staffOf = function () { return (TM || []).filter(function (r) { return r.role !== 'Quản lý'; }); };
  var MAXS = 5;
  var optsHTML = function (cur) { return S.map(function (s, i) { return visible(i) ? '<option value="' + i + '"' + (i === cur ? ' selected' : '') + '>' + E(s[0]) + '</option>' : ''; }).join(''); };
  var rowHTML = function (name, n, cur) { return '<div class="rt-sr"><span class="rt-no">' + n + '</span><select name="' + name + '" aria-label="Tình huống ' + n + '">' + optsHTML(cur) + '</select><button type="button" class="rt-x" aria-label="Bỏ tình huống này" onclick="FBTQRetestUI.rm(this)">✕</button></div>'; };
  function scenPick(sel, name) {
    var L = (sel || []).filter(visible); if (!L.length) L = [RT.scen.filter(visible)[0] || S.findIndex(function (s, i) { return visible(i); })];
    return '<div class="rt-sl" data-name="' + name + '">' + L.map(function (s, i) { return rowHTML(name, i + 1, s); }).join('') +
      '<button type="button" class="btn g sm rt-add" onclick="FBTQRetestUI.add(this)"' + (L.length >= MAXS ? ' hidden' : '') + '>+ Thêm tình huống</button></div>';
  }
  function renum(box) {
    var rows = box.querySelectorAll('.rt-sr');
    rows.forEach(function (r, i) { r.querySelector('.rt-no').textContent = i + 1; r.querySelector('.rt-x').disabled = rows.length <= 1; });
    box.querySelector('.rt-add').hidden = rows.length >= MAXS;
  }
  function formHTML() {
    var f = U.form, many = f.ids.length > 1, r = !many && staffOf().filter(function (x) { return x.id === f.ids[0]; })[0];
    var who = f.pick ? '<label class="ac-f"><span>Nhân viên</span><select id="rt-who" onchange="FBTQRetestUI.who(this.value)"><option value="">— Chọn nhân viên —</option>' + staffOf().filter(function (x) { return stateOf(x).code === 'ok'; }).map(function (x) { return '<option value="' + E(x.id) + '"' + (x.id === f.who ? ' selected' : '') + '>' + E(x.name) + (x.crate && typeof x.crate.v === 'number' ? ' · chốt ' + x.crate.v + '%' : '') + '</option>'; }).join('') + '</select></label>' : '';
    return '<div class="rt-form" id="rt-form"><h4>' + (f.edit ? 'Sửa sát hạch riêng' : 'Giao sát hạch riêng') + (f.pick ? ' cho nhân viên' : ' · ' + (many ? f.ids.length + ' nhân viên dưới ' + RT.rate + '%' : E(r ? r.name : ''))) + '</h4>' +
      '<div class="rt-g">' + who +
      '<label class="ac-f"><span>Lý do</span><select id="rt-reason">' + REASONS.map(function (x) { return '<option' + (x === f.reason ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></label>' +
      (many ? '' : '<label class="ac-f"><span>Tỉ lệ chốt hiện tại (%)</span><input class="nm" id="rt-rate" type="number" min="0" max="100" step="0.1" value="' + (typeof f.rate === 'number' ? f.rate : '') + '" placeholder="Không bắt buộc"></label>') +
      '<label class="ac-f"><span>Điểm đạt mỗi tình huống</span><input class="nm" id="rt-min" type="number" min="50" max="100" value="' + f.min + '"></label></div>' +
      '<div class="ac-f"><span>Tình huống bắt buộc (1–5)</span>' + scenPick(f.scen, 'rt-s') + '</div>' +
      '<label class="ac-f"><span>Ghi chú cho nhân viên</span><textarea id="rt-note" rows="2" maxlength="300" placeholder="Ví dụ: Luyện kỹ bước khai thác nhu cầu trước khi báo giá">' + E(f.note || '') + '</textarea></label>' +
      '<div class="ac"><button class="btn" id="rt-save" onclick="FBTQRetestUI.save()"' + (U.busy ? ' disabled' : '') + '>' + (U.busy ? 'Đang lưu…' : f.edit ? 'Lưu thay đổi' : 'Giao sát hạch & tạm khóa nghe máy') + '</button><button class="btn g" onclick="FBTQRetestUI.cancel()">Hủy</button></div></div>';
  }
  /* ---------- Trang gộp: sát hạch đầu vào + sát hạch lại ---------- */
  var CS = function (r) { return window.FBTQCert && FBTQCert.status ? FBTQCert.status(r, r.pass, r.hist) : null; };
  function rowState(r) {
    var c = CS(r), s = stateOf(r), ph;
    if (s.code === 'wait') ph = { k: 'rtw', t: '⏳ Chờ mở lại nghe máy', cls: 'warn' };
    else if (s.code === 'lock') ph = { k: 'rtl', t: '🔒 Tạm khóa · sát hạch lại', cls: 'bad' };
    else if (c && c.cert) ph = { k: 'ok', t: '✓ Được nghe máy', cls: 'good' };
    else if (c && c.eligible) ph = { k: 'cw', t: '⏳ Chờ cấp chứng nhận', cls: 'warn' };
    else ph = { k: 'new', t: 'Chưa được nghe máy', cls: 'gray' };
    return { c: c, s: s, ph: ph };
  }
  var dots = function (per, min) {
    return '<span class="rt-prog">' + per.map(function (p) { return '<span class="rt-dot' + (p.passT ? ' ok' : '') + '" title="' + E(sName(p.s)) + (p.passT ? ' · đạt ' + p.best : p.tries ? ' · cao nhất ' + p.best + ' (cần ' + min + ')' : ' · chưa luyện') + '">' + (p.best || '–') + '</span>'; }).join('') + '</span>';
  };
  function unified(t) {
    TM = t; var cfg = window.FBTQCert && FBTQCert.cfg ? FBTQCert.cfg() : { scen: [], min: 75 };
    var L = staffOf().map(function (r) { var x = rowState(r); x.r = r; return x; });
    var by = function (k) { return L.filter(function (x) { return k.indexOf(x.ph.k) >= 0; }); };
    var low = L.filter(function (x) { return lowRate(x.r) && x.ph.k === 'ok'; });
    var done = L.filter(function (x) { return x.c && x.c.cert && x.c.daysCert != null; }), Y = done.length ? Math.round(done.reduce(function (a, x) { return a + x.c.daysCert; }, 0) / done.length) : null;
    var F = { '': null, wait: ['rtw', 'cw'], new: ['new'], lock: ['rtl'], ok: ['ok'] };
    var rows = L.filter(function (x) { return !U.f || (U.f === 'low' ? lowRate(x.r) : F[U.f].indexOf(x.ph.k) >= 0); })
      .sort(function (a, b) { var o = { cw: 0, rtw: 1, rtl: 2, new: 3, ok: 4 }; return o[a.ph.k] - o[b.ph.k] || ((a.r.crate || {}).v || 101) - ((b.r.crate || {}).v || 101); })
      .map(function (x) {
        var r = x.r, c = x.c, s = x.s, ra = r.ra, cr = r.crate && typeof r.crate.v === 'number' ? r.crate.v : null, id = E(r.id);
        var day = c && c.start.t ? Math.max(1, Math.ceil((Date.now() - c.start.t) / DAY)) : null;
        var onb = c ? dots(c.per, cfg.min) + '<small class="mu" style="display:block">' + (c.cert ? 'Được cấp sau <b>' + c.daysCert + ' ngày</b>' : c.eligible ? 'Đạt đủ sau ' + c.daysEligible + ' ngày' : c.done + '/' + c.per.length + ' đạt' + (day ? ' · ngày thứ ' + day : '')) + '</small>' : '—';
        var rt = s.p ? dots(s.p.per, ra.min) + '<small class="mu" style="display:block">' + E(ra.reason) + ' · cần ' + ra.min + '</small>' : '<span class="mu">—</span>';
        var det = x.ph.k === 'ok' ? (s.auto ? 'Tự động mở lại ' + fmtD(s.p.doneAt) : c.cert.auto ? 'Tự động xác nhận ' + fmtD(c.cert.at) : 'Cấp ' + fmtD(c.cert.at) + ' · ' + E(c.cert.byName || '')) : x.ph.k === 'new' ? (c ? 'Bắt đầu ' + fmtD(c.start.t) : '') : x.ph.k === 'cw' ? 'Đủ điều kiện ' + fmtD(c.eligibleAt) : 'Giao ' + fmtD(ra.at);
        return '<tr><td class="nm-cell">' + (window.FBTQ_av ? FBTQ_av(r.name, r.av, 'sm') : '') + '<b>' + E(r.name) + '</b><small class="mu" style="display:block">' + E(r.email || '') + '</small></td>' +
          '<td><span class="rt-cr"><input type="number" min="0" max="100" step="0.1" value="' + (cr == null ? '' : cr) + '" aria-label="Tỉ lệ chốt của ' + E(r.name) + '" onchange="FBTQRetestUI.rate(\'' + id + '\',this.value)"><small>%</small></span>' + (cr != null && cr < RT.rate ? '<span class="st bad rt-low">Dưới ' + RT.rate + '%</span>' : '') + '</td>' +
          '<td>' + onb + '</td><td>' + rt + '</td>' +
          '<td><span class="st ' + x.ph.cls + ' ph-st">' + x.ph.t + '</span><small class="mu" style="display:block">' + det + '</small></td><td class="ct-act">' +
          (x.ph.k === 'cw' && r.id !== cl.uid ? '<button class="btn sm" onclick="FBTQCertUI.grant(\'' + id + '\')">Cấp chứng nhận</button>' : '') +
          (x.ph.k === 'rtw' ? '<button class="btn sm" onclick="FBTQRetestUI.unlock(\'' + id + '\')">Mở lại nghe máy</button>' : '') +
          (s.code === 'ok' ? '<button class="btn g sm" onclick="FBTQRetestUI.open(\'' + id + '\')">Giao sát hạch</button>' : '') +
          (s.code !== 'ok' ? '<button class="btn g sm" onclick="FBTQRetestUI.open(\'' + id + '\',1)">Sửa</button><button class="btn danger-g sm" onclick="FBTQRetestUI.cancelRa(\'' + id + '\')">Hủy giao</button>' : '') +
          (c && c.cert ? '<button class="btn danger-g sm" onclick="FBTQCertUI.revoke(\'' + id + '\')">Thu hồi</button>' : '') +
          (window.FBTQReview && r.n ? '<button class="btn g sm" onclick="FBTQReview.go(\'' + id + '\')">Hội thoại</button>' : '') + '</td></tr>';
      }).join('');
    var chip = function (k, l, n) { return '<button type="button" class="' + (U.f === k ? 'on' : '') + '" onclick="FBTQRetestUI.f(\'' + k + '\')">' + l + ' <b>' + n + '</b></button>'; };
    var kpi = function (l, v, sub, col) { return '<div class="kc"><span class="kc-l">' + l + '</span><span class="kc-v"' + (col ? ' style="color:' + col + '"' : '') + '>' + v + '</span><span class="kc-s"><span class="dl na">' + sub + '</span></span></div>'; };
    var au = AUTO();
    return '<p class="sub" style="margin:-6px 0 10px">Nhân viên mới phải đạt ' + cfg.scen.length + ' tình huống bắt buộc (không cờ lỗi, AI chấm) ' + (au ? 'là được <b>xác nhận ngay</b>' : 'rồi Leader xác nhận') + ' “Đủ điều kiện nghe máy” mới được nhận data thật. Người đang nghe máy mà cần kèm cặp (ví dụ tỉ lệ chốt dưới ' + RT.rate + '%) có thể bị giao sát hạch lại và tạm khóa nghe máy cho đến khi đạt lại.</p>' +
      '<div class="ct-set"><label class="ct-pass"><span><b>Điểm đạt sát hạch đầu vào</b><small>mỗi tình huống bắt buộc</small></span><select id="ct-pass" onchange="FBTQRetestUI.min(this.value)">' + [60, 65, 70, 75, 80].concat([60, 65, 70, 75, 80].indexOf(cfg.min) < 0 ? [cfg.min] : []).sort(function (a, b) { return a - b; }).map(function (v) { return '<option value="' + v + '"' + (v === cfg.min ? ' selected' : '') + '>Từ ' + v + ' điểm</option>'; }).join('') + '</select></label>' +
      '<label class="ct-auto"><input type="checkbox" id="ct-auto"' + (au ? ' checked' : '') + ' onchange="FBTQRetestUI.auto(this.checked)"><span><b>Đủ điểm thì tự động xác nhận</b><small>' + (au ? 'Đang bật: nhân viên đạt đủ các tình huống bắt buộc được xác nhận “Đủ điều kiện nghe máy” / mở lại nghe máy ngay, không cần chờ Leader. Leader vẫn xem hội thoại và thu hồi được.' : 'Đang tắt: nhân viên đạt đủ sẽ ở trạng thái “Chờ xác nhận” cho đến khi Leader bấm xác nhận.') + '</small></span></label></div>' +
      '<div class="dk">' + kpi('Được nghe máy', by(['ok']).length + '<small>/' + L.length + '</small>', 'có chứng nhận, không bị khóa', '#0b6b36') + kpi('Chờ Leader xác nhận', by(['cw', 'rtw']).length, au ? 'chỉ khi đã thu hồi chứng nhận' : 'cấp chứng nhận hoặc mở lại', '#8a4a00') +
      kpi('Đang sát hạch', by(['new', 'rtl']).length, by(['new']).length + ' người mới · ' + by(['rtl']).length + ' sát hạch lại', 'var(--pr-700)') +
      kpi('Thời gian đạt TB', Y == null ? '–' : Y + '<small> ngày</small>', done.length + ' người đã đạt, tính từ ngày vào làm') + '</div>' +
      '<section class="bx rt-sec" id="rt-sec"><div class="dp-h"><div><h3>Danh sách sát hạch nhân viên</h3><p>Số ngày tính từ ngày vào làm (trong hồ sơ), nếu chưa có thì từ ngày tạo tài khoản. Bấm vào ô điểm để xem tên tình huống.</p></div></div>' +
      '<div class="rt-bar"><div class="ph-chips">' + chip('', 'Tất cả', L.length) + chip('wait', '⏳ Chờ xác nhận', by(['cw', 'rtw']).length) + chip('new', 'Nhân viên mới', by(['new']).length) + chip('lock', '🔒 Sát hạch lại', by(['rtl']).length) + chip('ok', '✓ Được nghe máy', by(['ok']).length) + chip('low', 'Tỉ lệ chốt < ' + RT.rate + '%', L.filter(function (x) { return lowRate(x.r); }).length) + '</div>' +
      '<span class="rt-tools"><button class="btn sm" id="rt-pick" onclick="FBTQRetestUI.pick()">+ Giao sát hạch cho nhân viên</button>' + (low.length ? '<button class="btn g sm" onclick="FBTQRetestUI.bulk()">Giao sát hạch lại cho ' + low.length + ' người dưới ' + RT.rate + '%</button>' : '') + '</span></div>' +
      (U.form ? formHTML() : '') +
      (rows ? '<div class="tbw"><table class="tb dt rt-tb"><thead><tr><th>Nhân viên</th><th>Tỉ lệ chốt</th><th>Sát hạch đầu vào</th><th>Sát hạch lại</th><th>Nghe máy</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' : '<div class="dash-empty"><b>Không có nhân viên ở mục này</b></div>') +
      '<p class="mu" style="font-size:12.5px;margin:8px 0 0">Sát hạch đầu vào: ' + cfg.scen.map(function (s, i) { return (i + 1) + '. ' + E(sName(s)); }).join(' · ') + '. Tỉ lệ chốt do Leader nhập tay (app chưa nối với tổng đài/CRM). Trạng thái nghe máy là để Leader quản lý; app không tự bật/tắt số điện thoại hay tổng đài.</p>' +
      '<details class="rt-cfg"><summary>Mặc định khi giao sát hạch lại</summary><div class="rt-g"><label class="ac-f"><span>Ngưỡng tỉ lệ chốt (%)</span><input class="nm" id="rtc-rate" type="number" min="0" max="100" value="' + RT.rate + '"></label><label class="ac-f"><span>Điểm đạt</span><input class="nm" id="rtc-min" type="number" min="50" max="100" value="' + RT.min + '"></label></div>' +
      '<div class="ac-f"><span>Tình huống mặc định</span>' + scenPick(RT.scen, 'rtc-s') + '</div><div class="ac"><button class="btn g" onclick="FBTQRetestUI.saveCfg()">Lưu mặc định</button></div></details></section>';
  }
  window.FBTQ_certPage = unified;
  var paint = function () { if (page === 'm_cert' && TM) { var y = window.scrollY; $('#v').innerHTML = hd('Sát hạch nhân viên') + unified(TM); window.scrollTo(0, y); } };
  if (R.m_cert) { var _mc = R.m_cert; R.m_cert = async function () { await loadCfg(); return _mc.apply(this, arguments); }; }
  var findR = function (id) { return staffOf().filter(function (x) { return x.id === id; })[0]; };
  var picked = function (name) { return [].slice.call(document.querySelectorAll('select[name="' + name + '"]')).map(function (x) { return +x.value; }); };
  var dup = function (L) { return new Set(L).size !== L.length; };
  async function upd(id, patch) { await fdb.doc('users/' + id).update(patch); Object.assign(findR(id), patch); }
  window.FBTQRetestUI = {
    f: function (v) { U.f = v; paint(); },
    add: function (btn) {
      var box = btn.closest('.rt-sl'), name = box.dataset.name, used = picked(name), n = box.querySelectorAll('.rt-sr').length;
      if (n >= MAXS) return;
      var free = S.map(function (s, i) { return i; }).filter(function (i) { return visible(i) && used.indexOf(i) < 0; })[0];
      btn.insertAdjacentHTML('beforebegin', rowHTML(name, n + 1, free)); renum(box);
      var sel = box.querySelectorAll('select'); sel[sel.length - 1].focus();
    },
    rm: function (btn) { var box = btn.closest('.rt-sl'); if (box.querySelectorAll('.rt-sr').length <= 1) return; btn.closest('.rt-sr').remove(); renum(box); },
    open: function (id, edit) {
      var r = findR(id); if (!r) return; var ra = edit && r.ra;
      U.form = { ids: [id], edit: !!edit, reason: ra ? ra.reason : lowRate(r) ? 'Tỉ lệ chốt thấp' : REASONS[0], rate: ra ? ra.rate : (r.crate ? r.crate.v : null), scen: ra ? ra.scen.slice() : RT.scen.slice(), min: ra ? ra.min : RT.min, note: ra ? ra.note : '' };
      paint(); var f = document.getElementById('rt-form'); if (f) f.scrollIntoView({ behavior: 'smooth', block: 'center' });
    },
    bulk: function () {
      var ids = staffOf().filter(function (r) { return lowRate(r) && rowState(r).ph.k === 'ok'; }).map(function (r) { return r.id; }); if (!ids.length) return;
      U.form = { ids: ids, edit: false, reason: 'Tỉ lệ chốt thấp', rate: null, scen: RT.scen.slice(), min: RT.min, note: '' }; paint();
    },
    pick: function () {
      U.form = { ids: [], pick: true, who: '', edit: false, reason: REASONS[0], rate: null, scen: RT.scen.slice(), min: RT.min, note: '' };
      paint(); var f = document.getElementById('rt-form'); if (f) f.scrollIntoView({ behavior: 'smooth', block: 'center' });
    },
    who: function (id) {
      var f = U.form, r = findR(id); if (!f) return; f.who = id; f.ids = id ? [id] : [];
      var rate = document.getElementById('rt-rate'), rs = document.getElementById('rt-reason');
      if (r && r.crate && typeof r.crate.v === 'number' && rate && rate.value === '') rate.value = r.crate.v;
      if (r && lowRate(r) && rs) rs.value = 'Tỉ lệ chốt thấp';
    },
    cancel: function () { U.form = null; paint(); },
    save: async function () {
      var f = U.form; if (!f || U.busy) return;
      if (f.pick && !f.ids.length) return toast('Hãy chọn nhân viên cần giao sát hạch.', 'bad');
      var scen = picked('rt-s'), min = Math.round(+document.getElementById('rt-min').value), reason = document.getElementById('rt-reason').value;
      var rateEl = document.getElementById('rt-rate'), rate = rateEl && rateEl.value !== '' ? Math.round(+rateEl.value * 10) / 10 : null;
      var note = String((document.getElementById('rt-note') || {}).value || '').trim().slice(0, 300);
      if (!scen.length || scen.length > MAXS) return toast('Hãy chọn từ 1 đến 5 tình huống bắt buộc.', 'bad');
      if (dup(scen)) return toast('Các tình huống bắt buộc phải khác nhau.', 'bad');
      if (!(min >= 50 && min <= 100)) return toast('Điểm đạt phải từ 50 đến 100.', 'bad');
      if (rate != null && !(rate >= 0 && rate <= 100)) return toast('Tỉ lệ chốt phải từ 0 đến 100%.', 'bad');
      U.busy = true; paint(); var ok = 0, fail = 0;
      for (var i = 0; i < f.ids.length; i++) {
        var r = findR(f.ids[i]); if (!r) continue;
        var rr = f.ids.length > 1 ? (r.crate ? r.crate.v : null) : rate;
        var ra = { status: 'open', at: f.edit && r.ra ? r.ra.at : Date.now(), by: (cl.prof && cl.prof.email) || '', byName: st.name, reason: reason, rate: rr, scen: scen, min: min, note: note };
        var patch = { ra: ra }; if (f.ids.length === 1 && rate != null) patch.crate = { v: rate, at: Date.now(), by: st.name };
        try { await upd(r.id, patch); ok++; } catch (e) { fail++; if (perm(e)) { toast(RULES, 'bad'); break; } }
      }
      U.busy = false; if (ok) { U.form = null; toast(f.edit ? 'Đã lưu thay đổi.' : 'Đã giao sát hạch riêng cho ' + ok + ' nhân viên. Trạng thái: Tạm khóa nghe máy.', 'ok'); }
      if (fail && ok) toast(fail + ' người chưa lưu được, hãy thử lại.', 'bad');
      paint();
    },
    rate: async function (id, v) {
      var r = findR(id); if (!r) return;
      var n = v === '' ? null : Math.round(+v * 10) / 10;
      if (n != null && !(n >= 0 && n <= 100)) { toast('Tỉ lệ chốt phải từ 0 đến 100%.', 'bad'); paint(); return; }
      try { await upd(id, { crate: n == null ? null : { v: n, at: Date.now(), by: st.name } }); toast('Đã lưu tỉ lệ chốt của ' + r.name + '.', 'ok'); }
      catch (e) { toast(perm(e) ? RULES : 'Không lưu được, kiểm tra mạng.', 'bad'); }
      paint();
    },
    unlock: async function (id) {
      var r = findR(id); if (!r || !r.ra) return;
      if (!(await ask('Mở lại nghe máy cho ' + r.name + '? Hãy chắc chắn đã xem lại hội thoại các buổi sát hạch.', { title: 'Mở lại nghe máy', ok: 'Mở lại nghe máy' }))) return;
      var p = progress(r.ra, r.pass, r.hist);
      var done = Object.assign({}, r.ra, { status: 'done', doneAt: Date.now(), doneBy: (cl.prof && cl.prof.email) || '', doneByName: st.name, result: p ? p.per.map(function (x) { return { s: x.s, total: x.best, t: x.passT }; }) : [] });
      try { await upd(id, { ra: null, raHist: [done].concat(r.raHist || []).slice(0, 10) }); toast('Đã mở lại nghe máy cho ' + r.name + '.', 'ok'); }
      catch (e) { toast(perm(e) ? RULES : 'Không lưu được.', 'bad'); }
      paint();
    },
    cancelRa: async function (id) {
      var r = findR(id); if (!r || !r.ra) return;
      if (!(await ask('Hủy sát hạch riêng của ' + r.name + '? Nhân viên sẽ trở lại trạng thái được nghe máy.', { title: 'Hủy giao sát hạch', ok: 'Hủy giao', danger: 1 }))) return;
      var c = Object.assign({}, r.ra, { status: 'cancel', doneAt: Date.now(), doneByName: st.name });
      try { await upd(id, { ra: null, raHist: [c].concat(r.raHist || []).slice(0, 10) }); toast('Đã hủy giao sát hạch.', 'ok'); }
      catch (e) { toast(perm(e) ? RULES : 'Không lưu được.', 'bad'); }
      paint();
    },
    min: async function (v) {
      v = Math.round(+v); if (!(v >= 50 && v <= 100)) return toast('Điểm đạt phải từ 50 đến 100.', 'bad');
      var cc = window.FBTQCert && FBTQCert.cfg ? FBTQCert.cfg() : null, base = CFGRAW || {};
      var doc = Object.assign({}, base, { scen: (cc && cc.scen) || base.scen || [10, 13, 3], min: v, rt: base.rt || { rate: RT.rate, scen: RT.scen, min: RT.min }, auto: cc ? cc.auto !== false : true, updated: Date.now() });
      try { await fdb.doc('cert_cfg/main').set(doc); CFGRAW = doc; if (cc) cc.min = v; toast('Đã lưu: sát hạch đầu vào đạt từ ' + v + ' điểm mỗi tình huống.', 'ok'); }
      catch (e) { toast(perm(e) ? RULES : 'Không lưu được.', 'bad'); }
      paint();
    },
    auto: async function (on) {
      var cc = window.FBTQCert && FBTQCert.cfg ? FBTQCert.cfg() : null, base = CFGRAW || {};
      var doc = Object.assign({}, base, { scen: (cc && cc.scen) || base.scen || [10, 13, 3], min: (cc && cc.min) || base.min || 75, rt: base.rt || { rate: RT.rate, scen: RT.scen, min: RT.min }, auto: !!on, updated: Date.now() });
      try { await fdb.doc('cert_cfg/main').set(doc); CFGRAW = doc; if (cc) cc.auto = !!on; toast(on ? 'Đã bật: đủ điểm thì tự động xác nhận.' : 'Đã tắt tự động: Leader xác nhận thủ công.', 'ok'); }
      catch (e) { toast(perm(e) ? RULES : 'Không lưu được.', 'bad'); }
      paint();
    },
    saveCfg: async function () {
      var rate = +document.getElementById('rtc-rate').value, min = Math.round(+document.getElementById('rtc-min').value), scen = picked('rtc-s');
      if (!(rate >= 0 && rate <= 100)) return toast('Ngưỡng tỉ lệ chốt phải từ 0 đến 100%.', 'bad');
      if (!(min >= 50 && min <= 100)) return toast('Điểm đạt phải từ 50 đến 100.', 'bad');
      if (!scen.length || scen.length > MAXS) return toast('Hãy chọn từ 1 đến 5 tình huống.', 'bad');
      if (dup(scen)) return toast('Các tình huống phải khác nhau.', 'bad');
      var base = CFGRAW || {}, cfg = window.FBTQ_certCfg ? FBTQ_certCfg() : null;
      var doc = Object.assign({}, base, { scen: (cfg && cfg.scen) || base.scen || [10, 13, 3], min: (cfg && cfg.min) || base.min || 75, rt: { rate: rate, scen: scen, min: min }, updated: Date.now() });
      try { await fdb.doc('cert_cfg/main').set(doc); CFGRAW = doc; RT = { rate: rate, scen: scen, min: min }; toast('Đã lưu mặc định sát hạch riêng.', 'ok'); }
      catch (e) { toast(perm(e) ? RULES : 'Không lưu được.', 'bad'); }
      paint();
    }
  };

  /* ---------- Huy hiệu ở trang Nhân viên ---------- */
  var _ms = R.m_staff;
  R.m_staff = async function () {
    await _ms.apply(this, arguments); if (!TM) return;
    document.querySelectorAll('#v table.tb tr').forEach(function (tr) {
      var c = tr.querySelectorAll('td'); if (c.length < 2 || tr.querySelector('.rt-badge')) return;
      var r = TM.filter(function (x) { return (x.email || '') === (c[1].textContent || '').trim(); })[0]; if (!r) return;
      var s = stateOf(r); if (s.code === 'ok') return;
      c[0].insertAdjacentHTML('beforeend', ' <span class="ct-badge rt-badge ' + (s.code === 'wait' ? 'wait' : 'bad') + '">' + (s.code === 'wait' ? '⏳ Chờ mở lại' : '🔒 Tạm khóa nghe máy') + '</span>');
    });
  };
})();
