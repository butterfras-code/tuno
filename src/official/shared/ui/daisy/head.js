// Daisy's head. It turns from facing right (k 0) to facing left (k 1), and every shape is matched point for point on the way,
// so she passes through a true front view. Facing left is the drawing. Facing right is its mirror, with the light kept on the left.
import {C,INK,P,S,along,between,clip,curve,hex,ink,mix,poly,shown,trace} from './ink.js';
const M=p=>p.map(([x,y,c])=>[800-x,y,c]),N=36;
const turned=p=>{let s=0;p.forEach((v,i)=>{const w=p[(i+1)%p.length];s+=v[0]*w[1]-w[0]*v[1];});return s>0?p:[...p].reverse();};
const mid=p=>[0,1].map(i=>p.reduce((s,v)=>s+v[i],0)/p.length),near=(d,[x,y])=>{let k=0,b=1e9;d.forEach((v,i)=>{const e=Math.hypot(v[0]-x,v[1]-y);if(e<b){b=e;k=i;}});return k;};
const loop=p=>turned(trace(p,true,14).slice(0,-1));
// An outline cut at landmarks, with the same number of points between each pair.
const pinned=(p,m,n)=>{const d=loop(p),at=m.map(q=>near(d,q));return at.flatMap((s,i)=>{const t=at[(i+1)%at.length],r=[];for(let k=s;;k=(k+1)%d.length){r.push(d[k]);if(k===t)break;}return along(r,n);});};
const shape=(a,b,la,lb)=>{
  if(la){const A=pinned(a,la,12),B=pinned(b,lb,12);return k=>between(A,B,k);}
  const even=p=>{const d=loop(p);return along([...d,d[0]],N);},B=even(b),ca=mid(even(a)),cb=mid(B);let A=even(a),best=0,e=1e18;
  // Start both outlines from the matching point, or the shape would spin as she turns.
  for(let s=0;s<N;s++){let z=0;for(let i=0;i<N;i++){const q=A[(i+s)%N];z+=(q[0]-ca[0]-B[i][0]+cb[0])**2+(q[1]-ca[1]-B[i][1]+cb[1])**2;}if(z<e){e=z;best=s;}}
  A=A.map((_,i)=>A[(i+best)%N]);return k=>between(A,B,k);};
