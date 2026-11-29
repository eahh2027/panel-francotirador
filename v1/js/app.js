(function(){
'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* ---------- configuración ---------- */
const ASSETS=[
 {key:'BTC',name:'Bitcoin',sym:'BTCUSDT',tv:'BINANCE:BTCUSDT',dec:0},
 {key:'ETH',name:'Ethereum',sym:'ETHUSDT',tv:'BINANCE:ETHUSDT',dec:2},
 {key:'SOL',name:'Solana',sym:'SOLUSDT',tv:'BINANCE:SOLUSDT',dec:2},
 {key:'USDTD',name:'Dominancia USDT',sym:null,tv:'CRYPTOCAP:USDT.D',dec:3,inv:true}];
const TFS=[['60','1h','1h',3600],['240','4h','4h',14400],['1D','D','1d',86400],['1W','S','1w',604800]];
const TFN={'60':'1h','240':'4h','1D':'Diario','1W':'Semanal'};
const REST='https://data-api.binance.vision/api/v3/klines';
const WSS='wss://data-stream.binance.vision/stream?streams=';
const BARS={};   // BARS[key][tf] = [[t,o,h,l,c,v],...]
const CACHE={};
let FEED={news:[],calendar:[]},UD=null,live={ok:false,last:0,src:'instantánea'};
const get=(k,tf)=>{const id=k+tf;if(!CACHE[id]&&BARS[k]&&BARS[k][tf]&&BARS[k][tf].length>60)CACHE[id]=FR.calc(BARS[k][tf]);return CACHE[id];};
const dirty=new Set();
function setBars(k,tf,b){(BARS[k]=BARS[k]||{})[tf]=b;delete CACHE[k+tf];}
/* ---------- USDT.D: historial + puntos horarios + valor en vivo ---------- */
function buildUD(extra){
 if(!UD)return;const f=UD.factor||1;
 const pts=(UD.points||[]).map(p=>[p[0],p[1]]);if(extra)pts.push(extra);
 TFS.forEach(([tf,, ,P])=>{
  const b=(UD.seed[tf]||[]).map(x=>[x[0],x[1],x[2],x[3],x[4],0]);
  pts.forEach(([t,v])=>{const last=b[b.length-1];if(!last||t<=last[0])return;
   const bucket=P==604800?(Math.floor((t-345600)/P)*P+345600):Math.floor(t/P)*P;
   if(bucket==last[0]||t<last[0]+P){last[2]=Math.max(last[2],v);last[3]=Math.min(last[3],v);last[4]=v;}
   else b.push([bucket,last[4],Math.max(last[4],v),Math.min(last[4],v),v,0]);});
  setBars('USDTD',tf,b.slice(-300));});
}
async function pollUD(){
 try{const r=await fetch('https://api.coingecko.com/api/v3/global');if(!r.ok)throw 0;const j=await r.json();
  const v=j&&j.data&&j.data.market_cap_percentage&&j.data.market_cap_percentage.usdt;
  if(v&&UD&&UD.factor){buildUD([Math.floor(Date.now()/1000),v*(UD.factor||1)]);live.ud=Date.now();schedule();}
 }catch(e){}
}
/* ---------- Binance: velas + WebSocket ---------- */
async function loadREST(){
 const jobs=[];ASSETS.filter(a=>a.sym).forEach(a=>TFS.forEach(([tf,, bi])=>jobs.push(
  fetch(REST+'?symbol='+a.sym+'&interval='+bi+'&limit=300').then(r=>{if(!r.ok)throw 0;return r.json();})
   .then(j=>{setBars(a.key,tf,j.map(x=>[Math.round(x[0]/1000),+x[1],+x[2],+x[3],+x[4],+x[5]]));}))));
 const res=await Promise.allSettled(jobs);
 return res.every(r=>r.status=='fulfilled');
}
let ws=null,wsTry=0;
function openWS(){
 const streams=[];ASSETS.filter(a=>a.sym).forEach(a=>TFS.forEach(([, , bi])=>streams.push(a.sym.toLowerCase()+'@kline_'+bi)));
 try{ws=new WebSocket(WSS+streams.join('/'));}catch(e){return;}
 ws.onopen=()=>{wsTry=0;live.ok=true;live.src='en vivo';status();};
 ws.onmessage=ev=>{try{const m=JSON.parse(ev.data);const k=m.data&&m.data.k;if(!k)return;
  const a=ASSETS.find(x=>x.sym==k.s);const T=TFS.find(x=>x[2]==k.i);if(!a||!T)return;
  const arr=BARS[a.key]&&BARS[a.key][T[0]];if(!arr)return;
  const bar=[Math.round(k.t/1000),+k.o,+k.h,+k.l,+k.c,+k.v];const last=arr[arr.length-1];
  if(last&&last[0]==bar[0])arr[arr.length-1]=bar;else if(!last||bar[0]>last[0]){arr.push(bar);if(arr.length>300)arr.shift();}
  delete CACHE[a.key+T[0]];live.last=Date.now();schedule();}catch(e){}};
 ws.onclose=()=>{live.ok=false;status();setTimeout(openWS,Math.min(30000,2000*(++wsTry)));};
 ws.onerror=()=>{try{ws.close();}catch(e){}};
}
let tmr=null;function schedule(){if(tmr)return;tmr=setTimeout(()=>{tmr=null;renderAll();},1500);}
function status(){const s=$('live');if(!s)return;const ok=live.ok&&Date.now()-live.last<120000;
 s.className='live'+(ok?' on':'');s.textContent=ok?'En vivo · '+new Date(live.last).toLocaleTimeString('es',{hour:'numeric',minute:'2-digit',second:'2-digit'}):(live.src=='instantánea'?'Copia guardada · conectando…':'Reconectando…');}
setInterval(status,5000);
/* ---------- tablero ---------- */
const yj=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' y '+a[a.length-1];
const ago=n=>n==0?'En la última vela':'Hace '+n+(n==1?' vela':' velas');
const tvURL=(sym,tf)=>'https://www.tradingview.com/chart/NkTlq49k/?symbol='+encodeURIComponent(sym)+'&interval='+tf;
const fmt=(v,dec)=>v==null?'—':v.toLocaleString('en-US',{minimumFractionDigits:v>=1000?0:dec,maximumFractionDigits:v>=1000?0:dec});
const FN=['','Compresión','Ignición','Tendencia plena','Agotamiento'];
const FCOL=['#8f7aa8','#7aa2ff','#5ee6a8','#ffc857','#ff6b85'];
function S(k,tf){const K=get(k,tf);return K?K.sum:null;}
function udBias(){const d=S('USDTD','1D'),h4=S('USDTD','240');if(!d)return {k:0,b:'Sin datos',s:''};
 const top=d.rsi>=70||d.divDnAgo>=0||(h4&&h4.divDnAgo>=0)||(d.phase==4&&d.phaseDir==1);
 const bot=d.rsi<=30||d.divUpAgo>=0||(h4&&h4.divUpAgo>=0)||(d.phase==4&&d.phaseDir==-1);
 if(top)return {k:1,c:'vp',b:'Techo en USDT.D: a favor de largos en cripto',s:'RSI diario '+Math.round(d.rsi)+(d.divDnAgo>=0||(h4&&h4.divDnAgo>=0)?' · divergencia bajista':'')+(d.phase==4?' · agotamiento':'')};
 if(bot)return {k:-1,c:'vp',b:'Suelo en USDT.D: a favor de cortos en cripto',s:'RSI diario '+Math.round(d.rsi)+(d.divUpAgo>=0||(h4&&h4.divUpAgo>=0)?' · divergencia alcista':'')};
 return d.line==-1?{k:1,c:'vl',b:'USDT.D bajando: viento a favor de largos',s:'El dinero sale del refugio hacia cripto'}:{k:-1,c:'vs',b:'USDT.D subiendo: viento en contra de largos',s:'El dinero se refugia en USDT'};
}
function verdict(a,ub){
 const L=TFS.map(([tf])=>(S(a.key,tf)||{}).line),d=L[2],D=S(a.key,'1D'),H=S(a.key,'240');if(!D)return {c:'vm',b:'Cargando…',s:''};
 const rD=D.rsi,dvU=D.divUpAgo>=0||(H&&H.divUpAgo>=0),dvD=D.divDnAgo>=0||(H&&H.divDnAgo>=0);
 const up=TFS.filter((t,i)=>L[i]==1).map(t=>TFN[t[0]]),dn=TFS.filter((t,i)=>L[i]==-1).map(t=>TFN[t[0]]);
 let v;
 if(d==-1&&(rD<=30||dvU))v={c:'vp',k:1,b:'Suelo diario: priorizar largos en 4h y 1h',s:(rD<=30?'RSI diario '+Math.round(rD):'')+(dvU?(rD<=30?' · ':'')+'divergencia alcista':'')+' · especulativo'};
 else if(d==1&&(rD>=70||dvD))v={c:'vp',k:-1,b:'Techo diario: priorizar cortos en 4h y 1h',s:'RSI diario '+Math.round(rD)+(dvD?' · divergencia bajista':'')};
 else if(!dn.length)v={c:'vl',k:1,b:'Buscar largos: todo alcista',s:'Entradas en 1h y gráficos chicos a favor'};
 else if(!up.length)v={c:'vs',k:-1,b:'Buscar cortos: todo bajista',s:'Vender rebotes en 1h y 4h'};
 else v={c:d==1?'vl':'vs',k:d,b:(d==1?'Diario alcista: buscar largos en retrocesos':'Diario bajista: buscar cortos en rebotes'),s:'Mixto · alcista en '+yj(up)+' · bajista en '+yj(dn)};
 if(ub&&ub.k)v.s+=' · USDT.D '+(ub.k==v.k?'a favor ✓':'en contra ✗');
 return v;
}
function cell(a,tf){
 const x=S(a.key,tf);if(!x)return '<div class="cell na" data-tf="'+TFN[tf]+'"><span class="d">—</span></div>';
 const good=a.inv?x.line==-1:x.line==1,v=Math.abs(x.votes||0)>=4,r=x.rsi,st=x.struct;
 const tags=[];if(x.divUpAgo>=0)tags.push('Div. ↑');if(x.divDnAgo>=0)tags.push('Div. ↓');if(x.shUp)tags.push('🦈↑');if(x.shDn)tags.push('🦈↓');
 const ri=r<=20?' 🧊':r>=80?' 🔥':'';
 return '<button type="button" class="cell '+(good?'up':'dn')+(v?' s':'')+'" data-tf="'+TFN[tf]+'" data-open="'+a.key+'" data-otf="'+tf+'" title="Ver '+esc(a.name)+' '+TFN[tf]+'"><span class="d"><i>'+(x.line==1?'▲':'▼')+'</i> '+(st==1?'estr. ↑':st==-1?'estr. ↓':'estr. =')+'</span><span class="x">RSI '+Math.round(r)+ri+(tags.length?' · '+esc(tags.join(' ')):'')+' · F'+x.phase+'</span></button>';
}
function renderBoard(){
 const ub=udBias(),cr=ASSETS.filter(a=>!a.inv),V=cr.map(a=>verdict(a,ub));
 const nDn=cr.filter(a=>(S(a.key,'1D')||{}).line==-1).length,nSpec=V.filter(v=>v.c=='vp').length,nUp1=cr.filter(a=>(S(a.key,'60')||{}).line==1).length;
 $('title').textContent=nDn+' de 3 con el diario bajista';
 $('lede').textContent=(nSpec?yj(cr.filter((a,i)=>V[i].c=='vp').map(a=>a.key))+' en zona de suelo o techo diario. ':'')+nUp1+' de 3 rebotan en 1h. '+ub.b+'.';
 $('counts').innerHTML=[[nDn,'diario bajista'],[nSpec,'en suelo o techo'],[nUp1,'rebotan en 1h']].map(x=>'<div class="count"><b>'+x[0]+'</b><span>'+x[1]+'</span></div>').join('');
 let html='<div class="row head" role="row"><div>Mercado</div><div>1h</div><div>4h</div><div>Diario</div><div>Semanal</div><div>Qué buscar</div></div><div class="grp">Cripto</div>';
 ASSETS.forEach((a,i)=>{
  if(a.inv)html+='<div class="grp">Filtro invertido: si sube, cripto suele caer</div>';
  const d=S(a.key,'1D'),h=S(a.key,'60'),K=get(a.key,'1D');const f=d?d.phase:0;
  const vv=a.inv?ub:V[i];
  html+='<div class="row" role="row"><div class="name"><b>'+esc(a.name)+'</b><span>'+(h?fmt(h.close,a.dec)+(a.inv?'%':'')+' · '+(d.chg>=0?'+':'')+d.chg+'% día':'—')+'</span>'+
   (K?'<button type="button" class="ph" data-open="'+a.key+'" data-otf="1D"><i style="background:'+FCOL[f]+'"></i>Diario: fase '+f+' · '+FN[f]+' <u>Ver gráfico</u></button>':'')+'</div>'+
   TFS.map(([tf])=>cell(a,tf)).join('')+'<div class="ver '+vv.c+'"><b>'+esc(vv.b)+'</b><span>'+esc(vv.s)+'</span></div></div>';
 });
 if($('board').__h!==html){$('board').innerHTML=html;$('board').__h=html;}
 const al=[];
 ASSETS.forEach(a=>TFS.forEach(([tf])=>{const x=S(a.key,tf);if(!x)return;const n=(a.inv?'USDT.D':a.key)+' '+TFN[tf],hi=tf=='1D'||tf=='1W'?3:2;
  const inv=s=>a.inv?s+(s.includes('alcista')?' (a favor de cortos en cripto)':' (a favor de largos en cripto)'):s;
  if(x.divUpAgo>=0)al.push({p:hi,c:a.inv?'var(--short)':'var(--long)',b:inv('Divergencia alcista en '+n),s:ago(x.divUpAgo)+' · RSI '+Math.round(x.rsi),a,tf});
  if(x.divDnAgo>=0)al.push({p:hi,c:a.inv?'var(--long)':'var(--short)',b:inv('Divergencia bajista en '+n),s:ago(x.divDnAgo)+' · RSI '+Math.round(x.rsi),a,tf});
  if(x.rsi<=25)al.push({p:3,c:'var(--spec)',b:'Sobreventa en '+n,s:'RSI '+Math.round(x.rsi),a,tf});
  if(x.rsi>=75)al.push({p:3,c:'var(--spec)',b:'Sobrecompra en '+n,s:'RSI '+Math.round(x.rsi),a,tf});
  if(x.flipAgo!=null&&x.flipAgo<=2)al.push({p:2,c:(x.line==1)!=!!a.inv?'var(--long)':'var(--short)',b:'La línea cambió a '+(x.line==1?'verde':'roja')+' en '+n,s:ago(x.flipAgo)+' · nivel '+fmt(x.lineLvl,a.dec),a,tf});
  if((tf=='240'||tf=='1D')&&x.shUp&&!a.inv)al.push({p:1,c:'var(--long)',b:'🦈 Barrida abajo recuperada en '+n,s:'Posible trampa para vendedores',a,tf});
  if((tf=='240'||tf=='1D')&&x.shDn&&!a.inv)al.push({p:1,c:'var(--short)',b:'🦈 Barrida arriba en '+n,s:'Posible trampa para compradores',a,tf});
 }));
 al.sort((x,y)=>y.p-x.p);
 const ah=al.length?al.slice(0,10).map(x=>'<div class="alert"><span class="ic" style="background:'+x.c+'"></span><div class="t"><b>'+esc(x.b)+'</b><span>'+esc(x.s)+'</span></div><span class="gos"><button type="button" class="go" data-open="'+x.a.key+'" data-otf="'+x.tf+'">Ver</button><a class="go" href="'+esc(tvURL(x.a.tv,x.tf))+'" target="_blank" rel="noopener">TradingView</a></span></div>').join(''):'<p class="foot">Sin divergencias ni barridas nuevas en este momento.</p>';
 if($('alerts').__h!==ah){$('alerts').innerHTML=ah;$('alerts').__h=ah;}
}
function renderFeed(){
 const today=new Date();today.setHours(0,0,0,0);let ch='',last='';
 (FEED.calendar||[]).slice().sort((a,b)=>new Date(a.iso)-new Date(b.iso)).forEach(e=>{const d=new Date(e.iso);if(d<Date.now()-3*3600e3)return;
  const dd=new Date(d);dd.setHours(0,0,0,0);const k=Math.round((dd-today)/864e5),key=dd.toDateString();
  const w=d.toLocaleDateString('es',{weekday:'long',day:'numeric',month:'short'});
  if(key!=last){last=key;ch+='<p class="day'+(k>=0&&k<=1?' hot':'')+'">'+esc(k==0?'Hoy · '+w:k==1?'Mañana · '+w:w)+'</p>';}
  ch+='<div class="ev"><time>'+esc(d.toLocaleTimeString('es',{hour:'numeric',minute:'2-digit'}))+'</time><div><b>'+esc(e.title)+'</b><span class="imp" aria-label="impacto '+e.imp+' de 4">'+[1,2,3,4].map(i=>'<i class="'+(i<=e.imp?'on':'')+'"></i>').join('')+'</span>'+(e.note?'<span>'+esc(e.note)+'</span>':'')+(/^https?:/.test(e.src||'')?'<span><a href="'+esc(e.src)+'" target="_blank" rel="noopener">Fuente</a></span>':'')+'</div></div>';});
 $('cal').innerHTML=ch||'<p class="foot">Sin datos programados.</p>';
 $('news').innerHTML=(FEED.news||[]).slice(0,9).map(n=>'<article class="nw"><span class="tg">'+esc(n.tag||'')+' · '+esc(n.d||'')+'</span><b>'+esc(n.title)+'</b>'+(n.text?'<p>'+esc(n.text)+'</p>':'')+(/^https?:\/\//.test(n.src||'')?'<a href="'+esc(n.src)+'" target="_blank" rel="noopener">Leer la fuente</a>':'')+'</article>').join('')||'<p class="foot">Sin noticias por ahora.</p>';
 $('feedmeta').textContent=FEED.updated?'Noticias y calendario actualizados '+new Date(FEED.updated).toLocaleString('es',{weekday:'long',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})+'.':'';
}
/* ---------- gráfico ---------- */
const C={a:'BTC',tf:'1D',blue:false,view:0,end:null,sel:null};
function phaseText(f,dir,inv){
 const lado=dir==1?'alcista':'bajista';
 if(inv){
  if(f==1)return 'USDT.D comprimida: se prepara un movimiento fuerte en cripto. Espera la ignición para saber hacia dónde.';
  if(f==2)return 'USDT.D en ignición '+lado+': '+(dir==1?'el dinero se refugia, presión bajista en cripto. Cuidado con los largos.':'el dinero vuelve a cripto, viento a favor de largos.');
  if(f==3)return 'USDT.D en tendencia plena '+lado+': '+(dir==1?'cripto bajo presión; evita largos agresivos.':'cripto con viento a favor; mantén largos.');
  if(f==4)return 'USDT.D en agotamiento '+lado+': '+(dir==1?'el refugio se está agotando, posible suelo en cripto.':'la salida del refugio se agota, posible techo en cripto.');
  return 'Sin datos suficientes.';}
 if(f==1)return 'El mercado está comprimido y cargando energía. No fuerces entradas: marca niveles y espera la ignición.';
 if(f==2)return 'Ignición '+lado+': zona de entrada '+(dir==1?'en largo':'en corto')+' a favor del Squeeze y el Koncorde, con stop al otro lado de la 🎯 línea.';
 if(f==3)return 'Tendencia plena '+lado+': mantén y protege ganancias. Ya es tarde para abrir nuevas posiciones en esa dirección.';
 if(f==4)return 'Agotamiento del movimiento '+lado+': el impulso se está apagando. Si vas '+(dir==1?'en largo':'en corto')+', toma ganancias; espera una pausa o '+(dir==1?'corrección':'rebote')+' antes de buscar '+(dir==1?'cortos':'largos')+'.';
 return 'Sin datos suficientes.';
}
function pills(){
 $('ch-as').innerHTML=ASSETS.map(a=>'<button type="button" class="pill'+(a.key==C.a?' on':'')+'" data-a="'+a.key+'" aria-pressed="'+(a.key==C.a)+'">'+(a.inv?'USDT.D':a.name)+'</button>').join('');
 $('ch-tf').innerHTML=TFS.map(([k,n])=>'<button type="button" class="pill'+(k==C.tf?' on':'')+'" data-tf="'+k+'" aria-pressed="'+(k==C.tf)+'">'+n+'</button>').join('')+
  '<button type="button" class="pill blue'+(C.blue?' on':'')+'" id="ch-blue" aria-pressed="'+C.blue+'">Manos grandes</button>';
 const a=ASSETS.find(x=>x.key==C.a);$('ch-tv').href=tvURL(a.tv,C.tf);
}
document.addEventListener('click',e=>{
 const t=e.target.closest('[data-a],[data-tf],#ch-blue,[data-zoom],[data-open]');if(!t)return;
 if(t.dataset.open){openChart(t.dataset.open,t.dataset.otf||'1D');return;}
 if(t.dataset.a){C.a=t.dataset.a;C.end=null;C.sel=null;}
 else if(t.dataset.tf){C.tf=t.dataset.tf;C.end=null;C.sel=null;}
 else if(t.id=='ch-blue'){C.blue=!C.blue;}
 else if(t.dataset.zoom){const K=get(C.a,C.tf);if(!K)return;C.view=t.dataset.zoom=='+'?Math.max(40,visN()-30):Math.min(K.N-30,visN()+30);}
 pills();draw();
});
function visN(){const w=$('ch-wrap').clientWidth;return C.view||(w<600?80:(w<1000?130:170));}
const cv=$('ch-cv');
function fmtP(x,dec){return x==null?'–':x.toLocaleString('es',{minimumFractionDigits:x>1000?0:dec,maximumFractionDigits:x>1000?0:dec});}
function fmtT(t,tf,short){const d=new Date(t*1000);if(tf=='1D'||tf=='1W')return d.toLocaleString('es',{day:'numeric',month:'short'})+(tf=='1W'&&short?' '+String(d.getFullYear()).slice(2):'');const ds=d.toLocaleString('es',{day:'numeric',month:'short'});return short?ds+' '+d.getHours()+'h':ds+', '+d.toLocaleString('es',{hour:'2-digit',minute:'2-digit'});}
const volCol=x=>{const s=[[0,[70,110,255]],[25,[60,210,240]],[50,[90,220,120]],[65,[240,220,70]],[80,[255,150,60]],[100,[255,60,60]]];if(x==null)return '#5a4a60';for(let i=1;i<s.length;i++)if(x<=s[i][0]){const a=s[i-1],b=s[i],k=(x-a[0])/(b[0]-a[0]);return 'rgb('+a[1].map((c,j)=>Math.round(c+(b[1][j]-c)*k)).join(',')+')';}return 'rgb(255,60,60)';};
const rsiCol=v=>v<=20?'#00f0ff':v<=30?'#3ad6e8':v>=80?'#ff3df0':v>=70?'#e85ad6':'#c9a6ff';
let geo=null;
function draw(){
 if($('v-chart').hidden)return;
 const K=get(C.a,C.tf),A=ASSETS.find(x=>x.key==C.a),dec=A.dec;
 if(!K){$('ch-card').innerHTML='<p class="foot">Cargando velas…</p>';return;}
 const n=Math.min(visN(),K.N-40);
 const end=C.end==null?K.N-1:Math.max(n+39,Math.min(K.N-1,C.end));
 const st=end-n+1;
 const W=$('ch-wrap').clientWidth,H=W<600?720:780;
 const dp=window.devicePixelRatio||1;cv.width=W*dp;cv.height=H*dp;cv.style.height=H+'px';
 const g=cv.getContext('2d');g.setTransform(dp,0,0,dp,0,0);g.clearRect(0,0,W,H);
 g.font='12px Inter,system-ui,sans-serif';
 const AX=W<600?50:64,PW=W-AX,cw=PW/n,X=i=>(i-st)*cw+cw/2;
 const gap=8,hs=[.33,.15,.12,.22,.15],avail=H-22-gap*4;let y0=0;const P=hs.map(f=>{const p=[y0,avail*f];y0+=avail*f+gap;return p;});
 const [pPr,pSq,pVo,pKo,pRs]=P;
 P.forEach(p=>{g.fillStyle='#21142a';g.fillRect(0,p[0],W,p[1]);});
 const lab=(p,t)=>{g.font='500 12px Inter,system-ui,sans-serif';const w=g.measureText(t).width;g.fillStyle='rgba(33,20,42,.85)';g.fillRect(2,p[0]+2,w+8,18);g.fillStyle='#b9a8bf';g.fillText(t,6,p[0]+15);g.font='12px Inter,system-ui,sans-serif';};
 const ax=(y,t,col)=>{g.fillStyle=col||'#8f7aa8';g.fillText(t,PW+4,y+4);};
 const hline=(y,col,dash)=>{g.strokeStyle=col;g.setLineDash(dash||[]);g.beginPath();g.moveTo(0,y);g.lineTo(PW,y);g.stroke();g.setLineDash([]);};
 const UP=A.inv?'#ff6b85':'#5ee6a8',DN=A.inv?'#5ee6a8':'#ff6b85';
 for(let i=st;i<=end;i++){const f=K.F[i];if(!f)continue;g.fillStyle=FCOL[f];g.globalAlpha=.07;g.fillRect((i-st)*cw,pPr[0],cw+.5,pPr[1]);}
 g.globalAlpha=1;
 let hi=-Infinity,lo=Infinity;for(let i=st;i<=end;i++){hi=Math.max(hi,K.h[i],K.LN[i]||-Infinity);lo=Math.min(lo,K.l[i],K.LN[i]||Infinity);}
 const pad=(hi-lo)*.06;hi+=pad;lo-=pad;const Y=v=>pPr[0]+22+(hi-v)/(hi-lo)*(pPr[1]-30);
 const lastY=Y(K.c[K.N-1]);
 for(let k=0;k<=3;k++){const v=lo+(hi-lo)*k/3;hline(Y(v),'#2e1f36');if(end!=K.N-1||Math.abs(Y(v)-lastY)>16)ax(Y(v),fmtP(v,dec));}
 for(let i=st;i<=end;i++){const up=K.c[i]>=K.o[i],col=up?'#5ee6a8':'#ff6b85';g.strokeStyle=col;g.beginPath();g.moveTo(X(i),Y(K.h[i]));g.lineTo(X(i),Y(K.l[i]));g.stroke();
  g.fillStyle=col;const bw=Math.max(1,cw*.66);g.fillRect(X(i)-bw/2,Y(Math.max(K.o[i],K.c[i])),bw,Math.max(1,Math.abs(Y(K.o[i])-Y(K.c[i]))));}
 g.lineWidth=2.5;for(let i=st+1;i<=end;i++){if(K.D[i]==0||K.D[i]!=K.D[i-1]||K.LN[i]==null)continue;g.strokeStyle=K.D[i]==1?UP:DN;g.beginPath();g.moveTo(X(i-1),Y(K.LN[i-1]));g.lineTo(X(i),Y(K.LN[i]));g.stroke();}g.lineWidth=1;
 g.font='11px Inter,system-ui,sans-serif';
 for(let i=Math.max(st,1);i<=end;i++){if(K.D[i]!=0&&K.D[i-1]!=0&&K.D[i]!=K.D[i-1]){const u=K.D[i]==1;g.fillStyle=u?UP:DN;const y=u?Y(K.l[i])+14:Y(K.h[i])-6;g.beginPath();g.moveTo(X(i),u?y-9:y+3);g.lineTo(X(i)-5,u?y-1:y-5);g.lineTo(X(i)+5,u?y-1:y-5);g.fill();}}
 if(!A.inv)K.shark.forEach(([i,s])=>{if(i<st||i>end)return;const y=s==1?Y(K.l[i])+28:Y(K.h[i])-16;g.fillText('🦈',X(i)-7,Math.max(pPr[0]+34,Math.min(pPr[0]+pPr[1]-18,y)));});
 K.div.forEach(([i,s,p])=>{if(p<st||p>end)return;g.fillStyle=s==1?'#3ad6e8':'#e85ad6';const y=s==1?Y(K.l[p])+(cw>9?40:30):Y(K.h[p])-(cw>9?28:20);g.fillText(s==1?'◆ div↑':'◆ div↓',Math.min(X(p)-14,PW-48),Math.max(pPr[0]+34,Math.min(pPr[0]+pPr[1]-18,y)));});
 let prevF=-1,lx=-99;for(let i=st;i<=end;i++){const f=K.F[i];if(f&&f!=prevF&&i>st&&X(i)-lx>14){g.fillStyle=FCOL[f];g.font='600 11px Inter,system-ui,sans-serif';g.fillText(String(f),X(i)-3,pPr[0]+pPr[1]-5);lx=X(i);}prevF=f;}
 g.font='12px Inter,system-ui,sans-serif';
 lab(pPr,(A.inv?'USDT.D (invertido) · ':'Precio · ')+'🎯 línea · fases');
 if(end==K.N-1){const last=K.c[K.N-1];g.fillStyle=K.D[end]==1?UP:DN;g.fillRect(PW+1,Y(last)-9,AX-2,17);g.fillStyle='#1a0f1f';g.fillText(fmtP(last,dec),PW+4,Y(last)+4);}
 let mm=1e-12;for(let i=st;i<=end;i++)if(K.mom[i]!=null)mm=Math.max(mm,Math.abs(K.mom[i]));
 const ys=v=>pSq[0]+pSq[1]/2-(v/mm)*(pSq[1]/2-8);
 for(let i=st;i<=end;i++){const m=K.mom[i];if(m==null)continue;const p=K.mom[i-1]??m;g.fillStyle=m>=0?(m>p?'#39e639':'#1f8a44'):(m<p?'#ff3b3b':'#8f2a2a');const a=ys(0),b=ys(m);g.fillRect(X(i)-cw*.38,Math.min(a,b),Math.max(1,cw*.76),Math.max(1,Math.abs(b-a)));}
 for(let i=st;i<=end;i++){g.fillStyle=K.sqz[i]==1?'#0b0b0b':K.sqz[i]==-1?'#6f7cff':'#8f7aa8';g.beginPath();g.arc(X(i),ys(0),Math.min(2.2,cw*.3+.6),0,7);g.fill();}
 const ya=v=>pSq[0]+6+(60-Math.min(v,60))/60*(pSq[1]-12);hline(ya(23),'#6b5677',[3,3]);ax(ya(23),'23');
 g.strokeStyle='#ffffff';g.lineWidth=1.6;g.beginPath();let mv=false;for(let i=st;i<=end;i++){if(K.adx[i]==null)continue;mv?g.lineTo(X(i),ya(K.adx[i])):g.moveTo(X(i),ya(K.adx[i]));mv=true;}g.stroke();g.lineWidth=1;
 lab(pSq,'ADX + Squeeze Momentum');
 const yv=v=>pVo[0]+6+(100-v)/100*(pVo[1]-12);
 for(let i=st;i<=end;i++)if(K.vol[i]!=null&&K.vol[i]>=99){g.fillStyle='rgba(255,60,60,.30)';g.fillRect(X(i)-cw/2,pVo[0],cw+.5,pVo[1]);}
 hline(yv(50),'#6b5677',[3,3]);ax(yv(50),'50%');
 g.lineWidth=2;for(let i=st+1;i<=end;i++){if(K.vol[i]==null||K.vol[i-1]==null)continue;g.strokeStyle=volCol(K.vol[i]);g.beginPath();g.moveTo(X(i-1),yv(K.vol[i-1]));g.lineTo(X(i),yv(K.vol[i]));g.stroke();}g.lineWidth=1;
 lab(pVo,'Volatilidad · termómetro de energía');
 let kx=10,kn=0;for(let i=st;i<=end;i++){if(K.mar[i]!=null)kx=Math.max(kx,K.mar[i]);if(C.blue&&K.azul[i]!=null){kx=Math.max(kx,K.azul[i]);kn=Math.min(kn,K.azul[i]);}}
 kx*=1.08;const yk=v=>pKo[0]+20+(kx-v)/(kx-kn)*(pKo[1]-26);
 g.fillStyle='#f2e85a';g.beginPath();let started=false;
 for(let i=st;i<=end;i++){const v=K.mar[i];if(v==null)continue;if(!started){g.moveTo(X(i),yk(0));started=true;}g.lineTo(X(i),yk(v));}
 if(started){g.lineTo(X(end),yk(0));g.closePath();g.fill();}
 if(C.blue&&!A.inv){for(let i=st;i<=end;i++){const v=K.azul[i];if(v==null)continue;g.fillStyle=v>=0?'rgba(70,130,255,.85)':'rgba(70,130,255,.45)';const a=yk(0),b=yk(v);g.fillRect(X(i)-cw*.38,Math.min(a,b),Math.max(1,cw*.76),Math.abs(b-a));}}
 hline(yk(0),'#6b5677');
 g.strokeStyle='#2fae4f';g.lineWidth=2;g.beginPath();mv=false;for(let i=st;i<=end;i++){if(K.med[i]==null)continue;mv?g.lineTo(X(i),yk(K.med[i])):g.moveTo(X(i),yk(K.med[i]));mv=true;}g.stroke();g.lineWidth=1;
 g.font='600 11px Inter,system-ui,sans-serif';let lastMk=-999;
 for(let i=st+1;i<=end;i++){if(K.mar[i]==null||K.med[i]==null||K.mar[i-1]==null)continue;const u=K.mar[i]>=K.med[i],pu=K.mar[i-1]>=K.med[i-1];if(u!=pu&&X(i)-lastMk>56){g.fillStyle=u?'#1d7a3a':'#c2334a';const x=Math.min(Math.max(2,X(i)-18),PW-50);g.fillText(u?'▲ entra':'▼ sale',x,u?Math.min(yk(0),pKo[0]+pKo[1])-5:pKo[0]+34);lastMk=X(i);}}
 g.font='12px Inter,system-ui,sans-serif';
 lab(pKo,A.inv?'Koncorde (sin volumen en USDT.D)':'Koncorde · amarillo (tendencia) y media verde');
 const yr=v=>pRs[0]+6+(100-v)/100*(pRs[1]-12);
 g.fillStyle='rgba(58,214,232,.10)';g.fillRect(0,yr(30),PW,yr(0)-yr(30));g.fillStyle='rgba(232,90,214,.10)';g.fillRect(0,yr(100),PW,yr(70)-yr(100));
 [20,30,50,70,80].forEach(v=>{hline(yr(v),v==50?'#4a3552':'#3a2840',v==20||v==80?[2,3]:[]);if(v==30||v==50||v==70)ax(yr(v),String(v));});
 g.lineWidth=1.8;for(let i=st+1;i<=end;i++){if(K.r[i]==null||K.r[i-1]==null)continue;g.strokeStyle=rsiCol(K.r[i]);g.beginPath();g.moveTo(X(i-1),yr(K.r[i-1]));g.lineTo(X(i),yr(K.r[i]));g.stroke();}g.lineWidth=1;
 lab(pRs,'RSI 14');
 g.fillStyle='#8f7aa8';const step=Math.max(1,Math.ceil(105/cw));for(let i=end;i>=st;i-=step){const tx=fmtT(K.t[i],C.tf,true),tw=g.measureText(tx).width;g.fillText(tx,Math.max(0,Math.min(X(i)-tw/2,PW-tw)),H-6);}
 const sel=C.sel!=null&&C.sel>=st&&C.sel<=end?C.sel:null;
 if(sel!=null){g.strokeStyle='rgba(246,240,247,.5)';g.beginPath();g.moveTo(X(sel),0);g.lineTo(X(sel),H-20);g.stroke();}
 geo={st,end,cw};
 card(K,A,sel==null?K.N-1:sel);
}
function card(K,A,i){
 const f=K.F[i],dir=K.FD[i]||K.D[i]||(K.mom[i]>=0?1:-1),m=K.mom[i],mp=K.mom[i-1],dec=A.dec;
 const row=(k,v,c)=>'<div class="cr"><span>'+k+'</span><b'+(c?' style="color:'+c+'"':'')+'>'+v+'</b></div>';
 const ko=K.mar[i]!=null&&K.med[i]!=null?(K.mar[i]>=K.med[i]?['Amarillo sobre la media verde: hay impulso','#f2e85a']:['La verde salió del amarillo: se perdió el impulso','#ff6b85']):['–'];
 const r=K.r[i],good=A.inv?-1:1;
 $('ch-card').innerHTML=
  '<div class="ch-top"><div><span class="ch-k">'+(A.inv?'USDT.D':A.name)+' · '+TFS.find(t=>t[0]==C.tf)[1]+'</span><span class="ch-when">'+(i==K.N-1?'Última vela':'Vela seleccionada')+' · '+fmtT(K.t[i],C.tf)+'</span></div>'+
  '<span class="phase" style="background:'+FCOL[f]+'">'+(f?f+' · '+FN[f]+(f>=2?(dir==1?' ↑':' ↓'):''):'–')+'</span></div>'+
  '<div class="ch-grid">'+
  row(A.inv?'Dominancia':'Cierre',fmtP(K.c[i],dec)+(A.inv?'%':''))+
  row('🎯 Línea',K.D[i]==1?'▲ alcista':K.D[i]==-1?'▼ bajista':'–',K.D[i]==good?'#5ee6a8':'#ff6b85')+
  row('Squeeze',m==null?'–':(m>=0?'positivo':'negativo')+(mp!=null&&Math.abs(m)>Math.abs(mp)?', ganando fuerza':', perdiendo fuerza')+(K.sqz[i]==1?' · comprimido':''),(m>=0?1:-1)==good?'#5ee6a8':'#ff6b85')+
  row('ADX',K.adx[i]==null?'–':Math.round(K.adx[i])+(K.adx[i]>=23?' · con fuerza':' · débil')+(K.adx[i]>K.adx[i-1]?' ↑':' ↓'))+
  row('Volatilidad',K.vol[i]==null?'–':Math.round(K.vol[i])+'%'+(K.vol[i]>=50?' · con energía':' · sin energía'),volCol(K.vol[i]))+
  row('Koncorde',ko[0],ko[1])+
  row('RSI',r==null?'–':Math.round(r)+(r<=20?' · sobreventa extrema 🧊':r<=30?' · sobreventa':r>=80?' · sobrecompra extrema 🔥':r>=70?' · sobrecompra':''),r==null?null:rsiCol(r))+
  '</div><p class="ch-q"><b>Qué buscar.</b> '+phaseText(f,dir,A.inv)+'</p>';
}
let drag=null;
cv.addEventListener('pointerdown',e=>{const K=get(C.a,C.tf);if(!K)return;drag={x:e.clientX,y:e.clientY,end:C.end==null?K.N-1:C.end,moved:false};});
cv.addEventListener('pointermove',e=>{if(!drag||!geo)return;const dx=e.clientX-drag.x;if(Math.abs(dx)>8&&Math.abs(dx)>Math.abs(e.clientY-drag.y)){drag.moved=true;const K=get(C.a,C.tf);C.end=Math.max(visN()+39,Math.min(K.N-1,drag.end-Math.round(dx/geo.cw)));if(C.end==K.N-1)C.end=null;draw();}});
cv.addEventListener('pointerup',e=>{if(drag&&!drag.moved&&geo){const r=cv.getBoundingClientRect();const i=geo.st+Math.floor((e.clientX-r.left)/geo.cw);C.sel=(i>geo.end||i==C.sel)?null:i;draw();}drag=null;});
cv.addEventListener('pointercancel',()=>{drag=null;});
let rt=null;window.addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(draw,120);});
function show(tab){
 const ch=tab=='chart';$('v-board').hidden=ch;$('v-chart').hidden=!ch;
 document.querySelectorAll('.tab').forEach(b=>{const on=b.dataset.tab==tab;b.classList.toggle('on',on);b.setAttribute('aria-selected',on);});
 if(ch){pills();draw();}
}
function openChart(a,tf){C.a=a;C.tf=tf;C.end=null;C.sel=null;history.replaceState(null,'','#grafico');show('chart');window.scrollTo(0,0);}
document.querySelectorAll('.tab').forEach(b=>b.addEventListener('click',()=>{history.replaceState(null,'',b.dataset.tab=='chart'?'#grafico':'#tablero');show(b.dataset.tab);window.scrollTo(0,0);}));
function renderAll(){try{renderBoard();}catch(e){console.error(e);}try{draw();}catch(e){console.error(e);}status();}
/* ---------- arranque ---------- */
(async function boot(){
 show(location.hash=='#grafico'?'chart':'board');
 const j=async u=>{const r=await fetch(u+'?v='+Math.floor(Date.now()/60000));if(!r.ok)throw 0;return r.json();};
 try{const s=await j('../data/snapshot.json');Object.keys(s.bars).forEach(k=>Object.keys(s.bars[k]).forEach(tf=>setBars(k,tf,s.bars[k][tf])));}catch(e){}
 try{UD=await j('../data/usdtd.json');buildUD();}catch(e){}
 try{FEED=await j('../data/feed.json');}catch(e){}
 renderAll();renderFeed();
 const ok=await loadREST();
 if(ok){live.src='en vivo';live.last=Date.now();}
 renderAll();openWS();pollUD();setInterval(pollUD,120000);
 setInterval(async()=>{try{FEED=await j('../data/feed.json');renderFeed();}catch(e){} try{const u=await j('../data/usdtd.json');UD=u;buildUD();schedule();}catch(e){}},30*60000);
})();
})();
