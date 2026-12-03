/* =====================================================================
   FBTQ Sales Coach — Sát hạch "Đủ điều kiện nghe máy"
   - Nhân viên mới phải đạt N tình huống bắt buộc (mặc định 3): ≥ điểm đạt (mặc định 75),
     không cờ lỗi, do AI chấm. Đủ → TỰ ĐỘNG xác nhận "Đủ điều kiện nghe máy" (mặc định, cert_cfg/main.auto)
     hoặc, nếu Leader tắt tự động, "Chờ Leader xác nhận" → Leader cấp chứng nhận.
     Thu hồi ghi users.cert = {rv} → không tự động xác nhận lại, Leader cấp lại thủ công.
   - Quản lý: trang "Sát hạch" — ai đạt, đang ở bước nào, mất bao nhiêu ngày, cấp/thu hồi chứng nhận,
     cài tình huống bắt buộc và điểm đạt.
   Dữ liệu: results/{uid}.pass (nhân viên tự ghi kết quả đạt), users/{uid}.cert (chỉ Quản lý ghi),
   cert_cfg/main (Quản lý cài). Rollback: xoá khối <script id="fbtq-cert-js">.
   ===================================================================== */
(function () {
  'use strict';
  if (typeof R === 'undefined' || typeof show !== 'function') return;
  var E = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var toast = function (m, t) { if (window.fbtqToast) fbtqToast(m, { type: t }); else alert(m); };
  var perm = function (e) { return /permission/i.test((e && (e.code || e.message)) || ''); };
  var DAY = 864e5, FLOOR = 60, KEEP = 10;
  var DEF = { scen: [10, 13, 3], min: 70, auto: true };
  var CFG = JSON.parse(JSON.stringify(DEF));
  var pd = function (d) { var x = String(d || '').split('/'); return x.length === 3 ? new Date(+x[2], +x[1] - 1, +x[0]).getTime() : 0; };
  var tOf = function (h) { return h.t || pd(h.date); };
  var sName = function (i) { return S[i] ? S[i][0] : 'Tình huống #' + (i + 1); };
  var fmtD = function (t) { return t ? new Date(t).toLocaleDateString('vi-VN') : '—'; };
  var ymd = function (s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : 0; };

  /* ---------- Lưu kết quả đạt (không bị mất khi lịch sử chỉ giữ 30 buổi) ---------- */
  function mergePass(pass, hist) {
    var P0 = JSON.parse(JSON.stringify(pass || {}));
    (hist || []).forEach(function (h) {
      if (!h || !h.ai || (h.flags && h.flags.length) || !(h.total >= FLOOR)) return;
      var k = String(h.s), L = P0[k] || [], t = tOf(h); if (!t) return;
      if (L.some(function (x) { return x.t === t; })) return;
      L.push({ t: t, total: h.total }); L.sort(function (a, b) { return a.t - b.t; });
      while (L.length > KEEP) { var lo = 0; L.forEach(function (x, i) { if (x.total < L[lo].total) lo = i; }); L.splice(lo, 1); }
      P0[k] = L;
    });
    return P0;
  }
  window.FBTQ_certCfg = function () { return { scen: CFG.scen.slice(), min: CFG.min, auto: CFG.auto }; };
  window.FBTQ_pass = function () { st.pass = mergePass(st.pass, st.hist); return st.pass; };

  /* ---------- Tính trạng thái sát hạch ---------- */
  function startRef(u, hist) {
    var s = ymd(u && u.start); if (s) return { t: s, src: 'Ngày vào làm' };
    if (u && u.createdAt) return { t: u.createdAt, src: 'Ngày tạo tài khoản' };
    var f = (hist || []).map(tOf).filter(Boolean).sort()[0]; return { t: f || 0, src: 'Buổi luyện đầu tiên' };
  }
  function status(u, pass, hist) {
    var P0 = mergePass(pass, hist), per = CFG.scen.map(function (s) {
      var L = P0[String(s)] || [], ok = L.filter(function (x) { return x.total >= CFG.min; });
      var tries = (hist || []).filter(function (h) { return h.s === s; });
      return { s: s, best: L.reduce(function (m, x) { return Math.max(m, x.total); }, 0) || tries.reduce(function (m, h) { return Math.max(m, h.total || 0); }, 0), passT: ok.length ? ok[0].t : 0, tries: tries.length };
    });
    var done = per.filter(function (p) { return p.passT; }).length, eligible = done === per.length && per.length > 0;
    var eAt = eligible ? Math.max.apply(null, per.map(function (p) { return p.passT; })) : 0, cert = u && u.cert && u.cert.at ? u.cert : null, sr = startRef(u, hist);
    // Tự động xác nhận khi đủ điểm (trừ khi Leader đã thu hồi: cert = {rv})
    if (!cert && eligible && CFG.auto && !(u && u.cert && u.cert.rv)) cert = { at: eAt, auto: true, byName: 'Tự động (đủ điểm)' };
    var days = function (t) { return t && sr.t ? Math.max(0, Math.ceil((t - sr.t) / DAY)) : null; };
    return { per: per, done: done, eligible: eligible, eligibleAt: eAt, cert: cert, start: sr, daysEligible: days(eAt), daysCert: cert ? days(cert.at) : null,
      code: cert ? 'Đạt' : eligible ? 'Chờ xác nhận' : done || (hist || []).some(function (h) { return CFG.scen.indexOf(h.s) >= 0; }) ? 'Đang sát hạch' : 'Chưa bắt đầu' };
  }
  var why = function (h) {
    if (CFG.scen.indexOf(h.s) < 0) return null;
    if (!h.ai) return 'Buổi này chấm tự động theo từ khóa (AI không phản hồi) nên chưa được tính sát hạch — hãy luyện lại.';
    if (h.flags && h.flags.length) return 'Có cờ lỗi nghiêm trọng nên chưa được tính sát hạch.';
    if (h.total < CFG.min) return 'Cần đạt từ ' + CFG.min + ' điểm để được tính sát hạch (buổi này ' + h.total + ').';
    return '';
  };

  /* ---------- Cấu hình ---------- */
  async function loadCfg() {
    try { var d = await fdb.doc('cert_cfg/main').get(); if (d.exists) { var c = d.data(); if (Array.isArray(c.scen) && c.scen.length) CFG.scen = c.scen.map(Number).filter(function (i) { return S[i]; }); if (+c.min) CFG.min = +c.min; if (typeof c.auto === 'boolean') CFG.auto = c.auto; } } catch (e) {}
    if (!CFG.scen.length) CFG.scen = DEF.scen.filter(function (i) { return S[i]; });
  }
  if (typeof loadVD === 'function') { var _lv = loadVD; loadVD = async function () { await _lv.apply(this, arguments); await loadCfg(); }; }
  var me = function () { return status(cl.prof || {}, st.pass, st.hist); };

  /* ---------- Thông báo ---------- */
  window.FBTQCert = {
    status: function (u, pass, hist) { return status(u, pass, hist); }, cfg: function () { return CFG; }, name: sName,
    items: function () {
      var L = [], m = me();
      if (m.cert) L.push({ k: 'cert', t: m.cert.at, ic: '🎓', title: 'Bạn đã được cấp chứng nhận “Đủ điều kiện nghe máy”', body: m.cert.auto ? 'Tự động xác nhận vì đã đạt đủ ' + m.per.length + ' tình huống bắt buộc' : 'Xác nhận bởi ' + (m.cert.byName || 'Leader') });
      if (isLead() && TM) TM.forEach(function (r) {
        if (r.role === 'Quản lý') return; var s = status(r, r.pass, r.hist);
        if (s.eligible && !s.cert) L.push({ k: 'certq', t: s.eligibleAt, ic: '🎓', title: r.name + ' đã đủ điều kiện sát hạch', body: 'Đạt ' + s.per.length + '/' + s.per.length + ' tình huống bắt buộc · chờ Leader xác nhận' });
      });
      return L;
    }
  };

  /* ---------- Nhân viên: thẻ sát hạch ở trang chủ ---------- */
  function card(m, compact) {
    var rows = m.per.map(function (p) {
      return '<li class="' + (p.passT ? 'ok' : '') + '"><span class="ct-ck">' + (p.passT ? '✓' : '') + '</span><span class="ct-n"><b>' + E(sName(p.s)) + '</b><small>' + (p.passT ? 'Đạt ngày ' + fmtD(p.passT) : p.tries ? 'Đã luyện ' + p.tries + ' lần · cao nhất ' + p.best + ' điểm' : 'Chưa luyện') + '</small></span>' +
        (p.passT ? '<span class="pill r-ex">' + p.best + '</span>' : '<button class="btn sm" onclick="start(' + p.s + ')">▶ Luyện</button>') + '</li>';
    }).join('');
    var head = m.cert ? '<div class="ct-ok">🎓 Đã được cấp chứng nhận <b>Đủ điều kiện nghe máy</b> ngày ' + fmtD(m.cert.at) + '<button class="btn g sm" onclick="go(\'cert\')">Xem chứng nhận</button></div>'
      : m.eligible ? '<div class="ct-wait">⏳ Đã đạt đủ ' + m.per.length + ' tình huống. Đang chờ Leader xem lại hội thoại và xác nhận.</div>'
        : '<p class="sub" style="margin:0 0 10px">Đạt ' + m.per.length + ' tình huống bắt buộc, mỗi tình huống từ <b>' + CFG.min + ' điểm</b>, không có cờ lỗi, do AI chấm. ' + (CFG.auto ? 'Đạt đủ là được <b>xác nhận ngay</b> “Đủ điều kiện nghe máy”.' : 'Sau đó Leader xác nhận để cấp chứng nhận.') + '</p>';
    return '<section class="bx ct-card' + (m.cert ? ' done' : '') + '" id="ct-card"><div class="dp-h"><div><h3>🎓 Sát hạch “Đủ điều kiện nghe máy”</h3><p>' + m.done + '/' + m.per.length + ' tình huống đạt</p></div><span class="kc-bar ct-bar"><i style="width:' + Math.round(m.done / Math.max(1, m.per.length) * 100) + '%"></i></span></div>' + head +
      (m.cert && compact ? '' : '<ul class="ct-list">' + rows + '</ul>') + '</section>';
  }
  var _home = R.home;
  R.home = function () {
    _home.apply(this, arguments);
    var k = document.querySelector('#v .dk'); if (!k || document.getElementById('ct-card')) return;
    k.insertAdjacentHTML('afterend', card(me(), true));
  };
  var _prac = R.prac;
  R.prac = function () {
    _prac.apply(this, arguments);
    document.querySelectorAll('#v .card .sc').forEach(function (r) {
      var bt = r.querySelector('button[onclick]'), mm = bt && (bt.getAttribute('onclick') || '').match(/start\((\d+)\)/), b = r.querySelector('b');
      if (mm && CFG.scen.indexOf(+mm[1]) >= 0 && b && !b.querySelector('.ct-tag')) b.insertAdjacentHTML('beforeend', ' <span class="aikb-tag ct-tag">🎓 Bắt buộc sát hạch</span>');
    });
  };
  var _show = show;
  show = function (i) {
    _show.apply(this, arguments);
    var h = st.hist[i], w = h && why(h), card_ = document.querySelector('#v .card'); if (w === null || !card_ || card_.querySelector('.ct-note')) return;
    var big = card_.querySelector('.big');
    if (big) big.insertAdjacentHTML('afterend', '<div class="ct-note ' + (w ? 'ct-no' : 'ct-yes') + '">' + (w ? '🎓 ' + E(w) : '🎓 Buổi này <b>đạt yêu cầu sát hạch</b> tình huống “' + E(sName(h.s)) + '”.') + '</div>');
  };

  /* ---------- Giấy chứng nhận ---------- */
  function certHTML(name, u, s) {
    var c = s.cert, code = 'FBTQ-' + String(c.at).slice(-6) + '-' + String(name).replace(/[^A-Za-zÀ-ỹ]/g, '').slice(0, 3).toUpperCase();
    return '<div class="ct-paper"><img src="' + IMG.trophy + '" alt=""><small>CÔNG TY CỔ PHẦN TRUYỀN THÔNG MEDIA FBTQ</small><h2>GIẤY CHỨNG NHẬN</h2><p class="ct-k">Chứng nhận</p><h1>' + E(name) + '</h1>' +
      '<p>' + E([u.title, u.dept].filter(Boolean).join(' · ') || 'Nhân viên Telesale') + '</p><p class="ct-big">ĐỦ ĐIỀU KIỆN NGHE MÁY</p>' +
      '<p>Đã hoàn thành sát hạch ' + s.per.length + ' tình huống bắt buộc trên FBTQ Sales Coach, mỗi tình huống đạt từ ' + (c.min || CFG.min) + ' điểm, không vi phạm tuân thủ.</p>' +
      '<ul>' + s.per.map(function (p) { return '<li>' + E(sName(p.s)) + ': <b>' + p.best + '</b>/100</li>'; }).join('') + '</ul>' +
      '<div class="ct-sig"><div><small>Ngày cấp</small><b>' + fmtD(c.at) + '</b></div><div><small>' + (c.auto ? 'Xác nhận' : 'Leader xác nhận') + '</small><b>' + E(c.auto ? 'Tự động khi đạt đủ điểm' : c.byName || '') + '</b></div><div><small>Mã chứng nhận</small><b>' + E(code) + '</b></div></div></div>';
  }
  R.cert = function () {
    var s = me();
    if (!s.cert) { $('#v').innerHTML = hd('Chứng nhận') + card(s); return; }
    $('#v').innerHTML = hd('Chứng nhận') + '<div class="ac"><button class="btn" onclick="window.print()">🖨 In / lưu PDF</button></div>' + certHTML(st.name, cl.prof || {}, s);
  };

  /* =================== Quản lý: trang Sát hạch =================== */
  if (typeof MN !== 'undefined' && !MN.some(function (x) { return x[0] === 'm_cert'; })) { var at = MN.findIndex(function (x) { return x[0] === 'm_sess'; }); MN.splice(at < 0 ? MN.length : at + 1, 0, ['m_cert', 'Sát hạch']); }
  if (typeof NI !== 'undefined') { NI.m_cert = 'check'; NI.cert = 'check'; }
  var V = { f: '' };
  var ORDER = { 'Chờ xác nhận': 0, 'Đang sát hạch': 1, 'Chưa bắt đầu': 2, 'Đạt': 3 };
  var stCls = { 'Đạt': 'good', 'Chờ xác nhận': 'warn', 'Đang sát hạch': '', 'Chưa bắt đầu': '' };
  function page_(t) {
    var staff = t.filter(function (r) { return r.role !== 'Quản lý'; }).map(function (r) { return { r: r, s: status(r, r.pass, r.hist) }; });
    var cnt = function (c) { return staff.filter(function (x) { return x.s.code === c; }).length; };
    var done = staff.filter(function (x) { return x.s.cert && x.s.daysCert != null; }), avgD = done.length ? Math.round(done.reduce(function (a, x) { return a + x.s.daysCert; }, 0) / done.length) : null;
    var L = staff.filter(function (x) { return !V.f || x.s.code === V.f; }).sort(function (a, b) { return ORDER[a.s.code] - ORDER[b.s.code] || b.s.done - a.s.done; });
    var k = function (n, l, c, f) { return '<button type="button" class="kc ct-k' + (V.f === f ? ' on' : '') + '" onclick="FBTQCertUI.f(\'' + f + '\')"><span class="kc-l">' + l + '</span><span class="kc-v" style="color:' + c + '">' + n + '</span></button>'; };
    var rows = L.map(function (x) {
      var r = x.r, s = x.s, av = window.FBTQ_av ? FBTQ_av(r.name, r.av, 'sm') : '';
      return '<tr><td class="nm-cell">' + av + '<b>' + E(r.name) + '</b><small class="mu" style="display:block">' + E(r.email || '') + '</small></td><td><span class="st ' + stCls[s.code] + '">' + s.code + '</span></td>' +
        s.per.map(function (p) { return '<td class="num">' + (p.passT ? '<span class="pill r-ex">' + p.best + '</span>' : p.tries ? '<span class="mu">' + p.best + ' · ' + p.tries + ' lần</span>' : '<span class="mu">—</span>'); }).join('') +
        '<td>' + fmtD(s.start.t) + '<small class="mu" style="display:block">' + s.start.src + '</small></td><td>' + (s.eligibleAt ? fmtD(s.eligibleAt) + '<small class="mu" style="display:block">' + s.daysEligible + ' ngày</small>' : '—') + '</td>' +
        '<td>' + (s.cert ? '<b>' + s.daysCert + ' ngày</b><small class="mu" style="display:block">' + fmtD(s.cert.at) + ' · ' + E(s.cert.byName || '') + '</small>' : '—') + '</td><td class="ct-act">' +
        (s.eligible && !s.cert && r.id !== cl.uid ? '<button class="btn sm" onclick="FBTQCertUI.grant(\'' + E(r.id) + '\')">Xác nhận & cấp</button>' : '') +
        (s.cert ? '<button class="btn danger-g sm" onclick="FBTQCertUI.revoke(\'' + E(r.id) + '\')">Thu hồi</button>' : '') +
        (window.FBTQReview && r.n ? '<button class="btn g sm" onclick="FBTQReview.go(\'' + E(r.id) + '\')">Hội thoại</button>' : '') + '</td></tr>';
    }).join('');
    var opts = function (cur) { return S.map(function (s, i) { return s && !(window.FBTQ_SHIDE && FBTQ_SHIDE[i]) ? '<option value="' + i + '"' + (i === cur ? ' selected' : '') + '>' + E(s[0]) + '</option>' : ''; }).join(''); };
    return '<p class="sub" style="margin:-6px 0 14px">Nhân viên mới phải đạt ' + CFG.scen.length + ' tình huống bắt buộc (từ ' + CFG.min + ' điểm, không cờ lỗi, AI chấm). Leader xem lại hội thoại rồi xác nhận để cấp chứng nhận “Đủ điều kiện nghe máy”.</p>' +
      '<div class="dk">' + k(cnt('Đạt'), 'Đã đạt', '#0b6b36', 'Đạt') + k(cnt('Chờ xác nhận'), 'Chờ xác nhận', '#8a4a00', 'Chờ xác nhận') + k(cnt('Đang sát hạch'), 'Đang sát hạch', 'var(--pr-700)', 'Đang sát hạch') +
      '<div class="kc"><span class="kc-l">Số ngày TB để đạt</span><span class="kc-v">' + (avgD == null ? '–' : avgD + '<small> ngày</small>') + '</span><span class="kc-s"><span class="dl na">' + done.length + ' người đã được cấp</span></span></div></div>' +
      '<section class="bx"><div class="dp-h"><div><h3>Danh sách nhân viên' + (V.f ? ' · ' + V.f : '') + '</h3><p>Số ngày tính từ ngày vào làm (trong hồ sơ), nếu chưa có thì từ ngày tạo tài khoản.</p></div>' + (V.f ? '<a role="button" tabindex="0" onclick="FBTQCertUI.f(\'\')">Xem tất cả</a>' : '') + '</div>' +
      (L.length ? '<div class="tbw"><table class="tb dt ct-tb"><thead><tr><th>Nhân viên</th><th>Trạng thái</th>' + CFG.scen.map(function (s, i) { return '<th title="' + E(sName(s)) + '">TH ' + (i + 1) + '</th>'; }).join('') + '<th>Bắt đầu</th><th>Đủ điều kiện</th><th>Được cấp</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<p class="mu" style="font-size:12.5px;margin:8px 0 0">' + CFG.scen.map(function (s, i) { return 'TH ' + (i + 1) + ': ' + E(sName(s)); }).join(' · ') + '</p>' : '<div class="dash-empty"><b>Không có nhân viên ở trạng thái này</b></div>') + '</section>';
  }
  var view = function (t) { return window.FBTQ_certPage ? FBTQ_certPage(t) : page_(t); };
  var paint = function () { if (page === 'm_cert' && TM) $('#v').innerHTML = hd('Sát hạch nhân viên') + view(TM); };
  window.FBTQCertUI = {
    f: function (v) { V.f = v; paint(); },
    grant: async function (id) {
      var r = TM.filter(function (x) { return x.id === id; })[0]; if (!r) return;
      var s = status(r, r.pass, r.hist);
      var ok = window.fbtqAsk ? await fbtqAsk('Cấp chứng nhận “Đủ điều kiện nghe máy” cho ' + r.name + '? Hãy chắc chắn đã xem lại hội thoại các buổi sát hạch.', { title: 'Xác nhận cấp chứng nhận', ok: 'Cấp chứng nhận' }) : confirm('Cấp chứng nhận?');
      if (!ok) return;
      var cert = { at: Date.now(), by: (cl.prof && cl.prof.email) || '', byName: st.name, min: CFG.min, scen: s.per.map(function (p) { return { s: p.s, n: sName(p.s), total: p.best, t: p.passT }; }), eligibleAt: s.eligibleAt };
      try { await fdb.doc('users/' + id).update({ cert: cert }); r.cert = cert; paint(); toast('Đã cấp chứng nhận cho ' + r.name + '.', 'ok'); }
      catch (e) { toast(perm(e) ? 'Không có quyền cấp. Hãy cập nhật Firestore Rules theo file mới nhất (có phần sát hạch).' : 'Không lưu được, kiểm tra mạng.', 'bad'); }
    },
    revoke: async function (id) {
      var r = TM.filter(function (x) { return x.id === id; })[0]; if (!r) return;
      var ok = window.fbtqAsk ? await fbtqAsk('Thu hồi chứng nhận của ' + r.name + '? Nhân viên sẽ không được tự động xác nhận lại; Leader cấp lại thủ công khi phù hợp.', { title: 'Thu hồi chứng nhận', ok: 'Thu hồi', danger: 1 }) : confirm('Thu hồi?');
      if (!ok) return;
      var rv = { rv: Date.now(), byName: st.name };
      try { await fdb.doc('users/' + id).update({ cert: rv }); r.cert = rv; paint(); toast('Đã thu hồi chứng nhận.', 'ok'); }
      catch (e) { toast(perm(e) ? 'Không có quyền. Hãy cập nhật Firestore Rules.' : 'Không lưu được.', 'bad'); }
    },
    save: async function () {
      var sc = CFG.scen.map(function (_, i) { return +document.getElementById('ct-s' + i).value; }), min = Math.round(+document.getElementById('ct-min').value);
      if (new Set(sc).size !== sc.length) return toast('Các tình huống bắt buộc phải khác nhau.', 'bad');
      if (!(min >= 50 && min <= 100)) return toast('Điểm đạt phải từ 50 đến 100.', 'bad');
      try { await fdb.doc('cert_cfg/main').set(Object.assign(window.FBTQ_rtCfg ? { rt: FBTQ_rtCfg() } : {}, { scen: sc, min: min, auto: CFG.auto, updated: Date.now(), by: (cl.prof && cl.prof.email) || '' })); CFG.scen = sc; CFG.min = min; paint(); toast('Đã lưu cài đặt sát hạch.', 'ok'); }
      catch (e) { toast(perm(e) ? 'Không có quyền. Hãy cập nhật Firestore Rules theo file mới nhất.' : 'Không lưu được.', 'bad'); }
    }
  };
  R.m_cert = async function () { if (!isLead()) { go('home'); return; } await loadCfg(); if (page !== 'm_cert') return; return mview('Sát hạch nhân viên', view); };

  /* ---------- Huy hiệu ở trang Nhân viên ---------- */
  var _ms = R.m_staff;
  R.m_staff = async function () {
    await _ms.apply(this, arguments); if (!TM) return;
    document.querySelectorAll('#v table.tb tr').forEach(function (tr) {
      var c = tr.querySelectorAll('td'); if (c.length < 2 || tr.querySelector('.ct-badge')) return;
      var r = TM.filter(function (x) { return (x.email || '') === (c[1].textContent || '').trim(); })[0]; if (!r) return;
      var s = status(r, r.pass, r.hist);
      c[0].insertAdjacentHTML('beforeend', ' <span class="ct-badge ' + (s.cert ? 'ok' : s.eligible ? 'wait' : '') + '">' + (s.cert ? '🎓 Đủ ĐK nghe máy' : s.eligible ? 'Chờ xác nhận' : 'Sát hạch ' + s.done + '/' + s.per.length) + '</span>');
    });
  };
})();
