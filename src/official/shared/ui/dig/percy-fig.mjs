// Percy's approved jointed figure, copied from percy/figure.js, with three additions for this pose: `lean` tips his solid ribcage back from the
// hips, `small` and `rim` are drawing options, and `held` is what he has in his teeth.
// Percy, drawn from code: a 95 pound black Lab with amber eyes, a slim orange collar, a silver P tag and his pig.
// Every shape is one list of points in three poses: sitting, lying with his head up, and asleep. The ground is y=0.
// His ribs, neck and head are solid pieces that turn at their joints, and his forelegs hang from a shoulder and an elbow.
// So nothing grows or shrinks between sitting and lying down. Keep it that way: never blend his body between two outlines.
import {ink as l0} from '../trooper/figure.js';
import {curve} from '../uno/story/tail.js';
import {limb} from '../uno/story/trot.js';
import {paints,pig} from '../percy-wrestle.js';
const C={ink:'#120d12',coat:'#322b32',lit:'#554a53',shade:'#241e24',deep:'#191419',tan:'#9a7c68',nose:'#54403c',noseLit:'#a88d82',rim:'#ff8a12',rimLit:'#ffc255',rimDark:'#d85a06'};
const clamp=x=>x<=0?0:x>=1?1:x;
const mix=(a,b,t)=>Array.isArray(a)?a.map((v,i)=>mix(v,b[i],t)):a+(b-a)*t;
const hex=(a,b,t)=>'#'+[1,3,5].map(i=>Math.round(mix(parseInt(a.slice(i,i+2),16),parseInt(b.slice(i,i+2),16),t)).toString(16).padStart(2,'0')).join('');
export const opt={small:false,rim:null,rimW:26};const l=(...a)=>opt.rim?'':l0(...a);
const P=(d,f,x='')=>opt.rim?'':`<path d="${d}" fill="${f}" ${x}/>`,O=(d,w=13)=>{const k=opt.rim??C.ink,z=(opt.small?w*2.3:w)+(opt.rim?opt.rimW:0);return `<path d="${d}" fill="${k}" stroke="${k}" stroke-width="${z}"/>`;},c=p=>curve(p,true),L=(p,w,k=C.ink)=>l(curve(p,false),w,k);
const clip=(id,d,x)=>`<clipPath id="percy-${id}"><path d="${d}"/></clipPath><g clip-path="url(#percy-${id})">${x}</g>`;
// The sitting drawing was made smaller than the sleeping one. K brings both to one size, so no part of him grows or shrinks.
const K=1.47,at=p=>p.map(([x,y])=>[x*K+475,(y-784)*K]);
const chk=(...a)=>{const k=a.map(x=>x.length);if(new Set(k).size>1)throw new Error('points differ '+k+' '+JSON.stringify(a[0][0]));return a;};
const T=(sit,lie,nap,mid)=>mid?chk(at(sit),lie||nap,nap,mid):chk(at(sit),lie||nap,nap);
const BODY=T([[104,270],[180,222],[270,226],[330,276],[355,330],[365,370],[381,412],[396,460],[420,528],[438,590],[426,660],[368,700],[330,744],[280,758],[232,745],[222,670],[166,612],[112,536],[80,474],[66,400],[76,330]],
  [[386,-340],[470,-440],[580,-540],[668,-520],[734,-478],[794,-446],[860,-436],[934,-414],[1000,-362],[1050,-290],[1074,-204],[1070,-120],[1036,-50],[980,-14],[860,-8],[720,-12],[600,-14],[510,-26],[440,-74],[400,-160],[384,-262]],
  [[470,-300],[500,-392],[560,-440],[630,-450],[700,-432],[780,-408],[860,-398],[934,-380],[1000,-340],[1050,-280],[1074,-204],[1070,-120],[1036,-50],[980,-14],[860,-8],[720,-12],[600,-14],[460,-20],[380,-50],[362,-120],[400,-210]],
  [[440,-470],[540,-590],[680,-600],[780,-556],[840,-514],[894,-474],[950,-428],[1000,-366],[1032,-290],[1040,-208],[1030,-126],[1000,-66],[956,-30],[890,-18],[810,-30],[740,-76],[664,-130],[584,-172],[512,-216],[460,-292],[436,-380]]);
const NECK=T([[120,170],[200,150],[300,180],[316,240],[318,305],[280,350],[215,370],[150,352],[104,322],[92,285],[104,225]],
  [[384,-570],[474,-650],[584,-624],[630,-552],[724,-440],[650,-360],[540,-290],[440,-262],[382,-300],[366,-386],[370,-480]],
  [[400,-400],[450,-410],[510,-390],[530,-370],[556,-330],[556,-280],[540,-230],[480,-150],[430,-150],[400,-230],[390,-320]]);
const BACKLIT=T([[352,330],[356,350],[360,374],[368,392],[382,412],[394,440],[402,480],[404,500],[398,496],[392,478],[386,450],[378,426],[370,408],[362,396],[356,376],[352,352]],[[690,-530],[704,-520],[722,-506],[750,-480],[860,-466],[960,-430],[1036,-350],[1090,-230],[1060,-230],[1010,-320],[940,-384],[860,-404],[790,-398],[748,-422],[718,-456],[698,-492]],
  [[480,-420],[560,-470],[640,-476],[720,-456],[860,-466],[960,-430],[1036,-350],[1090,-230],[1060,-230],[1010,-290],[940,-338],[860,-352],[780,-362],[700,-384],[620,-410],[560,-400]],[[760,-600],[780,-590],[800,-572],[840,-544],[900,-498],[960,-450],[1020,-370],[1050,-280],[1022,-270],[1000,-330],[960,-390],[908,-440],[860,-478],[820,-508],[790,-536],[766,-566]]);
