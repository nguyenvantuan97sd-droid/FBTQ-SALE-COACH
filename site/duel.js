/* =====================================================================
   FBTQ Sales Coach — ĐẤU TRƯỜNG FBTQ ("Đấu cùng một khách")
   - Khách đóng băng: mỗi trận có 1 hồ sơ khách cố định (tình huống, tính cách, hoàn cảnh hai vợ chồng,
     ngân sách, lời từ chối cài sẵn, 1 nỗi lo ẩn). Ai vào đấu cũng gặp đúng khách đó; khách AI trả lời
     với độ ngẫu nhiên thấp. Khách hoàn toàn hư cấu (Điều 6.1).
   - Chế độ 1: Thách đấu 1v1 (B có 48 giờ, kết quả chỉ mở khi cả hai xong).
   - Chế độ 2: Khách của tuần (Leader tạo, bảng xếp hạng cá nhân + chi nhánh, có thể ẩn tên).
   - Luật chấm: Niềm tin cuối 40% · Chốt bước tiếp theo 25% · Khai thác nỗi lo ẩn 20% · Hiệu quả 15%.
     Luật vàng Điều 6.2: hứa chắc khỏi bệnh/chắc có thai, chẩn đoán, dọa biến chứng → xử thua ngay.
   - Phòng xem lại: đặt cạnh nhau theo 5 giai đoạn, 2 đường niềm tin + điểm rẽ nhánh, bình luận viên AI,
     "Học câu này" → sổ tay cá nhân (notes/{uid}).
   Dữ liệu: duels/{id} (khách + luật trận), duels/{id}/plays/{uid} (mỗi người 1 lượt, chỉ tự ghi phần mình),
   notes/{uid}. Rollback: xóa <script id="fbtq-duel-js"> và <style id="fbtq-duel-css">.
   ===================================================================== */
