/* =====================================================================
   FBTQ Sales Coach — Thư viện "Câu hay của đội"
   - Buổi luyện AI chấm ≥ 85 điểm, không cờ lỗi: AI chọn 1–2 câu xử lý từ chối
     hay nhất của nhân viên, app bỏ thông tin cá nhân rồi gửi vào danh sách chờ duyệt.
     Câu AI đưa ra phải khớp với câu nhân viên đã nói thật, nếu không sẽ bị bỏ.
   - Leader sửa/duyệt/từ chối. Câu đã duyệt vào thư viện, nhân viên bình chọn 👍.
   - Câu được từ MINV phiếu (tối đa TOPN câu nhiều phiếu nhất) thành "câu mẫu":
     AI chấm điểm dùng khi viết gợi ý sửa câu.
   Rollback: xoá khối <script id="fbtq-phrases-js"> và <style id="fbtq-phrases-css">.
   Dữ liệu: collection "phrases" (xem firestore.rules).
   ===================================================================== */
(function () {
  'use strict';
  if (typeof R === 'undefined' || typeof finish !== 'function' || typeof show !== 'function') return;
  var E = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var toast = function (m, t) { if (window.fbtqToast) fbtqToast(m, { type: t }); else alert(m); };
  var ask = function (m, o) { return window.fbtqAsk ? fbtqAsk(m, o) : Promise.resolve(confirm(m)); };
  var perm = function (e) { return /permission/i.test((e && (e.code || e.message)) || ''); };
  var MIN_SCORE = 85, MINV = 3, TOPN = 10, MAXLEN = 400;
  var TAGS = ['Giá', 'Hiệu quả', 'Hỏi người nhà', 'Suy nghĩ thêm', 'Tin tưởng', 'Khác'];

  /* ---------- 1. Dữ liệu ---------- */
  var PH = [], loadedFor = null, loadedAt = 0, loadErr = null;
  async function load(force) {
    if (!fdb || !cl.uid) return PH;
    var key = cl.uid + '|' + (isLead() ? 'L' : 'S');
    if (!force && loadedFor === key && Date.now() - loadedAt < 120000) return PH;
    try {
      var L;
      if (isLead()) L = (await fdb.collection('phrases').get()).docs;
      else {
        var a = await fdb.collection('phrases').where('status', '==', 'ok').get(), b = await fdb.collection('phrases').where('uid', '==', cl.uid).get();
        var seen = {}; L = a.docs.concat(b.docs).filter(function (d) { if (seen[d.id]) return false; seen[d.id] = 1; return true; });
      }
      PH = L.map(function (d) { var x = Object.assign({ id: d.id }, d.data()); x.v = x.v || {}; return x; });
      loadedFor = key; loadedAt = Date.now(); loadErr = null;
    } catch (e) { loadErr = e; if (window.console) console.warn('[FBTQ] Câu hay: chưa đọc được', e); }
    return PH;
  }
  var votes = function (x) { return Object.keys(x.v || {}).filter(function (k) { return x.v[k] === true; }).length; };
  var approved = function () { return PH.filter(function (x) { return x.status === 'ok'; }); };
  function models() {
    return approved().filter(function (x) { return votes(x) >= MINV; })
      .sort(function (a, b) { return votes(b) - votes(a) || (b.apAt || b.t || 0) - (a.apAt || a.t || 0); }).slice(0, TOPN);
  }
  var isModel = function (x) { return models().some(function (m) { return m.id === x.id; }); };

  /* ---------- 2. Bỏ thông tin cá nhân + kiểm tra câu có thật ---------- */
  function names() {
    var out = [];
    try { var pf = window.FBTQ_AIKB && FBTQ_AIKB.profile ? (typeof FBTQ_AIKB.profile === 'function' ? FBTQ_AIKB.profile() : FBTQ_AIKB.profile) : null; if (pf && pf.n) out.push(String(pf.n).replace(/^(anh|chị|cô|chú|bác|em)\s+/i, '')); } catch (e) {}
    var sn = String(st.name || '').trim().split(/\s+/); if (sn.length && sn[0]) out.push(sn[sn.length - 1]);
    return out.filter(function (n) { return n && n.length >= 2; });
  }
  function scrub(t) {
    t = String(t || '').replace(/\s+/g, ' ').trim();
    t = t.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]');
    t = t.replace(/(\+?84|0)([\s.-]?\d){8,10}/g, '[số điện thoại]');
    t = t.replace(/\b\d{6,}\b/g, '[số]');
    names().forEach(function (n) {
      var re = new RegExp('(^|[\\s,.;:!?“"(])((?:anh|chị|cô|chú|bác|em)\\s+)?' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=$|[\\s,.;:!?”")])', 'gi');
      t = t.replace(re, function (m, a, p) { return a + (p ? p.trim() : 'anh/chị'); });
    });
    return t.replace(/\s+([,.!?])/g, '$1').trim();
  }
  var words = function (t) { return String(t || '').toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean); };
  function realLine(cand, lines) {
    var w = words(cand); if (w.length < 4) return false;
    return lines.some(function (l) { var s = {}; words(scrub(l)).forEach(function (x) { s[x] = 1; }); var hit = w.filter(function (x) { return s[x]; }).length; return hit / w.length >= 0.75; });
  }
  var BAD = /(chắc chắn|cam kết|đảm bảo|100\s*%|khỏi hẳn|khỏi bệnh|chữa khỏi|chắc có thai|nói xấu|bên kia lừa)/i;

  /* ---------- 3. AI chọn câu hay sau buổi ≥ 85 điểm ---------- */
  function exPrompt(h, tr) {
    return 'Bạn là trưởng nhóm đào tạo Telesale của nhà thuốc nam gia truyền (hỗ trợ hiếm muộn).\n' +
      'Dưới đây là hội thoại luyện tập đã đạt ' + h.total + '/100 điểm, tình huống: ' + (h.sn || '') + '.\n' +
      'Hãy chọn TỐI ĐA 2 câu do NHÂN VIÊN nói hay nhất khi xử lý băn khoăn hoặc từ chối của khách (chê giá, sợ không hiệu quả, cần hỏi chồng/người nhà, muốn suy nghĩ thêm, chưa tin tưởng...).\n' +
      'Chỉ chọn câu thật sự tốt và đúng tuân thủ: không cam kết khỏi bệnh/có thai/hiệu quả 100%, không chẩn đoán, không gây áp lực, không nói xấu nơi khác.\n' +
      'Giữ nguyên lời và cách nói của nhân viên (chỉ được sửa lỗi chính tả nhỏ). BỎ mọi thông tin cá nhân: tên người (thay bằng "anh/chị"), số điện thoại, địa chỉ, tuổi, ngày tháng cụ thể, tên bệnh viện/phòng khám.\n' +
      'Nếu không có câu nào đủ hay thì trả mảng rỗng.\n' +
      'Trả về DUY NHẤT JSON: {"items":[{"text":"câu của nhân viên","ctx":"khách đang băn khoăn điều gì, tối đa 10 từ","tag":"một trong: ' + TAGS.join(' | ') + '"}]}\n\nHội thoại:\n' + tr;
  }
  function parse(text) {
    var t = String(text || '').replace(/```json|```/g, ''), a = t.indexOf('{'), z = t.lastIndexOf('}');
    if (a < 0 || z <= a) return [];
    try { var j = JSON.parse(t.slice(a, z + 1)); return Array.isArray(j.items) ? j.items : []; } catch (e) { return []; }
  }
  var unpack = function (chat) { return (window.FBTQ_packChat ? FBTQ_packChat(chat) : chat) || []; };
  async function extract(h) {
    var chat = unpack(h.chat), lines = chat.filter(function (m) { return m[0] === 's'; }).map(function (m) { return m[1]; });
    if (!lines.length || !cl.sample) return [];
    var tr = chat.map(function (m) { return (m[0] === 's' ? 'Nhân viên: ' : 'Khách: ') + m[1]; }).join('\n');
    var items = [];
    try { var r = await cl.sample(exPrompt(h, tr), { cache: false, modelTier: 'default' }); items = parse(r && r.text); } catch (e) { return []; }
    var out = [], seen = {};
    items.slice(0, 3).forEach(function (x) {
      if (!x || out.length >= 2) return;
      var text = scrub(x.text).slice(0, MAXLEN), key = words(text).join(' ');
      if (text.length < 15 || seen[key] || BAD.test(text) || !realLine(text, lines)) return;
      seen[key] = 1;
      out.push({ text: text, ctx: scrub(x.ctx).slice(0, 120), tag: TAGS.indexOf(x.tag) >= 0 ? x.tag : 'Khác' });
    });
    var saved = [];
    for (var i = 0; i < out.length; i++) {
      var d = { text: out[i].text, ctx: out[i].ctx, tag: out[i].tag, s: h.s, sn: h.sn || '', uid: cl.uid, by: st.name, score: h.total, t: Date.now(), hs: h.t || 0, status: 'pending', v: {} };
      try { var ref = fdb.collection('phrases').doc(); await ref.set(d); var y = Object.assign({ id: ref.id }, d); PH.push(y); saved.push(y); }
      catch (e) { if (window.console) console.warn('[FBTQ] Câu hay: không lưu được', e); if (perm(e)) { h.phErr = 'rules'; } }
    }
    return saved;
  }
  var _finish = finish;
  finish = async function () {
    var before = st.hist[0], r = await _finish.apply(this, arguments), h = st.hist[0];
    if (!h || h === before || !h.ai || h.total < MIN_SCORE || (h.flags && h.flags.length) || !fdb || !cl.uid) return r;
    h.phWait = 1; note(h);
    extract(h).then(function (saved) { h.phWait = 0; h.phN = saved.length; note(h); refreshBell(); });
    return r;
  };
  function noteHTML(h) {
    if (h.phWait) return '<div class="ph-note wait">🌟 Buổi luyện đạt từ ' + MIN_SCORE + ' điểm. AI đang chọn câu xử lý từ chối hay nhất của bạn…</div>';
    if (h.phErr === 'rules') return '<div class="ph-note no">Chưa gửi được câu hay vì Firestore Rules chưa cập nhật. Hãy báo Quản lý.</div>';
    if (h.phN) return '<div class="ph-note yes">🌟 AI đã chọn <b>' + h.phN + ' câu</b> hay của bạn và gửi Leader duyệt. Được duyệt, câu sẽ vào thư viện <a role="button" tabindex="0" onclick="go(\'phr\')">Câu hay của đội</a>.</div>';
    if (h.phN === 0) return '<div class="ph-note">Buổi luyện đạt từ ' + MIN_SCORE + ' điểm nhưng AI chưa thấy câu xử lý từ chối nào đủ nổi bật để đưa vào thư viện.</div>';
    return '';
  }
  function note(h) {
    if (typeof page === 'undefined' || st.hist[0] !== h) return;
    var card = document.querySelector('#v .card'); if (!card || !/Phiếu kết quả/.test(($('#v') || {}).textContent || '')) return;
    var old = card.querySelector('.ph-note'), html = noteHTML(h); if (!html) return;
    if (old) old.outerHTML = html; else { var at = card.querySelector('.tr-card') || card.querySelector('.rv-box') || card.querySelector('button.btn'); if (at) at.insertAdjacentHTML('beforebegin', html); else card.insertAdjacentHTML('beforeend', html); }
  }
  var _show = show;
  show = function (i) { var r = _show.apply(this, arguments); if (i === 0 && st.hist[0]) note(st.hist[0]); return r; };

  /* ---------- 4. Câu mẫu cho AI chấm điểm (gợi ý sửa) ---------- */
  function modelBlock() {
    var M = models(); if (!M.length) return '';
    var s = '=== CÂU MẪU CỦA ĐỘI (Leader đã duyệt, được nhân viên bình chọn nhiều) ===\n', used = 0;
    M.forEach(function (x) { var line = '- [' + (x.tag || 'Khác') + '] Khách ' + (x.ctx || 'băn khoăn') + ': “' + x.text + '”\n'; if (used + line.length < 2600) { s += line; used += line.length; } });
    return s + 'Khi viết "fixes.better", nếu tình huống tương tự thì ưu tiên dùng hoặc điều chỉnh từ các câu mẫu của đội ở trên. Quy định Tuân thủ vẫn được ưu tiên cao nhất.\n\n';
  }
  window.FBTQ_phrModelBlock = modelBlock;
  if (typeof mkSample === 'function') {
    var _mk = mkSample;
    mkSample = function () {
      var f = _mk.apply(this, arguments), fj = f.json;
      f.json = function (p, o) {
        p = String(p);
        var b = p.indexOf('=== NHIỆM VỤ CHẤM ĐIỂM ===') >= 0 ? modelBlock() : '';
        return fj(b ? p.replace('=== NHIỆM VỤ CHẤM ĐIỂM ===', b + '=== NHIỆM VỤ CHẤM ĐIỂM ===') : p, o);
      };
      return f;
    };
  }
  var _start = start;
  start = function () { var r = _start.apply(this, arguments); load(false); return r; };

  /* ---------- 5. Bình chọn ---------- */
  async function vote(id) {
    var x = PH.filter(function (y) { return y.id === id; })[0]; if (!x || x.uid === cl.uid || x.status !== 'ok') return;
    var on = !(x.v && x.v[cl.uid] === true), FV = window.firebase && firebase.firestore && firebase.firestore.FieldValue;
    var prev = Object.assign({}, x.v); if (on) x.v[cl.uid] = true; else delete x.v[cl.uid];
    paint();
    try {
      var u = {}; if (FV && FV.delete) { u['v.' + cl.uid] = on ? true : FV.delete(); } else u.v = Object.assign({}, x.v);
      await fdb.doc('phrases/' + id).update(u);
    } catch (e) { x.v = prev; paint(); toast(perm(e) ? 'Không có quyền bình chọn. Hãy báo Quản lý cập nhật Firestore Rules.' : 'Chưa bình chọn được, hãy thử lại.', 'bad'); }
  }

  /* ---------- 6. Trang thư viện cho nhân viên ---------- */
  var F = { tag: '', sort: 'top', tab: 'pending' };
  if (typeof nav !== 'undefined' && !nav.some(function (x) { return x[0] === 'phr'; })) { var at = nav.findIndex(function (x) { return x[0] === 'prac'; }); nav.splice(at < 0 ? nav.length : at + 1, 0, ['phr', 'Câu hay của đội']); }
  if (typeof MN !== 'undefined' && !MN.some(function (x) { return x[0] === 'm_phr'; })) { var at2 = MN.findIndex(function (x) { return x[0] === 'm_cert'; }); MN.splice(at2 < 0 ? MN.length : at2 + 1, 0, ['m_phr', 'Câu hay của đội']); }
  if (typeof NI !== 'undefined') { NI.phr = 'book'; NI.m_phr = 'book'; }
  var av = function (n) { return window.FBTQ_av ? FBTQ_av(n, '', 'sm') : ''; };
  function card(x, mine) {
    var n = votes(x), on = x.v && x.v[cl.uid] === true, own = x.uid === cl.uid, md = isModel(x);
    return '<article class="ph-c' + (md ? ' md' : '') + '"><div class="ph-top"><span class="ph-tag">' + E(x.tag || 'Khác') + '</span>' + (md ? '<span class="ph-md" title="AI dùng câu này làm mẫu khi gợi ý sửa câu">⭐ Câu mẫu AI</span>' : '') + '</div>' +
      '<blockquote class="ph-q">“' + E(x.text) + '”</blockquote>' + (x.ctx ? '<p class="ph-ctx">Khi khách ' + E(x.ctx) + '</p>' : '') +
      '<div class="ph-ft"><span class="ph-by">' + av(x.by) + E(x.by || 'Nhân viên') + '<small>' + E(x.sn || '') + (x.score ? ' · ' + x.score + ' điểm' : '') + '</small></span>' +
      (mine ? '' : own ? '<span class="ph-own">👍 ' + n + ' · câu của bạn</span>' : '<button class="ph-vote' + (on ? ' on' : '') + '" aria-pressed="' + on + '" onclick="FBTQPhr.vote(\'' + E(x.id) + '\')">👍 <b>' + n + '</b><span>' + (on ? 'Đã bình chọn' : 'Bình chọn') + '</span></button>') + '</div></article>';
  }
  function libHTML() {
    var A = approved().filter(function (x) { return !F.tag || x.tag === F.tag; });
    A.sort(F.sort === 'new' ? function (a, b) { return (b.apAt || b.t || 0) - (a.apAt || a.t || 0); } : function (a, b) { return votes(b) - votes(a) || (b.apAt || 0) - (a.apAt || 0); });
    var tags = TAGS.filter(function (t) { return approved().some(function (x) { return x.tag === t; }); });
    var mine = PH.filter(function (x) { return x.uid === cl.uid && x.status !== 'ok'; }).sort(function (a, b) { return b.t - a.t; });
    return '<p class="sub" style="margin:-6px 0 14px">Câu xử lý từ chối hay từ chính các buổi luyện đạt từ ' + MIN_SCORE + ' điểm của đội, đã được Leader duyệt. Bình chọn 👍 câu bạn thấy hiệu quả: câu có từ ' + MINV + ' phiếu (tối đa ' + TOPN + ' câu nhiều phiếu nhất) thành <b>⭐ Câu mẫu AI</b>, được AI dùng khi gợi ý sửa câu cho cả đội.</p>' +
      (loadErr ? '<div class="ph-note no">' + (perm(loadErr) ? 'Chưa đọc được thư viện vì Firestore Rules chưa cập nhật. Hãy báo Quản lý.' : 'Chưa tải được thư viện, hãy thử lại.') + '</div>' : '') +
      '<section class="bx"><div class="ph-bar"><div class="ph-chips" role="group" aria-label="Lọc theo loại băn khoăn"><button class="' + (!F.tag ? 'on' : '') + '" onclick="FBTQPhr.tag(\'\')">Tất cả (' + approved().length + ')</button>' +
      tags.map(function (t) { return '<button class="' + (F.tag === t ? 'on' : '') + '" onclick="FBTQPhr.tag(\'' + E(t) + '\')">' + E(t) + '</button>'; }).join('') + '</div>' +
      '<label class="ph-sort">Sắp xếp <select onchange="FBTQPhr.sort(this.value)"><option value="top"' + (F.sort === 'top' ? ' selected' : '') + '>Nhiều phiếu nhất</option><option value="new"' + (F.sort === 'new' ? ' selected' : '') + '>Mới nhất</option></select></label></div>' +
      (A.length ? '<div class="ph-grid">' + A.map(function (x) { return card(x); }).join('') + '</div>' : '<div class="dash-empty"><b>Chưa có câu hay nào' + (F.tag ? ' trong mục này' : '') + '</b><p>Khi bạn hoặc đồng đội luyện đạt từ ' + MIN_SCORE + ' điểm, AI sẽ chọn câu xử lý từ chối tốt nhất để Leader duyệt vào đây.</p></div>') + '</section>' +
      (mine.length ? '<section class="bx"><h3>Câu của tôi đang chờ / chưa được duyệt</h3>' + mine.map(function (x) { return '<div class="ph-mine"><span class="st ' + (x.status === 'rej' ? 'bad' : 'warn') + '">' + (x.status === 'rej' ? 'Chưa được duyệt' : 'Chờ Leader duyệt') + '</span><span>“' + E(x.text) + '”</span></div>'; }).join('') + '</section>' : '');
  }
  function paint() {
    if (page === 'phr') $('#v').innerHTML = hd('Câu hay của đội') + libHTML();
    else if (page === 'm_phr') $('#v').innerHTML = hd('Câu hay của đội') + adminHTML();
  }
  R.phr = async function () {
    $('#v').innerHTML = hd('Câu hay của đội') + '<div class="card" aria-busy="true"><span class="skel"></span><span class="skel"></span></div>';
    await load(true); if (page !== 'phr') return; paint();
  };

  /* ---------- 7. Trang duyệt cho Leader ---------- */
  function adminHTML() {
    var P = PH.filter(function (x) { return x.status === 'pending'; }).sort(function (a, b) { return b.t - a.t; });
    var A = approved().sort(function (a, b) { return votes(b) - votes(a); }), X = PH.filter(function (x) { return x.status === 'rej'; }).sort(function (a, b) { return b.t - a.t; });
    var tab = function (k, l, n) { return '<button role="tab" aria-selected="' + (F.tab === k) + '" class="' + (F.tab === k ? 'on' : '') + '" onclick="FBTQPhr.tab(\'' + k + '\')">' + l + ' <b>' + n + '</b></button>'; };
    var body;
    if (F.tab === 'pending') body = P.length ? P.map(function (x) {
      return '<article class="ph-rv"><div class="ph-rv-h">' + av(x.by) + '<b>' + E(x.by) + '</b><small>' + E(x.sn || '') + ' · ' + x.score + ' điểm · ' + new Date(x.t).toLocaleDateString('vi-VN') + '</small></div>' +
        '<label class="ac-f"><span>Câu nói (sửa nếu còn thông tin cá nhân hoặc lỗi chính tả)</span><textarea id="ph-t-' + E(x.id) + '" rows="3" maxlength="' + MAXLEN + '">' + E(x.text) + '</textarea></label>' +
        '<div class="ph-rv-g"><label class="ac-f"><span>Khách đang băn khoăn</span><input class="nm" id="ph-c-' + E(x.id) + '" maxlength="120" value="' + E(x.ctx || '') + '"></label>' +
        '<label class="ac-f"><span>Loại</span><select id="ph-g-' + E(x.id) + '">' + TAGS.map(function (t) { return '<option' + (t === x.tag ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></label></div>' +
        '<div class="ac"><button class="btn sm" onclick="FBTQPhr.approve(\'' + E(x.id) + '\')">✓ Duyệt vào thư viện</button><button class="btn g sm" onclick="FBTQPhr.reject(\'' + E(x.id) + '\')">Từ chối</button>' +
        (window.FBTQReview && x.hs ? '<button class="btn g sm" onclick="FBTQPhr.sess(\'' + E(x.uid) + '\',' + (+x.hs) + ')">Xem buổi luyện</button>' : '') + '</div></article>';
    }).join('') : '<div class="dash-empty"><b>Không có câu nào chờ duyệt</b><p>Câu mới sẽ xuất hiện khi nhân viên luyện đạt từ ' + MIN_SCORE + ' điểm và AI chọn được câu xử lý từ chối hay.</p></div>';
    else if (F.tab === 'ok') body = A.length ? '<div class="tbw"><table class="tb dt ph-tb"><thead><tr><th>Câu nói</th><th>Người nói</th><th>Phiếu</th><th></th></tr></thead><tbody>' + A.map(function (x) {
      return '<tr><td class="wr"><span class="ph-tag">' + E(x.tag) + '</span> ' + (isModel(x) ? '<span class="ph-md">⭐ Câu mẫu AI</span>' : '') + '<div>“' + E(x.text) + '”</div>' + (x.ctx ? '<small class="mu">Khi khách ' + E(x.ctx) + '</small>' : '') + '</td><td class="wr">' + E(x.by) + '</td><td class="num"><b>' + votes(x) + '</b></td><td class="ph-act"><button class="btn g sm" onclick="FBTQPhr.reject(\'' + E(x.id) + '\')">Gỡ khỏi thư viện</button></td></tr>';
    }).join('') + '</tbody></table></div>' : '<div class="dash-empty"><b>Thư viện chưa có câu nào</b><p>Duyệt câu ở tab “Chờ duyệt” để đưa vào thư viện.</p></div>';
    else body = X.length ? X.map(function (x) { return '<div class="ph-mine"><span>“' + E(x.text) + '”<small class="mu"> · ' + E(x.by) + '</small></span><span class="ph-act"><button class="btn g sm" onclick="FBTQPhr.restore(\'' + E(x.id) + '\')">Xét duyệt lại</button><button class="btn danger-g sm" onclick="FBTQPhr.del(\'' + E(x.id) + '\')">Xóa</button></span></div>'; }).join('') : '<p class="mu">Không có câu nào bị từ chối.</p>';
    return '<p class="sub" style="margin:-6px 0 14px">AI tự chọn 1–2 câu xử lý từ chối hay nhất từ buổi luyện đạt từ ' + MIN_SCORE + ' điểm (không cờ lỗi) và bỏ thông tin cá nhân. Leader kiểm tra, sửa nếu cần rồi duyệt. Câu có từ ' + MINV + ' phiếu bình chọn (tối đa ' + TOPN + ' câu) thành câu mẫu AI dùng khi gợi ý sửa.</p>' +
      (loadErr ? '<div class="ph-note no">' + (perm(loadErr) ? 'Chưa đọc được dữ liệu vì Firestore Rules chưa cập nhật (cần phần “phrases”).' : 'Chưa tải được dữ liệu, hãy thử lại.') + '</div>' : '') +
      '<section class="bx"><div class="ph-tabs" role="tablist">' + tab('pending', 'Chờ duyệt', P.length) + tab('ok', 'Trong thư viện', A.length) + tab('rej', 'Đã từ chối', X.length) + '</div>' + body + '</section>' +
      (models().length ? '<section class="bx"><h3>⭐ Câu mẫu AI đang dùng (' + models().length + ')</h3><p class="mu">AI chấm điểm nhận các câu này khi viết gợi ý “Câu cần sửa”.</p>' + models().map(function (x) { return '<div class="tip">“' + E(x.text) + '” <small class="mu">· ' + votes(x) + ' phiếu</small></div>'; }).join('') + '</section>' : '');
  }
  R.m_phr = async function () {
    if (!isLead()) { go('home'); return; }
    $('#v').innerHTML = hd('Câu hay của đội') + '<div class="card" aria-busy="true"><span class="skel"></span><span class="skel"></span></div>';
    await load(true); if (page !== 'm_phr') return; paint();
  };
  async function setStatus(id, patch, msg) {
    var x = PH.filter(function (y) { return y.id === id; })[0]; if (!x) return;
    try { await fdb.doc('phrases/' + id).update(patch); Object.assign(x, patch); toast(msg, 'ok'); paint(); refreshBell(); }
    catch (e) { toast(perm(e) ? 'Không có quyền. Hãy cập nhật Firestore Rules theo file mới nhất (có phần “phrases”).' : 'Không lưu được, hãy thử lại.', 'bad'); }
  }
  var val = function (id) { var e = document.getElementById(id); return e ? String(e.value || '').replace(/\s+/g, ' ').trim() : ''; };

  /* ---------- 8. Thông báo ---------- */
  function items() {
    var L = [];
    if (isLead()) {
      var P = PH.filter(function (x) { return x.status === 'pending'; });
      if (P.length) L.push({ k: 'phrq', t: Math.max.apply(null, P.map(function (x) { return x.t || 0; })), ic: '🌟', title: P.length + ' câu hay chờ duyệt', body: '“' + P[0].text.slice(0, 90) + '”' });
    }
    PH.forEach(function (x) { if (x.uid === cl.uid && x.status === 'ok' && x.apAt) L.push({ k: 'phr', t: x.apAt, ic: '🌟', title: 'Câu hay của bạn đã vào thư viện', body: '“' + x.text.slice(0, 90) + '”', by: x.apBy }); });
    return L;
  }
  function refreshBell() { var c = document.querySelector('.nb-c'); if (c && window.FBTQNotice && FBTQNotice.refresh) FBTQNotice.refresh(); }

  window.FBTQPhr = {
    load: load, items: items, models: models, vote: vote,
    tag: function (t) { F.tag = t; paint(); }, sort: function (s) { F.sort = s; paint(); }, tab: function (t) { F.tab = t; paint(); },
    approve: function (id) {
      var t = val('ph-t-' + id); if (t.length < 10) return toast('Câu nói quá ngắn.', 'bad');
      if (BAD.test(t) && !confirm('Câu có từ ngữ cam kết/khẳng định (ví dụ "chắc chắn", "100%"). Vẫn duyệt?')) return;
      setStatus(id, { text: t.slice(0, MAXLEN), ctx: val('ph-c-' + id).slice(0, 120), tag: TAGS.indexOf(val('ph-g-' + id)) >= 0 ? val('ph-g-' + id) : 'Khác', status: 'ok', apAt: Date.now(), apBy: st.name }, 'Đã duyệt câu vào thư viện Câu hay của đội.');
    },
    reject: async function (id) {
      var x = PH.filter(function (y) { return y.id === id; })[0]; if (!x) return;
      if (x.status === 'ok' && !(await ask('Câu sẽ bị gỡ khỏi thư viện và không còn là câu mẫu cho AI.', { title: 'Gỡ câu này?', ok: 'Gỡ' }))) return;
      setStatus(id, { status: 'rej' }, x.status === 'ok' ? 'Đã gỡ câu khỏi thư viện.' : 'Đã từ chối câu.');
    },
    restore: function (id) { setStatus(id, { status: 'pending' }, 'Đã chuyển câu về Chờ duyệt.'); },
    del: async function (id) {
      if (!(await ask('Câu sẽ bị xóa hẳn và không khôi phục được.', { title: 'Xóa câu này?', ok: 'Xóa', danger: 1 }))) return;
      try { await fdb.collection('phrases').doc(id).delete(); PH = PH.filter(function (x) { return x.id !== id; }); toast('Đã xóa câu.', 'ok'); paint(); }
      catch (e) { toast(perm(e) ? 'Không có quyền xóa. Hãy cập nhật Firestore Rules.' : 'Không xóa được.', 'bad'); }
    },
    sess: async function (uid, hs) {
      var t = (typeof TM !== 'undefined' && TM) ? TM : await loadTeam(); var r = t.filter(function (x) { return x.id === uid; })[0];
      var i = r ? (r.hist || []).findIndex(function (h) { return h.t === hs; }) : -1;
      FBTQReview.go(uid, i >= 0 ? i : null);
    },
    _scrub: scrub, _real: realLine
  };
})();