const CHESTLIT=T([[96,306],[84,372],[98,436],[128,500],[176,548],[144,476],[140,404],[150,344],[160,326]],[[396,-330],[390,-260],[400,-180],[424,-110],[456,-70],[440,-120],[430,-180],[424,-250],[416,-310]],[[440,-300],[430,-270],[424,-240],[424,-210],[430,-190],[434,-210],[438,-240],[444,-270],[448,-296]],[[446,-480],[424,-380],[446,-280],[496,-214],[540,-186],[510,-250],[490,-320],[492,-400],[500,-450]]);
const FLANK=T([[340,440],[330,460],[320,500],[300,560],[290,640],[330,660],[380,560],[372,470]],null,[[830,-330],[780,-306],[738,-240],[716,-170],[722,-100],[760,-60],[800,-120],[800,-240]]);
const BELLY=T([[180,600],[250,600],[400,560],[400,770],[180,770]],null,[[560,-60],[700,-90],[1090,-60],[1090,20],[560,20]],[[700,-70],[780,-60],[960,-50],[960,10],[700,10]]);
const UNDER=T([[158,540],[144,620],[160,690],[200,716],[250,730],[264,640],[250,560]],null,[[700,-200],[690,-120],[700,-60],[760,-40],[840,-40],[860,-120],[820,-200]],[[850,-170],[836,-110],[846,-60],[876,-40],[916,-40],[930,-100],[906,-170]]);
const THIGH=T([[440,560],[400,518],[350,512],[306,540],[282,590],[277,636],[288,678],[306,704],[330,718],[362,730],[398,726],[436,680],[455,616]],null,
  [[1034,-296],[960,-344],[880,-342],[812,-300],[768,-236],[746,-172],[748,-120],[782,-84],[850,-62],[930,-50],[1010,-46],[1060,-90],[1070,-190]]);
const THLIT=T([[306,681],[284,620],[292,566],[330,526],[384,522],[416,549],[372,546],[336,562],[314,606],[306,650]],null,[[740,-180],[760,-250],[806,-318],[880,-366],[970,-360],[940,-326],[874,-314],[820,-270],[788,-210],[776,-150]]);
const THSH=T([[470,640],[440,690],[410,726],[390,740],[388,733],[396,745],[470,745]],null,[[1080,-240],[1040,-150],[960,-100],[850,-88],[760,-96],[800,-40],[1090,-30]]);
// the lying haunch is kept to the size of the sitting one
for(const k of [THIGH,THLIT,THSH])for(const i of [1,2])k[i]=k[i].map(([x,y])=>[1070+(x-1070)*.905,y<-60?-60+(y+60)*.94:y]);
const FOOT=T([[404,726],[388,716],[366,716],[345,716],[328,718],[302,722],[280,738],[276,752],[278,764],[286,770],[296,774],[310,776],[322,776],[334,777],[345,776],[354,770],[374,764],[394,764],[408,756],[410,742]],null,
  [[1030,-70],[980,-84],[910,-80],[850,-74],[836,-78],[806,-72],[782,-54],[776,-32],[784,-14],[800,-10],[812,0],[834,2],[848,-7],[862,0],[872,-2],[884,-10],[940,-8],[1000,-6],[1036,-16],[1052,-44]]);
const FOLIT=T([[284,748],[292,734],[310,726],[330,724],[340,728],[322,732],[304,740],[292,752]],null,[[770,-40],[784,-62],[820,-84],[900,-80],[910,-62],[850,-62],[806,-58],[784,-40]]);
const FOSH=T([[340,790],[380,775],[420,760],[420,800],[340,800]],null,[[770,-16],[850,-16],[1050,-30],[1050,20],[770,20]]);
const FTOE=[T([[294,773],[288,758],[298,742]],null,[[800,-10],[794,-26],[800,-42]]),T([[320,776],[314,760],[322,744]],null,[[848,-7],[838,-24],[838,-42]])];
const FOOTF=T([[269,706],[220,704],[176,712],[152,722],[145,738],[150,752],[164,757],[180,758],[204,752],[262,740]],null,[[850,-92],[806,-96],[766,-90],[736,-74],[724,-52],[728,-32],[744,-26],[758,-18],[780,-20],[850,-34]]);
const FFTOE=[T([[164,757],[158,744],[166,732]],null,[[744,-26],[740,-40],[746,-56]]),T([[184,757],[178,744],[184,732]],null,[[770,-20],[764,-36],[766,-54]])];
const TAIL=T([[360,697],[430,715],[500,735],[565,742],[622,744]],null,[[1010,-76],[1064,-54],[1120,-42],[1180,-46],[1236,-70]]);
const STRAP=T([[317,270],[317,290],[304,320],[276,346],[234,360],[190,363],[148,352],[112,322],[98,284],[114,306],[150,330],[206,339],[264,326],[302,298]],
  [[640,-534],[654,-512],[634,-456],[590,-408],[532,-372],[474,-356],[418,-356],[374,-376],[358,-420],[386,-398],[426,-384],[490,-390],[560,-422],[614,-484]],
  [[470,-424],[500,-424],[541,-388],[568,-326],[576,-260],[562,-192],[522,-144],[472,-118],[440,-130],[500,-156],[538,-200],[552,-262],[544,-326],[516,-384]]);