const wide=(w,i)=>{const s=i/19*(w.length-1),j=Math.min(w.length-2,Math.floor(s));return mix(w[j],w[j+1],s-j);};
const stroke=(a,b,wa,wb)=>{const A=along(trace(a,false,12),20,true),B=along(trace(b,false,12),20,true);return (k,f)=>ink(between(A,B,k),A.map((_,i)=>mix(wide(wa,i),wide(wb,i),k)),f,true);};
const rv=p=>[...p].reverse(),both=p=>shape(M(p),p),F=(p,f)=>P(poly(p),f);
const spin=(p,a,[cx,cy])=>p.map(([x,y,c])=>{const t=a*Math.PI/180,dx=x-cx,dy=y-cy;return [cx+dx*Math.cos(t)-dy*Math.sin(t),cy+dx*Math.sin(t)+dy*Math.cos(t),c];});
// ---- ears: one stands straight up, the other leans out
const up=[[150,560,1],[118,480],[106,380],[112,250],[138,140],[183,58,1],[225,105],[275,200],[315,300],[352,400,1],[250,520]],out=[[610,500,1],[720,462],[850,404],[950,372],[1034,366,1],[1018,480],[962,590],[868,690],[770,752],[668,786,1],[620,640]];
const upIn=[[160,540],[134,440],[132,330],[146,220],[186,104,1],[226,180],[268,280],[300,380],[240,470]],outIn=[[640,540],[740,488],[880,424],[1012,390,1],[990,486],[930,588],[840,676],[740,730],[690,700]];
const upPale=[[186,120,1],[214,190],[250,280],[276,372],[232,420],[198,330],[180,220]],outPale=[[800,486],[900,436],[1000,398,1],[972,500],[900,596],[806,640],[782,560]];
const upDeep=[[150,560],[128,440],[140,330],[166,420],[214,470],[250,440],[230,560]],outDeep=[[640,540],[730,520],[748,586],[772,650],[846,672],[760,740],[650,770]];
// Asleep, the upright ear has rolled over by this much.
export const ROLL=34;
const UPAT=[250,470],R=p=>spin(p,-ROLL,UPAT),pts=(p,...i)=>i.map(k=>p[k].slice(0,2));
const lEar={o:shape(M(out),R(up),pts(M(out),9,4,0),pts(R(up),0,5,9)),i:shape(M(outIn),R(upIn),pts(M(outIn),7,3,0),pts(R(upIn),0,4,7)),p:shape(M(outPale),R(upPale),pts(M(outPale),6,2,4),pts(R(upPale),4,0,2)),d:shape(M(outDeep),R(upDeep))};
const rEar={o:shape(M(up),out,pts(M(up),9,5,0),pts(out,0,4,9)),i:shape(M(upIn),outIn,pts(M(upIn),7,4,0),pts(outIn,0,3,7)),p:shape(M(upPale),outPale,pts(M(upPale),2,0,4),pts(outPale,4,2,6)),d:shape(M(upDeep),outDeep)};
// ---- skull, down to her upper lips. Her lower jaw is a separate, much narrower piece behind it.
const SK=[[150,545],[205,462],[285,408],[370,392],[455,402],[550,444],[630,506],[664,590],[676,700],[668,800],[642,886],[594,948],[536,992],[482,1034],[438,1078],[384,1102],[326,1098],[274,1076],[232,1044],[188,1026],[146,1036],[104,1050],[62,1048],[32,1024],[38,940],[74,846],[110,750],[118,640]];
const facing=(p,chin,cheek)=>{const m=q=>[800-q[0],q[1]];return shape(M(p),p,[[630,506],[370,392],[150,545],[110,750],[38,940],chin,cheek,[482,1034],[668,800]].map(m),[[150,545],[370,392],[630,506],[668,800],[482,1034],cheek,chin,[38,940],[110,750]]);};
const skull=facing(SK,[62,1048],[384,1102]);
const HOLLOW=[[380,760],[418,690],[488,652],[560,660],[590,716],[560,790],[490,812],[430,830]],HOLLOW2=[[150,600],[196,556],[250,570],[276,630],[262,690],[210,700],[150,670]];
const planes=[
 [shape([[600,430],[640,520],[636,640],[650,760],[690,850],[716,940],[724,1040],[700,1140],[820,1140],[840,900],[760,600]],[[690,470],[570,440],[600,560],[606,700],[590,810],[540,900],[470,960],[440,1040],[380,1140],[520,1140],[720,960],[740,700]]),C.shade],
 [shape([[176,560],[220,480],[300,425],[410,398],[480,414],[400,450],[320,500],[262,566],[214,620]],[[130,640],[180,520],[270,434],[372,404],[440,414],[350,456],[268,520],[214,556],[160,600]]),C.lit],
 [both([[292,640],[330,560],[396,500],[436,470],[404,548],[372,606],[330,650]]),C.shade],
 [both([[196,770],[240,716],[300,690],[352,700],[340,748],[290,790],[240,824],[184,820]]),C.lit],
 [shape(M(HOLLOW2),HOLLOW),C.shade],[shape(M(HOLLOW),HOLLOW2),C.shade],
 [both([[20,1090],[24,960],[70,880],[128,850],[320,846],[380,872],[420,930],[428,1010],[410,1150]]),'#e0b071'],
 [both([[366,850],[420,900],[436,970],[430,1140],[540,1140],[620,960],[560,880],[470,830]]),'side'],
 [both([[112,880],[130,850],[320,870],[334,930],[318,984],[286,1026],[262,1074],[222,1048],[186,1022],[150,1036],[120,1040],[112,990],[104,936]]),'#b48a5e'],
 [both([[132,900],[300,900],[304,960],[270,1000],[232,1040],[210,1036],[186,1020],[160,1032],[142,1000],[130,950]]),'#8b6750']];
