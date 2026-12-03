/* FBTQ — Giao diện Đăng nhập / Đăng ký cao cấp.
   Chỉ thêm phần trình bày quanh form có sẵn (#auth): không đổi id, không đổi logic đăng nhập, đăng ký, quên mật khẩu.
   Gỡ bỏ: xoá khối <script id="fbtq-auth-js"> và <style id="fbtq-auth-css">. */
(function () {
  var A = document.getElementById('auth'); if (!A || A.classList.contains('ax')) return;
  var ab = A.querySelector('.ab'); if (!ab) return;
  var $ = function (id) { return document.getElementById(id); };
  var I = {
    bolt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
    chart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/></svg>',
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    eyeOff: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7a9.6 9.6 0 0 0 4.4-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>'
  };

  /* 1. Bố cục hai cột: bảng thương hiệu bên trái, form bên phải */
  A.classList.add('ax');
  var brand = document.createElement('section');
  brand.className = 'ax-brand'; brand.setAttribute('aria-label', 'Giới thiệu FBTQ Sales Coach');
  brand.innerHTML =
    '<div class="ax-glow" aria-hidden="true"></div>' +
    '<p class="ax-chip"><span></span>Media FBTQ · Ứng dụng nội bộ</p>' +
    '<div class="ax-hero">' +
      '<h1>Học đúng. <br>Luyện chuẩn. <br><em>Chốt tốt.</em></h1>' +
      '<p>Phòng tập gọi điện của đội Telesale: luyện với khách hàng ảo AI, nhận phiếu chấm ngay sau mỗi buổi, nghe máy khi đã đủ chuẩn.</p>' +
      '<ul class="ax-pts">' +
        '<li><i>' + I.bolt + '</i><div><b>Khách hàng ảo AI</b><span>Nhắn tin hoặc gọi thoại, luyện bất cứ lúc nào</span></div></li>' +
        '<li><i>' + I.chart + '</i><div><b>Chấm điểm 7 tiêu chí</b><span>Biết ngay câu nào cần nói khác đi</span></div></li>' +
        '<li><i>' + I.shield + '</i><div><b>Sát hạch trước khi nghe máy</b><span>Tư vấn đúng mực, tuân thủ quy định</span></div></li>' +
      '</ul>' +
    '</div>' +
    '<p class="ax-foot">© ' + new Date().getFullYear() + ' Công ty Cổ phần Truyền thông Media FBTQ</p>';
  var side = document.createElement('div'); side.className = 'ax-side';
  A.insertBefore(brand, ab); A.insertBefore(side, ab); side.appendChild(ab);
  var trust = document.createElement('p'); trust.className = 'ax-trust';
  trust.innerHTML = I.lock + '<span>Kết nối bảo mật · Chỉ email <b>@mediafbtq.com</b> đã xác minh</span>';
  side.appendChild(trust);

  /* 2. Nhãn ô nhập, nút hiện mật khẩu, cảnh báo Caps Lock, độ mạnh mật khẩu (chỉ gợi ý, không đổi quy tắc) */
  var lab = function (forId, text, cls) { var l = document.createElement('label'); l.htmlFor = forId; l.className = 'ax-l ' + (cls || ''); l.textContent = text; return l; };
  var arn = $('arn'), aem = $('aem'), apw = $('apw'), eye = $('aeye'), apwBox = ab.querySelector('.apw');
  var lName = lab('arn', 'Họ và tên', 'ax-ln'), lMail = lab('aem', 'Email công ty'), lPw = lab('apw', 'Mật khẩu');
  if (arn) { arn.parentNode.insertBefore(lName, arn); arn.placeholder = 'Ví dụ: Nguyễn Văn An'; }
  if (aem) { aem.parentNode.insertBefore(lMail, aem); aem.placeholder = 'ten@mediafbtq.com'; }
  if (apwBox) { apwBox.parentNode.insertBefore(lPw, apwBox); apw.placeholder = 'Tối thiểu 6 ký tự'; }
  var paintEye = function () { if (!eye || !apw) return; var shown = apw.type === 'text'; eye.innerHTML = shown ? I.eyeOff : I.eye; eye.setAttribute('aria-label', shown ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'); eye.setAttribute('aria-pressed', shown ? 'true' : 'false'); };
  if (eye) { eye.addEventListener('click', function () { setTimeout(paintEye, 0); }); paintEye(); }
  var caps = document.createElement('p'); caps.className = 'ax-caps'; caps.hidden = true; caps.textContent = 'Caps Lock đang bật';
  var meter = document.createElement('div'); meter.className = 'ax-meter'; meter.hidden = true;
  meter.innerHTML = '<div class="ax-bars"><i></i><i></i><i></i><i></i></div><span></span>';
  if (apwBox) { apwBox.parentNode.insertBefore(caps, apwBox.nextSibling); apwBox.parentNode.insertBefore(meter, caps.nextSibling); }
  var capsCheck = function (e) { if (e && e.getModifierState) caps.hidden = !e.getModifierState('CapsLock'); };
  if (apw) {
    apw.addEventListener('keyup', capsCheck); apw.addEventListener('keydown', capsCheck);
    apw.addEventListener('blur', function () { caps.hidden = true; });
    apw.addEventListener('input', paintMeter);
  }
  function score(p) {
    if (!p) return 0; var s = 0;
    if (p.length >= 6) s++; if (p.length >= 10) s++;
    if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++;
    if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) s++;
    return Math.max(1, Math.min(4, s));
  }
  function paintMeter() {
    var up = A.classList.contains('ax-up'); meter.hidden = !up || !apw.value;
    if (meter.hidden) return;
    var s = score(apw.value), names = ['', 'Yếu', 'Trung bình', 'Khá', 'Mạnh'];
    meter.setAttribute('data-s', s); meter.querySelector('span').textContent = 'Độ mạnh mật khẩu: ' + names[s];
  }

  /* 3. Tiêu đề theo chế độ: theo dõi tab có sẵn (#atu.on) thay vì sửa setMode */
  var h2 = ab.querySelector('.af h2'), sub = ab.querySelector('.af .as'), tabs = ab.querySelector('.at');
  function sync() {
    var up = !!($('atu') && $('atu').classList.contains('on'));
    A.classList.toggle('ax-up', up);
    if (tabs) tabs.classList.toggle('ax-r', up);
    if (h2) h2.textContent = up ? 'Tạo tài khoản mới' : 'Chào mừng trở lại';
    if (sub) sub.textContent = up ? 'Dùng email công ty để bắt đầu luyện tập.' : 'Đăng nhập để tiếp tục hành trình luyện tập của bạn.';
    if (apw) apw.autocomplete = up ? 'new-password' : 'current-password';
    paintMeter();
  }
  if ($('atu')) new MutationObserver(sync).observe($('atu'), { attributes: true, attributeFilter: ['class'] });
  sync();

  /* 4. Trạng thái đang xử lý của nút chính (đọc thuộc tính disabled có sẵn) */
  var btn = $('alg');
  if (btn) new MutationObserver(function () { btn.classList.toggle('ax-busy', btn.disabled && !document.body.classList.contains('chk')); btn.setAttribute('aria-busy', btn.disabled ? 'true' : 'false'); }).observe(btn, { attributes: true, attributeFilter: ['disabled'] });

  window.FBTQAuthUI = { sync: sync, score: score };
})();
