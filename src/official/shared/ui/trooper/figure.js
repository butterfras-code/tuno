// Trooper sitting, in Storybook. He is drawn here, from separate parts; every pose is this one figure.
// Every pose under one `drawing` name keeps the same elements, order and attributes, because the live drawings are
// patched in place. Hide a piece that is not wanted. On his feet he is a different drawing, so his name says so.
const INK='#2a1512';
const nums=/-?\d*\.?\d+/g;
export const C={coat:'#c27c3e',lit:'#e2a562',shade:'#94552a',deep:'#6c3820',bounce:'#ac6a41',mask:'#2b2124',maskLit:'#564549',white:'#f8ecd9',whiteShade:'#cbb5a8',pink:'#c98471'};
// ---- tapered ink: samples a path and draws a closed shape whose width swells and thins
function sample(d,n=14){
  const t=d.match(/[MLCQZ]|-?\d*\.?\d+/g),out=[];let i=0,c,p=[0,0];
  const num=()=>+t[i++];
  while(i<t.length){ if(/[A-Z]/.test(t[i])) c=t[i++];
    if(c==='M'||c==='L'){p=[num(),num()];out.push(p);if(c==='M')c='L';}
    else{const q=[p];for(let k=0;k<(c==='C'?3:2);k++)q.push([num(),num()]);
      for(let s=1;s<=n;s++){const u=s/n,v=1-u;
        out.push(c==='C'?[0,1].map(a=>v**3*q[0][a]+3*v*v*u*q[1][a]+3*v*u*u*q[2][a]+u**3*q[3][a]):[0,1].map(a=>v*v*q[0][a]+2*v*u*q[1][a]+u*u*q[2][a]));}
      p=q.at(-1);}}
  return out;}
// Most lines are the same from one frame to the next, so the last few hundred answers are kept.
function memo(fn,limit=500){const seen=new Map();return (...a)=>{const key=a.join('|');let v=seen.get(key);
  if(v===undefined){if(seen.size>=limit)seen.clear();seen.set(key,v=fn(...a));}return v;};}
export const ink=memo((d,widths=[3,9,3],fill=INK)=>{
  const p=sample(d),L=[0];for(let i=1;i<p.length;i++)L.push(L[i-1]+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]));
  const T=L.at(-1)||1,a=[],b=[];
  p.forEach((q,i)=>{const m=p[Math.max(0,i-1)],n=p[Math.min(p.length-1,i+1)],dx=n[0]-m[0],dy=n[1]-m[1],h=Math.hypot(dx,dy)||1;
    const s=L[i]/T*(widths.length-1),k=Math.min(widths.length-2,Math.floor(s)),w=(widths[k]+(widths[k+1]-widths[k])*(s-k))/2;
    a.push([q[0]-dy/h*w,q[1]+dx/h*w]);b.unshift([q[0]+dy/h*w,q[1]-dx/h*w]);});
  return `<path d="M${[...a,...b].map(v=>v.map(x=>+x.toFixed(1)).join(' ')).join('L')}Z" fill="${fill}"/>`;});
