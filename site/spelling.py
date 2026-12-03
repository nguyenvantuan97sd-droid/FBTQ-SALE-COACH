"""Sửa chính tả, dấu câu, khoảng trắng cho tài liệu đào tạo (DOC) và chữ trên giao diện.
Giữ nguyên toàn bộ nội dung và ý nghĩa; chỉ sửa lỗi gõ/chính tả/định dạng.
Mỗi mục: (chuỗi cũ, chuỗi mới). Build sẽ báo lỗi nếu chuỗi cũ không còn tìm thấy."""
import re

# ---------- Tài liệu đào tạo (áp lên HTML của từng phần DOC) ----------
DOC_FIX = {
  0: [
    ("1.Quy trình hội nhập", "1. Quy trình hội nhập"),
    ("Chúng ta: ''Ăn được, chơi được, làm được\"", "Chúng ta: “Ăn được, chơi được, làm được”"),
  ],
  1: [
    ("2.Kiến thức chuyên môn.", "2. Kiến thức chuyên môn"),
    ("Tài Liệu Chuyên Môn", "Tài liệu chuyên môn"),
    ("Phần I, Vô Sinh Hiếm Muộn.", "Phần I. Vô sinh hiếm muộn"),
    ("I, Khái niệm về bộ phận sinh sản nam &amp; nữ.", "I. Khái niệm về bộ phận sinh sản nam &amp; nữ"),
    ("2. Kiến Thức Chuyên Môn Vô Sinh Hiếm Muộn Nữ.", "2. Kiến thức chuyên môn vô sinh hiếm muộn nữ"),
    ("- AMH ( thấp, suy buồng trứng )", "- AMH (thấp, suy buồng trứng)"),
    ("- Trường hợp đặc biệt, vô sinh không rõ nguyên nhân ( đi khám mọi thứ bình thường)", "- Trường hợp đặc biệt, vô sinh không rõ nguyên nhân (đi khám mọi thứ bình thường)"),
    ("- Và 1 số bệnh lý ít gặp ( dị dạng tử cung, GEN di truyền…)", "- Và một số bệnh lý ít gặp (dị dạng tử cung, GEN di truyền…)"),
    ("II, Chi Tiết Tình Trạng Bệnh:", "II. Chi tiết tình trạng bệnh:"),
    ("1, Tắc vòi trứng:", "1. Tắc vòi trứng:"),
    ("Khái niêm", "Khái niệm"),
    ("-Cách điều trị ở tây y:", "- Cách điều trị ở Tây y:"),
    ("+Phẫu thuật nội soi vòi trứng", "+ Phẫu thuật nội soi vòi trứng"),
    ("+Thụ tinh trong ống nghiệm (IVF)", "+ Thụ tinh trong ống nghiệm (IVF)"),
    ("( Thường hiệu quả sẽ không cao )", "(Thường hiệu quả sẽ không cao)"),
    ("để vòi trứng tự thông dần.”", "để vòi trứng tự thông dần."),
    ("2, Đa nang buồng trứng.", "2. Đa nang buồng trứng"),
    ("- Cách điều trị tây y:", "- Cách điều trị Tây y:"),
    ("Điều trị đa nang buồng trứng,. Cân bằng nội tiết tố, Giúp loại bỏ bớt nhưng nang trứng nhỏ, cho trứng phát phát triển bình thường",
     "Điều trị đa nang buồng trứng. Cân bằng nội tiết tố, giúp loại bỏ bớt những nang trứng nhỏ, cho trứng phát triển bình thường"),
    ("tư nhiên", "tự nhiên"),
    ("Điều trị rồi loạn kinh nguyệt", "điều trị rối loạn kinh nguyệt"),
    ("3. AMH thấp ( Suy buồng trứng )", "3. AMH thấp (suy buồng trứng)"),
    ("tại thời điểm xét nghiệm. chỉ số AMH ( 2,0-6,8)", "tại thời điểm xét nghiệm. Chỉ số AMH (2,0–6,8)."),
    ("-Tây y điều trị như thế nào :", "- Tây y điều trị như thế nào:"),
    ("Nguyễn Thị Thái : \u00a0", "Nguyễn Thị Thái: "),
    ("Nguyễn Thị Thái :", "Nguyễn Thị Thái:"),
    ("amh thấp, cải thiên tăng", "AMH thấp, cải thiện tăng"),
    ("bồi bổ cơ thê", "bồi bổ cơ thể"),
    ("Lạc nội mạc tử cung</strong> , là", "Lạc nội mạc tử cung</strong> là"),
    ("phúc mạc…)Các", "phúc mạc…). Các"),
    ("lưu thông khi huyết", "lưu thông khí huyết"),
    ("( sảy thai)", "(sảy thai)"),
    ("tiêu ứ,.</strong>", "tiêu ứ.</strong>"),
    ("Làm mềm khối u, Giảm dính, giảm đau.", "Làm mềm khối u, giảm dính, giảm đau."),
    ("Giảm viêm quanh ở lạc nội mạc. Hạn chế u phát triển thêm", "Giảm viêm quanh ổ lạc nội mạc. Hạn chế u phát triển thêm."),
    ("5, U xơ tử cung, u nang buồng trứng", "5. U xơ tử cung, u nang buồng trứng"),
    ("loại bỏ u khi cần</strong> ( mổ )", "loại bỏ u khi cần</strong> (mổ)"),
    ("điều hòa nội tiết tô,", "điều hòa nội tiết tố,"),
    ("chống oxy, khử các gốc tự do", "chống oxy hóa, khử các gốc tự do"),
    ("hình thành khổi u", "hình thành khối u"),
    ("6. Niêm mạc dày, mỏng.", "6. Niêm mạc dày, mỏng"),
    ("phát triển tốt hơn ( 8-12mm)", "phát triển tốt hơn (8–12mm)"),
    ("Khái niệm:<strong>Viêm phụ khoa", "Khái niệm: <strong>Viêm phụ khoa"),
    ("tình trạng Viêm Phụ Khoa", "tình trạng viêm phụ khoa"),
    ("tình trạng Viêm Lộ Tuyến CTC", "tình trạng viêm lộ tuyến CTC"),
    ("HPV, herper, lậu cầu, xoắn khuẩn, giang mai ... Giảm", "HPV, herpes, lậu cầu, xoắn khuẩn, giang mai… Giảm"),
    ("cân bằng PH âm đạo", "cân bằng pH âm đạo"),
    ("8. Trường hợp đặc biệt, vô sinh không rõ nguyên nhân ( đi khám mọi thứ bình thường)", "8. Trường hợp đặc biệt, vô sinh không rõ nguyên nhân (đi khám mọi thứ bình thường)"),
    ("- 1 số bệnh nhân", "- Một số bệnh nhân"),
    ("tây y sẽ kê cho bệnh nhân uống thuốc bổ trứng, bổ tinh trùng, và các loại Vitamin, cho uống và theo dõi khoảng 4-6 tháng",
     "Tây y sẽ kê cho bệnh nhân uống thuốc bổ trứng, bổ tinh trùng và các loại vitamin, cho uống và theo dõi khoảng 4–6 tháng"),
    ("gây tắc nghẽn bào cung, và cản trở", "gây tắc nghẽn bào cung và cản trở"),
    ("ngây ra chứng", "gây ra chứng"),
    ("Làm ấm buổng tử cung", "Làm ấm buồng tử cung"),
    ("9. Một số bệnh lý ít gặp ( dị dạng tử cung, GEN di truyền…)", "9. Một số bệnh lý ít gặp (dị dạng tử cung, GEN di truyền…)"),
    ("để làm tử cung “hết dị dạng</strong>", "để làm tử cung “hết dị dạng”</strong>"),
    ("1 số trường hợp xác xuất, hoạc 1 số trường hợp nhẹ", "một số trường hợp có xác suất, hoặc một số trường hợp nhẹ"),
    ("tư cung dị dạng", "tử cung dị dạng"),
    ("tỷ lệ thành công 50%, và điều trị lâu dài.", "tỷ lệ thành công 50% và điều trị lâu dài."),
    ("Các Tình Trạng Về Hiếm Muộn Nam", "Các tình trạng về hiếm muộn nam"),
    ("I, Có tinh trùng nhưng yếu", "I. Có tinh trùng nhưng yếu"),
    ("1.Tinh trùng yếu là gì?", "1. Tinh trùng yếu là gì?"),
    ("1.1Giãn tĩnh mạch", "1.1. Giãn tĩnh mạch"),
    ("1.2,Vì sao", "1.2. Vì sao"),
    ("1.3, Dấu hiệu", "1.3. Dấu hiệu"),
    ("1.4, Nguyên nhân", "1.4. Nguyên nhân"),
    ("1.5, Ảnh hưởng", "1.5. Ảnh hưởng"),
    ("Cảm giác nặng bì bì", "Cảm giác nặng bìu"),
    ("-Hướng điều trị của nhà thuốc nam gia truyền Nguyễn Thị Thái: \u00a0\u00a0", "- Hướng điều trị của nhà thuốc nam gia truyền Nguyễn Thị Thái: "),
    ("-Hướng điều trị của nhà thuốc nam gia truyền Nguyễn Thị Thái: \u00a0", "- Hướng điều trị của nhà thuốc nam gia truyền Nguyễn Thị Thái: "),
    ("tính trùng", "tinh trùng"),
    ("tỉnh trùng", "tinh trùng"),
    ("tăng chât lượng", "tăng chất lượng"),
    ("thụ thai tự nhiên.Tỷ lệ thành công 50 - 60% và", "thụ thai tự nhiên. Tỷ lệ thành công 50–60% và"),
    ("1.Không có tinh trùng là gì?", "1. Không có tinh trùng là gì?"),
    ("2.Nguyên nhân do", "2. Nguyên nhân do"),
    ("3 Nguyên nhân do TINH HOÀN KHÔNG SINH TINH.", "3. Nguyên nhân do TINH HOÀN KHÔNG SINH TINH"),
    ("4.Nguyên nhân do", "4. Nguyên nhân do"),
    ("5.Nguyên nhân do rối loạn nội tiết.", "5. Nguyên nhân do rối loạn nội tiết"),
    ("6.Nguyên nhân do", "6. Nguyên nhân do"),
  ],
  2: [
    ("3 .Quy trình chốt đơn", "3. Quy trình chốt đơn"),
    ("cản trở thụ thai,do thận tinh suy tổn gây ra chứng khí huyết kém và ngăn cản trứng phát triển,do thận hư can",
     "cản trở thụ thai, do thận tinh suy tổn gây ra chứng khí huyết kém và ngăn cản trứng phát triển, do thận hư can"),
    ("kích thích trứng dụng đúng thời điểm", "kích thích trứng rụng đúng thời điểm"),
    ("căn nguyên gốc bệnh,tạo", "căn nguyên gốc bệnh, tạo"),
    ("( Công dụng theo lọ thuốc CAO VÔ SINH HIẾM MUỘN NỮ TỔNG HỢP )", "(Công dụng theo lọ thuốc CAO VÔ SINH HIẾM MUỘN NỮ TỔNG HỢP)"),
    ("Câu thoại chính:\"Em", "Câu thoại chính: \"Em"),
    ("sức khỏe sinh sản. . Em", "sức khỏe sinh sản. Em"),
    ("làm khó chính mình thôi .”", "làm khó chính mình thôi.”"),
    ("lưu hồ sơ rõ ràng của anh chị,", "lưu hồ sơ rõ ràng của anh/chị,"),
    ("tình trạng bệnh của anh, chị ( ví dụ như tắc vòi trứng, hay đa nang…tư vấn", "tình trạng bệnh của anh/chị (ví dụ như tắc vòi trứng hay đa nang… tư vấn"),
    ("( sale tư vấn", "(sale tư vấn"),
    ("các dẫn chứng cụ thể, của các bệnh nhân", "các dẫn chứng cụ thể của các bệnh nhân"),
    ("trên youtobe ( có file dẫn chứng)", "trên YouTube (có file dẫn chứng)"),
    ("Khách hay hỏi nhưng câu, có khỏi không", "Khách hay hỏi những câu: có khỏi không"),
    ("có thể nói lái sang, thành phần, công dụng hoạt tính của 1 số thành phần", "có thể nói lái sang thành phần, công dụng, hoạt tính của một số thành phần"),
    ("xử lý từ chối ( chị hỏi thật hiện tại e đang", "xử lý từ chối (chị hỏi thật, hiện tại em đang"),
    ("Kịch bản chăm sóc sau bán ( khách hàng đang sử dụng thuốc)", "Kịch bản chăm sóc sau bán (khách hàng đang sử dụng thuốc)"),
    ("Lần 1 : khách nhận thuốc sale CSKH có trách nhiệm hướng dẫn khách uống thuống, kiêng khem đầy đủ ( qua zalo hoạc gọi điện thoại )",
     "Lần 1: Khách nhận thuốc, sale CSKH có trách nhiệm hướng dẫn khách uống thuốc, kiêng khem đầy đủ (qua Zalo hoặc gọi điện thoại)."),
    ("Lần 2 : sau bảy đến 10 ngày chốt đơn. Nhắn tin thăm hỏi “Chị ơi em nhắn tin hỏi thăm chị uống thuốc thấy cơ thể thay đổi thế nào rồi chị uống đã quen thuốc chưa”",
     "Lần 2: Sau 7 đến 10 ngày chốt đơn. Nhắn tin thăm hỏi: “Chị ơi, em nhắn tin hỏi thăm chị uống thuốc thấy cơ thể thay đổi thế nào rồi, chị uống đã quen thuốc chưa ạ?”"),
    ("Lần 3 : Ngày 17", "Lần 3: Ngày 17"),
    ("tình trạng uống thuốc của bệnh nhân hỏi uống được", "tình trạng uống thuốc của bệnh nhân, hỏi uống được"),
    ("Nếu khách nửa liệu trình đây là thời điểm", "Nếu khách đã dùng được nửa liệu trình thì đây là thời điểm"),
    ("lên cho chị thái kê đơn", "lên cho chị Thái kê đơn."),
    ("- Ví dụ; em lưu", "- Ví dụ: Em lưu"),
    ("thì nói như sau: với chị tinh trạng này của anh/chi, thường thì chị Thái sẽ kê thêm thuốc tăng sức đề kháng….với chi phí như này…nếu chị",
     "thì nói như sau: “Với tình trạng này của anh/chị, thường thì chị Thái sẽ kê thêm thuốc tăng sức đề kháng… với chi phí như này… Nếu chị"),
    ("để chị Thái kê thêm thuốc cho chị.", "để chị Thái kê thêm thuốc cho chị.”"),
    ("có một vài tình trạng từ chối như sau", "có một vài tình huống từ chối như sau:"),
  ],
  3: [
    ("những thông tin qua trọng", "những thông tin quan trọng"),
  ],
  4: [
    ("5 Giọng nói và thái độ chuyên nghiệp", "5. Giọng nói và thái độ chuyên nghiệp"),
  ],
  5: [
    ("RƯỜNG HỢP 1", "TRƯỜNG HỢP 1"),
    ("Đồng cảm với khách hang", "Đồng cảm với khách hàng"),
    ("sử dụng trước 1 nửa liệu trình", "sử dụng trước một nửa liệu trình"),
    ("phác đồ rõ ràng</strong>,thuốc tập trung", "phác đồ rõ ràng</strong>, thuốc tập trung"),
    ("tình trạng bệnh– hoạt huyết", "tình trạng bệnh – hoạt huyết"),
    ("lưu ý sử dụng hướng dẫn kiêng khem", "lưu ý sử dụng, hướng dẫn kiêng khem"),
    ("chia nhỏ liệu trình sử dụng trước 1 nửa.", "chia nhỏ liệu trình, sử dụng trước một nửa."),
    ("hãy cho bản than mình thêm 1 cơ hội\"", "hãy cho bản thân mình thêm một cơ hội.\""),
    ("Và sớm đưa ra quyết định”", "Và sớm đưa ra quyết định.\""),
    ("4. Chốt mềm\"Em nghĩ", "4. Chốt mềm<br />\n\"Em nghĩ"),
    ("hiệu quả với tình trạng của mình”", "hiệu quả với tình trạng của mình.\""),
    ("lộ trình cơ bản trước</strong>,vừa", "lộ trình cơ bản trước</strong>, vừa"),
    ("chị thấy vậy ổn không ạ?<br />", "chị thấy vậy ổn không ạ?”<br />"),
    ("Sau khi chốt đơn sale SM nói với khách: Em lưu được hồ sơ tình trạng bệnh đầy đủ của anh chị ở đây rồi",
     "Sau khi chốt đơn, sale SM nói với khách: “Em lưu được hồ sơ tình trạng bệnh đầy đủ của anh/chị ở đây rồi"),
    ("em sẽ kết bạn zalo và gửi lại đơn thuốc cho anh, chị, cũng như trong quá trình sử dụng em sẽ đồng hành cùng mình qua zalo.",
     "em sẽ kết bạn Zalo và gửi lại đơn thuốc cho anh/chị, cũng như trong quá trình sử dụng em sẽ đồng hành cùng mình qua Zalo.”"),
    ("- Sale Sm tự xác nhận địa chỉ của mess của mkt để tránh", "- Sale SM tự xác nhận địa chỉ qua tin nhắn (mess) của MKT để tránh"),
    ("thì báo mkt hỗ trợ, ( ví dụ:", "thì báo MKT hỗ trợ (ví dụ:"),
    ("qua Zalo cho anh, chị nhé)", "qua Zalo cho anh/chị nhé)"),
    ("Sale Sm lên đơn, và bàn giao đơn đã chốt cho sale CSKH ( báo lên", "Sale SM lên đơn và bàn giao đơn đã chốt cho sale CSKH (báo lên"),
    ("note rõ đầy đủ nội dụng tình trạng vào đơn đã được chia, Kết bạn Zalo", "note rõ đầy đủ nội dung tình trạng vào đơn đã được chia, kết bạn Zalo"),
    ("theo đúng đơn mà sale SM đã lên đơn, ( gửi file hoạc ảnh", "theo đúng đơn mà sale SM đã lên đơn (gửi file hoặc ảnh"),
  ],
  6: [
    ("Phần III: Nâng cao tỷ lệ tái mua", "Phần III. Nâng cao tỷ lệ tái mua"),
    ("1.Xử Lý khách hang không hài lòng", "1. Xử lý khách hàng không hài lòng"),
    ("1, Thấy đỡ rồi khỏi rồi chắc không cần uống thêm nữa đâu.", "1. Thấy đỡ rồi, khỏi rồi, chắc không cần uống thêm nữa đâu."),
    ("đã cải thiện được tình trạng của mình, bên em cũng có rất nhiều khách giống chị uống một tháng đầu là thấy tốt hơn nhiều rồi thật ra tình trạng bệnh của mình đỡ rồi nhưng chưa khỏi hoàn toàn được mình nên cố gắng",
     "đã cải thiện được tình trạng của mình. Bên em cũng có rất nhiều khách giống chị, uống một tháng đầu là thấy tốt hơn nhiều rồi. Thật ra tình trạng bệnh của mình đỡ rồi nhưng chưa khỏi hoàn toàn được, mình nên cố gắng"),
    ("2, Chưa thấy kết quả gì nên không uống nữa đâu.", "2. Chưa thấy kết quả gì nên không uống nữa đâu."),
    ("-Tiêu u: Dạ em hiểu tâm lý của chị ai cũng uống muốn thấy nhanh, thấy rõ hiệu quả, mới yên tâm. Thật ra thuốc nam sẽ tác động từ từ giai đoạn đầu là làm mềm, hoạt huyết, đào thải, từ liệu trình hai trở đi mới có cải thiện nhiều hơn chị nhé. Cơ địa mỗi người mỗi khác có người giảm sớm có người giảm chậm đa phần sang tháng thứ hai tháng thứ ba mới cải thiện nhiều được chị cố gắng kiên trì thêm nếu dừng từ giờ thì coi như phí cả công uống tháng đầu em mong chị tiếp tục cố gắng ạ.",
     "- Tiêu u: Dạ, em hiểu tâm lý của chị, ai cũng uống muốn thấy nhanh, thấy rõ hiệu quả mới yên tâm. Thật ra thuốc nam sẽ tác động từ từ: giai đoạn đầu là làm mềm, hoạt huyết, đào thải; từ liệu trình hai trở đi mới có cải thiện nhiều hơn chị nhé. Cơ địa mỗi người mỗi khác, có người giảm sớm, có người giảm chậm, đa phần sang tháng thứ hai, tháng thứ ba mới cải thiện nhiều được. Chị cố gắng kiên trì thêm, nếu dừng từ giờ thì coi như phí cả công uống tháng đầu, em mong chị tiếp tục cố gắng ạ."),
    ("</strong>, Thảo dược", "</strong>, thảo dược"),
    ("( Ứng dụng vào từng tình trạng bệnh khác nhau )", "(ứng dụng vào từng tình trạng bệnh khác nhau)"),
    ("giai đoạn làm nền</strong> .", "giai đoạn làm nền</strong>."),
    ("(dù nhỏ) .Cho chị hỏi", "(dù nhỏ). Cho chị hỏi"),
    ("</strong> chút nào không ?", "</strong> chút nào không?"),
    ("3, Lý do chưa có tiền chị đang kẹt", "3. Lý do chưa có tiền, chị đang kẹt"),
    ("ai cũng có lúc khó xoay sở nếu em/chị vẫn muốn theo liệu trình để tránh bị gián đoạn chị để xuất chia đôi liệu trình cho em/chị dùng một nửa trước để cho không bị giãn đoạn thuốc giữa chừng bây giờ mình đang uống thuốc mà giãn đoạn thì rất phí quá trình đâu tiên của mình",
     "ai cũng có lúc khó xoay sở. Nếu em/chị vẫn muốn theo liệu trình để tránh bị gián đoạn, chị đề xuất chia đôi liệu trình cho em/chị dùng một nửa trước để không bị gián đoạn thuốc giữa chừng. Bây giờ mình đang uống thuốc mà gián đoạn thì rất phí quá trình đầu tiên của mình"),
    ("Ví Dụ: “ Em/chị", "Ví dụ: “Em/chị"),
    ("hỗ trợ em/chị đúng nhất .”", "hỗ trợ em/chị đúng nhất.”"),
    ("Ví Dụ: Thuốc nam", "Ví dụ: Thuốc nam"),
    ("sang 1-2 liệu trình", "sang 1–2 liệu trình"),
    ("cách uống thì cải thiện rõ hơn.", "cách uống thì cải thiện rõ hơn.”"),
    ("so với nhưng bệnh nhân khác", "so với những bệnh nhân khác"),
    ("không thể khỏi ngay,em/ chị cố gắng", "không thể khỏi ngay, em/chị cố gắng"),
    ("(Trưởng nhóm theo</p>\n<p>dõi,", "(Trưởng nhóm theo dõi,"),
  ],
  7: [
    ("Phần IV: Tuân thủ và đạo đức tư vấn", "Phần IV. Tuân thủ và đạo đức tư vấn"),
  ],
}

