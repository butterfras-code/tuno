// Ollie's daydream: the tiger he turns into, drawn as one animal at every size between the two. Each outline starts as his own
// (outlines.js) and travels point by point to the tiger's, so nothing ever fades from one picture to the other.
import {clamp,curve,hex,ink as line,mix,trace} from '../daisy/ink.js';
import {alert} from './outlines.js';
import {CREAM,DEEP,TEAL} from './collar.js';
const K='#43251f',D=Math.PI/180,N=96,f=v=>Math.round(v*100)/100,f1=v=>Math.round(v*10)/10;
let serial=0;
const clip=(d,art)=>{const id='ollie-tiger-c'+serial++;return `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${art}</g>`;};
/** Every piece is in every frame. This one just may not show. */
const shown=(on,art)=>`<g display="${on?'inline':'none'}">${art}</g>`;
/** The outline round two circles, always wound the same way, so a bent limb never tears. */
const hull=([x,y,r],[u,v,s])=>{const h=Math.hypot(u-x,v-y)||1,a=Math.atan2(v-y,u-x),t=Math.acos(clamp((r-s)/h,-1,1));let o='';
 for(let i=0;i<=8;i++){const b=a+t+(2*Math.PI-2*t)*i/8;o+=(i?'L':'M')+f1(x+r*Math.cos(b))+' '+f1(y+r*Math.sin(b));}
 for(let i=0;i<=8;i++){const b=a-t+2*t*i/8;o+='L'+f1(u+s*Math.cos(b))+' '+f1(v+s*Math.sin(b));}return o+'Z';};
/** A limb as one shape: a chain of circles, and `w` to make it fatter. */
const tube=(c,w=()=>0)=>{let d='';for(let i=0;i<c.length-1;i++)d+=hull([c[i][0],c[i][1],Math.max(.5,c[i][2]+w(i/(c.length-1)))],[c[i+1][0],c[i+1][1],Math.max(.5,c[i+1][2]+w((i+1)/(c.length-1)))]);return d;};
/** A smooth chain through a few circles. */
const flow=(p,m=5)=>{const q=[];for(let i=0;i<p.length-1;i++){const a=p[Math.max(0,i-1)],b=p[i],c=p[i+1],e=p[Math.min(p.length-1,i+2)];for(let s=0;s<m;s++){const t=s/m,k=.32;
 const h=(j)=>{const m1=(c[j]-a[j])*k,m2=(e[j]-b[j])*k,t2=t*t,t3=t2*t;return (2*t3-3*t2+1)*b[j]+(t3-2*t2+t)*m1+(-2*t3+3*t2)*c[j]+(t3-t2)*m2;};q.push([h(0),h(1),h(2)]);}}q.push(p.at(-1));return q;};
/** Points along one of his paths. */
function sample(d){const t=d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e-?\d+)?/g),o=[];let i=0,c='',x=0,y=0;const n=()=>+t[i++];
 while(i<t.length){if(/[a-zA-Z]/.test(t[i]))c=t[i++];if(c==='Z'||c==='z')continue;if(c==='M'||c==='L'){x=n();y=n();o.push([x,y]);if(c==='M')c='L';}else if(c==='H'){x=n();o.push([x,y]);}else if(c==='V'){y=n();o.push([x,y]);}
  else if(c==='C'){const a=[n(),n(),n(),n(),n(),n()];for(let s=1;s<=16;s++){const k=s/16,m=1-k;o.push([m*m*m*x+3*m*m*k*a[0]+3*m*k*k*a[2]+k*k*k*a[4],m*m*m*y+3*m*m*k*a[1]+3*m*k*k*a[3]+k*k*k*a[5]]);}x=a[4];y=a[5];}else throw new Error('path command '+c);}
 return o;}