const P0=(d,f,x='')=>`<path d="${d}" fill="${f}" ${x}/>`;
export {P0 as P};const P=P0;
export const G=(id,b,t='')=>`<g id="trooper-${id}"${t?` transform="${t}"`:''}>${b}</g>\n`;
// ---- head. H() moves working coordinates into head space, facing screen left.
export const K=.655,CX=1148,CY=520;
const H=memo((d)=>{let i=0;return d.replace(nums,v=>' '+(i++%2?(+v-CY)*K:(CX-+v)*K).toFixed(1));});
// eye placement, in head units from study t6. `in` moves the pair together about the bridge of
// the nose, `up` lifts them square to the eye line, `tilt` turns the outer corners down (degrees),
// `size` is a percentage. `far` nudges the far eye alone.
// These are Justin's own settings, picked blind on 2026-12-24. `brow` is how much of the tilt the smudges ignore.
export const EYES={in:11,up:11,tilt:25,size:97,brow:.5,far:{in:3,up:0,tilt:5}};
// head height, in head units: `snout` lifts muzzle, nose, bridge and jaw together, `crown` lowers the
// top of the skull and the ears with it, `drop` settles the shorter head onto the collar.
export const FACE={snout:28,crown:18,drop:14};
// how he feels right now. gaze in head units, blink 0..1 (one number or [near, far]), ears in degrees
// (+ swings the tip forward, toward his face), mouth 0..1, worry 0..1 lifts and pinches the brows, teeth 0..1
export const CALM={gaze:[0,0],blink:0,earN:0,earF:0,mouth:0,worry:0,teeth:0,lick:0,lickAt:.5};
export function head({eyes={},face={},uid='',look={},held=''}={}){
  const Q={...CALM,...look},BL=Array.isArray(Q.blink)?Q.blink:[Q.blink,Q.blink];
  const F={...FACE,...face};
  const ramp=(v,a,b)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t);};
  const W=(d)=>{let i=0;return d.replace(nums,v=>i++%2?' '+(+v+F.crown/K*ramp(-v,-470,-230)-F.snout/K*ramp(+v,520,690)).toFixed(1):' '+v);};
  const hw=(d,f,x)=>h(W(d),f,x),lw=(d,w,c)=>l(W(d),w,c),clipw=(id,d,b)=>clip(id,W(d),b);
  const E={...EYES,...eyes,far:{...EYES.far,...eyes.far}};
  const set=(near,b)=>{const c=near?[65.5,-16.4]:[-101.5,-40.6],f=near?{in:0,up:0,tilt:0}:E.far,s=near?-1:1;
    const i=E.in*(near?1.35:.65)+f.in,u=E.up+f.up,t=-s*(E.tilt+f.tilt),ax=[.9897,.1433],up=[.1433,-.9897];
    const n=v=>+v.toFixed(2);
    return `<g id="trooper-${uid}eyeset-${near?'near':'far'}" transform="translate(${n(c[0]+s*i*ax[0]+u*up[0])} ${n(c[1]+s*i*ax[1]+u*up[1])}) rotate(${n(t)}) scale(${n(E.size/100)}) translate(${-c[0]} ${-c[1]})">${b}</g>`;};
  const h=(d,f,x)=>P(H(d),f,x),l=(d,w,c)=>ink(H(d),w,c);
  const skull='M925 470C916 380 950 296 1030 254C1092 224 1190 220 1256 252C1322 284 1350 330 1362 378C1380 402 1384 438 1373 468C1364 506 1360 600 1330 668C1330 700 1290 752 1200 768C1130 782 1076 776 1042 746C978 690 932 570 925 470Z';
  // a short tent: the nose at the top, the lips falling away to low corners
  const muz='M1222 692C1196 714 1160 722 1128 735C1104 747 1084 756 1066 755C1048 753 1042 736 1050 716C1062 684 1082 640 1106 604C1130 566 1170 540 1216 538C1270 538 1306 566 1324 606C1340 640 1352 690 1350 714C1348 734 1334 741 1318 735C1294 726 1256 716 1222 692Z';
  // closed, the lower lip meets the upper; open, it dips in the middle so his tongue shows over it
  const dip=78*Math.min(1,Q.mouth*1.5);
  const chin=`M1222 ${688+dip}C1190 ${710+dip*.66} 1140 726 1108 744C1118 766 1146 780 1182 784C1224 787 1268 780 1292 762C1304 752 1310 742 1308 732C1282 ${724+dip*.3} 1256 ${714+dip*.66} 1222 ${688+dip}Z`;
  const farEar='M1258 268C1292 236 1344 240 1380 276C1410 308 1424 362 1418 412C1410 436 1384 432 1374 408C1364 362 1330 322 1284 300Z';
  const ear='M1002 268C966 246 912 252 872 290C838 324 820 392 828 452C836 480 866 480 886 456C906 456 926 430 942 392C946 344 968 300 1002 268Z';
  const clip=(id,d,b)=>`<clipPath id="trooper-${uid}c-${id}"><path d="${H(d)}"/></clipPath><g clip-path="url(#trooper-${uid}c-${id})">${b}</g>`;
  const smudge=(near,b)=>`<g id="trooper-${uid}smudge-${near?'near':'far'}" transform="translate(${((near?-5:3)*Q.worry).toFixed(1)} ${(-9*Q.worry).toFixed(1)}) rotate(${((near?-1:1)*E.brow*(E.tilt+(near?0:E.far.tilt))).toFixed(1)} ${near?'65.5 -16.4':'-101.5 -40.6'})">${b}</g>`;
  const at=(x,y)=>`transform="translate(${((CX-x)*K).toFixed(1)} ${((y-CY)*K).toFixed(1)})"`;
  // the inside of his mouth is behind the muzzle and only shows as the jaw drops
  const mouth=()=>{const m=Q.mouth*46/K;return `<g display="${m<.5?'none':'inline'}">`+(h(`M1084 700L1222 668L1316 690C1318 ${740+m} 1300 ${760+m} 1268 ${770+m}L1150 ${772+m}C1112 ${764+m} 1092 ${748+m} 1084 700Z`,'#3a171b')+
    l(`M1084 730C1090 ${748+m} 1104 ${760+m} 1126 ${768+m}`,[5,6,4])+
    h(`M1128 ${744+m*.7}C1130 ${706+m*.55} 1170 ${700+m*.5} 1204 ${708+m*.5}C1240 ${700+m*.5} 1276 ${708+m*.55} 1280 ${744+m*.7}C1280 ${776+m} 1130 ${776+m} 1128 ${744+m*.7}Z`,'#d57a72')+
    l(`M1206 ${712+m*.55}C1204 ${730+m*.7} 1206 ${744+m*.85} 1205 ${756+m}`,[2,5,2],'#a04a4a'))+'</g>';};
  // teeth kisses: his tongue comes out and up over the nose
  const lick=()=>{const p=Q.lickAt,k=Q.lick,bx=-52,by=132+46*Q.mouth*.4,tx=-104+118*p,ty=by-12-88*k,mx=(bx+tx)/2+(p-.5)*10,my=by+10-30*k;
    const w=[26,29,24],pt=(x,y,o)=>[x+o,y];const L=[pt(bx,by,-w[0]),pt(mx,my,-w[1]),pt(tx,ty,-w[2])],R=[pt(bx,by,w[0]),pt(mx,my,w[1]),pt(tx,ty,w[2])],f=v=>v.map(n=>n.toFixed(1)).join(' ');
    const d=`M${f(L[0])}Q${f(L[1])} ${f(L[2])}C${f([tx-20,ty-26])} ${f([tx+20,ty-26])} ${f(R[2])}Q${f(R[1])} ${f(R[0])}Q${f([bx,by+16])} ${f(L[0])}Z`;
    return `<g display="${Q.lick<.03?'none':'inline'}">${P(d,INK,`stroke="${INK}" stroke-width="7"`)}${P(d,'#d57a72')}${ink(`M${f([bx,by])}Q${f([mx,my])} ${f([tx,ty+6])}`,[2,5,1],'#a04a4a')}</g>`;};
  const teeth=()=>`<g opacity="${Q.teeth}">`+h('M1132 748L1142 716L1156 748ZM1262 750L1276 718L1286 748Z','#fff3df','stroke="#2a1512" stroke-width="2.4"')+'</g>';
  // a round eyeball set in a thick dark rim; the lids are drawn by the rim, not by an almond
  // Half shut, the dark rim comes down over the eye. Shut, his tan lid rolls down over the rim itself
  // and leaves one soft dark curve, the way he sleeps.
  const lid=(x,y,b)=>{const c=y-72+144*Math.min(1,b*1.25),e=y+40*Math.max(0,(b-.55)/.45);
    return `<g display="${b<.02?'none':'inline'}">`+h(`M${x-48} ${y-60}L${x+48} ${y-60}L${x+48} ${e.toFixed(1)}Q${x} ${c.toFixed(1)} ${x-48} ${e.toFixed(1)}Z`,C.mask)+`<g opacity="${b>.6?0:1}">${l(`M${x-42} ${y-4}Q${x} ${(c-8).toFixed(1)} ${x+42} ${y-4}`,[1,4,1],'#6b5257')}</g></g>`;};
  const shut=(id,x,y,ring,b)=>{const t=Math.max(0,(b-.45)/.55);const c=(y-70+132*t).toFixed(1);
    const skin=(end,fill)=>h(ring,fill,`stroke="${fill}" stroke-width="3"`);
    return `<g display="${t?'inline':'none'}">`+clip('shut-'+id,`M${x-90} ${y-90}L${x+90} ${y-90}L${x+90} ${y-6}Q${x-8} ${c} ${x-90} ${y-6}Z`,skin(0,C.coat))+
      clip('lidlit-'+id,`M${x-90} ${y-90}L${x+90} ${y-90}L${x+90} ${y-26}Q${x-8} ${(y-70+66*t).toFixed(1)} ${x-90} ${y-26}Z`,skin(0,C.lit))+'</g>';};
  const eye=(id,x,y,o,turn=(id==='near'?-1:1)*(E.tilt+(id==='far'?E.far.tilt:0)))=>Q.asleep?asleep(id,x,y,o,turn*.6):G(uid+'eye-'+id,
    h(o.ring,C.mask)+l(o.rimLight,[1,4,1],'#6b5257')+clip('open-'+id,o.open,h(o.open,'#d9b3a5')+
      `<g id="trooper-${uid}gaze-${id}" ${at(x-Q.gaze[0]/K,y+Q.gaze[1]/K)}><circle r="${o.r}" fill="#5b2c18"/><path d="M${-o.r*.84} ${o.r*.2}A${o.r*.86} ${o.r*.86} 0 0 0 ${o.r*.84} ${o.r*.2}Q0 ${o.r*.72} ${-o.r*.84} ${o.r*.2}Z" fill="#a9622e"/><circle cy="-1" r="${o.r*.68}" fill="#120b0d"/></g>`+
      h(o.lidShade,'#1a1013','opacity=".5"')+lid(x,y,BL[id==='near'?0:1]))+
    shut(id,x,y,o.ring,BL[id==='near'?0:1])+
    `<g id="trooper-${uid}catchlight-${id}" opacity="${BL[id==='near'?0:1]>.45?0:1}" ${at(x-Q.gaze[0]*.6/K,y+Q.gaze[1]*.6/K).replace(/"$/,` rotate(${turn})"`)} fill="#fff6e6"><circle cx="-8" cy="-8.5" r="5.4"/><circle cx="8" cy="6.5" r="2.2"/></g>`);
  // Asleep: no rim, no slit. The lid lies flat over the eye and ends in one soft line of lashes.
  const asleep=(id,x,y,o,turn)=>G(uid+'eye-'+id,h(o.ring,C.coat,`stroke="${C.coat}" stroke-width="26"`)+`<g ${at(x,y).replace(/"$/,` rotate(${turn})"`)}>`+
    P('M-33-4C-24-25 20-27 33-6C20-14-20-13-33-4Z',C.lit)+P('M-34 4C-20 24 18 25 35 3C26 32-22 34-34 4Z',C.shade)+ink('M-36 0C-22 20 18 21 37-1',[3,8,9,8,3])+'</g>');
  const swing=(a,x,y)=>a?`rotate(${a.toFixed(1)} ${((CX-x)*K).toFixed(1)} ${((y+F.crown/K-CY)*K).toFixed(1)})`:'rotate(0)';
  return G(uid+'ear-far',hw(farEar,C.coat)+clipw('ear-far',farEar,hw('M1290 262C1340 270 1384 320 1398 430L1360 440L1340 330L1262 300Z',C.deep)+hw('M1346 300C1368 322 1384 356 1388 396C1376 362 1360 336 1340 318Z',C.pink))+
    lw('M1258 268C1292 236 1344 240 1380 276C1410 308 1424 362 1418 412C1410 436 1384 432 1374 408C1370 386 1360 364 1348 346',[3,7,9,9,6,3]),swing(-Q.earF,1280,290))+
  G(uid+'skull',hw(skull,C.coat)+clipw('skull',skull,
      // light falls from screen upper left
      hw('M1380 440C1372 350 1330 286 1256 252C1200 226 1140 226 1096 236C1160 244 1216 262 1262 306C1306 348 1326 392 1334 452C1346 440 1366 430 1380 440Z',C.lit)+
      hw('M1120 246C1096 270 1100 296 1118 316C1160 300 1196 296 1218 306C1206 270 1172 246 1120 246Z',C.lit)+
      hw('M915 470C905 380 950 290 1030 254C986 300 962 350 962 420C962 470 976 540 1004 588C1030 632 1040 670 1036 740L1000 740C940 660 920 560 915 470Z',C.shade)+
      // furrow of worry between the brows
      hw('M1150 300C1160 330 1168 380 1172 424C1178 392 1196 356 1212 330C1194 344 1182 352 1176 352C1170 334 1160 314 1150 300Z',C.shade)+
      hw('M1128 462C1140 512 1132 556 1106 588C1080 598 1046 606 1022 638C1016 600 1044 566 1082 548C1112 536 1126 506 1128 462Z',C.shade)+
      hw('M1226 456C1230 510 1250 544 1300 562C1326 578 1342 610 1348 640L1330 640C1312 604 1288 582 1254 570C1230 550 1220 510 1226 456Z',C.shade))+
    lw('M1130 773C1090 776 1060 762 1042 746C978 690 932 570 925 470C924 460 924 450 924 442',[2,7,9,6])+
    lw('M925 470C916 380 950 296 1030 254C1092 224 1190 220 1256 252',[6,10,7,5])+
    lw('M1242 245C1247 247 1252 250 1256 252C1322 284 1350 330 1362 378C1380 402 1384 438 1373 468C1364 506 1360 600 1330 668',[5,6,8,8,5]))+
  G(uid+'ear-near',hw('M1002 268C980 300 964 344 956 396C946 430 936 420 942 392L938 330Z',C.shade)+hw(ear,C.shade)+
    hw('M1002 268C966 246 912 252 872 290C852 310 838 336 831 364C852 342 874 332 896 334C920 312 956 296 984 292Z',C.coat)+
    hw('M898 340C868 352 848 384 850 416C858 432 872 430 882 418C890 396 906 380 930 372C936 356 924 338 898 340Z',C.deep)+
    hw('M900 356C882 364 868 384 868 404C880 388 898 376 920 370C920 362 912 354 900 356Z',C.pink)+
    lw('M1002 268C966 246 912 252 872 290C838 324 820 392 828 452C836 480 866 480 886 456',[2,8,10,9,4])+
    lw('M886 456C906 456 926 430 942 392C946 360 956 334 970 308',[4,8,5,1])+lw('M896 334C866 350 844 384 842 426',[2,6,2]),swing(Q.earN,972,300))+
  `<g id="trooper-${uid}snout" transform="translate(${(F.snout*.1433).toFixed(1)} ${(-F.snout*.9897).toFixed(1)})">${mouth()}${G(uid+'jaw',h(chin,C.mask)+clip('chin',chin,
      // frosted chin, pushed a touch forward
      h('M1134 770C1156 758 1186 754 1216 754C1248 754 1272 758 1290 766L1280 800L1140 800Z','#7a6563'))+
    l('M1104 742C1116 766 1146 780 1182 784C1224 787 1268 780 1292 762C1302 752 1308 744 1310 736',[3,7,8,8,7,3])+teeth(),`translate(${(-6*Q.mouth).toFixed(1)} ${(46*Q.mouth).toFixed(1)}) rotate(${(-3*Q.mouth).toFixed(1)})`)+
  (held?G(uid+'held',held):'')+
  G(uid+'muzzle',
    h(muz,C.coat)+clip('muz',muz,
      h('M1000 800L1030 730C1062 706 1088 664 1108 624C1118 600 1128 584 1142 574L1296 566C1310 584 1322 612 1334 640C1342 660 1352 676 1370 690L1380 800Z',C.mask)+
      h('M1144 598C1138 566 1166 540 1212 536C1254 538 1294 566 1300 596L1280 610L1150 616Z',C.white)+
      h('M1136 604L1300 594L1310 690L1122 690Z',C.mask)+
      h('M1116 640C1106 672 1090 698 1070 718C1094 718 1116 710 1136 698C1122 684 1116 664 1116 640Z',C.maskLit)+
      h('M1338 664C1348 684 1354 704 1352 724C1340 716 1328 708 1318 696C1328 688 1334 678 1338 664Z',C.maskLit)+
      h('M1040 716C1060 738 1100 732 1134 722L1120 740L1060 770L1020 770Z','#170f12'))+
    h('M1186 544C1176 508 1180 480 1188 458C1190 488 1200 504 1206 520C1212 517 1214 513 1216 508C1221 522 1229 536 1240 546C1226 552 1204 554 1186 544Z',C.white)+
    // the lower lip leads by a hair; the teeth are kept for teeth kisses
    l('M1222 692C1196 714 1160 722 1128 735C1104 747 1084 756 1066 755C1048 753 1042 736 1048 718C1044 708 1036 700 1026 696',[4,7,7,8,7,2])+
    l('M1222 692C1256 716 1294 726 1318 735C1334 741 1348 734 1350 714C1350 690 1344 662 1336 640',[4,7,8,6])+
    [[1096,694],[1080,704],[1110,702],[1326,690],[1336,704]].map(([x,y])=>`<circle cx="${((CX-x)*K).toFixed(1)}" cy="${((y-CY)*K).toFixed(1)}" r="2.8" fill="#120b0d"/>`).join(''))+
  G(uid+'nose',h('M1134 634C1134 604 1156 588 1190 584C1210 580 1240 578 1262 582C1290 586 1306 602 1308 630C1310 662 1290 678 1262 686C1250 706 1202 708 1190 692C1158 688 1134 668 1134 634Z','#241a1e')+
    h('M1296 618C1288 598 1262 592 1236 592C1206 590 1176 596 1160 612C1190 604 1216 606 1230 612C1250 604 1280 606 1296 618Z','#75656c')+
    h('M1152 648C1162 634 1186 636 1192 652C1190 668 1176 672 1166 668C1158 664 1152 658 1152 648ZM1290 642C1280 630 1256 634 1250 650C1254 664 1266 668 1276 662C1286 658 1290 650 1290 642Z','#0f090b')+
    l('M1222 664C1223 684 1223 704 1222 724',[3,6,4],'#0f090b'),'translate(-47 65) scale(.92 .9) translate(47 -81)')}${lick()}</g>`+
  // the sockets: a lit roll of lid over each eyeball, the ridge above it, a pouch below.
  // The dark smudge grows out of the inner rim and up onto the ridge; it is not an eyebrow.
  set(true,G(uid+'socket-near',
    h('M972 516C970 474 996 440 1036 432C1062 428 1086 434 1102 448C1118 466 1122 500 1114 528C1104 552 1074 566 1044 562C1012 558 984 540 972 516Z',C.shade)+
    h('M984 500C984 470 1006 446 1040 440C1066 436 1090 446 1104 464L1092 474C1070 452 1030 450 1008 474Z',C.lit)+
    smudge(true,h('M1108 506C1126 486 1130 452 1120 422C1114 402 1090 398 1076 412C1066 426 1056 432 1044 436C1072 438 1096 456 1108 506Z',C.deep)+
    h('M1062 440C1066 430 1072 424 1075 412C1080 398 1104 396 1112 412C1118 426 1114 440 1106 448C1098 440 1080 436 1062 440Z',C.mask))+
    l('M1112 538C1098 562 1066 572 1036 568C1016 564 1000 556 988 544',[1,4,1],C.deep))+
  eye('near',1048,494,{r:22.5,ring:'M980 514C994 500 998 478 1016 465C1036 452 1066 452 1084 465C1104 480 1110 506 1102 527C1092 546 1066 553 1044 549C1018 545 1002 528 980 514Z',
      open:'M1012 501C1012 480 1027 466 1048 466C1069 466 1084 480 1084 500C1084 520 1069 534 1049 534C1027 534 1012 521 1012 501Z',
      lidShade:'M1008 500C1006 460 1090 450 1088 500C1080 478 1022 474 1008 500Z',rimLight:'M1020 536C1034 544 1062 545 1078 534'}))+
  set(false,G(uid+'socket-far',
    h('M1366 446C1362 420 1340 400 1310 398C1284 398 1258 410 1246 430C1234 456 1234 484 1246 504C1262 524 1300 530 1328 520C1350 506 1364 478 1366 446Z',C.shade)+
    h('M1356 434C1348 414 1330 404 1306 404C1284 404 1264 414 1254 430L1266 438C1286 420 1318 416 1340 434Z',C.lit)+
    smudge(false,h('M1246 474C1228 452 1222 418 1230 388C1238 366 1262 364 1274 378C1284 392 1296 398 1308 402C1280 402 1254 420 1246 474Z',C.deep)+
    h('M1290 405C1284 396 1276 391 1272 379C1266 362 1242 362 1236 378C1231 392 1235 404 1243 412C1252 404 1270 400 1290 405Z',C.mask))+
    l('M1256 521C1274 534 1304 537 1330 526',[1,4,1],C.deep))+
  eye('far',1303,457,{r:21.5,ring:'M1358 442C1346 434 1340 422 1322 415C1300 409 1278 414 1264 429C1249 446 1245 474 1255 493C1269 510 1300 515 1322 507C1341 496 1346 466 1358 442Z',
      open:'M1269 463C1269 443 1283 430 1303 430C1323 430 1336 444 1336 462C1336 482 1323 496 1304 496C1283 496 1269 483 1269 463Z',
      lidShade:'M1265 462C1264 424 1342 416 1340 462C1332 442 1280 438 1265 462Z',rimLight:'M1276 500C1290 507 1314 506 1328 495'}));
}

