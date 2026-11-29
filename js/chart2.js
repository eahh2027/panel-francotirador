/* Gráfico estilo TradingView (Lightweight Charts v5) + semáforo, sincronía, futuros, dibujos y alertas */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const LW=window.LightweightCharts;
const ls={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d;}catch(e){return d;}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}};
const HTF=['240','1D','1W'],LTFS=['1','3','5','15','30'];
const DEC={BTC:1,ETH:2,SOL:3,USDTD:3};
const CH=window.CH={a:'BTC',tf:'240',ltf:ls.get('fr_ltf','5'),opt:Object.assign({e21:true,e50:true,e200:false,sr:true,pat:true,blue:false,fase:true,free:false,zon:true,zal:true,ps:[1,1,1,1,1,1]},ls.get('fr_opt',{})),mode:'pan',sel:null,loadedKey:'',ready:false};
let chart=null,S={},mk=null,priceLines=[],zoneFirst=null,lastPrice={};
let VIEW=Object.assign({bs:(window.innerWidth<600?6:8),ro:12},ls.get('fr_view',{}));
let DRAW=ls.get('fr_draw',{}),ALERTS=ls.get('fr_alerts',{}),SEEN=ls.get('fr_seen',{}),firstEval=true;
/* ---------- avisos: sonido, vibración, notificación ---------- */
let actx=null;
function beep(kind){try{if(!actx)return;const seq=kind=='alert'?[880,1175,880]:kind=='exit'?[660,440]:[523,659,784];let t=actx.currentTime;seq.forEach(f=>{const o=actx.createOscillator(),g=actx.createGain();o.frequency.value=f;o.type='sine';g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.35,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+.22);o.connect(g);g.connect(actx.destination);o.start(t);o.stop(t+.24);t+=.26;});}catch(e){}}
function notify(title,body,kind){
 beep(kind);try{navigator.vibrate&&navigator.vibrate([200,100,200]);}catch(e){}
 try{if(window.Notification&&Notification.permission=='granted')new Notification(title,{body,tag:title+body});}catch(e){}
 toast(title,body,kind);
 const log=ls.get('fr_log',[]);log.unshift({t:Date.now(),title,body,kind});ls.set('fr_log',log.slice(0,30));renderLog();
}
function toast(title,body,kind){const d=document.createElement('div');d.className='toast '+(kind||'');d.innerHTML='<b>'+APP.esc(title)+'</b><span>'+APP.esc(body)+'</span>';$('toasts').appendChild(d);setTimeout(()=>d.classList.add('out'),9000);setTimeout(()=>d.remove(),9600);d.onclick=()=>d.remove();}
function enableAlerts(){
 try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();actx.resume();}catch(e){}
 try{if(window.Notification&&Notification.permission=='default')Notification.requestPermission().then(updAlertBtn);}catch(e){}
 ls.set('fr_sound',true);beep('ok');updAlertBtn();
}
function updAlertBtn(){const b=$('ch-sound');if(!b)return;const on=!!actx;b.classList.toggle('on',on);b.textContent=on?'🔔 Avisos activos':'🔕 Activar avisos';}
/* ---------- creación del gráfico ---------- */
function fmtTime(t,tf){const d=new Date(t*1000);if(tf=='1D'||tf=='1W')return d.toLocaleDateString('es',{weekday:'short',day:'numeric',month:'short',year:'2-digit'});return d.toLocaleString('es',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});}
function create(){
 const el=$('lw');
 chart=LW.createChart(el,{autoSize:true,
  layout:{background:{type:'solid',color:'#1a0f1f'},textColor:'#b9a8bf',fontFamily:'Inter,system-ui,sans-serif',fontSize:11,panes:{separatorColor:'#3a2840',separatorHoverColor:'#8f7aa8',enableResize:true}},
  grid:{vertLines:{color:'rgba(58,40,64,.45)'},horzLines:{color:'rgba(58,40,64,.45)'}},
  crosshair:{mode:LW.CrosshairMode.Normal,vertLine:{color:'#8f7aa8',labelBackgroundColor:'#3a2840'},horzLine:{color:'#8f7aa8',labelBackgroundColor:'#3a2840'}},
  rightPriceScale:{borderColor:'#3a2840',minimumWidth:64},
  timeScale:{borderColor:'#3a2840',timeVisible:true,secondsVisible:false,rightOffset:VIEW.ro,barSpacing:VIEW.bs,minBarSpacing:0.3,fixLeftEdge:false,fixRightEdge:false,rightBarStaysOnScroll:false,shiftVisibleRangeOnNewBar:true,
   tickMarkFormatter:(t,type)=>{const d=new Date(t*1000);if(type==0)return String(d.getFullYear());if(type==1)return d.toLocaleDateString('es',{month:'short'});if(type==2)return d.toLocaleDateString('es',{day:'numeric',month:'short'});return d.toLocaleTimeString('es',{hour:'2-digit',minute:'2-digit'});}},
  localization:{locale:'es-ES',timeFormatter:t=>fmtTime(t,CH.tf)},
  handleScale:{axisPressedMouseMove:{time:true,price:true},axisDoubleClickReset:{time:true,price:true},mouseWheel:true,pinch:true},
  handleScroll:{mouseWheel:false,pressedMouseMove:true,horzTouchDrag:true,vertTouchDrag:!!CH.opt.free},kineticScroll:{mouse:false,touch:true}});
 chart.timeScale().subscribeVisibleLogicalRangeChange(saveView);
 const base={lastValueVisible:false,priceLineVisible:false,crosshairMarkerVisible:false};
 /* panel 0: precio */
 S.phase=chart.addSeries(LW.HistogramSeries,Object.assign({},base,{priceScaleId:'ph',base:0}),0);
 S.phase.priceScale().applyOptions({scaleMargins:{top:0,bottom:0},visible:false});
 S.c=chart.addSeries(LW.CandlestickSeries,{upColor:'#5ee6a8',downColor:'#ff6b85',borderVisible:false,wickUpColor:'#5ee6a8',wickDownColor:'#ff6b85',priceLineColor:'#b9a8bf',priceLineStyle:LW.LineStyle.Dotted},0);
 S.e21=chart.addSeries(LW.LineSeries,Object.assign({},base,{color:'#ffc857',lineWidth:1,title:'EMA 21'}),0);
 S.e50=chart.addSeries(LW.LineSeries,Object.assign({},base,{color:'#7aa2ff',lineWidth:1,title:'EMA 50'}),0);
 S.e200=chart.addSeries(LW.LineSeries,Object.assign({},base,{color:'#f6f0f7',lineWidth:2,title:'EMA 200'}),0);
 S.lnU=chart.addSeries(LW.LineSeries,Object.assign({},base,{color:'#5ee6a8',lineWidth:3,lastValueVisible:true,title:'🎯'}),0);
 S.lnD=chart.addSeries(LW.LineSeries,Object.assign({},base,{color:'#ff6b85',lineWidth:3,lastValueVisible:true,title:'🎯'}),0);
 S.pU=chart.addSeries(LW.LineSeries,Object.assign({},base,{color:'#c9a6ff',lineWidth:2,lineStyle:LW.LineStyle.Dashed}),0);
 S.pL=chart.addSeries(LW.LineSeries,Object.assign({},base,{color:'#c9a6ff',lineWidth:2,lineStyle:LW.LineStyle.Dashed}),0);
 mk=LW.createSeriesMarkers(S.c,[]);
 S.zb=[0,1,2,3].map(()=>chart.addSeries(LW.BaselineSeries,Object.assign({},base,{baseValue:{type:'price',price:0},lineWidth:1,topLineColor:'rgba(0,0,0,0)',bottomLineColor:'rgba(0,0,0,0)',bottomFillColor1:'rgba(0,0,0,0)',bottomFillColor2:'rgba(0,0,0,0)',autoscaleInfoProvider:()=>null}),0));
 /* panel 1: volumen */
 S.vo=chart.addSeries(LW.HistogramSeries,Object.assign({},base,{priceFormat:{type:'volume'},title:'Volumen'}),1);
 /* panel 2: ADX + Squeeze */
 S.sq=chart.addSeries(LW.HistogramSeries,Object.assign({},base,{title:'Squeeze'}),2);
 S.sqd=chart.addSeries(LW.LineSeries,Object.assign({},base,{lineVisible:false,pointMarkersVisible:true,pointMarkersRadius:2}),2);
 S.adx=chart.addSeries(LW.LineSeries,Object.assign({},base,{color:'#ffffff',lineWidth:2,priceScaleId:'adx',lastValueVisible:true,title:'ADX'}),2);
 S.adx.priceScale().applyOptions({scaleMargins:{top:.08,bottom:.08}});
 S.adx.createPriceLine({price:23,color:'#6b5677',lineStyle:LW.LineStyle.Dashed,lineWidth:1,axisLabelVisible:true,title:''});
 /* panel 3: volatilidad */
 S.ex=chart.addSeries(LW.HistogramSeries,Object.assign({},base,{priceScaleId:'ex',color:'rgba(255,60,60,.28)'}),3);
 S.ex.priceScale().applyOptions({scaleMargins:{top:0,bottom:0},visible:false});
 S.en=chart.addSeries(LW.LineSeries,Object.assign({},base,{lineWidth:2,lastValueVisible:true,title:'Volatilidad %',autoscaleInfoProvider:()=>({priceRange:{minValue:0,maxValue:100}})}),3);
 S.en.createPriceLine({price:50,color:'#6b5677',lineStyle:LW.LineStyle.Dashed,lineWidth:1,axisLabelVisible:true,title:''});
 /* panel 4: Koncorde */
 S.kAz=chart.addSeries(LW.HistogramSeries,Object.assign({},base,{color:'rgba(70,130,255,.8)'}),4);
 S.kM=chart.addSeries(LW.AreaSeries,Object.assign({},base,{lineColor:'#f2e85a',topColor:'rgba(242,232,90,.95)',bottomColor:'rgba(242,232,90,.85)',lineWidth:1,title:'Koncorde'}),4);
 S.kG=chart.addSeries(LW.LineSeries,Object.assign({},base,{color:'#2fae4f',lineWidth:2,lastValueVisible:true,title:'media'}),4);
 /* panel 5: RSI */
 S.rsi=chart.addSeries(LW.LineSeries,Object.assign({},base,{lineWidth:2,lastValueVisible:true,title:'RSI',autoscaleInfoProvider:()=>({priceRange:{minValue:0,maxValue:100}})}),5);
 [[80,'#ff3df0',LW.LineStyle.Dotted],[70,'#e85ad6',LW.LineStyle.Solid],[50,'#4a3552',LW.LineStyle.Solid],[30,'#3ad6e8',LW.LineStyle.Solid],[20,'#00f0ff',LW.LineStyle.Dotted]].forEach(([p,c,st])=>S.rsi.createPriceLine({price:p,color:c,lineStyle:st,lineWidth:1,axisLabelVisible:false,title:''}));
 sizePanes();
 chart.subscribeCrosshairMove(p=>{if(p&&p.time!=null&&CH.mode=='pan'){const K=cur();if(K){const i=K.t.indexOf(p.time);if(i>=0)card(K,i);}}else if(!p||p.time==null){const K=cur();if(K)card(K,CH.sel!=null&&CH.sel<K.N?CH.sel:K.N-1);}});
 chart.subscribeClick(onClick);
 CH.ready=true;
}
function sizePanes(){try{const w=$('lw').clientWidth,B=w<600?[330,60,95,70,115,85]:[420,70,110,80,135,100],H=B.map((h,i)=>Math.round(h*((CH.opt.ps||[])[i]||1)));const tot=H.reduce((a,b)=>a+b,0)+36;$('lw').style.height=tot+'px';
 requestAnimationFrame(()=>{try{chart.resize($('lw').clientWidth,tot);const P=chart.panes();P.forEach((p,i)=>{if(!H[i])return;if(p.setStretchFactor)p.setStretchFactor(H[i]/100);else p.setHeight(H[i]);});}catch(e){}});}catch(e){}}
