/* =====================================================================
   FBTQ Sales Coach — Tài khoản, ảnh đại diện, đổi mật khẩu, thông báo
   - Cài đặt: hồ sơ đầy đủ (họ tên, SĐT, ngày sinh, giới tính, bộ phận, chức danh,
     chi nhánh, mã NV, ngày vào làm), ảnh đại diện (thu nhỏ, lưu trong Firestore),
     đổi mật khẩu (xác thực lại bằng mật khẩu hiện tại).
   - Ảnh đại diện hiện ở thanh bên, bảng xếp hạng, danh sách nhân viên, phân quyền,
     tổng quan nhóm, buổi luyện tập.
   - Thông báo: chuông trên thanh trên cùng. Nguồn thật: thông báo Quản lý gửi,
     buổi luyện của nhân viên (Leader), tình huống/tài liệu mới, video bài học mới.
   Không đụng tới phần gọi AI. Rollback: xoá khối <script id="fbtq-account-js">.
   ===================================================================== */
(function () {
  'use strict';
  if (typeof R === 'undefined' || typeof bar !== 'function') return;
  var E = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var toast = function (m, t) { if (window.fbtqToast) fbtqToast(m, { type: t }); else alert(m); };
  var perm = function (e) { return /permission/i.test((e && (e.code || e.message)) || ''); };
  var RULES_MSG = 'Không có quyền lưu. Hãy cập nhật Firestore Rules theo file mới nhất (có phần hồ sơ & thông báo).';

  /* ---------- Ảnh đại diện ---------- */
  var okAv = function (u) { return typeof u === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(u) && u.length < 60000; };
  var initial = function (n) { return String(n || '?').trim().split(/\s+/).pop().charAt(0).toUpperCase() || '?'; };
  function avHTML(name, url, cls) {
    return '<span class="av ' + (cls || '') + '"' + (okAv(url) ? ' style="background-image:url(' + url + ')" data-img="1"' : '') + ' aria-hidden="true">' + (okAv(url) ? '' : E(initial(name))) + '</span>';
  }
  window.FBTQ_av = avHTML;
  var myAv = function () { return cl.prof && cl.prof.av; };
  // Cache ảnh theo email/tên để gắn vào danh sách
  var AVM = {};
  var rememberTeam = function (t) { (t || []).forEach(function (r) { if (r.av) { AVM['id:' + r.id] = r.av; if (r.email) AVM['em:' + r.email] = r.av; if (r.name) AVM['n:' + r.name] = r.av; } }); };
  if (typeof loadTeam === 'function') {
    var _lt = loadTeam;
    loadTeam = async function () { var t = await _lt.apply(this, arguments); rememberTeam(t); setTimeout(refreshBell, 0); return t; };
  }
  function resize(file) {
    return new Promise(function (res, rej) {
      if (!/^image\//.test(file.type)) return rej(new Error('type'));
      if (file.size > 15e6) return rej(new Error('size'));
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var S0 = 160, c = document.createElement('canvas'), k = Math.min(img.width, img.height);
        c.width = c.height = S0; var x = c.getContext('2d');
        x.fillStyle = '#fff'; x.fillRect(0, 0, S0, S0);
        x.drawImage(img, (img.width - k) / 2, (img.height - k) / 2, k, k, 0, 0, S0, S0);
        URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('read')); };
      img.src = url;
    });
  }

  /* ---------- Thanh bên + thanh trên: ảnh đại diện + chuông ---------- */
  var BELL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0"/></svg>';
  var _bar = bar;
  bar = function () {
    _bar.apply(this, arguments); OPEN = false;
    var uc = document.querySelector('#uc .uc .av');
    if (uc) uc.outerHTML = avHTML(st.name, myAv(), '');
    var tb = document.getElementById('tb'), hi = tb && tb.querySelector('.hi');
    if (hi && !tb.querySelector('.nb')) {
      hi.insertAdjacentHTML('beforebegin', '<div class="nb"><button type="button" class="nb-btn" aria-haspopup="true" aria-expanded="false" aria-label="Thông báo" onclick="FBTQNotice.toggle()">' + BELL + '<span class="nb-c" hidden></span></button><div class="nb-p" role="dialog" aria-label="Thông báo" hidden></div></div>');
      var g = document.createElement('span'); g.className = 'tb-r'; hi.parentNode.insertBefore(g, tb.querySelector('.nb')); g.appendChild(tb.querySelector('.nb')); g.appendChild(hi);
      hi.insertAdjacentHTML('afterbegin', avHTML(st.name, myAv(), 'xs'));
    }
    paintBadge();
  };

  /* ---------- Bảng xếp hạng có ảnh ---------- */
  lbRows = function (r) {
    return r.length ? r.map(function (x, i) {
      return '<div class="lbr"><span class="rk" style="background:' + (RC[i] || '#9aa7bd') + '">' + (i + 1) + '</span>' + avHTML(x.n, x.av, 'sm') + '<span>' + E(x.n) + '</span><b>' + x.pts + ' điểm</b><span style="width:42px;text-align:right;color:' + (x.d > 0 ? '#1fa95b' : x.d < 0 ? '#d33' : '#8a96ab') + '">' + (x.d > 0 ? '▲+' + x.d : x.d < 0 ? '▼' + x.d : '—') + '</span></div>';
    }).join('') : '<p style="color:var(--mu);margin:0">Chưa có dữ liệu xếp hạng.</p>';
  };

  /* ---------- Danh sách nhân viên / phân quyền: thêm ảnh ---------- */
  var _ms = R.m_staff;
  R.m_staff = async function () {
    await _ms.apply(this, arguments); if (!TM) return;
    var th = document.querySelector('#v table.tb tr');
    document.querySelectorAll('#v table.tb tr').forEach(function (tr, k) {
      var c = tr.querySelectorAll('td'); if (!k) { if (!tr.querySelector('.th-x')) tr.children[1].insertAdjacentHTML('afterend', '<th class="th-x">Bộ phận · SĐT</th>'); return; }
      if (c.length < 2 || tr.querySelector('.av')) return;
      var r = TM.filter(function (x) { return (x.email || '') === c[1].textContent; })[0]; if (!r) return;
      c[0].classList.add('nm-cell'); c[0].insertAdjacentHTML('afterbegin', avHTML(r.name, r.av, 'sm'));
      c[1].insertAdjacentHTML('afterend', '<td class="wr">' + E([r.dept, r.title].filter(Boolean).join(' · ') || '—') + (r.phone ? '<small class="mu" style="display:block">' + E(r.phone) + '</small>' : '') + '</td>');
    });
  };
  var _mr = R.m_roles;
  R.m_roles = async function () {
    await _mr.apply(this, arguments); if (!TM) return;
    document.querySelectorAll('#v .card .sc').forEach(function (row) {
      var em = (row.querySelector('small') || {}).textContent || '', r = TM.filter(function (x) { return (x.email || '') === em; })[0];
      if (r && !row.querySelector('.av')) row.insertAdjacentHTML('afterbegin', avHTML(r.name, r.av, 'sm'));
    });
  };

  /* =================== Cài đặt tài khoản =================== */
  var FIELDS = [
    ['name', 'Họ và tên', 'text', 80, 1], ['phone', 'Số điện thoại', 'tel', 20], ['dob', 'Ngày sinh', 'date', 10], ['gender', 'Giới tính', 'sel', 10],
    ['dept', 'Bộ phận', 'list', 60], ['title', 'Chức danh', 'text', 60], ['branch', 'Chi nhánh / văn phòng', 'text', 80], ['code', 'Mã nhân viên', 'text', 20], ['start', 'Ngày vào làm', 'date', 10]
  ];
  var DEPTS = ['Kinh doanh (Sale – CSKH)', 'Truyền thông & Marketing', 'Hành chính – Nhân sự', 'Kế toán', 'Ban Giám đốc'];
  function fieldHTML(f) {
    var v = (cl.prof && cl.prof[f[0]]) || (f[0] === 'name' ? st.name : ''), id = 'pf-' + f[0];
    var input = f[2] === 'sel' ? '<select id="' + id + '"><option value="">— Chọn —</option>' + ['Nam', 'Nữ', 'Khác'].map(function (g) { return '<option' + (v === g ? ' selected' : '') + '>' + g + '</option>'; }).join('') + '</select>'
      : '<input class="nm" id="' + id + '" type="' + (f[2] === 'list' ? 'text' : f[2]) + '"' + (f[2] === 'list' ? ' list="pf-depts"' : '') + ' maxlength="' + f[3] + '" value="' + E(v) + '"' + (f[4] ? ' required' : '') + (f[2] === 'tel' ? ' inputmode="tel" placeholder="Ví dụ: 0912 345 678"' : '') + '>';
    return '<label class="ac-f"><span>' + f[1] + (f[4] ? ' <i>*</i>' : '') + '</span>' + input + '</label>';
  }
  var _set = R.set;
  R.set = function () {
    _set.apply(this, arguments);
    var v = document.getElementById('v'), card = v.querySelector('.card'); if (!card) return;
    // Ẩn ô "Tên hiển thị" cũ (đã có trong hồ sơ), giữ phần Dữ liệu
    var nm = card.querySelector('#nm');
    if (nm) { var h = nm.previousElementSibling, b = nm.nextElementSibling; [h, nm, b].forEach(function (x) { if (x) x.classList.add('ac-hide'); }); }
    var em = E((cl.prof && cl.prof.email) || ''), role = E(st.role);
    card.insertAdjacentHTML('beforebegin',
      '<section class="bx ac-card"><h3>Hồ sơ cá nhân</h3><div class="ac-top"><div class="ac-av">' + avHTML(st.name, myAv(), 'lg') +
      '<div class="ac-avb"><button type="button" class="btn g sm" onclick="document.getElementById(\'pf-file\').click()">📷 ' + (okAv(myAv()) ? 'Đổi ảnh' : 'Tải ảnh lên') + '</button>' +
      (okAv(myAv()) ? '<button type="button" class="btn g sm" onclick="FBTQAcc.rmAv()">Xóa ảnh</button>' : '') +
      '<input type="file" id="pf-file" accept="image/*" hidden onchange="FBTQAcc.pick(this)"><small class="mu">Ảnh vuông, tự thu nhỏ còn 160×160.</small></div></div>' +
      '<div class="ac-id"><b>' + E(st.name) + '</b><small>' + em + ' · ' + role + '</small></div></div>' +
      '<datalist id="pf-depts">' + DEPTS.map(function (d) { return '<option value="' + E(d) + '">'; }).join('') + '</datalist>' +
      '<div class="ac-grid">' + FIELDS.map(fieldHTML).join('') + '<label class="ac-f"><span>Email đăng nhập</span><input class="nm" value="' + em + '" disabled></label></div>' +
      '<div class="ac"><button type="button" class="btn" id="pf-save" onclick="FBTQAcc.save()">Lưu hồ sơ</button></div></section>' +
      '<section class="bx ac-card"><h3>Đổi mật khẩu</h3><p class="sub" style="margin:0 0 10px">Nhập mật khẩu hiện tại để xác nhận, sau đó đặt mật khẩu mới (tối thiểu 8 ký tự, có cả chữ và số).</p>' +
      '<div class="ac-grid ac-pw"><label class="ac-f"><span>Mật khẩu hiện tại</span><input class="nm" id="pw-cur" type="password" autocomplete="current-password"></label>' +
      '<label class="ac-f"><span>Mật khẩu mới</span><input class="nm" id="pw-new" type="password" autocomplete="new-password" oninput="FBTQAcc.meter()"><span class="pw-m"><i id="pw-bar"></i></span><small id="pw-tip" class="mu"></small></label>' +
      '<label class="ac-f"><span>Nhập lại mật khẩu mới</span><input class="nm" id="pw-new2" type="password" autocomplete="new-password"></label></div>' +
      '<label class="tg"><input type="checkbox" onchange="[\'pw-cur\',\'pw-new\',\'pw-new2\'].forEach(function(i){document.getElementById(i).type=this.checked?\'text\':\'password\'},this)"> Hiện mật khẩu</label>' +
      '<div class="ac"><button type="button" class="btn" id="pw-save" onclick="FBTQAcc.pw()">Đổi mật khẩu</button></div></section>');
  };
  var val = function (id) { var x = document.getElementById(id); return x ? String(x.value || '').trim() : ''; };
  async function saveProfile(d, done) {
    if (!fdb || !cl.uid) return;
    try { await fdb.doc('users/' + cl.uid).update(d); Object.assign(cl.prof, d); if (d.name) st.name = d.name; sync(); bar(); if (done) done(); }
    catch (e) { toast(perm(e) ? RULES_MSG : 'Không lưu được: ' + ((e && e.message) || 'lỗi mạng'), 'bad'); throw e; }
  }
  window.FBTQAcc = {
    save: async function () {
      var d = {}, b = document.getElementById('pf-save');
      FIELDS.forEach(function (f) { d[f[0]] = val('pf-' + f[0]).slice(0, f[3]); });
      if (!d.name) return toast('Họ và tên không được để trống.', 'bad');
      if (d.phone && !/^[0-9+ ().-]{8,20}$/.test(d.phone)) return toast('Số điện thoại chưa đúng định dạng.', 'bad');
      var today = new Date().toISOString().slice(0, 10);
      if (d.dob && (d.dob > today || d.dob < '1940-01-01')) return toast('Ngày sinh chưa hợp lệ.', 'bad');
      if (d.start && d.start > today) return toast('Ngày vào làm không được sau hôm nay.', 'bad');
      b.disabled = true; b.textContent = 'Đang lưu…';
      try { await saveProfile(d, function () { toast('Đã lưu hồ sơ.', 'ok'); }); R.set(); } catch (e) { b.disabled = false; b.textContent = 'Lưu hồ sơ'; }
    },
    pick: async function (inp) {
      var f = inp.files && inp.files[0]; inp.value = ''; if (!f) return;
      var av;
      try { av = await resize(f); } catch (e) { return toast(e.message === 'size' ? 'Ảnh quá lớn (tối đa 15 MB).' : 'Không đọc được ảnh này. Hãy dùng ảnh JPG hoặc PNG.', 'bad'); }
      try { await saveProfile({ av: av }, function () { toast('Đã cập nhật ảnh đại diện.', 'ok'); }); R.set(); } catch (e) {}
    },
    rmAv: async function () {
      try { await saveProfile({ av: '' }, function () { toast('Đã xóa ảnh đại diện.', 'ok'); }); R.set(); } catch (e) {}
    },
    meter: function () {
      var p = val('pw-new'), s = 0;
      if (p.length >= 8) s++; if (p.length >= 12) s++; if (/[a-z]/i.test(p) && /\d/.test(p)) s++; if (/[^a-z0-9]/i.test(p)) s++;
      var bar_ = document.getElementById('pw-bar'), tip = document.getElementById('pw-tip'), L = ['Quá yếu', 'Yếu', 'Trung bình', 'Mạnh', 'Rất mạnh'];
      if (bar_) { bar_.style.width = (p ? Math.max(10, s * 25) : 0) + '%'; bar_.className = s < 2 ? 'bad' : s < 3 ? 'warn' : ''; }
      if (tip) tip.textContent = p ? 'Độ mạnh: ' + L[s] : '';
    },
    pw: async function () {
      var cur = val('pw-cur'), nw = val('pw-new'), nw2 = val('pw-new2'), u = auth && auth.currentUser, b = document.getElementById('pw-save');
      if (!cur || !nw) return toast('Hãy nhập mật khẩu hiện tại và mật khẩu mới.', 'bad');
      if (nw.length < 8 || !/[a-z]/i.test(nw) || !/\d/.test(nw)) return toast('Mật khẩu mới cần tối thiểu 8 ký tự, có cả chữ và số.', 'bad');
      if (nw !== nw2) return toast('Hai lần nhập mật khẩu mới không khớp.', 'bad');
      if (nw === cur) return toast('Mật khẩu mới phải khác mật khẩu hiện tại.', 'bad');
      if (!u) return;
      b.disabled = true; b.textContent = 'Đang đổi…';
      try {
        var cred = firebase.auth.EmailAuthProvider.credential(u.email, cur);
        await u.reauthenticateWithCredential(cred); await u.updatePassword(nw);
        ['pw-cur', 'pw-new', 'pw-new2'].forEach(function (i) { document.getElementById(i).value = ''; }); FBTQAcc.meter();
        toast('Đã đổi mật khẩu. Lần đăng nhập sau dùng mật khẩu mới.', 'ok');
      } catch (e) {
        var c = (e && e.code) || '';
        toast(/wrong-password|invalid-credential|invalid-login/.test(c) ? 'Mật khẩu hiện tại không đúng.' : c === 'auth/weak-password' ? 'Mật khẩu mới quá yếu.' : c === 'auth/too-many-requests' ? 'Thử quá nhiều lần, vui lòng đợi ít phút.' : c === 'auth/network-request-failed' ? 'Lỗi mạng, vui lòng thử lại.' : 'Không đổi được mật khẩu: ' + ((e && e.message) || 'lỗi không xác định'), 'bad');
      }
      b.disabled = false; b.textContent = 'Đổi mật khẩu';
    }
  };

  /* =================== Thông báo =================== */
  var NT = [], NREAD = 0, PREV = 0, OPEN = false;
  var ago = function (t) {
    var s = Math.max(0, (Date.now() - t) / 1000);
    return s < 60 ? 'Vừa xong' : s < 3600 ? Math.floor(s / 60) + ' phút trước' : s < 86400 ? Math.floor(s / 3600) + ' giờ trước' : s < 7 * 86400 ? Math.floor(s / 86400) + ' ngày trước' : new Date(t).toLocaleDateString('vi-VN');
  };
  async function loadNotices() {
    if (!fdb || !cl.uid) return;
    if (isLead() && window.FBTQZalo) { try { await FBTQZalo.load(false); } catch (e) {} }
    if (window.FBTQPhr) { try { await FBTQPhr.load(false); } catch (e) {} }
    if (window.FBTQDuel) { try { await FBTQDuel.load(false); } catch (e) {} }
    try { var rs = await fdb.collection('notices').get(); NT = rs.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }); }
    catch (e) { NT = NT || []; if (window.console) console.warn('[FBTQ] Thông báo: chưa đọc được', e); }
    NREAD = +(cl.prof && cl.prof.nread) || 0;
    try { var l = +localStorage.getItem('fbtq-nread-' + cl.uid); if (l > NREAD) NREAD = l; } catch (e) {}
  }
  function lessonName(k) {
    for (var i = 0; i < P.length; i++) for (var j = 0; j < P[i][2].length; j++) if (kOf(i, j) === k) return P[i][2][j][0];
    return 'bài học';
  }
  function items() {
    var L = [], since = Date.now() - 30 * 864e5;
    NT.forEach(function (n) { if (n.t) L.push({ k: 'ann', t: n.t, ic: '📢', title: n.title, body: n.body, by: n.byName, id: n.id }); });
    if (isLead() && TM) {
      TM.forEach(function (r) {
        if (r.role === 'Quản lý' && r.id === cl.uid) return;
        (r.hist || []).forEach(function (h, i) {
          if (!h.t || h.t < since) return;
          var sn = h.sn || (S[h.s] ? S[h.s][0] : 'tình huống'), fl = h.flags && h.flags.length;
          L.push({ k: 'sess', t: h.t, ic: fl ? '⚠️' : h.total < 65 ? '📉' : '✅', title: fl ? r.name + ' bị gắn cờ lỗi' : h.total < 65 ? r.name + ' cần kèm cặp' : r.name + ' vừa luyện xong',
            body: sn + ' · ' + h.total + '/100' + (fl ? ' · ' + h.flags.join(', ') : ''), uid: r.id, i: i });
        });
      });
    }
    var rec = window.FBTQKB && FBTQKB.records ? FBTQKB.records() : {};
    Object.keys(rec).forEach(function (id) {
      var r = rec[id]; if (!r || r.ref != null || r.off || !r.created || r.created < since) return;
      if (r.kind === 'scen') L.push({ k: 'scen', t: r.created, ic: '🎯', title: 'Tình huống luyện tập mới', body: r.title, idx: r.idx });
      else if (r.kind === 'doc') L.push({ k: 'doc', t: r.created, ic: '📘', title: 'Tài liệu đào tạo mới', body: r.title });
    });
    if (typeof VD !== 'undefined') Object.keys(VD).forEach(function (k) {
      var v = VD[k]; if (v && v.updated && v.updated >= since && (v.items || []).length) L.push({ k: 'vid', t: v.updated, ic: '🎬', title: 'Video bài học được cập nhật', body: lessonName(k), key: k });
    });
    if (isLead() && window.FBTQZalo) L = L.concat(FBTQZalo.items());
    if (window.FBTQCert) L = L.concat(FBTQCert.items());
    if (window.FBTQPhr) L = L.concat(FBTQPhr.items());
    if (window.FBTQRetest) L = L.concat(FBTQRetest.items());
    if (window.FBTQDuel) L = L.concat(FBTQDuel.items());
    return L.sort(function (a, b) { return b.t - a.t; }).slice(0, 50);
  }
  var unread = function () { return items().filter(function (x) { return x.t > NREAD; }).length; };
  function paintBadge() {
    var c = document.querySelector('.nb-c'); if (!c) return;
    var n = unread(); c.hidden = !n; c.textContent = n > 9 ? '9+' : n;
    var b = document.querySelector('.nb-btn'); if (b) b.setAttribute('aria-label', 'Thông báo' + (n ? ' (' + n + ' chưa đọc)' : ''));
  }
  function refreshBell() { paintBadge(); if (OPEN) paintPanel(); }
  function itemHTML(x, n, full) {
    return '<li><button type="button" class="nb-i' + (x.t > PREV ? ' new' : '') + '" onclick="FBTQNotice.act(' + n + ')"><span class="nb-ic">' + x.ic + '</span><span class="nb-tx"><b>' + E(x.title) + '</b>' +
      (x.body ? '<span class="' + (full ? 'nb-full' : 'nb-b') + '">' + E(x.body) + '</span>' : '') + '<small>' + ago(x.t) + (x.by ? ' · ' + E(x.by) : '') + '</small></span></button></li>';
  }
  var CUR = [];
  function paintPanel() {
    var p = document.querySelector('.nb-p'); if (!p) return;
    CUR = items();
    p.innerHTML = '<div class="nb-h"><b>Thông báo</b>' + (isLead() ? '<a role="button" tabindex="0" onclick="FBTQNotice.close();go(\'m_notice\')">+ Gửi thông báo</a>' : '') + '</div>' +
      (CUR.length ? '<ul class="nb-l">' + CUR.slice(0, 15).map(function (x, n) { return itemHTML(x, n); }).join('') + '</ul>' : '<div class="nb-e">Chưa có thông báo nào.</div>') +
      '<div class="nb-f"><a role="button" tabindex="0" onclick="FBTQNotice.close();go(\'notice\')">Xem tất cả thông báo</a></div>';
  }
  async function markRead() {
    PREV = NREAD; NREAD = Date.now(); paintBadge();
    try { localStorage.setItem('fbtq-nread-' + cl.uid, NREAD); } catch (e) {}
    try { await fdb.doc('users/' + cl.uid).update({ nread: NREAD }); cl.prof.nread = NREAD; } catch (e) {}
  }
  var outside = function (e) { if (OPEN && !e.target.closest('.nb')) FBTQNotice.close(); };
  document.addEventListener('click', outside, true);
  document.addEventListener('keydown', function (e) { if (OPEN && e.key === 'Escape') { FBTQNotice.close(); var b = document.querySelector('.nb-btn'); if (b) b.focus(); } });
  function act(x) {
    if (!x) return;
    if (x.k === 'sess' && window.FBTQReview) return FBTQReview.go(x.uid, x.i);
    if (x.k === 'zalo' && window.FBTQZalo) return FBTQZalo.open(x.uid);
    if (x.k === 'cert') { go('cert'); return; }
    if (x.k === 'certq') { go('m_cert'); return; }
    if (x.k === 'phrq') { go('m_phr'); return; }
    if (x.k === 'phr') { go('phr'); return; }
    if (x.k === 'rt') { go('home'); return; }
    if (x.k === 'rtq') { go('m_cert'); return; }
    if (/^duel/.test(x.k) && window.FBTQDuel) return FBTQDuel.act(x);
    if (x.k === 'scen') { go('prac'); return; }
    if (x.k === 'doc') { libSel = 0; LO['0-d'] = true; go('lib'); return; }
    if (x.k === 'vid') { var m = String(x.key).split('-'); libSel = +m[0] || 0; LO[x.key] = true; go('lib'); return; }
    go('notice');
  }
  window.FBTQNotice = {
    toggle: async function () {
      var p = document.querySelector('.nb-p'), b = document.querySelector('.nb-btn'); if (!p) return;
      if (OPEN) return FBTQNotice.close();
      OPEN = true; p.hidden = false; b.setAttribute('aria-expanded', 'true');
      p.innerHTML = '<div class="nb-e">Đang tải…</div>';
      await loadNotices(); paintPanel(); markRead();
    },
    refresh: function () { refreshBell(); },
    close: function () { OPEN = false; var p = document.querySelector('.nb-p'), b = document.querySelector('.nb-btn'); if (p) p.hidden = true; if (b) b.setAttribute('aria-expanded', 'false'); },
    act: function (n) { var x = CUR[n]; FBTQNotice.close(); act(x); },
    send: async function () {
      var title = val('nt-title'), body = ((document.getElementById('nt-body') || {}).value || '').trim(), b = document.getElementById('nt-send');
      if (!title || !body) return toast('Hãy nhập tiêu đề và nội dung thông báo.', 'bad');
      b.disabled = true;
      try {
        var d = { title: title.slice(0, 120), body: body.slice(0, 2000), t: Date.now(), by: (cl.prof && cl.prof.email) || '', byName: st.name, to: 'all' };
        var ref = fdb.collection('notices').doc(); await ref.set(d); NT.push(Object.assign({ id: ref.id }, d));
        toast('Đã gửi thông báo tới toàn bộ nhân viên.', 'ok'); R.m_notice();
      } catch (e) { toast(perm(e) ? 'Không có quyền gửi. Hãy cập nhật Firestore Rules theo file mới nhất (có phần thông báo).' : 'Không gửi được: ' + ((e && e.message) || 'lỗi mạng'), 'bad'); b.disabled = false; }
    },
    del: async function (id) {
      var ok = window.fbtqAsk ? await fbtqAsk('Thông báo sẽ bị gỡ khỏi chuông của tất cả nhân viên.', { title: 'Xóa thông báo?', ok: 'Xóa', danger: 1 }) : confirm('Xóa thông báo?');
      if (!ok) return;
      try { await fdb.collection('notices').doc(id).delete(); NT = NT.filter(function (n) { return n.id !== id; }); toast('Đã xóa thông báo.', 'ok'); R.m_notice(); }
      catch (e) { toast(perm(e) ? 'Không có quyền xóa. Hãy cập nhật Firestore Rules.' : 'Không xóa được.', 'bad'); }
    }
  };

  // Trang tất cả thông báo (mọi người)
  R.notice = async function () {
    $('#v').innerHTML = hd('Thông báo') + '<div class="card" aria-busy="true"><span class="skel"></span><span class="skel"></span></div>';
    await loadNotices(); if (page !== 'notice') return;
    CUR = items(); var n0 = NREAD; markRead(); PREV = n0;
    $('#v').innerHTML = hd('Thông báo') + '<section class="bx">' + (CUR.length ? '<ul class="nb-l nb-page">' + CUR.map(function (x, n) { return itemHTML(x, n, 1); }).join('') + '</ul>' : '<div class="dash-empty"><b>Chưa có thông báo nào</b><p>Thông báo từ Quản lý và cập nhật về bài học, tình huống mới sẽ hiện ở đây.</p></div>') + '</section>';
  };
  // Trang soạn thông báo (Quản lý)
  if (typeof MN !== 'undefined' && !MN.some(function (x) { return x[0] === 'm_notice'; })) {
    var at = MN.findIndex(function (x) { return x[0] === 'm_roles'; }); MN.splice(at < 0 ? MN.length : at, 0, ['m_notice', 'Thông báo']);
  }
  if (typeof NI !== 'undefined') { NI.m_notice = 'check'; NI.notice = 'check'; }
  R.m_notice = async function () {
    if (!isLead()) { go('home'); return; }
    await loadNotices(); if (page !== 'm_notice') return;
    var L = NT.slice().sort(function (a, b) { return (b.t || 0) - (a.t || 0); });
    $('#v').innerHTML = hd('Thông báo') +
      '<section class="bx"><h3>Gửi thông báo tới toàn bộ nhân viên</h3><label class="ac-f"><span>Tiêu đề</span><input class="nm" id="nt-title" maxlength="120" placeholder="Ví dụ: Lịch kiểm tra kỹ năng quý IV"></label>' +
      '<label class="ac-f"><span>Nội dung</span><textarea id="nt-body" rows="5" maxlength="2000" placeholder="Nội dung thông báo…"></textarea></label><div class="ac"><button class="btn" id="nt-send" onclick="FBTQNotice.send()">Gửi thông báo</button></div></section>' +
      '<section class="bx"><h3>Đã gửi (' + L.length + ')</h3>' + (L.length ? L.map(function (n) { return '<div class="sc"><div><b>' + E(n.title) + '</b><small>' + ago(n.t) + ' · ' + E(n.byName || '') + '</small><p class="nt-b">' + E(n.body) + '</p></div><button class="btn danger-g sm" onclick="FBTQNotice.del(\'' + E(n.id) + '\')">Xóa</button></div>'; }).join('') : '<p class="mu">Chưa gửi thông báo nào.</p>') + '</section>';
  };

  // Nạp thông báo khi đăng nhập (cùng lúc với video bài học)
  if (typeof loadVD === 'function') {
    var _lv = loadVD;
    loadVD = async function () { await _lv.apply(this, arguments); await loadNotices(); setTimeout(paintBadge, 0); };
  }
  // Cập nhật số chưa đọc mỗi 5 phút
  setInterval(function () { if (cl && cl.uid && !OPEN) loadNotices().then(paintBadge); }, 5 * 60 * 1000);
})();