const pathOf = (cat, id) => sample(cat[id]);
/** Reads his own transforms, which only ever translate and rotate. */
function matOf(cat, id) {
  let M = [1, 0, 0, 1, 0, 0];
  for (const [, kind, list] of cat[id + ' turn'].matchAll(/(\w+)\(([^)]*)\)/g)) {
    const a = list.split(/[ ,]+/).map(Number);
    if (kind === 'translate') M = mul(M, [1, 0, 0, 1, a[0], a[1]]);
    else {
      const c = Math.cos(a[0] * D),
        s = Math.sin(a[0] * D);
      M = mul(M, [c, s, -s, c, a[1] - c * a[1] + s * a[2], a[2] - s * a[1] - c * a[2]]);
    }
  }
  return M;
}
const mul=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
const ap=(M,p)=>p.map(([x,y,c])=>[M[0]*x+M[2]*y+M[4],M[1]*x+M[3]*y+M[5],c]);
// --- matching two outlines point for point
const even=p=>{const q=[...p,p[0]],L=[0];for(let i=1;i<q.length;i++)L.push(L[i-1]+Math.hypot(q[i][0]-q[i-1][0],q[i][1]-q[i-1][1]));const T=L.at(-1),o=[];let j=0;for(let i=0;i<N;i++){const s=T*i/N;while(L[j+1]<s)j++;const k=(s-L[j])/((L[j+1]-L[j])||1);o.push([mix(q[j][0],q[j+1][0],k),mix(q[j][1],q[j+1][1],k)]);}return o;};
const area=p=>p.reduce((s,[x,y],i)=>{const [u,v]=p[(i+1)%p.length];return s+x*v-u*y;},0);
const box=p=>{const X=p.map(a=>a[0]),Y=p.map(a=>a[1]),a=Math.min(...X),b=Math.min(...Y);return [a,b,Math.max(...X)-a||1,Math.max(...Y)-b||1];};
const shifts={},pairs=new WeakMap();
function pairUp(name,a,b){
 let A=even(a),B=even(b);if(area(A)*area(B)<0)A.reverse();if(!(name in shifts)){const p=box(A),q=box(B),g=(v,o)=>v.map(([x,y])=>[(x-o[0])/o[2],(y-o[1])/o[3]]),G=g(A,p),H=g(B,q);let best=1e9;for(let s=0;s<N;s++){let e=0;for(let i=0;i<N;i++){const r=G[(i+s)%N];e+=(r[0]-H[i][0])**2+(r[1]-H[i][1])**2;}if(e<best){best=e;shifts[name]=s;}}}
 const s=shifts[name];return [B.map((_,i)=>A[(i+s)%N]),B];}
const poly=p=>'M'+p.map(([x,y])=>f1(x)+' '+f1(y)).join('L')+'Z';
const smooth=p=>trace(p,true,10);
/** One outline round a limb: down one side, round the end, back up the other. */
const limb=q=>{const c=flow(q,8),L=[],R=[],n=c.length;let a0;for(let i=0;i<n;i++){const [x,y,r]=c[i],b=c[Math.min(n-1,i+1)],e=c[Math.max(0,i-1)],a=Math.atan2(b[1]-e[1],b[0]-e[0]);a0=a;L.push([x+r*Math.sin(a),y-r*Math.cos(a)]);R.push([x-r*Math.sin(a),y+r*Math.cos(a)]);}
 const [x,y,r]=c[n-1],cap=[];for(let i=1;i<10;i++){const t=a0-Math.PI/2+Math.PI*i/10;cap.push([x+r*Math.cos(t),y+r*Math.sin(t)]);}return [...L,...cap,...R.reverse()];};