const NOSE=[[134,866],[158,832],[206,824],[262,842],[304,880],[308,926],[272,962],[216,980],[172,962],[142,916]],nose=both(NOSE),tick=both([[408,470,1],[430,458],[446,478],[452,520,1],[428,500]]);
const nLit=shape([[500,874],[530,842],[590,826],[650,838],[664,858],[600,858],[540,880]],[[140,860],[170,836],[214,830],[270,852],[300,884],[250,876],[196,866]]),nLow=both([[140,930],[200,944],[260,944],[310,920],[300,1000],[150,1000]]);
const h1=[[146,890],[158,868],[178,874],[182,898],[164,914]],h2=[[222,916],[246,898],[278,908],[276,936],[244,944]],hl=shape(M(h2),h1),hr=shape(M(h1),h2);
const sPh=stroke(M([[190,972],[186,1022]]),[[190,972],[186,1022]],[8,10],[8,10]),sNo=stroke(M([[198,900],[196,940],[192,976]]),[[198,900],[196,940],[192,976]],[3,7,9],[3,7,9]);
// ---- lower jaw, facing left: a wedge about half as wide as her muzzle. Shut, only her pale chin shows under her lips.
const JAW=[[[96,1000],[108,1050],[142,1080],[190,1098],[240,1104],[286,1096],[318,1070],[290,1000]],[[96,1010],[108,1104],[146,1170],[200,1202],[258,1194],[308,1148],[350,1082],[370,1010]]];
const GAP=[[[108,1006],[118,1040],[150,1060],[196,1076],[250,1082],[290,1078],[310,1060],[290,1000]],[[112,1010],[124,1086],[156,1138],[204,1164],[252,1156],[294,1118],[332,1066],[350,1010]]];
// Wide open in a yawn: the jaw swings down and back from its hinge, still narrower than her muzzle, and her tongue curls up at the tip.
const YAWN={jaw:[[112,1000],[122,1130],[150,1250],[206,1312],[276,1306],[340,1236],[386,1130],[404,1000]],gap:[[126,1000],[140,1124],[166,1220],[210,1266],[268,1260],[322,1204],[362,1112],[384,1000]],
  tongue:[[176,1236],[150,1180],[168,1136],[204,1152],[250,1180],[306,1150],[318,1200],[262,1262]]};
