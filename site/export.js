/* =====================================================================
   FBTQ Sales Coach — Xuất dữ liệu thử nghiệm (ẩn danh) từ dữ liệu đang có trên app
   Chỉ Quản lý. Đọc Firestore bằng quyền Quản lý sẵn có (không ghi gì), ẩn danh hóa rồi tải về 1 file JSON
   cùng định dạng gói "05 - Dữ liệu thử nghiệm" (nạp bằng: node tools/seed.mjs --from <file> ...).
   Ẩn danh: tên → "Nhân viên 01"/"Quản lý 01", email → test.anNN@mediafbtq.com, bỏ SĐT, ngày sinh, mã NV,
   giới tính, ảnh đại diện; xóa tên nhân viên, số điện thoại, email trong mọi đoạn chữ.
   KHÔNG xuất: tài khoản đã xóa, lời mời (email người thật), phân tích cuộc gọi thật (có thể chứa thông tin khách),
   sổ tay cá nhân. Rollback: xóa <script id="fbtq-export-js">.
   ===================================================================== */
(function () {
  'use strict';
  if (typeof R === 'undefined' || typeof R.set !== 'function') return;
  var E = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var toast = function (m, t) { if (window.fbtqToast) fbtqToast(m, { type: t }); else alert(m); };
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var esc = function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };

  function makeAnon(users) {
    var map = {}, nM = 0, nS = 0, words = [];
    users.forEach(function (u) {
      var lead = u.role === 'Quản lý', k = lead ? ++nM : ++nS;
      map[u.id] = { uid: (lead ? 'a_ql' : 'a_nv') + pad(k), name: (lead ? 'Quản lý ' : 'Nhân viên ') + pad(k), email: 'test.an' + (lead ? 'ql' : 'nv') + pad(k) + '@mediafbtq.com', role: lead ? 'Quản lý' : 'Nhân viên', em: String(u.email || '').toLowerCase(), real: String(u.name || '').trim() };
    });
    Object.keys(map).forEach(function (id) {
      var a = map[id], parts = a.real.split(/\s+/).filter(Boolean);
      if (a.real) words.push([a.real, a.name]);
      if (parts.length > 1) words.push([parts.slice(-2).join(' '), a.name]);
      if (parts.length && parts[parts.length - 1].length >= 2) words.push([parts[parts.length - 1], a.name]);
    });
    words.sort(function (x, y) { return y[0].length - x[0].length; });
    var byEmail = {}; Object.keys(map).forEach(function (id) { if (map[id].em) byEmail[map[id].em] = map[id]; });
    var text = function (s) {
      s = String(s == null ? '' : s);
      s = s.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, function (m) { var a = byEmail[m.toLowerCase()]; return a ? a.email : '[email]'; });
      s = s.replace(/(\+?84|0)([\s.-]?\d){8,10}/g, '[số điện thoại]');
      words.forEach(function (w) { s = s.replace(new RegExp('(^|[^\\p{L}])' + esc(w[0]) + '(?=$|[^\\p{L}])', 'gu'), function (m, a) { return a + w[1]; }); });
      return s;
    };
    var uid = function (id) { return map[id] ? map[id].uid : null; };
    var name = function (id, fallback) { return map[id] ? map[id].name : (fallback ? text(fallback) : ''); };
    var email = function (em) { var a = byEmail[String(em || '').toLowerCase()]; return a ? a.email : ''; };
    var nameText = function (n) { var t = text(n); return t === n && n ? 'Người dùng' : t; };
    return { map: map, text: text, uid: uid, name: name, email: email, nameText: nameText };
  }

  async function collect(withCalls) {
    var get = async function (c) { return (await fdb.collection(c).get()).docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }); };
    var users = (await get('users')).filter(function (u) { return !u.disabled; });
    var A = makeAnon(users), T = A.text, out = { users: {}, results: {}, leaderboard: {}, cert_cfg: {}, phrases: {}, duels: {}, duel_plays: {}, notices: {}, kb: {}, notes: {}, invites: {} };
    var keepU = ['dept', 'title', 'branch', 'start', 'createdAt'];
    users.forEach(function (u) {
      var a = A.map[u.id], d = { name: a.name, email: a.email, role: a.role };
      keepU.forEach(function (k) { if (u[k] != null && u[k] !== '') d[k] = u[k]; });
      d.code = 'AN-' + a.uid.slice(2).toUpperCase();
      if (u.crate) d.crate = { v: u.crate.v, at: u.crate.at, by: A.nameText(u.crate.by) };
      if (u.cert) { d.cert = JSON.parse(JSON.stringify(u.cert)); if (d.cert.by) d.cert.by = A.email(d.cert.by) || ''; if (d.cert.byName) d.cert.byName = A.nameText(d.cert.byName); }
      if (u.ra) { d.ra = Object.assign({}, u.ra, { by: A.email(u.ra.by) || '', byName: A.nameText(u.ra.byName || ''), note: T(u.ra.note || '') }); }
      if (u.raHist) d.raHist = u.raHist.map(function (x) { return Object.assign({}, x, { by: A.email(x.by) || '', byName: A.nameText(x.byName || ''), doneBy: A.email(x.doneBy) || '', doneByName: A.nameText(x.doneByName || ''), note: T(x.note || '') }); });
      out.users[a.uid] = d;
    });
    var chat = function (c) { return (c || []).map(function (m) { return Array.isArray(m) ? { r: m[0], t: T(m[1]), v: m[2] ? 1 : 0 } : Object.assign({}, m, { t: T(m.t) }); }); };
    var deep = function (o) { return o == null ? o : JSON.parse(T(JSON.stringify(o))); };
    (await get('results')).forEach(function (r) {
      var u = A.uid(r.id); if (!u) return;
      out.results[u] = { name: A.name(r.id), done: r.done || {}, pass: r.pass || {}, updated: r.updated || Date.now(), calls: withCalls ? deep(r.calls || []) : [],
        hist: (r.hist || []).map(function (h) { return Object.assign({}, h, { chat: chat(h.chat), ai: deep(h.ai), tr: deep(h.tr), pf: h.pf ? T(h.pf) : null }); }) };
    });
    (await get('leaderboard')).forEach(function (l) { var u = A.uid(l.id); if (u) out.leaderboard[u] = { name: A.name(l.id), pts: l.pts || 0, count: l.count || 0, d: l.d || 0, av: '', updated: l.updated || Date.now() }; });
    (await get('cert_cfg')).forEach(function (c) { var d = Object.assign({}, c); delete d.id; if (d.by) d.by = A.email(d.by) || ''; out.cert_cfg[c.id] = d; });
    (await get('phrases')).forEach(function (p) {
      var u = A.uid(p.uid); if (!u) return; var v = {};
      Object.keys(p.v || {}).forEach(function (k) { var x = A.uid(k); if (x) v[x] = p.v[k]; });
      var d = Object.assign({}, p, { uid: u, by: A.name(p.uid), text: T(p.text), ctx: T(p.ctx || ''), v: v }); delete d.id; if (d.apBy) d.apBy = A.nameText(d.apBy);
      out.phrases[p.id] = d;
    });
    (await get('notices')).forEach(function (n) { var d = Object.assign({}, n, { title: T(n.title), body: T(n.body), by: A.email(n.by) || '', byName: A.nameText(n.byName || '') }); delete d.id; out.notices[n.id] = d; });
    (await get('kb')).forEach(function (k) { var d = Object.assign({}, k); delete d.id; if (d.by) d.by = A.email(d.by) || ''; out.kb[k.id] = d; });
    var duels = await get('duels');
    for (var i = 0; i < duels.length; i++) {
      var du = duels[i], d = Object.assign({}, du); delete d.id;
      ['from', 'to', 'by'].forEach(function (k) { if (d[k]) d[k] = A.uid(d[k]) || ''; });
      ['fromName', 'toName', 'byName'].forEach(function (k) { if (d[k]) d[k] = A.nameText(d[k]); });
      if (d.mode === 'c' && (!d.from || !d.to)) continue;
      out.duels[du.id] = d; out.duel_plays[du.id] = {};
      (await get('duels/' + du.id + '/plays')).forEach(function (p) {
        var u = A.uid(p.id); if (!u) return;
        var x = Object.assign({}, p, { uid: u, name: A.name(p.id), chat: chat(p.chat), sum: T(p.sum || ''), foulQ: T(p.foulQ || ''), nextQ: T(p.nextQ || ''), foundQ: T(p.foundQ || ''), tr: deep(p.tr) }); delete x.id;
        out.duel_plays[du.id][u] = x;
      });
    }
    out.accounts = Object.keys(A.map).map(function (id) { var a = A.map[id]; return { uid: a.uid, email: a.email, password: 'Test@12345', name: a.name, role: a.role }; });
    out.meta = { kind: 'fbtq-test-data', source: 'Xuất từ app (ẩn danh hóa)', at: new Date().toISOString(), by: 'Quản lý', counts: {
      users: out.accounts.length, sessions: Object.keys(out.results).reduce(function (s, k) { return s + out.results[k].hist.length; }, 0),
      phrases: Object.keys(out.phrases).length, duels: Object.keys(out.duels).length, notices: Object.keys(out.notices).length, kb: Object.keys(out.kb).length },
      note: 'Đã đổi tên, email; đã bỏ SĐT, ngày sinh, mã NV, giới tính, ảnh đại diện; không kèm tài khoản đã xóa, lời mời, sổ tay' + (withCalls ? '' : ', phân tích cuộc gọi thật') + '. Hãy đọc lướt trước khi chia sẻ.' };
    return out;
  }
  function download(obj) {
    var b = new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = 'fbtq-du-lieu-thu-nghiem-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  window.FBTQExport = {
    run: async function () {
      var b = document.getElementById('ex-go'), w = !!(document.getElementById('ex-calls') || {}).checked, r = document.getElementById('ex-res');
      if (b) { b.disabled = true; b.textContent = 'Đang đọc dữ liệu…'; }
      try {
        var o = await collect(w); download(o); var c = o.meta.counts;
        if (r) r.innerHTML = '<div class="ph-note yes">Đã xuất: ' + c.users + ' tài khoản, ' + c.sessions + ' buổi luyện, ' + c.phrases + ' câu hay, ' + c.duels + ' trận đấu, ' + c.notices + ' thông báo, ' + c.kb + ' mục kho kiến thức.</div>';
        toast('Đã tải file dữ liệu thử nghiệm (ẩn danh).', 'ok');
      } catch (e) {
        toast(/permission/i.test((e && (e.code || e.message)) || '') ? 'Không đủ quyền đọc dữ liệu. Cần tài khoản Quản lý và Firestore Rules mới nhất.' : 'Chưa xuất được dữ liệu, kiểm tra mạng rồi thử lại.', 'bad');
      }
      if (b) { b.disabled = false; b.textContent = '⬇ Xuất dữ liệu thử nghiệm'; }
    },
    _collect: collect, _anon: makeAnon
  };
  var _set = R.set;
  R.set = function () {
    var r = _set.apply(this, arguments);
    if (!isLead() || document.getElementById('ex-card')) return r;
    var v = document.getElementById('v'), last = v && v.lastElementChild; if (!last) return r;
    last.insertAdjacentHTML('afterend', '<section class="bx" id="ex-card"><h3>Xuất dữ liệu thử nghiệm (ẩn danh)</h3>' +
      '<p class="sub" style="margin:0 0 10px">Tải toàn bộ dữ liệu đang có trên app (buổi luyện, sát hạch, câu hay, Đấu trường, thông báo, kho kiến thức) thành 1 file để kiểm thử. Tên và email được đổi thành “Nhân viên 01…”, số điện thoại, ngày sinh, ảnh đại diện bị bỏ. App chỉ đọc, không thay đổi dữ liệu nào.</p>' +
      '<label class="tg"><input type="checkbox" id="ex-calls"> Kèm kết quả “Phân tích cuộc gọi” (có thể chứa thông tin khách thật, mặc định không kèm)</label>' +
      '<div class="ac"><button type="button" class="btn" id="ex-go" onclick="FBTQExport.run()">⬇ Xuất dữ liệu thử nghiệm</button></div><div id="ex-res"></div></section>');
    return r;
  };
})();
