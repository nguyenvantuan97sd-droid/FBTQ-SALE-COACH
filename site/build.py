"""Dựng site/index.html từ index.original.html + các lớp nâng cấp.
Chạy: python3 build.py   (từ thư mục site/)"""
import pathlib, json, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import spelling
H = pathlib.Path(__file__).resolve().parent
up = H.parent
s = (H / 'index.original.html').read_text(encoding='utf-8')

def rd(p): return (up / p).read_text(encoding='utf-8') if not str(p).startswith('site/') else (H / p[5:]).read_text(encoding='utf-8')
def js(p): return rd(p).replace('</script', '<\\/script')
def rep(a, b):
    global s
    assert s.count(a) == 1, (a[:60], s.count(a))
    s = s.replace(a, b)

# --- Sửa chính tả tài liệu đào tạo (DOC) ---
_a = s.index('const DOC=') + 10; _b = s.index('const IMG=')
_lit = s[_a:_b].strip().rstrip(';')
_D = spelling.fix_docs(json.loads(_lit))
s = s[:_a] + json.dumps(_D, ensure_ascii=False).replace('</', '<\\/') + ';\n' + s[_b:]
for _x, _y in spelling.UI_FIX: rep(_x, _y)
rep('<title>FBTQ Sales Coach</title>',
    '<title>FBTQ Sales Coach — Luyện tư vấn Telesale</title>\n'
    '<meta name="description" content="Ứng dụng nội bộ đào tạo và luyện tư vấn Telesale của Media FBTQ.">\n'
    '<meta name="robots" content="noindex, nofollow, noarchive">\n'
    '<meta name="theme-color" content="#1f6feb">\n'
    '<meta name="referrer" content="strict-origin-when-cross-origin">')
rep('</style></head>',
    '</style>\n<style id="fbtq-upgrade-css">\n/* Giai đoạn 1+2 — xoá khối này để quay về giao diện cũ */\n' + rd('phase2/fbtq-upgrade.css') +
    '\n</style>\n<style id="fbtq-dashboard-css">\n' + rd('site/dashboard.css') + '\n</style>\n<style id="fbtq-libsearch-css">\n' + rd('site/library-search.css') + '\n</style>\n<style id="fbtq-aikb-css">\n' + rd('site/ai-knowledge.css') + '\n</style>\n<style id="fbtq-kbadmin-css">\n' + rd('site/kb-admin.css') + '\n</style>\n<style id="fbtq-review-css">\n' + rd('site/review.css') + '\n</style>\n<style id="fbtq-account-css">\n' + rd('site/account.css') + '\n</style>\n<style id="fbtq-cert-css">\n' + rd('site/cert.css') + '\n</style>\n<style id="fbtq-retest-css">\n' + rd('site/retest.css') + '\n</style>\n<style id="fbtq-trust-css">\n' + rd('site/trust.css') + '\n</style>\n<style id="fbtq-phrases-css">\n' + rd('site/phrases.css') + '\n</style>\n<style id="fbtq-duel-css">\n' + rd('site/duel.css') + '\n</style>\n<style id="fbtq-voice-css">\n' + rd('site/voice.css') + '\n</style>\n<style id="fbtq-stt-css">\n' + rd('site/stt.css') + '\n</style>\n<style id="fbtq-team-css">\n' + rd('site/team.css') + '\n</style>\n<style id="fbtq-navx-css">\n' + rd('site/navx.css') + '\n</style>\n<style id="fbtq-adminui-css">\n' + rd('site/admin-ui.css') + '\n</style>\n<style id="fbtq-auth-css">\n' + rd('site/auth.css') + '\n</style>\n<style id="fbtq-assistant-css">\n' + rd('site/assistant.css') + '\n</style></head>')
rep("const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');",
    "const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\"/g,'&quot;');")
