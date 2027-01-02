// The olive tree: one person, their children and grandchildren, drawn as a picture.
// The drawing is version 7's own code, kept as it was; only its inputs and outputs changed.
import { mk } from './svg.js';
import { drawFace } from './faces.js';

const SPR = {"core": {"x": 405, "y": 312, "w": 535, "h": 373}, "bl": {"x": 502, "y": 133, "w": 165, "h": 214}, "br": {"x": 676, "y": 133, "w": 165, "h": 214}, "s1": {"x": 805, "y": 231, "w": 40, "h": 84}, "s2": {"x": 596, "y": 316, "w": 71, "h": 88}, "s3": {"x": 470, "y": 490, "w": 51, "h": 84}, "s4": {"x": 531, "y": 453, "w": 102, "h": 89}, "l1": {"x": 0, "y": 0, "w": 33, "h": 19, "L": 29.83}, "l2": {"x": 0, "y": 0, "w": 33, "h": 19, "L": 29.52}, "l3": {"x": 0, "y": 0, "w": 33, "h": 19, "L": 29.47}, "l4": {"x": 0, "y": 0, "w": 38, "h": 21, "L": 33.71}, "l5": {"x": 0, "y": 0, "w": 35, "h": 20, "L": 31.42}, "l6": {"x": 0, "y": 0, "w": 34, "h": 19, "L": 30.46}, "medal": {"x": 0, "y": 0, "w": 88, "h": 88}, "fc": {"x": 22, "y": 22, "w": 174, "h": 174}, "fh": {"x": 165, "y": 22, "w": 54, "h": 52}, "fv": {"x": 22, "y": 158, "w": 52, "h": 53}, "tc": {"x": 373, "y": 20, "w": 103, "h": 90}, "rb": {"x": 487, "y": 670, "w": 71, "h": 78}};
const ART = {};
const artPics = new Map();
const SERIF = 'font-family:"Sakkal Majalla","Amiri","Noto Naskh Arabic","Traditional Arabic",serif;font-weight:700';
let loading = null, medal = '';
/** The round frame as text, so the PDF holds it too. */
function frame() {
  if (!medal) { const c = document.createElement('canvas'); c.width = ART.medal.width; c.height = ART.medal.height; c.getContext('2d').drawImage(ART.medal, 0, 0); medal = c.toDataURL(); }
  return medal;
}

/** Loads the pictures once. Rejects when one is missing. */
export function loadOlive() {
  loading ||= Promise.all(Object.keys(SPR).map(async k => {
    const i = new Image(); i.src = `art/${k}.webp`;
    await i.decode(); ART[k] = await createImageBitmap(i);
  })).catch(e => { loading = null; throw e; });
  return loading;
}

/**
 * The children of node f by their other parent, and a group without children for everyone else f married.
 * m is '' for children whose other parent is not recorded. names has one entry, and groups none, when one trunk is enough.
 */
export function groupsOf(f, spouses) {
  const names = [...new Set([...f.k.map(k => k.mo), ...spouses].filter(Boolean))], unknown = f.k.filter(k => !k.mo);
  if (names.length + (unknown.length ? 1 : 0) < 2) return { names, groups: [] };
  return { names, groups: [...names.map(m => ({ m, ks: f.k.filter(k => k.mo === m) })), ...(unknown.length ? [{ m: '', ks: unknown }] : [])] };
}

/**
 * Draws the tree of node f into the svg.
 * nameOf(id): the name of a person in a circle; texts(f): { title, full } for the plaque and the ribbon.
 * face(id): a person's small photo, or ''. spouses: the ids of everyone f married; unknown: the words for a parent who is not recorded.
 */