const TAG=T([[200,364]],[[468,-358]],[[566,-196]]);
const CREASE=[[[96,-141],[55,-83],[29,-24],[8,42]],[[-62,-225],[-26,-171],[0,-109],[16,-40]]];
const UPLIT=T([[205,320],[210,320],[214,326],[214,332],[210,336],[205,330]],null,[[560,-310],[630,-296],[676,-220],[700,-140],[676,-160],[628,-240]]);
const CHEEK=c([[238,-196],[264,-180],[306,-150],[346,-130],[372,-124],[366,-100],[334,-100],[288,-116],[250,-150],[234,-184]]);
const own=svg=>svg.replaceAll('url(#','url(#percy-').replaceAll(' id="',' id="percy-');
const PIG=own(pig(0,'')).replace(/<ellipse cx="267" cy="56"[^>]*>/,''),pigPaint=own(paints('pink','rose'));
// Forelegs are stored about the elbow and turned by the forearm's own angle, so the bone never shrinks as it swings forward.
const rot=(p,a,[ox,oy]=[0,0])=>{const s=Math.sin(a),k=Math.cos(a);return p.map(([x,y])=>[ox+x*k-y*s,oy+x*s+y*k]);};
const leg=(eS,eN,sit,nap)=>{chk(sit,nap);const e=at([eS])[0];return {e,eN,sit:rot(at(sit).map(([x,y])=>[x-e[0],y-e[1]]),Math.PI/2),nap:nap.map(([x,y])=>[x-eN[0],y-eN[1]])};};
const E1=[[258,578],[690,-55]],E2=[[118,570],[640,-45]];
const FORE=leg(...E1,[[224,536],[204,512],[202,544],[204,588],[205,634],[202,682],[194,724],[176,742],[169,756],[167,770],[172,782],[180,787],[190,787],[203,793],[214,792],[222,791],[236,794],[250,788],[258,772],[258,740],[255,700],[258,650],[261,612],[266,580],[248,548]],
  [[684,-104],[652,-112],[612,-104],[566,-90],[520,-78],[486,-72],[458,-80],[424,-80],[394,-68],[374,-48],[370,-26],[384,-12],[402,-10],[414,0],[440,3],[458,-6],[480,1],[502,-1],[518,-12],[560,-10],[610,-4],[664,-4],[698,-20],[712,-50],[706,-84]]);
const FORELIT=leg(...E1,[[206,732],[212,700],[216,650],[220,600],[214,556],[204,524],[206,552],[210,590],[210,640],[206,690]],[[370,-60],[420,-92],[480,-86],[570,-104],[660,-122],[700,-104],[650,-90],[570,-70],[490,-54],[384,-38]]);
const FORESH=leg(...E1,[[250,800],[256,740],[252,700],[254,640],[264,590],[300,590],[300,800]],[[370,-20],[470,-20],[540,-24],[600,-26],[730,-50],[730,20],[370,20]]);
const NT=[leg(...E1,[[188,787],[178,768],[196,744]],[[402,-10],[396,-26],[402,-44]]),leg(...E1,[[214,792],[206,772],[217,750]],[[458,-6],[446,-24],[446,-44]])];
const FARL=leg(...E2,[[110,500],[88,510],[82,545],[87,596],[91,652],[83,716],[62,736],[53,752],[57,768],[72,776],[90,780],[103,781],[124,780],[145,766],[149,730],[148,656],[152,600],[160,530]],
  [[640,-60],[590,-66],[530,-74],[470,-88],[410,-92],[350,-86],[312,-74],[294,-52],[298,-30],[318,-22],[336,-24],[350,-16],[372,-18],[400,-26],[470,-30],[530,-28],[590,-26],[640,-30]]);
const FARLIT=leg(...E2,[[104,708],[118,650],[114,590],[96,530],[81,499],[92,560],[102,620],[106,670]],[[290,-60],[320,-84],[400,-100],[470,-100],[470,-82],[390,-80],[330,-64],[304,-44]]);
const FT=[leg(...E2,[[72,776],[63,757],[81,733]],[[318,-20],[314,-34],[322,-48]]),leg(...E2,[[101,780],[92,760],[102,740]],[[350,-18],[342,-34],[348,-50]])];
// Shoulder, elbow, paw. The upper arm hangs from the shoulder, the forearm keeps its length, and the paw slides out along the bed ahead of the elbow.
const FOREBONE=228;
// `offer` lifts it off the floor from the elbow. The forearm turns a little toward the viewer and the paw hangs from the wrist.
const WRIST=-150;
const droop=(p,a)=>p.map(([x,y])=>{const k=clamp((WRIST+26-x)/52),g=-a*k*k*(3-2*k),s=Math.sin(g),c=Math.cos(g),u=x-WRIST;return [WRIST+u*c-(y-8)*s,8+u*s+(y-8)*c];});
const joint=(S,upper,ahead,wy,offer=0)=>{
  const reach=Math.sqrt(upper*upper-ahead*ahead),e=[S[0]-ahead-30*offer,S[1]+reach-52*offer],down=Math.acos(clamp((wy-S[1]-reach)/FOREBONE)),lying=down/(Math.PI/2);
  const p=mix(lying,.4,offer),turn=mix(down,1.2,offer)-Math.PI/2,near=1-.1*offer;
  const f=x=>rot(droop(mix(x.sit,x.nap,p),1.05*offer).map(([u,v])=>[u*near,v]),turn,e);
  f.p=p;f.lying=lying*(1-offer);f.e=e;return f;};