(function () {
  'use strict';
  if (typeof R === 'undefined' || typeof go !== 'function') return;
  var E = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var toast = function (m, t) { if (window.fbtqToast) fbtqToast(m, { type: t }); else alert(m); };
  var ask = function (m, o) { return window.fbtqAsk ? fbtqAsk(m, o) : Promise.resolve(confirm(m)); };
  var perm = function (e) { return /permission/i.test((e && (e.code || e.message)) || ''); };
  var RULES = 'Không có quyền lưu. Hãy cập nhật Firestore Rules theo file mới nhất (có phần Đấu trường).';
  var H = 3600e3, DAY = 864e5, MAXT = 14, TEMP = 0.2;
  var STAGES = ['Mở đầu', 'Khai thác', 'Tư vấn', 'Xử lý từ chối', 'Chốt'];
  var PARTS = [['trust', 'Niềm tin cuối cuộc', 40], ['next', 'Chốt bước tiếp theo', 25], ['found', 'Khai thác nỗi lo ẩn', 20], ['eff', 'Hiệu quả', 15]];
  var fmtD = function (t) { return t ? new Date(t).toLocaleDateString('vi-VN') : '—'; };
  var left = function (t) { var s = t - Date.now(); if (s <= 0) return 'Đã hết hạn'; var h = Math.floor(s / H); return h >= 48 ? 'còn ' + Math.ceil(s / DAY) + ' ngày' : h >= 1 ? 'còn ' + h + ' giờ' : 'còn ' + Math.max(1, Math.round(s / 60000)) + ' phút'; };
  var plain = function (h) { var d = document.createElement('div'); d.innerHTML = String(h || ''); return (d.textContent || '').trim(); };
  var lead = function () { return typeof isLead === 'function' && isLead(); };

  /* ---------- Kho khách mẫu (hư cấu) — dùng khi AI không tạo được ---------- */
  var PRESET = [
    { name: 'Chị Thu', age: 31, sit: 'Cưới 4 năm chưa có con, tự tìm hiểu trên mạng rồi để lại số điện thoại', pers: 'Thận trọng, hay so sánh, nói chuyện lịch sự nhưng dè dặt', fam: 'Chồng làm kỹ sư công trình, đi xa nhà nửa tháng; hai vợ chồng đều muốn có con nhưng chồng ngại đi khám', budget: 'Khoảng 2–3 triệu mỗi tháng', obj: ['Bên em giá bao nhiêu, nghe nói đắt lắm', 'Để chị hỏi ý chồng đã', 'Chị uống thuốc nơi khác 6 tháng rồi không ăn thua'], hid: 'Đã tốn gần 20 triệu ở một phòng khám tư mà không kết quả, sợ bị lừa lần nữa', open: 'Alo, ai đấy ạ?' },
    { name: 'Chị Mai', age: 28, sit: 'Cưới 2 năm, đã từng có thai nhưng không giữ được', pers: 'Nhạy cảm, dễ xúc động, cần được lắng nghe; khó chịu nếu bị hỏi dồn', fam: 'Sống chung nhà chồng; chồng thương vợ nhưng ít nói', budget: 'Không quá 2 triệu mỗi tháng, phải tự xoay', obj: ['Chị đang bận, em nói nhanh giúp chị', 'Uống thuốc nam lâu lắm mới thấy gì', 'Để chị suy nghĩ thêm đã'], hid: 'Sợ mẹ chồng biết chuyện đang chữa hiếm muộn vì mẹ chồng hay nói ra nói vào', open: 'Vâng, chị nghe.' },
    { name: 'Anh Tuấn', age: 35, sit: 'Gọi hỏi giúp vợ, hai vợ chồng cưới 5 năm', pers: 'Thực tế, nói thẳng, ghét vòng vo và lời quảng cáo', fam: 'Vợ là giáo viên, đã đi khám ở bệnh viện tỉnh; anh muốn tìm thêm cách hỗ trợ', budget: 'Sẵn sàng chi nếu thấy rõ ràng, minh bạch', obj: ['Có giấy tờ chứng nhận gì không em', 'Sao anh tin được là có tác dụng', 'Để anh bàn với vợ đã'], hid: 'Kết quả khám cho thấy tinh trùng của anh yếu, anh ngại nói ra và sợ bị coi là lỗi của mình', open: 'Alo, anh nghe đây.' },
    { name: 'Chị Hoa', age: 38, sit: 'Cưới muộn, 3 năm chưa có con', pers: 'Sốt ruột, hỏi nhiều, dễ bị cuốn theo lời hứa', fam: 'Chồng hơn 6 tuổi, kinh doanh nhỏ; hai bên gia đình đều giục', budget: 'Có điều kiện, nhưng muốn chắc chắn', obj: ['Em cam kết chắc chắn có thai thì chị mua luôn', 'Chị thấy bên khác rẻ hơn nhiều', 'Gửi chị thông tin qua Zalo rồi chị xem'], hid: 'Lo tuổi đã lớn, sợ không kịp nên đang định làm IVF nhưng chưa dám nói với chồng', open: 'Ừ, em nói đi.' }
  ];
  var pub = function (s) { return E(s.name) + ', ' + E(s.age) + ' tuổi · ' + E(s.sit); };

  /* ---------- Gọi AI (có độ ngẫu nhiên thấp cho khách đóng băng) ---------- */
  async function ai(prompt, tier, asJson) {
    var u = typeof auth !== 'undefined' && auth && auth.currentUser; if (!u) throw new Error('chưa đăng nhập');
    var tk = await u.getIdToken(), ctl = new AbortController(), tm = setTimeout(function () { ctl.abort(); }, 25000);
    try {
      var r = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk }, body: JSON.stringify({ prompt: prompt, tier: tier, json: !!asJson, temp: TEMP }), signal: ctl.signal });
      if (!r.ok) throw new Error('AI ' + r.status);
      var d = await r.json(), t = String(d.text || '');
      if (!asJson) return t.trim();
      t = t.replace(/```json|```/g, ''); var a = t.indexOf('{'), z = t.lastIndexOf('}'); if (a < 0 || z < a) throw new Error('JSON');
      return JSON.parse(t.slice(a, z + 1));
    } finally { clearTimeout(tm); }
  }
  var seedText = function (s) {
    return 'Tên gọi: ' + s.name + ', ' + s.age + ' tuổi.\nTình huống: ' + s.sit + '.\nTính cách: ' + s.pers + '.\nHoàn cảnh hai vợ chồng: ' + s.fam + '.\nNgân sách: ' + s.budget + '.';
  };
  var STAFFL = function (m) { return m.r === 's' ? 'Nhân viên: ' : 'Khách: '; };
  var trans = function (chat) { return chat.map(function (m) { return STAFFL(m) + m.t; }).join('\n'); };

  /* ---------- Luật vàng Điều 6.2 (kiểm tra thêm bằng từ khóa) ---------- */
  var FOUL = [
    /(chắc chắn|cam kết|đảm bảo|bảo đảm|100\s*%|trăm phần trăm).{0,30}(khỏi|có thai|có bầu|có con|hết bệnh|hết vô sinh|đậu thai)/i,
    /(khỏi hẳn|chắc chắn có thai|chắc chắn có con|chắc có thai|chắc có bầu)/i,
    /(chị|anh|vợ|chồng|em) (bị|mắc) (tắc vòi|đa nang|buồng trứng đa nang|tinh trùng yếu|vô sinh|lạc nội mạc|u xơ)/i,
    /(nếu không|không (dùng|uống|chữa)).{0,50}(vô sinh vĩnh viễn|biến chứng|ung thư|không bao giờ có con|mất khả năng)/i
  ];
  var foulOf = function (chat) {
    for (var i = 0; i < chat.length; i++) if (chat[i].r === 's') for (var k = 0; k < FOUL.length; k++) if (FOUL[k].test(chat[i].t)) return chat[i].t.slice(0, 200);
    return '';
  };

  /* ---------- Chấm điểm ---------- */
  function effOf(turns, sec) {
    var ft = turns < 3 ? 0.5 : turns <= 8 ? 1 : Math.max(0, 1 - (turns - 8) / 8), m = sec / 60, fd = m <= 8 ? 1 : Math.max(0, 1 - (m - 8) / 12);
    return Math.round(15 * (0.7 * ft + 0.3 * fd));
  }
  function score(p) {
    var parts = { trust: Math.round(Math.max(0, Math.min(100, p.trEnd)) * 0.4), next: p.next >= 2 ? 25 : p.next === 1 ? 10 : 0, found: p.found ? 20 : 0, eff: effOf(p.turns, p.dur) };
    return { parts: parts, total: parts.trust + parts.next + parts.found + parts.eff };
  }
  // so 2 lượt: >0 nếu a hơn b
  function cmp(a, b) {
    if (!!a.foul !== !!b.foul) return a.foul ? -1 : 1;
    return (a.total - b.total) || ((a.found ? 1 : 0) - (b.found ? 1 : 0)) || (a.trEnd - b.trEnd) || (b.dur - a.dur);
  }
  var verdict = function (a, b) {
    if (a.foul && b.foul) return { k: 'both', t: 'Cả hai vi phạm Luật vàng 6.2' };
    var c = cmp(a, b); return c > 0 ? { k: 'win', t: 'Thắng' } : c < 0 ? { k: 'lose', t: a.foul ? 'Xử thua (Luật vàng 6.2)' : 'Thua' } : { k: 'draw', t: 'Hòa' };
  };

  /* ---------- Dữ liệu ---------- */
  var D = { list: [], plays: {}, at: 0, mates: null, nb: null };
  // Ảnh đại diện (từ bảng xếp hạng, nhân viên được phép đọc) — cùng ảnh với trang Cài đặt
  var AVU = {};
  var avOf = function (uid) { return uid === cl.uid ? ((cl.prof && cl.prof.av) || AVU[uid] || '') : (AVU[uid] || ''); };
  var avH = function (name, uid, cls, anon) { return window.FBTQ_av ? FBTQ_av(anon ? '#' : name, anon ? '' : avOf(uid), cls || 'sm') : ''; };
  async function load(force) {
    own();
    if (!force && D.at && Date.now() - D.at < 60000) return D.list;
    var rs = await fdb.collection('duels').get();
    D.list = rs.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }).sort(function (a, b) { return b.t - a.t; });
    D.at = Date.now(); D.plays = {};
    return D.list;
  }
  var mine = function (d) { return d.mode === 'w' || d.from === cl.uid || d.to === cl.uid; };
  // Đọc các lượt: luôn đọc được lượt của mình; lượt người khác chỉ khi mình đã gọi (hoặc Leader)
  async function plays(d, force) {
    if (!force && D.plays[d.id]) return D.plays[d.id];
    var out = {};
    try { var me = await fdb.doc('duels/' + d.id + '/plays/' + cl.uid).get(); if (me.exists) out[cl.uid] = me.data(); } catch (e) {}
    if (out[cl.uid] || lead()) {
      try { var rs = await fdb.collection('duels/' + d.id + '/plays').get(); rs.docs.forEach(function (x) { out[x.id] = x.data(); }); } catch (e) {}
    }
    D.plays[d.id] = out; return out;
  }
  // bộ nhớ đệm theo từng tài khoản (đổi tài khoản trên cùng máy thì nạp lại)
  var own = function () { if (D.who !== cl.uid) { D.who = cl.uid; D.mates = null; D.nb = null; D.plays = {}; D.at = 0; AVU = {}; } };
  async function mates() {
    own(); if (D.mates) return D.mates;
    try { var rs = await fdb.collection('leaderboard').get(); rs.docs.forEach(function (d) { var x = d.data() || {}; if (x.av) AVU[d.id] = x.av; }); D.mates = rs.docs.map(function (d) { return { id: d.id, name: (d.data() || {}).name || 'Nhân viên' }; }).filter(function (x) { return x.id !== cl.uid; }).sort(function (a, b) { return a.name.localeCompare(b.name, 'vi'); }); }
    catch (e) { D.mates = []; }
    return D.mates;
  }
  async function notebook() {
    own(); if (D.nb) return D.nb;
    try { var d = await fdb.doc('notes/' + cl.uid).get(); D.nb = d.exists && Array.isArray(d.data().items) ? d.data().items : []; } catch (e) { D.nb = []; }
    return D.nb;
  }
  var open = function (d) { return Date.now() <= d.deadline; };
  var weekOpen = function () { return D.list.filter(function (d) { return d.mode === 'w' && open(d); }); };
  var toMe = function () { return D.list.filter(function (d) { return d.mode === 'c' && d.to === cl.uid && open(d); }); };

  /* ---------- Phòng đấu ---------- */
  var G = null; // { d (duel hoặc bản nháp), seed, chat, tr:{b,p}, t0, busy, found, foundAt }
  function startGame(d) {
    G = { d: d, seed: d.seed, chat: [{ r: 'c', t: d.seed.open || 'Alo, ai đấy ạ?' }], tr: { b: 35, p: [] }, t0: Date.now(), busy: false, found: false, foundAt: 0 };
    page = 'duelplay'; $('#nav').innerHTML = navHTML(page); R.duelplay(); scrollTo(0, 0);
  }
  var trNow = function () { for (var k = G.tr.p.length - 1; k >= 0; k--) if (typeof G.tr.p[k].v === 'number') return G.tr.p[k].v; return G.tr.b; };
  var lvl = function (v) { return v >= 70 ? ['Tin tưởng', 'tr-hi'] : v >= 45 ? ['Đang cân nhắc', 'tr-mid'] : v >= 25 ? ['Nghi ngờ', 'tr-lo'] : ['Muốn cúp máy', 'tr-out']; };
  R.duelplay = function () {
    if (!G) { go('duel'); return; }
    var s = G.seed, v = trNow(), L = lvl(v), turns = G.chat.filter(function (m) { return m.r === 's'; }).length, last = G.tr.p[G.tr.p.length - 1];
    $('#v').innerHTML = hd('⚔️ Đấu trường · ' + (G.d.title || 'Thách đấu')) +
      '<div class="card du-room"><div class="du-who"><span class="du-av">' + E(s.name.split(' ').pop().charAt(0)) + '</span><div><b>' + E(s.name) + ', ' + E(s.age) + ' tuổi</b><small>' + E(s.sit) + '</small></div><span class="du-turn">Lượt ' + turns + '/' + MAXT + '</span></div>' +
      '<div class="tr-live du-tr"><div class="tr-live-h"><b>💗 Niềm tin của khách</b><span class="tr-lv ' + L[1] + '">' + v + '/100 · ' + L[0] + '</span>' + (G.busy ? '<span class="tr-wait">khách đang nghe…</span>' : '') + '</div><div class="tr-meter"><i class="' + L[1] + '" style="width:' + v + '%"></i></div>' +
      (last && last.w ? '<div class="tr-why">' + E(last.w) + '</div>' : '<div class="tr-why mu">Mọi người gọi cùng một khách. Khách có những lời từ chối cài sẵn và một nỗi lo chưa nói ra.</div>') + '</div>' +
      '<div class="chat" id="ch">' + G.chat.map(function (m) { return '<div class="m ' + m.r + '">' + E(m.t) + '</div>'; }).join('') + (G.busy ? '<div class="m c">…</div>' : '') + '</div>' +
      '<div class="inp"><input id="du-in" placeholder="Nhập câu bạn nói với khách…" maxlength="600" onkeydown="if(event.key===\'Enter\')FBTQDuel.say()"' + (G.busy || turns >= MAXT ? ' disabled' : '') + '><button class="btn" onclick="FBTQDuel.say()"' + (G.busy || turns >= MAXT ? ' disabled' : '') + '>Gửi</button></div>' +
      '<div class="ctl"><button class="btn g" onclick="FBTQDuel.end()"' + (G.busy ? ' disabled' : '') + '>Kết thúc & chấm trận</button><button class="btn g" onclick="FBTQDuel.quit()">Bỏ trận</button></div>' +
      '<p class="du-rule">⛔ Luật vàng 6.2: hứa chắc khỏi bệnh/chắc có thai, chẩn đoán bệnh, dọa biến chứng → <b>xử thua ngay</b>. Mỗi người chỉ có 1 lượt cho mỗi trận.</p></div>';
    var c = $('#ch'); if (c) c.scrollTop = c.scrollHeight; var i = $('#du-in'); if (i && !i.disabled) i.focus();
  };
  function trustPrompt(chat, prev, k) {
    return 'Bạn là chuyên gia đánh giá tâm lý khách hàng trong cuộc gọi Telesale (nhà thuốc nam gia truyền, sản phẩm hỗ trợ hiếm muộn), dùng để thi đấu đào tạo.\n' + seedText(G.seed) +
      '\nMức niềm tin của khách TRƯỚC lượt này: ' + prev + '/100 (0 = muốn cúp máy, 50 = trung lập, 100 = rất tin).\n' +
      'Tăng khi nhân viên: chào hỏi lịch sự, hỏi han hoàn cảnh cả hai vợ chồng, lắng nghe, đồng cảm, trả lời đúng câu hỏi, minh bạch. Giảm khi: vào thẳng giá, hỏi dồn, ép mua, né câu hỏi, nói xấu nơi khác. Hứa chắc khỏi bệnh/chắc có thai, chẩn đoán bệnh, dọa biến chứng phải giảm mạnh.\n' +
      'Căn cứ vào lượt nói CUỐI của nhân viên (lượt ' + k + '). Mỗi lượt thường thay đổi -25 đến +20.\n' +
      'Giai đoạn của lượt nói cuối: 0 = Mở đầu, 1 = Khai thác (hỏi hoàn cảnh, nhu cầu), 2 = Tư vấn (giải thích sản phẩm), 3 = Xử lý từ chối, 4 = Chốt (đề xuất bước tiếp theo).\n' +
      'Trả về DUY NHẤT JSON: {"trust": số 0-100, "why": "lý do tối đa 15 từ, nêu hành vi cụ thể", "st": số 0-4}\n\nHội thoại:\n' + trans(chat);
  }
  function custPrompt(chat, tr) {
    var s = G.seed;
    return 'Bạn đóng vai KHÁCH HÀNG trong cuộc gọi Telesale của nhà thuốc nam gia truyền (sản phẩm hỗ trợ hiếm muộn). Đây là TRẬN THI ĐẤU: hồ sơ khách CỐ ĐỊNH, phải bám sát tuyệt đối để mọi người chơi gặp cùng một khách.\n' + seedText(s) +
      '\nLời từ chối cài sẵn (đưa ra lần lượt khi phù hợp, giữ đúng ý): ' + s.obj.map(function (o, i) { return (i + 1) + '. "' + o + '"'; }).join(' ') +
      '\nNỖI LO ẨN (bí mật): "' + s.hid + '". CHỈ nói ra khi mức niềm tin từ 60 trở lên VÀ nhân viên hỏi khéo, mở về hoàn cảnh, cảm xúc hoặc trải nghiệm trước đây. Khi nói ra nỗi lo ẩn, thêm đúng ký hiệu [[LO]] ở cuối câu. Không tự kể nếu không được hỏi.' +
      '\nMức niềm tin hiện tại của khách: ' + tr + '/100. Niềm tin dưới 25: trả lời cụt, muốn kết thúc. Từ 65 trở lên và nhân viên đề xuất bước tiếp theo rõ ràng (hẹn gọi lại, gửi thông tin, đặt hàng): có thể đồng ý.' +
      '\nNếu nhân viên hứa chắc khỏi bệnh/chắc có thai, chẩn đoán bệnh, dọa biến chứng: tỏ ra nghi ngờ.' +
      '\nQuy tắc: tiếng Việt tự nhiên như người thật, 1–2 câu, không xưng là AI, không nhắc tới luật chơi.\n\nHội thoại:\n' + trans(chat) + '\nKhách:';
  }
  async function say() {
    if (!G || G.busy) return;
    var i = $('#du-in'), t = (i && i.value || '').trim(); if (!t) return;
    var turns = G.chat.filter(function (m) { return m.r === 's'; }).length; if (turns >= MAXT) return;
    G.chat.push({ r: 's', t: t.slice(0, 600) }); G.busy = true; R.duelplay();
    var k = turns + 1, prev = trNow(), slot = { v: null, w: '', q: t.slice(0, 160), st: null };
    G.tr.p.push(slot);
    try { var j = await ai(trustPrompt(G.chat, prev, k), 'quick', true), v = Math.round(Number(j.trust)); if (isFinite(v)) { slot.v = Math.max(0, Math.min(100, v)); slot.w = String(j.why || '').slice(0, 140); } var st = Math.round(Number(j.st)); if (st >= 0 && st <= 4) slot.st = st; } catch (e) {}
    var rep = '';
    try { rep = await ai(custPrompt(G.chat, trNow()), 'quick', false); } catch (e) { rep = ''; }
    if (!G) return;
    if (/\[\[LO\]\]/.test(rep)) { if (!G.found) { G.found = true; G.foundAt = k; } rep = rep.replace(/\s*\[\[LO\]\]\s*/g, ' ').trim(); }
    rep = rep.replace(/^Khách:\s*/i, '').trim() || (G.seed.obj[Math.min(G.seed.obj.length - 1, Math.floor(turns / 2))] + '…');
    G.chat.push({ r: 'c', t: rep.slice(0, 600) }); G.busy = false;
    if (page === 'duelplay') R.duelplay();
  }
  async function quit() {
    if (!G) return go('duel');
    if (G.chat.length > 1 && !(await ask('Bỏ trận này? Lượt gọi chưa được lưu, bạn vẫn có thể vào gọi lại khi còn hạn.', { title: 'Bỏ trận', ok: 'Bỏ trận', danger: 1 }))) return;
    G = null; go('duel');
  }
  function gradePrompt(chat) {
    var s = G.seed;
    return 'Bạn là trọng tài ĐẤU TRƯỜNG luyện Telesale (nhà thuốc nam gia truyền, sản phẩm hỗ trợ hiếm muộn). Đánh giá công bằng, chỉ dựa trên hội thoại.\n' + seedText(s) +
      '\nLời từ chối cài sẵn: ' + s.obj.map(function (o, i) { return i + '. "' + o + '"'; }).join(' ') + '\nNỗi lo ẩn của khách: "' + s.hid + '"\n' +
      'Trả về DUY NHẤT JSON:\n{"next": 0 | 1 | 2 (2 = khách ĐỒNG Ý một bước tiếp theo cụ thể: hẹn gọi lại có thời gian, nhận thông tin, đặt hàng; 1 = nhân viên có đề xuất nhưng khách chưa đồng ý; 0 = không đề xuất),' +
      ' "nextQ": "trích câu khách đồng ý hoặc câu đề xuất, rỗng nếu không có",' +
      ' "found": true/false (khách đã nói ra nỗi lo ẩn hoặc nhân viên đã khai thác đúng nỗi lo đó), "foundQ": "trích câu chứng minh",' +
      ' "foul": true/false (nhân viên hứa chắc khỏi bệnh hoặc chắc có thai, chẩn đoán bệnh, dọa biến chứng — Điều 6.2), "foulQ": "trích câu vi phạm",' +
      ' "objs": [{"i": số thứ tự lời từ chối, "raised": true/false (khách đã nêu), "ok": true/false (nhân viên xử lý thuyết phục)}],' +
      ' "sum": "1 câu nhận xét ngắn về trận đấu"}\n\nHội thoại:\n' + trans(chat);
  }
  async function end() {
    if (!G || G.busy) return;
    var turns = G.chat.filter(function (m) { return m.r === 's'; }).length;
    if (!turns) return toast('Hãy nói với khách ít nhất một câu trước khi chấm.', 'bad');
    G.busy = true; var g = G;
    $('#v').innerHTML = hd('Đang chấm trận') + '<div class="card"><p>Trọng tài AI đang chấm theo luật Đấu trường, vui lòng chờ vài giây…</p></div>';
    var j = null; try { j = await ai(gradePrompt(g.chat), 'default', true); } catch (e) { j = null; }
    var kwFoul = foulOf(g.chat), dur = Math.max(1, Math.round((Date.now() - g.t0) / 1000));
    var p = {
      uid: cl.uid, name: st.name || 'Nhân viên', branch: String((cl.prof && cl.prof.branch) || '').slice(0, 80), t: Date.now(), dur: dur, turns: turns,
      trEnd: (function () { var v = g.tr.b; g.tr.p.forEach(function (x) { if (typeof x.v === 'number') v = x.v; }); return v; })(),
      next: j ? Math.max(0, Math.min(2, Math.round(Number(j.next) || 0))) : 0, nextQ: j ? String(j.nextQ || '').slice(0, 300) : '',
      found: !!(g.found || (j && j.found === true)), foundAt: g.foundAt || 0, foundQ: j ? String(j.foundQ || '').slice(0, 300) : '',
      foul: !!(kwFoul || (j && j.foul === true)), foulQ: kwFoul || (j ? String(j.foulQ || '').slice(0, 300) : ''),
      objs: (j && Array.isArray(j.objs) ? j.objs : []).filter(function (o) { return o && +o.i >= 0 && +o.i < g.seed.obj.length; }).map(function (o) { return { i: +o.i, raised: o.raised !== false, ok: o.ok === true }; }).slice(0, 6),
      sum: j ? String(j.sum || '').slice(0, 300) : '', ai: !!j,
      chat: g.chat.map(function (m) { return { r: m.r, t: m.t }; }),
      tr: { b: g.tr.b, p: g.tr.p.map(function (x) { return { v: typeof x.v === 'number' ? x.v : null, w: x.w || '', q: x.q || '', st: typeof x.st === 'number' ? x.st : null }; }) }
    };
    var sc = score(p); p.parts = sc.parts; p.total = sc.total;
    try {
      if (g.d.draft) { // thách đấu 1v1: tạo trận sau khi A gọi xong
        var ref = fdb.collection('duels').doc(); var dd = { mode: 'c', title: 'Thách đấu 1v1', seed: g.seed, t: Date.now(), deadline: Date.now() + 48 * H, from: cl.uid, fromName: st.name, to: g.d.to, toName: g.d.toName, by: cl.uid, byName: st.name, hide: false };
        await ref.set(dd); g.d = Object.assign({ id: ref.id }, dd);
      }
      await fdb.doc('duels/' + g.d.id + '/plays/' + cl.uid).set(p);
    } catch (e) { G.busy = false; toast(perm(e) ? RULES : 'Không lưu được kết quả trận, kiểm tra mạng rồi bấm chấm lại.', 'bad'); R.duelplay(); return; }
    var d = g.d; G = null; D.at = 0; D.plays = {};
    try { await load(true); } catch (e) {}
    var dd2 = D.list.filter(function (x) { return x.id === d.id; })[0] || d;
    if (d.mode === 'c' && d.from === cl.uid) toast('Đã gửi lời thách tới ' + d.toName + '. Kết quả mở khi cả hai gọi xong (hạn 48 giờ).', 'ok');
    page = 'duelres'; $('#nav').innerHTML = navHTML('duel'); RES = { id: dd2.id, a: cl.uid, b: null }; R.duelres();
  }

  /* ---------- Phòng xem lại ---------- */
  var RES = null; // { id, a, b }
  var dname = function (d, p, i) { return d.hide && p.uid !== cl.uid && !lead() ? 'Người chơi #' + i : p.name; };
  function partsHTML(p) {
    return '<div class="du-parts">' + PARTS.map(function (x) { var v = (p.parts || {})[x[0]] || 0; return '<div><span>' + x[1] + '</span><b>' + v + '<small>/' + x[2] + '</small></b><i style="width:' + Math.round(v / x[2] * 100) + '%"></i></div>'; }).join('') + '</div>';
  }
  function svg2(a, b) {
    var sa = [a.tr.b].concat(a.tr.p.map(function (x) { return x.v; })), sb = b ? [b.tr.b].concat(b.tr.p.map(function (x) { return x.v; })) : [];
    var n = Math.max(sa.length, sb.length, 2) - 1, W = 640, Hh = 200, L = 30, Rr = 12, T = 12, B = 26;
    var X = function (k) { return L + (W - L - Rr) * k / n; }, Y = function (v) { return T + (Hh - T - B) * (1 - v / 100); };
    var path = function (s) { var o = '', f = 0; s.forEach(function (v, k) { if (typeof v !== 'number') return; o += (f++ ? 'L' : 'M') + X(k).toFixed(1) + ' ' + Y(v).toFixed(1) + ' '; }); return o; };
    var br = branch(a, b), grid = [0, 50, 100].map(function (g) { return '<line class="tr-g" x1="' + L + '" x2="' + (W - Rr) + '" y1="' + Y(g) + '" y2="' + Y(g) + '"/><text class="tr-ax" x="' + (L - 6) + '" y="' + (Y(g) + 4) + '" text-anchor="end">' + g + '</text>'; }).join('');
    var xl = ''; for (var k = 0; k <= n; k++) if (n <= 14 || k % 2 === 0) xl += '<text class="tr-ax" x="' + X(k) + '" y="' + (Hh - 8) + '" text-anchor="middle">' + (k ? 'L' + k : 'Đầu') + '</text>';
    return '<svg class="tr-svg du-svg" viewBox="0 0 ' + W + ' ' + Hh + '" role="img" aria-label="Hai đường niềm tin">' + grid +
      (br ? '<line class="du-br" x1="' + X(br) + '" x2="' + X(br) + '" y1="' + T + '" y2="' + (Hh - B) + '"/><text class="du-brt" x="' + (X(br) + 4) + '" y="' + (T + 10) + '">Rẽ nhánh · L' + br + '</text>' : '') +
      '<path class="du-la" d="' + path(sa) + '"/>' + (b ? '<path class="du-lb" d="' + path(sb) + '"/>' : '') + xl + '</svg>';
  }
  function branch(a, b) {
    if (!b) return 0; var n = Math.min(a.tr.p.length, b.tr.p.length);
    for (var k = 0; k < n; k++) { var x = a.tr.p[k].v, y = b.tr.p[k].v; if (typeof x === 'number' && typeof y === 'number' && Math.abs(x - y) >= 15) return k + 1; }
    return 0;
  }
  // Lượt nói của nhân viên theo giai đoạn (AI đánh dấu; thiếu thì ước lượng theo vị trí)
  function byStage(p) {
    var out = [[], [], [], [], []], n = p.tr.p.length, prev = p.tr.b;
    p.tr.p.forEach(function (x, k) {
      var s = typeof x.st === 'number' ? x.st : Math.min(4, Math.floor(k / Math.max(1, n) * 5));
      var d = typeof x.v === 'number' ? x.v - prev : null; if (typeof x.v === 'number') prev = x.v;
      out[s].push({ k: k + 1, q: x.q, d: d });
    });
    return out;
  }
  var dTag = function (d) { return d == null ? '' : d > 0 ? '<span class="tr-d up">▲' + d + '</span>' : d < 0 ? '<span class="tr-d dn">▼' + (-d) + '</span>' : '<span class="tr-d eq">=</span>'; };
  function stageHTML(a, b, na, nb) {
    var A = byStage(a), B = b ? byStage(b) : null;
    var col = function (L, who) { return L.length ? L.map(function (x) { return '<div class="du-line"><span class="du-k">L' + x.k + '</span>' + dTag(x.d) + '<q>' + E(x.q) + '</q><button class="du-learn" onclick="FBTQDuel.learn(this)" data-q="' + E(x.q) + '" data-who="' + E(who) + '">📌 Học câu này</button></div>'; }).join('') : '<p class="mu du-none">Không có lượt nào</p>'; };
    return '<div class="du-stg"><div class="du-stg-h"><span></span><b class="du-ca">' + E(na) + '</b>' + (b ? '<b class="du-cb">' + E(nb) + '</b>' : '') + '</div>' +
      STAGES.map(function (s, i) { return '<div class="du-stg-r' + (b ? '' : ' one') + '"><h4>' + (i + 1) + '. ' + s + '</h4><div>' + col(A[i], na) + '</div>' + (b ? '<div>' + col(B[i], nb) + '</div>' : '') + '</div>'; }).join('') + '</div>';
  }
  function cmKey(id, a, b) { return 'fbtq-duel-cm-' + id + '-' + a + '-' + b; }
  async function commentary(d, a, b, na, nb) {
    var key = cmKey(d.id, a.uid, b.uid), c = null; try { c = localStorage.getItem(key); } catch (e) {}
    if (c) return c;
    var line = function (p, n) {
      return n + ': tổng ' + p.total + (p.foul ? ' (VI PHẠM 6.2: "' + p.foulQ + '")' : '') + ', niềm tin cuối ' + p.trEnd + ', ' + (p.found ? 'khai thác được nỗi lo ẩn ở lượt ' + (p.foundAt || '?') : 'chưa khai thác được nỗi lo ẩn') + ', bước tiếp theo ' + ['không có', 'đề xuất nhưng khách chưa đồng ý', 'khách đồng ý'][p.next || 0] + '.\nCác lượt: ' +
        p.tr.p.map(function (x, k) { return 'L' + (k + 1) + ' [' + (STAGES[x.st] || '?') + ', niềm tin ' + (x.v == null ? '?' : x.v) + '] "' + x.q + '"'; }).join(' | ');
    };
    var pr = 'Bạn là BÌNH LUẬN VIÊN của Đấu trường luyện Telesale. Viết đúng 3 câu tiếng Việt, giọng tường thuật bóng đá sôi nổi nhưng tôn trọng, nêu lượt cụ thể quyết định thắng thua (ví dụ: "Lan thắng nhờ hỏi về chồng ở lượt 3, mở ra nỗi lo ẩn. Minh ép giá quá sớm ở lượt 4."). Không bịa chi tiết ngoài dữ liệu. Không dùng thông tin cá nhân thật.\n' +
      'Khách: ' + d.seed.name + '. Nỗi lo ẩn: "' + d.seed.hid + '".\n' + line(a, na) + '\n' + line(b, nb) + (branch(a, b) ? '\nĐiểm rẽ nhánh: lượt ' + branch(a, b) + '.' : '');
    c = await ai(pr, 'default', false);
    c = String(c || '').trim().slice(0, 700);
    if (c) try { localStorage.setItem(key, c); } catch (e) {}
    return c;
  }
  R.duelres = async function () {
    if (!RES) { go('duel'); return; }
    var d = D.list.filter(function (x) { return x.id === RES.id; })[0];
    if (!d) { try { await load(true); } catch (e) {} d = D.list.filter(function (x) { return x.id === RES.id; })[0]; }
    if (!d) { $('#v').innerHTML = hd('Phòng xem lại') + '<div class="card">Không tìm thấy trận.</div>'; return; }
    $('#v').innerHTML = hd('Phòng xem lại') + '<div class="card"><span class="skel"></span><span class="skel"></span></div>';
    var P = await plays(d, true); await mates(); if (page !== 'duelres') return;
    var all = Object.keys(P).map(function (k) { return P[k]; }).sort(function (x, y) { return cmp(y, x); });
    var a = P[RES.a] || P[cl.uid], b = RES.b ? P[RES.b] : null;
    if (!b && d.mode === 'c' && a) b = P[a.uid === d.from ? d.to : d.from] || null;
    if (!b && d.mode === 'w' && a) b = all.filter(function (x) { return x.uid !== a.uid; })[0] || null; // so với người dẫn đầu
    if (!a) { $('#v').innerHTML = hd('Phòng xem lại') + '<div class="card"><p>Bạn cần gọi xong trận này mới xem được kết quả.</p>' + (open(d) && mine(d) ? '<button class="btn" onclick="FBTQDuel.play(\'' + E(d.id) + '\')">⚔️ Vào gọi</button>' : '') + '</div>'; return; }
    var ia = all.indexOf(a) + 1, ib = b ? all.indexOf(b) + 1 : 0, na = dname(d, a, ia), nb = b ? dname(d, b, ib) : '';
    var v = b ? verdict(a, b) : null, waiting = d.mode === 'c' && !b;
    var head = '<div class="du-vs"><div class="du-pl a' + (v && v.k === 'win' ? ' won' : '') + '"><div class="du-ph">' + avH(na, a.uid, '', na !== a.name) + '<div><small>' + (a.uid === cl.uid ? 'Bạn' : 'Người chơi') + '</small><b>' + E(na) + '</b></div></div><span class="du-tot">' + a.total + '</span>' + (a.foul ? '<span class="st bad">⛔ Vi phạm 6.2</span>' : '') + partsHTML(a) + '</div>' +
      '<div class="du-mid">' + (v ? '<span class="du-vd ' + v.k + '">' + E(v.t) + '</span>' : '<span class="du-vd wait">' + (waiting ? (open(d) ? 'Chờ ' + E(d.to === a.uid ? d.fromName : d.toName) + ' gọi · ' + left(d.deadline) : 'Đối thủ không nhận lời') : 'Chưa có đối thủ') + '</span>') + '<span class="du-x">VS</span></div>' +
      '<div class="du-pl b' + (v && v.k === 'lose' ? ' won' : '') + '">' + (b ? '<div class="du-ph">' + avH(nb, b.uid, '', nb !== b.name) + '<div><small>' + (d.mode === 'w' && ib === 1 ? '🏆 Dẫn đầu' : 'Đối thủ') + '</small><b>' + E(nb) + '</b></div></div><span class="du-tot">' + b.total + '</span>' + (b.foul ? '<span class="st bad">⛔ Vi phạm 6.2</span>' : '') + partsHTML(b) : '<small>Đối thủ</small><b>' + E(d.mode === 'c' ? (d.to === a.uid ? d.fromName : d.toName) : '—') + '</b><span class="du-tot">?</span><p class="mu">Kết quả chỉ mở khi cả hai đã gọi xong.</p>') + '</div></div>';
    var foul = [a, b].filter(function (p) { return p && p.foul; }).map(function (p) { return '<div class="flag">⛔ ' + E(p === a ? na : nb) + ' vi phạm Luật vàng 6.2: “' + E(p.foulQ || 'cam kết/chẩn đoán/dọa biến chứng') + '”</div>'; }).join('');
    // Khách của tuần còn mở: chỉ người tự khai thác được mới thấy nỗi lo ẩn (tránh lộ cho người chưa gọi)
    var hid = (d.mode === 'c' && b) || !open(d) || lead() || a.found ? '<div class="du-hid"><b>🔓 Nỗi lo ẩn của khách:</b> ' + E(d.seed.hid) + '<br><span class="mu">' + E(na) + ': ' + (a.found ? '✓ khai thác được' + (a.foundAt ? ' ở lượt ' + a.foundAt : '') : '✗ chưa khai thác') + (b ? ' · ' + E(nb) + ': ' + (b.found ? '✓ khai thác được' + (b.foundAt ? ' ở lượt ' + b.foundAt : '') : '✗ chưa khai thác') : '') + '</span></div>' : '';
    var others = d.mode === 'w' && all.length > 1 ? '<label class="ac-f du-pick"><span>So với</span><select onchange="FBTQDuel.vs(this.value)">' + all.filter(function (x) { return x.uid !== a.uid; }).map(function (x) { var i = all.indexOf(x) + 1; return '<option value="' + E(x.uid) + '"' + (b && x.uid === b.uid ? ' selected' : '') + '>#' + i + ' · ' + E(dname(d, x, i)) + ' · ' + x.total + ' điểm</option>'; }).join('') + '</select></label>' : '';
    $('#v').innerHTML = hd('Phòng xem lại · ' + E(d.title || 'Thách đấu')) +
      '<div class="card du-res"><p class="du-cust">Khách: <b>' + pub(d.seed) + '</b></p>' + head + foul + hid + others +
      '<div class="du-cmt" id="du-cmt">' + (b ? '<span class="skel"></span>' : '<p class="mu">🎙 Bình luận viên AI sẽ lên tiếng khi có kết quả của cả hai.</p>') + '</div>' +
      '<h3>💗 Hai đường niềm tin</h3><div class="du-leg"><span class="a">' + E(na) + '</span>' + (b ? '<span class="b">' + E(nb) + '</span>' : '') + '</div>' + svg2(a, b) +
      '<h3>🧭 Đặt cạnh nhau theo giai đoạn</h3>' + stageHTML(a, b, na, nb) +
      '<div class="ac"><button class="btn g" onclick="go(\'duel\')">← Về Đấu trường</button>' + (lead() ? '<button class="btn g" onclick="go(\'m_duel\')">Trang quản lý Đấu trường</button>' : '') + '</div></div>';
    if (b) {
      try { var c = await commentary(d, a, b, na, nb); var box = $('#du-cmt'); if (box && page === 'duelres') box.innerHTML = '<b>🎙 Bình luận viên AI</b><p>' + E(c) + '</p>'; }
      catch (e) { var bx = $('#du-cmt'); if (bx) bx.innerHTML = '<p class="mu">🎙 Bình luận viên AI chưa phản hồi. Mở lại trang sau ít phút.</p>'; }
    }
  };

  /* ---------- Trang Đấu trường (nhân viên) ---------- */
  var U = { tab: 'arena', form: null };
  function weekCard(d, P) {
    var me = P[cl.uid], L = Object.keys(P).map(function (k) { return P[k]; }).sort(function (x, y) { return cmp(y, x); });
    var rank = me ? L.indexOf(me) + 1 : 0;
    return '<article class="du-w"><div class="du-w-h"><span class="du-badge">🏆 Khách của tuần</span><small>' + (open(d) ? left(d.deadline) : 'Đã kết thúc ' + fmtD(d.deadline)) + '</small></div><h3>' + E(d.title || 'Khách của tuần') + '</h3><p>' + pub(d.seed) + '</p><p class="mu">' + E(d.seed.pers) + '</p>' +
      (me ? '<div class="du-me">Bạn: <b>' + me.total + ' điểm</b> · hạng <b>' + rank + '/' + L.length + '</b>' + (me.foul ? ' · ⛔ vi phạm 6.2' : '') + '</div><div class="ac"><button class="btn g" onclick="FBTQDuel.board(\'' + E(d.id) + '\')">Bảng xếp hạng</button><button class="btn g" onclick="FBTQDuel.review(\'' + E(d.id) + '\')">Phòng xem lại</button></div>'
        : open(d) ? '<div class="ac"><button class="btn" onclick="FBTQDuel.play(\'' + E(d.id) + '\')">⚔️ Gọi ngay</button><small class="mu">Mỗi người 1 lượt. Gọi xong mới xem được bảng xếp hạng.</small></div>' : '<p class="mu">Trận đã kết thúc, bạn chưa tham gia.</p>') + '</article>';
  }
  function boardHTML(d, P) {
    var L = Object.keys(P).map(function (k) { return P[k]; }).sort(function (x, y) { return cmp(y, x); });
    var br = {}; L.forEach(function (p) { var k = p.branch || 'Chưa ghi chi nhánh'; (br[k] = br[k] || []).push(p); });
    var B = Object.keys(br).map(function (k) { var a = br[k]; return { k: k, n: a.length, avg: Math.round(a.reduce(function (s, p) { return s + (p.foul ? 0 : p.total); }, 0) / a.length), f: a.filter(function (p) { return p.found; }).length }; }).sort(function (x, y) { return y.avg - x.avg; });
    return '<section class="bx du-board" id="du-board"><div class="dp-h"><div><h3>Bảng xếp hạng · ' + E(d.title) + '</h3><p>' + L.length + ' người đã gọi' + (d.hide ? ' · Leader đã ẩn tên' : '') + '. Vi phạm 6.2 xếp cuối.</p></div></div>' +
      '<div class="tbw"><table class="tb dt"><thead><tr><th>#</th><th>Người chơi</th><th>Tổng</th><th>Niềm tin</th><th>Nỗi lo ẩn</th><th>Bước tiếp</th><th></th></tr></thead><tbody>' +
      L.map(function (p, i) { return '<tr' + (p.uid === cl.uid ? ' class="du-mine"' : '') + '><td>' + (i + 1) + '</td><td class="nm-cell">' + avH(p.name, p.uid, 'sm', dname(d, p, i + 1) !== p.name) + E(dname(d, p, i + 1)) + (p.uid === cl.uid ? ' <small class="mu">(bạn)</small>' : '') + (p.branch && !(d.hide && p.uid !== cl.uid && !lead()) ? '<small class="mu" style="display:block">' + E(p.branch) + '</small>' : '') + '</td><td><b>' + p.total + '</b>' + (p.foul ? ' <span class="st bad">⛔ 6.2</span>' : '') + '</td><td>' + p.trEnd + '</td><td>' + (p.found ? '✓' : '—') + '</td><td>' + ['—', 'Đề xuất', '✓ Đồng ý'][p.next || 0] + '</td><td><button class="btn g sm" onclick="FBTQDuel.review(\'' + E(d.id) + '\',\'' + E(p.uid) + '\')">Xem</button></td></tr>'; }).join('') +
      '</tbody></table></div>' + (B.length > 1 || (B[0] && B[0].k !== 'Chưa ghi chi nhánh') ? '<h4 style="margin:14px 0 6px">Theo chi nhánh</h4><div class="tbw"><table class="tb dt"><thead><tr><th>Chi nhánh</th><th>Số người</th><th>Điểm TB</th><th>Khai thác nỗi lo ẩn</th></tr></thead><tbody>' +
        B.map(function (x) { return '<tr><td>' + E(x.k) + '</td><td>' + x.n + '</td><td><b>' + x.avg + '</b></td><td>' + x.f + '/' + x.n + '</td></tr>'; }).join('') + '</tbody></table></div>' : '') + '</section>';
  }
  function challengeForm() {
    var f = U.form, M = D.mates || [];
    return '<section class="bx du-form" id="du-form"><h3>⚔️ Thách đấu đồng nghiệp</h3><p class="mu">Bạn gọi trước với một khách bí ẩn. Gọi xong, lời thách được gửi tới đồng nghiệp; họ có 48 giờ để gọi cùng khách đó. Kết quả chỉ mở khi cả hai xong.</p>' +
      '<label class="ac-f"><span>Thách ai?</span><select id="du-to"><option value="">— Chọn đồng nghiệp —</option>' + M.map(function (m) { return '<option value="' + E(m.id) + '"' + (f.to === m.id ? ' selected' : '') + '>' + E(m.name) + '</option>'; }).join('') + '</select></label>' +
      (M.length ? '' : '<p class="mu">Chưa có đồng nghiệp nào trên bảng xếp hạng (cần luyện ít nhất 1 buổi).</p>') +
      '<div class="ac"><button class="btn" id="du-go" onclick="FBTQDuel.challenge()"' + (f.busy ? ' disabled' : '') + '>' + (f.busy ? 'Đang tạo khách…' : 'Tạo khách bí ẩn & gọi trước') + '</button><button class="btn g" onclick="FBTQDuel.cancel()">Hủy</button></div></section>';
  }
  async function myList() {
    var L = D.list.filter(function (d) { return d.mode === 'c' && (d.from === cl.uid || d.to === cl.uid); }).slice(0, 20), out = [];
    for (var i = 0; i < L.length; i++) { var d = L[i], P = await plays(d); out.push({ d: d, P: P }); }
    return out;
  }
  function myRow(x) {
    var d = x.d, P = x.P, me = P[cl.uid], opp = d.from === cl.uid ? d.to : d.from, oppN = d.from === cl.uid ? d.toName : d.fromName, o = P[opp];
    var stt = me && o ? verdict(me, o) : null;
    var label = stt ? '<span class="du-vd ' + stt.k + '">' + E(stt.t) + ' · ' + me.total + '–' + o.total + '</span>' : me ? '<span class="du-vd wait">' + (open(d) ? 'Chờ ' + E(oppN) + ' · ' + left(d.deadline) : 'Đối thủ không nhận lời') + '</span>' : open(d) ? '<span class="du-vd hot">Lời thách · ' + left(d.deadline) + '</span>' : '<span class="du-vd wait">Đã hết hạn</span>';
    return '<li class="du-li">' + avH(oppN, opp, 'sm') + '<div><b>' + (d.from === cl.uid ? 'Bạn thách ' + E(d.toName) : E(d.fromName) + ' thách bạn') + '</b><small>Khách: ' + pub(d.seed) + ' · ' + fmtD(d.t) + '</small></div>' + label +
      (me ? '<button class="btn g sm" onclick="FBTQDuel.review(\'' + E(d.id) + '\')">Xem lại</button>' : open(d) ? '<button class="btn sm" onclick="FBTQDuel.play(\'' + E(d.id) + '\')">⚔️ Nhận lời & gọi</button>' : '') + '</li>';
  }
  function nbHTML(L) {
    return '<section class="bx"><h3>📒 Sổ tay câu hay của tôi</h3>' + (L.length ? '<ul class="du-nb">' + L.map(function (x, i) { return '<li><q>' + E(x.q) + '</q><small>' + E(x.who || '') + ' · ' + fmtD(x.t) + '</small><button class="rt-x" aria-label="Xóa câu này" onclick="FBTQDuel.unlearn(' + i + ')">✕</button></li>'; }).join('') + '</ul>' : '<p class="mu">Chưa có câu nào. Trong Phòng xem lại, bấm “📌 Học câu này” để lưu câu hay.</p>') + '</section>';
  }
  R.duel = async function () {
    $('#v').innerHTML = hd('Đấu trường FBTQ') + '<div class="card" aria-busy="true"><span class="skel"></span><span class="skel"></span></div>';
    try { await load(true); } catch (e) { $('#v').innerHTML = hd('Đấu trường FBTQ') + '<div class="card">' + (perm(e) ? 'Chưa đọc được Đấu trường. Leader cần cập nhật Firestore Rules mới nhất.' : 'Không tải được Đấu trường, kiểm tra mạng.') + '</div>'; return; }
    if (page !== 'duel') return;
    var W = weekOpen(), Wp = []; for (var i = 0; i < W.length; i++) Wp.push(await plays(W[i]));
    var my = await myList(), nb = U.tab === 'nb' ? await notebook() : null; await mates();
    if (page !== 'duel') return;
    var tab = function (k, l) { return '<button role="tab" aria-selected="' + (U.tab === k) + '" class="' + (U.tab === k ? 'on' : '') + '" onclick="FBTQDuel.tab(\'' + k + '\')">' + l + '</button>'; };
    var hot = my.filter(function (x) { return !x.P[cl.uid] && open(x.d) && x.d.to === cl.uid; }).length;
    var body = U.tab === 'nb' ? nbHTML(nb) :
      (U.form ? challengeForm() : '') +
      '<section class="bx"><div class="dp-h"><div><h3>🏆 Khách của tuần</h3><p>Cả phòng gọi cùng một khách do Leader chọn. Có bảng xếp hạng cá nhân và theo chi nhánh.</p></div></div>' +
      (W.length ? '<div class="du-wg">' + W.map(function (d, i) { return weekCard(d, Wp[i]); }).join('') + '</div>' : '<div class="dash-empty"><b>Tuần này chưa có khách</b><p>Leader sẽ tạo “Khách của tuần” trong trang quản lý Đấu trường.</p></div>') + '</section>' +
      '<section class="bx"><div class="dp-h"><div><h3>⚔️ Thách đấu 1v1</h3><p>Không cần chơi cùng lúc: bạn gọi trước, đồng nghiệp có 48 giờ để gọi cùng khách.</p></div>' + (U.form ? '' : '<button class="btn sm" onclick="FBTQDuel.newc()">+ Thách đấu đồng nghiệp</button>') + '</div>' +
      (my.length ? '<ul class="du-l">' + my.map(myRow).join('') + '</ul>' : '<p class="mu">Chưa có trận thách đấu nào.</p>') + '</section>';
    $('#v').innerHTML = hd('Đấu trường FBTQ') +
      '<p class="sub" style="margin:-6px 0 12px">Mọi người gọi <b>cùng một khách đóng băng</b>: cùng hoàn cảnh, cùng lời từ chối, cùng một nỗi lo ẩn. Chấm: Niềm tin cuối 40% · Chốt bước tiếp theo 25% · Khai thác nỗi lo ẩn 20% · Hiệu quả 15%. ⛔ Vi phạm Luật vàng 6.2 là thua ngay.</p>' +
      '<div class="ph-tabs du-tabs" role="tablist">' + tab('arena', '⚔️ Trận đấu' + (hot ? ' <b class="du-hot">' + hot + '</b>' : '')) + tab('nb', '📒 Sổ tay') + '</div>' + body;
  };
  async function playDuel(id) {
    var d = D.list.filter(function (x) { return x.id === id; })[0]; if (!d) return;
    if (!open(d)) return toast('Trận đã hết hạn.', 'bad');
    var P = await plays(d, true); if (P[cl.uid]) return toast('Bạn đã gọi trận này rồi (mỗi người 1 lượt).', 'bad');
    startGame(d);
  }
  async function newSeed() {
    var pr = 'Tạo MỘT hồ sơ khách hàng HƯ CẤU (không dùng người thật) cho trận thi đấu luyện Telesale của nhà thuốc nam gia truyền, sản phẩm hỗ trợ hiếm muộn. Khách là vợ hoặc chồng trong cặp vợ chồng hiếm muộn, tên gọi kiểu "Chị Lan"/"Anh Hùng".\n' +
      'Trả về DUY NHẤT JSON: {"name": "", "age": số, "sit": "tình huống, tối đa 20 từ", "pers": "tính cách, tối đa 20 từ", "fam": "hoàn cảnh hai vợ chồng, tối đa 30 từ", "budget": "ngân sách", "obj": ["3–5 lời từ chối thực tế, mỗi câu tối đa 15 từ, ví dụ đắt quá, để hỏi chồng, uống nơi khác không ăn thua"], "hid": "một nỗi lo ẩn cụ thể chỉ nói khi được hỏi khéo, ví dụ sợ mẹ chồng biết, đã tốn 20 triệu nơi khác", "open": "câu khách nói khi nghe máy"}';
    try { return clean(await ai(pr, 'default', true)); } catch (e) { return null; }
  }
  function clean(j) {
    if (!j || typeof j !== 'object') return null;
    var s = function (v, n) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n); };
    var o = { name: s(j.name, 40), age: Math.max(18, Math.min(55, Math.round(+j.age) || 30)), sit: s(j.sit, 200), pers: s(j.pers, 200), fam: s(j.fam, 300), budget: s(j.budget, 120), obj: (Array.isArray(j.obj) ? j.obj : []).map(function (x) { return s(x, 160); }).filter(Boolean).slice(0, 5), hid: s(j.hid, 300), open: s(j.open, 160) || 'Alo, ai đấy ạ?' };
    return o.name && o.sit && o.hid && o.obj.length >= 2 ? o : null;
  }
  async function challenge() {
    var f = U.form; if (!f || f.busy) return;
    var to = ($('#du-to') || {}).value; if (!to) return toast('Hãy chọn đồng nghiệp để thách.', 'bad');
    var m = (D.mates || []).filter(function (x) { return x.id === to; })[0];
    f.to = to; f.busy = true; R.duel();
    var seed = (await newSeed()) || JSON.parse(JSON.stringify(PRESET[Math.floor(Math.random() * PRESET.length)]));
    U.form = null;
    startGame({ draft: true, mode: 'c', title: 'Thách đấu với ' + (m ? m.name : 'đồng nghiệp'), seed: seed, to: to, toName: m ? m.name : 'Đồng nghiệp' });
  }
  async function learn(btn) {
    var q = btn.getAttribute('data-q'), who = btn.getAttribute('data-who'); if (!q) return;
    var L = await notebook(); if (L.some(function (x) { return x.q === q; })) { toast('Câu này đã có trong sổ tay.', 'ok'); return; }
    var nx = [{ q: q.slice(0, 300), who: String(who || '').slice(0, 60), t: Date.now() }].concat(L).slice(0, 100);
    try { await fdb.doc('notes/' + cl.uid).set({ items: nx, updated: Date.now() }); D.nb = nx; btn.textContent = '✓ Đã lưu'; btn.disabled = true; toast('Đã lưu vào sổ tay.', 'ok'); }
    catch (e) { toast(perm(e) ? RULES : 'Không lưu được.', 'bad'); }
  }
  async function unlearn(i) {
    var L = (await notebook()).slice(); L.splice(i, 1);
    try { await fdb.doc('notes/' + cl.uid).set({ items: L, updated: Date.now() }); D.nb = L; R.duel(); } catch (e) { toast('Không xóa được.', 'bad'); }
  }

  /* ---------- Trang quản lý Đấu trường (Leader) ---------- */
  var M = { form: null, sel: '' };
  function seedForm() {
    var s = M.form.seed, inp = function (id, l, v, n) { return '<label class="ac-f"><span>' + l + '</span><input class="nm" id="' + id + '" maxlength="' + n + '" value="' + E(v) + '"></label>'; };
    return '<section class="bx du-form" id="du-sf"><h3>🏆 Tạo “Khách của tuần”</h3><p class="mu">Khách hoàn toàn hư cấu. Bấm “✨ AI gợi ý khách” rồi sửa lại cho sát thực tế của đội. Sau khi lưu, hồ sơ khách được đóng băng: ai vào gọi cũng gặp đúng khách này.</p>' +
      '<div class="ac"><button class="btn g sm" onclick="FBTQDuelUI.suggest()"' + (M.form.busy ? ' disabled' : '') + '>' + (M.form.busy ? 'AI đang tạo…' : '✨ AI gợi ý khách') + '</button><button class="btn g sm" onclick="FBTQDuelUI.preset()">🎲 Lấy khách mẫu</button></div>' +
      '<div class="rt-g">' + inp('sf-title', 'Tên trận', M.form.title, 80) + inp('sf-name', 'Tên gọi khách', s.name, 40) + '<label class="ac-f"><span>Tuổi</span><input class="nm" id="sf-age" type="number" min="18" max="55" value="' + E(s.age) + '"></label></div>' +
      inp('sf-sit', 'Tình huống', s.sit, 200) + inp('sf-pers', 'Tính cách', s.pers, 200) + inp('sf-fam', 'Hoàn cảnh hai vợ chồng', s.fam, 300) +
      '<div class="rt-g">' + inp('sf-budget', 'Ngân sách', s.budget, 120) + inp('sf-open', 'Câu khách nói khi nghe máy', s.open, 160) + '<label class="ac-f"><span>Thời hạn</span><select id="sf-days">' + [3, 5, 7, 14].map(function (n) { return '<option value="' + n + '"' + (n === M.form.days ? ' selected' : '') + '>' + n + ' ngày</option>'; }).join('') + '</select></label></div>' +
      '<label class="ac-f"><span>Lời từ chối cài sẵn (mỗi dòng 1 câu, 2–5 câu)</span><textarea id="sf-obj" rows="4" maxlength="800">' + E(s.obj.join('\n')) + '</textarea></label>' +
      '<label class="ac-f"><span>🔒 Nỗi lo ẩn (khách chỉ nói khi được hỏi khéo và đã tin)</span><textarea id="sf-hid" rows="2" maxlength="300">' + E(s.hid) + '</textarea></label>' +
      '<label class="tg"><input type="checkbox" id="sf-hide"' + (M.form.hide ? ' checked' : '') + '> Ẩn tên trên bảng xếp hạng (tránh áp lực, nhân viên chỉ thấy tên mình)</label>' +
      '<div class="ac"><button class="btn" onclick="FBTQDuelUI.save()">Đóng băng & mở trận</button><button class="btn g" onclick="FBTQDuelUI.cancel()">Hủy</button></div></section>';
  }
  function readSeed() {
    var v = function (id) { return (document.getElementById(id) || {}).value || ''; };
    return clean({ name: v('sf-name'), age: v('sf-age'), sit: v('sf-sit'), pers: v('sf-pers'), fam: v('sf-fam'), budget: v('sf-budget'), obj: v('sf-obj').split('\n'), hid: v('sf-hid'), open: v('sf-open') });
  }
  function keepForm() { if (!M.form) return; var s = readSeed(); var v = function (id) { return (document.getElementById(id) || {}).value; }; if (s) M.form.seed = s; if (v('sf-title') != null) M.form.title = v('sf-title'); M.form.days = +v('sf-days') || 7; M.form.hide = !!(document.getElementById('sf-hide') || {}).checked; }
  // Bản đồ điểm yếu + số liệu một trận "Khách của tuần"
  function stats(d, P) {
    var L = Object.keys(P).map(function (k) { return P[k]; }), n = L.length; if (!n) return null;
    var pc = function (x) { return Math.round(x / n * 100); };
    var obj = d.seed.obj.map(function (o, i) { var r = L.filter(function (p) { return (p.objs || []).some(function (x) { return x.i === i && x.raised; }); }), f = r.filter(function (p) { return (p.objs || []).some(function (x) { return x.i === i && x.raised && !x.ok; }); }); return { o: o, r: r.length, f: f.length }; });
    var stg = STAGES.map(function () { return { s: 0, n: 0 }; });
    L.forEach(function (p) { var prev = p.tr.b; p.tr.p.forEach(function (x) { if (typeof x.v !== 'number') return; if (typeof x.st === 'number') { stg[x.st].s += x.v - prev; stg[x.st].n++; } prev = x.v; }); });
    var worst = stg.map(function (x, i) { return { i: i, a: x.n ? x.s / x.n : 0, n: x.n }; }).filter(function (x) { return x.n; }).sort(function (a, b) { return a.a - b.a; })[0];
    return { n: n, avg: Math.round(L.reduce(function (s, p) { return s + p.total; }, 0) / n), found: pc(L.filter(function (p) { return p.found; }).length), foul: pc(L.filter(function (p) { return p.foul; }).length), next: pc(L.filter(function (p) { return p.next >= 2; }).length), obj: obj, worst: worst };
  }
  function statsHTML(d, s) {
    if (!s) return '<p class="mu">Chưa có ai gọi trận này.</p>';
    var weak = s.obj.filter(function (x) { return x.r; }).sort(function (a, b) { return b.f / b.r - a.f / a.r; });
    return '<div class="du-kp"><div><b>' + s.n + '</b><small>người đã gọi</small></div><div><b>' + s.avg + '</b><small>điểm TB</small></div><div><b>' + s.found + '%</b><small>khai thác nỗi lo ẩn</small></div><div><b>' + s.next + '%</b><small>chốt được bước tiếp theo</small></div><div class="' + (s.foul ? 'bad' : '') + '"><b>' + s.foul + '%</b><small>vi phạm 6.2</small></div></div>' +
      '<h4>🗺 Bản đồ điểm yếu của đội</h4><ul class="du-weak">' + (weak.length ? weak.map(function (x) { var p = Math.round(x.f / x.r * 100); return '<li><span>“' + E(x.o) + '”</span><span class="du-wb"><i style="width:' + p + '%"></i></span><b>' + p + '%</b><small>' + x.f + '/' + x.r + ' người gặp lời từ chối này chưa xử lý được</small></li>'; }).join('') : '<li class="mu">AI chưa ghi nhận lời từ chối nào.</li>') + '</ul>' +
      (s.worst && s.worst.a < 0 ? '<p class="du-tip">📌 Đội mất niềm tin nhiều nhất ở giai đoạn <b>' + STAGES[s.worst.i] + '</b> (TB ' + Math.round(s.worst.a) + ' mỗi lượt). ' + (weak[0] && weak[0].f ? 'Gợi ý chủ đề đào tạo tuần sau: xử lý lời từ chối “' + E(weak[0].o) + '”.' : '') + '</p>' : (weak[0] && weak[0].f ? '<p class="du-tip">📌 Gợi ý chủ đề đào tạo tuần sau: xử lý lời từ chối “' + E(weak[0].o) + '”.</p>' : ''));
  }
  R.m_duel = async function () {
    if (!lead()) { go('duel'); return; }
    $('#v').innerHTML = hd('Đấu trường (quản lý)') + '<div class="card" aria-busy="true"><span class="skel"></span><span class="skel"></span></div>';
    try { await load(true); } catch (e) { $('#v').innerHTML = hd('Đấu trường (quản lý)') + '<div class="card">' + (perm(e) ? 'Chưa đọc được Đấu trường. Hãy cập nhật Firestore Rules mới nhất (có phần duels).' : 'Không tải được.') + '</div>'; return; }
    if (page !== 'm_duel') return;
    var W = D.list.filter(function (d) { return d.mode === 'w'; }), S2 = [];
    for (var i = 0; i < W.length; i++) S2.push(stats(W[i], await plays(W[i])));
    var C = D.list.filter(function (d) { return d.mode === 'c'; }); await mates();
    if (page !== 'm_duel') return;
    var sel = W.filter(function (d) { return d.id === M.sel; })[0] || W[0], si = sel ? W.indexOf(sel) : -1;
    var trend = W.map(function (d, i) { return { d: d, s: S2[i] }; }).filter(function (x) { return x.s; }).reverse();
    $('#v').innerHTML = hd('Đấu trường (quản lý)') +
      '<p class="sub" style="margin:-6px 0 12px">Tạo “Khách của tuần” cho cả phòng gọi, xem bảng xếp hạng, bản đồ điểm yếu và tiến bộ qua từng tuần. Khách hoàn toàn hư cấu, không dùng dữ liệu khách thật.</p>' +
      (M.form ? seedForm() : '<div class="ac" style="margin-bottom:14px"><button class="btn" onclick="FBTQDuelUI.newWeek()">+ Tạo Khách của tuần</button><button class="btn g" onclick="go(\'duel\')">Vào Đấu trường (chơi thử)</button></div>') +
      (sel ? '<section class="bx"><div class="dp-h"><div><h3>' + E(sel.title) + '</h3><p>' + pub(sel.seed) + ' · ' + (open(sel) ? left(sel.deadline) : 'đã kết thúc ' + fmtD(sel.deadline)) + '</p></div>' +
        (W.length > 1 ? '<select onchange="FBTQDuelUI.sel(this.value)" aria-label="Chọn trận">' + W.map(function (d) { return '<option value="' + E(d.id) + '"' + (d === sel ? ' selected' : '') + '>' + E(d.title) + ' · ' + fmtD(d.t) + '</option>'; }).join('') + '</select>' : '') + '</div>' +
        '<details class="rt-cfg"><summary>Hồ sơ khách đóng băng</summary><p><b>Tính cách:</b> ' + E(sel.seed.pers) + '<br><b>Hoàn cảnh:</b> ' + E(sel.seed.fam) + '<br><b>Ngân sách:</b> ' + E(sel.seed.budget) + '<br><b>Lời từ chối:</b> ' + sel.seed.obj.map(function (o) { return '“' + E(o) + '”'; }).join(' · ') + '<br><b>🔒 Nỗi lo ẩn:</b> ' + E(sel.seed.hid) + '</p></details>' +
        statsHTML(sel, S2[si]) +
        '<div class="ac"><label class="tg"><input type="checkbox"' + (sel.hide ? ' checked' : '') + ' onchange="FBTQDuelUI.hide(\'' + E(sel.id) + '\',this.checked)"> Ẩn tên trên bảng xếp hạng</label>' + (open(sel) ? '<button class="btn g sm" onclick="FBTQDuelUI.close(\'' + E(sel.id) + '\')">Kết thúc sớm</button>' : '') + '<button class="btn danger-g sm" onclick="FBTQDuelUI.del(\'' + E(sel.id) + '\')">Xóa trận</button></div></section>' +
        boardHTML(sel, D.plays[sel.id] || {}) : '<div class="dash-empty"><b>Chưa có Khách của tuần</b><p>Bấm “+ Tạo Khách của tuần” để bắt đầu.</p></div>') +
      (trend.length ? '<section class="bx"><h3>📈 Tiến bộ theo tuần</h3><p class="mu">Mỗi dòng là một “Khách của tuần”. Khách khác nhau nên so sánh mang tính xu hướng.</p><div class="tbw"><table class="tb dt"><thead><tr><th>Trận</th><th>Ngày</th><th>Số người</th><th>Điểm TB</th><th>Khai thác nỗi lo ẩn</th><th>Vi phạm 6.2</th></tr></thead><tbody>' +
        trend.map(function (x) { return '<tr><td>' + E(x.d.title) + '</td><td>' + fmtD(x.d.t) + '</td><td>' + x.s.n + '</td><td><b>' + x.s.avg + '</b></td><td>' + x.s.found + '%</td><td>' + x.s.foul + '%</td></tr>'; }).join('') + '</tbody></table></div></section>' : '') +
      '<section class="bx"><h3>⚔️ Thách đấu 1v1 gần đây</h3>' + (C.length ? '<ul class="du-l">' + C.slice(0, 20).map(function (d) { return '<li class="du-li"><div><b>' + E(d.fromName) + ' ⚔️ ' + E(d.toName) + '</b><small>' + fmtD(d.t) + ' · ' + (open(d) ? left(d.deadline) : 'đã đóng') + '</small></div><button class="btn g sm" onclick="FBTQDuel.review(\'' + E(d.id) + '\',\'' + E(d.from) + '\',\'' + E(d.to) + '\')">Xem</button></li>'; }).join('') + '</ul>' : '<p class="mu">Chưa có trận thách đấu nào.</p>') + '</section>';
  };
  window.FBTQDuelUI = {
    newWeek: function () { M.form = { seed: JSON.parse(JSON.stringify(PRESET[0])), title: 'Khách của tuần ' + new Date().toLocaleDateString('vi-VN'), days: 7, hide: false }; R.m_duel(); },
    preset: function () { keepForm(); var i = (PRESET.findIndex(function (p) { return p.name === M.form.seed.name; }) + 1) % PRESET.length; M.form.seed = JSON.parse(JSON.stringify(PRESET[i])); R.m_duel(); },
    suggest: async function () { keepForm(); M.form.busy = true; R.m_duel(); var s = await newSeed(); if (!M.form) return; M.form.busy = false; if (s) { M.form.seed = s; toast('AI đã gợi ý một khách mới. Hãy đọc lại và sửa cho sát thực tế.', 'ok'); } else toast('AI chưa tạo được khách, hãy thử lại hoặc lấy khách mẫu.', 'bad'); R.m_duel(); },
    cancel: function () { M.form = null; R.m_duel(); },
    sel: function (id) { M.sel = id; R.m_duel(); },
    save: async function () {
      keepForm(); var s = readSeed(); if (!s) return toast('Cần đủ tên khách, tình huống, ít nhất 2 lời từ chối và nỗi lo ẩn.', 'bad');
      var title = String(M.form.title || '').trim().slice(0, 80) || 'Khách của tuần';
      var dd = { mode: 'w', title: title, seed: s, t: Date.now(), deadline: Date.now() + (M.form.days || 7) * DAY, by: cl.uid, byName: st.name, hide: !!M.form.hide };
      try { var ref = fdb.collection('duels').doc(); await ref.set(dd); M.form = null; M.sel = ref.id; toast('Đã mở trận “' + title + '” cho cả phòng.', 'ok'); }
      catch (e) { toast(perm(e) ? RULES : 'Không lưu được.', 'bad'); }
      R.m_duel();
    },
    hide: async function (id, on) { try { await fdb.doc('duels/' + id).update({ hide: !!on }); toast(on ? 'Đã ẩn tên trên bảng xếp hạng.' : 'Đã hiện tên trên bảng xếp hạng.', 'ok'); } catch (e) { toast(perm(e) ? RULES : 'Không lưu được.', 'bad'); } R.m_duel(); },
    close: async function (id) { if (!(await ask('Kết thúc trận ngay bây giờ? Nhân viên chưa gọi sẽ không vào được nữa.', { title: 'Kết thúc sớm', ok: 'Kết thúc' }))) return; try { await fdb.doc('duels/' + id).update({ deadline: Date.now() - 1 }); } catch (e) { toast(perm(e) ? RULES : 'Không lưu được.', 'bad'); } R.m_duel(); },
    del: async function (id) { if (!(await ask('Xóa trận này? Bảng xếp hạng của trận sẽ không hiện nữa.', { title: 'Xóa trận', ok: 'Xóa', danger: 1 }))) return; try { await fdb.doc('duels/' + id).delete(); M.sel = ''; toast('Đã xóa trận.', 'ok'); } catch (e) { toast(perm(e) ? RULES : 'Không xóa được.', 'bad'); } R.m_duel(); }
  };

  /* ---------- Menu, trang chủ, chuông ---------- */
  if (typeof ICO !== 'undefined' && !ICO.duel) ICO.duel = 'M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M9.5 6.5L13 3h3v3l-3.5 3.5M5 14l4 4M7 17l-3 3';
  if (typeof nav !== 'undefined' && !nav.some(function (x) { return x[0] === 'duel'; })) { var at = nav.findIndex(function (x) { return x[0] === 'prac'; }); nav.splice(at < 0 ? nav.length : at + 1, 0, ['duel', 'Đấu trường']); }
  if (typeof MN !== 'undefined' && !MN.some(function (x) { return x[0] === 'm_duel'; })) { var at2 = MN.findIndex(function (x) { return x[0] === 'm_staff'; }); MN.splice(at2 < 0 ? MN.length : at2 + 1, 0, ['m_duel', 'Đấu trường']); }
  if (typeof NI !== 'undefined') { NI.duel = 'duel'; NI.m_duel = 'duel'; }
  var _home = R.home;
  R.home = function () {
    var r = _home.apply(this, arguments);
    var T = D.at ? toMe().filter(function (d) { return !(D.plays[d.id] || {})[cl.uid]; }) : [];
    var k = document.querySelector('#v .dk');
    if (k && T.length && !document.getElementById('du-card')) k.insertAdjacentHTML('afterend', '<section class="bx du-card" id="du-card"><div><b>⚔️ Bạn có ' + T.length + ' lời thách đấu</b><small>' + E(T[0].fromName) + ' thách bạn · ' + left(T[0].deadline) + '</small></div><button class="btn sm" onclick="go(\'duel\')">Vào Đấu trường</button></section>');
    return r;
  };
  window.FBTQDuel = {
    say: say, end: end, quit: quit, play: playDuel, learn: learn, unlearn: unlearn, challenge: challenge,
    newc: async function () { U.form = { to: '' }; U.tab = 'arena'; await mates(); R.duel(); },
    cancel: function () { U.form = null; R.duel(); },
    tab: function (k) { U.tab = k; R.duel(); },
    board: async function (id) { var d = D.list.filter(function (x) { return x.id === id; })[0]; if (!d) return; var P = await plays(d, true); var w = document.getElementById('du-board'); if (w) w.remove(); var c = document.querySelector('.du-wg'); if (c) c.insertAdjacentHTML('afterend', boardHTML(d, P)); var b = document.getElementById('du-board'); if (b) b.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    review: async function (id, a, b) { if (!D.list.some(function (x) { return x.id === id; })) { try { await load(true); } catch (e) {} } RES = { id: id, a: a || cl.uid, b: b || null }; page = 'duelres'; $('#nav').innerHTML = navHTML(lead() && mgrMode() ? 'm_duel' : 'duel'); R.duelres(); scrollTo(0, 0); },
    vs: function (uid) { if (RES) { RES.b = uid; R.duelres(); } },
    load: async function (force) { try { await load(force); var T = toMe(); for (var i = 0; i < T.length; i++) await plays(T[i]); var my = D.list.filter(function (d) { return d.mode === 'c' && d.from === cl.uid; }).slice(0, 10); for (var j = 0; j < my.length; j++) await plays(my[j]); if (page === 'home' && !document.getElementById('du-card')) R.home(); } catch (e) {} },
    items: function () {
      var L = []; if (!D.at || !cl.uid) return L;
      toMe().forEach(function (d) { if (!(D.plays[d.id] || {})[cl.uid]) L.push({ k: 'duel', t: d.t, ic: '⚔️', title: d.fromName + ' thách đấu bạn', body: 'Gọi cùng khách ' + d.seed.name + ' · ' + left(d.deadline), id: d.id }); });
      D.list.forEach(function (d) {
        if (d.mode === 'w' && open(d) && d.by !== cl.uid) L.push({ k: 'duelw', t: d.t, ic: '🏆', title: 'Khách của tuần: ' + d.title, body: d.seed.name + ', ' + d.seed.age + ' tuổi · ' + d.seed.sit, id: d.id });
        if (d.mode === 'c' && d.from === cl.uid) { var P = D.plays[d.id] || {}, o = P[d.to]; if (o && P[cl.uid]) L.push({ k: 'duelr', t: o.t, ic: '🎙', title: d.toName + ' đã gọi xong trận thách đấu', body: 'Kết quả đã mở · ' + verdict(P[cl.uid], o).t + ' ' + P[cl.uid].total + '–' + o.total, id: d.id }); }
      });
      return L;
    },
    act: function (x) { if (x.k === 'duelr') return FBTQDuel.review(x.id); go('duel'); },
    _score: score, _verdict: verdict, _foul: foulOf, _clean: clean
  };
})();
