/* =====================================================================
   FBTQ Sales Coach — Kho kiến thức AI (Quản lý tự cập nhật dữ liệu luyện tập)
   - Dữ liệu lưu ở Firestore, collection "kb". Không sửa phần gọi AI (Netlify Function).
   - Sửa tài liệu / tình huống / hồ sơ khách có sẵn, hoặc thêm mới.
   - Nạp lỗi -> dùng nguyên dữ liệu có sẵn trong file (AI vẫn chạy bình thường).
   Rollback: xoá khối <script id="fbtq-kbadmin-js">.
   ===================================================================== */
(function () {
  'use strict';
  var AK = window.FBTQ_AIKB;
  if (!AK || typeof R === 'undefined' || typeof S === 'undefined') return;
  var E = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var COL = 'kb', ADD0 = 100; // tình huống thêm mới đặt từ vị trí 100 để không lệch lịch sử luyện tập
  var LIM = { title: 120, body: 40000, line: 600 };

  /* ---------- Bản gốc trong file (để khôi phục) ---------- */
  var B = {
    doc: DOC.map(function (d) { return [d[0], d[1]]; }),
    scen: S.map(function (s) { return s.slice(); }),
    pers: AK.PERSONAS.map(function (p) { return Object.assign({}, p); })
  };
  var NB = { doc: B.doc.length, scen: B.scen.length, pers: B.pers.length };
  var HIDE = {}; window.FBTQ_SHIDE = HIDE;
  var REC = {}, LOADED = false, LOADERR = '';

  var toHtml = function (t) { return String(t || '').split(/\n+/).map(function (l) { return l.trim() ? '<p>' + E(l) + '</p>' : ''; }).join('\n'); };
  var baseText = function (i) { return AK.plain(B.doc[i][1]); };

  /* ---------- Áp dữ liệu kho vào ứng dụng ---------- */
  function apply() {
    // 1. Trả về bản gốc
    DOC.length = 0; B.doc.forEach(function (d) { DOC.push([d[0], d[1]]); });
    S.length = 0; B.scen.forEach(function (s) { S.push(s.slice()); });
    AK.PERSONAS.length = 0; B.pers.forEach(function (p) { AK.PERSONAS.push(Object.assign({}, p)); });
    AK.KB.docs = {}; AK.KB.extra = []; AK.resetCare();
    Object.keys(HIDE).forEach(function (k) { delete HIDE[k]; });
    // 2. Áp các bản sửa / bổ sung
    var list = Object.keys(REC).map(function (id) { return Object.assign({ id: id }, REC[id]); })
      .sort(function (a, b) { return (a.created || 0) - (b.created || 0); });
    list.forEach(function (r) {
      if (r.kind === 'doc') {
        if (r.ref != null && r.ref < NB.doc) {
          AK.KB.docs[r.ref] = { title: r.title, body: r.body, off: !!r.off };
          DOC[r.ref] = [r.title || B.doc[r.ref][0], toHtml(r.body)];
        } else if (!r.off) {
          AK.KB.extra.push({ title: r.title, body: r.body, use: r.use || 'both' });
          DOC.push([r.title, toHtml(r.body)]);
        }
      } else if (r.kind === 'scen') {
        var i = r.ref != null ? r.ref : r.idx;
        if (i == null || (r.ref == null && i < ADD0)) return;
        S[i] = [r.title, r.ctx || '', r.open || 'Alo?', (r.replies || []).filter(Boolean), r.goal || ''];
        AK.setCare(i, !!r.care);
        if (r.off) HIDE[i] = 1;
      } else if (r.kind === 'pers') {
        var p = { n: r.n, age: +r.age || 30, time: r.time || '', cond: r.cond || 'other', condName: r.condName || '', exam: r.exam || '', more: r.more || '', male: r.male ? 1 : 0, know: r.know || '', off: !!r.off, kbid: r.id };
        if (r.ref != null && r.ref < NB.pers) AK.PERSONAS[r.ref] = p; else AK.PERSONAS.push(p);
      }
    });
    // 3. Tình huống trong lịch sử luyện tập không còn -> giữ chỗ để phiếu cũ vẫn mở được
    ((typeof st !== 'undefined' && st.hist) || []).forEach(function (h) {
      if (!S[h.s]) { S[h.s] = ['Tình huống không còn trong kho', '', 'Alo?', [], 'Ôn lại quy trình chuẩn']; HIDE[h.s] = 1; }
    });
    AK.reset(); if (window.FBTQLib && FBTQLib.reset) FBTQLib.reset();
  }
  async function load() {
    if (typeof fdb === 'undefined' || !fdb) return;
    try {
      var rs = await fdb.collection(COL).get(); REC = {};
      rs.docs.forEach(function (d) { REC[d.id] = d.data(); });
      LOADED = true; LOADERR = '';
    } catch (e) { LOADED = false; LOADERR = e && e.code || 'error'; if (window.console) console.warn('[FBTQ] Kho kiến thức: dùng dữ liệu có sẵn', e); }
    apply();
  }
  window.FBTQKB = { load: load, apply: apply, records: function () { return REC; } };
  // Nạp kho cùng lúc với video bài học (trước khi vào trang chủ)
  if (typeof loadVD === 'function') {
    var _lv = loadVD;
    loadVD = async function () { await _lv.apply(this, arguments); await load(); };
  }
  // Số tình huống đang dùng (bỏ ô trống và tình huống đã ẩn)
  window.scount = function () { var n = 0; S.forEach(function (s, i) { if (s && !HIDE[i]) n++; }); return n; };

  /* ---------- Trang luyện tập: ẩn tình huống đã tắt, đánh số lại ---------- */
  var _prac = R.prac;
  R.prac = function () {
    _prac.apply(this, arguments);
    var rows = document.querySelectorAll('#v .card .sc'), n = 0;
    rows.forEach(function (r) {
      var bt = r.querySelector('button[onclick]'), m = bt ? (bt.getAttribute('onclick') || '').match(/start\((\d+)\)/) : null;
      var i = m ? +m[1] : -1;
      if (HIDE[i] || !S[i]) { r.remove(); return; }
      n++;
      var b = r.querySelector('b'), t = b && b.firstChild;
      if (t && t.nodeType === 3) t.nodeValue = t.nodeValue.replace(/^\d+\./, n + '.');
      if (i >= ADD0 && b) { var tg = b.querySelector('.aikb-tag'); if (tg) { tg.textContent = AK.isCare(i) ? 'Chăm sóc · tái mua' : 'Quản lý bổ sung'; } }
    });
    var h = rows.length && rows[0].closest('.card') ? rows[0].closest('.card').querySelector('h3') : null;
    if (h) h.textContent = n + ' tình huống luyện tập';
  };

  /* ---------- Menu quản lý ---------- */
  if (typeof MN !== 'undefined' && !MN.some(function (x) { return x[0] === 'm_kb'; })) {
    var at = MN.findIndex(function (x) { return x[0] === 'lib'; });
    MN.splice(at < 0 ? MN.length : at, 0, ['m_kb', 'Kho kiến thức AI']);
  }
  if (typeof NI !== 'undefined') NI.m_kb = 'book';

  /* =================== Trang "Kho kiến thức AI" =================== */
  var A = { tab: 'doc', ed: null, busy: false, msg: '' };
  var recFor = function (kind, ref) { var id = kind + '_' + ref; return REC[id] ? Object.assign({ id: id }, REC[id]) : null; };
  var added = function (kind) {
    return Object.keys(REC).filter(function (id) { return REC[id].kind === kind && REC[id].ref == null; })
      .map(function (id) { return Object.assign({ id: id }, REC[id]); }).sort(function (a, b) { return (a.created || 0) - (b.created || 0); });
  };
  var useName = { both: 'Đóng vai khách + chấm điểm', roleplay: 'Chỉ đóng vai khách', grade: 'Chỉ chấm điểm & phân tích' };
  var chip = function (cls, t) { return '<span class="kb-chip ' + cls + '">' + E(t) + '</span>'; };
  var fmtN = function (n) { return Number(n || 0).toLocaleString('vi-VN'); };
  var who = function (r) { return r && r.updated ? 'Sửa ' + new Date(r.updated).toLocaleDateString('vi-VN') + (r.by ? ' · ' + E(r.by.split('@')[0]) : '') : ''; };

  function meter() {
    var z = AK.size(), bar = function (lbl, v) {
      var pct = Math.min(100, v / AK.BUDGET * 100), over = v > AK.BUDGET;
      return '<div class="kb-m"><div class="kb-mt"><span>' + lbl + '</span><b class="' + (over ? 'bad' : '') + '">' + fmtN(v) + ' / ' + fmtN(AK.BUDGET) + ' ký tự</b></div><div class="kb-mb"><i class="' + (over ? 'bad' : pct > 85 ? 'warn' : '') + '" style="width:' + pct + '%"></i></div>' +
        (over ? '<small class="bad">Vượt giới hạn: phần tài liệu bổ sung cuối sẽ bị rút gọn khi gửi cho AI.</small>' : '') + '</div>';
    };
    return '<div class="bx kb-meter"><h3>Dung lượng tài liệu gửi cho AI mỗi lượt</h3><p class="sub" style="margin:0 0 10px">Càng nhiều tài liệu, AI càng bám sát kịch bản nhưng mỗi lượt luyện càng tốn token OpenAI và trả lời chậm hơn.</p>' +
      bar('Khách ảo (đóng vai)', z.roleplay) + bar('Chấm điểm & phân tích cuộc gọi', z.grade) + '</div>';
  }

  function docTab() {
    var rows = B.doc.map(function (d, i) {
      var r = recFor('doc', i), title = r ? r.title : d[0], len = r ? (r.body || '').length : baseText(i).length;
      var st = r ? (r.off ? chip('off', 'AI không dùng') : chip('ed', 'Đã chỉnh sửa')) : chip('base', 'Có sẵn');
      return '<tr><td class="wr"><b>' + E(title) + '</b><small>' + (i === 0 ? 'Không dùng cho AI (tài liệu hội nhập)' : 'Có sẵn trong phần mềm') + (r ? ' · ' + who(r) : '') + '</small></td><td>' + st + '</td><td class="num">' + fmtN(len) + '</td><td class="kb-act">' +
        '<button class="btn g sm" onclick="FBTQKB.ui.edit(\'doc\',' + i + ')">Sửa</button>' +
        (i ? '<button class="btn g sm" onclick="FBTQKB.ui.toggle(\'doc\',' + i + ')">' + (r && r.off ? 'Bật cho AI' : 'Tắt cho AI') + '</button>' : '') +
        (r ? '<button class="btn g sm" onclick="FBTQKB.ui.restore(\'doc\',' + i + ')">Khôi phục gốc</button>' : '') + '</td></tr>';
    });
    added('doc').forEach(function (r) {
      rows.push('<tr><td class="wr"><b>' + E(r.title) + '</b><small>Bổ sung · ' + E(useName[r.use || 'both']) + ' · ' + who(r) + '</small></td><td>' + (r.off ? chip('off', 'AI không dùng') : chip('new', 'Bổ sung')) + '</td><td class="num">' + fmtN((r.body || '').length) + '</td><td class="kb-act">' +
        '<button class="btn g sm" onclick="FBTQKB.ui.edit(\'doc\',\'' + r.id + '\')">Sửa</button><button class="btn g sm" onclick="FBTQKB.ui.toggle(\'doc\',\'' + r.id + '\')">' + (r.off ? 'Bật cho AI' : 'Tắt cho AI') + '</button><button class="btn danger-g sm" onclick="FBTQKB.ui.del(\'' + r.id + '\')">Xoá</button></td></tr>');
    });
    return '<div class="kb-top"><p class="sub">Tài liệu AI đọc trước khi đóng vai khách và chấm điểm. Thêm bảng giá, thông tin sản phẩm, kịch bản mới… dạng văn bản.</p><button class="btn" onclick="FBTQKB.ui.edit(\'doc\',null)">+ Thêm tài liệu</button></div>' +
      '<div class="tbw"><table class="tb dt kb-tb"><thead><tr><th>Tài liệu</th><th>Trạng thái</th><th>Ký tự</th><th></th></tr></thead><tbody>' + rows.join('') + '</tbody></table></div>';
  }

  function scenTab() {
    var rows = [];
    S.forEach(function (s, i) {
      if (!s) return;
      var r = i < NB.scen ? recFor('scen', i) : REC[Object.keys(REC).filter(function (id) { return REC[id].kind === 'scen' && REC[id].idx === i; })[0]];
      var isAdd = i >= ADD0;
      if (isAdd && !r) return;
      var id = isAdd ? Object.keys(REC).filter(function (k) { return REC[k].kind === 'scen' && REC[k].idx === i; })[0] : null;
      var key = isAdd ? '\'' + id + '\'' : i, off = HIDE[i];
      var st = off ? chip('off', 'Đang ẩn') : isAdd ? chip('new', 'Bổ sung') : r ? chip('ed', 'Đã chỉnh sửa') : chip('base', 'Có sẵn');
      rows.push('<tr><td class="wr"><b>' + E(s[0]) + '</b><small>' + E(s[1]) + (r ? ' · ' + who(r) : '') + '</small></td><td>' + (AK.isCare(i) ? chip('care', 'Chăm sóc · tái mua') : chip('sale', 'Bán mới')) + '</td><td>' + st + '</td><td class="kb-act">' +
        '<button class="btn g sm" onclick="FBTQKB.ui.edit(\'scen\',' + key + ')">Sửa</button><button class="btn g sm" onclick="FBTQKB.ui.toggle(\'scen\',' + key + ')">' + (off ? 'Hiện' : 'Ẩn') + '</button>' +
        (!isAdd && r ? '<button class="btn g sm" onclick="FBTQKB.ui.restore(\'scen\',' + i + ')">Khôi phục gốc</button>' : '') + '</td></tr>');
    });
    return '<div class="kb-top"><p class="sub">Tình huống nhân viên chọn để luyện. Tình huống không xoá được (để giữ đúng lịch sử điểm), chỉ ẩn đi.</p><button class="btn" onclick="FBTQKB.ui.edit(\'scen\',null)">+ Thêm tình huống</button></div>' +
      '<div class="tbw"><table class="tb dt kb-tb"><thead><tr><th>Tình huống</th><th>Loại</th><th>Trạng thái</th><th></th></tr></thead><tbody>' + rows.join('') + '</tbody></table></div>';
  }

  function persTab() {
    var rows = AK.PERSONAS.map(function (p, i) {
      var isAdd = i >= NB.pers, r = isAdd ? (p.kbid ? Object.assign({ id: p.kbid }, REC[p.kbid]) : null) : recFor('pers', i);
      var key = isAdd ? '\'' + p.kbid + '\'' : i, lbl = AK.COND[p.cond] ? AK.COND[p.cond][0] : (p.condName || 'Tình trạng khác');
      var st = p.off ? chip('off', 'Đang tắt') : isAdd ? chip('new', 'Bổ sung') : r ? chip('ed', 'Đã chỉnh sửa') : chip('base', 'Có sẵn');
      return '<tr><td class="wr"><b>' + E(p.n) + ', ' + E(p.age) + ' tuổi</b><small>Mong con ' + E(p.time) + ' · ' + E(lbl) + (r ? ' · ' + who(r) : '') + '</small></td><td>' + st + '</td><td class="kb-act">' +
        '<button class="btn g sm" onclick="FBTQKB.ui.edit(\'pers\',' + key + ')">Sửa</button><button class="btn g sm" onclick="FBTQKB.ui.toggle(\'pers\',' + key + ')">' + (p.off ? 'Bật' : 'Tắt') + '</button>' +
        (isAdd ? '<button class="btn danger-g sm" onclick="FBTQKB.ui.del(\'' + p.kbid + '\')">Xoá</button>' : r ? '<button class="btn g sm" onclick="FBTQKB.ui.restore(\'pers\',' + i + ')">Khôi phục gốc</button>' : '') + '</td></tr>';
    });
    return '<div class="kb-top"><p class="sub">Mỗi buổi luyện, AI chọn ngẫu nhiên một hồ sơ đang bật làm “khách ảo”. Chỉ dùng hồ sơ mẫu, không nhập thông tin khách thật.</p><button class="btn" onclick="FBTQKB.ui.edit(\'pers\',null)">+ Thêm hồ sơ khách</button></div>' +
      '<div class="tbw"><table class="tb dt kb-tb"><thead><tr><th>Hồ sơ</th><th>Trạng thái</th><th></th></tr></thead><tbody>' + rows.join('') + '</tbody></table></div>';
  }

  /* ---------- Form sửa ---------- */
  var fld = function (lbl, html, hint) { return '<label class="kb-f"><span>' + lbl + '</span>' + html + (hint ? '<small>' + hint + '</small>' : '') + '</label>'; };
  var inp = function (id, v, ph, max) { return '<input class="nm" id="' + id + '" value="' + E(v) + '" placeholder="' + E(ph || '') + '" maxlength="' + (max || LIM.title) + '">'; };
  var ta = function (id, v, rows, max) { return '<textarea id="' + id + '" rows="' + rows + '" maxlength="' + (max || LIM.line) + '">' + E(v) + '</textarea>'; };
  function form() {
    var e = A.ed, k = e.kind, v = e.v, h = '';
    if (k === 'doc') {
      h = fld('Tiêu đề', inp('kf-title', v.title, 'Ví dụ: Bảng giá liệu trình 2027')) +
        (e.builtin ? '<div class="tip">Tài liệu có sẵn giữ nguyên vai trò của nó (quy trình, kịch bản, tuân thủ…).' + (e.ref === 1 ? ' <b>Giữ nguyên các tiêu đề mục bệnh lý</b> (ví dụ “1, Tắc vòi trứng”, “2, Đa nang buồng trứng”) để AI tách đúng kiến thức cho từng hồ sơ khách.' : '') + '</div>'
          : fld('AI dùng tài liệu này để', '<select id="kf-use">' + Object.keys(useName).map(function (u) { return '<option value="' + u + '"' + (v.use === u ? ' selected' : '') + '>' + useName[u] + '</option>'; }).join('') + '</select>')) +
        fld('Nội dung', ta('kf-body', v.body, 18, LIM.body), '<span id="kf-cnt">' + fmtN((v.body || '').length) + '</span> / ' + fmtN(LIM.body) + ' ký tự · Dán văn bản thuần, mỗi ý một dòng.');
    } else if (k === 'scen') {
      h = fld('Tên tình huống', inp('kf-title', v.title, 'Ví dụ: Khách hỏi giao hàng bao lâu')) +
        fld('Bối cảnh', inp('kf-ctx', v.ctx, 'Khách là ai, đang ở giai đoạn nào', 200)) +
        fld('Câu mở đầu của khách', inp('kf-open', v.open, 'Câu khách nói đầu tiên', 300)) +
        fld('Kỹ năng nhân viên cần thể hiện', ta('kf-goal', v.goal, 3), 'AI dùng để nhập vai và chấm điểm.') +
        fld('Câu trả lời dự phòng của khách', ta('kf-rep', (v.replies || []).join('\n'), 3, 1200), 'Mỗi dòng một câu. Chỉ dùng khi AI tạm thời không phản hồi.') +
        fld('Loại tình huống', '<select id="kf-care"><option value="0"' + (!v.care ? ' selected' : '') + '>Bán mới (AI dùng kịch bản xử lý từ chối)</option><option value="1"' + (v.care ? ' selected' : '') + '>Chăm sóc · tái mua (AI dùng kịch bản Phần III)</option></select>');
    } else {
      var conds = Object.keys(AK.COND).map(function (c) { return '<option value="' + c + '"' + (v.cond === c ? ' selected' : '') + '>' + E(AK.COND[c][0]) + '</option>'; }).join('') + '<option value="other"' + (AK.COND[v.cond] ? '' : ' selected') + '>Tình trạng khác…</option>';
      h = '<div class="kb-g2">' + fld('Tên gọi', inp('kf-n', v.n, 'Ví dụ: Chị Linh', 40)) + fld('Tuổi', '<input class="nm" id="kf-age" type="number" min="18" max="60" value="' + E(v.age || 30) + '">') + '</div>' +
        '<div class="kb-g2">' + fld('Mong con bao lâu', inp('kf-time', v.time, 'Ví dụ: 2 năm', 40)) + fld('Tình trạng', '<select id="kf-cond">' + conds + '</select>') + '</div>' +
        '<div id="kf-other"' + (AK.COND[v.cond] ? ' hidden' : '') + '>' + fld('Tên tình trạng', inp('kf-cname', v.condName, 'Ví dụ: Rối loạn kinh nguyệt', 80)) +
        fld('Kiến thức chuyên môn cho tình trạng này', ta('kf-know', v.know, 5, 6000), 'Tình trạng có sẵn đã tự lấy kiến thức từ tài liệu “Kiến thức chuyên môn”.') + '</div>' +
        fld('Kết quả thăm khám', inp('kf-exam', v.exam, 'Ví dụ: siêu âm niêm mạc 6mm', 300)) +
        fld('Thông tin thêm', inp('kf-more', v.more, 'Kinh nguyệt, tiền sử, thói quen…', 300)) +
        '<label class="tg"><input type="checkbox" id="kf-male"' + (v.male ? ' checked' : '') + '> Người chồng trực tiếp nghe máy</label>';
    }
    return '<section class="bx kb-ed" id="kb-ed"><h3>' + E(e.title) + '</h3>' + h + '<div class="ac"><button class="btn" id="kf-save" onclick="FBTQKB.ui.save()"' + (A.busy ? ' disabled' : '') + '>' + (A.busy ? 'Đang lưu…' : 'Lưu') + '</button><button class="btn g" onclick="FBTQKB.ui.cancel()">Huỷ</button></div></section>';
  }

  function render() {
    if (page !== 'm_kb') return;
    var tabs = [['doc', 'Tài liệu'], ['scen', 'Tình huống luyện tập'], ['pers', 'Hồ sơ khách ảo']];
    var warn = !LOADED ? '<div class="flag">' + (/permission/i.test(LOADERR) ? 'Chưa đọc được kho kiến thức do Firestore Rules chặn collection “kb”. Hãy cập nhật Rules (xem hướng dẫn) — trong lúc đó AI vẫn dùng dữ liệu có sẵn.' : 'Chưa tải được kho kiến thức (mất mạng?). AI đang dùng dữ liệu có sẵn.') + ' <button class="btn g sm" onclick="FBTQKB.ui.reload()">Thử lại</button></div>' : '';
    $('#v').innerHTML = hd('Kho kiến thức AI') +
      '<p class="sub" style="margin:-6px 0 14px">Cập nhật tài liệu, tình huống và hồ sơ khách mà AI dùng khi luyện tập. Lưu xong nhân viên dùng ngay ở buổi luyện kế tiếp — không cần deploy lại, không ảnh hưởng kết nối ChatGPT.</p>' +
      warn + meter() +
      '<div class="seg-tabs kb-tabs" role="tablist">' + tabs.map(function (t) { return '<button type="button" role="tab" aria-selected="' + (A.tab === t[0]) + '" class="' + (A.tab === t[0] ? 'on' : '') + '" onclick="FBTQKB.ui.tab(\'' + t[0] + '\')">' + t[1] + '</button>'; }).join('') + '</div>' +
      (A.ed ? form() : '') +
      '<section class="bx">' + (A.tab === 'doc' ? docTab() : A.tab === 'scen' ? scenTab() : persTab()) + '</section>';
    var b = document.getElementById('kf-body'), c = document.getElementById('kf-cnt');
    if (b && c) b.oninput = function () { c.textContent = fmtN(b.value.length); };
    var cs = document.getElementById('kf-cond'), ot = document.getElementById('kf-other');
    if (cs && ot) cs.onchange = function () { ot.hidden = cs.value !== 'other'; };
  }

  /* ---------- Hành động ---------- */
  var toast = function (m, t) { if (window.fbtqToast) fbtqToast(m, { type: t }); else alert(m); };
  var ask = function (m, o) { return window.fbtqAsk ? fbtqAsk(m, o) : Promise.resolve(confirm(m)); };
  var errMsg = function (e) { return /permission/i.test((e && (e.code || e.message)) || '') ? 'Không có quyền lưu. Hãy kiểm tra tài khoản là Quản lý và Firestore Rules đã cho phép collection “kb”.' : 'Không lưu được: ' + ((e && e.message) || 'lỗi mạng'); };
  async function put(id, data) {
    var d = Object.assign({}, data, { updated: Date.now(), by: (cl.prof && cl.prof.email) || '' });
    if (!REC[id]) d.created = Date.now(); else d.created = REC[id].created || Date.now();
    await fdb.collection(COL).doc(id).set(d);
    REC[id] = d; apply();
  }
  function current(kind, key) {
    if (kind === 'doc') {
      if (typeof key === 'number') { var r = recFor('doc', key); return { builtin: 1, ref: key, id: 'doc_' + key, title: 'Sửa tài liệu: ' + B.doc[key][0], v: { title: r ? r.title : B.doc[key][0], body: r ? r.body : baseText(key), off: r && r.off } }; }
      if (key) return { id: key, title: 'Sửa tài liệu bổ sung', v: Object.assign({}, REC[key]) };
      return { id: null, title: 'Thêm tài liệu', v: { title: '', body: '', use: 'both' } };
    }
    if (kind === 'scen') {
      if (typeof key === 'number') { var s = S[key]; return { builtin: 1, ref: key, id: 'scen_' + key, title: 'Sửa tình huống', v: { title: s[0], ctx: s[1], open: s[2], replies: s[3], goal: s[4], care: AK.isCare(key), off: !!HIDE[key] } }; }
      if (key) return { id: key, title: 'Sửa tình huống bổ sung', v: Object.assign({}, REC[key]) };
      return { id: null, title: 'Thêm tình huống', v: { title: '', ctx: '', open: 'Alo, ai đấy ạ?', replies: [], goal: '', care: false } };
    }
    if (typeof key === 'number') { var p = AK.PERSONAS[key]; return { builtin: 1, ref: key, id: 'pers_' + key, title: 'Sửa hồ sơ khách', v: Object.assign({}, p) }; }
    if (key) return { id: key, title: 'Sửa hồ sơ khách bổ sung', v: Object.assign({}, REC[key]) };
    return { id: null, title: 'Thêm hồ sơ khách', v: { n: '', age: 30, time: '', cond: 'tac', exam: '', more: '', male: 0, know: '', condName: '' } };
  }
  var val = function (id) { var x = document.getElementById(id); return x ? String(x.value || '').trim() : ''; };
  var ui = {
    tab: function (t) { A.tab = t; A.ed = null; render(); },
    edit: function (kind, key) { A.tab = kind; A.ed = Object.assign({ kind: kind }, current(kind, key)); render(); var f = document.getElementById('kb-ed'); if (f) f.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    cancel: function () { A.ed = null; render(); },
    reload: async function () { await load(); render(); },
    save: async function () {
      var e = A.ed; if (!e || A.busy) return; var k = e.kind, d;
      if (k === 'doc') {
        d = { kind: 'doc', title: val('kf-title'), body: (document.getElementById('kf-body') || {}).value || '', off: !!e.v.off };
        d.body = d.body.trim();
        if (!d.title || !d.body) return toast('Hãy nhập tiêu đề và nội dung tài liệu.', 'bad');
        if (e.builtin) d.ref = e.ref; else d.use = val('kf-use') || 'both';
      } else if (k === 'scen') {
        d = { kind: 'scen', title: val('kf-title'), ctx: val('kf-ctx'), open: val('kf-open') || 'Alo?', goal: val('kf-goal'), care: val('kf-care') === '1', off: !!e.v.off,
          replies: ((document.getElementById('kf-rep') || {}).value || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 8) };
        if (!d.title || !d.goal) return toast('Hãy nhập tên tình huống và kỹ năng cần thể hiện.', 'bad');
        if (e.builtin) d.ref = e.ref;
        else if (e.id) d.idx = REC[e.id].idx;
        else { var mx = ADD0 - 1; Object.keys(REC).forEach(function (id) { if (REC[id].kind === 'scen' && REC[id].idx > mx) mx = REC[id].idx; }); d.idx = mx + 1; }
      } else {
        var cond = val('kf-cond');
        d = { kind: 'pers', n: val('kf-n'), age: Math.max(18, Math.min(60, +val('kf-age') || 30)), time: val('kf-time'), cond: cond, condName: cond === 'other' ? val('kf-cname') : '',
          know: cond === 'other' ? ((document.getElementById('kf-know') || {}).value || '').trim() : '', exam: val('kf-exam'), more: val('kf-more'), male: (document.getElementById('kf-male') || {}).checked ? 1 : 0, off: !!e.v.off };
        if (!d.n || !d.time) return toast('Hãy nhập tên gọi và thời gian mong con.', 'bad');
        if (cond === 'other' && !d.condName) return toast('Hãy nhập tên tình trạng.', 'bad');
        if (e.builtin) d.ref = e.ref;
      }
      A.busy = true; render();
      try {
        var id = e.id || fdb.collection(COL).doc().id;
        await put(id, d); A.ed = null; toast('Đã lưu. Nhân viên dùng nội dung mới ở buổi luyện kế tiếp.', 'ok');
      } catch (er) { toast(errMsg(er), 'bad'); }
      A.busy = false; render();
    },
    toggle: async function (kind, key) {
      var c = current(kind, key), d;
      if (kind === 'doc') d = c.builtin ? { kind: 'doc', ref: c.ref, title: c.v.title, body: c.v.body } : Object.assign({}, REC[key]);
      else if (kind === 'scen') d = c.builtin ? { kind: 'scen', ref: c.ref, title: c.v.title, ctx: c.v.ctx, open: c.v.open, replies: c.v.replies, goal: c.v.goal, care: c.v.care } : Object.assign({}, REC[key]);
      else { var p = c.v; d = c.builtin ? { kind: 'pers', ref: c.ref, n: p.n, age: p.age, time: p.time, cond: p.cond, condName: p.condName || '', exam: p.exam, more: p.more, male: p.male ? 1 : 0, know: p.know || '' } : Object.assign({}, REC[key]); }
      d.off = !c.v.off; delete d.id;
      if (kind === 'scen' && d.off && window.scount() <= 1) return toast('Phải còn ít nhất một tình huống đang hiện.', 'bad');
      try { await put(c.id || key, d); toast(d.off ? 'Đã tắt.' : 'Đã bật lại.', 'ok'); } catch (er) { toast(errMsg(er), 'bad'); }
      render();
    },
    restore: async function (kind, i) {
      if (!(await ask('Bản chỉnh sửa sẽ bị bỏ, quay về nội dung có sẵn trong phần mềm.', { title: 'Khôi phục bản gốc?', ok: 'Khôi phục' }))) return;
      try { await fdb.collection(COL).doc(kind + '_' + i).delete(); delete REC[kind + '_' + i]; apply(); toast('Đã khôi phục bản gốc.', 'ok'); } catch (er) { toast(errMsg(er), 'bad'); }
      A.ed = null; render();
    },
    del: async function (id) {
      if (!(await ask('Nội dung bổ sung này sẽ bị xoá khỏi kho kiến thức.', { title: 'Xoá?', ok: 'Xoá', danger: 1 }))) return;
      var bak = REC[id];
      try {
        await fdb.collection(COL).doc(id).delete(); delete REC[id]; apply();
        if (window.fbtqToast) fbtqToast('Đã xoá.', { action: 'Hoàn tác', ttl: 8000, onAction: function () { fdb.collection(COL).doc(id).set(bak).then(function () { REC[id] = bak; apply(); render(); }).catch(function (er) { toast(errMsg(er), 'bad'); }); } });
        else toast('Đã xoá.', 'ok');
      } catch (er) { toast(errMsg(er), 'bad'); }
      A.ed = null; render();
    }
  };
  FBTQKB.ui = ui;

  R.m_kb = async function () {
    if (!isLead()) { go('home'); return; }
    A.ed = null;
    $('#v').innerHTML = hd('Kho kiến thức AI') + '<div class="card" aria-busy="true"><span class="skel"></span><span class="skel"></span><span class="skel" style="width:60%"></span></div>';
    await load(); render();
  };
})();