const back=p=>p.map(([x,y])=>[x+130,y]),ramp=p=>p.map(([x,y])=>[x+130*Math.max(0,Math.min(1,(x-600)/260)),y]);
for(const k of [THIGH,THLIT,THSH,FOOT,FOLIT,FOSH,FOOTF,TAIL,UNDER,FLANK,...FTOE,...FFTOE])for(const i of [1,2])k[i]=back(k[i]);
for(const k of [BODY,BACKLIT,BELLY])for(const i of [1,2])k[i]=ramp(k[i]);
// ---------- head: x,y about its own middle. t turns it from the sitting view to the sleeping one
const hs=p=>p.map(([x,y])=>[x-186,y-150]),H=(s,nap)=>chk(s.map(([x,y])=>[x*K,y*K]),nap);
const SK=H(hs([[98,72],[128,42],[180,27],[232,43],[272,76],[294,112],[299,150],[291,188],[277,222],[248,250],[212,263],[172,259],[138,238],[92,220],[68,196],[48,156],[50,110],[76,84]]),[[-116,-108],[-66,-144],[10,-154],[84,-138],[128,-98],[144,-44],[142,10],[134,54],[134,104],[134,152],[114,192],[70,212],[14,210],[-32,196],[-82,166],[-126,112],[-150,42],[-146,-42]]);
const SKL=H([[-95,-95],[-70,-128],[-20,-140],[40,-128],[92,-70],[60,-88],[24,-98],[-10,-104],[-40,-104],[-62,-102],[-80,-98],[-95,-90]],[[-170,-40],[-120,-130],[-50,-166],[40,-170],[100,-150],[60,-132],[0,-124],[-46,-104],[-84,-70],[-110,-30],[-126,20],[-160,40]]);
const SKR=H([[110,-90],[150,-60],[150,60],[118,60],[112,16],[114,-40]],[[116,-130],[170,-60],[170,70],[136,70],[126,16],[130,-40]]);
const SKB=H([[-140,48],[-116,60],[-84,70],[-54,78],[-20,100],[30,96],[92,70],[110,130],[-10,150],[-150,110]],[[-170,50],[-130,86],[-96,124],[-58,150],[-10,166],[60,172],[140,150],[150,230],[-60,240],[-200,200]]);
const BR=H([[-22,6],[-2,18],[-14,-10],[-32,-42],[-58,-62],[-94,-64],[-78,-58],[-68,-48],[-62,-38],[-54,-24],[-44,-10],[-34,0]],[[12,-40],[30,-58],[44,-40],[58,-6],[76,38],[100,76],[72,72],[42,78],[28,90],[14,72],[8,30],[6,-8]]);
const NO=H([[-141,-38],[-132,-58],[-106,-66],[-78,-58],[-62,-40],[-65,-24],[-78,-17],[-100,-6],[-120,-10],[-134,-24]],[[26,92],[42,76],[72,71],[102,77],[120,94],[116,118],[97,136],[72,142],[46,136],[30,117]]);
const NL=H([[-128,-54],[-108,-63],[-88,-60],[-70,-42],[-84,-52],[-104,-57]],[[36,93],[52,82],[76,79],[102,87],[86,94],[56,95]]);
const NOS=[H([[-132,-40],[-124,-50],[-114,-44],[-116,-30],[-127,-28]],[[40,110],[52,104],[62,112],[57,123],[44,122]]),H([[-92,-28],[-84,-40],[-70,-36],[-74,-20],[-88,-18]],[[86,113],[96,104],[109,107],[105,120],[91,123]])];
const FR=H([[-68,3],[-78,13],[-57,12]],[[2,140],[18,152],[-10,156]]);
const PH=H([[-104,-6],[-107,8],[-107,20]],[[72,142],[73,156],[70,168]]);
const LL=H([[-107,20],[-112,21],[-117,24],[-121,28],[-124,31],[-127,33]],[[70,168],[42,186],[4,186],[-32,170],[-58,144],[-66,126]]);
const LR=H([[-107,20],[-84,38],[-58,56],[-30,65],[-4,58],[15,41]],[[70,168],[84,175],[98,177],[112,173],[124,164],[133,148]]);
const EL=H([[-60,-110],[-80,-104],[-90,-90],[-94,-74],[-94,-60],[-92,-50],[-86,-44],[-80,-46],[-74,-54],[-66,-64],[-60,-78],[-56,-94]],[[-88,-134],[-128,-140],[-166,-112],[-194,-66],[-216,-18],[-226,18],[-212,42],[-184,38],[-156,16],[-130,-14],[-112,-50],[-98,-92]]);
const ELL=H(Array(12).fill([-80,-80]),[[-86,-150],[-134,-146],[-176,-110],[-206,-56],[-240,14],[-216,16],[-186,-34],[-158,-78],[-126,-108],[-92,-116],[-88,-126],[-86,-138]]);
const ELS=H(Array(7).fill([-80,-70]),[[-96,-80],[-122,-40],[-152,-4],[-192,24],[-236,40],[-180,70],[-90,10]]);
const ER=H([[84,-62],[110,-52],[124,-16],[146,22],[159,56],[140,84],[112,91],[94,64],[86,4]],[[92,-136],[128,-138],[160,-114],[180,-74],[190,-30],[182,0],[162,4],[142,-22],[124,-66]]);
const ERL=H([[98,-46],[120,-10],[140,22],[148,54],[124,24],[108,-6]],[[96,-134],[130,-130],[158,-100],[178,-56],[156,-70],[126,-102]]);
const BL=H([[-75,-99],[-66,-109],[-54,-114],[-45,-106],[-43,-95],[-56,-105]],[[-90,-54],[-75,-69],[-53,-71],[-36,-60],[-55,-62],[-75,-56]]);
const BRR=H([[18,-81],[28,-89],[44,-87],[57,-60],[47,-77],[32,-82]],[[64,-52],[80,-65],[99,-61],[108,-48],[92,-54],[78,-54]]);
function eye(id,x,y,sx,sy,r,open,g){
  const lo=mix([[-24,-4],[-14,5],[0,8],[14,5],[25,-5]],[[-25,2],[-14,9],[0,12],[13,11],[24,7]],open),up=[[-25,2],[-13,-13],[3,-16],[16,-10],[24,7]],u=mix(lo,up,open),shape=curve(u)+curve([...lo].reverse()).replace(/^M/,'L')+'Z';
  return `<g transform="translate(${x} ${y}) rotate(${r}) scale(${sx} ${sy})">`+L([[-31,0],[-16,-24],[8,-25],[28,-4]].map(([a,b])=>[a,mix(b*.8-1,b,open)]),[1,6,6,1],C.shade)+
    `<g display="${open>.08?'inline':'none'}">`+P(shape,'#ffeddb')+clip(id,shape,`<g id="percy-gaze-${id}" transform="translate(${3+g[0]} ${-3+g[1]})"><ellipse rx="15.3" ry="17.5" fill="url(#percy-iris)" stroke="#331c16" stroke-width="2.5"/><ellipse cy="-2" rx="10.8" ry="12" fill="#1d100f"/><circle cx="4" cy="-8" r="4.2" fill="#fff8ec"/><circle cx="-6" cy="-2" r="1.6" fill="#fff1de"/></g>`)+'</g>'+
    L(lo,mix([1.8,5.4,6,5.4,1.8],[1,2.6,3,2.6,1],open))+L(u,[2,4.6,5.4,5,2.4])+'</g>';
}
// ---- his mouth, for the sitting view only. The lower jaw turns on a hinge behind the corner of his lips.
const HINGE=[44,40],LIPS_=[[-126,31],[-108,21],[-84,38],[-58,56],[-30,65],[-4,58],[17,40]],GUM=[[-116,40],[-100,42],[-82,50],[-58,64],[-30,72],[-4,64],[17,42]];
/** The middle of his bite, in the head's space. */
export const LIPS=[-118,72];
const big=p=>p.map(([x,y])=>[x*K,y*K]);
const drop=(p,a)=>p.map(([x,y])=>{const s=Math.sin(-a),k=Math.cos(a),u=x-HINGE[0],v=y-HINGE[1];return [HINGE[0]+u*k-v*s,HINGE[1]+u*s+v*k];});
const biscuit='<g><path d="M-52 -17C-70 -44 -96 -17 -78 0C-96 21 -67 37 -52 11H52C70 38 96 13 78 0C96 -19 67 -36 52 -11Z" fill="#ec9945" stroke="#542519" stroke-width="8"/><path d="M-50 -7H46" fill="none" stroke="#ffd58f" stroke-width="7"/><path d="M-26 4h0M0 4h0M26 4h0" fill="none" stroke="#a85a30" stroke-width="8"/></g>';
// t turns his head from the sitting view (0) to the sleeping one (1).
export function head({t=0,open=1,gaze=[0,0],ear=0,brow=0,hang=0,mouth=0,tongue=0,treat=[0,0,0,0],held=''}={}){
  const m=([a,b])=>mix(a,b,t),up=p=>p.map(([x,y])=>[x,y-brow]),jaw=mouth*(1-t),a=jaw*.36;
  // His chin belongs to the jaw. The rest of his skull stays put.
  const skull=m(SK).map((q,i)=>{const k=[0,0,0,0,0,0,0,0,.16,.55,.92,1,1,0,0,0,0,0][i];if(!k||!a)return q;const [d]=drop([[q[0]/K,q[1]/K]],a*k);return [d[0]*K,d[1]*K];});
  const sk=c(skull),er=c(m(ER)),el=c(m(EL)),turn=(d,x,y,g)=>`<g transform="rotate(${g} ${x} ${y})">${d}</g>`;
  const right=k=>turn(O(er)+P(er,hex(C.coat,C.shade,t))+clip(k,er,P(c(m(ERL)),C.lit)),mix(84*K,96,t),mix(-50*K,-126,t),hang);
  const left=k=>turn(O(el)+P(el,C.coat)+clip(k,el,P(c(m(ELL)),C.lit)+P(c(m(ELS)),C.shade)),-100,-120,ear);
  const gum=drop(GUM,a),gap=c(big([...LIPS_,...[...gum].reverse()])),lick=drop([[-98,46],[-66,44],[-34,54],[-14,62],[-34,74],[-62,68+22*tongue],[-92,60+26*tongue]],a*.94);
  const seen=jaw>.02,[tx,ty,tr,left_]=treat;
  return slot('ear-l-back',t<.5?1:0,left)+slot('ear-r-back',t<.5?0:1,right)+O(sk)+P(sk,C.coat)+clip('skull',sk,P(c(m(SKL)),C.lit)+P(c(m(SKR)),C.shade)+P(c(m(SKB)),C.shade)+P(c(m(BR)),C.lit))+
    `<g id="percy-jaw" display="${seen?'inline':'none'}">`+P(gap,'#43191f',`stroke="${C.ink}" stroke-width="8"`)+clip('mouth',gap,P(c(big(lick)),'#d9706c',`stroke="#7b3038" stroke-width="5"`)+drop([[-70,57],[-50,63],[-76,64]],a*.94).map(([x,y])=>`<circle cx="${(x*K).toFixed(1)}" cy="${(y*K).toFixed(1)}" r="4.5" fill="#6e3b45"/>`).join(''))+'</g>'+
    L(m(PH),mix([3,4,4],[4,6,5],t))+L(m(LL),mix([3,2,1,1,0,0],[5,9,9,8,5,1],t))+L(m(LR),mix([4,7,8,8,7,3],[5,7,8,8,6,3],t))+m(FR).map(([x,y])=>`<circle cx="${x}" cy="${y}" r="${mix(1.9,2.8,t)}" fill="${C.ink}"/>`).join('')+
    `<g transform="translate(${LIPS})"><g class="treat" display="${left_>.02?'inline':'none'}" transform="translate(${tx.toFixed(1)} ${ty.toFixed(1)}) rotate(${tr.toFixed(1)}) scale(${Math.max(.02,left_).toFixed(3)})">${biscuit}</g></g>`+
    (held&&!opt.rim?held+clip('upper-lip',c(big([[-122,16],[-112,-14],[-60,-30],[-14,0],[-10,54],[-34,60],[-60,52],[-84,36],[-106,20]])),P(sk,C.coat)+P(c(m(BR)),C.lit))+L(big([[-124,24],[-116,19],[-106,20],[-84,36],[-60,52],[-34,60],[-10,54]]),[3,7,8,9,9,9,5])+m(FR).map(([x,y])=>`<circle cx="${x}" cy="${y-12}" r="2.4" fill="${C.ink}"/>`).join(''):held)+
    P(c(m(NO)),C.nose,`stroke="${C.ink}" stroke-width="${mix(5,7,t)}"`)+P(c(m(NL)),C.noseLit)+NOS.map(k=>P(c(m(k)),C.ink)).join('')+
    eye('eye-l',mix(-65*K,-71,t),mix(-75*K,2,t),mix(.72*K,1.6,t),mix(.85*K,1.4,t),mix(-10,0,t),open,gaze)+eye('eye-r',mix(29*K,86,t),mix(-39*K,-2,t),mix(K,1.25,t),mix(K,1.25,t),mix(11,0,t),open,gaze)+
    P(c(up(m(BL))),C.tan)+P(c(up(m(BRR))),C.tan)+slot('ear-r-front',t<.5?1:0,right)+slot('ear-l-front',t<.5?0:1,left);
}
const LIE={hip:[1064,-206],tilt:-49,neck:[40,-40],nod:-20,head:-24};
const HEAD=[[186*K+475,-634*K,0,1],[430,-622,-32,1],[362,-318,-22,.97]];
const tagArt=(x,y,r,s=1)=>`<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><path d="M0 -6 C-9 -4 -9 9 0 11 C9 9 9 -4 0 -6Z" fill="none" stroke="#120d12" stroke-width="9"/><path d="M0 -6 C-9 -4 -9 9 0 11 C9 9 9 -4 0 -6Z" fill="none" stroke="#d9d3cc" stroke-width="3.5"/><circle cy="34" r="25" fill="#e9e4dc" stroke="#120d12" stroke-width="7"/><path d="M-20 44 A22 22 0 0 0 21 40 A26 26 0 0 1 -20 44Z" fill="#b9b1aa"/><path d="M-7 48 V21 H1 C14 21 14 37 1 37 H-7" fill="none" stroke="#120d12" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/></g>`;

