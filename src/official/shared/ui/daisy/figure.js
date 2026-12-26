// Daisy, one figure you can move: sitting, lying with her head up, and curled asleep. She is a lean tan dog with huge upright ears,
// a slightly boxy muzzle, a white tip on her tail, a purple harness and a daisy tag with a D in it.
// Her body turns about her hips, and its outline is blended in that turning frame, so she stays one size on the way down.
// Her legs are straight bones with a real elbow and wrist. At each end the approved drawing's own outline is added back.
// Numbers are the sleeping drawing's units. She faces right here. Facing left she is mirrored, with the light still on the left.
import {C,G,INK,P,S,along,band,between,clamp as cl,clip,curve,ease,hex,ink,keeper,mix,shown,trace} from './ink.js';
import {ROLL,TREAT,LIPS,head} from './head.js';
import {front,toy} from './bed.js';
const s2n=p=>p.map(([x,y,c])=>[995-x,y-571,c]);                     // the sitting drawing, mirrored
const l2n=p=>p.map(([x,y,c])=>[780+(x-780)*.92,806+(y-806)*.92,c]); // the sleeping body
const v2n=p=>p.map(([x,y,c])=>[x-30,y+230,c]);                      // and what was measured off its picture
const near=(d,[x,y])=>{let k=0,b=1e9;d.forEach((v,i)=>{const e=Math.hypot(v[0]-x,v[1]-y);if(e<b){b=e;k=i;}});return k;};
// An outline cut at landmarks, so the same point on her body has the same number in every pose.
const marks=(p,m,n=5)=>{const d=trace(p,true,14);d.pop();const at=m.map(q=>near(d,q));return at.flatMap((a,i)=>{const b=at[(i+1)%at.length],r=[];for(let k=a;;k=(k+1)%d.length){r.push(d[k]);if(k===b)break;}return along(r,n);});};
const BODY=[[288,610],[294,512],[340,414],[430,340],[545,302],[660,284],[775,274],[890,274],[1000,310],[1074,388],[1104,500],[1080,620],[1000,720],[880,742],[800,700],[740,690],[660,716],[560,730],[504,750],[462,768],[400,770],[316,700]];
const TORSO=[[118,560],[92,640],[70,720],[62,800],[74,880],[112,950],[180,992],[262,1022],[340,1056],[420,1120],[480,1260],[560,1306],[628,1300],[664,1254],[670,1150],[652,1036],[618,924],[564,824],[500,734],[446,652],[388,578],[344,530],[322,470],[300,430],[200,430]];
// ---- body
const sitB=marks(s2n(TORSO),s2n([[118,560],[62,800],[180,992],[420,1120],[560,1306],[670,1150],[564,824],[388,578],[322,470],[200,430]]));
const napB=marks(l2n(BODY),l2n([[1074,388],[1104,500],[1000,720],[800,700],[462,768],[288,610],[430,340],[775,274],[890,274],[1000,310]]));
const UPB=[...l2n(BODY).slice(0,3),[452,392],[548,336],[660,350],[762,340],[842,306],[896,274],[950,232],[1046,246],[1074,330],[1084,410],[1082,490],[1050,590],[985,664],[890,686],[800,690],...l2n(BODY).slice(15)];
const upB=marks(UPB,[[1074,330],[1082,490],[985,664],[800,690],...l2n([[462,768],[288,610],[430,340]]),[842,306],[896,274],[950,232]]);
const H0=[435,609],H1=[458,662],TH=26*Math.PI/180;
const rot=([x,y],[a,b],t)=>[x*Math.cos(t)-y*Math.sin(t)+a,x*Math.sin(t)+y*Math.cos(t)+b];
// she turns about her hips; shapes are blended in the turning frame, so nothing swells or shrinks on the way
const swing=(p,q,u)=>{const h=[mix(H0[0],H1[0],u),mix(H0[1],H1[1],u)];return p.map((v,i)=>{const a=[v[0]-H0[0],v[1]-H0[1]],b=rot([q[i][0]-H1[0],q[i][1]-H1[1]],[0,0],-TH);return rot([mix(a[0],b[0],u),mix(a[1],b[1],u)],h,TH*u);});};
const plane=(sit,np)=>(u)=>swing(s2n(sit),l2n(np),u);
const LIT=plane([[668,1120],[640,1010],[600,900],[540,780],[470,680],[450,730],[510,830],[566,950],[610,1090]],[[300,520],[360,416],[450,344],[560,300],[680,282],[640,330],[520,372],[420,450],[360,560]]);
const SH1=plane([[470,930],[400,955],[340,985],[290,1010],[380,1110],[440,1180],[380,1110],[366,1050],[396,1000],[440,950]],[[590,372],[680,392],[760,440],[800,540],[780,680],[600,700],[690,620],[716,540],[694,464],[640,406]]);
const SH2=plane([[104,620],[50,700],[30,800],[80,940],[200,1010],[134,900],[112,760]],[[960,360],[1040,350],[1130,440],[1120,640],[900,800],[960,600],[1000,470]]);
const DUP=[[884,390],[900,320],[1010,320],[1090,350],[1096,470],[1000,506],[920,470]];
const DEEPN=plane([[352,500],[336,430],[200,410],[100,500],[112,590],[214,640],[300,604]],[[770,500],[830,430],[980,430],[1090,520],[1060,680],[800,740],[740,640]]);
const DEEP=(u,v)=>between(swing(s2n([[352,500],[336,430],[200,410],[100,500],[112,590],[214,640],[300,604]]),DUP,u),DEEPN(1),v);
// ---- harness: the same three straps in both poses
const line=(p,n=8)=>{const d=trace(p,false,10),o=along(d,n-1);o.push(d.at(-1));return o;};
const NK=[line(s2n([[424,588],[390,612],[336,646],[268,680],[190,706],[116,718],[50,716]])),line(l2n([[906,236],[958,316],[1000,400],[1030,520]]))];
const SP=[line(s2n([[480,744],[430,668],[392,618]])),line(l2n([[770,292],[850,290],[930,304]]))];
const BL=[line(s2n([[522,700],[478,728],[446,770],[422,820],[386,880],[346,946],[312,1010],[288,1070]])),line(l2n([[786,240],[764,296],[748,370],[742,470]]))];
// lying head up, the neck loop crosses her chest and the belly loop runs down behind her elbow
const NKU=line([[850,296],[902,356],[985,432],[1086,484]]),BLU=line([[785,285],[762,340],[748,430],[748,530],[766,650]]);
// ---- limbs: joints first, then an outline, then the drawn outline of each approved pose is added back at its end
const bones=c=>{const o=[];c.forEach((v,i)=>{if(!i||i===c.length-1){o.push(v);return;}const a=c[i-1],b=c[i+1],la=Math.hypot(a[0]-v[0],a[1]-v[1]),lb=Math.hypot(b[0]-v[0],b[1]-v[1]),r=Math.min(58,la*.46,lb*.46),p=[v[0]+(a[0]-v[0])*r/la,v[1]+(a[1]-v[1])*r/la],q=[v[0]+(b[0]-v[0])*r/lb,v[1]+(b[1]-v[1])*r/lb];for(let s=0;s<=4;s++){const t=s/4;o.push([0,1].map(j=>(1-t)**2*p[j]+2*t*(1-t)*v[j]+t*t*q[j]));}});return o.flatMap((v,i)=>i&&Math.hypot(v[0]-o[i-1][0],v[1]-o[i-1][1])>40?[1,2,3,4,5,6].map(k=>[0,1].map(j=>mix(o[i-1][j],v[j],k/6))):[v]);};
const limb=(c,w,bony=true)=>{const d=bony?bones(c):trace(c,false,8),n=d.length-1,R=[],Lf=[];d.forEach((v,i)=>{const a=d[Math.max(0,i-1)],b=d[Math.min(n,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],h=Math.hypot(dx,dy)||1,s=i/n*(w.length-1),k=Math.min(w.length-2,Math.floor(s)),z=mix(w[k],w[k+1],s-k)/2;R.push([v[0]+dy/h*z,v[1]-dx/h*z]);Lf.unshift([v[0]-dy/h*z,v[1]+dx/h*z]);});
  const e=d[n],p=d[n-1],dx=e[0]-p[0],dy=e[1]-p[1],h=Math.hypot(dx,dy)||1,z=w.at(-1)/2;return {o:[...R,[e[0]+dx/h*z*.9,e[1]+dy/h*z*.9],...Lf],tip:R.length};};
const two=(d,tip,n=9)=>[...along(d.slice(0,tip+1),n),...along(d.slice(tip),n),d.at(-1)];
const drawn=(p,tip)=>{const d=trace(p,false,10);return two(d,near(d,tip));};
const elbow=(s,w,a,b)=>{const dx=w[0]-s[0],dy=w[1]-s[1],D=cl(Math.hypot(dx,dy),1,a+b-1),k=(a*a-b*b+D*D)/(2*D),h=Math.sqrt(Math.max(0,a*a-k*k)),l=Math.hypot(dx,dy)||1;return [s[0]+dx/l*k-dy/l*h,s[1]+dy/l*k+dx/l*h];};
const keys=(k,t)=>{let i=0;while(i<k.length-2&&t>k[i+1][0])i++;const u=ease((t-k[i][0])/(k[i+1][0]-k[i][0]));return k[i][1].map((v,j)=>mix(v,k[i+1][1][j],u));};
const SHN=[[748,318],[846,500]],SHF=[[884,300],[1000,474]];
const shoulder=(k,u)=>swing([k[0]],[k[1]],u)[0];
// near foreleg: the elbow travels forward with her shoulder and never back; the paw slides out ahead of it
const nearLeg=t=>{const u=cl(t),s=shoulder(SHN,u),A=shoulder(SHN,0),e0=elbow(A,[838,672],192,188),e1=elbow(SHN[1],[952,700],192,200),k=ease(u);
  const ex=mix(e0[0],e1[0],k),e=[ex,s[1]+Math.sqrt(192*192-(ex-s[0])**2)],fy=mix(672,700,k),dy=fy-e[1],len=mix(188,200,u),w=[e[0]+Math.sqrt(Math.max(0,len*len-dy*dy)),fy],p=[w[0]+mix(28,50,k),fy+mix(50,20,k)];return {j:[s,e,w,p],...limb([s,e,w,p],[96,104,92,80,70,60,56,62,72])};};
// Offered, her far paw comes up in front of her chest with the elbow tucked and the paw hanging from the wrist.
const OFFER=[[1030,382],[1068,452]],lift=(p,to,k)=>[mix(p[0],to[0],k),mix(p[1],to[1],k)];
const farLeg=(t,offer=0)=>{const u=cl(t),s=shoulder(SHF,u),
  w=lift(keys([[0,[922,650]],[.12,[924,650]],[.5,[1024,590]],[.9,[1116,612]],[1,[1122,622]],[2,[1122,622]]],t),OFFER[0],offer),
  p=lift(keys([[0,[944,694]],[.12,[946,694]],[.5,[1066,632]],[.9,[1166,668]],[1,[1172,680]],[2,[1174,684]]],t),OFFER[1],offer),e=elbow(s,w,mix(186,166,u),mix(184,150,u));
  return {j:[s,e,w,p],...limb([s,e,w,p],[40,70,80,76,68,60,58,66,76])};};
const NEAR=[[190,800],[146,850],[158,920],[180,990],[184,1080],[176,1160],[168.3,1226],[137.2,1250],[114.8,1280],[121.2,1304],[153.2,1314],[186.8,1312],[206,1286],[214,1236],[232,1170],[252,1090],[276,1020],[312,960],[340,880]];
const FAR=[[90,800],[66,860],[60,940],[62,1040],[56,1130],[45.9,1198],[21.4,1222],[5.6,1248],[12,1272],[45.6,1282],[79.2,1278],[96,1252],[100,1200],[112,1120],[126,1040],[150,960],[180,820]];
const TUCK=[[940,520],[900,770],[776,700],[734,672],[720,622],[732,562],[770,512],[830,480]];
const FORE=[[1020,345],[1062,340],[1100,340],[1140,352],[1176,374],[1208,398],[1232,430],[1240,464],[1228,488],[1200,498],[1168,492],[1148,470],[1140,444],[1122,424],[1092,414],[1050,412],[1020,410]];
const legOf=(rig,A,atip,D,btip,lo,hi)=>{const R0=rig(0),R2=rig(2),a=drawn(A,atip),b=drawn(D,btip),r0=two(R0.o,R0.tip),r2=two(R2.o,R2.tip);return (t,free=0)=>{const R=rig(t,free),r=two(R.o,R.tip),ka=(1-ease(t/lo))*(1-ease(free*1.4)),kb=ease((t-hi)/(2-hi));return {o:r.map((v,i)=>[v[0]+ka*(a[i][0]-r0[i][0])+kb*(b[i][0]-r2[i][0]),v[1]+ka*(a[i][1]-r0[i][1])+kb*(b[i][1]-r2[i][1])]),j:R.j};};};
const nearO=legOf(nearLeg,s2n(NEAR),s2n([[121,1304]])[0],l2n(TUCK),l2n([[900,770]])[0],.5,1.1);
const farO=legOf(farLeg,s2n(FAR),s2n([[12,1272]])[0],v2n(FORE),v2n([[1236,480]])[0],.5,.7);
// ---- hind legs hardly travel: the foot slides forward under her as she tips onto her hip
const LEG=[s2n([[490,918],[440,958],[392,1002],[362,1054],[355,1106],[366,1146],[392,1180],[425,1205],[452,1226],[440,1240],[424,1245],[407,1251],[390,1268],[383,1290],[391,1308],[416,1316],[478,1314],[540,1316],[590,1316],[614,1306],[622,1284],[608,1262],[585,1244],[562,1230],[545,1222],[560,1160],[620,1060],[560,940]]),
  v2n([[636,192],[660,202],[692,232],[712,278],[714,326],[700,364],[674,400],[654,434],[656,458],[682,468],[716,462],[748,456],[774,468],[784,492],[774,514],[746,523],[690,520],[620,526],[572,529],[546,519],[536,498],[542,470],[560,440],[584,412],[598,392],[540,400],[480,380],[520,240]])];
const pair=(a,b)=>u=>between(s2n(a),v2n(b),u);
const LS1=pair([[330,1060],[368,1080],[388,1130],[430,1180],[470,1236],[430,1250],[330,1180]],[[724,270],[690,326],[662,372],[634,420],[634,466],[690,480],[740,400]]);
const LS2=pair([[640,1290],[560,1292],[470,1292],[370,1290],[370,1330],[640,1330]],[[530,500],[600,502],[690,500],[790,498],[790,540],[530,540]]);
const LL=pair([[470,1240],[436,1254],[412,1260],[398,1270],[416,1276],[446,1268]],[[672,474],[712,470],[746,465],[764,474],[744,482],[700,484]]);
const THL=pair([[500,950],[450,985],[410,1030],[390,1084],[410,1096],[440,1046],[490,1004],[560,966]],[[640,216],[668,228],[692,264],[694,312],[674,318],[660,278],[632,248],[598,230]]);
const HIP=pair([[488,920],[530,892],[584,884]],[[640,193],[604,176],[560,176]]);
const FLANK=(u,v)=>between(swing(s2n([[540,800],[470,840],[400,900],[330,960],[300,1010],[420,1100],[400,1010],[450,950],[520,910]]),[[690,372],[762,372],[742,440],[730,520],[730,600],[690,560],[704,500],[694,440],[660,400]],u),l2n([[690,300],[770,330],[790,440],[780,540],[770,600],[730,560],[730,480],[710,430],[660,372]]),v);
const SHO=(u,v)=>between(swing(s2n([[322,722],[266,752],[226,820],[214,900],[262,880],[300,810],[340,768]]),[[850,366],[884,396],[872,460],[846,530],[812,566],[800,500],[816,424]],u),l2n([[880,330],[920,370],[910,440],[900,520],[870,540],[850,470],[860,400]]),v);
const T1=[pair([[414,1262],[399,1280],[398,1310]],[[742,474],[760,480],[780,482]]),pair([[438,1260],[421,1282],[424,1315]],[[734,486],[752,496],[776,502]]),pair([[461,1260],[448,1284],[451,1314]],[[722,496],[738,507],[756,519]])];
const FF=pair([[500,1170],[410,1188],[370,1202],[334,1216],[312,1240],[308,1268],[322,1292],[350,1299],[430,1296],[510,1290]],[[590,430],[640,420],[680,410],[718,402],[748,411],[763,434],[755,458],[726,470],[640,474],[590,474]]);
const T2=[pair([[334,1246],[322,1262],[322,1290]],[[728,424],[744,430],[761,430]]),pair([[354,1244],[342,1264],[344,1297]],[[724,438],[740,446],[758,450]]),pair([[374,1246],[364,1268],[366,1298]],[[714,450],[728,458],[742,464]])];
// ---- tail: one length, swept round the front of her
const TAILN=[[287,600],[291,700],[330,772],[430,822],[540,838],[630,824],[704,790],[630,778],[550,776],[460,760],[390,716],[360,650]];
const tailRig=(k,wag=0)=>{const a0=[118,66,24,6,-16],a1=[92,58,22,4,-14],p=[[mix(372,322,k),mix(660,640,k)]];for(let i=0;i<5;i++){const a=(mix(a0[i],a1[i],k)+wag*(i+1)*.35)*Math.PI/180,q=p.at(-1),l=[92,92,92,88,70][i];p.push([q[0]+Math.cos(a)*l,q[1]+Math.sin(a)*l]);}return limb(p,[76,66,60,52,38,6],false);};
const tailB=(()=>{const d=trace(l2n(TAILN),false,10);return two([...d].reverse(),d.length-1-near(d,l2n([[704,790]])[0]));})();
const tr1=(()=>{const r=tailRig(1);return two(r.o,r.tip);})();
const tailO=(k,wag)=>{const r=tailRig(k,wag),o=two(r.o,r.tip),kb=ease((k-.6)/.4);return o.map((v,i)=>[v[0]+kb*(tailB[i][0]-tr1[i][0]),v[1]+kb*(tailB[i][1]-tr1[i][1])]);};
const slice=(o,a,b)=>{const n=o.length-1;return o.slice(Math.round(a*n),Math.round(b*n)+1);};
const SITN=[[[142,1266],[127.6,1282],[129,1309]],[[161,1266],[150,1284],[151.6,1315]],[[180.4,1266],[171.6,1286],[174,1315]]].map(s2n);
const SITF=[[[31.2,1238],[18.4,1252],[20,1278]],[[50.4,1238],[38.8,1254],[40.4,1283]],[[69.6,1238],[60.8,1256],[63.2,1282]]].map(s2n);
const f1=v=>v.toFixed(1),f3=v=>v.toFixed(3),SITC=s2n([[128,540],[106,640],[96,690],[150,668],[186,600],[200,540]]);
// Facing left, the light falls on her chest and leaves her back in shade.
const CHESTLIT=s2n([[110,560],[70,700],[56,820],[80,900],[130,930],[120,830],[126,730],[160,650]]),BACKSHADE=s2n([[360,560],[440,660],[520,780],[580,900],[616,1040],[600,1200],[580,1320],[720,1320],[720,1000],[560,720],[400,560]]);
const TOE=[[[1220,446],[1229,462],[1226,484]],[[1196,452],[1206,472],[1204,495]],[[1172,456],[1182,474],[1180,493]]].map(v2n);
// The shaded side of a limb: between its back edge and a line partway across it.
const shade=(o,z)=>{const n=(o.length-1)/2,R=o.slice(0,n+1),B=o.slice(n).reverse();return [...B,...B.map((p,i)=>{const w=z*ease((i/n-.12)/.4);return [mix(p[0],R[i][0],w),mix(p[1],R[i][1],w)];}).reverse()];};
// Three lines make four toes. They always reach the edge of the paw.
const toes=(o,sit,atSit,rest,atRest,over=0)=>{const n=(o.length-1)/2,d=trace(o.slice(n-2,n+3),false,12),w=[(o[n-3][0]+o[n+3][0])/2,(o[n-3][1]+o[n+3][1])/2];return [.27,.49,.7].map((f,i)=>{const q=d[Math.round((f+over)*(d.length-1))],dx=w[0]-q[0],dy=w[1]-q[1],h=Math.hypot(dx,dy)||1,l=[[q[0]+dx/h*42,q[1]+dy/h*42],[q[0]+dx/h*19,q[1]+dy/h*19],q];return ink(atRest?between(l,rest[i],atRest):atSit?between(l,sit[i],atSit):l,[1,6,8]);}).join('');};
const petal=(i,x)=>`<ellipse cy="-31" rx="11.5" ry="18" transform="rotate(${i*40})" ${x}/>`,nine=[...Array(9).keys()];
const FLOWER=nine.map(i=>petal(i,`fill="${INK}" stroke="${INK}" stroke-width="13"`)).join('')+nine.map(i=>petal(i,'fill="#fffaf0" stroke="#cdbfae" stroke-width="2.5"')).join('')+`<circle r="21" fill="#f6c02e" stroke="${INK}" stroke-width="5"/>`;
/** Her tag: a daisy with a D in the middle. */
export const flower=place=>`<g transform="${place}">${FLOWER}<path d="M-8 -12H-1C16 -12 16 12 -1 12H-8Z" fill="none" stroke="${INK}" stroke-width="6.5" stroke-linejoin="round"/></g>`;
/** How far down she is, as one number: 0 sitting, 1 lying with her head up, 2 asleep. */
const depth=({down,nap})=>ease(down)+cl(nap);
// `lean` tips everything above her planted feet, in degrees. Her head goes with it.
const slant=pose=>Math.tan((pose.lean??0)*Math.PI/180);
/** Where her head is: x, y, turn in degrees, and which way it faces. Dogs who face left count forward as negative, so she does too. */
export function headPlace(pose,left=false){
  const [dx,dy,turn]=pose.head,t=depth(pose),u=cl(t),v=cl(t-1),lift=pose.breath*3;
  if(left)return [194.3+dx,408.4+dy-lift,turn,1];
  const hp=swing([[801,-163]],[[1002,240]],u)[0],y=mix(hp[1],584,ease(v))+dy-lift*(1-v)+lift*v;
  return [mix(hp[0],892,ease(v))-dx+slant(pose)*(550-y),y,mix(mix(0,9,u),-22,ease(v))-turn,cl(ease(v*1.1)+(pose.turn??0))];
}
export const HEAD={scale:.485,middle:[400,740],lips:k=>[mix(800-LIPS[0],LIPS[0],k),LIPS[1]],treat:TREAT};
export {area,nearO as nearLeg,farO as farLeg,depth};
const area=p=>Math.abs(p.reduce((s,v,i)=>{const w=p[(i+1)%p.length];return s+v[0]*w[1]-w[0]*v[1];},0)/2);
/** The outline of her body, breathing included. */
export function bodyAt(t,breath=0){
  const u=cl(t),v=cl(t-1);let b=swing(sitB,upB,u);if(v)b=between(b,napB,ease(v));
  const cx=mix(560,640,u),cy=mix(520,680,u),low=mix(700,760,u);
  return b.map(([x,y])=>{const k=breath*.012*cl((low-y)/300);return [x+(x-cx)*k*.5,y+(y-cy)*k];});
}
const kept={right:keeper(),left:keeper()};
/** All of her. `bed` is how much of her bed is showing, and `withToy` whether her flamingo is there. Always the same pieces in the same order. */
export function daisy(pose,{left=false,bed=0,withToy=false,hat='',held='',tail='',behind='',over=''}={}){
  const keep=kept[left?'left':'right'],t=depth(pose),u=cl(t),v=cl(t-1),ev=ease(v),body=bodyAt(t,pose.breath),d=curve(body),at=f3(t);
  const strap=(q,parts)=>{const p=q[2]?between(swing(q[0],q[2],u),q[1],ease((v-.6)/.4)):swing(q[0],q[1],u);return band(p,mix(50,46,u),INK)+band(p,mix(36,33,u),C.strap)+parts.map(([a,b,c,e,f])=>{const A=mix(a,c,u),Z=mix(b,e,u);return band(p,mix(36,33,u),f,A,Math.max(A+.02,Z));}).join('');};
  const harness=keep('harness',at,()=>strap(SP,[])+strap([...BL,BLU],[[.3,.5,.35,.7,C.strapLit],[.5,.64,.7,.72+.08*(1-v),C.lime],[.8,1,.9+.1*v,1,C.strapDark]])+strap([...NK,NKU],[[.18,.4,.3,.6,C.strapLit],[.76,.92,.98,1,C.strapLit]]));
  const buckle=keep('buckle',at,()=>{const q=swing(NK[0],NKU,u),b=mix(.62,.72,u)*(q.length-1),k=Math.min(q.length-2,Math.floor(b)),[x,y]=between([q[k]],[q[k+1]],b-k)[0],r=Math.atan2(q[k+1][1]-q[k][1],q[k+1][0]-q[k][0])*180/Math.PI,box='x="-23" y="-29" width="46" height="58" rx="8" fill="none"';
    return `<g display="${shown(v<=.6)}" transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(r)})"><rect ${box} stroke="${INK}" stroke-width="17"/><rect ${box} stroke="#d9b25c" stroke-width="7"/></g>`;});
  const [ring,fl]=swing(s2n([[470,738],[482,802]]),l2n([[766,312],[704,340]]),u),k=f3(mix(1,.92,u));
  const tag=G('tag',`<g transform="translate(${ring.map(f1)}) scale(${k})"><circle r="14" fill="none" stroke="${INK}" stroke-width="13"/><circle r="14" fill="none" stroke="${C.metal}" stroke-width="6"/></g>${flower(`rotate(${f1(left?-pose.swing:pose.swing)} ${ring.map(f1).join(' ')}) translate(${fl.map(f1)}) rotate(${f1(mix(6,24,u))}) scale(${left?-k:k} ${k})`)}`);
  const offer=pose.beg*(1-ease(u*2)),{o:far,j:[,,,toe]}=farO(t,offer),nearLeg=nearO(t).o,nd=curve(nearLeg);
  // Her far leg comes round in front of her chest as her head goes down. A curtain brings it in from the paw end, so it is never see-through.
  const farArt=id=>keep('far-'+id,at+f3(offer),()=>S(far,hex(C.shade,C.coat,ease(t/.8)))+clip('far-'+id,curve(far),S(shade(far,.45),C.shade))+ink(slice(far,.05,.95),[3,11,12,13,14,14,14,12,11,10,3])+toes(far,SITF.map(p=>p.map(([x,y])=>[x+toe[0]-944,y+toe[1]-694])),(1-ease(t/.35))*(1-ease(offer*2)),TOE,ease((t-.7)/1.3),-.13*offer));
  const nearArt=keep('near',at,()=>S(nearLeg,C.coat)+clip('near',nd,S(shade(nearLeg,.42),C.shade))+ink(slice(nearLeg,.1,.93),[1,10,12,13,14,14,14,13,12,11,3])+toes(nearLeg,SITN,1-ease(t/.35),TOE,0));
  const hind=keep('hind',at,()=>{const leg=between(LEG[0],LEG[1],u),ff=FF(u);return G('hind-far',S(ff,C.shade)+ink(ff.slice(1,-1),[3,8,11,12,13,12,11,8])+T2.map(f=>ink(f(u),[1,5,6])).join(''))+
    G('hind-near',S(leg,C.coat)+clip('leg',curve(leg),S(LS1(u),C.shade)+S(LS2(u),C.shade)+S(LL(u),C.lit)+S(THL(u),C.lit))+ink(HIP(u),[8,6,1])+ink(leg.slice(0,25),[8,11,13,14,15,14,13,12,11,11,12,12,13,13,13,12,11,11,12,13,13,12,10,6,1])+T1.map(f=>ink(f(u),[1,5,6])).join(''));});
  const brush=tail||keep('tail',f3(pose.wag),()=>tailArt(tailO(1,pose.wag)));
  const hd=headPlace(pose,left),facing=hd[3],out=left?1:-1;
  const face=keep('head',JSON.stringify([pose.yawn,pose.fold,facing,pose.blink,pose.gaze,pose.ear,pose.brow,pose.mouth,pose.tongue,pose.treat,pose.ears])+hat+held,()=>{const [a,b]=pose.ears??[0,0],e=pose.ear;
    // `ear` brings both ears up and together. They are big, so a little goes a long way.
    return head({k:facing,lid:pose.blink,ears:left?[ROLL+e*.7+a,-e+b]:[e+b,-e*.7-a],gaze:[pose.gaze[0]*out,pose.gaze[1]],brow:pose.brow,mouth:pose.mouth,tongue:pose.tongue,treat:pose.treat,hat,held,yawn:pose.yawn??0,fold:pose.fold??0});});
  const sl=slant(pose),flip=art=>`<g transform="matrix(${left?'-1 0 0 1 995 571':`1 0 ${(-sl).toFixed(4)} 1 ${(sl*700).toFixed(1)} 0`})">${art}</g>`;
  return flip(behind+G('leg-far',farArt('b'))+
      G('body',P(d,C.coat)+clip('body',d,S(left?CHESTLIT:LIT(u),C.lit)+S(FLANK(u,ev),C.shade)+S(SH1(u),C.shade)+S(left?BACKSHADE:SH2(u),C.shade)+S(DEEP(u,ev),C.deep)+S(SITC,C.cream,`opacity="${f3(Math.max(0,1-u/.6))}"`)+harness)+ink([...body.slice(20),...body.slice(0,21)],[12,14,14,14,14,14,14,14,14,14,13,13,13,12,11,10,12])+buckle+tag)+
      G('leg-near',nearArt+clip('shoulder',d,S(SHO(u,ev),C.lit)))+hind+G('tail',brush))+
    (bed?`<g opacity="${bed}">${front}</g>`:'')+
    flip(`<mask id="daisy-curtain" maskUnits="userSpaceOnUse" x="-60" y="-540" width="1420" height="1600"><rect x="-60" y="-540" width="1420" height="1600" fill="#fff"/><path d="${d}" fill="#000" stroke="#000" stroke-width="10"/><path d="${nd}" fill="#000" stroke="#000" stroke-width="10"/><rect x="${f1(mix(1110,960,ease((v-.45)/.5)))}" y="300" width="500" height="600" fill="#fff" display="${shown(v>.45)}"/></mask><g id="daisy-arm" display="${shown(t>.25)}" mask="url(#daisy-curtain)">${farArt('f')}</g>`)+
    (withToy?`<g transform="translate(${f1(pose.toy?.[0]??0)} ${f1(3*ev-3+(pose.toy?.[1]??0))}) rotate(${f1(pose.toy?.[2]??0)} 900 860)">${toy}</g>`:'')+over+
    G('head',face,`translate(${f1(hd[0])} ${f1(hd[1])}) rotate(${hd[2].toFixed(2)}) scale(${HEAD.scale}) translate(-400 -740)`);
}
/** Her tail as an outline from tailO, with its white tip. */
function tailArt(o){
  const n=(o.length-1)/2,R=o.slice(0,n+1),B=o.slice(n).reverse(),a=R.slice(-3)[0],b=B.slice(-3)[0],tip=o[n],low=R.map((p,i)=>{const w=mix(1,.62,ease(i/5));return [mix(p[0],B[i][0],w),mix(p[1],B[i][1],w)];});
  return S(o,C.coat)+clip('tail',curve(o),S([...B,...low.reverse()],C.shade)+S([[...a,1],[...tip,1],[...b,1],[mix(mix(a[0],b[0],.5),tip[0],.35),mix(mix(a[1],b[1],.5),tip[1],.35),1]],C.white))+ink(slice(o,.06,1),[2,9,10,10,10,11,12,13,13,13,13,13,13]);
}