# Câu bị ngắt dòng giữa chừng (do chép từ PDF) trong Phần III
JOIN_DOC = 6
JOIN_RE = re.compile(r'([^.?!:”"…>])</p>\n<p>([a-zà-ỹđ])')

# Thống nhất cách bỏ dấu (theo cách đã dùng nhiều nhất trong phần mềm)
UNIFY = [("Hoá", "Hóa"), ("hoá", "hóa"), ("HOÁ", "HÓA"), ("tuỳ", "tùy"), ("Tuỳ", "Tùy"),
         ("xoá", "xóa"), ("Xoá", "Xóa"), ("huỷ", "hủy"), ("Huỷ", "Hủy"), ("khoẻ", "khỏe"), ("khoá", "khóa"), ("Khoá", "Khóa")]
UNIFY_RE = [(re.compile(r'(?<![A-Za-zÀ-ỹ])' + re.escape(a) + r'(?![A-Za-zÀ-ỹ])'), b) for a, b in UNIFY]

def unify(s):
    for r, b in UNIFY_RE: s = r.sub(b, s)
    return s

def fix_docs(D):
    """D: danh sách [tiêu đề, html]. Trả về danh sách đã sửa; báo lỗi nếu chuỗi cần sửa không tồn tại."""
    miss = []
    for i, fixes in DOC_FIX.items():
        h = D[i][1]
        for a, b in fixes:
            if a not in h: miss.append((i, a[:70])); continue
            h = h.replace(a, b)
        if i == JOIN_DOC: h = JOIN_RE.sub(r'\1 \2', h)
        D[i][1] = unify(h)
        D[i][0] = unify(D[i][0])
    for i in range(len(D)):
        if i not in DOC_FIX: D[i][1] = unify(D[i][1])
    assert not miss, 'Không tìm thấy chuỗi cần sửa: ' + repr(miss)
    return D

# ---------- Chữ trên giao diện (áp lên toàn bộ index.html, trừ DOC) ----------
UI_FIX = [
    ("Quên mật khẩu ?", "Quên mật khẩu?"),
    ("nhận xét tổng quan 2-3 câu", "nhận xét tổng quan 2–3 câu"),
    ("tóm tắt cuộc gọi 2-3 câu", "tóm tắt cuộc gọi 2–3 câu"),
]