const turnAt=(p,a,o,to)=>{const k=Math.cos(a),w=Math.sin(a);return p.map(([x,y])=>[to[0]+(x-o[0])*k-(y-o[1])*w,to[1]+(x-o[0])*w+(y-o[1])*k]);};
const HIP=[1034,-190],SCRUFF=[776,-682],soft=(x,a,b)=>{const v=clamp((x-a)/(b-a));return v*v*(3-2*v);},hop=(x,a,b)=>x<=a||x>=b?0:Math.sin(Math.PI*(x-a)/(b-a));
// The part of him resting on the bed flattens a little.
const press=y=>{const k=-14,d=60;return y<k-d?y:k-d*Math.exp(-(y-k+d)/d);};
// His ribcage and belly are one solid piece that tilts forward from the hips. His neck and head are solid too.
function stance({down,nap,lean=0}){
  const x=clamp((down-.1)/.9),b=x*x*x*(x*(6*x-15)+10),hip=mix(HIP,LIE.hip,b),tilt=(LIE.tilt*b+lean)*Math.PI/180,tor=p=>turnAt(p,tilt,HIP,hip);
  const at0=tor([SCRUFF])[0].map((v,i)=>v+LIE.neck[i]*b),nk=p=>turnAt(p,(LIE.nod*b+lean*.8)*Math.PI/180,SCRUFF,at0);
  return {b,h:nap,tor,nk,near:soft(down,.02,.62),far:soft(down,.3,.9),nearLift:9*hop(down,.04,.4),farLift:9*hop(down,.3,.62)};
}
/** Where his head is: x, y, turn in degrees and size. */
export function headPlace(pose){
  const {b,h,nk}=stance(pose),hd=mix([...nk([[HEAD[0][0],HEAD[0][1]]])[0],LIE.head*b,1],HEAD[2],h),[x,y,r]=pose.head;
  return [hd[0]+x,hd[1]+y-pose.breath*2.5,hd[2]+r,hd[3]];
}
/** Both forelegs, hung from the ribcage. `e` is where each elbow is. */
export function forelegs(pose){
  const {b,tor,near,far,nearLift,farLift}=stance(pose),Sn=tor([[828,-462]])[0],Sf=mix([640,-476],[Sn[0]-46,Sn[1]+4],b);
  return {near:joint(Sn,mix(162,178,b),mix(-31,34,near)+(pose.reach??0),mix(-76,-52,b)-nearLift),far:joint(Sf,mix(161,179,b),mix(-8,38,far),mix(-88,-44,b)-farLift,pose.beg)};
}
// Some pieces pass behind another as he moves. Each has a place on both sides and shows in one of them.
// The hidden one keeps an old picture, so nothing is worked out twice.
const spare={};
const slot=(id,seen,draw)=>{const art=seen>0?draw(id):spare[id];if(opt.rim)return seen>0?art:'';spare[id]=art??draw(id);return `<g id="percy-${id}-place" display="${seen>0?'inline':'none'}" opacity="${seen.toFixed(3)}">${art??spare[id]}</g>`;};

