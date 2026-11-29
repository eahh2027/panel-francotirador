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
const ALLTF=[['1','1m','1m',60],['3','3m','3m',180],['5','5m','5m',300],['15','15m','15m',900],['30','30m','30m',1800],['60','1h','1h',3600],['240','4h','4h',14400],['1D','D','1d',86400],['1W','S','1w',604800]];
const TFS=ALLTF.slice(5);
const TFN={'1':'1m','3':'3m','5':'5m','15':'15m','30':'30m','60':'1h','240':'4h','1D':'Diario','1W':'Semanal'};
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
 const jobs=[];ASSETS.filter(a=>a.sym).forEach(a=>ALLTF.forEach(([tf,, bi])=>jobs.push(
  fetch(REST+'?symbol='+a.sym+'&interval='+bi+'&limit=300').then(r=>{if(!r.ok)throw 0;return r.json();})
   .then(j=>{setBars(a.key,tf,j.map(x=>[Math.round(x[0]/1000),+x[1],+x[2],+x[3],+x[4],+x[5]]));}))));
 const res=await Promise.allSettled(jobs);
 return res.every(r=>r.status=='fulfilled');
}
let ws=null,wsTry=0;
function openWS(){
 const streams=[];ASSETS.filter(a=>a.sym).forEach(a=>ALLTF.forEach(([, , bi])=>streams.push(a.sym.toLowerCase()+'@kline_'+bi)));
 try{ws=new WebSocket(WSS+streams.join('/'));}catch(e){return;}
 ws.onopen=()=>{wsTry=0;live.ok=true;live.src='en vivo';status();};
 ws.onmessage=ev=>{try{const m=JSON.parse(ev.data);const k=m.data&&m.data.k;if(!k)return;
  const a=ASSETS.find(x=>x.sym==k.s);const T=ALLTF.find(x=>x[2]==k.i);if(!a||!T)return;
  const arr=BARS[a.key]&&BARS[a.key][T[0]];if(!arr)return;
  const bar=[Math.round(k.t/1000),+k.o,+k.h,+k.l,+k.c,+k.v];const last=arr[arr.length-1];
  if(last&&last[0]==bar[0])arr[arr.length-1]=bar;else if(!last||bar[0]>last[0]){arr.push(bar);if(arr.length>300)arr.shift();}
  delete CACHE[a.key+T[0]];live.last=Date.now();if(window.CH&&CH.tick)CH.tick(a.key,+k.c);schedule();}catch(e){}};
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
function show(tab){
 const ch=tab=='chart';$('v-board').hidden=ch;$('v-chart').hidden=!ch;
 document.querySelectorAll('.tab').forEach(b=>{const on=b.dataset.tab==tab;b.classList.toggle('on',on);b.setAttribute('aria-selected',on);});
 if(ch&&window.CH)CH.shown();
}
function openChart(a,tf){if(window.CH)CH.set(a,tf);history.replaceState(null,'','#grafico');show('chart');window.scrollTo(0,0);}
document.querySelectorAll('.tab').forEach(b=>b.addEventListener('click',()=>{history.replaceState(null,'',b.dataset.tab=='chart'?'#grafico':'#tablero');show(b.dataset.tab);window.scrollTo(0,0);}));
document.addEventListener('click',e=>{const t=e.target.closest('[data-open]');if(t){e.preventDefault();openChart(t.dataset.open,t.dataset.otf||'1D');}});
window.APP={BARS,get,ASSETS,ALLTF,TFS,TFN,FCOL,FN,fmt,esc,tvURL,live,S};
function renderAll(){try{renderBoard();}catch(e){console.error(e);}try{if(window.CH)CH.refresh();}catch(e){console.error(e);}status();}
/* ---------- arranque ---------- */
(async function boot(){
 const j=async u=>{const r=await fetch(u+'?v='+Math.floor(Date.now()/60000));if(!r.ok)throw 0;return r.json();};
 try{const s=await j('data/snapshot.json');Object.keys(s.bars).forEach(k=>Object.keys(s.bars[k]).forEach(tf=>setBars(k,tf,s.bars[k][tf])));}catch(e){}
 try{UD=await j('data/usdtd.json');buildUD();}catch(e){}
 try{FEED=await j('data/feed.json');}catch(e){}
 if(window.CH)CH.init();show(location.hash=='#grafico'?'chart':'board');renderAll();renderFeed();
 const ok=await loadREST();
 if(ok){live.src='en vivo';live.last=Date.now();}
 renderAll();openWS();pollUD();setInterval(pollUD,120000);
 setInterval(async()=>{try{FEED=await j('data/feed.json');renderFeed();}catch(e){} try{const u=await j('data/usdtd.json');UD=u;buildUD();schedule();}catch(e){}},30*60000);
})();
})();