// ---- body, drawn in the same 1430 square as Uno, on the same ground
export const place={x:262,y:252};
// where his lips close on something, in head space
export const LIPS=[-56,156];
// His favorite thing in the world
const cube=P0('M-34-14L-4-34L36-20L34 18L2 36L-34 22Z','#1f3a52','stroke="#1f3a52" stroke-width="11" stroke-linejoin="round"')+P0('M-34-14L-4-34L36-20L4 0Z','#f4fdff')+P0('M-34-14L4 0L2 36L-34 22Z','#a9dcef')+P0('M4 0L36-20L34 18L2 36Z','#6fb6d6')+P0('M-25-3L-6 4L-7 22L-25 14Z','#e3f7fd')+P0('M12 6L24-2L23 10L12 18Z','#a9dcef');
// The spine curves from the seat up; paws and rump stay planted. How far a point at height y travels.
const bowX=(bend,y)=>-bend*150*Math.pow(Math.max(0,Math.min(1.45,(905-y)/600)),1.55),bowY=(bend,x,y)=>bend*(18*Math.max(0,Math.min(1,(905-y)/500))+(430-x)*.10*Math.max(0,Math.min(1,(905-y)/500)));
// Where his head sits for a pose: one step for the lean, one for the head. The host uses this to find his mouth.
export const headPlace=({headAt=[0,0],headTurn=0,bend=0,lean=0,breath=0,rise=0,beg=0}={})=>({lean:-lean,stretch:1+.007*breath,x:place.x+headAt[0]+bowX(bend,320),y:place.y+FACE.drop+headAt[1]+bowY(bend,300,320)-rise-beg,turn:headTurn-9*bend});
// where a point on his head lands in the sitting picture, so a hand can rest on it
export function onHead([x,y],{headAt=[0,0],headTurn=0,bend=0}={}){const h=905-320,k=h/600,dx=-bend*150*Math.pow(k,1.55),dy=bend*(18+13),a=(headTurn-9*bend)*Math.PI/180,X=x-60,Y=y-130;
  return [place.x+headAt[0]+dx+60+X*Math.cos(a)-Y*Math.sin(a),place.y+FACE.drop+headAt[1]+dy+130+X*Math.sin(a)+Y*Math.cos(a)];}
