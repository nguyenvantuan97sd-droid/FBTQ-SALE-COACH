/* =====================================================================
   FBTQ Sales Coach — Giai đoạn 2: nâng cấp trải nghiệm (UX layer)
   Nhúng NGAY SAU thẻ <script> gốc, trước </body>:
       <script src="/fbtq-upgrade.js"><\/script>
   Không sửa file gốc. Rollback: xoá dòng <script> trên.
   Script gốc là classic script nên các hàm/biến toàn cục (go, R, st, page,
   msgs, auth, mview, logout, delVid…) dùng chung phạm vi với file này.
   ===================================================================== */
(function () {
  'use strict';
  if (typeof R === 'undefined' || typeof go !== 'function') return; // không phải trang FBTQ
  var q = function (s, r) { return (r || document).querySelector(s); };
  var qa = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var H = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); };

  /* ---------------- 1. Toast ---------------- */
  var wrap;
  function toast(msg, opt) {
    opt = opt || {};
    if (!wrap) { wrap = document.createElement('div'); wrap.className = 'toast-wrap'; wrap.setAttribute('role', 'status'); wrap.setAttribute('aria-live', 'polite'); document.body.appendChild(wrap); }
    var t = document.createElement('div');
    t.className = 'toast' + (opt.type ? ' ' + opt.type : '');
    t.innerHTML = '<span>' + H(msg) + '</span>' + (opt.action ? '<button type="button" class="toast-act">' + H(opt.action) + '</button>' : '') + '<button type="button" class="toast-x" aria-label="Đóng">×</button>';
    var close = function () { if (t.parentNode) t.parentNode.removeChild(t); };
    t.querySelector('.toast-x').onclick = close;
    if (opt.action) t.querySelector('.toast-act').onclick = function () { close(); opt.onAction && opt.onAction(); };
    wrap.appendChild(t);
    setTimeout(close, opt.ttl || (opt.type === 'bad' ? 7000 : 4500));
    return close;
  }
  window.fbtqToast = toast;
  // alert() trong mã gốc luôn là thông báo (không cần chặn UI) -> chuyển thành toast
  window.alert = function (m) { toast(m, { type: /không|lỗi|chưa|hãy|quá|tối đa/i.test(String(m)) ? 'bad' : '' }); };

  /* ---------------- 2. Dialog xác nhận (Promise) ---------------- */
  var dlgOpen = false;
  function ask(msg, opt) {
    opt = opt || {};
    return new Promise(function (res) {
      var prev = document.activeElement, bg = document.createElement('div');
      bg.className = 'dlg-bg';
      bg.innerHTML = '<div class="dlg" role="alertdialog" aria-modal="true" aria-labelledby="dlg-t" aria-describedby="dlg-m">' +
        '<h3 id="dlg-t">' + H(opt.title || 'Xác nhận') + '</h3><p id="dlg-m">' + H(msg) + '</p>' +
        '<div class="dlg-ac"><button type="button" class="btn g" data-v="0">' + H(opt.cancel || 'Huỷ') + '</button>' +
        '<button type="button" class="btn' + (opt.danger ? ' danger' : '') + '" data-v="1">' + H(opt.ok || 'Đồng ý') + '</button></div></div>';
      var done = function (v) { dlgOpen = false; document.removeEventListener('keydown', key, true); bg.remove(); if (prev && prev.focus) prev.focus(); res(v); };
      var key = function (e) {
        if (e.key === 'Escape') { e.preventDefault(); done(false); }
        if (e.key === 'Tab') { // giữ focus trong dialog
          var b = qa('button', bg), i = b.indexOf(document.activeElement);
          e.preventDefault(); b[(i + (e.shiftKey ? b.length - 1 : 1)) % b.length].focus();
        }
      };
      bg.addEventListener('click', function (e) { var v = e.target.getAttribute && e.target.getAttribute('data-v'); if (v !== null && v !== undefined) done(v === '1'); else if (e.target === bg) done(false); });
      document.addEventListener('keydown', key, true);
      document.body.appendChild(bg); dlgOpen = true;
      q('[data-v="' + (opt.danger ? '0' : '1') + '"]', bg).focus(); // thao tác nguy hiểm: focus mặc định vào Huỷ
    });
  }
  window.fbtqAsk = ask;

  /* ---------------- 3. Chống gửi trùng ---------------- */
  function once(fn) {
    var busy = false;
    return async function () {
      if (busy) return; busy = true;
      try { return await fn.apply(this, arguments); } finally { busy = false; }
    };
  }
  ['analyzeRec', 'callAnalyze', 'addVid'].forEach(function (n) {
    try { if (typeof window[n] === 'function') window[n] = once(window[n]); } catch (e) {}
  });

  /* ---------------- 4. Thay confirm() bằng dialog ---------------- */
  logout = function () {
    ask('Bạn sẽ cần đăng nhập lại để tiếp tục luyện tập.', { title: 'Đăng xuất?', ok: 'Đăng xuất' }).then(function (ok) {
      if (!ok || !auth) return;
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
      auth.signOut();
    });
  };
  if (typeof delVid === 'function') {
    delVid = async function (k, x) {
      if (!(await ask('Video sẽ bị gỡ khỏi bài học cho toàn bộ nhân viên.', { title: 'Xoá video?', ok: 'Xoá', danger: 1 }))) return;
      var old = ((VD[k] || {}).items || []).slice();
      await saveVid(k, old.filter(function (_, i) { return i != x; }));
      toast('Đã xoá video.', { action: 'Hoàn tác', ttl: 8000, onAction: function () { saveVid(k, old); } });
    };
  }
  async function clearHistory() {
    if (!(await ask('Toàn bộ kết quả luyện tập và tiến độ học sẽ bị xoá khỏi tài khoản của bạn.', { title: 'Xoá lịch sử?', ok: 'Xoá lịch sử', danger: 1 }))) return;
    var bak = { hist: st.hist, done: st.done, calls: st.calls };
    st.hist = []; st.done = {}; sync(); go('set');
    toast('Đã xoá lịch sử.', { action: 'Hoàn tác', ttl: 10000, onAction: function () { st.hist = bak.hist; st.done = bak.done; st.calls = bak.calls; sync(); go(page); toast('Đã khôi phục lịch sử.', { type: 'ok' }); } });
  }

  /* ---------------- 5. Top bar: bỏ chuông giả, thêm tiêu đề trang ---------------- */
  var pageName = function (p) { var n = (navs() || []).filter(function (x) { return x[0] === p; })[0]; return n ? n[1] : (p === 'chat' ? 'Phòng luyện tập' : ''); };
  bar = function () {
    var f = st.name.trim().split(/\s+/).pop() || 'Bạn';
    q('#tb').innerHTML = '<span class="tb-title" aria-hidden="true">' + H(pageName(page)) + '</span>' +
      '<button class="hi" onclick="go(\'set\')" aria-label="Cài đặt tài khoản">Xin chào, ' + H(f) + ' ▾</button>';
    q('#uc').innerHTML = '<div class="uc"><span class="av" aria-hidden="true">' + H(f.charAt(0).toUpperCase()) + '</span><div><b>' + H(st.name) + '</b><small>' + H(st.role) + '</small></div></div><button class="lo" onclick="logout()">↪ Đăng xuất</button>';
  };

  /* ---------------- 6. Skeleton + lỗi thân thiện cho trang quản lý ---------------- */
  var skel = '<div class="kg">' + '<div class="kpi"><span class="skel" style="height:30px;width:50%"></span><span class="skel" style="width:70%"></span></div>'.repeat(4) + '</div>' +
    '<div class="card">' + '<span class="skel"></span>'.repeat(6) + '</div>';
  mview = async function (title, fn) {
    var v = q('#v'), cur = page;
    v.innerHTML = hd(title) + '<div aria-busy="true" aria-label="Đang tải dữ liệu">' + skel + '</div>';
    try {
      var t = await loadTeam();
      if (page === cur) v.innerHTML = hd(title) + fn(t);
    } catch (e) {
      if (page !== cur) return;
      var perm = /permission/i.test((e && (e.code || e.message)) || '');
      v.innerHTML = hd(title) + '<div class="card empty"><b>Không tải được dữ liệu</b><p>' +
        (perm ? 'Tài khoản chưa có quyền xem dữ liệu nhóm. Liên hệ quản trị viên để kiểm tra phân quyền.' : 'Có thể do mất kết nối mạng. Vui lòng thử lại.') +
        '</p><button class="btn" onclick="go(\'' + cur + '\')">Thử lại</button></div>';
      if (window.console) console.error('[FBTQ] mview', e);
    }
  };

  /* ---------------- 7. Điều hướng: URL hash, nút Back, cảnh báo rời trang ---------------- */
  var initHash = (location.hash || '').slice(1), restored = false, fromPop = false;
  var valid = function (p) { return p && p !== 'm_back' && (navs() || []).some(function (n) { return n[0] === p; }); };
  var inPractice = function () {
    return (q('#ch') && Array.isArray(msgs) && msgs.some(function (m) { return m[0] === 's'; })) ||
      (typeof vr !== 'undefined' && vr) || (typeof cr !== 'undefined' && cr) || (typeof pr !== 'undefined' && pr);
  };
  var _go = go;
  go = function (p) {
    if (!restored && cl && cl.uid) { restored = true; if (valid(initHash) && initHash !== p) p = initHash; }
    if (inPractice() && p !== page) {
      ask('Buổi luyện hoặc bản ghi âm đang làm dở sẽ không được lưu.', { title: 'Rời khỏi trang?', ok: 'Rời trang', cancel: 'Ở lại', danger: 1 })
        .then(function (ok) { if (ok) { msgs = []; navTo(p); } });
      return;
    }
    navTo(p);
  };
  function navTo(p) {
    _go(p);
    try {
      var h = '#' + page;
      if (valid(page) && location.hash !== h) {
        if (fromPop) history.replaceState(null, '', h); else history.pushState(null, '', h);
      }
    } catch (e) {}
    var n = pageName(page);
    document.title = (n ? n + ' · ' : '') + 'FBTQ Sales Coach';
  }
  window.addEventListener('popstate', function () {
    var p = (location.hash || '').slice(1);
    if (!cl || !cl.uid || !valid(p) || p === page) return;
    fromPop = true; go(p); fromPop = false;
  });
  window.addEventListener('beforeunload', function (e) { if (inPractice()) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------------- 8. Phím tắt ---------------- */
  document.addEventListener('keydown', function (e) {
    if (dlgOpen) return;
    var t = e.target, typing = t && /INPUT|TEXTAREA|SELECT/.test(t.tagName);
    // Ctrl/⌘ + Enter trong phòng luyện: kết thúc & chấm điểm
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && q('#ch') && typeof finish === 'function') { e.preventDefault(); finish(); return; }
    // Alt + 1..9: chuyển mục menu
    if (e.altKey && !e.ctrlKey && /^[1-9]$/.test(e.key) && cl && cl.uid) {
      var n = (navs() || [])[+e.key - 1]; if (n) { e.preventDefault(); go(n[0]); } return;
    }
    // Enter/Space trên link giả (a[onclick] không có href)
    if (!typing && (e.key === 'Enter' || e.key === ' ') && t && t.matches && t.matches('a[role="button"]')) { e.preventDefault(); t.click(); }
  });

  /* ---------------- 9. Hậu xử lý DOM sau mỗi lần render ---------------- */
  function trendText() {
    var h = st.hist || [];
    if (h.length < 2) return h.length ? 'Luyện thêm một buổi để thấy mức tiến bộ của bạn.' : 'Bắt đầu buổi luyện đầu tiên để có điểm trung bình.';
    var d = h[0].total - h[1].total;
    return d > 0 ? 'Buổi gần nhất tăng ' + d + ' điểm so với buổi trước. Tiếp tục nhé!' : d < 0 ? 'Buổi gần nhất giảm ' + (-d) + ' điểm. Xem phiếu để biết cần cải thiện gì.' : 'Điểm giữ nguyên so với buổi trước.';
  }
  function enhance() {
    // Menu: aria-current, aria-label
    var nv = q('#nav'); if (nv && !nv.getAttribute('aria-label')) nv.setAttribute('aria-label', 'Điều hướng chính');
    qa('#nav button').forEach(function (b) { if (b.classList.contains('on')) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    // Link giả -> truy cập được bằng bàn phím
    qa('a[onclick]:not([href]):not([role])').forEach(function (a) { a.setAttribute('role', 'button'); a.setAttribute('tabindex', '0'); });
    // Icon SVG trang trí
    qa('#nav svg:not([aria-hidden]), .t4 svg:not([aria-hidden])').forEach(function (s) { s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false'); });

    var v = q('#v'); if (!v) return;
    // Trang chủ: nhãn bảng xếp hạng đúng sự thật + lời động viên theo dữ liệu thật
    qa('.bx h3', v).forEach(function (h) {
      var tn = h.firstChild;
      if (tn && tn.nodeType === 3 && /tuần này/.test(tn.nodeValue)) { tn.nodeValue = tn.nodeValue.replace(' tuần này', ' (điểm trung bình)'); }
    });
    var em = q('.goal em', v); if (em && !em.dataset.fx) { em.dataset.fx = 1; em.textContent = trendText(); }

    // Cài đặt: xoá lịch sử có dialog + hoàn tác, thêm nút đăng xuất
    qa('button[onclick*="Xóa toàn bộ lịch sử"]', v).forEach(function (b) { b.removeAttribute('onclick'); b.classList.add('danger-g'); b.onclick = clearHistory; });
    var setCard = q('#nm', v);
    if (setCard && !q('#fx-logout', v)) {
      var c = document.createElement('div'); c.className = 'card'; c.id = 'fx-logout';
      c.innerHTML = '<h3>Phiên đăng nhập</h3><p class="sub" style="margin:0 0 10px">Đăng xuất khi dùng máy chung để bảo vệ dữ liệu luyện tập.</p><button class="btn g" type="button">↪ Đăng xuất</button>' +
        '<h3 style="margin-top:18px">Phím tắt</h3><p class="sub" style="margin:0">Alt + 1…9: chuyển mục menu · Ctrl/⌘ + Enter: kết thúc & chấm điểm trong phòng luyện · Esc: đóng hộp thoại.</p>';
      c.querySelector('button').onclick = function () { logout(); };
      v.appendChild(c);
    }
    // Tên hiển thị: báo đã lưu
    var nmBtn = setCard && setCard.nextElementSibling;
    if (nmBtn && nmBtn.tagName === 'BUTTON' && !nmBtn.dataset.fx) {
      nmBtn.dataset.fx = 1;
      nmBtn.addEventListener('click', function () { setTimeout(function () { toast('Đã lưu tên hiển thị.', { type: 'ok' }); }, 0); });
    }

    // Empty state có hành động
    qa('.card > p', v).forEach(function (p) {
      if (p.dataset.fx) return;
      if (p.textContent.trim() === 'Chưa có kết quả.') {
        p.dataset.fx = 1;
        p.outerHTML = '<div class="empty"><b>Chưa có kết quả đánh giá</b><p>Hoàn thành một buổi luyện với AI để nhận phiếu chấm điểm theo 7 tiêu chí.</p><button class="btn" onclick="go(\'prac\')">▶ Bắt đầu luyện tập</button></div>';
      }
    });

    // Phòng luyện: khoá nút đọc to nếu trình duyệt không hỗ trợ (tránh lỗi JS)
    if (!('speechSynthesis' in window)) {
      qa('.tg input', v).forEach(function (i) { i.disabled = true; i.checked = false; i.parentNode.title = 'Trình duyệt không hỗ trợ đọc to'; });
      try { tts = false; } catch (e) {}
    }
    var inp = q('#in', v); if (inp && !inp.getAttribute('aria-label')) inp.setAttribute('aria-label', 'Câu trả lời của bạn');
    var ch = q('#ch', v); if (ch && !ch.getAttribute('role')) { ch.setAttribute('role', 'log'); ch.setAttribute('aria-live', 'polite'); ch.setAttribute('aria-label', 'Hội thoại với khách hàng'); }
  }
  var pend = false;
  var mo = new MutationObserver(function () { if (pend) return; pend = true; Promise.resolve().then(function () { pend = false; enhance(); }); });
  ['#v', '#nav', '#tb'].forEach(function (s) { var n = q(s); if (n) mo.observe(n, { childList: true, subtree: true }); });
  var main = q('main'); if (main) { main.id = main.id || 'main'; main.setAttribute('tabindex', '-1'); }
  enhance();

  /* ---------------- 10. Lỗi không bắt được -> thông báo dễ hiểu ---------------- */
  window.addEventListener('unhandledrejection', function (e) {
    var m = String((e.reason && (e.reason.code || e.reason.message)) || '');
    if (/network|unavailable|offline/i.test(m)) toast('Mất kết nối mạng. Dữ liệu sẽ được lưu khi có mạng trở lại.', { type: 'bad' });
  });
  window.addEventListener('offline', function () { toast('Bạn đang offline. Kết quả có thể chưa được đồng bộ.', { type: 'bad' }); });
  window.addEventListener('online', function () { toast('Đã kết nối lại.', { type: 'ok' }); try { sync(); } catch (e) {} });
})();