const PANES=['Precio','Volumen','Squeeze','Volatilidad','Koncorde','RSI'];
function allScales(){return [S.c,S.vo,S.sq,S.adx,S.en,S.kM,S.rsi].map(x=>x.priceScale());}
function applyFree(){try{chart.applyOptions({handleScroll:{vertTouchDrag:!!CH.opt.free,pressedMouseMove:true}});if(CH.opt.free)S.c.priceScale().applyOptions({autoScale:false});}catch(e){}}
function autoAll(){try{allScales().forEach(p=>p.applyOptions({autoScale:true}));}catch(e){}freed=false;autoBtn();fitRecent();}
let svT=null,applying=false;
function saveView(lr){if(applying||!lr||!chart)return;clearTimeout(svT);svT=setTimeout(()=>{try{const K=cur();if(!K)return;const bs=chart.timeScale().options().barSpacing;const n=$('lw').clientWidth/bs,ro=Math.round((lr.to-(K.N-1))*10)/10;VIEW={bs,ro:Math.max(2,Math.min(n*0.4,ro))};ls.set('fr_view',VIEW);}catch(e){}},250);}
function fitRecent(){const K=cur();if(!K||!chart)return;applying=true;setTimeout(()=>{try{const w=$('lw').clientWidth,n=Math.max(10,w/VIEW.bs),ro=Math.max(2,Math.min(n*0.4,VIEW.ro));chart.timeScale().applyOptions({barSpacing:VIEW.bs});chart.timeScale().setVisibleLogicalRange({from:K.N-1+ro-n,to:K.N-1+ro});S.c.priceScale().applyOptions({autoScale:true});autoBtn();}catch(e){}setTimeout(()=>{applying=false;},120);},60);}
const cur=()=>APP.get(CH.a,CH.tf);
/* ---------- datos al gráfico ---------- */
const FCOLA=['rgba(143,122,168,0)','rgba(122,162,255,.10)','rgba(94,230,168,.10)','rgba(255,200,87,.11)','rgba(255,107,133,.11)'];
const rsiCol=v=>v<=20?'#00f0ff':v<=30?'#3ad6e8':v>=80?'#ff3df0':v>=70?'#e85ad6':'#c9a6ff';
const volCol=x=>{const s=[[0,[70,110,255]],[25,[60,210,240]],[50,[90,220,120]],[65,[240,220,70]],[80,[255,150,60]],[100,[255,60,60]]];if(x==null)return '#5a4a60';for(let i=1;i<s.length;i++)if(x<=s[i][0]){const a=s[i-1],b=s[i],k=(x-a[0])/(b[0]-a[0]);return 'rgb('+a[1].map((c,j)=>Math.round(c+(b[1][j]-c)*k)).join(',')+')';}return 'rgb(255,60,60)';};
function series(K,arr,f){const out=[];K.t.forEach((t,i)=>{const v=arr[i];if(v==null||!isFinite(v))return;out.push(Object.assign({time:t,value:v},f?f(v,i):{}));});return out;}
function render(){try{render0();}catch(e){console.error('render',e);}}
function render0(){
 if(!CH.ready)return;
 const A=APP.ASSETS.find(x=>x.key==CH.a);const K=cur();
 if(!K){$('ch-card').innerHTML='<p class="foot">Cargando velas de '+APP.TFN[CH.tf]+'…</p>';return;}
 const key=CH.a+CH.tf,first=CH.loadedKey!=key;
 if(first){const d=DEC[CH.a];S.c.applyOptions({priceFormat:{type:'price',precision:d,minMove:1/Math.pow(10,d)}});[S.e21,S.e50,S.e200,S.lnU,S.lnD,S.pU,S.pL].forEach(s=>s.applyOptions({priceFormat:{type:'price',precision:d,minMove:1/Math.pow(10,d)}}));}
 const inv=!!A.inv,UP=inv?'#ff6b85':'#5ee6a8',DN=inv?'#5ee6a8':'#ff6b85';
 let atEdge=false;try{const lr=chart.timeScale().getVisibleLogicalRange();atEdge=!first&&lr&&lr.to>=(S.c.data().length-2);}catch(_){}
 S.c.setData(K.t.map((t,i)=>({time:t,open:K.o[i],high:K.h[i],low:K.l[i],close:K.c[i]})));
 S.phase.setData(CH.opt.fase?K.t.map((t,i)=>({time:t,value:1,color:FCOLA[K.F[i]||0]})):[]);
 S.e21.setData(CH.opt.e21?series(K,K.e21):[]);S.e50.setData(CH.opt.e50?series(K,K.e50):[]);S.e200.setData(CH.opt.e200?series(K,K.e200):[]);
 S.lnU.setData(K.t.map((t,i)=>K.LN[i]==null||!K.D[i]||!isFinite(K.LN[i])?null:{time:t,value:K.LN[i],color:(i>0&&K.D[i]!=K.D[i-1])?'rgba(0,0,0,0)':(K.D[i]==1?UP:DN)}).filter(Boolean));
 S.lnD.setData([]);S.lnU.applyOptions({color:K.D[K.N-1]==1?UP:DN});
 S.vo.setData(K.t.map((t,i)=>({time:t,value:K.v[i]||0,color:K.hv[i]?'#ffc857':(K.c[i]>=K.o[i]?'rgba(94,230,168,.45)':'rgba(255,107,133,.45)')})));
 S.sq.setData(series(K,K.mom,(m,i)=>{const p=K.mom[i-1]??m;return {color:m>=0?(m>p?'#39e639':'#1f8a44'):(m<p?'#ff3b3b':'#8f2a2a')};}));
 S.sqd.setData(K.t.map((t,i)=>({time:t,value:0,color:K.sqz[i]==1?'#0b0b0b':K.sqz[i]==-1?'#6f7cff':'#8f7aa8'})));
 S.adx.setData(series(K,K.adx));
 S.ex.setData(K.t.map((t,i)=>K.vol[i]!=null&&K.vol[i]>=99?{time:t,value:1}:null).filter(Boolean));
 S.en.setData(series(K,K.vol,v=>({color:volCol(v)})));
 S.kM.setData(series(K,K.mar));S.kG.setData(series(K,K.med));
 S.kAz.setData(CH.opt.blue&&!inv?series(K,K.azul,v=>({color:v>=0?'rgba(70,130,255,.85)':'rgba(70,130,255,.4)'})):[]);
 S.rsi.setData(series(K,K.r,v=>({color:rsiCol(v)})));
 /* patrón */
 const pt=CH.opt.pat?FR.pattern(K):null;
 if(pt){S.pU.setData([{time:K.t[pt.upper[0][0]],value:pt.upper[0][1]},{time:K.t[pt.upper[1][0]],value:pt.upper[1][1]}]);S.pL.setData([{time:K.t[pt.lower[0][0]],value:pt.lower[0][1]},{time:K.t[pt.lower[1][0]],value:pt.lower[1][1]}]);S.pU.applyOptions({title:pt.name,lastValueVisible:true});S.pL.applyOptions({lastValueVisible:true});}
 else{S.pU.setData([]);S.pL.setData([]);}
 /* marcas */
 const M=[];
 for(let i=1;i<K.N;i++){if(K.D[i]&&K.D[i-1]&&K.D[i]!=K.D[i-1]){const u=K.D[i]==1;M.push({time:K.t[i],position:u?'belowBar':'aboveBar',color:u?UP:DN,shape:u?'arrowUp':'arrowDown',text:''});}}
 K.div.forEach(([i,s,p])=>M.push({time:K.t[p],position:s==1?'belowBar':'aboveBar',color:s==1?'#3ad6e8':'#e85ad6',shape:'circle',text:s==1?'D↑':'D↓'}));
 if(!inv)K.shark.forEach(([i,s])=>M.push({time:K.t[i],position:s==1?'belowBar':'aboveBar',color:'#ffc857',shape:'circle',text:'🦈'}));
 if(HTF.includes(CH.tf)){FR.syncEvents(K).ev.forEach(e=>M.push(e.type=='start'?{time:K.t[e.i],position:e.dir==1?'belowBar':'aboveBar',color:e.dir==1?'#5ee6a8':'#ff6b85',shape:e.dir==1?'arrowUp':'arrowDown',text:'⚡'}:{time:K.t[e.i],position:e.dir==1?'aboveBar':'belowBar',color:'#ffc857',shape:'square',text:'🚪'}));}
 M.sort((a,b)=>a.time-b.time);mk.setMarkers(M);
 /* líneas de precio: soportes/resistencias, dibujos y alertas */
 priceLines.forEach(p=>{try{S.c.removePriceLine(p);}catch(e){}});priceLines=[];
 const add=o=>priceLines.push(S.c.createPriceLine(Object.assign({lineWidth:1,axisLabelVisible:true,lineStyle:LW.LineStyle.Solid},o)));
 if(CH.opt.sr){FR.levels(K).forEach(g=>{const col=g.type=='R'?'rgba(255,107,133,.75)':'rgba(94,230,168,.75)';add({price:g.hi,color:col,lineStyle:LW.LineStyle.Dashed,title:(g.type=='R'?'R ':'S ')+'×'+g.n,axisLabelVisible:false});add({price:g.lo,color:col,lineStyle:LW.LineStyle.Dashed,title:'',axisLabelVisible:false});});}
 drawZones(K,add,A);
 (DRAW[CH.a]||[]).forEach(d=>{if(d.t=='line')add({price:d.p,color:'#ffc857',lineWidth:2,title:'Mi línea'});else{add({price:d.a,color:'#c9a6ff',lineWidth:2,title:'Mi zona'});add({price:d.b,color:'#c9a6ff',lineWidth:2,title:''});}});
 (ALERTS[CH.a]||[]).forEach(a=>add({price:a.p,color:'#00f0ff',lineWidth:1,lineStyle:LW.LineStyle.LargeDashed,title:'🔔 '+(a.dir==1?'cruza arriba':'cruza abajo')}));
 if(first){CH.loadedKey=key;fitRecent();}else if(atEdge){try{const lr=chart.timeScale().getVisibleLogicalRange();if(lr&&lr.to<K.N-1)chart.timeScale().scrollToRealTime();}catch(_){}}
 card(K,CH.sel!=null&&CH.sel<K.N?CH.sel:K.N-1);
 semaforo();signal();futuresRow();listPanel();
}
/* ---------- zonas de entrada proyectadas ---------- */
function biasFor(a){const r=['1D','240'].map(h=>{const K=APP.get(a,h);return K?FR.syncEvents(K).active:0;}).find(x=>x);if(r)return r;const D=APP.get(a,'1D');return D?D.D[D.N-1]:0;}
function drawZones(K,add,A){
 S.zb.forEach(z=>z.setData([]));CH.zones=null;$('ch-zones').innerHTML='';
 if(!CH.opt.zon||A.inv)return;
 const Z=FR.zones(K,biasFor(CH.a));CH.zones=Z;const d=DEC[CH.a];
 const fp=v=>v.toLocaleString('es',{minimumFractionDigits:Math.min(d,2),maximumFractionDigits:Math.min(d,2)});
 const from=K.t[Math.max(0,K.N-40)];let bi=0;
 const all=Z.L.concat(Z.S);
 all.forEach(z=>{const L=z.side==1,col=L?'94,230,168':'255,107,133',a=z.fav===false?.10:.20;
  const bs=S.zb[bi++];if(bs){bs.applyOptions({baseValue:{type:'price',price:z.lo},topFillColor1:'rgba('+col+','+a+')',topFillColor2:'rgba('+col+','+a+')'});bs.setData(K.t.filter(t=>t>=from).map(t=>({time:t,value:z.hi})));}
  add({price:L?z.hi:z.lo,color:'rgba('+col+',.95)',lineWidth:1,lineStyle:LW.LineStyle.Solid,title:(L?'🟢 Compra ':'🔴 Venta ')+z.n+' · R:R '+z.rr.toFixed(1)+(z.fav===false?' · contra':'')});
  add({price:L?z.lo:z.hi,color:'rgba('+col+',.6)',lineWidth:1,lineStyle:LW.LineStyle.Solid,title:'',axisLabelVisible:false});
  add({price:z.stop,color:'rgba(255,200,87,.8)',lineWidth:1,lineStyle:LW.LineStyle.Dotted,title:'stop '+(L?'C':'V')+z.n,axisLabelVisible:false});
  if(z.n==1)z.t.slice(0,1).forEach(t=>add({price:t,color:'rgba('+col+',.7)',lineWidth:1,lineStyle:LW.LineStyle.LargeDashed,title:'objetivo '+(L?'C':'V')+'1',axisLabelVisible:false}));
 });
 const ltf=APP.TFN[CH.ltf],row=z=>{const L=z.side==1;return '<div class="zn '+(L?'l':'s')+(z.fav===false?' contra':'')+'"><b>'+(L?'🟢 Compra (largo) ':'🔴 Venta (corto) ')+z.n+': '+fp(z.lo)+' – '+fp(z.hi)+(Z.c>=z.lo&&Z.c<=z.hi?' · ⚠️ EL PRECIO ESTÁ DENTRO':'')+'</b><span>'+(z.rr<1.2?'R:R bajo: mejor esperar la siguiente zona o tomar ganancia rápida. ':'')+(z.fav===true?'A favor de la tendencia mayor. ':z.fav===false?'Contra la tendencia mayor: solo operación corta y con menos tamaño. ':'')+'Si el precio llega a esta zona, espera que la 🎯 de '+ltf+' se ponga '+(L?'verde':'roja')+' y entra en '+(L?'largo':'corto')+'. Stop '+fp(z.stop)+' · objetivo'+(z.t.length>1?'s ':' ')+z.t.map(fp).join(' y ')+' · R:R '+z.rr.toFixed(1)+'</span><small>Por qué: '+APP.esc(z.why.join(', '))+'</small></div>';};
 $('ch-zones').innerHTML=(all.length?'<h3>Zonas de entrada en '+APP.TFN[CH.tf]+'</h3>'+Z.S.slice().reverse().map(row).join('')+'<div class="zn now">Precio actual: <b>'+fp(Z.c)+'</b></div>'+Z.L.map(row).join(''):'<p class="foot">Sin zonas con suficiente confluencia cerca del precio en '+APP.TFN[CH.tf]+'.</p>');
}
function checkZones(k,price){
 if(!CH.opt.zal||k!=CH.a||!CH.zones)return;
 CH.zones.L.concat(CH.zones.S).forEach(z=>{if(price>=z.lo&&price<=z.hi){const id='Z|'+k+'|'+CH.tf+'|'+z.side+'|'+Math.round(z.lo);if(!SEEN[id]){SEEN[id]=Date.now();ls.set('fr_seen',SEEN);
  notify((z.side==1?'🟢 ':'🔴 ')+k+' llegó a la zona de '+(z.side==1?'compra ':'venta ')+z.n+' ('+APP.TFN[CH.tf]+')','Espera la confirmación de la 🎯 en '+APP.TFN[CH.ltf]+'. Stop '+z.stop.toLocaleString('es',{maximumFractionDigits:2}),'alert');}}});
}
/* ---------- zoom de velas ---------- */
function zoom(f){try{const ts=chart.timeScale();const bs=Math.max(0.3,Math.min(80,ts.options().barSpacing*f));ts.applyOptions({barSpacing:bs});}catch(e){}}
/* ---------- leyenda dentro del gráfico (como TradingView) ---------- */
function legend(K,i){
 const el=$('ch-lgd');if(!el)return;const A=APP.ASSETS.find(x=>x.key==CH.a),d=DEC[CH.a],good=A.inv?-1:1;
 const fp=v=>v==null?'–':v.toLocaleString('es',{minimumFractionDigits:Math.min(d,2),maximumFractionDigits:d});
 const ch=i>0?100*(K.c[i]-K.c[i-1])/K.c[i-1]:0,up=K.c[i]>=K.o[i],col=up?'#5ee6a8':'#ff6b85';
 const vv=K.v[i]||0,vs=vv>=1e6?(vv/1e6).toFixed(2)+'M':vv>=1e3?(vv/1e3).toFixed(1)+'K':vv.toFixed(0);
 const f=K.F[i],r=K.r[i];
 el.innerHTML='<div><b>'+(A.inv?'USDT.D':A.key)+' · '+APP.TFN[CH.tf]+'</b>'+(i==K.N-1?' <span class="lv">● en vivo</span>':' <span class="lt">'+fmtTime(K.t[i],CH.tf)+'</span>')+'</div>'+
  '<div>A <i style="color:'+col+'">'+fp(K.o[i])+'</i> M <i style="color:'+col+'">'+fp(K.h[i])+'</i> m <i style="color:'+col+'">'+fp(K.l[i])+'</i> C <i style="color:'+col+'">'+fp(K.c[i])+'</i> <i style="color:'+col+'">'+(ch>=0?'+':'')+ch.toFixed(2)+'%</i> · Vol <i'+(K.hv[i]?' style="color:#ffc857"':'')+'>'+vs+'</i></div>'+
  '<div>🎯 <i style="color:'+(K.D[i]==good?'#5ee6a8':'#ff6b85')+'">'+(K.D[i]==1?'▲':K.D[i]==-1?'▼':'')+' '+fp(K.LN[i])+'</i> · RSI <i style="color:'+(r==null?'inherit':rsiCol(r))+'">'+(r==null?'–':Math.round(r))+'</i> · ADX <i>'+(K.adx[i]==null?'–':Math.round(K.adx[i]))+'</i> · Volat. <i style="color:'+volCol(K.vol[i])+'">'+(K.vol[i]==null?'–':Math.round(K.vol[i])+'%')+'</i> · <i style="color:'+APP.FCOL[f]+'">F'+f+' '+(APP.FN[f]||'')+'</i></div>';
}
/* ---------- arrastre vertical directo (como TradingView) ---------- */
let freed=false;
function paneScale(i){return [S.c,S.vo,S.sq,S.en,S.kM,S.rsi][i];}
function hookDrag(){
 const el=$('lw');
 el.addEventListener('pointerdown',e=>{
  if(e.pointerType!='mouse'&&!CH.opt.free)return;
  if(CH.mode!='pan')return;
  const r=el.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
  let axisW=64;try{axisW=S.c.priceScale().width();}catch(_){}
  if(x>r.width-axisW)return;
  let acc=0,idx=-1;try{chart.panes().forEach((p,i)=>{const h=p.getHeight();if(idx<0&&y<acc+h)idx=i;acc+=h+1;});}catch(_){}
  if(idx<0)return;const sc=paneScale(idx);if(!sc)return;
  try{if(sc.priceScale().options().autoScale){sc.priceScale().applyOptions({autoScale:false});freed=true;autoBtn();}}catch(_){}
 },{capture:true});
}
function autoBtn(){const b=$('ch-autobtn');if(!b)return;let anyOff=false;try{anyOff=[S.c,S.vo,S.sq,S.en,S.kM,S.rsi].some(x=>!x.priceScale().options().autoScale);}catch(_){}b.classList.toggle('off',anyOff);b.title=anyOff?'Escala manual: toca para volver al ajuste automático':'Ajuste automático activo';}
/* ---------- tarjeta de lectura ---------- */
function phaseText(f,dir,inv){
 const lado=dir==1?'alcista':'bajista';
 if(inv){if(f==1)return 'USDT.D comprimida: se prepara un movimiento fuerte en cripto.';if(f==2)return 'USDT.D en ignición '+lado+': '+(dir==1?'presión bajista en cripto.':'viento a favor de largos.');if(f==3)return 'USDT.D en tendencia plena '+lado+'.';if(f==4)return 'USDT.D en agotamiento: posible '+(dir==1?'suelo':'techo')+' en cripto.';return '';}
 if(f==1)return 'Compresión: el mercado carga energía. Marca niveles y espera la ignición.';
 if(f==2)return 'Ignición '+lado+': zona de entrada '+(dir==1?'en largo':'en corto')+', con stop al otro lado de la 🎯 línea.';
 if(f==3)return 'Tendencia plena '+lado+': mantén y protege ganancias; tarde para entrar.';
 if(f==4)return 'Agotamiento del movimiento '+lado+': toma ganancias y espera '+(dir==1?'corrección':'rebote')+'.';
 return '';
}
function card(K,i){
 legend(K,i);
 const A=APP.ASSETS.find(x=>x.key==CH.a),f=K.F[i],dir=K.FD[i]||K.D[i]||1,good=A.inv?-1:1,d=DEC[CH.a];
 const fp=v=>v==null?'–':v.toLocaleString('es',{minimumFractionDigits:d>2&&v>100?0:Math.min(d,2),maximumFractionDigits:d});
 const r=K.r[i],m=K.mom[i],mp=K.mom[i-1];
 const row=(k,v,c)=>'<div class="cr"><span>'+k+'</span><b'+(c?' style="color:'+c+'"':'')+'>'+v+'</b></div>';
 $('ch-card').innerHTML='<div class="ch-top"><div><span class="ch-k">'+(A.inv?'USDT.D':A.name)+' · '+APP.TFN[CH.tf]+'</span><span class="ch-when">'+(i==K.N-1?'Vela actual':'Vela')+' · '+fmtTime(K.t[i],CH.tf)+'</span></div><span class="phase" style="background:'+APP.FCOL[f]+'">'+(f?f+' · '+APP.FN[f]+(f>=2?(dir==1?' ↑':' ↓'):''):'–')+'</span></div>'+
  '<div class="ch-grid">'+row('Cierre',fp(K.c[i])+(A.inv?'%':''))+row('🎯 Línea',K.D[i]==1?'▲ '+fp(K.LN[i]):K.D[i]==-1?'▼ '+fp(K.LN[i]):'–',K.D[i]==good?'#5ee6a8':'#ff6b85')+
  row('Squeeze',m==null?'–':(m>=0?'positivo':'negativo')+(mp!=null&&Math.abs(m)>Math.abs(mp)?', ganando fuerza':', perdiendo fuerza')+(K.sqz[i]==1?' · comprimido':''),(m>=0?1:-1)==good?'#5ee6a8':'#ff6b85')+
  row('ADX',K.adx[i]==null?'–':Math.round(K.adx[i])+(K.adx[i]>=23?' · con fuerza':' · débil'))+
  row('Volatilidad',K.vol[i]==null?'–':Math.round(K.vol[i])+'%'+(K.vol[i]>=50?' · con energía':' · sin energía'),volCol(K.vol[i]))+
  row('Koncorde',K.mar[i]==null?'–':(K.mar[i]>=K.med[i]?'amarillo sobre la verde':'la verde salió del amarillo'),K.mar[i]>=K.med[i]?'#f2e85a':'#ff6b85')+
  row('RSI',r==null?'–':Math.round(r)+(r<=20?' 🧊':r>=80?' 🔥':''),r==null?null:rsiCol(r))+
  row('Volumen',K.hv[i]?'alto (más del doble del promedio)':'normal',K.hv[i]?'#ffc857':null)+
  '</div><p class="ch-q"><b>Fase.</b> '+phaseText(f,dir,A.inv)+'</p>';
}
/* ---------- semáforo de todas las temporalidades ---------- */
function semaforo(){
 const A=APP.ASSETS.find(x=>x.key==CH.a),good=A.inv?-1:1;
 const dot=(v,lbl)=>'<i class="sd '+(v==good?'g':v==-good?'r':'n')+'" title="'+lbl+'"></i>';
 let h='<div class="sm-h"><span>TF</span><span title="🎯 línea">🎯</span><span title="Squeeze">Sq</span><span title="ADX / DI">ADX</span><span title="RSI">RSI</span><span title="Koncorde">Ko</span><span title="Energía">⚡</span><span>Fase</span><span>Sync</span></div>';
 APP.ALLTF.forEach(([tf,n])=>{const K=APP.get(CH.a,tf);if(!K){if(!A.inv)h+='<div class="sm-r dim"><b>'+n+'</b><span class="sm-msg">cargando…</span></div>';return;}
  const s=FR.syncAt(K,K.N-1);if(!s)return;const f=K.F[K.N-1];
  const sy=s.n==5&&s.dir?(s.perfect?'⚡⚡':'⚡'):s.n+'/5';
  h+='<button type="button" class="sm-r'+(tf==CH.tf?' on':'')+(s.perfect?(s.dir==good?' pg':' pr'):'')+'" data-tf2="'+tf+'"><b>'+n+'</b>'+dot(s.it.line,'línea')+dot(s.it.sq,'squeeze')+dot(s.it.adx,'adx')+dot(s.it.rsi,'rsi')+dot(s.it.ko,'koncorde')+'<i class="sd '+(s.it.en?'y':'n')+'" title="energía"></i><span class="sm-f" style="color:'+APP.FCOL[f]+'">F'+f+'</span><span class="sm-s">'+sy+'</span></button>';});
 $('ch-sem').innerHTML=h;
}
/* ---------- señal de sincronía + entrada en temporalidad chica ---------- */
function evalSignal(a,htf,ltf){
 const K=APP.get(a,htf);if(!K)return null;const E=FR.syncEvents(K);const last=E.ev[E.ev.length-1];
 const res={htf,act:E.active,state:'none',K};
 if(E.active){res.state='sync';res.since=K.N-1-E.since;res.t=K.t[E.since];
  const L=APP.get(a,ltf);if(L){for(let i=L.N-1;i>=Math.max(1,L.N-3);i--){if(L.D[i]==E.active&&L.D[i-1]==-E.active){res.state='entry';res.entryT=L.t[i];res.stop=L.LN[i];break;}}}}
 else if(last&&last.type=='exit'&&K.N-1-last.i<=2){res.state='exit';res.why=last.why;res.dir=last.dir;res.t=K.t[last.i];}
 return res;
}
function signal(){
 const A=APP.ASSETS.find(x=>x.key==CH.a);
 if(A.inv){$('ch-sig').innerHTML='<div class="sig none"><b>La USDT.D es un filtro</b><span>Las señales de entrada se calculan en BTC, ETH y SOL.</span></div>';return;}
 const d=DEC[CH.a],fp=v=>v==null?'–':v.toLocaleString('es',{maximumFractionDigits:d});
 const rows=HTF.map(h=>evalSignal(CH.a,h,CH.ltf)).filter(Boolean);
 const ltfN=APP.TFN[CH.ltf];
 const html=rows.map(r=>{const n=APP.TFN[r.htf],lado=r.act==1?'ALCISTA':'BAJISTA';
  if(r.state=='entry')return '<div class="sig entry '+(r.act==1?'l':'s')+'"><b>🎯 ENTRADA '+(r.act==1?'LARGO':'CORTO')+' en '+ltfN+' a favor del '+n+'</b><span>Sincronía '+lado.toLowerCase()+' activa en '+n+' · stop al otro lado de la 🎯 línea de '+ltfN+': '+fp(r.stop)+'</span></div>';
  if(r.state=='sync')return '<div class="sig sync '+(r.act==1?'l':'s')+'"><b>⚡ Sincronía '+lado.toLowerCase()+' en '+n+'</b><span>Los 6 indicadores alineados hace '+r.since+(r.since==1?' vela':' velas')+'. Busca la 🎯 entrada en '+ltfN+' (cambio de la línea a '+(r.act==1?'verde':'roja')+').</span></div>';
  if(r.state=='exit')return '<div class="sig exit"><b>🚪 SALIDA en '+n+'</b><span>La sincronía '+(r.dir==1?'alcista':'bajista')+' terminó: '+r.why+'. Protege o cierra posiciones '+(r.dir==1?'largas':'cortas')+'.</span></div>';
  const s=FR.syncAt(r.K,r.K.N-1);return '<div class="sig none"><b>'+n+': sin sincronía</b><span>'+(s?s.n+' de 5 alineados'+(s.dir?' hacia '+(s.dir==1?'arriba':'abajo'):'')+(s.it.en?'':' · sin energía'):'–')+'. Paciencia.</span></div>';}).join('');
 $('ch-sig').innerHTML=html;
}
/* revisa señales de los 3 mercados y avisa una sola vez por evento */
function scanSignals(){
 const fresh={};
 APP.ASSETS.filter(a=>!a.inv).forEach(a=>HTF.forEach(h=>{const r=evalSignal(a.key,h,CH.ltf);if(!r||r.state=='none')return;
  const id=a.key+'|'+h+'|'+r.state+'|'+(r.state=='entry'?r.entryT:r.t);fresh[id]=1;
  if(!SEEN[id]){SEEN[id]=Date.now();if(!firstEval&&ls.get('fr_sig',true)){const n=APP.TFN[h],lado=r.act==1||r.dir==1?'alcista':'bajista';
   if(r.state=='entry')notify('🎯 '+a.key+': entrada '+(r.act==1?'larga':'corta')+' en '+APP.TFN[CH.ltf],'A favor de la sincronía '+lado+' del '+n,'ok');
   else if(r.state=='sync')notify('⚡ '+a.key+': sincronía '+lado+' en '+n,'Busca la entrada en '+APP.TFN[CH.ltf],'ok');
   else notify('🚪 '+a.key+': salida en '+n,r.why,'exit');}}}));
 Object.keys(SEEN).forEach(k=>{if(Date.now()-SEEN[k]>14*864e5)delete SEEN[k];});ls.set('fr_seen',SEEN);firstEval=false;
}
/* ---------- alertas de precio ---------- */
function checkAlerts(k,price){
 const prev=lastPrice[k];lastPrice[k]=price;const L=ALERTS[k];if(!L||!L.length||prev==null)return;let ch=false;
 ALERTS[k]=L.filter(a=>{const hit=a.dir==1?(prev<a.p&&price>=a.p):(prev>a.p&&price<=a.p);if(hit){ch=true;notify('🔔 '+k+' cruzó '+a.p.toLocaleString('es'),'Precio actual '+price.toLocaleString('es')+(a.note?' · '+a.note:''),'alert');}return !hit;});
 if(ch){ls.set('fr_alerts',ALERTS);if(k==CH.a)render();}
}
function addAlert(p){const K=APP.get(CH.a,'1')||cur();if(!K)return;const c=K.c[K.N-1];const dir=p>c?1:-1;(ALERTS[CH.a]=ALERTS[CH.a]||[]).push({p:+p.toFixed(DEC[CH.a]),dir});ls.set('fr_alerts',ALERTS);if(!actx)enableAlerts();toast('🔔 Alerta creada',CH.a+' '+(dir==1?'sube a ':'baja a ')+p.toLocaleString('es',{maximumFractionDigits:DEC[CH.a]}),'ok');render();}
/* ---------- clics en el gráfico: dibujar, alertas, borrar, seleccionar ---------- */
function onClick(p){
 if(!p||!p.point)return;const K=cur();if(!K)return;
 const H0=(chart.panes()[0]&&chart.panes()[0].getHeight())||300;
 if(CH.mode!='pan'&&p.point.y>H0){toast('Toca el panel del precio','Las líneas y alertas se dibujan sobre las velas.','');return;}
 const price=S.c.coordinateToPrice(p.point.y);
 if(CH.mode=='pan'){if(p.time!=null){const i=K.t.indexOf(p.time);CH.sel=(i==CH.sel||i<0)?null:i;card(K,CH.sel==null?K.N-1:CH.sel);}return;}
 if(price==null)return;
 const L=DRAW[CH.a]=DRAW[CH.a]||[];
 if(CH.mode=='line'){L.push({t:'line',p:price});}
 else if(CH.mode=='zone'){if(zoneFirst==null){zoneFirst=price;toast('Primer borde marcado','Toca el otro borde de la zona.','');return;}L.push({t:'zone',a:Math.max(zoneFirst,price),b:Math.min(zoneFirst,price)});zoneFirst=null;}
 else if(CH.mode=='alert'){addAlert(price);return;}
 else if(CH.mode=='erase'){const tol=Math.abs(K.h[K.N-1]-K.l[K.N-1])*2+price*0.002;let best=null,bd=1e18;
  L.forEach((d,j)=>{const dd=d.t=='line'?Math.abs(d.p-price):Math.min(Math.abs(d.a-price),Math.abs(d.b-price),(price<=d.a&&price>=d.b)?0:1e18);if(dd<bd){bd=dd;best=['d',j];}});
  (ALERTS[CH.a]||[]).forEach((a,j)=>{const dd=Math.abs(a.p-price);if(dd<bd){bd=dd;best=['a',j];}});
  if(best&&bd<=tol){if(best[0]=='d')L.splice(best[1],1);else{ALERTS[CH.a].splice(best[1],1);ls.set('fr_alerts',ALERTS);}}else{toast('Nada cerca','Toca justo sobre la línea que quieres borrar.','');return;}}
 ls.set('fr_draw',DRAW);render();
}
/* ---------- lista de alertas y dibujos ---------- */
function listPanel(){
 const d=DEC[CH.a],fp=v=>v.toLocaleString('es',{maximumFractionDigits:d});
 const al=(ALERTS[CH.a]||[]).map((a,j)=>'<li><span>🔔 '+(a.dir==1?'Sube a ':'Baja a ')+fp(a.p)+'</span><button type="button" class="x" data-del="a'+j+'" aria-label="Borrar alerta">✕</button></li>').join('');
 const dr=(DRAW[CH.a]||[]).map((x,j)=>'<li><span>'+(x.t=='line'?'— Línea '+fp(x.p):'▭ Zona '+fp(x.b)+' a '+fp(x.a))+'</span><button type="button" class="x" data-del="d'+j+'" aria-label="Borrar dibujo">✕</button></li>').join('');
 $('ch-list').innerHTML=(al||dr)?'<ul>'+al+dr+'</ul>':'<p class="foot" style="margin:0">Sin alertas ni dibujos en '+CH.a+'. Usa 🔔 Alerta, — Línea o ▭ Zona y toca el precio en el gráfico, o escribe un precio abajo.</p>';
}
function renderLog(){const L=ls.get('fr_log',[]);$('ch-log').innerHTML=L.length?L.slice(0,8).map(x=>'<li><time>'+new Date(x.t).toLocaleString('es',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+'</time><b>'+APP.esc(x.title)+'</b><span>'+APP.esc(x.body)+'</span></li>').join(''):'<li class="foot">Aún no hay avisos.</li>';}
/* ---------- futuros de Binance ---------- */
let futT=0,FUT={};
async function loadFut(){
 const A=APP.ASSETS.find(x=>x.key==CH.a);if(!A||!A.sym)return;const s=A.sym;
 const j=u=>fetch(u).then(r=>{if(!r.ok)throw 0;return r.json();});
 try{const [pi,oi,ls1]=await Promise.all([j('https://fapi.binance.com/fapi/v1/premiumIndex?symbol='+s),j('https://fapi.binance.com/futures/data/openInterestHist?symbol='+s+'&period=1h&limit=25'),j('https://fapi.binance.com/futures/data/globalLongShortAccountRatio?symbol='+s+'&period=1h&limit=1')]);
  FUT[CH.a]={fr:+pi.lastFundingRate*100,next:+pi.nextFundingTime,oi:+oi[oi.length-1].sumOpenInterestValue,oiCh:100*(oi[oi.length-1].sumOpenInterestValue/oi[0].sumOpenInterestValue-1),lsr:+ls1[0].longShortRatio,lp:+ls1[0].longAccount*100,t:Date.now()};
 }catch(e){FUT[CH.a]={err:true};}
 futuresRow();
}
function futuresRow(){
 const A=APP.ASSETS.find(x=>x.key==CH.a),el=$('ch-fut');if(A.inv){el.innerHTML='';return;}
 const f=FUT[CH.a];if(!f){el.innerHTML='<p class="foot">Cargando datos de futuros…</p>';return;}
 if(f.err){el.innerHTML='<p class="foot">No se pudieron leer los datos de futuros de Binance. Se reintenta en un minuto.</p>';return;}
 const big=v=>v>=1e9?(v/1e9).toFixed(2)+' mil M':(v/1e6).toFixed(0)+' M';
 const fr=f.fr,read=fr>=0.03?'Muchos largos pagando: riesgo de barrida hacia abajo.':fr<=-0.01?'Los cortos pagan: posible apretón alcista (short squeeze).':'Funding neutral.';
 const oiR=f.oiCh>3?'Entra dinero nuevo: el movimiento tiene combustible.':f.oiCh<-3?'Salen posiciones: cierres o liquidaciones.':'Interés abierto estable.';
 const lsR=f.lp>=60?'La mayoría de cuentas está en largo: cuidado con trampas.':f.lp<=40?'La mayoría está en corto: combustible para subir.':'Posicionamiento equilibrado.';
 const nx=new Date(f.next).toLocaleTimeString('es',{hour:'numeric',minute:'2-digit'});
 el.innerHTML='<div class="fut"><div><span>Funding</span><b style="color:'+(fr>=0.03?'#ff6b85':fr<=-0.01?'#5ee6a8':'inherit')+'">'+fr.toFixed(4)+'%</b><small>próximo cobro '+nx+'</small></div><div><span>Interés abierto</span><b>$'+big(f.oi)+'</b><small>'+(f.oiCh>=0?'+':'')+f.oiCh.toFixed(1)+'% en 24h</small></div><div><span>Cuentas en largo</span><b>'+f.lp.toFixed(0)+'%</b><small>largos/cortos '+f.lsr.toFixed(2)+'</small></div></div><p class="fut-r">'+read+' '+oiR+' '+lsR+'</p>';
}
/* ---------- controles ---------- */
function controls(){
 const A=APP.ASSETS.find(x=>x.key==CH.a);
 $('ch-as').innerHTML=APP.ASSETS.map(a=>'<button type="button" class="pill'+(a.key==CH.a?' on':'')+'" data-a2="'+a.key+'">'+(a.inv?'USDT.D':a.name)+'</button>').join('');
 $('ch-tf').innerHTML=APP.ALLTF.map(([k,n])=>{const dis=A.inv&&!['60','240','1D','1W'].includes(k);return '<button type="button" class="pill tfp'+(k==CH.tf?' on':'')+'" data-tf2="'+k+'"'+(dis?' disabled':'')+'>'+n+'</button>';}).join('');
 $('ch-tfside').innerHTML='<span class="tfs-k">'+(A.inv?'USDT.D':A.key)+'</span>'+APP.ALLTF.map(([k,n])=>{const dis=A.inv&&!['60','240','1D','1W'].includes(k);return '<button type="button" class="tfb'+(k==CH.tf?' on':'')+'" data-tf2="'+k+'"'+(dis?' disabled':'')+' aria-pressed="'+(k==CH.tf)+'">'+n+'</button>';}).join('');
 const tg=(k,n)=>'<button type="button" class="pill sm'+(CH.opt[k]?' on':'')+'" data-opt="'+k+'">'+n+'</button>';
 $('ch-opt').innerHTML=tg('e21','EMA 21')+tg('e50','EMA 50')+tg('e200','EMA 200')+tg('zon','Zonas de entrada')+tg('zal','Aviso al llegar a zona')+tg('sr','Soportes y resistencias')+tg('pat','Patrones')+tg('fase','Fondo de fases')+tg('blue','Manos grandes');
 const md=(k,n)=>'<button type="button" class="pill tool'+(CH.mode==k?' on':'')+'" data-mode="'+k+'">'+n+'</button>';
 $('ch-tools').innerHTML=md('pan','✋ Mover')+md('alert','🔔 Alerta')+md('line','— Línea')+md('zone','▭ Zona')+md('erase','🗑 Borrar')+'<button type="button" class="pill tool'+(CH.opt.free?' on':'')+'" id="ch-free" aria-pressed="'+!!CH.opt.free+'">↕ Mover libre</button><button type="button" class="pill tool" id="ch-auto">⟲ Auto</button><button type="button" class="pill tool" id="ch-end">⇥ Última vela</button><button type="button" class="pill tool" id="ch-fit">⤢ Ver todo</button>';
 const SZ={0.5:'chico',1:'normal',1.8:'grande',3:'muy grande'};$('ch-panes').innerHTML='<span>Tamaño de paneles</span>'+PANES.map((n,i)=>{const m=(CH.opt.ps||[])[i]||1;return '<button type="button" class="pill sm'+(m!=1?' on':'')+'" data-pane="'+i+'" title="Toca para cambiar el tamaño">'+n+' · '+(SZ[m]||'normal')+'</button>';}).join('');
 $('ch-ltf').innerHTML='<span>Entradas en</span>'+LTFS.map(k=>'<button type="button" class="pill sm'+(k==CH.ltf?' on':'')+'" data-ltf="'+k+'">'+APP.TFN[k]+'</button>').join('');
 $('ch-tv').href=APP.tvURL(A.tv,CH.tf=='1D'?'1D':CH.tf=='1W'?'1W':CH.tf);
 $('ch-hint').textContent=CH.mode=='alert'?'Toca el precio en el gráfico donde quieres la alerta.':CH.mode=='line'?'Toca el precio donde quieres la línea.':CH.mode=='zone'?(zoneFirst==null?'Toca el primer borde de la zona.':'Toca el segundo borde.'):CH.mode=='erase'?'Toca la línea, zona o alerta que quieres borrar.':(CH.opt.free?'Mover libre: arrastra el gráfico en cualquier dirección. Toca ⟲ Auto para volver al ajuste automático.':'Rueda del mouse, pellizco o 🔍+ / 🔍− para agrandar o achicar las velas · arrastra el gráfico en cualquier dirección · arrastra el eje derecho para estirar un panel · A para el ajuste automático.');
 updAlertBtn();
}
document.addEventListener('click',e=>{
 const t=e.target.closest('[data-a2],[data-tf2],[data-opt],[data-mode],[data-ltf],[data-del],[data-pane],#ch-end,#ch-fit,#ch-sound,#ch-addalert,#ch-sigtoggle,#ch-free,#ch-auto,#ch-autobtn,#ch-zin,#ch-zout');if(!t)return;
 if(t.dataset.a2){CH.set(t.dataset.a2,(t.dataset.a2=='USDTD'&&!['60','240','1D','1W'].includes(CH.tf))?'240':CH.tf);return;}
 if(t.dataset.tf2){CH.set(CH.a,t.dataset.tf2);return;}
 if(t.dataset.opt){CH.opt[t.dataset.opt]=!CH.opt[t.dataset.opt];ls.set('fr_opt',CH.opt);}
 else if(t.dataset.mode){CH.mode=t.dataset.mode;zoneFirst=null;}
 else if(t.dataset.ltf){CH.ltf=t.dataset.ltf;ls.set('fr_ltf',CH.ltf);}
 else if(t.dataset.del){const k=t.dataset.del[0],j=+t.dataset.del.slice(1);if(k=='a'){ALERTS[CH.a].splice(j,1);ls.set('fr_alerts',ALERTS);}else{DRAW[CH.a].splice(j,1);ls.set('fr_draw',DRAW);}}
 else if(t.dataset.pane){const i=+t.dataset.pane,cyc=[1,1.8,3,0.5],ps=CH.opt.ps=(CH.opt.ps||[1,1,1,1,1,1]).slice();ps[i]=cyc[(cyc.indexOf(ps[i]||1)+1)%cyc.length];ls.set('fr_opt',CH.opt);sizePanes();controls();return;}
 else if(t.id=='ch-free'){CH.opt.free=!CH.opt.free;ls.set('fr_opt',CH.opt);applyFree();if(!CH.opt.free)autoAll();controls();return;}
 else if(t.id=='ch-auto'||t.id=='ch-autobtn'){autoAll();return;}
 else if(t.id=='ch-zin'){zoom(1.3);return;}
 else if(t.id=='ch-zout'){zoom(1/1.3);return;}
 else if(t.id=='ch-end'){chart.timeScale().scrollToRealTime();return;}
 else if(t.id=='ch-fit'){chart.timeScale().fitContent();return;}
 else if(t.id=='ch-sound'){enableAlerts();return;}
 else if(t.id=='ch-sigtoggle'){ls.set('fr_sig',!ls.get('fr_sig',true));sigBtn();return;}
 else if(t.id=='ch-addalert'){const v=parseFloat(String($('ch-aprice').value).replace(/\s/g,'').replace(',','.'));if(!(v>0)){$('ch-aerr').textContent='Escribe un precio válido.';return;}$('ch-aerr').textContent='';addAlert(v);$('ch-aprice').value='';return;}
 controls();render();
});
function sigBtn(){const on=ls.get('fr_sig',true),b=$('ch-sigtoggle');if(b){b.classList.toggle('on',on);b.textContent=on?'Avisos de señales: sí':'Avisos de señales: no';}}
/* ---------- API pública ---------- */
CH.init=function(){if(CH.ready)return;if(!LW){$('ch-card').innerHTML='<p class="foot">No se pudo cargar la librería del gráfico. Revisa tu conexión y recarga.</p>';return;}create();hookDrag();controls();renderLog();sigBtn();autoBtn();if(ls.get('fr_sound',false)){const unlock=()=>{enableAlerts();document.removeEventListener('pointerdown',unlock);};document.addEventListener('pointerdown',unlock);}
 window.addEventListener('resize',()=>{clearTimeout(CH._rt);CH._rt=setTimeout(sizePanes,150);});
 setInterval(()=>{if(!$('v-chart').hidden)loadFut();},60000);};
CH.set=function(a,tf){CH.a=a;CH.tf=tf;CH.sel=null;CH.loadedKey='';controls();if(!$('v-chart').hidden){render();loadFut();}};
CH.shown=function(){if(!CH.ready)CH.init();sizePanes();controls();render();fitRecent();loadFut();};
CH.refresh=function(){try{scanSignals();}catch(e){}if(!$('v-chart').hidden)render();};
CH.tick=function(k,price){checkAlerts(k,price);checkZones(k,price);};
})();
