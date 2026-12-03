/* =====================================================================
   FBTQ Sales Coach — Quản lý nhân viên & phân quyền
   - Trang "Nhân viên": dựng lại 1 bảng cân đối (thay cho nhiều lớp chắp vá), giữ đủ thông tin:
     ảnh, tên, email, bộ phận · chức danh · SĐT, sát hạch, buổi, điểm TB, cờ lỗi, điểm yếu nhất, thao tác.
   - Trang "Phân quyền": thêm / sửa / xóa nhân viên, đổi vai trò, tìm kiếm, lọc.
     + Thêm: tạo LỜI MỜI theo email công ty (invites/{email}). Nhân viên tự đăng ký bằng đúng email đó
       (Firebase yêu cầu người dùng tự đặt mật khẩu & xác minh email) → hồ sơ + vai trò được áp dụng tự động.
     + Sửa: Quản lý sửa hồ sơ (họ tên, SĐT, bộ phận, chức danh, chi nhánh, mã NV, ngày vào làm) và vai trò.
     + Xóa: vô hiệu hóa tài khoản (users.disabled) — không đăng nhập được, ẩn khỏi mọi danh sách, có thể khôi phục.
       Dữ liệu luyện tập được giữ lại. Muốn xóa hẳn tài khoản đăng nhập: Firebase Console > Authentication.
   Rollback: xóa <script id="fbtq-team-js"> và <style id="fbtq-team-css">.
   ===================================================================== */
