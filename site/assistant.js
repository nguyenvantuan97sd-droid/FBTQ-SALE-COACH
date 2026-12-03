/* FBTQ — Trợ lý FBTQ (robot AI hỗ trợ trong app).
   Nút robot nổi góc phải → khung chat: hướng dẫn dùng app, giải đáp kiến thức đào tạo, kỹ năng tư vấn.
   Trả lời bằng AI qua /api/ai (đã kiểm tra đăng nhập ở máy chủ); khi AI không phản hồi thì trả lời từ
   hướng dẫn có sẵn bên dưới và nói rõ điều đó. Không ghi gì vào Firestore.
   Gỡ bỏ: xoá khối <script id="fbtq-assistant-js"> và <style id="fbtq-assistant-css">. */
(function () {
  if (window.FBTQAssistant) return;
  var NAME = 'Trợ lý FBTQ';
  var PAGES = {
    home: 'Trang chủ', prac: 'Luyện tập với AI', duel: 'Đấu trường', call: 'Phân tích cuộc gọi', lib: 'Thư viện đào tạo',
    phr: 'Câu hay của đội', res: 'Kết quả đánh giá', rep: 'Báo cáo & Thống kê', cert: 'Sát hạch nghe máy', set: 'Cài đặt',
    m_home: 'Tổng quan nhóm', m_staff: 'Nhân viên', m_sess: 'Buổi luyện tập', m_flags: 'Cờ lỗi', m_calls: 'Cuộc gọi',
    m_chart: 'Báo cáo biểu đồ', m_cert: 'Sát hạch', m_duel: 'Đấu trường', m_phr: 'Câu hay của đội', m_kb: 'Kho kiến thức AI',
    m_roles: 'Phân quyền', m_notice: 'Thông báo'
  };
  var STAFF = ['home', 'prac', 'duel', 'call', 'lib', 'phr', 'res', 'rep', 'cert', 'set'];
  var LEAD = ['m_home', 'm_staff', 'm_sess', 'm_flags', 'm_calls', 'm_chart', 'm_cert', 'm_duel', 'm_phr', 'lib', 'm_kb', 'm_roles', 'm_notice', 'set'];

  /* Hướng dẫn sử dụng: nguồn chính xác về app cho AI, và là câu trả lời dự phòng khi AI không phản hồi. */
  var GUIDE = [
    { r: 's', k: 'luyen tap bat dau tinh huong khach ao chat', go: ['prac'], t: 'Luyện tập với AI', a: 'Vào **Luyện tập → Luyện tập với AI**, chọn một tình huống (ví dụ khách ngại giá, khách muốn suy nghĩ thêm) rồi bấm **Bắt đầu**. Tư vấn bằng tin nhắn như với khách thật; xong bấm **Kết thúc & chấm điểm** để nhận phiếu kết quả.' },
    { r: 's', k: 'goi thoai giong noi micro noi chuyen', go: ['prac'], t: 'Gọi thoại với khách ảo', a: 'Trong **Luyện tập với AI**, chọn tình huống rồi bấm **📞 Gọi thoại** để nói chuyện bằng giọng nói. Dùng Chrome hoặc Edge và cho phép micro. Kết thúc cuộc gọi, bản ghi được chấm điểm như buổi nhắn tin.' },
    { r: 's', k: 'phieu ket qua diem tieu chi nhan xet duong niem tin xem lai', go: ['res'], t: 'Phiếu kết quả', a: 'Sau mỗi buổi, phiếu kết quả có điểm **7 tiêu chí (thang 100)**, điểm làm tốt, điểm cần cải thiện, câu nên nói thay, cờ lỗi tuân thủ và **đường niềm tin** của khách theo từng lượt. Xem lại ở **Kết quả của tôi → Kết quả đánh giá**.' },
    { r: 's', k: 'tai file ghi am phan tich cuoc goi that chuyen thanh chu dan noi dung', go: ['call'], t: 'Phân tích cuộc gọi thật', a: 'Vào **Luyện tập → Phân tích cuộc gọi**. Bấm **Tải file ghi âm** (mp3, m4a, wav…) để app chuyển giọng nói thành chữ, hoặc dán nội dung cuộc gọi, rồi bấm **Phân tích bằng AI**. App không lưu file ghi âm, chỉ lưu bản chữ. Không nhập thông tin định danh hay hồ sơ sức khỏe của khách.' },
    { r: 's', k: 'sat hach nghe may chung nhan du dieu kien khoa', go: ['home'], t: 'Sát hạch nghe máy', a: 'Để được nghe máy khách thật, bạn cần đạt điểm chuẩn ở các **tình huống bắt buộc** và không vi phạm tuân thủ. Tiến độ hiện ở thẻ **Sát hạch “Đủ điều kiện nghe máy”** trên Trang chủ. Đạt đủ thì được cấp chứng nhận. Nếu bị giao **sát hạch lại**, trang chủ sẽ hiện lý do và các tình huống cần làm lại.' },
    { r: 's', k: 'dau truong thach dau khach cua tuan thi dau luat vang', go: ['duel'], t: 'Đấu trường', a: 'Vào **Luyện tập → Đấu trường**: thách đấu 1-1 với đồng nghiệp trên cùng một khách, hoặc chơi **Khách của tuần** để so điểm với cả đội. Vi phạm **Luật vàng** (hứa chắc khỏi bệnh, chẩn đoán, dọa biến chứng) là thua ngay.' },
    { r: 's', k: 'cau hay gui binh chon phieu thu vien so tay', go: ['phr'], t: 'Câu hay của đội', a: 'Vào **Học tập → Câu hay của đội** để xem, gửi và bỏ phiếu cho câu tư vấn hay. Câu được Quản lý duyệt và đủ phiếu sẽ thành câu mẫu cho AI.' },
    { r: 's', k: 'thu vien tai lieu hoc tim kiem kien thuc san pham kich ban', go: ['lib'], t: 'Thư viện đào tạo', a: 'Vào **Học tập → Thư viện đào tạo** để đọc sổ tay hội nhập, kiến thức sản phẩm, kịch bản tư vấn. Có ô tìm kiếm trong thư viện, và **Ctrl+K** để tìm nhanh mọi nơi trong app.' },
    { r: 's', k: 'bao cao thong ke tien do diem trung binh', go: ['rep'], t: 'Báo cáo & Thống kê', a: 'Vào **Kết quả của tôi → Báo cáo & Thống kê** để xem điểm trung bình, điểm theo từng tiêu chí và tiến độ chương trình đào tạo.' },
    { r: '*', k: 'doi mat khau ho so anh dai dien cai dat tai khoan thong tin', go: ['set'], t: 'Tài khoản và mật khẩu', a: 'Vào **Cài đặt** để sửa hồ sơ, ảnh đại diện và đổi mật khẩu. Quên mật khẩu thì ở màn hình đăng nhập bấm **Quên mật khẩu?**, nhập email công ty để nhận link đặt lại.' },
    { r: '*', k: 'giao dien toi sang tim nhanh ctrl k', go: [], t: 'Tìm nhanh, giao diện', a: 'Bấm **Ctrl+K** (hoặc ô Tìm nhanh trên thanh trên cùng) để tìm trang, chức năng, tài liệu. Nút mặt trăng/mặt trời trên thanh trên cùng đổi giao diện sáng/tối.' },
    { r: 'l', k: 'tong quan nhom kpi can kem cap chua luyen', go: ['m_home'], t: 'Tổng quan nhóm', a: 'Vào **Tổng quan nhóm** để xem KPI (nhân viên đã luyện, số buổi, điểm TB, cờ lỗi), xu hướng điểm, điểm yếu theo tiêu chí, danh sách **Cần kèm cặp** và **Chưa luyện**. Có bộ lọc 7 ngày, 30 ngày, tất cả.' },
    { r: 'l', k: 'giao sat hach lai tam khoa ty le chot cap thu hoi chung nhan diem dat', go: ['m_cert'], t: 'Quản lý sát hạch', a: 'Vào **Huấn luyện → Sát hạch**: cài tình huống bắt buộc và điểm đạt, nhập **tỉ lệ chốt** thực tế, cấp hoặc thu hồi chứng nhận, và bấm **Giao sát hạch** cho nhân viên cần làm lại (nhân viên bị tạm khóa nghe máy đến khi đạt).' },
    { r: 'l', k: 'co loi vi pham tuan thu cam ket chan doan ap luc', go: ['m_flags'], t: 'Cờ lỗi', a: 'Vào **Đội ngũ → Cờ lỗi** để xem các buổi bị gắn cờ (cam kết khỏi bệnh, chẩn đoán, gây áp lực…) và bấm **Xem hội thoại** để đọc đúng câu vi phạm.' },
    { r: 'l', k: 'xem lai buoi luyen hoi thoai nhan vien cham diem', go: ['m_sess'], t: 'Buổi luyện tập', a: 'Vào **Đội ngũ → Buổi luyện tập**, chọn nhân viên để xem điểm, nhận xét AI và toàn bộ hội thoại từng buổi; có nút **In phiếu**.' },
    { r: 'l', k: 'them nhan vien moi loi moi phan quyen vai tro xoa khoi phuc tai khoan', go: ['m_roles', 'm_staff'], t: 'Nhân viên và phân quyền', a: 'Vào **Quản trị → Phân quyền** để mời nhân viên mới (người được mời đăng ký bằng đúng email đó sẽ nhận vai trò đã chọn), đổi vai trò, sửa hồ sơ, xóa (vô hiệu hóa) hoặc khôi phục tài khoản. Danh sách đầy đủ ở **Đội ngũ → Nhân viên**.' },
    { r: 'l', k: 'kho kien thuc them tai lieu bang gia tinh huong moi ai', go: ['m_kb'], t: 'Kho kiến thức AI', a: 'Vào **Nội dung đào tạo → Kho kiến thức AI** để thêm tài liệu, bảng giá, tình huống luyện tập mới. AI dùng ngay khi đóng vai khách và chấm điểm.' },
    { r: 'l', k: 'tao khach cua tuan dau truong', go: ['m_duel'], t: 'Đấu trường (quản lý)', a: 'Vào **Huấn luyện → Đấu trường** và bấm **Tạo Khách của tuần** để cả đội cùng luyện một khách và so điểm.' },
    { r: 'l', k: 'gui thong bao ca doi', go: ['m_notice'], t: 'Thông báo', a: 'Vào **Quản trị → Thông báo** để gửi thông báo tới cả đội.' },
    { r: 'l', k: 'duyet cau hay cho duyet', go: ['m_phr'], t: 'Duyệt câu hay', a: 'Vào **Huấn luyện → Câu hay của đội**, mục **Chờ duyệt**, để duyệt câu tư vấn hay của nhân viên.' },
    { r: 'l', k: 'xuat du lieu thu nghiem an danh', go: ['set'], t: 'Xuất dữ liệu thử nghiệm', a: 'Vào **Cài đặt**, thẻ **Xuất dữ liệu thử nghiệm (ẩn danh)**, bấm **Xuất dữ liệu thử nghiệm**. App chỉ đọc, file tải về đã thay tên, email, số điện thoại.' }
  ];
  var CHIPS = {
    s: ['Bắt đầu luyện tập thế nào?', 'Làm sao để được nghe máy?', 'Khách chê giá đắt thì nói sao?', 'Tải file ghi âm để phân tích'],
    l: ['Ai trong đội cần kèm cặp?', 'Giao sát hạch lại thế nào?', 'Thêm nhân viên mới', 'Cập nhật kho kiến thức AI']
  };

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var fold = function (s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd'); };
  var words = function (s) { return fold(s).split(/[^a-z0-9]+/).filter(function (w) { return w.length >= 2; }); };
  var lead = function () { try { return typeof isLead === 'function' ? !!isLead() : false; } catch (e) { return false; } };
  var user = function () { try { return auth && auth.currentUser; } catch (e) { return null; } };
  var curPage = function () { try { return typeof page === 'string' ? page : ''; } catch (e) { return ''; } };
  var myName = function () { try { return (st && st.name) || ''; } catch (e) { return ''; } };
  var allowed = function () { return lead() ? LEAD : STAFF; };

  var S = { open: false, busy: false, msgs: [], key: '' };
  function store() { try { sessionStorage.setItem(S.key, JSON.stringify(S.msgs.slice(-30))); } catch (e) {} }
  function restore() { try { S.msgs = JSON.parse(sessionStorage.getItem(S.key) || '[]') || []; } catch (e) { S.msgs = []; } }

  /* ---------- Giao diện ---------- */
  /* Robot vẽ bằng vector (SVG): nét sắc ở mọi kích cỡ, nhẹ, không cần tải ảnh. Một bộ <defs> dùng chung. */
  var RB_DEFS = "<radialGradient id=\"rb-bg\" cx=\"50%\" cy=\"38%\" r=\"70%\"><stop offset=\"0\" stop-color=\"#3b8cff\"/><stop offset=\".55\" stop-color=\"#1450c8\"/><stop offset=\"1\" stop-color=\"#0a245e\"/></radialGradient><radialGradient id=\"rb-halo\" cx=\"50%\" cy=\"45%\" r=\"50%\"><stop offset=\"0\" stop-color=\"#8fd0ff\" stop-opacity=\".55\"/><stop offset=\"1\" stop-color=\"#8fd0ff\" stop-opacity=\"0\"/></radialGradient><linearGradient id=\"rb-shell\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#ffffff\"/><stop offset=\".55\" stop-color=\"#e9eff8\"/><stop offset=\"1\" stop-color=\"#b8c6dc\"/></linearGradient><radialGradient id=\"rb-shellHi\" cx=\"35%\" cy=\"22%\" r=\"60%\"><stop offset=\"0\" stop-color=\"#ffffff\" stop-opacity=\".95\"/><stop offset=\"1\" stop-color=\"#ffffff\" stop-opacity=\"0\"/></radialGradient><linearGradient id=\"rb-visor\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#1b2f5e\"/><stop offset=\".5\" stop-color=\"#0b1633\"/><stop offset=\"1\" stop-color=\"#050b1c\"/></linearGradient><linearGradient id=\"rb-visorRef\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0\" stop-color=\"#ffffff\" stop-opacity=\".38\"/><stop offset=\".6\" stop-color=\"#ffffff\" stop-opacity=\"0\"/></linearGradient><linearGradient id=\"rb-eye\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#b9f1ff\"/><stop offset=\"1\" stop-color=\"#36c6ff\"/></linearGradient><linearGradient id=\"rb-cup\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0\" stop-color=\"#2a3f6e\"/><stop offset=\"1\" stop-color=\"#0d1838\"/></linearGradient><linearGradient id=\"rb-body\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#f4f7fc\"/><stop offset=\"1\" stop-color=\"#aebdd6\"/></linearGradient><linearGradient id=\"rb-rim\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0\"><stop offset=\"0\" stop-color=\"#7fd6ff\" stop-opacity=\".9\"/><stop offset=\".25\" stop-color=\"#7fd6ff\" stop-opacity=\"0\"/><stop offset=\".75\" stop-color=\"#7fd6ff\" stop-opacity=\"0\"/><stop offset=\"1\" stop-color=\"#7fd6ff\" stop-opacity=\".7\"/></linearGradient><radialGradient id=\"rb-visorGlow\" cx=\"50%\" cy=\"100%\" r=\"70%\"><stop offset=\"0\" stop-color=\"#2a6cff\" stop-opacity=\".55\"/><stop offset=\"1\" stop-color=\"#2a6cff\" stop-opacity=\"0\"/></radialGradient><linearGradient id=\"rb-chrome\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#e8eef8\"/><stop offset=\".5\" stop-color=\"#8fa1bf\"/><stop offset=\"1\" stop-color=\"#d7e0ee\"/></linearGradient><filter id=\"rb-glow\" x=\"-50%\" y=\"-50%\" width=\"200%\" height=\"200%\"><feGaussianBlur stdDeviation=\"3.2\" result=\"b\"/><feMerge><feMergeNode in=\"b\"/><feMergeNode in=\"SourceGraphic\"/></feMerge></filter><filter id=\"rb-soft\" x=\"-20%\" y=\"-20%\" width=\"140%\" height=\"160%\"><feDropShadow dx=\"0\" dy=\"6\" stdDeviation=\"6\" flood-color=\"#020a24\" flood-opacity=\".45\"/></filter><clipPath id=\"rb-circ\"><circle cx=\"120\" cy=\"120\" r=\"120\"/></clipPath>";
  var RB_BODY = "<g clip-path=\"url(#rb-circ)\"><rect width=\"240\" height=\"240\" fill=\"url(#rb-bg)\"/><circle cx=\"120\" cy=\"112\" r=\"96\" fill=\"url(#rb-halo)\"/><g fill=\"#cfe9ff\" opacity=\".7\"><path d=\"M38 58l2 6 6 2-6 2-2 6-2-6-6-2 6-2z\"/><path d=\"M202 74l1.5 4.5 4.5 1.5-4.5 1.5-1.5 4.5-1.5-4.5-4.5-1.5 4.5-1.5z\"/><circle cx=\"196\" cy=\"150\" r=\"1.6\"/><circle cx=\"46\" cy=\"160\" r=\"1.3\"/><circle cx=\"178\" cy=\"40\" r=\"1.2\"/></g><g filter=\"url(#rb-soft)\"><path d=\"M44 250c4-38 34-58 76-58s72 20 76 58z\" fill=\"url(#rb-body)\"/><path d=\"M86 196c10 8 22 12 34 12s24-4 34-12\" fill=\"none\" stroke=\"#8fa3c4\" stroke-width=\"2\"/><rect x=\"102\" y=\"176\" width=\"36\" height=\"22\" rx=\"8\" fill=\"url(#rb-chrome)\"/><path d=\"M104 184h32M104 190h32\" stroke=\"#7d8fae\" stroke-width=\"1.4\" opacity=\".7\"/><path d=\"M70 222c8-10 20-16 32-18M170 222c-8-10-20-16-32-18\" fill=\"none\" stroke=\"#9db0cf\" stroke-width=\"2\" stroke-linecap=\"round\"/><circle cx=\"120\" cy=\"226\" r=\"9\" fill=\"#0d1838\"/><circle cx=\"120\" cy=\"226\" r=\"5\" fill=\"url(#rb-eye)\" filter=\"url(#rb-glow)\"/></g><path d=\"M50 112c0-46 31-78 70-78s70 32 70 78\" fill=\"none\" stroke=\"#0f1d42\" stroke-width=\"9\" stroke-linecap=\"round\"/><path d=\"M50 112c0-46 31-78 70-78s70 32 70 78\" fill=\"none\" stroke=\"#3a5ea8\" stroke-width=\"3\" stroke-linecap=\"round\" opacity=\".7\"/><g filter=\"url(#rb-soft)\"><rect x=\"52\" y=\"52\" width=\"136\" height=\"122\" rx=\"56\" fill=\"url(#rb-shell)\"/><rect x=\"52\" y=\"52\" width=\"136\" height=\"122\" rx=\"56\" fill=\"url(#rb-shellHi)\"/><rect x=\"53.5\" y=\"53.5\" width=\"133\" height=\"119\" rx=\"55\" fill=\"none\" stroke=\"url(#rb-rim)\" stroke-width=\"3\"/><path d=\"M70 160c14 10 31 14 50 14s36-4 50-14\" fill=\"none\" stroke=\"#9fb1cd\" stroke-width=\"2\" opacity=\".6\"/></g><rect x=\"113\" y=\"44\" width=\"14\" height=\"10\" rx=\"4\" fill=\"#c4d1e5\"/><circle cx=\"120\" cy=\"42\" r=\"5\" fill=\"url(#rb-eye)\" filter=\"url(#rb-glow)\"/><rect x=\"66\" y=\"78\" width=\"108\" height=\"70\" rx=\"32\" fill=\"url(#rb-visor)\"/><rect x=\"66\" y=\"78\" width=\"108\" height=\"70\" rx=\"32\" fill=\"url(#rb-visorGlow)\"/><rect x=\"66\" y=\"78\" width=\"108\" height=\"70\" rx=\"32\" fill=\"none\" stroke=\"#5e7bb5\" stroke-width=\"1.5\" opacity=\".55\"/><g class=\"fa-eyes\" filter=\"url(#rb-glow)\" fill=\"none\" stroke=\"url(#rb-eye)\" stroke-width=\"6.5\" stroke-linecap=\"round\"><path d=\"M86 116c4-8 16-8 20 0\"/><path d=\"M134 116c4-8 16-8 20 0\"/></g><path d=\"M110 132c6 5 14 5 20 0\" fill=\"none\" stroke=\"#5fd4ff\" stroke-width=\"3.2\" stroke-linecap=\"round\" filter=\"url(#rb-glow)\" opacity=\".9\"/><path d=\"M76 92c6-8 18-12 34-12h22c-30 2-44 10-52 26z\" fill=\"url(#rb-visorRef)\"/><g><rect x=\"36\" y=\"94\" width=\"28\" height=\"52\" rx=\"13\" fill=\"url(#rb-chrome)\"/><rect x=\"38\" y=\"96\" width=\"24\" height=\"48\" rx=\"11\" fill=\"url(#rb-cup)\"/><rect x=\"44\" y=\"104\" width=\"10\" height=\"32\" rx=\"5\" fill=\"#1f6feb\"/><rect x=\"46\" y=\"106\" width=\"3\" height=\"20\" rx=\"1.5\" fill=\"#9cc7ff\" opacity=\".7\"/><rect x=\"176\" y=\"94\" width=\"28\" height=\"52\" rx=\"13\" fill=\"url(#rb-chrome)\"/><rect x=\"178\" y=\"96\" width=\"24\" height=\"48\" rx=\"11\" fill=\"url(#rb-cup)\"/><rect x=\"186\" y=\"104\" width=\"10\" height=\"32\" rx=\"5\" fill=\"#1f6feb\"/><rect x=\"188\" y=\"106\" width=\"3\" height=\"20\" rx=\"1.5\" fill=\"#9cc7ff\" opacity=\".7\"/></g><path d=\"M52 142c2 22 18 34 40 34\" fill=\"none\" stroke=\"#0f1d42\" stroke-width=\"5\" stroke-linecap=\"round\"/><rect x=\"88\" y=\"169\" width=\"16\" height=\"11\" rx=\"5.5\" fill=\"#0f1d42\"/><circle cx=\"100\" cy=\"174.5\" r=\"2.6\" fill=\"#5fd4ff\" filter=\"url(#rb-glow)\"/></g><circle cx=\"120\" cy=\"120\" r=\"118.5\" fill=\"none\" stroke=\"#ffffff\" stroke-opacity=\".18\" stroke-width=\"3\"/>";
  var robotSVG = function (full) { return '<svg viewBox="' + (full ? '0 0 240 240' : '30 24 180 180') + '" aria-hidden="true" focusable="false">' + RB_BODY + '</svg>'; };
  var defsHost = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  defsHost.setAttribute('width', '0'); defsHost.setAttribute('height', '0'); defsHost.setAttribute('aria-hidden', 'true');
  defsHost.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  defsHost.innerHTML = '<defs>' + RB_DEFS + '</defs>'; document.body.appendChild(defsHost);
  var faces = function (el) { [].forEach.call(el.querySelectorAll('.fa-face'), function (f) { if (!f.firstChild) f.innerHTML = robotSVG(f.classList.contains('fa-big')); }); };
  var root = document.createElement('div'); root.id = 'fa'; root.hidden = true;
  root.innerHTML =
    '<div class="fa-hi" id="fa-hi" hidden><button type="button" class="fa-hi-x" aria-label="Ẩn lời chào">×</button><b>Xin chào!</b> Mình là ' + NAME + '. Cần hỗ trợ gì cứ hỏi mình nhé.</div>' +
    '<button type="button" class="fa-btn" id="fa-btn" aria-label="Mở ' + NAME + '" aria-expanded="false" aria-controls="fa-panel"><span class="fa-face" aria-hidden="true"></span><span class="fa-ring" aria-hidden="true"></span><span class="fa-tag">' + NAME + '</span></button>' +
    '<section class="fa-panel" id="fa-panel" role="dialog" aria-label="' + NAME + '" hidden>' +
      '<header class="fa-hd"><span class="fa-face fa-av" aria-hidden="true"></span><div class="fa-tt"><b>' + NAME + '</b><small><i></i>Trợ lý AI · luôn sẵn sàng</small></div>' +
        '<button type="button" class="fa-ic" id="fa-new" title="Cuộc trò chuyện mới" aria-label="Cuộc trò chuyện mới"><svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg></button>' +
        '<button type="button" class="fa-ic" id="fa-x" title="Đóng" aria-label="Đóng trợ lý"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></header>' +
      '<div class="fa-body" id="fa-body" aria-live="polite"></div>' +
      '<form class="fa-in" id="fa-form"><textarea id="fa-q" rows="1" maxlength="600" placeholder="Hỏi về cách dùng app, kỹ năng tư vấn…" aria-label="Câu hỏi cho trợ lý"></textarea>' +
        '<button type="submit" id="fa-send" aria-label="Gửi"><svg viewBox="0 0 24 24"><path d="M4 12 20 4l-6 16-3-7z"/></svg></button></form>' +
      '<p class="fa-note">Trợ lý AI có thể nhầm. Việc quan trọng hãy hỏi lại Quản lý.</p>' +
    '</section>';
  document.body.appendChild(root);
  faces(root);

  var body = $('#fa-body'), q = $('#fa-q'), panel = $('#fa-panel'), btn = $('#fa-btn'), hi = $('#fa-hi');

  function md(t) {
    var lines = esc(t).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').split(/\n/);
    var out = [], ul = false;
    lines.forEach(function (l) {
      var m = l.match(/^\s*(?:[-•*]|\d+[.)])\s+(.*)$/);
      if (m) { if (!ul) { out.push('<ul>'); ul = true; } out.push('<li>' + m[1] + '</li>'); }
      else { if (ul) { out.push('</ul>'); ul = false; } if (l.trim()) out.push('<p>' + l + '</p>'); }
    });
    if (ul) out.push('</ul>');
    return out.join('');
  }
  function goBtns(ids) {
    var ok = allowed();
    ids = (ids || []).filter(function (id, i, a) { return PAGES[id] && ok.indexOf(id) >= 0 && a.indexOf(id) === i; }).slice(0, 2);
    return ids.length ? '<div class="fa-go">' + ids.map(function (id) { return '<button type="button" data-go="' + id + '">Mở ' + esc(PAGES[id]) + ' →</button>'; }).join('') + '</div>' : '';
  }
  function bubble(m) {
    if (m.who === 'u') return '<div class="fa-m fa-u"><div class="fa-b">' + esc(m.t).replace(/\n/g, '<br>') + '</div></div>';
    return '<div class="fa-m fa-a"><span class="fa-face fa-mini" aria-hidden="true"></span><div class="fa-b">' + md(m.t) + goBtns(m.go) +
      (m.local ? '<p class="fa-src">Trả lời từ hướng dẫn có sẵn (AI tạm thời không phản hồi).</p>' : '') + '</div></div>';
  }
  function welcome() {
    var n = myName(), role = lead() ? 'l' : 's';
    return '<div class="fa-w"><span class="fa-face fa-big" aria-hidden="true"></span><h3>Xin chào' + (n && n !== 'Bạn' ? ', ' + esc(n.split(' ').pop()) : '') + '!</h3>' +
      '<p>Mình là ' + NAME + '. Mình hướng dẫn cách dùng app, giải đáp tài liệu đào tạo và gợi ý cách tư vấn khách.</p>' +
      '<div class="fa-chips">' + CHIPS[role].map(function (c) { return '<button type="button" data-q="' + esc(c) + '">' + esc(c) + '</button>'; }).join('') + '</div></div>';
  }
  function paint() {
    body.innerHTML = (S.msgs.length ? '' : welcome()) + S.msgs.map(bubble).join('') + (S.busy ? '<div class="fa-m fa-a"><span class="fa-face fa-mini" aria-hidden="true"></span><div class="fa-b fa-typing" aria-label="Trợ lý đang trả lời"><i></i><i></i><i></i></div></div>' : '');
    faces(body);
    body.scrollTop = body.scrollHeight;
  }

  /* ---------- Trả lời ---------- */
  function localAnswer(qs) {
    var role = lead() ? 'l' : 's', qw = words(qs), best = null, bs = 0;
    GUIDE.forEach(function (g) {
      if (g.r !== '*' && g.r !== role) return;
      var kw = (g.k + ' ' + fold(g.t)).split(' '), s = 0;
      qw.forEach(function (w) { if (kw.indexOf(w) >= 0) s += w.length > 3 ? 2 : 1; });
      if (s > bs) { bs = s; best = g; }
    });
    if (best && bs >= 2) return { t: best.a, go: best.go };
    return { t: 'Mình chưa tìm thấy hướng dẫn phù hợp cho câu này. Bạn thử hỏi cụ thể hơn (ví dụ “làm sao để tải file ghi âm”), dùng **Ctrl+K** để tìm nhanh, hoặc hỏi Quản lý nhé.', go: [] };
  }
  function docs(qs) {
    try {
      if (typeof DOC === 'undefined' || !DOC.length) return '';
      var qw = words(qs).filter(function (w) { return w.length >= 3; }); if (!qw.length) return '';
      var plain = (window.FBTQ_AIKB && FBTQ_AIKB.plain) || function (h) { var d = document.createElement('div'); d.innerHTML = h; return d.textContent || ''; };
      var chunks = [];
      DOC.forEach(function (d) {
        var txt = plain(d[1]).replace(/\s+/g, ' '), title = d[0];
        for (var i = 0; i < txt.length; i += 700) {
          var c = txt.slice(i, i + 800), f = fold(c + ' ' + title), s = 0;
          qw.forEach(function (w) { if (f.indexOf(w) >= 0) s++; });
          if (s) chunks.push({ s: s, t: '[' + title + '] ' + c });
        }
      });
      chunks.sort(function (a, b) { return b.s - a.s; });
      var out = '', n = 0;
      for (var j = 0; j < chunks.length && n < 6 && out.length < 4500; j++, n++) out += chunks[j].t + '\n---\n';
      return out;
    } catch (e) { return ''; }
  }
  function guideText() {
    var role = lead() ? 'l' : 's';
    return GUIDE.filter(function (g) { return g.r === '*' || g.r === role; }).map(function (g) { return '- ' + g.t + ' [' + g.go.join(',') + ']: ' + g.a.replace(/\*\*/g, ''); }).join('\n');
  }
  function prompt(qs) {
    var ok = allowed(), hist = S.msgs.slice(-7, -1).map(function (m) { return (m.who === 'u' ? 'Người dùng: ' : 'Trợ lý: ') + m.t; }).join('\n');
    return 'Bạn là "' + NAME + '", trợ lý hỗ trợ bên trong ứng dụng đào tạo Telesale FBTQ Sales Coach của Công ty Cổ phần Truyền thông Media FBTQ (tư vấn sản phẩm Y học cổ truyền).\n' +
      'Người hỏi: ' + (myName() || 'nhân viên') + ', vai trò ' + (lead() ? 'Quản lý' : 'Nhân viên') + ', đang ở trang "' + (PAGES[curPage()] || curPage() || 'không rõ') + '".\n\n' +
      'HƯỚNG DẪN SỬ DỤNG APP (nguồn chính xác duy nhất về tính năng; mã trang trong ngoặc vuông):\n' + guideText() + '\n\n' +
      'TRÍCH TÀI LIỆU ĐÀO TẠO CỦA CÔNG TY (có thể không liên quan):\n' + (docs(qs) || '(không có đoạn phù hợp)') + '\n\n' +
      'QUY TẮC TRẢ LỜI:\n' +
      '- Tiếng Việt, thân thiện, ngắn gọn (tối đa khoảng 120 từ). Nhiều bước thì dùng gạch đầu dòng "- ". Có thể in đậm bằng **...**.\n' +
      '- Về cách dùng app: chỉ dựa vào HƯỚNG DẪN ở trên; không bịa nút, trang hay tính năng. Không chắc thì nói không chắc và gợi ý hỏi Quản lý.\n' +
      '- Về sản phẩm, chính sách, giá: chỉ dựa vào TRÍCH TÀI LIỆU; không có thì nói chưa có trong tài liệu.\n' +
      '- Về kỹ năng tư vấn: gợi ý câu nói mẫu cụ thể, luôn tuân thủ: không hứa chắc khỏi bệnh hay chắc có thai, không chẩn đoán thay bác sĩ, không dọa biến chứng, không gây áp lực, không nói xấu đối thủ.\n' +
      '- Không yêu cầu và không lưu thông tin cá nhân hay hồ sơ sức khỏe của khách thật.\n' +
      '- Câu hỏi ngoài phạm vi công việc và đào tạo: từ chối lịch sự.\n' +
      '- Nếu nên mở một trang, thêm ở dòng CUỐI tối đa 2 thẻ dạng [[go:MÃ]] với MÃ trong: ' + ok.join(', ') + '.\n\n' +
      (hist ? 'HỘI THOẠI TRƯỚC:\n' + hist + '\n\n' : '') +
      'CÂU HỎI: ' + qs;
  }
  async function askAI(qs) {
    var u = user(); if (!u) throw new Error('auth');
    var tk = await u.getIdToken(), ctl = new AbortController(), tm = setTimeout(function () { ctl.abort(); }, 30000);
    try {
      var r = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk }, body: JSON.stringify({ prompt: prompt(qs), tier: 'quick' }), signal: ctl.signal });
      if (!r.ok) throw new Error('AI ' + r.status);
      var d = await r.json(), t = String(d.text || '').trim(); if (!t) throw new Error('empty');
      var go = []; t = t.replace(/\[\[go:([a-z_]+)\]\]/g, function (_, id) { go.push(id); return ''; }).trim();
      return { t: t, go: go };
    } finally { clearTimeout(tm); }
  }
  async function send(text) {
    var qs = String(text || '').trim(); if (!qs || S.busy) return;
    S.msgs.push({ who: 'u', t: qs.slice(0, 600) }); S.busy = true; q.value = ''; fit(); paint(); store();
    var a;
    try { a = await askAI(qs); } catch (e) { a = localAnswer(qs); a.local = true; }
    S.busy = false; S.msgs.push({ who: 'a', t: a.t, go: a.go, local: !!a.local }); store(); paint();
  }

  /* ---------- Sự kiện ---------- */
  function setOpen(v) {
    S.open = v; panel.hidden = !v; root.classList.toggle('on', v); btn.setAttribute('aria-expanded', v ? 'true' : 'false');
    if (v) { hi.hidden = true; try { localStorage.setItem('fa-hi', '1'); } catch (e) {} paint(); setTimeout(function () { q.focus(); }, 50); } else btn.focus();
  }
  function fit() { q.style.height = 'auto'; q.style.height = Math.min(q.scrollHeight, 120) + 'px'; }
  btn.addEventListener('click', function () { setOpen(!S.open); });
  $('#fa-x').addEventListener('click', function () { setOpen(false); });
  $('#fa-new').addEventListener('click', function () { S.msgs = []; store(); paint(); q.focus(); });
  $('.fa-hi-x').addEventListener('click', function (e) { e.stopPropagation(); hi.hidden = true; try { localStorage.setItem('fa-hi', '1'); } catch (er) {} });
  hi.addEventListener('click', function () { setOpen(true); });
  $('#fa-form').addEventListener('submit', function (e) { e.preventDefault(); send(q.value); });
  q.addEventListener('input', fit);
  q.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(q.value); } });
  panel.addEventListener('keydown', function (e) { if (e.key === 'Escape') setOpen(false); });
  body.addEventListener('click', function (e) {
    var c = e.target.closest('[data-q]'); if (c) return send(c.getAttribute('data-q'));
    var g = e.target.closest('[data-go]');
    if (g) { var id = g.getAttribute('data-go'); if (allowed().indexOf(id) >= 0 && typeof go === 'function') { go(id); if (window.innerWidth < 640) setOpen(false); } }
  });

  /* Chỉ hiện khi đã đăng nhập; đổi tài khoản thì đổi lịch sử chat */
  function sync() {
    var inApp = !document.body.classList.contains('lock') && !!user();
    root.hidden = !inApp;
    if (!inApp) { if (S.open) setOpen(false); return; }
    var k = 'fa-chat-' + user().uid;
    if (k !== S.key) { S.key = k; restore(); if (S.open) paint(); }
    var seen = false; try { seen = localStorage.getItem('fa-hi') === '1'; } catch (e) {}
    if (!seen && !S.open && hi.hidden && !S.hiShown) { S.hiShown = true; setTimeout(function () { if (!S.open && !root.hidden) hi.hidden = false; }, 1500); }
  }
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  sync();

  window.FBTQAssistant = { open: function () { setOpen(true); }, close: function () { setOpen(false); }, send: send, local: localAnswer, prompt: prompt, guide: GUIDE };
})();