// Which point of the mirrored jaw each point of the jaw came from, so it turns with her face.
const SIDES=[6,5,4,3,2,1,0,7];
// Her tongue rests inside, then comes out over her lip.
const TONGUE=[[[142,1110],[200,1080],[262,1088],[300,1104],[270,1130],[220,1140],[184,1140],[150,1130]],[[142,1090],[206,1076],[276,1088],[290,1130],[264,1188],[240,1250],[196,1274],[154,1238]]];
/** The middle of her bite, in the head's space, facing left. */
export const LIPS=[196,1080];
const BISCUIT='<path d="M-52 -17C-70 -44 -96 -17 -78 0C-96 21 -67 37 -52 11H52C70 38 96 13 78 0C96 -19 67 -36 52 -11Z" fill="#ec9945" stroke="#542519" stroke-width="8"/><path d="M-50 -7H46" fill="none" stroke="#ffd58f" stroke-width="7"/><path d="M-26 4h0M0 4h0M26 4h0" fill="none" stroke="#a85a30" stroke-width="8"/>';
/** The treat is drawn this much larger than her head's own units. */
export const TREAT=2;
// Her eyes, measured from her photographs: small, dark almonds that climb from her nose to her cheekbones by the same amount on
// both sides of her face. `roll` is how far her head is tipped, and `away` narrows the eye on the side that turns from us.
const SLANT=30;
function eye(id,x,y,r,roll,away,side,{lid,gaze,brow}){
  const flip=side<0,tilt=-side*SLANT,w=r*1.3,h=r,q=p=>flip?p.map(([a,b,c])=>[-a,b,c]):p,o=[[-w,h*.24,1],[-w*.6,-h*.42],[w*.02,-h*.7],[w*.6,-h*.56],[w*1.0,-h*.02,1],[w*.58,h*.6],[-w*.05,h*.78],[-w*.62,h*.62]],rim=q(o.map(([a,b,c])=>[a*1.2,b*1.24-(b<0?3:0),c]));
  // Where she looks is given on the page, so undo the slant.
  const g=rad(-tilt-roll),look=[gaze[0]*Math.cos(g)-gaze[1]*Math.sin(g),gaze[0]*Math.sin(g)+gaze[1]*Math.cos(g)];
  const asleep=lid>=.97,l=Math.min(.95,lid),edge=-h*1.1+l*h*1.75,low=-h*.95+l*h*2,od=curve(q(o)),rd=curve(rim);
  return `<g id="daisy-eyeset-${id==='r'?'near':'far'}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${roll.toFixed(1)}) scale(${away.toFixed(3)} 1) rotate(${tilt.toFixed(1)})"><g display="${shown(!asleep)}">`+P(rd,INK)+clip('open-'+id,od,P(od,'#7d5140')+
      `<g id="daisy-gaze-eye-${id}" transform="translate(${(look[0]*3).toFixed(1)} ${(look[1]*3).toFixed(1)})"><circle r="${(r*1.16).toFixed(1)}" fill="#3a1d12"/><path d="M${(-r*.72).toFixed(1)} ${(r*.28).toFixed(1)}Q0 ${(r*1.25).toFixed(1)} ${(r*.72).toFixed(1)} ${(r*.28).toFixed(1)}Q0 ${(r*.62).toFixed(1)} ${(-r*.72).toFixed(1)} ${(r*.28).toFixed(1)}Z" fill="#8a5025"/><circle r="${(r*.74).toFixed(1)}" fill="#120a0a"/></g>`+
      S([[-w*1.2,-h*1.2],[w*1.2,-h*1.2],[w*1.1,-h*.3],[0,-h*.62],[-w*1.1,-h*.1]],'#120a0a','opacity=".55"'))+
    `<g transform="rotate(${(-tilt).toFixed(1)}) scale(${(1/away).toFixed(3)} 1) rotate(${(-roll).toFixed(1)}) translate(${(gaze[0]*2.4).toFixed(1)} ${(gaze[1]*2.4).toFixed(1)})" fill="#fff6e6"><circle cx="${(-r*.34).toFixed(1)}" cy="${(-r*.2).toFixed(1)}" r="${(r*.24).toFixed(1)}"/><circle cx="${(r*.34).toFixed(1)}" cy="${(r*.3).toFixed(1)}" r="${(r*.1).toFixed(1)}"/></g>`+
    ink(q([[-w*1.15,-h*.42],[-w*.5,-h*1.02-brow*2],[w*.1,-h*1.16-brow*2],[w*.8,-h*.96-brow],[w*1.2,-h*.5]]),[2,7,2],C.deep)+
    `<g display="${shown(lid>.02)}">`+clip('lid-'+id,rd,S([[-w*1.6,-h*2.4],[w*1.6,-h*2.4],[w*1.6,edge],[0,low],[-w*1.6,edge]],C.coat)+ink([[-w*1.5,edge],[0,low],[w*1.5,edge]],[8,13,8]))+'</g></g>'+
    // Shut: a full round lid with one dark lash line, sitting in the same hollow.
    `<g display="${shown(asleep)}" transform="translate(0 8)">`+S(q([[-w*1.1,-h*.1],[-w*.5,-h*.8],[w*.3,-h*.85],[w*1.05,-h*.2],[w*.6,h*.5],[-w*.4,h*.55]]),C.coat)+ink(q([[-w*1.15,-h*.02],[-w*.6,h*.42],[w*.05,h*.58],[w*.7,h*.4],[w*1.2,-h*.12]]),[5,13,15,14,5])+'</g></g>';
}
const freckles=[[366,968],[398,1000],[352,1014],[88,948],[80,980]],freckles0=[[712,948],[720,980],[694,1000],[402,1000],[448,1014]];
/** `ears` are degrees added to the ear on screen left and the one on screen right. `hat` is anything she wears, `held` anything in her lips. */
export function head({k=0,lid=0,ears=[0,0],gaze=[0,0],brow=0,mouth=0,tongue=0,treat=[0,0,0,0],hat='',held='',yawn=0,fold=0}={}){
  // `fold` lays an ear back: it swings out and down, and shortens as it turns away from us.
  const ear=(E,id,[cx,cy],a)=>{const o=E.o(k),s=id==='ear-l'?-1:1,g=1-.24*fold;return `<g transform="translate(${(-s*52*fold).toFixed(1)} ${(46*fold).toFixed(1)}) rotate(${(a+s*fold*(s<0?46*(1-k)+34*k:46*k+62*(1-k))).toFixed(2)} ${cx} ${cy}) translate(${cx} ${cy}) scale(${g.toFixed(3)}) translate(${-cx} ${-cy})">`+F(o,C.coat)+clip(id,poly(o),F(E.i(k),C.earIn)+F(E.p(k),C.earPale)+F(E.d(k),C.earDeep))+ink(o.slice(0,28),[8,15,17,14,16,19,17,14,8],INK,true)+'</g>';};
  const sk=skull(k),sd=poly(sk),face=(p,order)=>{const m=M(p);return between(order?order.map(i=>m[i]):m,p,k);};
  const wide=(p,q)=>yawn?between(p,q,yawn):p,jaw=curve(face(wide(between(JAW[0],JAW[1],mouth),YAWN.jaw),SIDES)),gap=curve(face(wide(between(GAP[0],GAP[1],mouth),YAWN.gap),SIDES)),lick=face(between(TONGUE[0],TONGUE[1],tongue).map(([x,y])=>[x,y-(1-mouth)*70]),[3,2,1,0,7,6,5,4]),curl=face(YAWN.tongue);
  const bare=Math.min(1,fold*2),g=[Math.max(14*Math.min(1,4*(1-k)),14*bare),Math.max(14*Math.min(1,4*k),14*bare)],n36=[...sk,...sk],edge=(a,b,w)=>ink(n36.slice(a,b+1),w,INK,true),e={lid,gaze,brow},[tx,ty,tr,left]=treat,n=nose(k);
  return ear(lEar,'ear-l',[f(mix(170,UPAT[0],k)),f(mix(600,UPAT[1],k))],ears[0])+ear(rEar,'ear-r',[f(mix(560,640,k)),f(mix(470,640,k))],ears[1])+
    `<g id="daisy-jaw">`+P(jaw,C.cream,`stroke="${INK}" stroke-width="13"`)+P(gap,'#43191f',`display="${shown(mouth>.01)}"`)+clip('gap',gap,S(lick,'#d9706c',`stroke="#7b3038" stroke-width="8" display="${shown(mouth>.01&&yawn<.3)}"`)+S(curl,'#d9706c',`stroke="#7b3038" stroke-width="8" display="${shown(yawn>=.3)}"`)+`<g fill="#fbf3e2" stroke="#7b3038" stroke-width="4" display="${shown(yawn>=.3)}">`+P(curve(face([[146,1190,1],[158,1138],[174,1206,1]])),'#fbf3e2')+P(curve(face([[318,1204,1],[336,1144],[350,1160,1]])),'#fbf3e2')+'</g>')+
      `<g display="${shown(tongue>.05)}">`+S(lick,'#d9706c',`stroke="#7b3038" stroke-width="8"`)+`<g opacity="${Math.max(0,tongue*2-1).toFixed(2)}">`+ink(face([[236,1130],[222,1190],[204,1250]]),[1,8,2],'#b04f52')+'</g>'+'</g></g>'+
    // Between her jaw and her upper lip, so it goes through her mouth.
    `<g id="daisy-held">${held}</g>`+F(sk,C.coat)+clip('skull',sd,planes.map(([s,c])=>F(s(k),c==='side'?hex('#c98a42','#b87636',k):c)).join(''))+F(tick(k),C.white)+
    // No line between her skull and the ear in front of it.
    edge(0,24,[8+g[1]*.4,14,15,14,8+g[0]*.4])+edge(36,96,[8+g[0]*.4,14,15,16,15,16,14,8+g[1]*.4])+edge(24,36,[g[0],g[0]])+edge(96,108,[g[1],g[1]])+sPh(k,'#3a211b')+
    `<g fill="#4a2b20">${freckles.map(([x,y],i)=>`<circle cx="${f(mix(freckles0[i][0],x,k))}" cy="${f(mix(freckles0[i][1],y,k))}" r="5"/>`).join('')}</g>`+
    `<g id="daisy-bite-point" transform="translate(${f(mix(800-LIPS[0],LIPS[0],k))} ${LIPS[1]}) scale(${TREAT})"><g class="treat" display="${shown(left>.02)}" transform="translate(${tx.toFixed(1)} ${ty.toFixed(1)}) rotate(${tr.toFixed(1)}) scale(${Math.max(.02,left).toFixed(3)})"><g>${BISCUIT}</g></g></g>`+
    F(n,C.nose)+clip('nose',poly(n),F(nLit(k),C.noseLit)+F(nLow(k),'#4d2d28'))+F(hl(k),C.noseDark)+F(hr(k),C.noseDark)+sNo(k,C.noseDark)+ink([...n,n[0]],[10,10],INK,true)+
    eye('l',mix(294,212,k),mix(736,626,k),46,mix(-21,21,k),mix(.97,.76,k),-1,e)+eye('r',mix(588,506,k),mix(626,736,k),46,mix(-21,21,k),mix(.76,.97,k),1,e)+`<g id="daisy-hat">${hat}</g>`;
}
const f=v=>Math.round(v*10)/10,rad=a=>a*Math.PI/180;
