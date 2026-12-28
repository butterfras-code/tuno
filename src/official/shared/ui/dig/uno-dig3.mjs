// Uno digging with his front paws: one still. Side view, facing screen left. His own bone lengths, coat, collar, tail and profile head.
// The trunk is one solid piece turned about his hips, so his chest goes down and his rump stays up. The ground is y 1085.
import {uno,S} from '../uno/story/figure.js';
import {curve,whip,bendy,taper} from '../uno/story/tail.js';
import {profile,shadow,NAPE,THROAT} from '../uno/story/profile.js';
import {ik,limb,lerp} from '../uno/story/trot.js';
const rad=Math.PI/180,f1=v=>v.toFixed(1),COAT='#28232a',FAR='#1b171a',HEAD=.86,P=(d,f,x='')=>`<path d="${d}" fill="${f}" ${x}/>`,O=(p,x,y)=>[p[0]+x,p[1]+y];
export const POSE={drop:16.5,hip:[1010,462],hp:[262,672],ht:-39,
  // front paws: ball of the foot, how far the pastern leans, how far the toes point down
  near:{ball:[134,996],lean:66,toes:62},far:{ball:[596,1002],lean:-52,toes:94},
  hn:{ball:[1010,1065],lean:20},hf:{ball:[900,1056],lean:20},
  tail:t=>-14-100*t,mouth:0,blink:0,ear:-4,gaze:[-3,6]};