(function () {
  'use strict';
  if (typeof R === 'undefined' || typeof mview !== 'function') return;
  var E = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var toast = function (m, t) { if (window.fbtqToast) fbtqToast(m, { type: t }); else alert(m); };
  var ask = function (m, o) { return window.fbtqAsk ? fbtqAsk(m, o) : Promise.resolve(confirm(m)); };
  var perm = function (e) { return /permission/i.test((e && (e.code || e.message)) || ''); };
  var RULES = 'Không có quyền lưu. Hãy cập nhật Firestore Rules theo file mới nhất (có phần quản lý nhân viên).';
  var DOM = (typeof DOMAIN !== 'undefined' && DOMAIN) || '@mediafbtq.com';
  var av = function (r, cls) { return window.FBTQ_av ? FBTQ_av(r.name, r.av, cls || 'sm') : ''; };
  var vnDate = function (s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : (s || ''); };
  var FIELDS = [['name', 'Họ và tên', 'text', 80, 1], ['phone', 'Số điện thoại', 'tel', 20], ['dept', 'Bộ phận', 'text', 60], ['title', 'Chức danh', 'text', 60], ['branch', 'Chi nhánh / văn phòng', 'text', 80], ['code', 'Mã nhân viên', 'text', 20], ['start', 'Ngày vào làm', 'date', 10]];

  /* ---------- Ẩn tài khoản đã xóa khỏi mọi trang quản lý ---------- */
  var _lt = loadTeam;
  loadTeam = async function () {
    var t = await _lt.apply(this, arguments);
    window.TM_ALL = t;
    TM = t.filter(function (r) { return !r.disabled; });
    return TM;
  };

  /* ---------- Đăng nhập: áp dụng lời mời, chặn tài khoản đã xóa ---------- */
  var _onUser = onUser;
  onUser = async function (u) {
    try {
      var ref = fdb.doc('users/' + u.uid), snap = await ref.get(), email = String(u.email || '').toLowerCase();
      if (snap.exists && snap.data().disabled) {
        await auth.signOut(); showLogin();
        showErr('Tài khoản này đã bị Quản lý vô hiệu hóa. Liên hệ Quản lý nếu cần mở lại.');
        return;
      }
      if (!snap.exists && email) {
        var iv = null; try { var d = await fdb.doc('invites/' + email).get(); if (d.exists) iv = d.data(); } catch (e) {}
        if (iv) {
          var doc = { name: String(iv.name || u.displayName || email.split('@')[0]).trim().slice(0, 80), email: email, role: iv.role === 'Quản lý' ? 'Quản lý' : 'Nhân viên', createdAt: Date.now(), inv: true };
          FIELDS.forEach(function (f) { if (f[0] !== 'name' && iv[f[0]]) doc[f[0]] = String(iv[f[0]]).slice(0, f[3]); });
          try { await ref.set(doc); try { await fdb.doc('invites/' + email).delete(); } catch (e) {} } catch (e) {}
        }
      }
    } catch (e) {}
    return _onUser.apply(this, arguments);
  };

  /* =================== Trang Nhân viên (bảng cân đối) =================== */
  var certBadge = function (r) {
    var s = window.FBTQCert && FBTQCert.status ? FBTQCert.status(r, r.pass, r.hist) : null; if (!s) return '';
    return '<span class="ct-badge ' + (s.cert ? 'ok' : s.eligible ? 'wait' : '') + '">' + (s.cert ? '🎓 Đủ ĐK nghe máy' : s.eligible ? 'Chờ xác nhận' : 'Sát hạch ' + s.done + '/' + s.per.length) + '</span>';
  };
  var rtBadge = function (r) {
    var ra = r.ra; if (!ra || ra.status !== 'open' || !window.FBTQRetest) return '';
    var p = FBTQRetest.progress(ra, r.pass, r.hist), wait = p && p.all;
    var c = window.FBTQCert && FBTQCert.cfg ? FBTQCert.cfg() : null; if (wait && (!c || c.auto !== false)) return '';
    return '<span class="ct-badge rt-badge ' + (wait ? 'wait' : 'bad') + '">' + (wait ? '⏳ Chờ mở lại' : '🔒 Tạm khóa nghe máy') + '</span>';
  };
  var S0 = { q: '' };
  // ảnh đại diện bấm được để mở hồ sơ (ảnh 96px như trang Cài đặt)
  var avBtn = function (r) { var id = E(r.id); return av(r).replace('<span class="av ', '<span role="button" tabindex="0" aria-label="Xem hồ sơ ' + E(r.name) + '" onclick="FBTQProfile.open(\'' + id + '\')" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();FBTQProfile.open(\'' + id + '\')}" class="pf-av av ').replace(' aria-hidden="true"', ''); };
  R.m_staff = function () {
    return mview('Nhân viên', function (t) {
      var L = t.filter(function (r) { return r.role !== 'Quản lý'; }).sort(function (a, b) { return b.avg - a.avg; });
      var rows = L.map(function (r) {
        var id = E(r.id), info = [r.dept, r.title].filter(Boolean).join(' · ');
        return '<tr data-q="' + E((r.name + ' ' + (r.email || '') + ' ' + info + ' ' + (r.branch || '')).toLowerCase()) + '">' +
          '<td><div class="sf-p">' + avBtn(r) + '<div class="sf-n"><b>' + E(r.name) + '</b><small>' + E(r.email || '') + '</small><div class="sf-b">' + certBadge(r) + rtBadge(r) + '</div></div></div></td>' +
          '<td><span class="sf-i">' + E(info || '—') + '</span>' + (r.phone ? '<small class="mu sf-ph">' + E(r.phone) + '</small>' : '') + (r.branch ? '<small class="mu sf-ph">' + E(r.branch) + '</small>' : '') + '</td>' +
          '<td class="num">' + r.n + '</td><td class="num"><b>' + (r.n ? r.avg : '–') + '</b></td>' +
          '<td class="num">' + (r.fl ? '<span class="st bad">⚠ ' + r.fl + '</span>' : '<span class="mu">—</span>') + '</td>' +
          '<td class="sf-w">' + E(typeof weakest === 'function' ? weakest(r) : '—') + '</td>' +
          '<td class="sf-a"><button type="button" class="btn g sm" onclick="FBTQProfile&&FBTQProfile.open(\'' + id + '\')">Hồ sơ</button>' +
          (window.FBTQReview && r.n ? '<a class="rv-link" role="button" tabindex="0" onclick="FBTQReview.go(\'' + id + '\')">Xem buổi luyện →</a>' : '') + '</td></tr>';
      }).join('');
      return '<div class="card sf-card"><div class="sf-bar"><label class="sf-s"><span class="sr-only">Tìm nhân viên</span><input type="search" placeholder="Tìm theo tên, email, bộ phận, chi nhánh…" value="' + E(S0.q) + '" oninput="FBTQTeam.q(this.value)"></label><span class="mu">' + L.length + ' nhân viên · sắp xếp theo điểm TB</span>' +
        (isLead() ? '<button type="button" class="btn g sm" onclick="go(\'m_roles\')">Quản lý tài khoản →</button>' : '') + '</div>' +
        (L.length ? '<div class="tbw"><table class="tb dt tb-staff"><colgroup><col class="c-n"><col class="c-i"><col class="c-k"><col class="c-k"><col class="c-k"><col class="c-w"><col class="c-a"></colgroup><thead><tr><th>Nhân viên</th><th>Bộ phận · SĐT</th><th class="num">Buổi</th><th class="num">Điểm TB</th><th class="num">Cờ lỗi</th><th>Kỹ năng yếu nhất</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>'
          : '<div class="dash-empty"><b>Chưa có nhân viên</b><p>Vào Phân quyền để thêm nhân viên.</p></div>') + '</div>';
    }).then(filterStaff);
  };
  function filterStaff() {
    var q = S0.q.trim().toLowerCase();
    var tb = document.querySelector('#v .tb-staff'); if (tb) tb.dataset.filtered = q ? '1' : '';
    document.querySelectorAll('#v .tb-staff tbody tr').forEach(function (tr) { tr.style.display = !q || (tr.dataset.q || '').indexOf(q) >= 0 ? '' : 'none'; });
    if (window.FBTQ_ui) FBTQ_ui.refresh();
  }

  /* =================== Trang Phân quyền: thêm / sửa / xóa =================== */
  var P = { q: '', role: '', show: 'on', inv: [] };
  async function loadInv() { try { var rs = await fdb.collection('invites').get(); P.inv = rs.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }).sort(function (a, b) { return (b.t || 0) - (a.t || 0); }); } catch (e) { P.inv = []; } }
  function rolesHTML() {
    var all = (window.TM_ALL || TM || []), on = all.filter(function (r) { return !r.disabled; }), off = all.filter(function (r) { return r.disabled; });
    var q = P.q.trim().toLowerCase(), L = (P.show === 'off' ? off : on).filter(function (r) { return (!P.role || r.role === P.role) && (!q || (r.name + ' ' + (r.email || '') + ' ' + (r.dept || '') + ' ' + (r.branch || '')).toLowerCase().indexOf(q) >= 0); })
      .sort(function (a, b) { return (a.role === b.role ? 0 : a.role === 'Quản lý' ? -1 : 1) || String(a.name).localeCompare(String(b.name), 'vi'); });
    var nM = on.filter(function (r) { return r.role === 'Quản lý'; }).length;
    var rows = L.map(function (r) {
      var me = r.id === cl.uid, id = E(r.id);
      return '<tr><td><div class="sf-p">' + av(r) + '<div class="sf-n"><b>' + E(r.name) + (me ? ' <span class="mu">(bạn)</span>' : '') + '</b><small>' + E(r.email || '') + '</small></div></div></td>' +
        '<td>' + (r.disabled ? '<span class="st gray">' + E(r.role) + '</span>' : '<select class="tm-role" aria-label="Vai trò của ' + E(r.name) + '"' + (me ? ' disabled title="Không tự đổi vai trò của chính mình"' : '') + ' onchange="FBTQTeam.role(\'' + id + '\',this.value,this)">' + ROLES.map(function (x) { return '<option' + (x === r.role ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select>') + '</td>' +
        '<td>' + E([r.dept, r.title].filter(Boolean).join(' · ') || '—') + '</td><td>' + E(r.branch || '—') + '</td><td>' + E(vnDate(r.start) || '—') + '</td>' +
        '<td>' + (r.disabled ? '<span class="st bad">Đã xóa</span>' : '<span class="st good">Hoạt động</span>') + '</td>' +
        '<td class="sf-a">' + (r.disabled ? '<button type="button" class="btn g sm" onclick="FBTQTeam.restore(\'' + id + '\')">Khôi phục</button>'
          : '<button type="button" class="btn g sm" onclick="FBTQTeam.edit(\'' + id + '\')">Sửa</button>' + (me ? '' : '<button type="button" class="btn danger-g sm" onclick="FBTQTeam.del(\'' + id + '\')">Xóa</button>')) + '</td></tr>';
    }).join('');
    var inv = P.inv.length ? '<section class="bx tm-inv"><div class="dp-h"><div><h3>Lời mời đang chờ (' + P.inv.length + ')</h3><p>Người được mời đăng ký tài khoản bằng đúng email công ty dưới đây. Hồ sơ và vai trò sẽ tự áp dụng khi họ đăng nhập lần đầu.</p></div></div><ul class="tm-il">' +
      P.inv.map(function (x) { return '<li><span class="av sm" aria-hidden="true">' + E(String(x.name || x.id).trim().split(/\s+/).pop().charAt(0).toUpperCase()) + '</span><div><b>' + E(x.name || '') + '</b><small>' + E(x.id) + ' · ' + E(x.role || 'Nhân viên') + (x.dept ? ' · ' + E(x.dept) : '') + '</small></div><button type="button" class="btn danger-g sm" onclick="FBTQTeam.uninvite(\'' + E(x.id) + '\')">Hủy lời mời</button></li>'; }).join('') + '</ul></section>' : '';
    return '<div class="dk tm-k">' + kpi('Đang hoạt động', on.length) + kpi('Quản lý', nM) + kpi('Nhân viên', on.length - nM) + kpi('Lời mời đang chờ', P.inv.length) + '</div>' +
      '<section class="bx"><div class="sf-bar"><label class="sf-s"><span class="sr-only">Tìm tài khoản</span><input type="search" placeholder="Tìm theo tên, email, bộ phận, chi nhánh…" value="' + E(P.q) + '" oninput="FBTQTeam.rq(this.value)"></label>' +
      '<select aria-label="Lọc vai trò" onchange="FBTQTeam.rf(this.value)"><option value="">Mọi vai trò</option>' + ROLES.map(function (x) { return '<option' + (x === P.role ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select>' +
      '<div class="ph-chips"><button type="button" class="' + (P.show === 'on' ? 'on' : '') + '" onclick="FBTQTeam.show(\'on\')">Đang hoạt động <b>' + on.length + '</b></button><button type="button" class="' + (P.show === 'off' ? 'on' : '') + '" onclick="FBTQTeam.show(\'off\')">Đã xóa <b>' + off.length + '</b></button></div>' +
      '<button type="button" class="btn" id="tm-add" onclick="FBTQTeam.add()">+ Thêm nhân viên</button></div>' +
      (L.length ? '<div class="tbw"><table class="tb dt tb-roles"><colgroup><col class="c-n"><col class="c-r"><col class="c-i"><col class="c-b"><col class="c-d"><col class="c-s"><col class="c-a"></colgroup><thead><tr><th>Nhân viên</th><th>Vai trò</th><th>Bộ phận · Chức danh</th><th>Chi nhánh</th><th>Vào làm</th><th>Trạng thái</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : '<div class="dash-empty"><b>' + (P.show === 'off' ? 'Không có tài khoản nào đã xóa' : 'Không tìm thấy tài khoản phù hợp') + '</b></div>') +
      '<p class="mu tm-note">Xóa = vô hiệu hóa: người đó không đăng nhập được và bị ẩn khỏi các trang quản lý, dữ liệu luyện tập được giữ lại để có thể khôi phục. Muốn xóa hẳn tài khoản đăng nhập, Quản trị viên vào Firebase Console › Authentication.</p></section>' + inv;
  }
  var kpi = function (l, v) { return '<div class="kc"><span class="kc-l">' + l + '</span><span class="kc-v">' + v + '</span></div>'; };
  R.m_roles = async function () {
    if (!isLead()) { go('home'); return; }
    await mview('Phân quyền & tài khoản', function () { return '<div class="card" aria-busy="true"><span class="skel"></span></div>'; });
    await loadInv(); if (page !== 'm_roles') return; paint();
  };
  var paint = function () { if (page === 'm_roles' && TM) { var y = scrollY; $('#v').innerHTML = hd('Phân quyền & tài khoản') + rolesHTML(); scrollTo(0, y); } };
  var findR = function (id) { return (window.TM_ALL || TM || []).filter(function (x) { return x.id === id; })[0]; };

  /* ---------- Hộp thoại thêm / sửa ---------- */
  function dialog(title, body, okText, onOk) {
    var ov = document.createElement('div'); ov.className = 'pf-ov'; ov.id = 'tm-ov';
    ov.innerHTML = '<form class="pf tm-f" role="dialog" aria-modal="true" aria-labelledby="tm-t" novalidate><button type="button" class="pf-x" aria-label="Đóng">✕</button><h3 id="tm-t">' + title + '</h3>' + body +
      '<p class="tm-err" role="alert" hidden></p><div class="pf-ac"><button type="button" class="btn g" data-x>Hủy</button><button type="submit" class="btn" id="tm-ok">' + okText + '</button></div></form>';
    var last = document.activeElement; document.body.appendChild(ov); document.body.classList.add('pf-lock');
    var close = function () { ov.remove(); document.body.classList.remove('pf-lock'); document.removeEventListener('keydown', key, true); if (last && last.focus) last.focus(); };
    var key = function (e) { if (e.key === 'Escape') { e.preventDefault(); close(); } };
    document.addEventListener('keydown', key, true);
    ov.onclick = function (e) { if (e.target === ov || e.target.closest('.pf-x') || e.target.closest('[data-x]')) close(); };
    var f = ov.querySelector('form'), err = ov.querySelector('.tm-err');
    f.onsubmit = async function (e) {
      e.preventDefault(); err.hidden = true; var b = ov.querySelector('#tm-ok'); b.disabled = true;
      var msg = await onOk(f); b.disabled = false;
      if (msg) { err.textContent = msg; err.hidden = false; } else close();
    };
    var first = f.querySelector('input:not([disabled]),select'); if (first) first.focus();
  }
  function fieldsHTML(v, withEmail) {
    var inp = function (f) {
      var val = v[f[0]] || '';
      return '<label class="ac-f"><span>' + f[1] + (f[4] ? ' <i>*</i>' : '') + '</span><input name="' + f[0] + '" type="' + f[2] + '" maxlength="' + f[3] + '" value="' + E(val) + '"' + (f[4] ? ' required' : '') + '></label>';
    };
    return '<div class="tm-g">' + (withEmail ? '<label class="ac-f tm-wide"><span>Email công ty <i>*</i></span><input name="email" type="email" required placeholder="ten' + E(DOM) + '" value="' + E(v.email || '') + '"' + (withEmail === 'ro' ? ' disabled' : '') + '></label>' : '') +
      FIELDS.map(inp).join('') +
      '<label class="ac-f"><span>Vai trò</span><select name="role"' + (v.self ? ' disabled' : '') + '>' + ROLES.map(function (x) { return '<option' + (x === (v.role || 'Nhân viên') ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></label></div>';
  }
  var read = function (f) { var o = {}; [].forEach.call(f.elements, function (x) { if (x.name && !x.disabled) o[x.name] = String(x.value || '').trim(); }); return o; };

  window.FBTQTeam = {
    q: function (v) { S0.q = v; filterStaff(); },
    rq: function (v) { P.q = v; var p = document.activeElement && document.activeElement.selectionStart; paint(); var i = document.querySelector('#v .sf-s input'); if (i) { i.focus(); try { i.setSelectionRange(p, p); } catch (e) {} } },
    rf: function (v) { P.role = v; paint(); },
    show: function (v) { P.show = v; paint(); },
    role: async function (id, v, sel) {
      var r = findR(id); if (!r || r.id === cl.uid) return;
      if (!(await ask('Đổi vai trò của ' + r.name + ' thành "' + v + '"?' + (v === 'Quản lý' ? ' Quản lý xem được dữ liệu của cả đội và sửa được tài khoản.' : ''), { title: 'Đổi vai trò', ok: 'Đổi vai trò' }))) { sel.value = r.role; return; }
      try { await fdb.doc('users/' + id).update({ role: v }); r.role = v; toast('Đã đổi vai trò của ' + r.name + '.', 'ok'); } catch (e) { sel.value = r.role; toast(perm(e) ? RULES : 'Không lưu được.', 'bad'); }
      paint();
    },
    add: function () {
      dialog('Thêm nhân viên', '<p class="mu tm-help">App sẽ tạo <b>lời mời</b> theo email công ty. Người được mời vào trang đăng nhập, chọn <b>Đăng ký</b> bằng đúng email này, tự đặt mật khẩu và xác minh email; hồ sơ và vai trò dưới đây sẽ tự áp dụng.</p>' + fieldsHTML({}, true), 'Tạo lời mời', async function (f) {
        var o = read(f), email = String(o.email || '').toLowerCase();
        if (!/^[^\s@]+@[^\s@]+$/.test(email) || !email.endsWith(DOM)) return 'Email phải là email công ty ' + DOM + '.';
        if (!o.name) return 'Vui lòng nhập họ và tên.';
        if ((window.TM_ALL || []).some(function (r) { return (r.email || '').toLowerCase() === email; })) return 'Email này đã có tài khoản trong hệ thống.';
        var doc = { name: o.name.slice(0, 80), role: o.role === 'Quản lý' ? 'Quản lý' : 'Nhân viên', t: Date.now(), by: (cl.prof && cl.prof.email) || '', byName: st.name };
        FIELDS.forEach(function (x) { if (x[0] !== 'name' && o[x[0]]) doc[x[0]] = o[x[0]].slice(0, x[3]); });
        try { await fdb.doc('invites/' + email).set(doc); } catch (e) { return perm(e) ? RULES : 'Không lưu được, kiểm tra mạng.'; }
        toast('Đã tạo lời mời cho ' + email + '. Hãy nhắn người này đăng ký bằng đúng email trên.', 'ok');
        await loadInv(); paint(); return '';
      });
    },
    edit: function (id) {
      var r = findR(id); if (!r) return;
      dialog('Sửa thông tin · ' + E(r.name), fieldsHTML(Object.assign({}, r, { self: r.id === cl.uid }), 'ro'), 'Lưu thay đổi', async function (f) {
        var o = read(f); if (!o.name) return 'Vui lòng nhập họ và tên.';
        var patch = {}; FIELDS.forEach(function (x) { var v = (o[x[0]] || '').slice(0, x[3]); if (v !== (r[x[0]] || '')) patch[x[0]] = v; });
        if (o.role && r.id !== cl.uid && o.role !== r.role) patch.role = o.role;
        if (!Object.keys(patch).length) return '';
        try { await fdb.doc('users/' + id).update(patch); Object.assign(r, patch); } catch (e) { return perm(e) ? RULES : 'Không lưu được, kiểm tra mạng.'; }
        toast('Đã lưu thông tin của ' + r.name + '.', 'ok'); paint(); return '';
      });
    },
    del: async function (id) {
      var r = findR(id); if (!r || r.id === cl.uid) return;
      if (!(await ask('Xóa ' + r.name + ' khỏi hệ thống? Người này sẽ không đăng nhập được và bị ẩn khỏi các trang quản lý. Dữ liệu luyện tập được giữ lại, có thể khôi phục.', { title: 'Xóa nhân viên', ok: 'Xóa nhân viên', danger: 1 }))) return;
      var patch = { disabled: true, disAt: Date.now(), disBy: st.name };
      try { await fdb.doc('users/' + id).update(patch); Object.assign(r, patch); } catch (e) { toast(perm(e) ? RULES : 'Không lưu được.', 'bad'); return; }
      try { await fdb.doc('leaderboard/' + id).delete(); } catch (e) {}
      TM = (window.TM_ALL || []).filter(function (x) { return !x.disabled; });
      toast('Đã xóa ' + r.name + '. Có thể khôi phục trong mục "Đã xóa".', 'ok'); paint();
    },
    restore: async function (id) {
      var r = findR(id); if (!r) return;
      try { await fdb.doc('users/' + id).update({ disabled: false }); r.disabled = false; } catch (e) { toast(perm(e) ? RULES : 'Không lưu được.', 'bad'); return; }
      TM = (window.TM_ALL || []).filter(function (x) { return !x.disabled; });
      toast('Đã khôi phục ' + r.name + '.', 'ok'); paint();
    },
    uninvite: async function (email) {
      if (!(await ask('Hủy lời mời của ' + email + '?', { title: 'Hủy lời mời', ok: 'Hủy lời mời', danger: 1 }))) return;
      try { await fdb.doc('invites/' + email).delete(); } catch (e) { toast(perm(e) ? RULES : 'Không xóa được.', 'bad'); return; }
      await loadInv(); paint();
    }
  };
  if (typeof MN !== 'undefined') MN.forEach(function (x) { if (x[0] === 'm_roles') x[1] = 'Phân quyền'; });
})();