/** Everything of him and, with `toy`, his pig. The pose is described in acting.js. Always the same pieces in the same order. */
export function percy(pose,toy=1){
  const {breath,wag,swing,squash}=pose,{b,h,tor,nk}=stance(pose);
  const solid=([a,,z])=>mix(tor(a).map(([x,y])=>[x,mix(y,press(y),Math.min(1,b*3))]),z,h),lay=([a,l1,z])=>mix(mix(tor(a),l1,b*b),z,h),neckP=([a,,z])=>mix(nk(a),z,h);
  const m=([a,l1,z])=>mix(mix(a,l1,b),z,h),q=mix(b,1,h);
  // breathing lifts his back and ribs and nothing that touches the bed
  const air=p=>p.map(([x,y])=>[x,y-breath*9*clamp((-y-150)/220)*(q>.5?1:.5)]);
  const body=c(air(solid(BODY))),neck=c(air(neckP(NECK))),thigh=c(m(THIGH)),foot=c(m(FOOT)),footF=c(m(FOOTF)),strapP=air(neckP(STRAP)),strap=c(strapP);
  const tp=m(TAIL).map(([x,y],i)=>[x,y-wag*i*i*1.6]),tail=limb(tp,mix([60,56,46,33,19],[46,43,35,25,11],q));
  const {near:N,far:F}=forelegs(pose),fore=c(N(FORE)),foreO=opt.rim||opt.small?O(fore):'',farD=c(F(FARL));
  const farArt=id=>O(farD,11)+P(farD,hex(C.coat,C.shade,F.p))+clip(id,farD,P(c(F(FARLIT)),C.lit))+FT.map(k=>L(F(k),[6,5,1])).join('');
  const inner=[9,10,11,12,13].map(i=>strapP[i]),outer=[7,6,5,3,2].map(i=>strapP[i]),dark=[...inner,...outer.map((p,i)=>mix(inner[i],p,.45*h)).reverse()];
  const lit=[1,2,3,4].map(i=>strapP[i]),litIn=[13,12,12,11].map(i=>strapP[i]),litB=[...lit,...lit.map((p,i)=>mix(p,litIn[i],.42*h)).reverse()];
  const hd=headPlace(pose),tg=air(neckP(TAG))[0];
  const ffArt=()=>O(footF,11)+P(footF,C.coat)+FFTOE.map(k=>L(m(k),[6,5,1])).join('');
  const inFront=clamp((F.lying-.86)*16),pz=1-squash*.06;
  const foreArt=id=>{const g=(a,z)=>clamp((N.p-a)/(z-a)),top=g(.8,1),cap=g(.25,.6),k=g(0,1),w=[13*top,mix(6,13,top),...Array(18).fill(mix(9,13,k)),mix(8,13,k),mix(5,13,cap),11*cap,mix(10*cap,13,top),13*top,13*top],pts=N(FORE);
    return foreO+P(fore,C.coat)+clip(id,fore,P(c(N(FORELIT)),C.lit)+P(c(N(FORESH)),C.shade))+L([...pts,pts[0]],w)+NT.map(k=>L(N(k),[7,6,1])).join('');};
  return `<g id="percy-tail">`+O(tail.d)+P(tail.d,C.coat)+clip('tail-in',tail.d,L(tp.map(([x,y],i)=>[x+4,y-[26,24,18,12,6][i]]),[10,26,22,14,2],C.lit)+L(tp.map(([x,y],i)=>[x,y+[34,32,26,18,9][i]]),[10,26,22,14,2],C.shade))+'</g>'+
    P(c(m(UNDER)),C.shade)+slot('foot-back',1,ffArt)+slot('far-back',inFront<1?1:0,farArt)+
    O(body)+O(neck)+O(thigh)+P(body,C.coat)+clip('body',body,P(c(air(lay(BACKLIT))),C.lit)+P(c(mix(tor(CHESTLIT[0]),CHESTLIT[2],h)),C.lit)+P(c(lay(FLANK)),C.shade)+P(c(m(BELLY)),C.shade))+
    slot('foot-front',clamp((b-.6)*4),ffArt)+O(foot)+P(foot,C.coat)+clip('foot',foot,P(c(m(FOLIT)),C.lit)+P(c(m(FOSH)),C.shade))+FTOE.map(k=>L(m(k),[7,6,1])).join('')+
    P(thigh,C.coat)+clip('thigh',thigh,P(c(m(THLIT)),C.lit)+P(c(m(THSH)),C.shade))+L(m(THIGH).slice(1,11),mix([8,8,8,8,8,8,8,8,8,8],[1,8,11,11,10,10,10,9,7,2],q))+
    clip('upper',body,P(c(m(UPLIT)),C.lit))+L(CREASE[0].map((q,i)=>mix(q,CREASE[1][i],Math.min(1,N.p*2.6))).map(([x,y])=>[x+N.e[0],y+N.e[1]]),mix([7,8,8,8],[1,5,8,10],Math.min(1,N.p*5)))+
    P(neck,C.coat)+O(strap,10)+P(strap,C.rim)+clip('strap',strap,P(c(litB),C.rimLit)+P(c(dark),C.rimDark))+
    (opt.rim?'':tagArt(tg[0],tg[1],mix(0,-6,h)+swing,opt.small?1.35:1.1))+
    ``+P(CHEEK,'#7a1f38',`transform="scale(1 ${pz.toFixed(4)})" opacity="${(.42*clamp((h-.6)/.4)).toFixed(3)}"`)+
    slot('far-front',inFront,farArt)+slot('near-back',h<.35?1:0,foreArt)+
    `<g id="percy-head" transform="translate(${hd[0].toFixed(2)} ${hd[1].toFixed(2)}) rotate(${hd[2].toFixed(2)}) scale(${hd[3].toFixed(4)})">${head({t:h,open:1-pose.blink,gaze:pose.gaze,ear:pose.ear,brow:pose.brow,mouth:pose.mouth,tongue:pose.tongue,treat:pose.treat,held:pose.held??'',hang:-hd[2]*.75*(1-h)})}</g>`+
    slot('near-front',h<.35?0:1,foreArt);
}
const wide=p=>p.map(([x,y])=>[x>800?x+130:x,y]);
const bedD=c(wide([[-66,-16],[-40,-60],[60,-82],[300,-92],[620,-96],[940,-92],[1130,-80],[1212,-52],[1230,-8],[1190,34],[1020,54],[620,66],[220,58],[10,42],[-58,20]])),baseD=c(wide([[-68,-14],[-74,40],[-50,82],[40,106],[250,116],[620,122],[1000,114],[1160,98],[1228,66],[1240,20],[1232,-10],[1190,34],[1020,54],[620,66],[220,58],[10,42],[-58,20]]));
const bedArt=`<ellipse cx="645" cy="122" rx="729" ry="22" fill="#5b3a33" opacity=".17"/>`+O(baseD)+P(baseD,'#cda674')+O(bedD)+P(bedD,'#efdcb6')+`<clipPath id="percy-bed-in"><path d="${bedD}"/></clipPath><g clip-path="url(#percy-bed-in)">`+P(c([[-80,-20],[-40,-90],[300,-120],[1000,-120],[1330,-60],[1190,-66],[620,-78],[140,-68],[-20,-30]]),'#f8e8c4')+`<ellipse cx="630" cy="6" rx="630" ry="40" fill="#d3b684"/></g>`+L([[-60,14],[10,38],[220,54],[620,62],[1150,50],[1316,30],[1356,-6]],[2,8,9,9,9,8,2],'#fffaf0');
/** His bed, drawn under him. */
export const bed=(opacity=1)=>`<g id="percy-bed" opacity="${opacity}">${bedArt}</g>`;
/** Paint he and his pig need, once for each drawing. */
export const paint=pigPaint+'<linearGradient id="percy-iris" x1="0%" y1="0%" x2="25%" y2="99%"><stop offset="0%" stop-color="#4a2017"/><stop offset="33.333333333333336%" stop-color="#9a4e25"/><stop offset="66.66666666666667%" stop-color="#da8432"/><stop offset="100%" stop-color="#ffc368"/></linearGradient>';