export function drawOlive({ map, f, nameOf, texts, small_screen, face = () => '', spouses = [], unknown = '' }) {
 let seed=f.i*97+13;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
 map.textContent='';const g=mk('g',{},map);
 /* توزيع الأبناء على الجانبين، وحسب الأم إن سُجلت */
 const PER=7,rowH=k=>Math.max(k.k.length?126:104,Math.ceil(k.k.length/PER)*84+42);
 const {names,groups}=groupsOf(f,spouses),otherName=m=>m?nameOf(m):unknown;
 const free=groups.length?[]:f.k,sd={1:[],[-1]:[]},H={1:0,[-1]:0},W={1:0,[-1]:0},hs=a=>a.reduce((s,k)=>s+rowH(k),0);
 groups.sort((a,b)=>hs(b.ks)-hs(a.ks)).forEach(q=>{let s=W[1]<=W[-1]?1:-1;if(sd[s].length>=Math.ceil(groups.length/2))s=-s;sd[s].push(q);q.h=q.ks.length||!H[s]?0:130;/* مكان لميدالية بلا أبناء تحت أبناء غيرها */H[s]+=hs(q.ks)+q.h;W[s]+=Math.max(60,hs(q.ks))});
 const extra={1:[],[-1]:[]};const half=hs(free)/2;let ac=0;
 free.forEach(k=>{let s;if(groups.length)s=H[1]<=H[-1]?1:-1;else{s=ac+rowH(k)/2<=half?1:-1;ac+=rowH(k)}extra[s].push(k);H[s]+=rowH(k)});
 [1,-1].forEach(s=>{if(!extra[s].length)return;const q=sd[s][sd[s].length-1];if(q)q.ks=[...q.ks,...extra[s]];else sd[s].push({m:'',ks:extra[s]})});
 /* ---- عناصر تصميم أبناء العمومة: K وحدة لكل نقطة في الأصل ---- */
 const K=1.35,one=!groups.length,TOP=250,HT=Math.max(H[1],H[-1],560),GR=TOP+HT+115,S=Math.min(HT/560,(GR-152)/(538*K)),ks=K*S,XS=Math.max(1,(S+1)/2),YY=GR+71*K,PI=Math.PI;
 const back=mk('g',{},g),disc=mk('g',{},g),F=v=>v.toFixed(1),rr=(a,b)=>a+rnd()*(b-a),tx=x=>(x-670.5)*ks,ty=y=>GR-12*K-(671-y)*ks;
 const bz=(p,t)=>{const u=1-t;return[0,1].map(i=>u*u*u*p[0][i]+3*u*u*t*p[1][i]+3*u*t*t*p[2][i]+t*t*t*p[3][i])};
 const at=(p,t)=>{const c=bz(p,t),a=bz(p,Math.max(0,t-.02)),b=bz(p,Math.min(1,t+.02));return{x:c[0],y:c[1],a:Math.atan2(b[1]-a[1],b[0]-a[0])}};
 let ext=560;const limbs=[],leaves=[],PT=[],hubs=[],small=[];
 [1,-1].forEach(s=>{const gs=sd[s];let y=TOP+(HT-H[s])/2;const gap=Math.min(150,216/Math.max(1,gs.length-1)),far=gs.length>3?97*ks:0;/* أكثر من ثلاث ميداليات في جانب: صفان */const low=i=>[165*ks+(i%2?far:0),Math.min(ty(600),ty(384)+i*gap*ks)],clear=(x,yy)=>gs.reduce((a,_,i)=>{const[hx,hy]=low(i),r=50*ks+62,d=Math.abs(yy-hy);return i&&d<r?Math.max(a,hx+Math.sqrt(r*r-d*d)):a},x);/* لا يقع ابن على ميدالية */const R=gs.reduce((a,q)=>a+q.ks.length,0);let ix=0;
  gs.forEach((q,gi)=>{const hub=one?[0,ty(384)]:gi?[s*low(gi)[0],low(gi)[1]]:[s*117.5*ks,ty(384)];
   if(!one){hubs.push([q.m,hub,q.ks.length]);ext=Math.max(ext,Math.abs(hub[0])+100*ks);
    y+=q.h;if(!q.ks.length){const[x,yy]=hub;for(const a of[-.6,.05,.7])limbs.push([[[x+s*44*ks,yy],[x+s*56*ks,yy],[x+s*62*ks,yy+a*10*ks],[x+s*72*ks,yy+a*22*ks]],4*S,2*S]),leaves.push(['l'+(1+(rnd()*6|0)),x+s*68*ks,yy+a*18*ks,(s>0?0:PI)+s*a,ks,s])}
    if(gi)limbs.push([[[0,ty(520)],[s*50*ks,ty(500)],[hub[0]-s*60*ks,hub[1]+10],hub],34*S,26*S])}
   q.ks.forEach(k=>{const h=rowH(k),t=(ix+++.5)/R,w=Math.sin(PI*t),p=[s*(one?(188+58*w)*K*XS:clear(117.5*ks+(112+46*w)*K*XS,y+h/2)),y+h/2];y+=h;PT.push([k,p,s]);
    const dx=p[0]-hub[0],dy=p[1]-hub[1],v=Math.min(1,Math.abs(dy)/150),bow=(v<.35?(ix%2?-1:1)*20:0),L=[hub,[hub[0]+dx*(.5+.16*v),hub[1]+dy*(.1-.12*v)+bow],[hub[0]+dx*(.62-.24*v),hub[1]+dy*(.9-.16*v)-bow],p];limbs.push([L,29*Math.sqrt(S),13]);
    if(dy<-110){const c=at(L,.58);leaves.push(['s1',c.x,c.y,0,ks,s])}
    else if(dy>110){const c=at(L,.52);leaves.push(['s3',c.x,c.y,0,ks,s])}
    else for(const[t2,up]of[[.56,-1],[.72,1]]){const c=at(L,t2);leaves.push(['l'+(1+(rnd()*6|0)),c.x,c.y+up*6,c.a+up*s*rr(.5,.85),K*1.05,s*up])}
    if(Math.abs(dy)>110){const c=at(L,.8),o=dy<0?1:-1;leaves.push(['l'+(1+(rnd()*6|0)),c.x+s*3,c.y,(s>0?0:PI)+s*o*rr(.1,.4),K,s])}})})});
 PT.forEach(([k,[x,yy],s])=>{const c=k.k,n=Math.ceil(c.length/PER),lf=(px,py,a,z=1)=>leaves.push(['l'+(1+(rnd()*6|0)),px,py,a,K*z,s]),out=s>0?0:PI;ext=Math.max(ext,Math.abs(x)+120);
  if(!c.length){for(const a of[-.6,.05,.7])limbs.push([[[x+s*40,yy],[x+s*52,yy],[x+s*58,yy+a*10],[x+s*68,yy+a*22]],3,1.6]),lf(x+s*64,yy+a*18,out+s*a);return}
  if(c.length<3){c.forEach((q2,i)=>{const o=c.length>1?(i?34:-34):0,cx=x+s*142,cy=yy+o;limbs.push([[[x+s*40,yy],[x+s*78,yy],[x+s*88,cy],[cx,cy]],8,3.4]);small.push([q2,cx,cy]);if(o)lf(x+s*76,yy+Math.sign(o)*4,out+s*Math.sign(o)*1.15);else lf(x+s*70,yy-3,out-s*.9),lf(x+s*84,yy+3,out+s*.8)});ext=Math.max(ext,Math.abs(x)+190);return}
  for(let j=0;j<n;j++){const row=c.slice(j*PER,j*PER+PER),ty2=yy-30+(j-(n-1)/2)*84,L=70+(row.length-1)*64,ex=x+s*(84+(row.length-1)*64),p=[[x+s*30,yy-(n>1?0:6)],[x+s*(48+L*.16),ty2-6],[ex-s*(34+L*.1),ty2-34],[ex,ty2+23]];limbs.push([p,10,3]);
   row.forEach((q2,i)=>{const cx=x+s*(84+i*64),cy=ty2+49;let bt=0,bd=1e9;for(let t=0;t<=1;t+=.01){const d=Math.abs(bz(p,t)[0]-(cx-s*22));if(d<bd)bd=d,bt=t}const b=bz(p,bt);if(i<row.length-1)limbs.push([[b,[b[0]+s*12,b[1]+3],[cx-s*1,cy-46],[cx,cy-26]],4.4,3]);small.push([q2,cx,cy]);
    const c2=at(p,Math.min(.95,bt+.05));lf(c2.x,c2.y-2,out-s*rr(.55,1.05));if(i%3===1)lf(c2.x-s*9,c2.y-2,out-s*rr(1.3,1.6),.85)});
   ext=Math.max(ext,Math.abs(x)+84+(row.length-1)*64+50)}});
 const{title,full}=texts(f),meas=(s,z)=>{const T=mk('text',{x:0,y:0,'font-size':z,style:SERIF},g);T.textContent=s;const l=T.getComputedTextLength();T.remove();return l};
 let tz=46,tw=meas(title,tz);if(tw>860){tz*=860/tw;tw=860}let rz=38,rw=meas(full,rz);if(rw>760){rz*=760/rw;rw=760}
 const thw=Math.max(150,tw/2+16),rhw=Math.max(145*ks,rw/2+34);ext=Math.max(ext,thw+103*K+175*K-60,rhw+175*K);
 const X=ext+96*K,sig=f.i+'|'+full+'|'+F(X)+F(thw)+F(rhw)+'|'+[...PT.map(([k,p])=>k.i+':'+k.k.length+':'+F(p[0])+','+F(p[1])),...hubs.map(h=>F(h[1][0])+(h[2]?'':'x'))].join(';');let pic=artPics.get(sig);
 if(!pic){const q=Math.min(2.2,Math.sqrt((small_screen?6e6:1.1e7)/(2*X*YY))),cv=document.createElement('canvas');cv.width=Math.round(2*X*q);cv.height=Math.round(YY*q);
  const C=cv.getContext('2d',{alpha:false});C.imageSmoothingQuality='high';C.scale(q,q);C.translate(X,0);C.lineJoin='round';
  const blob=(x,y,r,c,a)=>{const l=C.createRadialGradient(x,y,0,x,y,r);l.addColorStop(0,`rgba(${c},${a})`);l.addColorStop(1,`rgba(${c},0)`);C.fillStyle=l;C.fillRect(x-r,y-r,2*r,2*r)};
  {const l=C.createRadialGradient(0,YY*.48,120,0,YY*.5,X*1.1);l.addColorStop(0,'#faf3e2');l.addColorStop(.6,'#f7eeda');l.addColorStop(1,'#ecdab0');C.fillStyle=l;C.fillRect(-X,0,2*X,YY);for(let i=0;i<60;i++)blob(rr(-X,X),rr(0,YY),rr(50,170),rnd()>.5?'186,150,86':'255,250,235',.07);for(let i=0;i<260;i++){C.fillStyle=`rgba(120,90,45,${rr(.04,.13)})`;C.fillRect(rr(-X,X),rr(0,YY),rr(.6,1.8),rr(.6,1.4))}}
  /* صورة من الأصل: موضعها بإحداثياته */
  const put=(n,x,y,w,h)=>C.drawImage(ART[n],x,y,w,h),part=(n,sx,sy,sw,sh,x,y,w,h)=>{const o=SPR[n];C.drawImage(ART[n],(sx-o.x)*2,(sy-o.y)*2,sw*2,sh*2,x,y,w,h)};
  /* الإطار */
  const c0=165.7*K,v0=158.3*K,nh=Math.max(1,Math.round((X-c0-thw-103*K)/(52.7*K))),lh=(X-c0-thw-103*K)/nh,nb=Math.max(1,Math.round((X-c0)/(52.7*K))),lb=(X-c0)/nb,nv=Math.max(1,Math.round((YY-2*v0)/(52.6*K))),lv=(YY-2*v0)/nv;
  for(const m of[1,-1]){C.save();C.scale(m,1);for(let i=0;i<nh;i++)part('fh',165.7,22,52.7,52,-X+c0+i*lh,22*K,lh+.4,52*K);for(let i=0;i<nv;i++)part('fv',22,158.3,52,52.6,-X+22*K,v0+i*lv,52*K,lv+.4);put('fc',-X+22*K,22*K,SPR.fc.w*K,SPR.fc.h*K);
   C.translate(0,YY);C.scale(1,-1);for(let i=0;i<nb;i++)part('fh',165.7,22,52.7,52,-X+c0+i*lb,22*K,lb+.4,52*K);put('fc',-X+22*K,22*K,SPR.fc.w*K,SPR.fc.h*K);C.restore()}
  /* لوحة العنوان */
  C.fillStyle='#fbf3e1';C.beginPath();[[-thw-29*K,65*K],[-thw-2*K,30*K],[thw+2*K,30*K],[thw+29*K,65*K],[thw+2*K,101*K],[-thw-2*K,101*K]].forEach((p,i)=>C[i?'lineTo':'moveTo'](p[0],p[1]));C.fill();
  for(const m of[1,-1]){C.save();C.scale(m,1);part('tc',474.4,20,1,90,-thw-1,20*K,thw+2,90*K);put('tc',-thw-102.5*K,20*K,103*K,90*K);C.restore()}
  /* الأغصان */
  const PALW=[];for(let i=0;i<=40;i++){const v=i/40,Q=[[0,[66,48,33]],[.3,[104,80,57]],[.6,[142,113,82]],[1,[187,158,121]]];let a=0;while(a<2&&v>Q[a+1][0])a++;const w=(v-Q[a][0])/(Q[a+1][0]-Q[a][0]);PALW.push('rgb('+[0,1,2].map(c=>Math.round(Q[a][1][c]+(Q[a+1][1][c]-Q[a][1][c])*w))+')')}
  const limb=([p,w0,w1])=>{let len=0;for(let i=0;i<3;i++)len+=Math.hypot(p[i+1][0]-p[i][0],p[i+1][1]-p[i][1]);const n=Math.max(8,Math.round(len/5)),o=[],k=rnd()*50;for(let i=0;i<=n;i++){const t=i/n,c=at(p,t),big=w0>12,wb=big?Math.sin(PI*t)*(Math.sin(t*6+k)*4.2+Math.sin(t*13+k)*1.3):0;o.push([c.x-Math.sin(c.a)*wb,c.y+Math.cos(c.a)*wb,(w0+(w1-w0)*Math.pow(t,.7))/2*(big?1+.07*Math.sin(t*17+k):1),-Math.sin(c.a),Math.cos(c.a)])}
   const side=u=>o.map(c=>[c[0]+c[3]*u*c[2],c[1]+c[4]*u*c[2]]),path=a=>{C.beginPath();a.forEach((c,i)=>C[i?'lineTo':'moveTo'](c[0],c[1]))};
   const R=w0/2,J=Math.max(3,Math.ceil(R*2/1.6));path([...side(1),...side(-1).reverse()]);C.closePath();C.fillStyle=PALW[22];C.fill();C.strokeStyle='#432d1d';C.lineWidth=w0>12?2.2:1.7;C.stroke();
   for(let j=0;j<J;j++){const u=(j+.5)/J*2-1,g0=rnd()*9;let pv=-1;for(let i=0;i<n;i++){const c=o[i],d=o[i+1],lit=(c[3]*u*-.45+c[4]*u*-.6)+Math.sqrt(1-u*u)*.62;let v=.12+.72*Math.max(0,lit);if(R>5)v+=Math.sin(i*.21+g0+j*1.9)*.05+((j*7+3)%5===0?-.13:0);const w=Math.max(0,Math.min(40,Math.round(v*40)));if(w!==pv){if(pv>=0)C.stroke();C.beginPath();C.strokeStyle=PALW[w];C.lineWidth=c[2]*2/J+.5;C.moveTo(c[0]+c[3]*u*c[2],c[1]+c[4]*u*c[2]);pv=w}C.lineTo(d[0]+d[3]*u*d[2],d[1]+d[4]*u*d[2])}C.stroke()}
   for(const u of[1,-1]){path(side(u));C.strokeStyle='#432d1d';C.lineWidth=w0>12?1.3:.9;C.stroke()}};
  const BASE={s1:[835,315],s3:[491.7,490.7]};
  const leafy=([n,x,y,a,z,s])=>{C.save();C.translate(x,y);const o=SPR[n];if(n[0]==='l'){C.rotate(a);C.scale(z,z*(s||1));C.drawImage(ART[n],-o.w*.04,-o.h/2,o.w,o.h)}else{C.scale(s*z,z);const m=n==='s3'?-1:1;C.scale(m,1);C.drawImage(ART[n],o.x-BASE[n][0],o.y-BASE[n][1],o.w,o.h)}C.restore()};
  const bigs=limbs.filter(l=>l[1]>12);leaves.filter(l=>l[0][0]==='s').forEach(leafy);limbs.filter(l=>l[1]<=12).sort((a,b)=>a[1]-b[1]).forEach(limb);bigs.forEach(limb);leaves.filter(l=>l[0][0]==='l').forEach(leafy);
  const src=(n,x=0)=>put(n,tx(SPR[n].x)+x,ty(SPR[n].y),SPR[n].w*ks,SPR[n].h*ks);
  C.save();C.beginPath();C.rect(-X,0,2*X,GR);C.clip();
  if(!one){src('bl');src('br');src('core')}
  else{/* جذع واحد: قاعدة الأصل نفسها، ولحاؤه يمتد إلى الأعلى */
   for(const[n,bx,by,m]of[['br',785.7,346,-1],['bl',558,346,1]]){C.save();C.translate(m*9*ks,ty(352));C.rotate(m*.2);C.scale(ks,ks);C.drawImage(ART[n],SPR[n].x-bx,SPR[n].y-by,SPR[n].w,SPR[n].h);C.restore()}
   for(let y=384;y<473;y++){const u=(472-y)/88,z=1-.36*Math.pow(u,.85),b=(472-y)%52,sr=472+(b<26?b:52-b),cx=671.5+3*Math.sin(PI*u);part('core',626,sr,90,1,tx(cx-45*z),ty(y),90*z*ks,ks+.7)}
   C.save();C.beginPath();for(const[a,b,c,d]of[[400,471,545,230],[500,454,110,18],[730,451,90,21]])C.rect(tx(a),ty(b),c*ks,d*ks);C.clip();src('core');C.restore()}
  C.restore();
  /* الشريط */
  const ry=y=>YY-(756-y)*K;for(const m of[1,-1]){C.save();C.scale(m,1);part('rb',547.2,669,1.4,64,-rhw,ry(669),rhw+1,64*K);put('rb',-rhw-(549-SPR.rb.x)*K+1,ry(SPR.rb.y),SPR.rb.w*K,SPR.rb.h*K);C.restore()}
  /* الميداليات */
  const med=(x,y,z)=>C.drawImage(ART.medal,x-44*z,y-44*z,88*z,88*z);
  if(one)med(0,ty(384),ks*1.13);hubs.forEach(([m,h])=>med(h[0],h[1],ks*1.13));PT.forEach(([k,p])=>med(p[0],p[1],K));
  small.forEach(([n,x,y])=>{C.beginPath();C.arc(x,y,28.5,0,7);C.fillStyle='#fdf4e1';C.fill();C.lineWidth=4;C.strokeStyle='#cdb27d';C.stroke();for(const r of[30.4,26.4]){C.beginPath();C.arc(x,y,r,0,7);C.lineWidth=1.1;C.strokeStyle='#7a5d31';C.stroke()}});
  pic=cv.toDataURL('image/jpeg',.92);cv.width=cv.height=1;artPics.set(sig,pic);if(artPics.size>4)artPics.delete(artPics.keys().next().value)}
 mk('image',{x:-X,y:0,width:2*X,height:YY,href:pic,preserveAspectRatio:'none','pointer-events':'none'},back);
 /* الأسماء */
 const txt=(e,s,x,y,z,m)=>{const T=mk('text',{x,y,'font-size':z,fill:'#17110b',style:SERIF},e);T.textContent=s;const l=T.getComputedTextLength();if(l>m)T.setAttribute('font-size',z*m/l);return T};
 const label=(e,s,x,y,r,z)=>{const w=s.split(' ');if(w.length>1&&(r<35||s.length>9)){txt(e,w[0],x,y-z*.12,z*.8,r*1.6);txt(e,w.slice(1).join(' '),x,y+z*.52,z*.8,r*1.6)}else txt(e,s,x,y+z*.27,z,r*1.72)};
 /* صورة تملأ الدائرة، والاسم على شريط في أسفلها */
 const photo=(e,id,s,x,y,r,z)=>{const src=face(id);if(!src)return false;const i=drawFace(map,e,src,x,y,r);e.prepend(i);const h=z*.84,cy=y+r*.72,T=txt(e,s,x,cy+z*.23,z*.74,r*1.9),w=Math.min(r*2.1,Math.max(r*1.2,T.getComputedTextLength()+z*.5));
  T.before(mk('rect',{x:x-w/2,y:cy-h/2,width:w,height:h,rx:h/2.6,fill:'#fbf3e1',stroke:'#a98443','stroke-width':1.1,'pointer-events':'none'},e));return true};
 const node=(n,x,y,r,z)=>{const e=mk('g',{class:'n','data-i':n.i},disc);n.el=n.el||e;n.x=x;n.y=y;mk('circle',{class:'sh',cx:x,cy:y,r,fill:'#fff','fill-opacity':0,'pointer-events':'all',stroke:n.u?'#d06a00':'none','stroke-width':2.4,...(n.u?{'stroke-dasharray':'6 3'}:{})},e);const has=photo(e,n.i,n.n,x,y,r,z);if(!has)label(e,n.n,x,y,r,z);mk('text',{x,y:has?y+r+(r>35?12:8.5):y+r-(r>35?6:4.5),'font-size':r>35?9.5:7.5,class:'num',fill:has?'#5f4a26':'#8a7147',...(has?{stroke:'#fbf3e1','stroke-width':2.4,'paint-order':'stroke'}:{})},e).textContent=n.i;return e};
 /* الزوجة أو الزوج: يُختار مثل غيره */
 const mate=(m,x,y)=>{if(!m){label(mk('g',{},disc),otherName(m),x,y,36*ks,26*S);return}const e=mk('g',{class:'n','data-i':m},disc);mk('circle',{class:'sh',cx:x,cy:y,r:36*ks,fill:'#fff','fill-opacity':0,'pointer-events':'all',stroke:'none'},e);if(!photo(e,m,otherName(m),x,y,36*ks,35*S))label(e,otherName(m),x,y,36*ks,35*S)};
 hubs.forEach(([m,h])=>mate(m,h[0],h[1]));
 const mo1=one&&names[0];if(one&&mo1)mate(mo1,0,ty(384));
 PT.forEach(([k,p])=>node(k,p[0],p[1],42,30));
 small.forEach(([n,x,y])=>{const e=node(n,x,y,26,20),c=n.size-1;if(c){mk('circle',{cx:x+21,cy:y-21,r:9,fill:'#5d7443',stroke:'#fffaf0','stroke-width':1.4},e);mk('text',{x:x+21,y:y-17.6,'font-size':9.5,'font-weight':700,fill:'#fff'},e).textContent='+'+c}});
 txt(g,title,0,65*K+tz*.3,tz,tw+1);
 const e=f.el=mk('g',{class:'n','data-i':f.i},g),yb=YY-(756-703)*K;f.x=0;f.y=yb;mk('rect',{class:'sh',x:-rhw+8,y:yb-34,width:2*rhw-16,height:68,rx:8,fill:'#fff','fill-opacity':0,'pointer-events':'all',stroke:'none'},e);txt(e,full,0,yb+rz*.28,rz,rw+1);
 /* صورة صاحب الشجرة في إطار فوق الشريط. من له دائرة في الجذع فصورته فيها */
 const own=one&&!mo1?'':face(f.i);if(own){const m=48*K,y=yb-34*K-m*.8;mk('image',{x:-m,y:y-m,width:2*m,height:2*m,href:frame(),'pointer-events':'none'},e);drawFace(map,e,own,0,y,m*42/59.4);mk('circle',{cx:0,cy:y,r:m,fill:'#fff','fill-opacity':0,'pointer-events':'all'},e)}
 if(one&&!mo1){const e2=mk('g',{class:'n','data-i':f.i},disc);mk('circle',{cx:0,cy:ty(384),r:36*ks,fill:'#fff','fill-opacity':0,'pointer-events':'all'},e2);if(!photo(e2,f.i,f.n,0,ty(384),36*ks,35*S))label(e2,f.n,0,ty(384),36*ks,35*S)}
 return{g,box:[-X,0,X,YY],probe:[0,ty(580)]}}