const earPts=(x,y,r,a,p)=>p.map(([u,v])=>{const c=Math.cos(a*D),s=Math.sin(a*D);return [x+(u*c-v*s)*r,y+(u*s+v*c)*r];});
const SHELL=[[-.95,.8],[-1.02,.1],[-.76,-.62],[-.25,-.98],[.3,-.96],[.8,-.58],[1.02,.1],[.95,.8]],LIN=[[-.68,.8],[-.66,0],[-.28,-.56],[.18,-.62],[.6,-.3],[.66,.8]],PINK=[[-.3,.8],[-.26,.1],[.05,-.26],[.34,.04],[.4,.8]];
/** `u` 0 is Ollie and 1 the tiger; `o` opens the mouth; `lid` 1 shuts the eyes; `lift`/`tilt` move the tiger's head. */
function beast(cat,{u,o=0,lid=0,tilt=0,lift=0,wag=0,puff=0,}){
 const v=clamp(u),c=(a,b)=>hex(a,b,v),w=(a,b)=>mix(a,b,u),pt=(a,b)=>a.map((p,i)=>p.map((z,j)=>mix(z,b[i][j],u)));
 if(!pairs.has(cat))pairs.set(cat,{});const known=pairs.get(cat);
 const travel=(A,B)=>A.map(([x,y],i)=>[mix(x,B[i][0],u),mix(y,B[i][1],u)]);
 const go=(name,a,b)=>{const [A,B]=known[name]??=pairUp(name,a(),b());return travel(A,B);},live=(name,a,b)=>travel(...pairUp(name,a,b));
 const ink=(p,q,wa,wb,col)=>line(trace(pt(p,q),false,5),wa.map((z,i)=>Math.max(.05,mix(z,wb[i],v))),col,true);
 const blk=c('#643529','#2f1a17'),white=c('#f6d9a8','#fff3dc'),sw=w(3,3.3);
 const edge=(d,wd=sw)=>`<path d="${d}" fill="none" stroke="${K}" stroke-width="${f(wd)}"/>`,P=(d,fill,op=1)=>`<path d="${d}" fill="${fill}" opacity="${f(op)}"/>`,S=(p,fill,op=1)=>P(curve(p),fill,op);
 const fadeEdge=(p,y0,y1)=>line([...p,p[0]],[...p,p[0]].map(([,y])=>Math.max(.05,sw*clamp((y-y0)/(y1-y0)))),K,true);
 const T={cream:'#f3d9ae',shade:'#b9601f',lit:'#f6b25c'};
 const grad=(id,x1,y1,x2,y2,A,B)=>`<linearGradient id="ollie-tiger-${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${A.map((a,i)=>`<stop offset="${[0,.45,1][i]}" stop-color="${c(a,B[i])}"/>`).join('')}</linearGradient>`;
 const TG=['#f3a548','#e58a35','#c96a24'],defs=grad('Body',150,210,380,420,['#cd9560','#b98053','#82544a'],TG)+grad('Leg',170,280,250,330,['#dca366','#c08a58','#a9744b'],TG)+grad('Far',120,300,190,330,['#d29a60','#b98152','#a06a45'],['#e8923a','#d97d2d','#b9601f'])+grad('Face',96,70,mix(262,320,v),mix(190,220,v),['#dca766','#bd8556','#87584a'],TG)+grad('Tail',220,430,430,430,['#a8734c','#97603f','#7c472f'],['#e58a35','#e58a35','#e0832f']);
 // --- tail: lies round his feet, sweeps out along the floor, ends up behind the tiger
 const k0=[[332,384,16],[388,396,18],[398,434,19],[326,440,21],[214,437,18]],k1=[[352,404,18],[424,424,19],[448,452,19],[424,474,18],[366,478,16]],k2=[[372,424,21],[440,440,20],[500,420,18],[516,366,17],[486,322,16]];
 const tk=k0.map((p,i)=>p.map((z,j)=>{const m=k1[i][j],e=k2[i][j];const t=u;return (1-t)*(1-2*t)*z+4*t*(1-t)*m+t*(2*t-1)*e;})).map(([x,y,r],i)=>[x+wag*i*2.2*v,y-Math.abs(wag)*i*.6*v,r]);
 const tq=flow(tk,5),L=tq.length,ring=t=>{const i=Math.round(t*(L-1)),[x,y]=tq[i],[a,b]=tq[Math.min(L-1,i+1)],h=Math.hypot(a-x,b-y)||1,m=[-(b-y)/h,(a-x)/h];return line([[x+m[0]*26,y+m[1]*26],[x,y],[x-m[0]*26,y-m[1]*26]],[15,13,15],blk,true);};
 const tailArt=q=>clip(tube(q),P(tube(q),`url(#ollie-tiger-Tail)`)+[.3,.43,.56,.69].map(ring).join('')+P(tube(tq.slice(-5)),c('#4a251c','#2f1a17')));
 const tailBack=P(tube(tq,()=>1.5),K)+tailArt(tq),fr=tq.slice(Math.round(L*.42)),tailFront=shown(v<=.985,P(tube(fr,()=>1.5),K)+tailArt(tq.slice(Math.round(L*.36))));
 // --- body
 const chestUp=p=>p.map(([x,y])=>[x-puff*7*clamp((330-y)/110)*clamp((300-x)/160),y-puff*3*clamp((330-y)/110)]);
 const hide=[[196,340],[230,340],[240,390],[230,430],[196,430],[186,390]];
 const haunchFar=poly(go('fh',()=>pathOf(cat,'Far-haunch-Folded-leg'),()=>smooth(hide)));
 const torso=poly(chestUp(go('torso',()=>pathOf(cat,'Torso-Mantle'),()=>smooth([[120,196],[100,246],[96,300],[106,360],[140,410],[200,446],[320,448],[392,440],[424,396],[424,330],[398,268],[352,216],[300,186],[210,160]]))));
 const chestP=chestUp(go('chest',()=>pathOf(cat,'Chest-Bib'),()=>smooth([[104,214],[84,320],[120,430],[190,440],[214,380],[232,300],[224,230]]))),chest=poly(chestP);
 const body=P(torso,`url(#ollie-tiger-Body)`)+clip(torso,S([[340,460],[430,460],[440,300],[396,240],[404,330],[380,400],[320,430]],T.shade,v*.7)+P(chest,white)+S([[168,230],[196,300],[190,440],[230,440],[240,300],[228,232]],T.cream,v)+S([[300,178],[352,206],[398,262],[384,262],[344,226],[296,204]],T.lit,v)
  +ink([[298,232],[298,260],[274,288]],[[346,204],[338,246],[346,286]],[13,13,1],[17,15,1],blk)+ink([[330,262],[326,275],[322,284]],[[384,240],[362,276],[360,316]],[10,9,1],[17,15,1],blk)+ink([[272,206],[256,234],[220,256]],[[312,186],[306,226],[310,262]],[14,12,1],[17,15,1],blk)
  +ink([[132,262],[140,268],[146,264]],[[92,262],[116,276],[134,270]],[0,0,0],[12,9,1],blk)+ink([[134,300],[142,304],[148,300]],[[84,306],[112,320],[132,312]],[0,0,0],[12,9,1],blk))+edge(torso);
 const toe=(a,b)=>a.map((p,i)=>ink(p,b[i],[1.4,3,2.4],[1,4,3.4],K)).join(''),tt=(x,y,r,n)=>n.map(d=>[[x+d+3,y-r*.7],[x+d-2,y],[x+d,y+r*.86]]);
 const flp=go('far',()=>pathOf(cat,'Far-foreleg-Leg'),()=>limb([[160,268,8],[152,288,24],[142,318,35],[134,362,32],[126,412,27],[108,431,25]])),fl=poly(flp);
 const farLeg=P(fl,`url(#ollie-tiger-Far)`)+clip(fl,ink([[196,344],[168,322],[142,308]],[[176,308],[148,318],[104,310]],[10,10,1],[12,10,1],blk)+ink([[194,376],[172,362],[150,352]],[[172,340],[146,350],[104,342]],[9,9,1],[12,10,1],blk)+ink([[186,404],[172,394],[154,390]],[[164,372],[140,382],[100,374]],[6,6,1],[12,10,1],blk)
  +`<ellipse cx="${f(w(166,112))}" cy="${f(w(446,440))}" rx="${f(w(34,48))}" ry="${f(w(24,32))}" fill="${white}"/>`)+fadeEdge(flp,w(262,286),w(300,340))+toe([[[153,426],[147,437],[153,449]],[[165,426],[160,437],[165,449]],[[179,430],[176,440],[179,449]]],tt(104,434,23,[-9,3,15]));
 const ft=poly(go('foot',()=>limb([[340,430,12],[290,432,12],[240,432,11]]),()=>limb([[372,434,18],[300,434,18],[252,433,21]])));
 const foot=P(ft,`url(#ollie-tiger-Body)`)+clip(ft,S([[226,410],[262,408],[280,430],[272,460],[222,460]],white,v))+edge(ft)+toe([[[236,424],[232,432],[235,441]],[[244,424],[240,432],[243,441]],[[252,424],[248,432],[251,441]]],tt(246,434,19,[-8,3,14]));
 const hp=poly(go('haunch',()=>pathOf(cat,'Near-haunch-Hip-and-hock'),()=>smooth([[252,446],[250,392],[266,330],[312,286],[366,284],[412,322],[426,386],[412,436],[376,450]])));
 const haunch=P(hp,`url(#ollie-tiger-Body)`)+clip(hp,S([[260,440],[430,460],[440,330],[410,300],[412,390],[370,430]],T.shade,v*.8)+S([[282,326],[318,292],[362,292],[334,308],[298,346],[272,392]],T.lit,v)
  +ink([[358,350],[322,328],[268,344]],[[424,326],[384,318],[336,332]],[13,12,1],[17,14,1],blk)+ink([[358,388],[326,372],[282,380]],[[430,362],[386,354],[330,372]],[13,11,1],[17,14,1],blk)+ink([[346,416],[322,404],[292,406]],[[428,398],[388,392],[334,408]],[10,9,1],[17,14,1],blk))
  +ink([[310,307],[284,307],[262,318],[250,332],[240,360]],[[330,282],[284,306],[256,356],[248,404],[264,434]],[2,5,4,3,1],[1,6,6,5,1],K)+ink([[334,283],[352,322],[360,372],[352,410],[338,424]],[[366,284],[412,322],[426,386],[412,436],[376,450]],[1,3,3,3,2],[2,3.4,3.4,3.4,3],K);
 const nlp=go('near',()=>pathOf(cat,'Near-foreleg-Leg'),()=>limb([[226,274,50],[224,340,42],[214,408,31],[192,430,28]])),nl=poly(nlp);
 const nearLeg=P(nl,`url(#ollie-tiger-Leg)`)+clip(nl,S([[262,240],[290,340],[250,440],[222,440],[244,350]],T.shade,v*.8)+`<ellipse cx="${f(w(198,190))}" cy="${f(w(448,440))}" rx="${f(w(42,58))}" ry="${f(w(28,34))}" fill="${white}"/>`
  +ink([[252,330],[224,312],[194,326]],[[276,300],[238,304],[206,322]],[11,11,1],[15,13,1],blk)+ink([[242,362],[214,348],[192,362]],[[272,334],[236,340],[204,358]],[10,10,1],[15,13,1],blk)+ink([[234,396],[210,382],[192,392]],[[262,368],[230,374],[200,388]],[6,6,1],[15,13,1],blk)+ink([[186,310],[190,320],[194,330]],[[170,300],[190,318],[196,336]],[0,0,0],[15,13,1],blk))+fadeEdge(nlp,w(236,262),w(262,330))
  +toe([[[184,431],[178,442],[186,455]],[[201,432],[195,443],[201,455]],[[215,436],[211,444],[215,455]]],tt(184,432,26,[-12,3,18]));
 const sh=poly(smooth(pt([[178,262],[182,240],[204,226],[246,224],[272,238],[270,268],[200,276]],[[180,252],[186,220],[226,214],[272,226],[280,268],[262,300],[200,300]])));
 const shoulder=P(sh,`url(#ollie-tiger-Body)`)+ink([[242,288],[222,280],[204,288]],[[278,236],[274,268],[250,300]],[7,7,1],[15,12,1],blk)+ink([[262,226],[246,240],[222,254]],[[252,214],[244,240],[224,262]],[4,8,1],[14,12,1],blk);
 // --- his collar, let out as far as it goes
 const disc=(x,y,r,q)=>Array.from({length:24},(_,i)=>[x+r*Math.sin(i*Math.PI/12),y-q*Math.cos(i*Math.PI/12)]);
 const band=poly(go('collar',()=>pathOf(cat,'Chest-Collar-band'),()=>smooth([[102,232],[130,282],[186,298],[242,272],[292,204],[308,220],[260,298],[190,327],[118,311],[92,256]])));
 const tagD=poly(go('tag',()=>pathOf(cat,'Chest-Collar-tag'),()=>disc(180,346,25,25))),letter=poly(go('letter',()=>pathOf(cat,'Chest-Collar-letter'),()=>disc(180,346,9,13)));
 const collar=P(band,TEAL)+edge(band)+P(tagD,CREAM)+edge(tagD)+`<path d="${letter}" fill="none" stroke="${DEEP}" stroke-width="${f(w(4.2,6))}"/>`;
 // --- head
 const Mf=matOf(cat,'Head-Far-ear'),Mn=matOf(cat,'Head-Near-ear');
 const ear=(n,M,...e)=>{const s=poly(go(n+'s',()=>ap(M,pathOf(cat,`Head-${n}-ear-Shell`)),()=>smooth(earPts(...e,SHELL)))),l=poly(go(n+'l',()=>ap(M,pathOf(cat,`Head-${n}-ear-Lining`)),()=>smooth(earPts(...e,LIN))));return P(s,c('#a87049','#2f1a17'))+P(l,c('#eba586','#fff3dc'))+S(earPts(...e,PINK),'#d79a7e',v)+edge(s);};
 const F=[[184,24],[238,32],[286,64],[310,112],[322,162],[340,194,1],[304,200],[314,232,1],[284,232],[276,262,1],[248,250],[222,262],[150,262],[116,250],[92,258],[90,232],[62,226,1],[76,198],[56,184,1],[74,156],[78,108],[100,62],[136,36]];
 const open=clamp(o,0,1.1),kj=mix(.34,1,open),km=mix(.015,1,open),g=Math.max(.03,open),sy=(p,k,y0)=>p.map(([x,y,q])=>[x,y0+(y-y0)*k,...(q?[1]:[])]);
 const faceD=poly(go('face',()=>pathOf(cat,'Head-Skull-Face'),()=>smooth(F)));
 const fs=(a,b,wa,wb)=>ink(a,b,wa,wb,blk);
 const faceArt=S([[320,120],[340,200],[300,280],[240,270],[262,220],[270,150],[262,90]],T.shade,v*.7)
  +`<g opacity="${f(v*100)/100}">`+S(pt([[84,170],[102,178],[116,196],[124,210],[96,204]],[[56,170],[96,176],[108,214],[98,270],[50,260]]),white)+S(pt([[236,180],[206,178],[186,190],[176,206],[210,206],[240,190]],[[334,176],[284,170],[250,190],[238,262],[290,280],[340,230]]),white)+S([[66,226],[92,192],[130,184],[210,188],[256,184],[312,230],[300,290],[80,290]],white)+S([[340,196],[306,196],[280,230],[262,280],[300,280],[340,240]],T.cream)+'</g>'
  +S(pt([[98,112],[106,104],[120,104],[128,112],[116,110],[102,118]],[[92,104],[108,74],[138,84],[142,98],[118,102],[98,118]]),white,v)+S(pt([[168,106],[180,100],[196,100],[206,110],[192,106],[176,110]],[[196,92],[214,76],[242,78],[256,96],[238,98],[206,98]]),white,v)
  +S([[136,60],[160,40],[200,40],[176,60],[166,120],[150,120]],T.lit,v)
  +S(pt([[126,93],[125,91],[140,98],[150,109],[154,92],[162,77],[163,92],[172,103],[178,90],[190,79],[181,94],[177,115],[168,104],[159,98],[154,110],[152,124],[140,103]],[[120,72],[124,50],[136,62],[150,84],[158,56],[164,30],[172,56],[180,84],[198,60],[214,46],[208,74],[186,102],[176,96],[166,80],[156,98],[146,102],[128,90]]),c('#54301f','#2f1a17'))
  +fs([[118,86],[124,90],[130,96]],[[100,72],[108,84],[112,98]],[4,4,1],[8,8,1])+fs([[138,82],[140,90],[143,98]],[[142,34],[146,44],[148,56]],[6,5,1],[8,7,1])+fs([[174,72],[173,80],[169,90]],[[186,32],[186,44],[182,58]],[6,5,1],[8,7,1])+fs([[190,76],[190,82],[184,92]],[[226,42],[236,56],[238,72]],[5,5,1],[10,9,1])+fs([[214,86],[214,92],[210,98]],[[258,50],[262,68],[256,86]],[0,0,0],[10,9,1])
  +fs([[252,106],[232,104],[212,122]],[[300,118],[276,120],[256,134]],[13,10,1],[14,11,1])+fs([[256,134],[232,132],[212,150]],[[312,150],[284,150],[262,164]],[12,10,1],[14,11,1])+fs([[250,162],[228,160],[208,170]],[[318,184],[292,186],[272,202]],[9,8,1],[12,10,1])+fs([[236,92],[226,94],[218,100]],[[284,80],[264,88],[256,104]],[0,0,0],[12,9,1])
  +fs([[86,146],[98,154],[106,160]],[[82,130],[96,138],[104,150]],[7,6,1],[11,8,1])+fs([[92,164],[102,170],[112,174]],[[70,172],[88,176],[98,190]],[6,5,1],[11,8,1])+fs([[98,112],[108,106],[120,110]],[[98,86],[106,94],[104,106]],[2,4,1],[9,7,1]);
 const y190=(p,k)=>sy(p,k,190);
 const jawD=poly(live('jaw',smooth(y190([[113,186],[114,204],[122,228],[134,243],[148,246],[163,240],[174,222],[180,202],[180,184]],g)),smooth(sy([[96,214],[92,262],[108,310],[140,338],[176,340],[214,322],[240,280],[246,216]],kj,184).map(([x,y])=>[mix(168+(x-168)*.88,x,open),y-mix(19,0,open)]))));
 const mouthD=poly(live('mouth',smooth([[119,194],[131,194],[146,190],[161,192],[175,191],...y190([[173,208],[165,224],[152,234],[139,234],[128,225],[121,210]],g)]),smooth(sy([[104,178],[142,170],[178,174],[222,180],[236,214],[228,268],[204,306],[166,318],[132,304],[108,262],[98,214]],km,186))));
 const tongue=poly(live('tongue',smooth(y190([[126,240],[131,219],[147,212],[163,217],[168,240],[146,250]],g)),smooth(sy([[120,300],[126,262],[150,242],[182,240],[206,258],[212,300],[170,330]],km,186))));
 const ku=mix(.34,1,open),kc=clamp(g*1.4,.05,1);
 const fang=(a,b,op=1)=>{const p=pt(a,b),d='M'+trace(p.map(([x,y],i)=>[x,y,b[i][2]]),true,6).map(([x,y])=>f(x)+' '+f(y)).join('L')+'Z';return `<g opacity="${f(op)}">`+P(d,'#fffaf0')+edge(d,w(1.4,2.6))+'</g>';};
 const up=p=>sy(p,ku,186),lo=p=>sy(p,km,186),cy=y=>195+(y-195)*kc;
 const teeth=fang([[133,232],[132,230],[133,228],[134,230],[134,232]].map(([x,y])=>[x,190+(y-190)*g]),lo([[122,292,1],[118,264],[126,246,1],[138,268],[138,298,1]]),v*clamp(open*3-.6))+fang([[162,232],[162,230],[163,228],[164,230],[163,232]].map(([x,y])=>[x,190+(y-190)*g]),lo([[196,298,1],[200,268],[212,248,1],[218,272],[214,294,1]]),v*clamp(open*3-.6))
  +fang([[126,195],[137,195],[134,cy(201)],[131,cy(208)],[128,cy(201)]],up([[112,184,1],[136,184,1],[132,212],[122,234,1],[114,212]]),Math.max(v,clamp(open*5)))+fang([[157,193],[168,193],[166,cy(200)],[163,cy(207)],[160,cy(200)]],up([[186,188,1],[216,192,1],[212,222],[200,246,1],[190,220]]),Math.max(v,clamp(open*5)));
 const inc=[144,155,166,176].map(x=>{const p=[[x-5,181],[x+5,182],[x+4,192],[x-4,192]];return `<g opacity="${f(v*clamp(open*3))}">`+S(p,'#fffaf0')+edge(poly(smooth(p)),2.4)+'</g>';}).join('');
 const mzT=[[92,176],[94,152],[116,138],[142,136],[174,134],[214,142],[240,166],[242,190],[222,200],[196,194],[168,184],[144,182],[122,190],[102,192]],mzD=poly(go('mz',()=>smooth([[112,188],[107,172],[118,162],[135,166],[155,163],[176,156],[192,160],[192,176],[186,187],[173,191],[160,192],[146,189],[133,194],[121,194]]),()=>smooth(mzT)));
 const nose=poly(go('nose',()=>pathOf(cat,'Head-Muzzle-and-jaw-Nose-Leather'),()=>smooth([[122,132],[136,124],[154,122],[172,128],[176,138],[160,152],[148,158],[134,150]])));
 const eye=(n,id,x,y,W,H,s,pc)=>{let p=go('eye'+n,()=>pathOf(cat,'Head-Eyes-'+id),()=>trace([[x-W,y+s*4,1],[x-W*.3,y-H],[x+W*.45,y-H*.8],[x+W,y-s*5,1],[x+W*.35,y+H*.7],[x-W*.4,y+H*.75]],true,10));const b=box(p),cx=b[0]+b[2]/2,cyy=b[1]+b[3]*.62;const q=1-lid;p=p.map(([a,z])=>[a,cyy+(z-cyy)*q]);const d=poly(p);
  const shut=line(trace([[b[0]-2,cyy-2],[cx,cyy+w(5,7)],[b[0]+b[2]+2,cyy-3]],false,8),[1.5,w(3.6,6),1.5],K,true);
  return shown(q<.12,shut)+shown(q>=.12,P(d,c('#b0c480','#a6bd4f'))+clip(d,`<ellipse cx="${f(w(pc[0],x-2))}" cy="${f(w(pc[1],y-1))}" rx="${f(w(pc[2],H*.62))}" ry="${f(w(pc[3],H*.62))}" fill="${c('#2b1a16','#2f1a17')}"/><circle cx="${f(w(pc[0]-3,x-5))}" cy="${f(w(pc[1]-4,y-4))}" r="2" fill="#fff"/>`)+edge(d,w(2.4,3))+ink([[x-W,y],[x,y],[x+W,y]].map((_,i)=>[b[0]+b[2]*i/2,cyy-(i===1?b[3]*.62:0)*q]),[[x-W-6,cyy+(y+s*6-cyy)*q],[x-W*.2,cyy+(y-H-1-cyy)*q],[x+W+5,cyy+(y-s*8-cyy)*q]],[0,0,0],[2,8,2],K));};
 const wk=[[[[115,183],[80,169],[37,179]],[[104,164],[60,150],[10,160]]],[[[115,186],[80,183],[44,205]],[[102,170],[56,170],[8,192]]],[[[118,190],[85,198],[60,224]],[[104,178],[64,190],[22,220]]],[[[174,176],[215,150],[269,157]],[[212,158],[270,142],[336,146]]],[[[175,179],[220,165],[258,182]],[[214,166],[276,164],[344,182]]],[[[174,184],[220,182],[244,211]],[[212,174],[268,184],[326,216]]]];
 const head=ear('Far',Mf,100,54,32,-26)+ear('Near',Mn,252,46,36,24)+P(faceD,`url(#ollie-tiger-Face)`)+clip(faceD,faceArt)+edge(faceD)
  +P(jawD,white)+clip(jawD,S(sy([[240,210],[250,280],[210,330],[150,350],[180,320],[222,270]],kj,184),T.cream,v))+edge(jawD,open<.05?w(1.2,3.2):w(2.6,3.2))
  +shown(open>=.02||v<=.5,P(mouthD,c('#6d1f25','#7a2028'))+clip(mouthD,P(tongue,'#e27a78')+S(sy([[104,176],[230,176],[226,204],[166,196],[108,206]],mix(.3,1,open),176),'#4e1219',v))+edge(mouthD,w(2,3)))+teeth+inc
  +P(mzD,white,w(.85,1))+clip(mzD,S([[244,160],[250,200],[196,204],[212,186]],T.cream,v))+shown(v>.02,edge(mzD,w(0.1,3)))+ink([[113,190],[121,195],[133,195],[146,190],[160,193],[173,192],[181,186]],[[94,184],[104,193],[122,190],[144,182],[168,184],[196,194],[222,200]],[1.5,3,2.8,3.2,2.8,3,1.5],[1,2,2,2,2,2,1],K)
  +S(pt([[130,170],[136,150],[146,144],[156,150],[158,168],[144,172]],[[118,142],[130,96],[150,86],[172,96],[176,140],[148,148]]),c('#c99461','#e58a35'),clamp(v*2.5))+fs([[134,120],[146,122],[160,120]],[[128,112],[146,118],[166,110]],[0,0,0],[1,5,1])+fs([[134,130],[146,132],[160,130]],[[126,122],[146,128],[170,120]],[0,0,0],[1,5,1])
  +P(nose,c('#a8604f','#d9777a'))+edge(nose,w(2.2,2.8))+ink([[144,184],[144,187],[146,190]],[[148,157],[148,170],[146,183]],[2.4,2.4,2],[4,4,3],K)
  +[[[121,183],[106,162]],[[119,189],[112,172]],[[126,187],[124,166]],[[165,178],[196,158]],[[170,182],[208,166]],[[163,184],[196,174]],[[168,186],[216,176]]].map(([a,b])=>`<circle cx="${f(w(a[0],b[0]))}" cy="${f(w(a[1],b[1]))}" r="${f(w(1.2,2.3))}" fill="${K}"/>`).join('')
  +eye('f','Far-iris',112,114,17,11,-1,[114,136,10,14])+eye('n','Near-iris',216,110,24,13,1,[182,130,13.5,15])
  +wk.map(([a,b])=>line(trace(pt(a,b),false,6),[w(2.6,4.4),w(2.4,3.6),1],'#a8795a',true)+line(trace(pt(a,b),false,6),[w(1.8,3),w(1.6,2.4),.6],'#fffaf0',true)).join('');
 const Mc=matOf(cat,'Head'),rad=(5+tilt)*D,cc=Math.cos(rad),ss=Math.sin(rad),Mt=mul([cc,ss,-ss,cc,190-cc*190+ss*220,220-ss*190-cc*220],[1,0,0,1,0,-14-lift]),M=Mc.map((z,i)=>f(mix(z,Mt[i],u)*1000)/1000);
 const s=w(1,1.93),X=w(130,-62),Y=450-450*w(1,1.93)+w(0,28);
 return `<g transform="translate(${f(X)} ${f(Y)}) scale(${f(s*100)/100})">`+`<defs>${defs}</defs><ellipse cx="${f(w(232,270))}" cy="451" rx="${f(w(190,250))}" ry="17" fill="#8d4e27" opacity=".2"/>`+tailBack+P(haunchFar,`url(#ollie-tiger-Far)`)+edge(haunchFar)+body+farLeg+foot+haunch+nearLeg+shoulder+shown(v<.5,clip(torso,P(poly(chestP.map(([x,y])=>[x,170+(y-170)*mix(1,.42,clamp(v/.5))])),white)))+tailFront+collar+`<g transform="matrix(${M.join(' ')})">${head}</g></g>`;}

let paired=false;
/** Ollie on his way to the tiger and back. `cat` is the outline set he starts from. */
export function tiger(cat,pose){
 // Match the outlines once, always from the same pose, so a frame never depends on which one was drawn first.
 if(!paired){paired=true;beast(alert,{u:0});}
 serial=0;
 return beast(cat,pose);
}