const toesArt=(l,far)=>`<g transform="translate(${f1(l.ball[0])} ${f1(l.ball[1])}) rotate(${f1(-l.a)})">`+P('M-66-7C-58-19-44-23-30-21C-42-15-54-9-61-1Z',far?'#262125':'#4a3e40')+P('M-49 15Q-55 5-47-4Q-47 5-42 15ZM-27 16Q-33 6-25-3Q-25 7-20 16Z',S)+P('M-73 9Q-81 10-82 16Q-75 17-69 14ZM-55 13Q-62 13-64 18Q-57 19-51 17Z',far?'#3a3336':'#6a5a55')+'</g>';
const TUCK=690;
export function dig(o={}){
  const Q={...POSE,...o},small=Q.small,id=Q.id??'uno-dig',LW=small?34:17,rim=Q.rim;
  const H0=[1034,440],c=Math.cos(Q.drop*rad),s=Math.sin(Q.drop*rad),B=([x,y])=>{const a=x-H0[0],b=y-H0[1];return [Q.hip[0]+a*c+b*s,Q.hip[1]-a*s+b*c];};
  const foot=(ball,a,len)=>{const u=Math.cos(a*rad),v=Math.sin(a*rad);return {ball,a,toe:[ball[0]-len*.56*u,ball[1]+len*.56*v],tip:[ball[0]-len*u,ball[1]+len*v]};};
  const fore=(q,far)=>{const F=foot(q.ball,q.toes,70),wr=[F.ball[0]+88*Math.sin(q.lean*rad),F.ball[1]-88*Math.cos(q.lean*rad)],sh=B([far?424:412,590]),el=ik(sh,wr,172,290,-1),blade=B([far?432:444,330]);
    const l=limb([lerp(blade,sh,.45),sh,lerp(sh,el,.6),el,lerp(el,wr,.5),lerp(el,wr,.9),lerp(wr,F.ball,.1),lerp(wr,F.ball,.55),F.ball,F.toe,F.tip],
      far?[56,[60,36],62,54,40,29,[33,25],[21,22],[20,21],[15,20],[10,11]]:[[62,40],[84,30],[80,56],[60,54],[43,40],[30,30],[35,26],[22,23],[21,22],[15,21],[10,11]]);
    const loc=([x,y])=>(x-Q.hip[0])*s+(y-Q.hip[1])*c+440,e=loc(el),w=loc(wr);return {...F,sh,el,wr,tuck:e<TUCK?Math.min(1,Math.max(0,(TUCK-e)/Math.max(40,w-e))):0,...l};};
  const back=(q,far)=>{const F=foot(q.ball,0,76),hip=B([far?1010:1034,440]),hk=[F.ball[0]+152*Math.sin(q.lean*rad),F.ball[1]-152*Math.cos(q.lean*rad)],kn=ik(hip,hk,256,284,1);
    const l=limb([[hip[0]+20,hip[1]-70],[hip[0]+12,hip[1]+10],lerp(hip,kn,.55),kn,lerp(kn,hk,.5),lerp(kn,hk,.86),lerp(hk,F.ball,.04),lerp(hk,F.ball,.5),F.ball,F.toe,F.tip],
      far?[96,[110,118],[110,112],[80,68],[50,44],[29,30],[32,25],[21,22],[20,21],[15,20],[10,11]]:[[84,100],[112,136],[118,120],[88,72],[54,46],[31,32],[34,26],[22,23],[21,22],[15,21],[10,11]]);
    const hb=l.L[5],b0=B([1152,356]),b1=B([1186,448]),b2=O(lerp(B([1166,558]),hk,.06),0,0),b3=O(lerp(b2,hb,.42),-30,0),b4=O(lerp(b2,hb,.76),-24,0),L=[b0,b1,b2,b3,b4,...l.L.slice(5)];
    return {...F,hip,kn,hk,L,R:l.R,d:curve([...L,...l.R.slice().reverse()],true)};};
  const nf=fore(Q.near),ff=fore(Q.far,true),nh=back(Q.hn),fh=back(Q.hf,true);
  const hr=Q.ht*rad,Hd=([x,y])=>[Q.hp[0]+HEAD*(x*Math.cos(hr)-y*Math.sin(hr)),Q.hp[1]+HEAD*(x*Math.sin(hr)+y*Math.cos(hr))],nape=Hd(NAPE),thr=Hd(THROAT),W=B([482,272]),low=B([384,690]);
  const crest=[O(lerp(W,nape,.5),0,-14),lerp(W,nape,.9),lerp(nape,thr,.22)];
  const body=curve([lerp(nape,thr,.5),thr,lerp(thr,low,.45),low,...[[452,700],[540,700],[670,680],[806,630],[958,560],[1154,540],[1184,420],[1122,318],[980,268],[700,272]].map(B),O(W,16,-4),...crest],true);
  const root=B([1080,364]),spine=bendy(...root,490,Q.tail),tw=s=>taper(s)*(1-.12*s)*(small?1.15:1),tail=whip(spine,tw,id+'-tail',Q.otherSide?1:0),rootD=whip.root(.84,-.84,4),rootLit=whip.root(.92,.28,4);
  const line=(d,w=LW)=>P(d,S,`stroke="${S}" stroke-width="${w}"`),toes=(l,f)=>small?'':toesArt(l,f),place=`translate(${f1(Q.hp[0])} ${f1(Q.hp[1])}) rotate(${f1(Q.ht)}) scale(${HEAD})`;
  const A=lerp(W,nape,Q.collar??.66),Bc=lerp(thr,low,.26),ax=[Bc[0]-A[0],Bc[1]-A[1]],al=Math.hypot(...ax),N=[-ax[1]/al,ax[0]/al],s1=N[0]>0?1:-1,q=(t,o)=>{const bow=Math.sin(Math.PI*t)*44;return [A[0]+ax[0]*t+N[0]*s1*(bow+o),A[1]+ax[1]*t+N[1]*s1*(bow+o)];},K=[0,.2,.4,.6,.8,1],ring=q(.9,34);
  const collar=P(curve([...K.map(t=>q(t,-20)),...[...K].reverse().map(t=>q(t,20))],true),'url(#uno-leather)','stroke="#160f11" stroke-width="7"')+P(curve([...K.slice(1,-1).map(t=>q(t,-12)),...K.slice(1,-1).reverse().map(t=>q(t,-2))],true),'#ff7445')+
    `<g transform="translate(${f1(ring[0])} ${f1(ring[1])}) rotate(-8)"><path d="M0-14Q10 2 0 14" fill="none" stroke="#e2b792" stroke-width="7"/><ellipse cy="42" rx="20" ry="29" fill="url(#uno-leather)" stroke="#201214" stroke-width="6"/>${P('M8 22Q20 34 12 54Q12 36 8 22','#ffb480')}</g>`;
  const mid=(l,i,k)=>lerp(l.L[i],l.R[i],k);
  const leg=(l,n)=>{const hind=n==='nh',from=3+1.9*(l.tuck??0),at=(i,k)=>{const j=Math.min(7,Math.floor(i));return lerp(mid(l,j,k),mid(l,j+1,k),i-j);},grow=i=>Math.min(1,Math.max(0,(i-from)/.8)),lower=(b,k0,k1)=>{const J=[from,...I.filter(i=>i>from+.05&&i<=b)];return curve([...J.map(i=>at(i,k0)),...J.slice().reverse().map(i=>at(i,i===from||i===b?k0:k0+(k1-k0)*grow(i)))],true);},I=[...Array(9).keys()],strip=(a,b,k0,k1)=>curve([...I.slice(a,b+1).map(i=>mid(l,i,k0)),...I.slice(a,b+1).reverse().map(i=>mid(l,i,i===a||i===b?k0:k1))],true),plane=(ix,k0,ks)=>curve([...ix.map(i=>mid(l,i,k0)),...ix.map((i,n)=>mid(l,i,ks[n])).reverse()],true);
    const seam=(a,b)=>{const c=l.d.replace('Z','').split('C');return 'M'+c[a].trim().split(' ').slice(-2).join(' ')+'C'+c.slice(a+1,b+1).join('C');};
    return `<clipPath id="${id}-${n}"><path d="${l.d}"/></clipPath>`+P(l.d,COAT)+`<g clip-path="url(#${id}-${n})">`+P(hind?strip(3,8,-.05,.2):lower(8,-.05,.2),'#574238')+P(plane(hind?[0,1,2,3,4]:[0,1,2,3],1.06,hind?[1,.7,.6,.7,.9]:[1,.56,.86,1.06]),hind?'#38323a':'#2d272e',hind?'':`opacity="${(1-Math.min(1,2.5*(l.tuck??0))).toFixed(2)}"`)+(hind?P(plane([1,2,3,4],-.06,[.02,.12,.13,-.05]),'#1f1b1f'):'')+P(hind?strip(4,7,1.05,.76):lower(7,1.05,.76),'#3d363d')+'</g>'+(hind?`<path d="${seam(17,19)}" fill="none" stroke="${S}" stroke-width="8"/>`:'')+toes(l);};
  const headShape=`<g transform="${place}">${shadow(Q.mouth)}</g>`;
  const defs=uno({}).match(/<defs>[\s\S]*?<\/defs>/)[0];
  const tailBody=tail.match(/<path d="([^"]*)"/)[1];
  const halo=rim?`<g id="${id}-rim">`+[body,nf.d,ff.d,nh.d,fh.d,tailBody].map(d=>P(d,rim,`stroke="${rim}" stroke-width="${LW+(Q.rimW??26)}"`)).join('')+`<g transform="${place}">${shadow(Q.mouth).replace(/fill="[^"]*"/g,`fill="${rim}"`).replace(/stroke="[^"]*"/g,`stroke="${rim}"`).replace(/stroke-width="[^"]*"/g,`stroke-width="${LW+(Q.rimW??26)+4}"`)}</g></g>`:'';
  const far=l=>line(l.d)+P(l.d,FAR)+toes(l,true);
  return {joints:{nf,ff,nh,fh},defs,svg:halo+tail+far(fh)+far(ff)+line(nh.d)+headShape+line(body)+line(nf.d)+`<clipPath id="${id}"><path d="${body}"/></clipPath>`+P(body,COAT)+P(rootD,COAT)+P(rootLit,'#474047')+P(nh.d,COAT)+
    `<g clip-path="url(#${id})">`+P(curve([Hd([128,-130]),O(lerp(W,nape,.5),20,26),O(W,16,40),...[[700,304],[860,300],[992,310],[1108,356],[1184,300],[880,180]].map(B),O(W,-30,-60)],true),'#413b42')+
      P(curve([[360,740],[460,668],[560,664],[690,630],[826,560],[908,480],[1000,700],[400,820]].map(B),true),'#1f1b1f')+'</g>'+
    leg(nh,'nh')+leg(nf,'nf')+collar+`<g transform="${place}">${profile({blink:Q.blink,mouth:Q.mouth,ear:Q.ear,gaze:Q.gaze})}</g>`};
}
