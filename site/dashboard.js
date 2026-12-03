/* =====================================================================
   FBTQ Sales Coach — Giai đoạn 3: Dashboard chuẩn doanh nghiệp
   Thay R.home (nhân viên) và R.m_home (quản lý). Chỉ dùng dữ liệu thật
   (st.hist, leaderboard, users/results). Rollback: xoá khối <script id="fbtq-dashboard-js">.
   ===================================================================== */
(function(){
'use strict';
if(typeof R==='undefined')return;
var DB=window.FBTQDash={charts:{}};
var E=function(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')};
var pd=function(d){var x=String(d||'').split('/');return x.length==3?new Date(+x[2],+x[1]-1,+x[0]).getTime():0};
var mean=function(a){return a.length?a.reduce(function(x,y){return x+y},0)/a.length:0};
var DAY=864e5,today0=function(){var d=new Date();d.setHours(0,0,0,0);return d.getTime()};
var inLast=function(h,days){return !days||pd(h.date)>today0()-(days-1)*DAY};
var inPrev=function(h,days){var t=pd(h.date),s=today0()-(days-1)*DAY;return days&&t<=s-1&&t>s-days*DAY};
var dm=function(d){var x=String(d||'').split('/');return x.length>1?x[0]+'/'+x[1]:d};
var rk=function(s){return s>=90?['Xuất sắc','r-ex']:s>=80?['Tốt','r-gd']:s>=65?['Đạt','r-ok']:['Cần luyện lại','r-lo']};
var pill=function(s){var r=rk(s);return '<span class="pill '+r[1]+'">'+s+'<small>'+r[0]+'</small></span>'};
var ICN={avg:'M4 19h16M7 15l3-4 3 2 4-6',cal:'M5 6h14v14H5zM5 10h14M9 3v4M15 3v4',book:'M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z',flag:'M5 21V4h11l-2 4 2 4H5',team:'M16 20v-2a4 4 0 0 0-8 0v2M12 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',run:'M5 12h14M13 6l6 6-6 6'};
var ico=function(n){return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+ICN[n]+'"/></svg>'};

/* --- Thẻ KPI --- */
function delta(v,unit,goodUp,cmp){
  if(v===null||v===undefined||isNaN(v))return '<span class="dl na">Chưa đủ dữ liệu để so sánh</span>';
  var r=Math.round(v*10)/10,cls=r===0?'flat':((r>0)===goodUp?'up':'down'),ar=r>0?'▲':r<0?'▼':'■';
  return '<span class="dl '+cls+'"><b>'+ar+' '+(r>0?'+':'')+r+(unit||'')+'</b> '+E(cmp||'')+'</span>'}
function kpi(o){return '<div class="kc" role="group" aria-label="'+E(o.label)+'"><div class="kc-h"><span class="kc-ic '+(o.tone||'')+'">'+ico(o.icon)+'</span><span class="kc-l">'+E(o.label)+'</span></div>'+
  '<div class="kc-v">'+o.value+(o.unit?'<small>'+E(o.unit)+'</small>':'')+'</div>'+(o.spark||'')+'<div class="kc-s">'+(o.sub||'')+'</div></div>'}
function spark(vals){if(vals.length<2)return '';var w=120,h=30,mx=100,step=w/(vals.length-1);
  var pts=vals.map(function(v,i){return (i*step).toFixed(1)+','+(h-2-v/mx*(h-4)).toFixed(1)}).join(' ');
  return '<svg class="kc-sp" viewBox="0 0 '+w+' '+h+'" preserveAspectRatio="none" aria-hidden="true"><polyline points="'+pts+'"/></svg>'}
function empty(t,m,act){return '<div class="dash-empty"><b>'+E(t)+'</b><p>'+E(m)+'</p>'+(act||'')+'</div>'}
function panel(title,sub,body,action,cls){return '<section class="bx dp '+(cls||'')+'"><header class="dp-h"><div><h3>'+title+'</h3>'+(sub?'<p>'+E(sub)+'</p>':'')+'</div>'+(action||'')+'</header>'+body+'</section>'}

/* --- Biểu đồ đường 1 chuỗi + đường mục tiêu, có crosshair & tooltip --- */
function line(id,pts,o){o=o||{};
  if(pts.length<2)return empty('Chưa đủ dữ liệu để vẽ xu hướng',o.emptyMsg||'Cần ít nhất 2 điểm dữ liệu.',o.emptyAct);
  var W=640,H=220,L=34,Rr=14,T=14,B=28,iw=W-L-Rr,ih=H-T-B;
  var X=function(i){return L+(pts.length==1?iw/2:i*iw/(pts.length-1))},Y=function(v){return T+ih-v/100*ih};
  var g='',lab='',k=Math.max(1,Math.ceil(pts.length/6));
  [0,25,50,75,100].forEach(function(v){g+='<line x1="'+L+'" x2="'+(W-Rr)+'" y1="'+Y(v)+'" y2="'+Y(v)+'"/><text class="ax" x="'+(L-8)+'" y="'+(Y(v)+4)+'" text-anchor="end">'+v+'</text>'});
  pts.forEach(function(p,i){if(i%k===0||i===pts.length-1)lab+='<text class="ax" x="'+X(i)+'" y="'+(H-8)+'" text-anchor="middle">'+E(p.x)+'</text>'});
  var path=pts.map(function(p,i){return (i?'L':'M')+X(i).toFixed(1)+' '+Y(p.y).toFixed(1)}).join(' ');
  var area=path+' L'+X(pts.length-1).toFixed(1)+' '+Y(0)+' L'+X(0).toFixed(1)+' '+Y(0)+' Z';
  var tgt=o.target?'<line class="tg" x1="'+L+'" x2="'+(W-Rr)+'" y1="'+Y(o.target)+'" y2="'+Y(o.target)+'"/><text class="tgl" x="'+(L+6)+'" y="'+(Y(o.target)-6)+'">Mục tiêu '+o.target+'</text>':'';
  var last=pts[pts.length-1];
  DB.charts[id]={pts:pts,X:X,Y:Y,W:W};
  return '<div class="ch" data-ch="'+id+'"><svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+E(o.label||'Biểu đồ')+'">'+
    '<defs><linearGradient id="ga-'+id+'" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f6feb" stop-opacity=".22"/><stop offset="1" stop-color="#1f6feb" stop-opacity="0"/></linearGradient></defs>'+
    '<g class="gr">'+g+'</g>'+tgt+'<path d="'+area+'" fill="url(#ga-'+id+')"/><path class="ln" d="'+path+'"/>'+
    '<circle class="end" cx="'+X(pts.length-1)+'" cy="'+Y(last.y)+'" r="5"/><text class="endl" x="'+(X(pts.length-1)-8)+'" y="'+(Y(last.y)-10)+'" text-anchor="end">'+Math.round(last.y)+'</text>'+lab+
    '<line class="xh" x1="0" x2="0" y1="'+T+'" y2="'+(T+ih)+'" visibility="hidden"/><circle class="hv" r="5" visibility="hidden"/>'+
    '<rect class="hit" x="'+L+'" y="'+T+'" width="'+iw+'" height="'+ih+'"/></svg><div class="ch-tip" hidden></div>'+
    '<details class="ch-tbl"><summary>Xem dạng bảng</summary><div class="tbw"><table class="tb"><tr><th>'+E(o.xName||'Thời điểm')+'</th><th>'+E(o.yName||'Điểm')+'</th></tr>'+pts.map(function(p){return '<tr><td>'+E(p.full||p.x)+'</td><td>'+Math.round(p.y)+'</td></tr>'}).join('')+'</table></div></details></div>'}
function hover(e){var svg=e.target.closest&&e.target.closest('.ch svg');if(!svg)return;var w=svg.parentNode,c=DB.charts[w.dataset.ch];if(!c)return;
  var r=svg.getBoundingClientRect(),vx=(e.clientX-r.left)/r.width*c.W,best=0,bd=1e9;
  c.pts.forEach(function(p,i){var d=Math.abs(c.X(i)-vx);if(d<bd){bd=d;best=i}});
  var p=c.pts[best],x=c.X(best),y=c.Y(p.y),xh=svg.querySelector('.xh'),hv=svg.querySelector('.hv'),tip=w.querySelector('.ch-tip');
  xh.setAttribute('x1',x);xh.setAttribute('x2',x);xh.setAttribute('visibility','visible');hv.setAttribute('cx',x);hv.setAttribute('cy',y);hv.setAttribute('visibility','visible');
  tip.innerHTML=p.tip;tip.hidden=false;var px=x/c.W*r.width,tw=tip.offsetWidth;tip.style.left=Math.max(4,Math.min(r.width-tw-4,px-tw/2))+'px';tip.style.top=(y/220*r.height-tip.offsetHeight-12)+'px'}
function leave(e){var svg=e.target.closest&&e.target.closest('.ch svg');if(!svg)return;svg.querySelector('.xh').setAttribute('visibility','hidden');svg.querySelector('.hv').setAttribute('visibility','hidden');svg.parentNode.querySelector('.ch-tip').hidden=true}
document.addEventListener('pointermove',hover);document.addEventListener('pointerout',function(e){if(e.target.classList&&e.target.classList.contains('hit'))leave(e)});

/* --- Thanh tiêu chí --- */
function crit(rows,opt){opt=opt||{};var mi=rows.reduce(function(b,r,i){return r.pct<rows[b].pct?i:b},0);
  return '<div class="crit">'+rows.map(function(r,i){var weak=opt.mark&&i===mi&&r.pct<70;
    return '<div class="cr"><div class="cr-t"><span>'+E(r.name)+(weak?' <em class="chip-w">Yếu nhất</em>':'')+'</span><b>'+r.v.toFixed(1)+'<small>/'+r.max+'</small></b></div><div class="cr-b" role="img" aria-label="'+E(r.name)+' '+Math.round(r.pct)+'%"><i style="width:'+Math.max(2,r.pct)+'%"></i><span class="cr-70" title="Ngưỡng 70%"></span></div></div>'}).join('')+'</div>'}

/* --- Phân bố xếp loại (thanh xếp chồng) --- */
function dist(list){var L=[['Xuất sắc','r-ex',function(t){return t>=90}],['Tốt','r-gd',function(t){return t>=80&&t<90}],['Đạt','r-ok',function(t){return t>=65&&t<80}],['Cần luyện lại','r-lo',function(t){return t<65}]];
  var n=list.length,c=L.map(function(x){return [x[0],x[1],list.filter(function(h){return x[2](h.total)}).length]});
  return '<div class="seg" role="img" aria-label="Phân bố xếp loại">'+c.filter(function(x){return x[2]}).map(function(x){return '<i class="'+x[1]+'" style="flex:'+x[2]+'" title="'+x[0]+': '+x[2]+' buổi"></i>'}).join('')+'</div>'+
  '<ul class="seg-l">'+c.map(function(x){return '<li><span class="sw '+x[1]+'"></span>'+x[0]+'<b>'+x[2]+'</b><small>'+(n?Math.round(x[2]/n*100):0)+'%</small></li>'}).join('')+'</ul>'}

/* =================== TRANG CHỦ NHÂN VIÊN =================== */
var _home=R.home;
R.home=function(){
  var H=st.hist||[],n=H.length,a=avg(),h=H[0],g=Math.min(100,Math.round(a/70*100));
  var l5=H.slice(0,5).map(function(x){return x.total}),p5=H.slice(5,10).map(function(x){return x.total});
  var wk=H.filter(function(x){return inLast(x,7)}).length,pw=H.filter(function(x){return inPrev(x,7)}).length;
  var tot=P.reduce(function(s,p){return s+p[2].length},0),dn=P.reduce(function(s,p,i){return s+p[2].filter(function(_,j){return st.done[kOf(i,j)]}).length},0);
  var f10=H.slice(0,10).filter(function(x){return x.flags&&x.flags.length}).length;
  var kp='<div class="dk">'+
    kpi({icon:'avg',tone:'b',label:'Điểm trung bình',value:n?a:'–',unit:n?'/100':'',spark:spark(H.slice(0,10).map(function(x){return x.total}).reverse()),sub:n?(p5.length?delta(mean(l5)-mean(p5),' điểm',true,'5 buổi gần nhất so với 5 buổi trước'):'<span class="dl na">Mục tiêu ≥ 70 · '+(a>=70?'đã đạt':'còn '+(70-a)+' điểm')+'</span>'):'<span class="dl na">Chưa có buổi luyện nào</span>'})+
    kpi({icon:'cal',tone:'g',label:'Buổi luyện 7 ngày',value:wk,unit:' buổi',sub:n?delta(wk-pw,'',true,'so với 7 ngày trước'):'<span class="dl na">Tổng cộng 0 buổi</span>'})+
    kpi({icon:'book',tone:'p',label:'Tiến độ đào tạo',value:Math.round(dn/tot*100),unit:'%',sub:'<span class="dl na">'+dn+'/'+tot+' bài đã học</span><span class="kc-bar"><i style="width:'+Math.round(dn/tot*100)+'%"></i></span>'})+
    kpi({icon:'flag',tone:f10?'r':'g',label:'Cờ lỗi (10 buổi gần nhất)',value:f10,unit:' buổi',sub:n?(f10?'<span class="st bad">⚠ Cần xem lại phiếu kết quả</span>':'<span class="st good">✓ Không vi phạm đạo đức tư vấn</span>'):'<span class="dl na">Chưa có dữ liệu</span>'})+'</div>';
  var cols=["#1f6feb","#5a6ea0","#f08a1f","#2f7fe0","#e5483d"];
  var tl=[["lib","book","Thư viện đào tạo","Kiến thức, quy trình, bài học theo từng nhóm","Bắt đầu học","linear-gradient(135deg,#4592f5,#2a67dc)"],["prac","chat","Luyện tập với AI","Đóng vai khách hàng với "+(window.scount?scount():S.length)+" tình huống thực tế","Bắt đầu luyện","linear-gradient(135deg,#40cc78,#1fa458)"],["res","check","Kết quả đánh giá","Xem điểm, phân tích lỗi và gợi ý cải thiện","Xem kết quả","linear-gradient(135deg,#fbb44f,#ef8a1f)"],["rep","chart","Báo cáo & Thống kê","Theo dõi tiến bộ cá nhân và nhóm","Xem báo cáo","linear-gradient(135deg,#a572ea,#7448cc)"]];
  var seq=H.slice(0,12).reverse(),pts=seq.map(function(x,i){return {x:dm(x.date),full:x.date+' · '+(S[x.s]?S[x.s][0]:''),y:x.total,tip:'<b>'+x.total+'/100</b> · '+rk(x.total)[0]+'<br>'+E(S[x.s]?S[x.s][0]:'')+'<br><small>'+E(x.date)+'</small>'}});
  var cr=C.map(function(c,k){var v=n?mean(H.map(function(x){return (x.sc||[])[k]||0})):0;return {name:c[0],v:v,max:c[1],pct:v/c[1]*100}});
  var weakI=n?cr.reduce(function(b,r,i){return r.pct<cr[b].pct?i:b},0):-1;
  var recent=H.slice(0,5).map(function(x,i){return '<tr><td>'+E(x.date)+'</td><td class="wr">'+E(S[x.s]?S[x.s][0]:'')+'</td><td>'+pill(x.total)+'</td><td>'+(x.flags&&x.flags.length?'<span class="st bad" title="'+E(x.flags.join(', '))+'">⚠ '+x.flags.length+' lỗi</span>':'<span class="st good">✓ Không</span>')+'</td><td><button class="btn g sm" onclick="show('+i+')">Xem phiếu</button></td></tr>'}).join('');
  $('#v').innerHTML=
   '<section class="hero"><img class="rb" src="'+IMG.robot+'" alt=""><div class="ht"><h1>FBTQ SALES COACH</h1><h3>Ứng dụng luyện tư vấn và đào tạo Telesale</h3><p><i>Luyện tập hôm nay – Chinh phục doanh số ngày mai!</i></p></div><div class="goal"><b>🎯 Mục tiêu của bạn</b><div class="gl">Điểm luyện trung bình ≥ 70</div><div class="gr"><div class="pb"><i style="width:'+g+'%"></i></div><strong>'+a+'</strong></div><em>“Bạn làm tốt hơn mỗi ngày!”</em></div></section>'+
   kp+
   '<div class="g4">'+tl.map(function(t){return '<button class="t4" style="background:'+t[5]+'" onclick="go(\''+t[0]+'\')">'+ic(t[1])+'<div><b>'+t[2]+'</b><small>'+t[3]+'</small><u>'+t[4]+' →</u></div></button>'}).join('')+'</div>'+
   '<div class="dg2">'+
     panel('Điểm qua các buổi luyện','12 buổi gần nhất · rê chuột để xem chi tiết',line('me',pts,{target:70,label:'Điểm 12 buổi luyện gần nhất',xName:'Buổi luyện',emptyMsg:'Hoàn thành ít nhất 2 buổi luyện để thấy xu hướng điểm của bạn.',emptyAct:'<button class="btn" onclick="go(\'prac\')">▶ Bắt đầu luyện tập</button>'}),h?'<a onclick="go(\'res\')">Tất cả kết quả →</a>':'')+
     panel('Năng lực theo tiêu chí','Điểm trung bình mọi buổi · vạch dọc là ngưỡng 70%',n?crit(cr,{mark:true})+(weakI>=0&&cr[weakI].pct<70?'<div class="dp-cta"><span>Nên ưu tiên: <b>'+E(cr[weakI].name)+'</b></span><button class="btn sm" onclick="go(\'lib\')">Học lại kỹ năng →</button></div>':''):empty('Chưa có dữ liệu năng lực','Điểm 7 tiêu chí sẽ xuất hiện sau buổi luyện đầu tiên.'))+
   '</div>'+
   '<div class="dg2">'+
     panel('Buổi luyện gần đây',n?n+' buổi đã lưu':'',n?'<div class="tbw"><table class="tb dt"><thead><tr><th>Ngày</th><th>Tình huống</th><th>Điểm</th><th>Cờ lỗi</th><th></th></tr></thead><tbody>'+recent+'</tbody></table></div>':empty('Chưa có buổi luyện nào','Chọn một tình huống bên cạnh để bắt đầu. Phiếu kết quả sẽ hiện ở đây.'))+
     panel('Chọn tình huống luyện tập','',[0,1,3,4,5,10,11,12].filter(function(k){return S[k]&&!(window.FBTQ_SHIDE&&FBTQ_SHIDE[k])}).slice(0,5).map(function(k,i){var s=S[k];return '<div class="si"><span class="ci" style="background:'+cols[i]+'">👤</span><div><b>'+s[0]+'</b><small>'+s[1]+'</small></div><button class="go" onclick="start('+k+')">▶ Bắt đầu</button></div>'}).join(''),'<a onclick="go(\'prac\')">Xem tất cả →</a>')+
   '</div>'+
   '<div class="low">'+
     panel('Tiến độ theo chương trình','',P.map(function(p,i){return '<div class="pr"><span>'+p[0]+'</span><b>'+prog(i)+'%</b></div><div class="pb"><i style="width:'+prog(i)+'%;background:'+p[1]+'"></i></div>'}).join(''),'<a onclick="go(\'lib\')">Xem chi tiết →</a>')+
     panel('👑 Bảng xếp hạng','Top 3 theo điểm trung bình','<div id="lbl" aria-busy="true"><span class="skel"></span><span class="skel"></span><span class="skel" style="width:70%"></span></div>','<a onclick="go(\'rep\')">Xem đầy đủ →</a>')+
     '<div class="bx tr"><img src="'+IMG.trophy+'" alt=""><b>'+(n&&a>=70?'Tuyệt vời!':'Cố gắng lên!')+'</b><small>'+(n&&a>=70?'Bạn đã đạt mục tiêu điểm trung bình':n?'Còn '+(70-a)+' điểm nữa để đạt mục tiêu':'Hoàn thành buổi luyện đầu tiên nhé')+'</small></div>'+
   '</div>';
  loadLB();
};
loadLB=async function(){var el=function(){return page=='home'&&$('#lbl')};if(!fdb||!cl.uid)return;
  try{var rs=await fdb.collection('leaderboard').get();
    var rows=rs.docs.map(function(d){var x=d.data();return{n:x.name||'Nhân viên',c:x.count||0,pts:x.pts||0,d:x.d||0,av:x.av||''}}).filter(function(r){return r.c}).sort(function(a,b){return b.pts-a.pts}).slice(0,3);
    if(el()){el().innerHTML=rows.length?lbRows(rows):empty('Chưa có xếp hạng','Bảng xếp hạng xuất hiện khi có nhân viên hoàn thành buổi luyện.');el().removeAttribute('aria-busy')}}
  catch(e){if(el()){el().innerHTML='<div class="dash-empty err"><b>Không tải được bảng xếp hạng</b><p>Kiểm tra kết nối mạng rồi thử lại.</p><button class="btn g sm" onclick="loadLB()">Thử lại</button></div>';el().removeAttribute('aria-busy')}}};

/* =================== TỔNG QUAN NHÓM (QUẢN LÝ) =================== */
var mPer=30;
DB.setPer=function(d){mPer=d;if(TM&&page==='m_home')$('#v').innerHTML=hd('Tổng quan nhóm')+mDash(TM)};
function mDash(t){
  var staff=t.filter(function(r){return r.role!='Quản lý'});
  var all=[];staff.forEach(function(r){(r.hist||[]).forEach(function(h){all.push({r:r,h:h})})});
  var cur=all.filter(function(x){return inLast(x.h,mPer)}),prev=mPer?all.filter(function(x){return inPrev(x.h,mPer)}):[];
  var tot=function(L){return L.map(function(x){return x.h.total})},fr=function(L){return L.length?L.filter(function(x){return x.h.flags&&x.h.flags.length}).length/L.length*100:0};
  var activeIds={};cur.forEach(function(x){activeIds[x.r.id]=1});var act=Object.keys(activeIds).length;
  var lbl=mPer?mPer+' ngày qua':'toàn bộ thời gian',cmp=mPer?'so với '+mPer+' ngày trước đó':'';
  var tabs='<div class="seg-tabs" role="group" aria-label="Khoảng thời gian">'+[[7,'7 ngày'],[30,'30 ngày'],[0,'Tất cả']].map(function(p){return '<button type="button" class="'+(p[0]===mPer?'on':'')+'" aria-pressed="'+(p[0]===mPer)+'" onclick="FBTQDash.setPer('+p[0]+')">'+p[1]+'</button>'}).join('')+'</div>';
  var head='<div class="dash-bar"><p class="sub">Số liệu '+lbl+' · '+staff.length+' nhân viên · cập nhật '+new Date().toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'})+'</p>'+tabs+'</div>';
  if(!staff.length)return head+empty('Chưa có nhân viên nào','Nhân viên đăng ký bằng email công ty sẽ xuất hiện ở đây.');
  var kp='<div class="dk">'+
    kpi({icon:'team',tone:'b',label:'Nhân viên đã luyện',value:act,unit:'/'+staff.length,sub:'<span class="dl na">'+Math.round(act/staff.length*100)+'% nhân viên có ít nhất 1 buổi</span><span class="kc-bar"><i style="width:'+Math.round(act/staff.length*100)+'%"></i></span>'})+
    kpi({icon:'cal',tone:'g',label:'Buổi luyện',value:cur.length,unit:' buổi',sub:mPer?delta(cur.length-prev.length,'',true,cmp):'<span class="dl na">TB '+(staff.length?(cur.length/staff.length).toFixed(1):0)+' buổi/nhân viên</span>'})+
    kpi({icon:'avg',tone:'p',label:'Điểm TB nhóm',value:cur.length?Math.round(mean(tot(cur))):'–',unit:cur.length?'/100':'',sub:cur.length&&prev.length?delta(mean(tot(cur))-mean(tot(prev)),' điểm',true,cmp):'<span class="dl na">'+(cur.length?'Kỳ trước chưa có dữ liệu':'Chưa có buổi luyện trong kỳ')+'</span>'})+
    kpi({icon:'flag',tone:fr(cur)?'r':'g',label:'Tỷ lệ buổi có cờ lỗi',value:cur.length?Math.round(fr(cur)):'–',unit:cur.length?'%':'',sub:cur.length&&prev.length?delta(fr(cur)-fr(prev),' điểm %',false,cmp):'<span class="dl na">'+cur.filter(function(x){return x.h.flags&&x.h.flags.length}).length+' buổi bị gắn cờ</span>'})+'</div>';
  if(!cur.length)return head+kp+empty('Không có buổi luyện nào trong '+lbl,'Chọn khoảng thời gian dài hơn hoặc nhắc nhân viên luyện tập.','<button class="btn g" onclick="FBTQDash.setPer(0)">Xem toàn bộ thời gian</button>');
  var byDay={};cur.forEach(function(x){(byDay[x.h.date]=byDay[x.h.date]||[]).push(x.h.total)});
  var days=Object.keys(byDay).sort(function(a,b){return pd(a)-pd(b)}).slice(-30),pts=days.map(function(d){var v=byDay[d];return {x:dm(d),full:d,y:mean(v),tip:'<b>'+Math.round(mean(v))+' điểm TB</b><br>'+v.length+' buổi luyện<br><small>'+E(d)+'</small>'}});
  var cr=C.map(function(c,k){var v=mean(cur.map(function(x){return (x.h.sc||[])[k]||0}));return {name:c[0],v:v,max:c[1],pct:v/c[1]*100}}).sort(function(a,b){return a.pct-b.pct});
  var per=staff.map(function(r){var L=cur.filter(function(x){return x.r===r}),sc=C.map(function(c,k){return mean(L.map(function(x){return ((x.h.sc||[])[k]||0)/c[1]}))});
    return {r:r,n:L.length,avg:L.length?Math.round(mean(tot(L))):0,fl:L.filter(function(x){return x.h.flags&&x.h.flags.length}).length,weak:L.length?C[sc.indexOf(Math.min.apply(null,sc))][0]:'—',last:L.length?L.map(function(x){return x.h.date}).sort(function(a,b){return pd(b)-pd(a)})[0]:''}});
  var coach=per.filter(function(p){return p.n&&(p.avg<65||p.fl)}).sort(function(a,b){return (b.fl-a.fl)||(a.avg-b.avg)});
  var top=per.filter(function(p){return p.n}).sort(function(a,b){return b.avg-a.avg}).slice(0,5);
  var idle=per.filter(function(p){return !p.n});
  var recent=cur.slice().sort(function(a,b){return pd(b.h.date)-pd(a.h.date)}).slice(0,8);
  return head+kp+
   '<div class="dg2">'+panel('Xu hướng điểm trung bình nhóm','Điểm TB mỗi ngày có buổi luyện · '+lbl,line('team',pts,{target:70,label:'Điểm trung bình nhóm theo ngày',xName:'Ngày',yName:'Điểm TB',emptyMsg:'Cần dữ liệu ở ít nhất 2 ngày khác nhau.'}),'<a onclick="go(\'m_chart\')">Báo cáo chi tiết →</a>')+
     panel('Phân bố xếp loại',cur.length+' buổi luyện · '+lbl,dist(cur.map(function(x){return x.h})))+'</div>'+
   '<div class="dg2">'+panel('Cần kèm cặp','Điểm TB dưới 65 hoặc có cờ lỗi trong kỳ',coach.length?'<div class="tbw"><table class="tb dt"><thead><tr><th>Nhân viên</th><th>Buổi</th><th>Điểm TB</th><th>Cờ lỗi</th><th>Kỹ năng yếu nhất</th></tr></thead><tbody>'+coach.map(function(p){return '<tr><td class="nm-cell">'+(window.FBTQ_av?FBTQ_av(p.r.name,p.r.av,'sm'):'')+'<b>'+E(p.r.name)+'</b></td><td class="num">'+p.n+'</td><td>'+pill(p.avg)+'</td><td>'+(p.fl?'<span class="st bad">⚠ '+p.fl+'</span>':'<span class="st good">✓ 0</span>')+'</td><td class="wr">'+E(p.weak)+'</td></tr>'}).join('')+'</tbody></table></div>':'<div class="dash-empty ok"><b>✓ Không có nhân viên cần kèm cặp</b><p>Tất cả nhân viên đã luyện đều đạt từ 65 điểm và không có cờ lỗi.</p></div>','<a onclick="go(\'m_flags\')">Xem cờ lỗi →</a>')+
     panel('Năng lực nhóm theo tiêu chí','Yếu nhất ở trên · vạch dọc là ngưỡng 70%',crit(cr,{mark:true}))+'</div>'+
   '<div class="low m3">'+panel('Top nhân viên','Theo điểm TB trong kỳ',top.map(function(p,i){return '<div class="lbr"><span class="rk" style="background:'+(RC[i]||'#9aa7bd')+'">'+(i+1)+'</span>'+(window.FBTQ_av?FBTQ_av(p.r.name,p.r.av,'sm'):'')+'<span>'+E(p.r.name)+'<small class="mu"> · '+p.n+' buổi</small></span><b>'+p.avg+' điểm</b></div>'}).join(''))+
     panel('Chưa luyện trong kỳ',idle.length+' nhân viên',idle.length?'<ul class="idle">'+idle.map(function(p){return '<li>'+(window.FBTQ_av?FBTQ_av(p.r.name,p.r.av,'sm'):'<span class="av sm">'+E((p.r.name||'?').trim().charAt(0).toUpperCase())+'</span>')+'<span>'+E(p.r.name)+'<small>'+E(p.r.email||'')+'</small></span></li>'}).join('')+'</ul>':'<div class="dash-empty ok"><b>✓ Tất cả đã luyện tập</b></div>')+
     panel('Hoạt động gần đây','8 buổi luyện mới nhất','<ul class="act">'+recent.map(function(x){return '<li><span class="act-d">'+E(dm(x.h.date))+'</span>'+(window.FBTQ_av?FBTQ_av(x.r.name,x.r.av,'sm'):'')+'<span class="act-t"><b>'+E(x.r.name)+'</b><small>'+E(S[x.h.s]?S[x.h.s][0]:'')+'</small></span>'+pill(x.h.total)+'</li>'}).join('')+'</ul>')+'</div>'+
   '<div class="ac"><button class="btn g" onclick="asStaff=true;go(\'home\')">Luyện thử (giao diện nhân viên)</button><button class="btn g" onclick="go(\'m_staff\')">Danh sách nhân viên</button></div>';
}
R.m_home=function(){return mview('Tổng quan nhóm',mDash)};
})();