// headAt/headTurn/headBig move his head; wag in degrees; breath 0..1; rib 0..1 shows the ripple over his ribs when he barks
export function trooper({drawing='',title='Trooper',behind='',tailArt='',treat=null,crumbs='',box='-385 -210 1430 1430',eyes={},face={},uid='',look={},headAt=[0,0],headTurn=0,headBig=1,wag=0,breath=0,rib=0,lean=0,front='',over='',bend=0,close=1,rise=0,beg=0,rear='',hop=0,arms='',tap=[0,0],held='',cap=''}={}){
  // tailArt: drawn instead of his resting tail. behind: under everything. treat: [x, y, turn, size] from his lips, in head space. crumbs: over everything
  // arms: drawn instead of his front legs. tap: how far each front foot [far, near] is off the floor. held: between his lips. cap: on his head
  // rear: a standing back end drawn behind him. rise: how far his front legs have straightened to stand (units)
  // bend: his spine curves to his right (screen left) from the seat up; the shoulders travel, the paws and rump stay planted
  const bx=y=>bowX(bend,y),by=(x,y)=>bowY(bend,x,y),
    nx=headAt[0]+Math.min(0,headTurn)*1.7,ny=Math.max(0,headAt[1])*.8+Math.max(0,-headTurn)*.9,up=y=>Math.max(0,Math.min(1,(345-y)/140)),
    ez=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);},Z=d=>bend||nx||ny||rise||beg?d.replace(/(-?\d*\.?\d+)[ ,]*(-?\d*\.?\d+)/g,(m,x,y)=>`${(+x+bx(+y)+nx*up(+y)).toFixed(1)} ${(+y+by(+x,+y)+ny*up(+y)-rise*ez((930-+y)/300)-beg*ez((930-+y)/300)*ez((650-+x)/250)).toFixed(1)}`):d,P=(d,q,x='')=>P0(Z(d),q,x),l=(d,w,c)=>ink(Z(d),w,c);
  const UP=`translate(430 940) rotate(${(-lean).toFixed(2)}) scale(1 ${(1+.007*breath).toFixed(4)}) translate(-430 -940)`;
  // neck, ribcage, a waist that tucks up, then the rump
  // slim neck, a plain straight back, and a chest that slants away under him
  const torso=rear?'M380 200C400 256 414 302 438 338C476 388 500 450 500 530C500 620 470 706 412 752C376 762 336 770 298 768C266 750 226 722 192 682C158 642 133 592 132 538C132 492 146 448 168 408C214 316 296 200 380 200Z':'M380 200C400 256 414 302 438 338C460 366 484 396 502 434L590 664C608 712 620 780 620 850C620 890 614 916 600 930L560 930C530 860 520 760 514 672C492 712 456 738 412 752C376 762 336 770 298 768C266 750 226 722 192 682C158 642 133 592 132 538C132 492 146 448 168 408C214 316 296 200 380 200Z';
  // Front legs. The shoulder belongs to his body; what stands clear of it is a slim, straight forearm of nearly one width, from the elbow down.
  const near='M284 600C278 660 284 706 291 748C298 796 301 836 299 866C297 884 304 898 304 914C298 926 282 936 270 952C256 964 250 982 260 991C268 997 276 995 281 991C282 1005 296 1011 309 1005C314 1004 317 1001 319 998C324 1010 342 1010 350 1000C353 997 355 993 356 989C364 994 376 988 376 975C376 956 366 940 361 920C360 906 368 898 367 878C366 846 369 814 374 786C380 770 392 760 396 744C402 716 420 690 424 650C430 610 424 580 412 556C376 536 310 540 284 600Z';
  const far='M150 590C146 650 156 706 164 752C170 796 170 822 168 846C166 864 173 876 173 888C168 899 153 908 144 920C132 931 127 946 135 954C142 960 149 958 153 955C155 967 167 972 178 967C183 966 186 963 187 960C192 970 208 970 214 961C217 958 219 955 219 951C227 955 237 950 236 939C235 922 227 910 224 894C223 882 230 874 230 856C230 830 230 800 234 774C240 762 246 752 247 738L248 640Z';
  // beg: his front end lifts off the floor by this much while he stays sitting; hips and hind feet do not move
  // tap: each front leg is {lift, reach}. The elbow stays by his ribs and only slides a little forward; the forearm folds up and
  // forward from it, toward the upper arm, and the paw hangs from the wrist. reach sets the foot down in front of him.
  const step=(E,W,o,side=1)=>{const lift=o?.lift||0,go=o?.reach||0;if(!lift&&!go)return d=>d;
    const len=Math.hypot(W[0]-E[0],W[1]-E[1]),t=Math.min(1,lift/80),e=[E[0]-(o?.up?3:14)*t-go*.22,E[1]-10*t+go*.05],w=[W[0]-lift*(o?.up?.06:.4)-go*.5*side,W[1]-lift+go*.3],a=((o?.up?-17:-34)*t+go*.12)*Math.PI/180,
      A=Math.atan2(W[1]-E[1],W[0]-E[0]),B2=Math.atan2(w[1]-e[1],w[0]-e[0]),k=Math.hypot(w[0]-e[0],w[1]-e[1])/len,sm=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);},
      turn=(x,y,c,to,g,s=1)=>{const X=(x-c[0]),Y=(y-c[1]);const al=X*Math.cos(A)+Y*Math.sin(A),ac=-X*Math.sin(A)+Y*Math.cos(A),q=A+g;return [to[0]+al*s*Math.cos(q)-ac*Math.sin(q),to[1]+al*s*Math.sin(q)+ac*Math.cos(q)];};
    return d=>d.replace(/(-?\d*\.?\d+)[ ,]*(-?\d*\.?\d+)/g,(m,x,y)=>{x=+x;y=+y;const u=sm((y-600)/(E[1]-600)),b=sm((y-E[1]+30)/70),r=sm((y-W[1]+16)/34);
      const up=[x+(e[0]-E[0])*u,y+(e[1]-E[1])*u],fo=turn(x,y,E,e,B2-A,k),pa=turn(x,y,W,w,a),p=[0,1].map(n=>(up[n]*(1-b)+fo[n]*b)*(1-r)+pa[n]*r);return p.map(n=>n.toFixed(1)).join(' ');});};
  const nearStep=step([378,748],[334,888],tap[1]),farStep=step([238,744],[200,868],tap[0],1.7);
  // thigh forward to the knee, shin folded back under it to the heel, foot forward again
  const thigh='M532 688C494 700 460 740 446 784C438 808 440 828 452 844C468 862 492 874 512 890L560 906L624 896C634 872 634 836 624 804C616 756 604 706 588 660C566 672 546 682 532 688Z';
  const foot='M512 884C494 900 458 910 439 929C426 945 431 962 447 963C455 973 473 975 485 968C497 974 513 971 521 961C556 956 602 942 628 924C642 912 642 896 628 886C592 874 544 872 512 884Z';
  const clip=(id,d,b)=>`<clipPath id="trooper-${uid}c-${id}"><path d="${Z(d)}"/></clipPath><g clip-path="url(#trooper-${uid}c-${id})">${b}</g>`;
  const tail='M590 778C634 806 674 862 740 882C812 899 892 854 924 758C928 743 941 745 940 760C928 862 842 922 756 911C684 900 640 864 590 840Z';
  return `<svg xmlns="http://www.w3.org/2000/svg"${drawing?` data-drawing="${drawing}${rear?'/standing':''}"`:''} viewBox="${box}" role="img"><title>${title}</title>
<g stroke-linejoin="round" stroke-linecap="round"${` transform="translate(430 ${(960-hop).toFixed(1)}) scale(${close.toFixed(4)}) translate(-430 -960)"`}>`+
  G('shadow',`<ellipse cx="430" cy="958" rx="370" ry="42" fill="#5b3a33" opacity=".16"/><ellipse cx="${(318-(tap[1]?.reach||0)*.8-(tap[1]?.lift||0)*.4).toFixed(1)}" cy="1000" rx="${(86-(tap[1]?.lift||0)*.35).toFixed(1)}" ry="15" fill="#5b3a33" opacity="${(.22-(tap[1]?.lift||0)*.0016).toFixed(3)}"/><ellipse cx="400" cy="932" rx="150" ry="17" fill="#5b3a33" opacity=".2"/>`)+
  behind+(rear?`<path d="${Z(torso)}" fill="${INK}" stroke="${INK}" stroke-width="15"/>`+rear:(tailArt||G('tail',P(tail,C.shade)+clip('tail',tail,P('M590 766C640 806 682 864 744 884C812 896 890 850 924 752L884 748C856 838 806 880 744 876Z',C.coat)+
      P('M880 812C892 820 900 810 908 822C918 814 930 826 960 812L954 730L888 740Z',C.white)+P('M922 826C930 800 935 776 933 754L964 748L964 826Z',C.whiteShade))+
    l('M596 782C638 808 676 862 740 882C812 899 892 854 924 758C928 743 941 745 940 760C928 862 842 922 756 911C690 902 646 868 600 845',[7,7,6,5,7,8,7]),`rotate(${wag.toFixed(2)} 600 820)`))+
  // the far hind leg is the near one again, one body-width away: its toes show past the
  // front leg, its thigh and shin show under the belly, and the floor shows everywhere else
  G('hind-far',P('M384 716L506 670L536 690L536 870L516 898C490 898 470 898 452 900C420 910 380 912 346 904C326 884 320 852 326 822C332 784 352 744 384 716Z',C.deep)+
    P('M324 842C370 866 440 872 480 860L536 850L516 898C490 898 470 898 452 900C420 910 380 912 346 904C330 888 324 864 324 842Z','#5b2d1b')+
    l('M506 882C470 902 420 914 346 905C326 884 320 852 326 822C332 784 350 750 378 726',[5,7,7,7,4])+l('M480 850C440 868 400 866 366 850',[4,5,1])+
    P('M320 872C300 884 268 890 257 905C249 918 255 931 268 931C275 938 289 939 298 933L320 936Z',C.whiteShade)+
    l('M320 872C300 884 268 890 257 905C249 918 255 931 268 931C275 938 289 939 298 933L320 936',[5,6,7,7,7])+
    l('M268 931C264 923 266 914 272 908',[5,2])+l('M298 933C291 924 292 914 297 907',[5,2])))+
  (arms?'':((P,l,clip)=>G('leg-far',P(far,C.coat)+clip('legfar',far,
      P('M250 640C226 690 212 760 212 850C210 880 208 900 212 980L290 980Z',C.shade)+
      P('M166 740C176 790 184 836 184 872C178 846 170 790 166 740Z',C.lit)+
      P('M110 926C140 912 156 924 170 916C182 926 194 912 204 920C216 912 230 920 262 914L262 990L110 990Z',C.white)+
      P('M222 917C225 932 222 948 214 962L262 990L262 914Z',C.whiteShade))+
    l('M148 640C150 684 158 720 164 752C170 796 170 822 168 846C166 864 173 876 173 888C168 899 153 908 144 920C132 931 127 946 135 954C142 960 149 958 153 955C155 967 167 972 178 967C183 966 186 963 187 960C192 970 208 970 214 961C217 958 219 955 219 951C227 955 237 950 236 939C235 922 227 910 224 894C223 882 230 874 230 856C230 830 230 800 234 774C240 762 246 752 247 736',[6,8,7,7,8,9,9,8,6,7,5])+
    l('M153 956C149 945 154 932 163 924',[7,5,1])+l('M187 961C182 948 184 934 190 924',[7,5,1])+l('M219 952C213 942 212 932 214 923',[7,5,1]),'translate(12 0)'))((d,q,x)=>P(farStep(d),q,x),(d,w,c)=>l(farStep(d),w,c),(id,d,b)=>clip(id,farStep(d),b)))+
  `<g transform="${UP}">`+G('torso',P(torso,C.coat)+clip('torso',torso,
      // one broad plane turning from the light; he is lean, so it stays quiet
      rear?P('M452 356C480 404 500 460 500 530C500 620 470 706 412 752L400 770L540 770L540 340Z',C.shade,'opacity="0"')+P('M508 560C492 640 462 700 404 744L420 780L540 760L540 560Z',C.shade):      P('M440 320C486 400 512 500 528 600C534 640 540 670 546 700L660 760L640 660L500 400Z',C.shade)+
      P('M486 560C494 596 492 628 478 656C482 626 484 594 486 560ZM508 584C516 616 512 644 498 668C502 640 506 612 508 584Z',C.shade)+
      // the white runs on under him, all the way back
      P('M340 742C420 730 482 692 520 654L516 674L500 720L400 800L340 790Z',C.whiteShade))) +
  G('bib',clip('bib',torso,
      P('M96 360L140 452C134 474 148 490 142 510C152 528 146 546 158 562C156 576 148 584 142 592L200 800L330 800C322 770 306 752 300 720C306 690 292 672 300 640C292 612 308 590 304 560C316 540 312 520 326 500L340 360Z',C.white)+
      P('M340 360L326 500C312 520 316 540 304 560C308 590 292 612 300 640C292 672 306 690 300 720L330 800L240 800L170 630C206 664 236 660 250 616C262 576 258 520 248 470L244 360Z',C.whiteShade)+
      P('M140 590C196 660 250 716 330 742L330 800L200 800Z','#a98f84')+
      // one shadow from his jaw across the neck and throat
      P('M130 360C176 430 236 462 306 448C366 432 402 380 408 306C410 270 402 240 390 210L300 180Z',C.deep)+
      P('M124 350C172 426 232 466 298 450L316 370L200 330Z','#a88d83')))+
  l('M180 385C175 394 170 402 166 410C146 448 132 492 132 538C133 592 158 642 192 682C226 722 266 750 302 767',[4,8,9,8,5])+
  (rear?'':l('M352 768C420 758 492 716 516 670',[4,8,7,3]))+
  // the ripple: three ribs and the edge of his belly tighten for a moment
  `<g opacity="${rib.toFixed(2)}">${['M452 560C462 600 456 640 436 668','M478 572C490 612 484 654 462 686','M504 592C516 632 510 676 488 706'].map(d=>l(d,[2,11,2],C.deep)).join('')}${['M440 566C450 604 444 640 426 666','M466 578C478 616 472 654 451 684','M492 598C504 636 498 676 477 704'].map(d=>l(d,[1,6,1],C.lit)).join('')}</g></g>`+
  (rear?'':  G('haunch-near',P(foot,C.coat)+clip('foot',foot,
      P('M516 946C552 938 590 922 612 904C618 896 624 888 634 880L650 980L510 990Z',C.shade)+
      P('M480 880C498 890 494 902 508 906C508 916 520 920 516 930C526 938 520 950 530 966L500 1000L400 1000L400 880Z',C.white)+P('M400 952C440 962 480 958 519 947L526 966L500 1000L400 1000Z',C.whiteShade))+
    l('M514 886C494 900 458 910 439 929C426 945 431 962 447 963C455 973 473 975 485 968C497 974 513 971 521 961C556 956 602 942 628 924C642 912 642 896 630 886',[6,8,8,8,8,8,8,10,8])+
    l('M447 963C442 953 445 943 452 936',[6,2])+l('M485 968C478 956 480 944 487 935',[6,2])+l('M521 961C514 951 513 941 517 933',[6,2])+
    P(thigh,C.coat)+clip('thigh',thigh,
      // the long ridge of muscle from hip to knee
      P('M530 640C552 700 536 772 502 818C496 834 504 846 520 856C556 878 596 886 644 884L680 650Z',C.shade)+
      P('M462 790C472 748 500 714 546 694C534 732 512 764 484 796C476 808 462 806 462 790Z',C.lit))+
    P('M556 706C548 744 530 778 504 808C524 770 540 740 556 706Z',C.deep)+
    l('M538 687C494 700 460 740 446 784C438 808 440 828 452 844C468 862 492 874 514 888',[1,6,9,8,6])+
    // the fold behind the knee, then the heel
    l('M626 868C596 872 556 862 520 838',[7,6,1])+
    l('M588 660C606 706 620 760 626 804C631 836 631 866 626 888',[8,8,9,7])))+
  (arms?arms:((P,l,clip)=>G('leg-near',P(near,C.coat)+clip('legnear',near,
      // light catches the point of his shoulder; behind the elbow the coat turns into shade
      P('M300 566C286 604 284 640 292 676C302 640 318 604 342 574C330 560 312 556 300 566Z',C.lit)+
      P('M424 640C412 690 392 716 376 744C356 776 346 830 344 890C343 930 350 970 346 1010L400 1010L440 800L450 640Z',C.shade)+
      // one long plane of light down the forearm
      P('M300 752C312 796 322 846 320 892C312 850 303 806 300 752Z',C.lit)+
      P('M240 962C272 944 290 958 304 948C316 960 328 944 340 954C352 944 362 956 374 948L400 952L400 1030L240 1030Z',C.white)+
      P('M358 951C361 968 357 984 348 1000L400 1030L400 948Z',C.whiteShade))+
    // the only line behind the leg is the elbow itself, tucked against his ribs
    l('M420 684C414 712 402 724 396 744C392 760 380 770 374 786C369 814 366 846 367 878',[1,6,9,8,7])+
    l('M284 676C285 706 287 724 291 748C298 796 301 836 299 866C297 884 304 898 304 914C298 926 282 936 270 952C256 964 250 982 260 991C268 997 276 995 281 991C282 1005 296 1011 309 1005C314 1004 317 1001 319 998C324 1010 342 1010 350 1000C353 997 355 993 356 989C364 994 376 988 376 975C376 956 366 940 361 920C360 906 368 898 367 878',[1,7,8,8,8,9,10,10,9,7,7])+
    l('M281 992C277 978 283 964 293 955',[8,5,1])+l('M319 999C313 984 315 969 322 957',[8,5,1])+l('M356 990C349 978 347 966 350 955',[8,5,1])))((d,q,x)=>P(nearStep(d),q,x),(d,w,c)=>l(nearStep(d),w,c),(id,d,b)=>clip(id,nearStep(d),b)))+
  `<g transform="${UP}">`+G('collar',clip('collar',torso,P('M140 372C186 432 240 466 302 458C360 448 396 392 408 300L452 330C438 418 384 480 314 490C242 496 178 458 130 398Z','#5a382b')+
    P('M130 398C178 458 242 496 314 490C384 480 438 418 452 330L436 318C424 402 374 464 308 473C242 480 184 442 136 384Z','#3b221c')+
    l('M130 398C178 458 242 496 314 490C384 480 438 418 452 330',[6,8,6])+l('M140 372C186 432 240 466 302 458C360 448 396 392 408 300',[4,6,4]))+
    l(rear?'M394 236C408 278 418 308 438 338':'M394 236C408 278 418 308 438 338C460 366 484 396 502 434C530 506 560 584 590 664C594 675 598 686 601 697',rear?[5,8,2]:[5,8,9,9,8])+
    G('tag',`<circle cx="232" cy="578" r="13" fill="none" stroke="${INK}" stroke-width="10"/><circle cx="232" cy="578" r="13" fill="none" stroke="#d8d0c8" stroke-width="4.5"/>`+P0('M232 588C252 588 264 602 263 620C260 640 244 650 228 646C212 642 204 626 207 610C211 595 220 588 232 588Z','#3f6aa8',`stroke="${INK}" stroke-width="6"`)+P0('M218 612C221 602 231 597 240 600C231 606 224 614 223 627C218 625 216 619 218 612Z','#9bbce2'),`translate(${(4+bx(500)).toFixed(1)} ${(-88+by(236,500)-rise-beg).toFixed(1)})`))+'</g>'+front+
  `<g transform="${UP}"><g id="trooper-head" transform="translate(${(place.x+headAt[0]+bx(320)).toFixed(1)} ${(place.y+({...FACE,...face}).drop+headAt[1]+by(300,320)-rise-beg).toFixed(1)}) rotate(${(headTurn-9*bend).toFixed(2)} 60 130) translate(20 60) scale(${headBig.toFixed(3)}) translate(-20 -60)">${head({eyes,face,uid,look,held})}<g id="trooper-${uid}bite-point" transform="translate(${LIPS.join(' ')})"/>${cap}${over}${treat?`<g class="treat" display="${treat[3]>.02?'inline':'none'}" transform="translate(${(LIPS[0]+treat[0]).toFixed(1)} ${(LIPS[1]+treat[1]).toFixed(1)})"><g transform="rotate(${treat[2].toFixed(1)}) scale(${Math.max(.001,treat[3]).toFixed(3)})">${cube}</g></g>`:''}</g></g>${crumbs}</g></svg>`;
}
