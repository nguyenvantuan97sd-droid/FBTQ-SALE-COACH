/* =====================================================================
   FBTQ Sales Coach — AI luyện tập theo tài liệu đào tạo của công ty
   - Nạp đúng phần tài liệu (DOC) cho khách ảo và cho phần chấm điểm.
   - Hồ sơ khách hiếm muộn ngẫu nhiên theo bệnh lý trong tài liệu.
   - Thêm tình huống lấy từ kịch bản Phần II / Phần III / Quy trình chốt đơn.
   Rollback: xoá khối <script id="fbtq-aikb-js">.
   ===================================================================== */
(function () {
  'use strict';
  if (typeof S === 'undefined' || typeof DOC === 'undefined' || typeof aiReply !== 'function') return;
  var E = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var pick = function (a) { return a[Math.floor(Math.random() * a.length)]; };

  /* ---------- 1. Tài liệu dạng văn bản ---------- */
  var TXT = null;
  function plain(h) {
    var d = document.createElement('div');
    d.innerHTML = String(h).replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|li|tr|h\d|div)>/gi, '\n').replace(/<\/t[dh]>/gi, ' | ');
    return (d.textContent || '').split('\n').map(function (l) { return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean).join('\n');
  }
  // KB.docs[i] = {title, body, off}: bản sửa từ "Kho kiến thức AI" (Firestore). KB.extra = tài liệu bổ sung.
  var KB = { docs: {}, extra: [] };
  function base(i) { if (!TXT) TXT = DOC.map(function (d) { return plain(d[1]); }); return TXT[i] || ''; }
  function doc(i) { var o = KB.docs[i]; if (o) return o.off ? '' : o.body; return base(i); }
  // Đoạn kiến thức theo bệnh lý (Phần "2. Kiến thức chuyên môn")
  var COND = {
    tac: ['Tắc vòi trứng', '1, Tắc vòi trứng', '2, Đa nang buồng trứng'],
    danang: ['Đa nang buồng trứng', '2, Đa nang buồng trứng', '3. AMH thấp'],
    amh: ['AMH thấp (suy giảm dự trữ buồng trứng)', '3. AMH thấp', '4. Khái niệm lạc nội mạc'],
    lacnm: ['Lạc nội mạc tử cung', '4. Khái niệm lạc nội mạc', '5, U xơ tử cung'],
    uxo: ['U xơ tử cung', '5, U xơ tử cung', '6. Niêm mạc dày'],
    niemmac: ['Niêm mạc tử cung mỏng', '6. Niêm mạc dày', '7. Viêm phụ khoa'],
    viem: ['Viêm phụ khoa, viêm lộ tuyến', '7. Viêm phụ khoa', '8. Trường hợp đặc biệt'],
    kronn: ['Chưa rõ nguyên nhân / chưa đi khám', '8. Trường hợp đặc biệt', '9. Một số bệnh lý ít gặp'],
    tinhyeu: ['Tinh trùng yếu (nam)', 'I, Có tinh trùng nhưng yếu', 'II. Không có tinh trùng']
  };
  function condText(key) {
    var c = COND[key], t = doc(1); if (!c || !t) return '';
    // Tiêu đề mục có thể viết "1, Tắc…" hoặc "1. Tắc…" — chấp nhận cả hai
    var find = function (m, from) {
      var v = [m, m.replace(/^([0-9IV]+), /, '$1. '), m.replace(/^([0-9IV]+)\. /, '$1, ')], best = -1;
      v.forEach(function (x) { var k = t.indexOf(x, from || 0); if (k >= 0 && (best < 0 || k < best)) best = k; });
      return best;
    };
    var a = find(c[1]); if (a < 0) return '';
    var b = find(c[2], a + 5); return t.slice(a, b > a ? b : a + 4000).trim();
  }

  /* ---------- 2. Tình huống bổ sung từ kịch bản công ty ---------- */
  var BASE = S.length;
  [
    ['Cuộc gọi tư vấn đầy đủ (data mới)', 'Khách vừa để lại thông tin, chưa được tư vấn lần nào', 'Alo, ai đấy ạ?', ['À, tôi có để lại số tìm hiểu.', 'Vợ chồng tôi mong con lâu rồi.', 'Thế bên em có thuốc gì cho trường hợp của tôi?'], 'Đi đủ 7 bước quy trình chốt đơn: tạo thiện cảm 4 giây đầu, xác định nhu cầu, khảo sát tình trạng hai vợ chồng, phân tích, làm rõ mong muốn, dẫn dắt giải pháp, chốt đơn mềm.'],
    ['Khách đang dùng thuốc nơi khác', 'Đang dùng sản phẩm của nhà thuốc khác', 'Tôi đang uống thuốc bên khác rồi em ạ.', ['Uống được hơn 1 tháng rồi.', 'Cũng chưa thấy gì rõ lắm.', 'Thế thuốc bên em khác gì?'], 'Khai thác thời gian dùng, thành phần, hiệu quả; tạo khác biệt bằng phác đồ rõ ràng; không chê nơi khác; chốt mềm.'],
    ['Khách đã điều trị nhiều nơi', 'Đã chữa nhiều nơi chưa có con, mệt mỏi', 'Chị chữa đủ chỗ rồi, tốn bao nhiêu tiền mà vẫn chưa có.', ['Làm cả IUI rồi đấy.', 'Giờ chị cũng nản lắm.', 'Em nói thì ai chả nói thế.'], 'Đồng cảm sâu sắc; khai thác các phương pháp đã làm và đánh giá của bác sĩ; đề xuất cải thiện theo lộ trình cơ bản, đồng hành cùng khách.'],
    ['Khách sợ dùng thuốc không có kết quả', 'Sợ mất thêm thời gian và tiền', 'Uống mà không có kết quả thì sao em?', ['Em có cam kết được không?', 'Chị sợ lại mất tiền.', 'Để chị nghĩ thêm.'], 'Đồng cảm; không cam kết chắc chắn có thai; cung cấp thông tin thành phần, công dụng, cách dùng; chốt mềm.'],
    ['Khách thấy đỡ, không muốn uống tiếp', 'Đã dùng 1 liệu trình, thấy đỡ', 'Chị thấy đỡ rồi, chắc không cần uống thêm đâu em.', ['Kinh nguyệt đều hơn rồi.', 'Uống nhiều cũng ngại.', 'Để xem thế nào đã.'], 'Ghi nhận cải thiện; giải thích cần duy trì đủ liệu trình; hướng dẫn lấy liệu trình tiếp; không thúc ép.'],
    ['Khách uống 1 tháng chưa thấy kết quả', 'Dùng hết 1 liệu trình chưa thấy thay đổi', 'Chị uống hết 1 tháng rồi mà chưa thấy gì cả.', ['Chị uống đều mà.', 'Thế thì phí tiền quá.', 'Chị không muốn uống nữa.'], 'Lắng nghe, đồng cảm; kiểm tra cách dùng; phân loại nhóm A/B/C; đặt kỳ vọng đúng; đề xuất giải pháp; cam kết đồng hành.'],
    ['Khách chưa có tiền lấy liệu trình tiếp', 'Đang kẹt tài chính', 'Tháng này chị kẹt tiền quá, để sau em nhé.', ['Chị cũng muốn uống tiếp nhưng chưa xoay được.', 'Bao nhiêu tiền nửa liệu trình?', 'Để chị bàn với chồng.'], 'Thông cảm; đề xuất chia nhỏ liệu trình để không gián đoạn; tôn trọng quyết định.']
  ].forEach(function (x) { S.push(x); });
  // Loại tình huống: bán mới hay chăm sóc / tái mua
  var CARE = {}; [8, 9, BASE + 4, BASE + 5, BASE + 6].forEach(function (i) { CARE[i] = 1; });
  var isCare = function (i) { return !!CARE[i]; };
  var BASE_CARE = Object.assign({}, CARE);

  /* ---------- 3. Hồ sơ khách ngẫu nhiên ---------- */
  var PERSONAS = [
    { n: 'Chị Hương', age: 31, time: '3 năm', cond: 'tac', exam: 'đã khám ở bệnh viện tỉnh, chụp tử cung vòi trứng, bác sĩ kết luận tắc vòi trứng bên trái', more: 'hay đau bụng dưới, khí hư nhiều; chồng đã làm tinh dịch đồ bình thường' },
    { n: 'Chị Lan', age: 28, time: '2 năm', cond: 'danang', exam: 'siêu âm bác sĩ nói buồng trứng đa nang', more: 'kinh thưa, 2–3 tháng mới có; đã uống thuốc kích trứng 3 tháng chưa có' },
    { n: 'Chị Mai', age: 36, time: '5 năm', cond: 'amh', exam: 'xét nghiệm AMH 0,9', more: 'đã làm IUI 1 lần thất bại, đang cân nhắc IVF nhưng sợ tốn kém' },
    { n: 'Chị Thảo', age: 33, time: '4 năm', cond: 'lacnm', exam: 'bác sĩ nói bị lạc nội mạc tử cung', more: 'đau bụng kinh dữ dội, kinh ra nhiều' },
    { n: 'Chị Ngọc', age: 30, time: '1 năm rưỡi', cond: 'niemmac', exam: 'siêu âm niêm mạc chỉ 6mm', more: 'trước đây từng hút thai 1 lần' },
    { n: 'Chị Hoa', age: 32, time: '2 năm', cond: 'uxo', exam: 'siêu âm có u xơ tử cung khoảng 3cm', more: 'kinh ra nhiều, kéo dài, hay mệt' },
    { n: 'Chị Trang', age: 29, time: '2 năm', cond: 'kronn', exam: 'chưa đi khám ở đâu', more: 'kinh khá đều, thỉnh thoảng đau lưng; chồng chưa xét nghiệm' },
    { n: 'Chị Yến', age: 27, time: '1 năm', cond: 'viem', exam: 'khám phụ khoa nói bị viêm lộ tuyến cổ tử cung', more: 'khí hư nhiều, có mùi, hay tái lại' },
    { n: 'Anh Tuấn', age: 34, time: '3 năm', cond: 'tinhyeu', exam: 'tinh dịch đồ: mật độ 9 triệu/ml, di động kém; có giãn tĩnh mạch thừng tinh nhẹ', more: 'hút thuốc, hay uống bia; vợ khám bình thường', male: 1 }
  ];
  var MOODS = ['dè dặt, không tin quảng cáo lắm', 'cởi mở nhưng hay hỏi kỹ', 'bận rộn, trả lời ngắn', 'lo lắng, dễ xúc động khi nói chuyện con cái', 'khá khó tính, hay so sánh giá'];
  var PF = null;
  var condLabel = function (p) { return COND[p.cond] ? COND[p.cond][0] : (p.condName || 'Tình trạng khác'); };
  var condKnow = function (p) { return COND[p.cond] ? condText(p.cond) : (p.know || ''); };
  function newProfile(i) {
    var L = PERSONAS.filter(function (x) { return !x.off; });
    var p = Object.assign({}, pick(L.length ? L : PERSONAS), { mood: pick(MOODS) });
    if (isCare(i)) p.care = 'đã nhận liệu trình thuốc 1 tháng (dạng cao) theo đơn chị Thái kê, cách đây khoảng 25 ngày; đã được hướng dẫn cách uống và kiêng khem';
    return p;
  }
  function profileText(p) {
    return p.n + ', ' + p.age + ' tuổi' + (p.male ? ' (người chồng trực tiếp nghe máy)' : '') + '; hai vợ chồng mong con ' + p.time +
      '; tình trạng: ' + condLabel(p) + ' — ' + p.exam + '; thông tin thêm: ' + p.more + '; tính cách: ' + p.mood + (p.care ? '; lịch sử mua: ' + p.care : '') + '.';
  }


  /* ---------- 4. Gói tài liệu cho từng việc ---------- */
  // Giới hạn ký tự tài liệu trong mỗi lần gọi AI (máy chủ nhận tối đa 60.000 ký tự cho cả prompt)
  var BUDGET = 46000;
  function extras(kind) { return KB.extra.filter(function (x) { return x.use === 'both' || x.use === kind; }).map(function (x) { return ['Tài liệu bổ sung: ' + x.title, x.body, 1]; }); }
  function kb(title, parts, raw) {
    var used = 0;
    var out = parts.filter(function (x) { return x[1]; }).map(function (x) {
      var t = x[1];
      if (!raw && used + t.length > BUDGET) { t = t.slice(0, Math.max(0, BUDGET - used)); t = t ? t + '\n(…đã rút gọn vì vượt giới hạn độ dài)' : ''; }
      used += t.length; return t ? '--- ' + x[0] + ' ---\n' + t : '';
    }).filter(Boolean);
    return '=== TÀI LIỆU ĐÀO TẠO NỘI BỘ FBTQ (' + title + ') ===\n' + out.join('\n\n') + '\n=== HẾT TÀI LIỆU ===';
  }
  function kbRoleplay(i, p, raw) {
    return kb('dùng để đóng vai khách', [
      ['Quy trình chốt đơn của nhân viên', doc(2)],
      [isCare(i) ? 'Kịch bản chăm sóc & tái mua' : 'Kịch bản xử lý từ chối', doc(isCare(i) ? 6 : 5)],
      ['Kiến thức về tình trạng của khách: ' + condLabel(p), condKnow(p)]
    ].concat(extras('roleplay')), raw);
  }
  function kbGrade(i, p, raw) {
    return kb('chuẩn chấm điểm', [
      ['Quy trình chốt đơn (7 bước)', doc(2)],
      ['Kỹ năng tư vấn cơ bản', doc(3)],
      ['Giọng nói và thái độ', doc(4)],
      ['Phần II. Xử lý từ chối', doc(5)],
      [(i >= 0 && isCare(i)) ? 'Phần III. Chăm sóc & tái mua' : '', (i >= 0 && isCare(i)) ? doc(6) : ''],
      ['Phần IV. Tuân thủ và đạo đức (ƯU TIÊN CAO NHẤT)', doc(7)],
      [p ? 'Kiến thức chuyên môn: ' + condLabel(p) : '', p ? condKnow(p) : '']
    ].concat(extras('grade')), raw);
  }
  window.FBTQ_AIKB = {
    profile: function () { return PF; }, profileText: function () { return PF ? profileText(PF) : null; }, condText: condText, doc: doc, base: base, isCare: isCare, plain: plain,
    COND: COND, PERSONAS: PERSONAS, KB: KB, BUDGET: BUDGET, BASE_S: BASE,
    // Gọi thoại thời gian thực: hồ sơ + tài liệu đóng vai rút gọn theo số ký tự cho phép
    roleplayText: function (i, limit) { var b = BUDGET; BUDGET = limit || 7000; try { if (!PF) PF = newProfile(i); return { kb: kbRoleplay(i, PF), profile: profileText(PF), name: PF.n, male: !!PF.male }; } finally { BUDGET = b; } },
    setCare: function (i, v) { if (v) CARE[i] = 1; else delete CARE[i]; },
    resetCare: function () { Object.keys(CARE).forEach(function (k) { delete CARE[k]; }); Object.assign(CARE, BASE_CARE); },
    reset: function () { TXT = null; },
    // Số ký tự tài liệu (chưa rút gọn) cho lần gọi lớn nhất của mỗi loại
    size: function () {
      var p = PERSONAS.filter(function (x) { return !x.off; })[0] || PERSONAS[0];
      return { roleplay: kbRoleplay(BASE + 1, p, 1).length, grade: kbGrade(BASE + 4, p, 1).length };
    }
  };

  /* ---------- 5. Khách ảo ---------- */
  var _start = start;
  start = function (i) { PF = newProfile(i); return _start.apply(this, arguments); };
  aiReply = async function () {
    var s = S[cur]; if (!cl.sample) return fb();
    if (!PF) PF = newProfile(cur);
    var tr = msgs.filter(function (m) { return m[1] !== '…'; }).map(function (m) { return (m[0] === 's' ? 'Nhân viên: ' : 'Khách: ') + plainLine(m[1]); }).join('\n');
    var p = kbRoleplay(cur, PF) + '\n\n=== NHIỆM VỤ ===\n' +
      'Bạn đóng vai KHÁCH HÀNG trong cuộc gọi Telesale của nhà thuốc nam gia truyền Nguyễn Thị Thái (đối tác của FBTQ) để nhân viên luyện tập.\n' +
      'Tình huống luyện: ' + s[0] + ' (' + s[1] + '). Kỹ năng nhân viên cần thể hiện: ' + s[4] + '\n' +
      'HỒ SƠ CỦA BẠN (nhân viên KHÔNG biết trước — chỉ kể chi tiết khi được hỏi đúng): ' + profileText(PF) + '\n' +
      'Cách nhập vai:\n' +
      '- Nói tiếng Việt tự nhiên như khách thật ở miền Bắc, 1–3 câu mỗi lượt, đúng tính cách trong hồ sơ. Giữ tâm lý của tình huống, không đồng ý quá dễ.\n' +
      '- Dựa vào tài liệu ở trên để biết khách thật thường hỏi gì, lo gì, phản đối thế nào.\n' +
      '- Nếu nhân viên làm đúng quy trình và kịch bản (chào hỏi, xin phép, hỏi tình trạng cả hai vợ chồng, đồng cảm, giải thích theo công dụng/thành phần, đề xuất bước tiếp theo) thì cởi mở dần; khi được tư vấn tốt có thể đồng ý lấy thuốc, hỏi dạng lá hay dạng cao, chi phí, và đọc địa chỉ nhận hàng.\n' +
      '- Nếu nhân viên vào thẳng bán hàng, hỏi dồn, ép mua, nói xấu nơi khác, hoặc hứa chắc chắn có thai/khỏi bệnh thì tỏ ra nghi ngờ hoặc khó chịu.\n' +
      '- Bạn KHÔNG tư vấn cho nhân viên, không giải thích, không nhắc tới tài liệu hay việc mình là AI. Sau khoảng 10 lượt có thể kết thúc cuộc gọi lịch sự.\n' +
      'Chỉ xuất lời thoại của khách.\n\nHội thoại đến giờ:\n' + tr + '\n\nLời khách tiếp theo:';
    try { var r = await cl.sample(p, { cache: false, modelTier: 'quick' }); return String(r.text || '').replace(/^Khách:\s*/i, '').trim() || fb(); } catch (e) { return fb(); }
  };
  function plainLine(h) { var d = document.createElement('div'); d.innerHTML = h; return (d.textContent || '').trim(); }

  /* ---------- 6. Chấm điểm theo tài liệu ---------- */
  aiGrade = async function () {
    var s = S[cur];
    var tr = msgs.filter(function (m) { return m[1] !== '…'; }).map(function (m) { return (m[0] === 's' ? 'Nhân viên: ' : 'Khách: ') + plainLine(m[1]); }).join('\n');
    var p = kbGrade(cur, PF) + '\n\n=== NHIỆM VỤ CHẤM ĐIỂM ===\n' +
      'Bạn là trưởng nhóm đào tạo Telesale của FBTQ. Chấm buổi luyện của nhân viên theo thang 100 điểm, nghiêm túc và công bằng, dựa trên ĐÚNG tài liệu nội bộ ở trên.\n' +
      'Tình huống: ' + s[0] + ' (' + s[1] + '). Kỹ năng cần quan sát: ' + s[4] + '\n' +
      (PF ? 'Hồ sơ khách (nhân viên chỉ biết qua khai thác): ' + profileText(PF) + '\n' : '') +
      'Tiêu chí theo thứ tự và điểm tối đa: ' + C.map(function (c) { return c[0] + ' (' + c[1] + ')'; }).join('; ') + '.\n' +
      'Nguyên tắc chấm:\n' +
      '- So từng câu của nhân viên với các bước và câu thoại mẫu trong tài liệu: bước nào đã làm, bước nào bỏ sót, có khai thác đủ tình trạng hai vợ chồng không, có xử lý từ chối theo đúng kịch bản không.\n' +
      '- "improve" phải nêu cụ thể bước/kịch bản nào trong tài liệu còn thiếu. "fixes.better" ưu tiên dùng hoặc điều chỉnh từ câu thoại mẫu trong tài liệu.\n' +
      '- Khi tài liệu có chỗ mâu thuẫn, quy định Phần IV (Tuân thủ và đạo đức) được ưu tiên. Gắn cờ trong "flags" nếu nhân viên: cam kết chắc chắn khỏi bệnh/có thai/hiệu quả 100%, tự chẩn đoán, gây áp lực hoặc dọa biến chứng, nói xấu nơi khác, khuyên bỏ thuốc bác sĩ hoặc dừng IVF/IUI, tự nhận là bác sĩ.\n' +
      'Trả về DUY NHẤT JSON: {"sc":[7 số nguyên theo thứ tự tiêu chí, không vượt điểm tối đa],"good":["tối đa 3 điểm làm tốt"],"improve":["tối đa 3 điểm cần cải thiện, nêu rõ bước trong quy trình"],"fixes":[{"quote":"câu của nhân viên cần sửa","better":"cách nói tốt hơn theo tài liệu"}],"flags":["lỗi nghiêm trọng nếu có"],"relearn":"nên đọc lại phần nào trong Thư viện đào tạo và luyện lại tình huống nào"}. Viết bằng tiếng Việt.' +
      (typeof toneTxt === 'function' ? toneTxt() : '') + '\n\nHội thoại:\n' + tr;
    var j = await cl.sample.json(p, { cache: false, modelTier: 'default' });
    if (!j || !Array.isArray(j.sc) || j.sc.length !== 7) throw 0;
    j.sc = j.sc.map(function (x, k) { return Math.max(0, Math.min(C[k][1], Math.round(Number(x) || 0))); });
    j.good = j.good || []; j.improve = j.improve || []; j.fixes = j.fixes || []; j.flags = j.flags || [];
    return j;
  };

  /* ---------- 7. Phân tích ghi âm / cuộc gọi cũng dùng tài liệu ---------- */
  if (typeof mkSample === 'function') {
    var _mk = mkSample;
    mkSample = function () {
      var f = _mk.apply(this, arguments), fj = f.json;
      f.json = function (p, o) { return fj(String(p).indexOf('=== TÀI LIỆU') < 0 ? kbGrade(-1, null) + '\n\n=== NHIỆM VỤ ===\nĐánh giá theo đúng tài liệu nội bộ ở trên; quy định Tuân thủ được ưu tiên khi có mâu thuẫn.\n' + p : p, o); };
      return f;
    };
  }

  /* ---------- 8. Giao diện: phiếu data khách + nhãn tình huống ---------- */
  var _chat = R.chat;
  R.chat = function () {
    _chat.apply(this, arguments);
    if (!PF) return;
    var tip = document.querySelector('#v .card .tip'); if (!tip || document.getElementById('aikb-pf')) return;
    var d = document.createElement('div'); d.id = 'aikb-pf'; d.className = 'aikb-pf';
    d.innerHTML = isCare(cur)
      ? '<b>📋 Hồ sơ CSKH</b> ' + E(PF.n) + ', ' + PF.age + ' tuổi · mong con ' + E(PF.time) + ' · tình trạng: ' + E(condLabel(PF)) + ' · ' + E(PF.care)
      : '<b>📋 Data khách</b> ' + E(PF.n) + ', ' + PF.age + ' tuổi · để lại số điện thoại qua quảng cáo tìm hiểu về hiếm muộn. <span>Tình trạng của hai vợ chồng: nhân viên tự khai thác trong cuộc gọi.</span>';
    tip.insertAdjacentElement('afterend', d);
  };
  var _prac = R.prac;
  R.prac = function () {
    _prac.apply(this, arguments);
    var rows = document.querySelectorAll('#v .card .sc'), card = rows.length ? rows[0].closest('.card') : null;
    rows.forEach(function (r) {
      var m = (r.querySelector('button[onclick]') || { getAttribute: function () { return ''; } }).getAttribute('onclick').match(/start\((\d+)\)/);
      var i = m ? +m[1] : -1;
      var b = r.querySelector('b'); if (!b || b.querySelector('.aikb-tag')) return;
      b.insertAdjacentHTML('beforeend', ' <span class="aikb-tag ' + (isCare(i) ? 'care' : i >= BASE ? 'new' : '') + '">' + (isCare(i) ? 'Chăm sóc · tái mua' : i >= BASE ? 'Kịch bản công ty' : 'Xử lý từ chối') + '</span>');
    });
    if (card && !document.getElementById('aikb-note')) card.insertAdjacentHTML('beforebegin', '<div class="aikb-note" id="aikb-note"><b>🤖 AI luyện theo tài liệu FBTQ</b><span>Khách ảo và phần chấm điểm dùng Quy trình chốt đơn 7 bước, kịch bản xử lý từ chối, chăm sóc – tái mua, kiến thức chuyên môn và quy định tuân thủ trong Thư viện đào tạo. Mỗi buổi luyện là một hồ sơ khách hiếm muộn khác nhau.</span></div>');
  };
})();
