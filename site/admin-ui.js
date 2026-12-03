/* =====================================================================
   FBTQ Sales Coach — Lớp giao diện chuyên nghiệp cho trang quản lý
   - Menu quản lý chia 4 nhóm (Tổng quan · Đội ngũ · Đào tạo · Hệ thống), mỗi mục 1 icon riêng,
     menu cuộn trong thanh bên, thẻ người dùng luôn ở đáy (không tràn khỏi màn hình).
   - Thanh trên: đường dẫn "Nhóm › Trang". Đầu trang: phần giải thích dài thu vào "Cách hoạt động".
   - Bỏ emoji trong tiêu đề ở trang quản lý (bên nhân viên giữ nguyên cho sinh động).
   - Bảng dài hơn 10 dòng được phân trang. Chân trang thống nhất cho toàn app.
   - Hồ sơ nhân viên: bấm tên ở trang Nhân viên → ảnh đại diện cỡ 96px (đúng cỡ trang Cài đặt) + thông tin.
   Không đổi logo, màu thương hiệu, dữ liệu hay chức năng. Rollback: xóa <script id="fbtq-adminui-js">
   và <style id="fbtq-adminui-css">.
   ===================================================================== */
(function () {
  'use strict';
  if (typeof R === 'undefined' || typeof go !== 'function') return;
  var E = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var mgr = function () { return typeof mgrMode === 'function' && mgrMode(); };
  var PAGE = 10;

  /* ---------- 1. Icon riêng cho từng mục quản lý ---------- */
  if (typeof ICO !== 'undefined') {
    var add = {
      badge: 'M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM8.2 13.9L7 22l5-3 5 3-1.2-8.1',
      flag: 'M4 22V4M4 4h12l-2 4 2 4H4',
      phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z',
      play: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM10 8l6 4-6 4z',
      quote: 'M3 21c3 0 7-1 7-8V5H3v8h4M14 21c3 0 7-1 7-8V5h-7v8h4',
      spark: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z',
      bell: 'M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0',
      shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4'
    };
    Object.keys(add).forEach(function (k) { if (!ICO[k]) ICO[k] = add[k]; });
  }
  if (typeof NI !== 'undefined') Object.assign(NI, { m_cert: 'badge', m_flags: 'flag', m_calls: 'phone', m_sess: 'play', m_phr: 'quote', m_kb: 'spark', m_notice: 'bell', m_roles: 'shield', m_duel: 'duel' });

  /* ---------- 2. Menu: mục chính + danh sách mục con (thu gọn / mở rộng) ---------- */
  // Sắp xếp theo công việc hằng ngày: xem → theo dõi → huấn luyện → nội dung → quản trị
  var GROUPS = [
    ['', ['m_home']],
    ['Đội ngũ', ['m_staff', 'm_sess', 'm_flags', 'm_calls', 'm_chart'], 'team'],
    ['Huấn luyện', ['m_cert', 'm_duel', 'm_phr'], 'badge'],
    ['Nội dung đào tạo', ['lib', 'm_kb'], 'book'],
    ['Quản trị', ['m_roles', 'm_notice', 'set'], 'shield']
  ];
  var SGROUPS = [
    ['', ['home']],
    ['Luyện tập', ['prac', 'duel', 'call'], 'chat'],
    ['Học tập', ['lib', 'phr'], 'book'],
    ['Kết quả của tôi', ['res', 'rep'], 'chart'],
    ['', ['set', 'm_back']]
  ];
  var groupOf = function (k) { for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i][1].indexOf(k) >= 0) return GROUPS[i][0]; return 'Quản trị'; };
  var keyOf = function (b) { var m = (b.getAttribute('onclick') || '').match(/go\('([^']+)'\)/); return m ? m[1] : ''; };
  // Mục chính có mũi tên ›: rê chuột / bấm / phím → bảng mục con bật ra bên phải (kiểu Firebase Console)
  var CHEV = '<svg class="ngv" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
  var desk = function () { return !window.matchMedia || matchMedia('(min-width: 761px)').matches; };
  var FO = null, tOpen = 0, tClose = 0;
  function closeFly(focusHead) {
    clearTimeout(tOpen); clearTimeout(tClose);
    if (!FO) return; var w = FO; FO = null;
    w.classList.remove('open'); var h = w.querySelector('.ngh'), b = w.querySelector('.ngc');
    if (h) h.setAttribute('aria-expanded', 'false'); if (b) b.hidden = true;
    if (focusHead && h) h.focus();
  }
  function openFly(w, focusFirst) {
    if (!desk()) return;
    clearTimeout(tClose);
    if (FO && FO !== w) closeFly();
    var h = w.querySelector('.ngh'), b = w.querySelector('.ngc'), r = h.getBoundingClientRect(), a = document.querySelector('aside').getBoundingClientRect();
    b.hidden = false; w.classList.add('open'); h.setAttribute('aria-expanded', 'true'); FO = w;
    var top = Math.max(8, Math.min(r.top - 6, innerHeight - b.offsetHeight - 8));
    b.style.top = top + 'px'; b.style.left = (a.right + 6) + 'px';
    if (focusFirst) { var f = b.querySelector('button'); if (f) f.focus(); }
  }
  document.addEventListener('click', function (e) { if (FO && !e.target.closest('.ngp')) closeFly(); }, true);
  window.addEventListener('resize', function () { closeFly(); });
  // cuộn trang/menu: bảng đi theo mục chính; mục chính khuất khỏi màn hình thì đóng
  window.addEventListener('scroll', function (e) { if (!FO || (e.target && e.target.closest && e.target.closest('.ngc'))) return; var h = FO.querySelector('.ngh').getBoundingClientRect(); if (h.bottom < 0 || h.top > innerHeight) return closeFly(); var b = FO.querySelector('.ngc'); b.style.top = Math.max(8, Math.min(h.top - 6, innerHeight - b.offsetHeight - 8)) + 'px'; }, true);
  function groupNav() {
    var n = document.getElementById('nav'); if (!n) return;
    document.body.classList.toggle('mx', mgr());
    var lo = document.querySelector('#uc .lo'); if (lo && !lo.title) { lo.title = 'Đăng xuất'; lo.setAttribute('aria-label', 'Đăng xuất'); }
    if (n.querySelector('.ngp, .ngs')) return;
    var btn = [].slice.call(n.querySelectorAll(':scope > button')); if (!btn.length) return;
    FO = null;
    var G = mgr() ? GROUPS : SGROUPS, mode = mgr() ? 'm' : 's', used = {};
    var frag = document.createDocumentFragment();
    G.forEach(function (g, gi) {
      var L = g[1].map(function (k) { return btn.filter(function (b) { return keyOf(b) === k; })[0]; }).filter(Boolean);
      L.forEach(function (b) { used[keyOf(b)] = 1; });
      if (gi === G.length - 1) btn.forEach(function (b) { if (!used[keyOf(b)]) L.push(b); }); // mục mới chưa xếp nhóm → nhóm cuối
      if (!L.length) return;
      if (!g[0] || L.length === 1) { L.forEach(function (b) { b.classList.add('ngs'); frag.appendChild(b); }); return; }
      var active = L.some(function (b) { return b.classList.contains('on'); });
      var wrap = document.createElement('div'); wrap.className = 'ngp' + (active ? ' has-on' : ''); wrap.dataset.g = mode + ':' + g[0];
      var id = 'ngc-' + mode + gi;
      wrap.innerHTML = '<button type="button" class="ngh" aria-haspopup="true" aria-expanded="false" aria-controls="' + id + '">' + (typeof ic === 'function' && g[2] ? ic(g[2]) : '') + '<span>' + E(g[0]) + '</span>' + CHEV + '</button>' +
        '<div class="ngc" id="' + id + '" role="group" aria-label="' + E(g[0]) + '" hidden></div>';
      var head = wrap.firstChild, box = wrap.lastChild; L.forEach(function (b) { box.appendChild(b); });
      head.onclick = function () { if (FO === wrap) closeFly(); else openFly(wrap); };
      head.onkeydown = function (e) { if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openFly(wrap, true); } else if (e.key === 'Escape') closeFly(); };
      wrap.onmouseenter = function () { if (!desk()) return; clearTimeout(tClose); clearTimeout(tOpen); tOpen = setTimeout(function () { openFly(wrap); }, FO ? 0 : 120); };
      wrap.onmouseleave = function () { clearTimeout(tOpen); tClose = setTimeout(function () { if (FO === wrap) closeFly(); }, 220); };
      box.onkeydown = function (e) {
        var it = [].slice.call(box.querySelectorAll('button')), i = it.indexOf(document.activeElement);
        if (e.key === 'ArrowDown') { e.preventDefault(); it[(i + 1) % it.length].focus(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); it[(i - 1 + it.length) % it.length].focus(); }
        else if (e.key === 'Escape' || e.key === 'ArrowLeft') { e.preventDefault(); closeFly(true); }
        else if (e.key === 'Tab') closeFly();
      };
      frag.appendChild(wrap);
    });
    n.appendChild(frag);
  }

  /* ---------- 3. Thanh trên: đường dẫn ---------- */
  function crumb() {
    var t = document.querySelector('#tb .tb-title'); if (!t) return;
    if (!mgr()) { if (t.dataset.g) { t.textContent = t.dataset.p || t.textContent; delete t.dataset.g; } return; }
    var name = t.dataset.g ? t.dataset.p : t.textContent, cur = (MN.filter(function (x) { return x[0] === page; })[0] || [])[1];
    var g = cur ? groupOf(page) : 'Quản lý';
    t.dataset.p = name; t.dataset.g = g || 'Quản lý';
    t.innerHTML = (g ? '<span class="cr-g">' + E(g) + '</span><span class="cr-s">›</span>' : '') + '<span class="cr-p">' + E(cur || name) + '</span>';
  }

  /* ---------- 4. Nội dung trang quản lý ---------- */
  var EMO = /^(?:[←-⇿⌀-⏿①-➿⤀-⥿⬀-⯿〰〽㊗㊙]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|\uD83E[\uDC00-\uDFFF]|️|‍)+\s*/;
  function stripEmoji(root) {
    root.querySelectorAll('h2, h3, h4, summary').forEach(function (h) {
      if (h.dataset.ne) return; h.dataset.ne = '1';
      var w = document.createTreeWalker(h, NodeFilter.SHOW_TEXT), x = w.nextNode();
      while (x && !x.nodeValue.trim()) x = w.nextNode();
      if (x && EMO.test(x.nodeValue)) x.nodeValue = x.nodeValue.replace(EMO, '');
    });
  }
  function introInfo(root) {
    var h = root.querySelector(':scope > h2.pt'), p = h && h.nextElementSibling;
    if (!p || p.tagName !== 'P' || !p.classList.contains('sub') || p.dataset.info || (p.textContent || '').length < 150) return;
    p.dataset.info = '1';
    var d = document.createElement('details'); d.className = 'pg-info';
    d.innerHTML = '<summary>Cách hoạt động của trang này</summary>';
    p.parentNode.insertBefore(d, p); d.appendChild(p);
  }
  // Phân trang bảng dài
  var PG = {};
  function paginate(root) {
    root.querySelectorAll('table.tb').forEach(function (tb, ti) {
      var rows = tb.tBodies[0] ? [].slice.call(tb.tBodies[0].rows) : [];
      if (tb.dataset.filtered === '1') { var ox = (tb.closest('.tbw') || tb).nextElementSibling; if (ox && ox.classList.contains('pgr')) ox.remove(); rows.forEach(function (r) { r.hidden = false; }); return; }
      var host = tb.closest('.tbw') || tb, old = host.nextElementSibling && host.nextElementSibling.classList.contains('pgr') ? host.nextElementSibling : null;
      if (rows.length <= PAGE) { if (old) old.remove(); rows.forEach(function (r) { r.hidden = false; }); return; }
      var key = page + ':' + ti, n = Math.ceil(rows.length / PAGE), cur = Math.min(PG[key] || 0, n - 1);
      rows.forEach(function (r, i) { r.hidden = Math.floor(i / PAGE) !== cur; });
      var a = cur * PAGE + 1, b = Math.min(rows.length, a + PAGE - 1);
      var nums = ''; for (var i = 0; i < n; i++) if (n <= 7 || i === 0 || i === n - 1 || Math.abs(i - cur) <= 1) nums += '<button type="button" class="' + (i === cur ? 'on' : '') + '" aria-label="Trang ' + (i + 1) + '"' + (i === cur ? ' aria-current="page"' : '') + ' data-pg="' + i + '">' + (i + 1) + '</button>'; else if (nums.slice(-3) !== '<i>') nums += '<i>…</i>';
      var html = '<nav class="pgr" aria-label="Phân trang"><span>Hiển thị <b>' + a + '–' + b + '</b> / ' + rows.length + '</span><div><button type="button" data-pg="' + (cur - 1) + '"' + (cur ? '' : ' disabled') + ' aria-label="Trang trước">‹</button>' + nums + '<button type="button" data-pg="' + (cur + 1) + '"' + (cur < n - 1 ? '' : ' disabled') + ' aria-label="Trang sau">›</button></div></nav>';
      if (old && old.dataset.h === String(rows.length + ':' + cur)) return; // không đổi thì không vẽ lại (tránh vòng lặp observer)
      if (old) old.outerHTML = html; else host.insertAdjacentHTML('afterend', html);
      host.nextElementSibling.dataset.h = rows.length + ':' + cur;
      var pg = host.nextElementSibling;
      pg.onclick = function (e) { var t = e.target.closest('button[data-pg]'); if (!t || t.disabled) return; PG[key] = +t.dataset.pg; paginate(root); (tb.closest('.bx, .card, section') || tb).scrollIntoView({ block: 'nearest' }); };
    });
  }
  function decorate() {
    var v = document.getElementById('v'); if (!v) return;
    // bảng nào chưa có khung cuộn thì bọc lại để không tràn khỏi thẻ / màn hình
    v.querySelectorAll('table.tb').forEach(function (t) { if (t.closest('.tbw')) return; var w = document.createElement('div'); w.className = 'tbw'; t.parentNode.insertBefore(w, t); w.appendChild(t); });
    paginate(v);
    if (!mgr()) return;
    stripEmoji(v); introInfo(v); staffLinks(v);
  }

  /* ---------- 5. Hồ sơ nhân viên (ảnh 96px như trang Cài đặt) ---------- */
  var FIELDS = [['phone', 'Số điện thoại'], ['dob', 'Ngày sinh'], ['gender', 'Giới tính'], ['dept', 'Bộ phận'], ['title', 'Chức danh'], ['branch', 'Chi nhánh / văn phòng'], ['code', 'Mã nhân viên'], ['start', 'Ngày vào làm']];
  var vnDate = function (s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : s; };
  function staffLinks(v) {
    if (page !== 'm_staff' || typeof TM === 'undefined' || !TM) return;
    v.querySelectorAll('table.tb tbody tr').forEach(function (tr) {
      var c = tr.querySelectorAll('td'); if (c.length < 2 || tr.dataset.pf) return;
      var em = (c[1].textContent || '').trim(), r = TM.filter(function (x) { return (x.email || '') === em; })[0]; if (!r) return;
      tr.dataset.pf = '1';
      var b = document.createElement('button'); b.type = 'button'; b.className = 'pf-open'; b.textContent = 'Hồ sơ'; b.setAttribute('aria-label', 'Xem hồ sơ ' + r.name);
      b.onclick = function (e) { e.stopPropagation(); profile(r.id); };
      var av = c[0].querySelector('.av'); if (av) { av.classList.add('pf-av'); av.setAttribute('role', 'button'); av.setAttribute('tabindex', '0'); av.setAttribute('aria-label', 'Xem hồ sơ ' + r.name); av.removeAttribute('aria-hidden'); av.onclick = function () { profile(r.id); }; av.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); profile(r.id); } }; }
      c[0].appendChild(b);
    });
  }
  var lastFocus = null;
  function profile(id) {
    var r = (TM || []).filter(function (x) { return x.id === id; })[0]; if (!r) return;
    var cs = window.FBTQCert && FBTQCert.status ? FBTQCert.status(r, r.pass, r.hist) : null;
    var last = (r.hist || [])[0];
    var rows = FIELDS.map(function (f) { var v = r[f[0]]; return '<div><dt>' + f[1] + '</dt><dd>' + (v ? E(f[0] === 'dob' || f[0] === 'start' ? vnDate(v) : v) : '<span class="mu">Chưa cập nhật</span>') + '</dd></div>'; }).join('');
    var kp = function (l, v) { return '<div><b>' + v + '</b><small>' + l + '</small></div>'; };
    var ov = document.createElement('div'); ov.className = 'pf-ov'; ov.id = 'pf-ov';
    ov.innerHTML = '<div class="pf" role="dialog" aria-modal="true" aria-labelledby="pf-n"><button type="button" class="pf-x" aria-label="Đóng">✕</button>' +
      '<div class="pf-top">' + (window.FBTQ_av ? FBTQ_av(r.name, r.av, 'lg') : '') + '<div class="pf-id"><b id="pf-n">' + E(r.name) + '</b><small>' + E(r.email || '') + '</small><span class="pf-role">' + E(r.role || 'Nhân viên') + '</span>' +
      (cs ? '<span class="st ' + (cs.cert ? 'good' : cs.eligible ? 'warn' : 'gray') + '">' + (cs.cert ? '✓ Đủ điều kiện nghe máy' : cs.eligible ? 'Chờ xác nhận' : 'Sát hạch ' + cs.done + '/' + cs.per.length) + '</span>' : '') + '</div></div>' +
      '<div class="pf-kp">' + kp('Buổi luyện', r.n || 0) + kp('Điểm TB', r.n ? r.avg : '–') + kp('Buổi có cờ lỗi', r.fl || 0) + kp('Lần luyện gần nhất', last ? E(last.date || '') : '–') + '</div>' +
      '<h4>Thông tin hồ sơ</h4><dl class="pf-dl">' + rows + '</dl>' +
      '<div class="pf-ac">' + (window.FBTQReview && r.n ? '<button type="button" class="btn" data-a="sess">Xem buổi luyện</button>' : '') + '<button type="button" class="btn g" data-a="x">Đóng</button></div>' +
      '<p class="pf-note">Ảnh đại diện và thông tin do nhân viên tự cập nhật trong trang Cài đặt.</p></div>';
    lastFocus = document.activeElement;
    document.body.appendChild(ov); document.body.classList.add('pf-lock');
    var close = function () { ov.remove(); document.body.classList.remove('pf-lock'); document.removeEventListener('keydown', key, true); if (lastFocus && lastFocus.focus) lastFocus.focus(); };
    var key = function (e) {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      if (e.key === 'Tab') { var f = ov.querySelectorAll('button'), a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
    };
    document.addEventListener('keydown', key, true);
    ov.onclick = function (e) {
      if (e.target === ov || e.target.closest('.pf-x') || e.target.closest('[data-a="x"]')) return close();
      if (e.target.closest('[data-a="sess"]')) { close(); FBTQReview.go(r.id); }
    };
    ov.querySelector('.pf-x').focus();
  }
  window.FBTQProfile = { open: profile };
  window.FBTQ_ui = { refresh: function () { run(); } };

  /* ---------- 6. Chân trang ---------- */
  var YEAR = new Date().getFullYear();
  function footer() {
    var main = document.querySelector('main'); if (!main) return;
    var f = document.getElementById('aft');
    if (!f) { f = document.createElement('footer'); f.id = 'aft'; f.className = 'aft'; main.appendChild(f); }
    var L = mgr() ? [['m_home', 'Tổng quan nhóm'], ['m_staff', 'Nhân viên'], ['m_duel', 'Đấu trường'], ['lib', 'Thư viện đào tạo'], ['set', 'Cài đặt']]
      : [['home', 'Trang chủ'], ['prac', 'Luyện tập với AI'], ['duel', 'Đấu trường'], ['lib', 'Thư viện đào tạo'], ['set', 'Cài đặt']];
    L = L.filter(function (x) { return typeof R[x[0]] === 'function'; });
    var sig = (mgr() ? 'm' : 's') + L.length; if (f.dataset.sig === sig) return; f.dataset.sig = sig;
    f.innerHTML = '<div class="aft-in"><div class="aft-b"><b>FBTQ Sales Coach</b><span>Ứng dụng đào tạo và luyện tư vấn Telesale nội bộ của Media FBTQ.</span></div>' +
      '<nav class="aft-l" aria-label="Liên kết chân trang">' + L.map(function (x) { return '<a role="button" tabindex="0" data-go="' + x[0] + '">' + x[1] + '</a>'; }).join('') + '</nav>' +
      '<button type="button" class="aft-top" aria-label="Lên đầu trang">↑ Lên đầu trang</button></div>' +
      '<div class="aft-c"><span>© ' + YEAR + ' Công ty Cổ phần Truyền thông Media FBTQ</span><span>Chỉ dùng nội bộ · Không nhập thông tin khách hàng thật</span><span>Chấm điểm bởi AI mang tính tham khảo</span></div>';
    f.onclick = function (e) { var a = e.target.closest('[data-go]'); if (a) return go(a.dataset.go); if (e.target.closest('.aft-top')) scrollTo({ top: 0, behavior: 'smooth' }); };
    f.onkeydown = function (e) { var a = e.target.closest('[data-go]'); if (a && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); go(a.dataset.go); } };
  }

  /* ---------- 7. Giao diện sáng / tối ---------- */
  var THK = 'fbtq-theme';
  var thPref = function () { try { return localStorage.getItem(THK) || 'auto'; } catch (e) { return 'auto'; } };
  var mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  var thNow = function () { var p = thPref(); return p === 'auto' ? (mq && mq.matches ? 'dark' : 'light') : p; };
  function applyTheme() {
    var t = thNow(); document.documentElement.setAttribute('data-theme', t);
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', t === 'dark' ? '#0f1729' : '#1f6feb');
    var b = document.querySelector('.th-btn');
    if (b) { b.innerHTML = t === 'dark' ? SUN : MOON; b.setAttribute('aria-label', t === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'); b.title = b.getAttribute('aria-label'); }
    document.querySelectorAll('.th-seg button').forEach(function (x) { x.setAttribute('aria-pressed', x.dataset.th === thPref()); });
  }
  var SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  var MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  var setTheme = function (p) { try { localStorage.setItem(THK, p); } catch (e) {} applyTheme(); };
  window.FBTQTheme = { set: setTheme, get: thNow, pref: thPref };
  if (mq && mq.addEventListener) mq.addEventListener('change', function () { if (thPref() === 'auto') applyTheme(); });
  applyTheme();
  function themeUI() {
    var r = document.querySelector('#tb .tb-r');
    if (r && !r.querySelector('.th-btn')) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'th-btn';
      b.onclick = function () { setTheme(thNow() === 'dark' ? 'light' : 'dark'); };
      r.insertBefore(b, r.firstChild); applyTheme();
    }
    if (page === 'set' && !document.getElementById('th-card')) {
      var host = document.querySelector('#v .card, #v .bx'); if (!host) return;
      host.insertAdjacentHTML('beforebegin', '<section class="card" id="th-card"><h3 style="margin:0 0 4px">Giao diện</h3><p class="sub" style="margin:0 0 12px">Chọn giao diện sáng, tối hoặc tự động theo cài đặt của máy. Lựa chọn được lưu trên trình duyệt này.</p>' +
        '<div class="th-seg" role="group" aria-label="Chọn giao diện"><button type="button" data-th="light">☀️ Sáng</button><button type="button" data-th="dark">🌙 Tối</button><button type="button" data-th="auto">💻 Theo máy</button></div></section>');
      document.querySelectorAll('.th-seg button').forEach(function (x) { x.onclick = function () { setTheme(x.dataset.th); }; });
      applyTheme();
    }
  }

  /* ---------- Gắn vào vòng đời trang ---------- */
  var t1 = 0;
  var run = function () { clearTimeout(t1); t1 = setTimeout(function () { groupNav(); crumb(); decorate(); footer(); themeUI(); }, 30); };
  var obs = new MutationObserver(function (ms) {
    for (var i = 0; i < ms.length; i++) { var t = ms[i].target; if (t.closest && (t.closest('.pgr') || t.closest('#aft'))) continue; run(); return; }
  });
  var hook = function () {
    var v = document.getElementById('v'), n = document.getElementById('nav'), tb = document.getElementById('tb');
    if (v) obs.observe(v, { childList: true, subtree: true });
    if (n) obs.observe(n, { childList: true });
    if (tb) obs.observe(tb, { childList: true });
    run();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook();
})();