# --- ChatGPT: yêu cầu JSON mode khi chấm điểm + thông báo cấu hình ---
rep("const call=async(prompt,tier)=>{", "const call=async(prompt,tier,asJson)=>{")
rep("body:JSON.stringify({prompt,tier}),signal:ctl.signal", "body:JSON.stringify({prompt,tier,json:!!asJson}),signal:ctl.signal")
rep("f.json=async(p,o)=>{const r=await call(p,o&&o.modelTier=='quick'?'quick':'default'),", "f.json=async(p,o)=>{const r=await call(p,o&&o.modelTier=='quick'?'quick':'default',true),")
rep("AI chưa sẵn sàng. Hãy kiểm tra đã cấu hình ANTHROPIC_API_KEY và deploy Netlify Function.", "AI chưa sẵn sàng. Hãy kiểm tra đã cấu hình OPENAI_API_KEY và deploy Netlify Function.")
rep("fetch('/.netlify/functions/ai'", "fetch('/api/ai'")  # chạy được cả Cloudflare Pages lẫn Netlify (netlify.toml chuyển tiếp)
rep("/* ===== AI qua Netlify Function (thay cho claude.use('sample')) ===== */", "/* ===== AI (ChatGPT/OpenAI) qua Netlify Function /.netlify/functions/ai ===== */")
# --- Sát hạch: lưu kết quả đạt, nạp lại khi đăng nhập, đưa vào dữ liệu nhóm ---
rep("done:st.done,calls:(st.calls||[]).slice(0,15),updated:Date.now()}", "done:st.done,calls:(st.calls||[]).slice(0,15),pass:(window.FBTQ_pass?FBTQ_pass():(st.pass||{})),updated:Date.now()}")
rep("st.calls=d.calls||[]}", "st.calls=d.calls||[];st.pass=d.pass||{}}")
rep("Object.assign({id:d.id},d.data(),{calls:(res[d.id]||{}).calls||[],", "Object.assign({id:d.id},d.data(),{calls:(res[d.id]||{}).calls||[],pass:(res[d.id]||{}).pass||{},")
# --- Ảnh đại diện trên bảng xếp hạng ---
rep("d:st.hist.length>1?st.hist[0].total-st.hist[1].total:0,updated:Date.now()})", "d:st.hist.length>1?st.hist[0].total-st.hist[1].total:0,av:(cl.prof&&cl.prof.av)||'',updated:Date.now()})")
# --- Lưu hội thoại buổi luyện để Leader xem lại ---
rep("dur:h.dur||1,tone:h.tone||null}))", "dur:h.dur||1,tone:h.tone||null,chat:(window.FBTQ_chatOut?FBTQ_chatOut(h.chat):null),pf:h.pf||null,sn:h.sn||null,t:h.t||null,tr:h.tr||null,vc:h.vc||null}))")
rep("chat:msgs.map(m=>[m[0],m[1]]),", "chat:(window.FBTQ_packChat?FBTQ_packChat(msgs):msgs.map(m=>[m[0],m[1]])),sn:S[cur][0],t:Date.now(),pf:(window.FBTQ_AIKB&&FBTQ_AIKB.profileText?FBTQ_AIKB.profileText():null),")
# --- số tình huống hiển thị theo S.length ---
rep("<h3>10 tình huống luyện tập</h3>", "<h3>${window.scount?scount():S.length} tình huống luyện tập</h3>")
rep("/10 tình huống", "/${window.scount?scount():S.length} tình huống")
i = s.rfind('</script>')
assert s[i:].startswith('</script></body>')
s = (s[:i + 9] +
     '\n<script id="fbtq-dashboard-js">\n' + js('site/dashboard.js') + '\n</script>' +
     '\n<script id="fbtq-libsearch-js">\n' + js('site/library-search.js') + '\n</script>' +
     '\n<script id="fbtq-aikb-js">\n' + js('site/ai-knowledge.js') + '\n</script>' +
     '\n<script id="fbtq-kbadmin-js">\n' + js('site/kb-admin.js') + '\n</script>' +
     '\n<script id="fbtq-review-js">\n' + js('site/review.js') + '\n</script>' +
     '\n<script id="fbtq-upgrade-js">\n/* Giai đoạn 2 — xoá khối này để quay về hành vi cũ */\n' + js('phase2/fbtq-upgrade.js') + '\n</script>' +
     '\n<script id="fbtq-account-js">\n' + js('site/account.js') + '\n</script>' +
     '\n<script id="fbtq-cert-js">\n' + js('site/cert.js') + '\n</script>' +
     '\n<script id="fbtq-retest-js">\n' + js('site/retest.js') + '\n</script>' +
     '\n<script id="fbtq-trust-js">\n' + js('site/trust.js') + '\n</script>' +
     '\n<script id="fbtq-phrases-js">\n' + js('site/phrases.js') + '\n</script>' +
     '\n<script id="fbtq-duel-js">\n' + js('site/duel.js') + '\n</script>' +
     '\n<script id="fbtq-voice-js">\n' + js('site/voice.js') + '\n</script>' +
     '\n<script id="fbtq-stt-js">\n' + js('site/stt.js') + '\n</script>' +
     '\n<script id="fbtq-export-js">\n' + js('site/export.js') + '\n</script>' +
     '\n<script id="fbtq-team-js">\n' + js('site/team.js') + '\n</script>' +
     '\n<script id="fbtq-adminui-js">\n' + js('site/admin-ui.js') + '\n</script>' +
     '\n<script id="fbtq-navx-js">\n' + js('site/navx.js') + '\n</script>' +
     '\n<script id="fbtq-auth-js">\n' + js('site/auth.js') + '\n</script>' +
     '\n<script id="fbtq-assistant-js">\n' + js('site/assistant.js') + '\n</script>' +
     s[i + 9:])
s = spelling.unify(s)
# --- Giao diện tối: sinh tự động từ toàn bộ CSS + phần viết tay (theme.css) ---
import darkgen
_gen = darkgen.generate(s)
rep('</style></head>', '</style>\n<style id="fbtq-theme-gen">\n/* Sinh tự động bởi darkgen.py — chỉ áp dụng khi html[data-theme=dark] */\n' + _gen + '\n</style>\n<style id="fbtq-theme-css">\n' + rd('site/theme.css') + '\n</style></head>')
(H / 'index.html').write_text(s, encoding='utf-8')
print('OK', len(s.encode()), 'bytes')
