/* Indicadores del Francotirador: funciones puras sobre velas [t,o,h,l,c,v] */
(function(G){
'use strict';
function rma(a,n){const o=[];let s=null;for(let i=0;i<a.length;i++){const v=a[i];if(v==null||isNaN(v)){o.push(s);continue;}if(s==null){if(i>=n-1){let t=0,k=0;for(let j=i-n+1;j<=i;j++){if(a[j]!=null){t+=a[j];k++;}}s=t/k;}o.push(s);}else{s=(s*(n-1)+v)/n;o.push(s);}}return o;}
function sma(a,n){const o=[];for(let i=0;i<a.length;i++){if(i<n-1){o.push(null);continue;}let t=0,ok=true;for(let j=i-n+1;j<=i;j++){if(a[j]==null){ok=false;break;}t+=a[j];}o.push(ok?t/n:null);}return o;}
function ema(a,n){const o=[];const k=2/(n+1);let e=null;for(let i=0;i<a.length;i++){const v=a[i];if(v==null){o.push(e);continue;}e=e==null?v:v*k+e*(1-k);o.push(e);}return o;}
function stdev(a,n){const m=sma(a,n);return a.map((v,i)=>{if(m[i]==null)return null;let t=0;for(let j=i-n+1;j<=i;j++)t+=(a[j]-m[i])**2;return Math.sqrt(t/n);});}
function rsiF(c,n){const g=[null],l=[null];for(let i=1;i<c.length;i++){const d=c[i]-c[i-1];g.push(Math.max(d,0));l.push(Math.max(-d,0));}const ag=rma(g,n),al=rma(l,n);return ag.map((x,i)=>x==null||al[i]==null?null:(al[i]==0?100:100-100/(1+x/al[i])));}
function linreg(a,n){return a.map((v,i)=>{if(i<n-1)return null;let sx=0,sy=0,sxy=0,sxx=0;for(let k=0;k<n;k++){const y=a[i-n+1+k];if(y==null)return null;sx+=k;sy+=y;sxy+=k*y;sxx+=k*k;}const b=(n*sxy-sx*sy)/(n*sxx-sx*sx);return (sy-b*sx)/n+b*(n-1);});}
function hiN(a,n,i){let m=-Infinity;for(let j=Math.max(0,i-n+1);j<=i;j++)if(a[j]!=null)m=Math.max(m,a[j]);return m;}
function loN(a,n,i){let m=Infinity;for(let j=Math.max(0,i-n+1);j<=i;j++)if(a[j]!=null)m=Math.min(m,a[j]);return m;}
function mfiF(tp,v,n){const noVol=v.every(x=>!x);return tp.map((x,i)=>{if(i<n)return null;let p=0,q=0;for(let j=i-n+1;j<=i;j++){const f=noVol?1:tp[j]*v[j];if(tp[j]>tp[j-1])p+=f;else if(tp[j]<tp[j-1])q+=f;}return q==0?100:100-100/(1+p/q);});}

function calc(B){
 const h=B.map(b=>b[2]),l=B.map(b=>b[3]),c=B.map(b=>b[4]),v=B.map(b=>b[5]||0),N=c.length;
 const tr=c.map((x,i)=>i==0?h[i]-l[i]:Math.max(h[i]-l[i],Math.abs(h[i]-c[i-1]),Math.abs(l[i]-c[i-1])));
 const atr=rma(tr,14);
 const up=h.map((x,i)=>i==0?0:x-h[i-1]),dn=l.map((x,i)=>i==0?0:l[i-1]-x);
 const pd=rma(up.map((u,i)=>u>dn[i]&&u>0?u:0),14),md=rma(dn.map((d,i)=>d>up[i]&&d>0?d:0),14);
 const dip=pd.map((x,i)=>x==null?null:100*x/atr[i]),dim=md.map((x,i)=>x==null?null:100*x/atr[i]);
 const adx=rma(dip.map((x,i)=>x==null?null:100*Math.abs(x-dim[i])/Math.max(x+dim[i],1e-10)),14);
 const sm20=sma(c,20);
 const mom=linreg(c.map((x,i)=>i<19?null:x-((hiN(h,20,i)+loN(l,20,i))/2+sm20[i])/2),20);
 const sd20=stdev(c,20),trm=sma(tr,20);
 const sqz=c.map((x,i)=>{if(sd20[i]==null||trm[i]==null)return 0;const bb=2*sd20[i],kc=1.5*trm[i];return bb<kc?1:(bb>kc?-1:0);});
 const r=rsiF(c,14);
 const e12=ema(c,12),e26=ema(c,26);const macd=c.map((x,i)=>e12[i]-e26[i]);const sig=ema(macd,9);const mh=macd.map((x,i)=>x-sig[i]);
 const tp=B.map((b,i)=>(h[i]+l[i]+c[i])/3);
 const mfi=mfiF(tp,v,14);
 const bp=c.map((x,i)=>sm20[i]==null?null:100*(x-(sm20[i]-2*sd20[i]))/Math.max(4*sd20[i],1e-10));
 const st=c.map((x,i)=>{if(i<20)return null;const hh=hiN(h,21,i),ll=loN(l,21,i);return hh==ll?50:100*(x-ll)/(hh-ll);});
 const kt=c.map((x,i)=>[r[i],mfi[i],bp[i],st[i]].some(z=>z==null)?null:((r[i]-50)+(mfi[i]-50)+(Math.max(Math.min(bp[i],100),0)-50)+(st[i]-50))/4);const km=ema(kt,15);
 let d=0,ln=null;const D=[],LN=[],SC=[];
 for(let i=0;i<N;i++){
  if(atr[i]==null||mom[i]==null||mom[i-1]==null||kt[i]==null||km[i]==null||adx[i]==null){D.push(0);LN.push(null);SC.push(0);continue;}
  const sc=(adx[i]>20?(dip[i]>dim[i]?1:-1):0)+(mom[i]>0?1:-1)+(mom[i]>mom[i-1]?1:-1)+(r[i]>50?1:-1)+(mh[i]>mh[i-1]?1:-1)+(kt[i]>km[i]?1:-1);
  const hl=(h[i]+l[i])/2,uL=hl-2*atr[i],dL=hl+2*atr[i];
  if(d==0){d=sc>=0?1:-1;ln=d==1?uL:dL;}
  else if(d==1){if(c[i]<ln||(sc<=-4&&c[i]<c[i-1])){d=-1;ln=dL;}else ln=Math.max(ln,uL);}
  else{if(c[i]>ln||(sc>=4&&c[i]>c[i-1])){d=1;ln=uL;}else ln=Math.min(ln,dL);}
  D.push(d);LN.push(ln);SC.push(sc);}
 const bw=c.map((x,i)=>sm20[i]==null?null:sd20[i]/Math.max(Math.abs(sm20[i]),1e-10));
 const vol=bw.map((x,i)=>{if(x==null||i<14||bw[i-14]==null)return null;let k=0;for(let j=1;j<=14;j++)if(bw[i-j]<=x)k++;return 100*k/14;});
 const bas=sma(tp,25),dv=stdev(tp,25);
 const boll=tp.map((x,i)=>bas[i]==null?null:((x-bas[i])/Math.max(4*dv[i],1e-10))*100);
 const rt=rsiF(tp,14);
 const stk=sma(tp.map((x,i)=>{if(i<20)return null;const hh=hiN(h,21,i),ll=loN(l,21,i);return hh==ll?50:100*(x-ll)/(hh-ll);}),3);
 const mar=tp.map((x,i)=>[rt[i],mfi[i],boll[i],stk[i]].some(z=>z==null)?null:(rt[i]+mfi[i]+boll[i]+stk[i]/3)/2);
 const med=ema(mar,15);
 let nv=0;const nvi=c.map((x,i)=>{if(i>0&&v[i]<v[i-1])nv+=100*(x-c[i-1])/c[i-1];return nv;});
 const nvm=ema(nvi,15);
 const azul=nvi.map((x,i)=>{const hh=hiN(nvm,90,i),ll=loN(nvm,90,i);return hh==ll?0:(x-nvm[i])*100/(hh-ll);});
 const F=[];let f=0;
 for(let i=0;i<N;i++){const x=vol[i],p=i?vol[i-1]:null,a=adx[i],ap=i?adx[i-1]:null;
  if(x==null||a==null){F.push(0);continue;}
  if(f==0)f=x<=35?1:(x>=90?3:2);
  if(x<=21)f=1;
  else if(f==1&&x>=50)f=2;
  else if(f==2&&a>=25&&(x>=90||(a>=30&&a>ap)))f=3;
  else if(f==2&&x<35)f=1;
  else if(f==3&&((p!=null&&x<p&&x<72)||(ap!=null&&a<ap&&ap>=25)))f=4;
  else if(f==4&&x>=93&&a>ap)f=3;
  F.push(f);}
 const FD=[];let fd=0;for(let i=0;i<N;i++){const dd=D[i]||(mom[i]>=0?1:-1);if(F[i]==2||F[i]==3)fd=dd;FD.push(F[i]>=2?fd:0);}
 const div=[];const rl=[],rh=[];
 for(let i=5;i<N-3;i++){if(r[i]==null)continue;let isL=true,isH=true;for(let j=i-5;j<=i+3;j++){if(j==i||r[j]==null)continue;if(r[j]<=r[i])isL=false;if(r[j]>=r[i])isH=false;}
  if(isL){const a=rl[rl.length-1];if(a!=null&&i-a>=5&&i-a<=60&&l[i]<l[a]&&r[i]>r[a])div.push([i+3,1,i]);rl.push(i);}
  if(isH){const a=rh[rh.length-1];if(a!=null&&i-a>=5&&i-a<=60&&h[i]>h[a]&&r[i]<r[a])div.push([i+3,-1,i]);rh.push(i);}}
 const shark=[];for(let i=21;i<N;i++){const lo=loN(l,20,i-1),hi=hiN(h,20,i-1);if(l[i]<lo&&c[i]>lo)shark.push([i,1]);else if(h[i]>hi&&c[i]<hi)shark.push([i,-1]);}
 /* resumen de la última vela (mismo formato que el panel) */
 const PH=[],PL=[];for(let i=3;i<N-3;i++){let isH=true,isL=true;for(let j=i-3;j<=i+3;j++){if(j==i)continue;if(h[j]>=h[i])isH=false;if(l[j]<=l[i])isL=false;}if(isH)PH.push(i);if(isL)PL.push(i);}
 let sdir=0;if(PH.length>=2&&PL.length>=2){const hh=h[PH[PH.length-1]]>h[PH[PH.length-2]],hl=l[PL[PL.length-1]]>l[PL[PL.length-2]];sdir=hh&&hl?1:(!hh&&!hl?-1:0);}
 let divUpAgo=-1,divDnAgo=-1;
 if(rl.length>=2){const a=rl[rl.length-2],b=rl[rl.length-1];if(b-a>=5&&b-a<=60&&l[b]<l[a]&&r[b]>r[a]&&N-1-b<=12)divUpAgo=N-1-b;}
 if(rh.length>=2){const a=rh[rh.length-2],b=rh[rh.length-1];if(b-a>=5&&b-a<=60&&h[b]>h[a]&&r[b]<r[a]&&N-1-b<=12)divDnAgo=N-1-b;}
 let shUp=0,shDn=0;for(let i=N-5;i<N;i++){if(i<21)continue;const lo=loN(l,20,i-1),hi=hiN(h,20,i-1);if(l[i]<lo&&c[i]>lo)shUp=1;if(h[i]>hi&&c[i]<hi)shDn=1;}
 let flipAgo=null;for(let i=N-1;i>0;i--){if(D[i]!=D[i-1]){flipAgo=N-1-i;break;}}
 const sum={close:c[N-1],chg:Math.round(10000*(c[N-1]-c[N-2])/c[N-2])/100,line:D[N-1],lineLvl:LN[N-1],flipAgo,votes:SC[N-1],rsi:r[N-1],struct:sdir,divUpAgo,divDnAgo,shUp,shDn,phase:F[N-1],phaseDir:FD[N-1],time:B[N-1][0]};
 const vm=sma(v,20);const hv=v.map((x,i)=>vm[i]!=null&&x>2*vm[i]);
 const e21=ema(c,21),e50=ema(c,50),e200=ema(c,200);
 return {N,h,l,c,v,hv,o:B.map(b=>b[1]),t:B.map(b=>b[0]),adx,dip,dim,atr,mom,sqz,r,D,LN,SC,vol,mar,med,azul,F,FD,div,shark,sum,e21,e50,e200};
}

/* ---- sincronía de los 6 indicadores en una vela ---- */
function syncAt(K,i){
 if(i<1||K.mom[i]==null||K.mar[i]==null||K.med[i]==null||K.r[i]==null||K.adx[i]==null)return null;
 const it={line:K.D[i]||0,sq:K.mom[i]>0?1:-1,adx:K.adx[i]>20?(K.dip[i]>K.dim[i]?1:-1):0,rsi:K.r[i]>50?1:-1,ko:K.mar[i]>=K.med[i]?1:-1,en:K.vol[i]!=null&&K.vol[i]>=50?1:0};
 const dirs=[it.line,it.sq,it.adx,it.rsi,it.ko];const up=dirs.filter(x=>x==1).length,dn=dirs.filter(x=>x==-1).length;
 const dir=up>dn?1:(dn>up?-1:0),n=Math.max(up,dn);
 return {it,dir,n,perfect:n==5&&it.en==1,full:n==5};
}
/* recorre la historia: inicio de sincronía perfecta y salidas */
function syncEvents(K){
 const ev=[];let act=0,since=-1,cool=false;
 for(let i=30;i<K.N;i++){const s=syncAt(K,i);if(!s)continue;
  if(act==0){if(cool){if(!s.perfect)cool=false;}else if(s.perfect){act=s.dir;since=i;ev.push({i,type:'start',dir:act});}}
  else{let why=null;
   if(K.D[i]==-act)why='la 🎯 línea se dio vuelta';
   else if(K.F[i]==4&&K.F[i-1]!=4)why='entró en agotamiento (fase 4)';
   else if(act==1&&K.mar[i]<K.med[i]&&K.mar[i-1]>=K.med[i-1])why='la verde salió del amarillo (Koncorde)';
   else if(act==-1&&K.mar[i]>K.med[i]&&K.mar[i-1]<=K.med[i-1])why='el amarillo volvió a cubrir la verde (Koncorde)';
   if(why){ev.push({i,type:'exit',dir:act,why});act=0;since=-1;cool=true;}}}
 return {ev,active:act,since};
}
/* soportes y resistencias por pivotes agrupados */
function levels(K,k){
 k=k||5;const N=K.N,P=[];
 for(let i=k;i<N-k;i++){let H=true,L=true;for(let j=i-k;j<=i+k;j++){if(j==i)continue;if(K.h[j]>=K.h[i])H=false;if(K.l[j]<=K.l[i])L=false;}if(H)P.push([K.h[i],i]);if(L)P.push([K.l[i],i]);}
 const atr=K.atr[N-1]||((K.h[N-1]-K.l[N-1])||1),tol=atr*0.6;
 P.sort((a,b)=>a[0]-b[0]);const G=[];
 P.forEach(p=>{const g=G[G.length-1];if(g&&p[0]-g.hi<=tol){g.hi=p[0];g.n++;g.last=Math.max(g.last,p[1]);g.sum+=p[0];}else G.push({lo:p[0],hi:p[0],n:1,last:p[1],sum:p[0]});});
 const c=K.c[N-1];
 G.forEach(g=>{g.mid=g.sum/g.n;if(g.hi-g.lo<atr*0.25){g.lo=g.mid-atr*0.15;g.hi=g.mid+atr*0.15;}g.type=g.mid>c?'R':'S';g.score=g.n*2+(g.last/N);});
 const R=G.filter(g=>g.type=='R'&&g.n>=2).sort((a,b)=>a.mid-b.mid).slice(0,6).sort((a,b)=>b.score-a.score).slice(0,3);
 const S=G.filter(g=>g.type=='S'&&g.n>=2).sort((a,b)=>b.mid-a.mid).slice(0,6).sort((a,b)=>b.score-a.score).slice(0,3);
 return R.concat(S);
}
/* patrón: líneas por los dos últimos pivotes de máximos y mínimos */
function pattern(K){
 const N=K.N,k=4,PH=[],PL=[];
 for(let i=Math.max(k,N-120);i<N-k;i++){let H=true,L=true;for(let j=i-k;j<=i+k;j++){if(j==i)continue;if(K.h[j]>=K.h[i])H=false;if(K.l[j]<=K.l[i])L=false;}if(H)PH.push(i);if(L)PL.push(i);}
 if(PH.length<2||PL.length<2)return null;
 const h1=PH[PH.length-2],h2=PH[PH.length-1],l1=PL[PL.length-2],l2=PL[PL.length-1];
 if(N-1-Math.max(h2,l2)>40||h2-h1<5||l2-l1<5)return null;
 const sh=(K.h[h2]-K.h[h1])/(h2-h1),sl=(K.l[l2]-K.l[l1])/(l2-l1),atr=K.atr[N-1]||1,flat=atr*0.04;
 const up=i=>K.h[h1]+sh*(i-h1),lo=i=>K.l[l1]+sl*(i-l1);
 if(up(N-1)<=lo(N-1))return null;
 let name;
 if(sh<-flat&&sl>flat)name='Triángulo simétrico';
 else if(Math.abs(sh)<=flat&&sl>flat)name='Triángulo ascendente';
 else if(sh<-flat&&Math.abs(sl)<=flat)name='Triángulo descendente';
 else if(sh>flat&&sl>flat)name=Math.abs(sh-sl)<flat*1.5?'Canal alcista':(sl>sh?'Cuña ascendente':'Canal alcista que se abre');
 else if(sh<-flat&&sl<-flat)name=Math.abs(sh-sl)<flat*1.5?'Canal bajista':(sh<sl?'Cuña descendente':'Canal bajista que se abre');
 else name='Rango lateral';
 const c=K.c[N-1],brk=c>up(N-1)?1:(c<lo(N-1)?-1:0);
 return {name,upper:[[h1,K.h[h1]],[N-1,up(N-1)]],lower:[[l1,K.l[l1]],[N-1,lo(N-1)]],upNow:up(N-1),loNow:lo(N-1),brk};
}
/* zonas de entrada por confluencia */
function zones(K,bias){
 const N=K.N,c=K.c[N-1],atr=K.atr[N-1]||Math.abs(K.h[N-1]-K.l[N-1])||c*0.005;
 const C=[];const add=(lo,hi,w,why,side)=>{if(!isFinite(lo)||!isFinite(hi))return;C.push({lo:Math.min(lo,hi),hi:Math.max(lo,hi),w,why:[why],side});};
 levels(K).forEach(g=>add(g.lo,g.hi,1+g.n*0.6,(g.type=='R'?'resistencia':'soporte')+' ×'+g.n,g.mid>c?-1:1));
 const ln=K.LN[N-1];if(ln!=null){add(ln-atr*0.2,ln+atr*0.2,2,'🎯 línea',ln>c?-1:1);}
 [['e21',1,'EMA 21'],['e50',1.2,'EMA 50'],['e200',1.6,'EMA 200']].forEach(([k,w,n])=>{const v=K[k][N-1];if(v!=null)add(v-atr*0.15,v+atr*0.15,w,n,v>c?-1:1);});
 const pt=pattern(K);if(pt){add(pt.loNow-atr*0.2,pt.loNow+atr*0.2,1.5,'base del '+pt.name.toLowerCase(),pt.loNow>c?-1:1);add(pt.upNow-atr*0.2,pt.upNow+atr*0.2,1.5,'techo del '+pt.name.toLowerCase(),pt.upNow>c?-1:1);}
 const k=5;let sl=null,sh=null;for(let i=N-1-k;i>=Math.max(k,N-150);i--){let H=true,L=true;for(let j=i-k;j<=Math.min(N-1,i+k);j++){if(j==i)continue;if(K.h[j]>=K.h[i])H=false;if(K.l[j]<=K.l[i])L=false;}if(L&&sl==null&&K.l[i]<c)sl=K.l[i];if(H&&sh==null&&K.h[i]>c)sh=K.h[i];if(sl!=null&&sh!=null)break;}
 if(sl!=null)add(sl-atr*0.35,sl,1.5,'barrida bajo el último mínimo 🦈',1);
 if(sh!=null)add(sh,sh+atr*0.35,1.5,'barrida sobre el último máximo 🦈',-1);
 const out={L:[],S:[]};
 [1,-1].forEach(side=>{
  const cand=C.filter(z=>(side==1?(z.lo<c&&z.hi<c+atr*0.3):(z.hi>c&&z.lo>c-atr*0.3))&&Math.abs((z.lo+z.hi)/2-c)<atr*8).sort((a,b)=>a.lo-b.lo);
  const G=[];cand.forEach(z=>{const g=G[G.length-1];if(g&&z.lo-g.hi<=atr*0.45&&Math.max(g.hi,z.hi)-Math.min(g.lo,z.lo)<=atr*1.6){g.lo=Math.min(g.lo,z.lo);g.hi=Math.max(g.hi,z.hi);g.w+=z.w;g.why=g.why.concat(z.why);}else G.push({lo:z.lo,hi:z.hi,w:z.w,why:z.why.slice()});});
  G.forEach(g=>{g.mid=(g.lo+g.hi)/2;g.dist=Math.abs(g.mid-c)/atr;g.score=g.w-g.dist*0.15;});
  const top=G.filter(g=>g.w>=2).sort((a,b)=>b.score-a.score).slice(0,2).sort((a,b)=>side==1?b.mid-a.mid:a.mid-b.mid);
  top.forEach((g,i)=>{g.side=side;g.n=i+1;g.stop=side==1?g.lo-atr*0.6:g.hi+atr*0.6;g.fav=bias==0?null:bias==side;g.why=[...new Set(g.why)];});
  out[side==1?'L':'S']=top;});
 const tg=(z,opp)=>{const T=opp.map(o=>z.side==1?o.lo:o.hi).filter(v=>z.side==1?v>z.mid:v<z.mid);const ext=z.side==1?[c+atr*3]:[c-atr*3];const ts=T.length?T:ext;return ts.slice(0,2);};
 out.L.forEach(z=>{z.t=tg(z,out.S);z.rr=(z.t[0]-z.mid)/Math.max(1e-9,z.mid-z.stop);});
 out.S.forEach(z=>{z.t=tg(z,out.L);z.rr=(z.mid-z.t[0])/Math.max(1e-9,z.stop-z.mid);});
 out.atr=atr;out.c=c;return out;
}
G.FR={calc,syncAt,syncEvents,levels,pattern,zones};
})(window);
