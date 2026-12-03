/* =====================================================================
   FBTQ Sales Coach — Điều hướng nhanh & tìm kiếm
   - Công tắc "Quản lý | Nhân viên" trên thanh trên cùng (chỉ Quản lý thấy): đổi giao diện 1 chạm.
   - Bấm logo → về trang chủ (Tổng quan nhóm khi đang ở chế độ Quản lý).
   - Tìm nhanh toàn app (Ctrl+K hoặc phím /): trang, chức năng, nhân viên, tình huống luyện tập, bài học.
   - Thanh tìm kiếm + bộ lọc cho các trang danh sách (Luyện tập, Kết quả, Câu hay, Thông báo,
     Cờ lỗi, Cuộc gọi, Buổi luyện tập, Sát hạch, Kho kiến thức AI).
   Không đổi dữ liệu hay logo. Rollback: xóa <script id="fbtq-navx-js"> và <style id="fbtq-navx-css">.
   ===================================================================== */
(function () {
  'use strict';
  if (typeof R === 'undefined' || typeof go !== 'function') return;
  var E = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var N = function (s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase(); };
  var lead = function () { return typeof isLead === 'function' && isLead(); };
  var mgr = function () { return typeof mgrMode === 'function' && mgrMode(); };
  var homeOf = function () { return mgr() ? 'm_home' : 'home'; };

  /* ---------- 1. Công tắc chế độ Quản lý | Nhân viên ---------- */
  function setMode(staff) {
    if (!lead()) return;
    asStaff = !!staff;
    go(staff ? 'home' : 'm_home');
    if (window.fbtqToast) fbtqToast(staff ? 'Đang xem giao diện Nhân viên. Bấm "Quản lý" để quay lại.' : 'Đã về giao diện Quản lý.', { type: 'ok' });
  }
  function modeUI() {
    var r = document.querySelector('#tb .tb-r'); if (!r) return;
    var ms = r.querySelector('.ms');
    if (!lead()) { if (ms) ms.remove(); return; }
    if (!ms) {
      ms = document.createElement('div'); ms.className = 'ms'; ms.setAttribute('role', 'group'); ms.setAttribute('aria-label', 'Chế độ xem');
      ms.innerHTML = '<button type="button" data-m="m"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg><span>Quản lý</span></button><button type="button" data-m="s"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg><span>Nhân viên</span></button>';
      ms.onclick = function (e) { var b = e.target.closest('button'); if (!b || b.getAttribute('aria-pressed') === 'true') return; setMode(b.dataset.m === 's'); };
      r.insertBefore(ms, r.firstChild);
    }
    ms.querySelectorAll('button').forEach(function (b) { var on = (b.dataset.m === 'm') === mgr(); b.setAttribute('aria-pressed', on); b.title = b.dataset.m === 'm' ? 'Giao diện Quản lý' : 'Xem như Nhân viên (luyện thử)'; });
  }

  /* ---------- 2. Logo về trang chủ ---------- */
  function logo() {
    var l = document.querySelector('aside img.lg'); if (!l || l.dataset.home) return;
    l.dataset.home = '1'; l.setAttribute('role', 'link'); l.setAttribute('tabindex', '0'); l.title = 'Về trang chủ';
    l.setAttribute('aria-label', 'FBTQ Sales Coach — về trang chủ');
    l.onclick = function () { go(homeOf()); };
    l.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(homeOf()); } };
  }

  /* ---------- 3. Tìm nhanh toàn app ---------- */
  var CP = null;
  function sources() {
    var out = [], add = function (g, t, sub, run, kw) { out.push({ g: g, t: t, sub: sub || '', run: run, k: N(t + ' ' + (sub || '') + ' ' + (kw || '')) }); };
    (typeof navs === 'function' ? navs() : []).forEach(function (n) {
      if (n[0] === 'm_back') return;
      add('Trang', n[1], mgr() ? 'Quản lý' : 'Nhân viên', function () { go(n[0]); });
    });
    if (lead()) add('Chức năng', mgr() ? 'Chuyển sang giao diện Nhân viên' : 'Quay về giao diện Quản lý', 'Đổi chế độ xem', function () { setMode(mgr()); }, 'che do luyen thu xem nhu nhan vien quan ly');
    if (mgr()) {
      add('Chức năng', 'Thêm nhân viên', 'Phân quyền & tài khoản', function () { go('m_roles'); setTimeout(function () { if (window.FBTQTeam) FBTQTeam.add(); }, 700); }, 'moi tao tai khoan');
      add('Chức năng', 'Tạo Khách của tuần', 'Đấu trường', function () { go('m_duel'); setTimeout(function () { if (window.FBTQDuelUI) FBTQDuelUI.newWeek(); }, 700); }, 'dau truong khach');
      add('Chức năng', 'Gửi thông báo cho cả đội', 'Thông báo', function () { go('m_notice'); }, 'thong bao');
      add('Chức năng', 'Giao sát hạch cho nhân viên', 'Sát hạch', function () { go('m_cert'); setTimeout(function () { if (window.FBTQRetestUI && FBTQRetestUI.pick) FBTQRetestUI.pick(); }, 900); }, 'sat hach lai khoa nghe may');
    } else {
      add('Chức năng', 'Thách đấu đồng nghiệp', 'Đấu trường', function () { go('duel'); setTimeout(function () { if (window.FBTQDuel) FBTQDuel.newc(); }, 700); }, '1v1');
      add('Chức năng', 'Phân tích một cuộc gọi', 'Phân tích cuộc gọi', function () { go('call'); }, 'ghi am');
    }
    add('Chức năng', 'Đổi giao diện sáng / tối', 'Giao diện', function () { if (window.FBTQTheme) FBTQTheme.set(FBTQTheme.get() === 'dark' ? 'light' : 'dark'); }, 'dark light toi sang theme');
    add('Chức năng', 'Đổi mật khẩu, ảnh đại diện', 'Cài đặt tài khoản', function () { go('set'); }, 'ho so');
    if (mgr() && typeof TM !== 'undefined' && TM) TM.forEach(function (r) {
      add('Nhân viên', r.name, [r.email, r.dept, r.branch].filter(Boolean).join(' · '), function () { if (window.FBTQProfile) FBTQProfile.open(r.id); }, r.role);
    });
    if (typeof S !== 'undefined') S.forEach(function (s, i) { if (s && !(window.FBTQ_SHIDE && FBTQ_SHIDE[i])) add('Tình huống luyện tập', s[0], s[1], function () { start(i); }, s[4]); });
    if (typeof P !== 'undefined' && typeof kOf === 'function') P.forEach(function (pg, i) { (pg[2] || []).forEach(function (it, j) { add('Bài học', it[0], pg[0], function () { libSel = i; if (typeof LO !== 'undefined') LO[kOf(i, j)] = true; go('lib'); }); }); });
    return out;
  }
  function score(item, q) {
    if (!q) return item.g === 'Trang' || item.g === 'Chức năng' ? 1 : 0;
    var t = N(item.t); if (t.indexOf(q) === 0) return 4; if (t.indexOf(' ' + q) >= 0) return 3; if (t.indexOf(q) >= 0) return 2;
    return q.split(/\s+/).every(function (w) { return item.k.indexOf(w) >= 0; }) ? 1 : 0;
  }
  function openCP() {
    if (CP) return;
    var all = sources(), sel = 0, list = [];
    var ov = document.createElement('div'); ov.className = 'cp-ov'; ov.id = 'cp-ov';
    ov.innerHTML = '<div class="cp" role="dialog" aria-modal="true" aria-label="Tìm nhanh"><div class="cp-in"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>' +
      '<input id="cp-q" type="text" role="combobox" aria-expanded="true" aria-controls="cp-l" aria-autocomplete="list" autocomplete="off" placeholder="Tìm trang, chức năng, nhân viên, tình huống, bài học…"><kbd>Esc</kbd></div>' +
      '<ul class="cp-l" id="cp-l" role="listbox" aria-label="Kết quả"></ul><div class="cp-f"><span><kbd>↑</kbd><kbd>↓</kbd> chọn</span><span><kbd>Enter</kbd> mở</span><span><kbd>Esc</kbd> đóng</span><span class="cp-tip">Mở nhanh: <kbd>Ctrl</kbd>+<kbd>K</kbd> hoặc <kbd>/</kbd></span></div></div>';
    var last = document.activeElement; document.body.appendChild(ov); document.body.classList.add('pf-lock');
    var q = ov.querySelector('#cp-q'), ul = ov.querySelector('#cp-l');
    CP = { close: function () { ov.remove(); document.body.classList.remove('pf-lock'); CP = null; if (last && last.focus && document.contains(last)) last.focus(); } };
    var draw = function () {
      var k = N(q.value.trim());
      list = all.map(function (x) { return { x: x, s: score(x, k) }; }).filter(function (o) { return o.s > 0; })
        .sort(function (a, b) { return b.s - a.s; }).slice(0, k ? 40 : 30).map(function (o) { return o.x; });
      var order = ['Trang', 'Chức năng', 'Nhân viên', 'Tình huống luyện tập', 'Bài học'];
      list.sort(function (a, b) { return order.indexOf(a.g) - order.indexOf(b.g); });
      sel = Math.min(sel, Math.max(0, list.length - 1));
      var g = '', h = '';
      list.forEach(function (x, i) {
        if (x.g !== g) { g = x.g; h += '<li class="cp-g" role="presentation">' + E(g) + '</li>'; }
        h += '<li role="option" id="cp-o' + i + '" data-i="' + i + '" aria-selected="' + (i === sel) + '" class="cp-o' + (i === sel ? ' on' : '') + '"><b>' + E(x.t) + '</b>' + (x.sub ? '<small>' + E(x.sub) + '</small>' : '') + '</li>';
      });
      ul.innerHTML = h || '<li class="cp-e" role="presentation">Không tìm thấy kết quả cho “' + E(q.value) + '”.</li>';
      q.setAttribute('aria-activedescendant', list.length ? 'cp-o' + sel : '');
      var on = ul.querySelector('.on'); if (on) on.scrollIntoView({ block: 'nearest' });
    };
    var pick = function (i) { var x = list[i]; if (!x) return; CP.close(); x.run(); };
    q.oninput = function () { sel = 0; draw(); };
    q.onkeydown = function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(list.length - 1, sel + 1); draw(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); draw(); }
      else if (e.key === 'Enter') { e.preventDefault(); pick(sel); }
      else if (e.key === 'Escape') { e.preventDefault(); CP.close(); }
    };
    ul.onclick = function (e) { var o = e.target.closest('[data-i]'); if (o) pick(+o.dataset.i); };
    ov.onclick = function (e) { if (e.target === ov) CP.close(); };
    draw(); q.focus();
    if (mgr() && (typeof TM === 'undefined' || !TM) && typeof loadTeam === 'function') loadTeam().then(function () { if (CP) { all = sources(); draw(); } }).catch(function () {});
  }
  window.FBTQSearch = { open: openCP };
  document.addEventListener('keydown', function (e) {
    if (document.body.classList.contains('lock')) return;
    var typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '') || (e.target && e.target.isContentEditable);
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); if (CP) CP.close(); else openCP(); }
    else if (e.key === '/' && !typing && !CP && !document.querySelector('.pf-ov') && page !== 'lib') { e.preventDefault(); openCP(); } // Thư viện giữ phím / cho ô tìm bài học riêng
  });
  function cpBtn() {
    var r = document.querySelector('#tb .tb-r'); if (!r || r.querySelector('.cp-btn')) return;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'cp-btn'; b.setAttribute('aria-label', 'Tìm nhanh (Ctrl+K)');
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg><span>Tìm nhanh…</span><kbd>Ctrl K</kbd>';
    b.onclick = openCP;
    var ms = r.querySelector('.ms'); r.insertBefore(b, ms ? ms.nextSibling : r.firstChild);
  }

  /* ---------- 4. Thanh tìm kiếm + bộ lọc cho trang danh sách ---------- */
  var txt = function (el) { return (el.textContent || '').replace(/\s+/g, ' ').trim(); };
  var part = function (k) { return function (el) { var s = el.querySelector('summary'); var a = txt(s || el).split(' · '); return a[k] ? [a[k].trim()] : []; }; };
  var LF = {
    prac: { item: '#v .card .sc', has: 'button[onclick^="start("]', ph: 'Tìm tình huống luyện tập…', f: [['Nhóm', function (el) { return [].map.call(el.querySelectorAll('.aikb-tag'), function (t) { return txt(t).replace(/^[^\wÀ-ỹ]+/, ''); }); }]] },
    res: { item: '#v .card .sc', ph: 'Tìm theo tình huống, ngày…', f: [['Xếp loại', function (el) { var m = txt(el).match(/Xuất sắc|Tốt|Đạt|Cần luyện lại/); return m ? [m[0]] : []; }], ['Cờ lỗi', function (el) { return [/có lỗi cần lưu ý/.test(txt(el)) ? 'Có cờ lỗi' : 'Không có cờ lỗi']; }]] },
    phr: { item: '#v .ph-c', at: '#v .ph-bar', inside: 1, ph: 'Tìm câu nói hay…', f: [] },
    notice: { item: '#v .nb-page > li', ph: 'Tìm thông báo…', f: [] },
    m_flags: { item: '#v .card > .sc', ph: 'Tìm theo nhân viên, lỗi, tình huống…', f: [['Nhân viên', function (el) { var b = el.querySelector('b'); return b ? [txt(b)] : []; }]] },
    m_calls: { item: '#v .card > details', ph: 'Tìm cuộc gọi…', f: [['Nhân viên', part(0)], ['Loại cuộc gọi', part(2)]] },
    m_sess: { item: '#v .rv-tb tbody tr', at: '#v .rv-bar', inside: 1, ph: 'Tìm theo tên, tình huống…', f: [] },
    m_cert: { item: '#v .rt-tb tbody tr', at: '#v .rt-bar', inside: 1, ph: 'Tìm nhân viên…', f: [] },
    m_kb: { item: '#v .kb-tb tbody tr', at: '#v .kb-top', inside: 1, ph: 'Tìm trong kho kiến thức…', f: [] }
  };
  var ST = {};
  function listTools() {
    var cfg = LF[page]; if (!cfg) return;
    var items = [].slice.call(document.querySelectorAll(cfg.item)).filter(function (x) { return !cfg.has || x.querySelector(cfg.has); });
    var bar = document.querySelector('#v .lf-bar');
    if (items.length < 3 && !bar) return;
    var s = ST[page] = ST[page] || { q: '', f: {} };
    if (!bar) {
      var opts = cfg.f.map(function (f, i) {
        var vals = {}; items.forEach(function (it) { f[1](it).forEach(function (v) { if (v) vals[v] = (vals[v] || 0) + 1; }); });
        var keys = Object.keys(vals).sort(function (a, b) { return a.localeCompare(b, 'vi'); }); if (keys.length < 2) return '';
        return '<label class="lf-f"><span class="sr-only">' + f[0] + '</span><select data-f="' + i + '" aria-label="Lọc theo ' + E(f[0]) + '"><option value="">' + E(f[0]) + ': tất cả</option>' + keys.map(function (k) { return '<option' + (s.f[i] === k ? ' selected' : '') + ' value="' + E(k) + '">' + E(k) + ' (' + vals[k] + ')</option>'; }).join('') + '</select></label>';
      }).join('');
      bar = document.createElement('div'); bar.className = 'lf-bar';
      bar.innerHTML = '<label class="sf-s lf-s"><span class="sr-only">' + E(cfg.ph) + '</span><input type="search" placeholder="' + E(cfg.ph) + '" value="' + E(s.q) + '"></label>' + opts + '<span class="lf-n mu" aria-live="polite"></span><button type="button" class="lf-x" hidden>Xóa lọc</button>';
      var at = cfg.at && document.querySelector(cfg.at);
      if (at && cfg.inside) at.insertBefore(bar, at.firstChild);
      else { var first = items[0], host = first.closest('.tbw') || first; host.parentNode.insertBefore(bar, host); }
      bar.querySelector('input').oninput = function () { s.q = this.value; apply(); };
      bar.querySelectorAll('select').forEach(function (x) { x.onchange = function () { s.f[x.dataset.f] = x.value; apply(); }; });
      bar.querySelector('.lf-x').onclick = function () { s.q = ''; s.f = {}; bar.querySelector('input').value = ''; bar.querySelectorAll('select').forEach(function (x) { x.value = ''; }); apply(); };
    }
    apply();
    function apply() {
      var its = [].slice.call(document.querySelectorAll(cfg.item)).filter(function (x) { return !cfg.has || x.querySelector(cfg.has); });
      var q = N(s.q.trim()), act = !!q || Object.keys(s.f).some(function (k) { return s.f[k]; }), n = 0;
      its.forEach(function (it) {
        var ok = (!q || q.split(/\s+/).every(function (w) { return N(txt(it)).indexOf(w) >= 0; })) &&
          cfg.f.every(function (f, i) { return !s.f[i] || f[1](it).indexOf(s.f[i]) >= 0; });
        it.style.display = ok ? '' : 'none'; if (ok) n++;
      });
      var tb = its[0] && its[0].closest('table'); if (tb) { tb.dataset.filtered = act ? '1' : ''; if (window.FBTQ_ui) FBTQ_ui.refresh(); }
      var cnt = bar.querySelector('.lf-n'); cnt.textContent = act ? 'Hiển thị ' + n + '/' + its.length : its.length + ' mục';
      bar.querySelector('.lf-x').hidden = !act;
      var emp = bar.parentNode.querySelector(':scope > .lf-e');
      if (act && !n) { if (!emp) { emp = document.createElement('div'); emp.className = 'dash-empty lf-e'; emp.innerHTML = '<b>Không có mục phù hợp</b><p>Thử từ khóa khác hoặc bấm “Xóa lọc”.</p>'; bar.insertAdjacentElement('afterend', emp); } }
      else if (emp) emp.remove();
    }
  }

  /* ---------- Gắn vào vòng đời trang ---------- */
  var t1 = 0;
  var run = function () { clearTimeout(t1); t1 = setTimeout(function () { modeUI(); cpBtn(); logo(); listTools(); }, 40); };
  var obs = new MutationObserver(function (ms) { for (var i = 0; i < ms.length; i++) { var t = ms[i].target; if (t.closest && (t.closest('.lf-bar') || t.closest('.lf-e') || t.closest('.pgr'))) continue; run(); return; } });
  var hook = function () { ['v', 'tb', 'nav'].forEach(function (id) { var el = document.getElementById(id); if (el) obs.observe(el, { childList: true, subtree: id === 'v' }); }); run(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook();
})();
