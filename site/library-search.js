/* =====================================================================
   FBTQ Sales Coach — Tìm kiếm trong Thư viện đào tạo
   Tìm trong: bài học của 4 chương trình (tên, mục tiêu, các bước, ví dụ, lỗi cần tránh),
   8 phần tài liệu "Nội dung AI", tên video. Hỗ trợ gõ không dấu.
   Rollback: xoá khối <script id="fbtq-libsearch-js">.
   ===================================================================== */
(function () {
  'use strict';
  if (typeof R === 'undefined' || typeof R.lib !== 'function') return;
  var E = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var fold1 = function (c) { return c.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase(); };
  // Chuẩn hoá giữ bản đồ vị trí -> tô sáng đúng trên văn bản gốc
  function fold(s) { var n = '', map = []; for (var i = 0; i < s.length; i++) { var f = fold1(s[i]); for (var k = 0; k < f.length; k++) { n += f[k]; map.push(i); } } return { n: n, map: map }; }
  var plainOf = function (h) { var d = document.createElement('div'); d.innerHTML = h; return (d.textContent || '').replace(/\s+/g, ' ').trim(); };

  var IDX = null;
  function build() {
    var L = [];
    P.forEach(function (p, i) {
      p[2].forEach(function (l, j) {
        var k = kOf(i, j), type = l[5] === 'doc' ? 'Tài liệu' : l[5] === 'room' ? 'Thực hành AI' : 'Bài học';
        var body = [l[1], (l[4] || '').split('|').join('. '), l[2], l[3]].filter(Boolean).join(' · ');
        var vids = (((typeof VD !== 'undefined' && VD[k]) || {}).items || []).map(function (v) { return v.t; }).filter(Boolean);
        if (vids.length) body += ' · Video: ' + vids.join(', ');
        L.push({ kind: 'lesson', i: i, j: j, k: k, title: l[0], prog: p[0], color: p[1], type: type, text: plainOf(body) });
      });
    });
    if (typeof DOC !== 'undefined') DOC.forEach(function (d, x) {
      L.push({ kind: 'doc', i: 0, j: 0, k: kOf(0, 0), x: x, title: d[0], prog: P[0][0] + ' › Nội dung AI', color: P[0][1], type: 'Tài liệu', text: plainOf(d[1]) });
    });
    L.forEach(function (e) { e.ft = fold(e.title); e.fx = fold(e.text); });
    return L;
  }
  // Thông tin truy vấn: cụm chữ thường (giữ dấu), cụm đã bỏ dấu, các từ, có dấu hay không
  function qinfo(q) { var raw = String(q || '').trim().toLowerCase().replace(/\s+/g, ' '), f = fold(raw).n; return { raw: raw, f: f, ts: f.split(' ').filter(Boolean), acc: f !== raw }; }
  // Vị trí cần tô sáng: ưu tiên cụm đúng dấu > cụm không dấu > từng từ
  // mode: 1 = cụm đúng dấu, 2 = cụm không dấu, 3 = từng từ đúng dấu, 4 = từng từ không dấu
  function rangesAt(s, qi, mode) {
    var low = s.toLowerCase(), out = [], f = fold(s), same = low.length === s.length;
    var scan = function (hay, nd, map) { var p = 0; while (nd && (p = hay.indexOf(nd, p)) >= 0) { out.push(map ? [map[p], map[p + nd.length - 1] + 1] : [p, p + nd.length]); p += nd.length; } };
    if (mode === 1) { if (qi.acc && same) scan(low, qi.raw); }
    else if (mode === 2) scan(f.n, qi.f, f.map);
    else if (mode === 3) { if (qi.acc && same) qi.raw.split(' ').forEach(function (t) { scan(low, t); }); }
    else qi.ts.forEach(function (t) { scan(f.n, t, f.map); });
    return out;
  }
  function bestMode(s, qi) { for (var m = 1; m <= 4; m++) if (rangesAt(s, qi, m).length) return m; return 0; }
  function ranges(s, qi, mode) { mode = mode || bestMode(s, qi); return mode ? rangesAt(s, qi, mode) : []; }
  function hl(s, qi, mode) {
    var m = ranges(s, qi, mode); if (!m.length) return E(s);
    m.sort(function (a, b) { return a[0] - b[0]; });
    var out = '', at = 0;
    m.forEach(function (r) { if (r[0] < at) return; out += E(s.slice(at, r[0])) + '<mark>' + E(s.slice(r[0], r[1])) + '</mark>'; at = r[1]; });
    return out + E(s.slice(at));
  }
  function snippet(e, qi) {
    var mode = bestMode(e.title + ' ' + e.text, qi), m = ranges(e.text, qi, mode);
    if (!m.length) return E(e.text.slice(0, 140)) + (e.text.length > 140 ? '…' : '');
    var s0 = Math.min.apply(null, m.map(function (r) { return r[0]; })), a = Math.max(0, s0 - 60), b = Math.min(e.text.length, s0 + 130);
    while (a > 0 && e.text[a - 1] !== ' ') a--;
    return (a > 0 ? '…' : '') + hl(e.text.slice(a, b), qi, mode) + (b < e.text.length ? '…' : '');
  }
  var count = function (h, n) { return n ? h.split(n).length - 1 : 0; };
  function search(q) {
    var qi = qinfo(q); if (!qi.ts.length) return [];
    if (!IDX) IDX = build();
    return IDX.map(function (e) {
      var all = e.ft.n + ' ' + e.fx.n; if (!qi.ts.every(function (t) { return all.indexOf(t) >= 0; })) return null;
      var tl = e.title.toLowerCase(), xl = e.text.toLowerCase(), sc = e.kind === 'lesson' ? 2 : 0;
      if (qi.acc) { if (tl.indexOf(qi.raw) >= 0) sc += 60; var ce = count(xl, qi.raw); if (ce) sc += 30 + Math.min(ce, 8) * 2; }
      if (e.ft.n.indexOf(qi.f) >= 0) sc += 40; var cf = count(e.fx.n, qi.f); if (cf) sc += 20 + Math.min(cf, 8);
      qi.ts.forEach(function (t) { if (e.ft.n.indexOf(t) >= 0) sc += 6; sc += Math.min(count(e.fx.n, t), 3); });
      return { e: e, sc: sc, phrase: sc >= 20 };
    }).filter(Boolean).sort(function (a, b) { return b.sc - a.sc; });
  }

  /* ---------- Giao diện ---------- */
  var Q = '', active = -1, timer = null, lastRes = [];
  var SUG = ['xử lý từ chối', 'ngại giá', 'chốt đơn', 'khai thác nhu cầu', 'cam kết', 'tái mua', 'giọng nói'];
  function barHTML() {
    return '<div class="lsr" role="search">' +
      '<div class="lsr-box"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
      '<input id="lsr-in" type="search" autocomplete="off" spellcheck="false" placeholder="Tìm bài học, quy trình, kịch bản… (ví dụ: ngại giá, chốt đơn)" aria-label="Tìm trong thư viện đào tạo" aria-controls="lsr-res" aria-autocomplete="list" value="' + E(Q) + '">' +
      '<kbd class="lsr-k" aria-hidden="true">/</kbd><button type="button" class="lsr-x" aria-label="Xoá từ khoá"' + (Q ? '' : ' hidden') + '>×</button></div>' +
      '<div class="lsr-sug">' + (Q ? '' : '<span>Gợi ý:</span>' + SUG.map(function (s) { return '<button type="button" data-q="' + E(s) + '">' + E(s) + '</button>'; }).join('')) + '</div>' +
      '<div id="lsr-res" class="lsr-res" role="region" aria-live="polite" aria-label="Kết quả tìm kiếm"></div></div>';
  }
  function renderRes() {
    var box = document.getElementById('lsr-res'); if (!box) return;
    var sug = document.querySelector('.lsr-sug'), x = document.querySelector('.lsr-x');
    if (x) x.hidden = !Q; if (sug) sug.style.display = Q ? 'none' : '';
    document.body.classList.toggle('lsr-on', !!Q.trim());
    if (!Q.trim()) { box.innerHTML = ''; lastRes = []; return; }
    var ts = qinfo(Q), res = search(Q); lastRes = res; if (active >= res.length) active = res.length - 1;
    if (!res.length) {
      box.innerHTML = '<div class="lsr-empty"><b>Không tìm thấy kết quả cho “' + E(Q) + '”</b><p>Thử từ khoá ngắn hơn hoặc từ đồng nghĩa, ví dụ “từ chối”, “giá”, “tái mua”.</p></div>';
      return;
    }
    var nL = res.filter(function (r) { return r.e.kind === 'lesson'; }).length;
    box.innerHTML = '<div class="lsr-sum">' + res.length + ' kết quả · ' + nL + ' bài học, ' + (res.length - nL) + ' phần tài liệu <span>↑↓ để chọn · Enter để mở · Esc để thoát</span></div>' +
      '<ul class="lsr-list">' + res.slice(0, 30).map(function (r, n) {
        var e = r.e, done = st.done[e.k];
        return '<li><button type="button" class="lsr-it' + (n === active ? ' on' : '') + '" data-n="' + n + '" id="lsr-o' + n + '">' +
          '<span class="lsr-dot" style="background:' + e.color + '"></span><span class="lsr-tx"><span class="lsr-t">' + hl(e.title, ts) + '</span>' +
          '<span class="lsr-m">' + E(e.prog) + ' · ' + E(e.type) + (e.kind === 'lesson' ? (done ? ' · <i class="ok">Đã học</i>' : ' · Chưa học') : '') + '</span>' +
          '<span class="lsr-s">' + snippet(e, ts) + '</span></span><span class="lsr-go" aria-hidden="true">Mở →</span></button></li>';
      }).join('') + '</ul>';
  }
  function open(r) {
    var e = r.e, ts = qinfo(Q);
    libSel = e.i; LO[e.k] = true; Q = ''; active = -1;
    R.lib();
    var ls = document.querySelectorAll('details.ls')[e.j]; if (!ls) return;
    ls.open = true;
    var target = ls;
    if (e.kind === 'doc') { var ds = ls.querySelectorAll('details.ds')[e.x]; if (ds) { ds.open = true; target = ds; } }
    var scope = e.kind === 'doc' ? target.querySelector('.dcb') : ls.querySelector('.lc');
    var first = scope ? markIn(scope, ts) : null;
    (first || target).scrollIntoView({ behavior: 'smooth', block: 'center' });
    target.classList.add('lsr-flash'); setTimeout(function () { target.classList.remove('lsr-flash'); }, 1600);
    var sm = target.querySelector('summary'); if (sm) sm.focus({ preventScroll: true });
  }
  // Tô sáng từ khoá trong nội dung đã mở
  function markIn(root, ts) {
    var mode = bestMode(root.textContent || '', ts); if (!mode) return null;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), nodes = [], n, first = null;
    while ((n = w.nextNode())) nodes.push(n);
    nodes.forEach(function (t) {
      var h = hl(t.nodeValue, ts, mode); if (h.indexOf('<mark>') < 0) return;
      var span = document.createElement('span'); span.innerHTML = h; span.className = 'lsr-hl';
      t.parentNode.replaceChild(span, t); if (!first) first = span.querySelector('mark');
    });
    return first;
  }

  var _lib = R.lib;
  R.lib = function () {
    _lib.apply(this, arguments);
    var lh = document.querySelector('#v .lh'); if (!lh) return;
    lh.insertAdjacentHTML('afterend', barHTML());
    renderRes();
  };
  document.addEventListener('input', function (ev) {
    if (ev.target.id !== 'lsr-in') return;
    Q = ev.target.value; active = -1; clearTimeout(timer); timer = setTimeout(renderRes, 120);
  });
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest && ev.target.closest('.lsr-it, .lsr-x, .lsr-sug button');
    if (!t) return;
    if (t.classList.contains('lsr-it')) { var r = lastRes[+t.dataset.n]; if (r) open(r); return; }
    var inp = document.getElementById('lsr-in');
    Q = t.classList.contains('lsr-x') ? '' : t.dataset.q; active = -1;
    if (inp) { inp.value = Q; inp.focus(); } renderRes();
  });
  document.addEventListener('keydown', function (ev) {
    var inp = document.getElementById('lsr-in'); if (!inp) return;
    var typing = /INPUT|TEXTAREA|SELECT/.test((ev.target.tagName || ''));
    if (ev.key === '/' && !typing && !document.querySelector('.dlg-bg')) { ev.preventDefault(); inp.focus(); inp.select(); return; }
    if (ev.target !== inp) return;
    var n = Math.min(lastRes.length, 30);
    if (ev.key === 'ArrowDown' && n) { ev.preventDefault(); active = (active + 1) % n; renderRes(); }
    else if (ev.key === 'ArrowUp' && n) { ev.preventDefault(); active = (active - 1 + n) % n; renderRes(); }
    else if (ev.key === 'Enter' && n) { ev.preventDefault(); open(lastRes[Math.max(0, active)]); }
    else if (ev.key === 'Escape' && Q) { ev.preventDefault(); ev.stopPropagation(); Q = ''; inp.value = ''; active = -1; renderRes(); }
    if (/Arrow/.test(ev.key) && active >= 0) { var o = document.getElementById('lsr-o' + active); inp.setAttribute('aria-activedescendant', 'lsr-o' + active); if (o) o.scrollIntoView({ block: 'nearest' }); }
  }, true);
  // Video do quản lý thêm/xoá -> làm mới chỉ mục
  window.FBTQLib = { reset: function () { IDX = null; } };
  if (typeof saveVid === 'function') { var _sv = saveVid; saveVid = async function () { var r = await _sv.apply(this, arguments); IDX = null; return r; }; }
})();
