// Where Daisy sleeps: a round fleece bed, and her flamingo hung over its edge. Nothing here moves by itself.
// The flamingo is pink corduroy with a white belly, long floppy orange legs, a white cuff and an orange beak with a lumpy black tip.
// It is kept plainer and smaller than Daisy on purpose.
import {G,INK,S,clip,curve,f1,ink,trace} from './ink.js';
const F={pink:'#e4488f',lit:'#f47fb3',shade:'#c4377c',white:'#fbf4ea',whiteShade:'#d3c3bb',orange:'#ee7d28',orangeLit:'#fba257',orangeShade:'#cf6219',black:'#2b2327',blackLit:'#57494f'};
const line=(p,n)=>{const q=trace(p,false,24),L=[0];for(let i=1;i<q.length;i++)L.push(L[i-1]+Math.hypot(q[i][0]-q[i-1][0],q[i][1]-q[i-1][1]));const T=L.at(-1);let k=0;
  return Array.from({length:n+1},(_,i)=>{const d=T*i/n;while(k<L.length-2&&L[k+1]<d)k++;const u=(d-L[k])/(L[k+1]-L[k]||1);return [0,1].map(a=>q[k][a]+(q[k+1][a]-q[k][a])*u);});};
const f=v=>v.map(f1).join(' ');
/** A ribbed tube. `lit` is the side the light falls on: -1 left of travel, 1 right. */
const cord=(p,w,ribs,[base,lit,shade],{side=1,cap=1}={})=>{const n=ribs*4,q=line(p,n),dir=i=>{const a=q[Math.max(0,i-1)],b=q[Math.min(n,i+1)],h=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return [(b[0]-a[0])/h,(b[1]-a[1])/h];};
  const half=i=>{const s=i/n*(w.length-1),k=Math.min(w.length-2,Math.floor(s));return (w[k]+(w[k+1]-w[k])*(s-k))/2;},at=(i,o,b=0)=>{const [x,y]=dir(i),h=half(i);return [q[i][0]-y*h*o+x*b,q[i][1]+x*h*o+y*b];};
  const edge=o=>q.map((_,i)=>at(i,o*(1+.06*Math.abs(Math.sin(Math.PI*i/4))))),L=edge(1),R=edge(-1).reverse(),e=dir(n),r=half(n)*.55*cap,end=[[L.at(-1)[0]+e[0]*r,L.at(-1)[1]+e[1]*r],[R[0][0]+e[0]*r,R[0][1]+e[1]*r]];
  const d=`M${L.map(f).join('L')}C${f(end[0])} ${f(end[1])} ${f(R[0])}L${R.map(f).join('L')}Z`;
  const strip=(a,b,i0,i1,c)=>{const u=[],v=[];for(let i=i0;i<=i1;i++){u.push(at(i,a));v.unshift(at(i,b));}return `<path d="M${[...u,...v].map(f).join('L')}Z" fill="${c}"/>`;};
  let x=strip(-side*.38,-side*1.02,0,n,shade)+strip(side*.62,side*.3,Math.round(n*.3),Math.round(n*.62),lit);
  return `<path d="${d}" fill="${INK}" stroke="${INK}" stroke-width="18" stroke-linejoin="round"/><path d="${d}" fill="${base}"/>${x}`;};
const pinks=[F.pink,F.lit,F.shade],oranges=[F.orange,F.orangeLit,F.orangeShade],far=['#d86c1f','#e67a2a','#b9540f'];
function flamingo(){
  // the body tapers to a tail on the left; the wing lies over it, pink above and white beneath
  const body=[[708,794,1],[790,756],[880,730],[970,730],[1034,760],[1054,812],[1030,864],[960,900],[870,908],[790,878],[742,836]];
  const wing=[[1016,786],[930,764],[820,776],[752,806],[700,858,1],[780,884],[870,880],[950,858],[1004,824]];
  const under=[[700,858,1],[790,850],[880,842],[960,822],[1030,800,1],[1040,860],[900,920],[760,910]];
  const head=[[1144,872],[1160,838],[1200,822],[1242,838],[1268,876],[1270,920],[1250,950],[1184,958],[1154,928]];
  const cuff=[[1174,934],[1214,944],[1262,928],[1274,954],[1268,984],[1222,996],[1184,988],[1172,962]];
  const beak=[[1180,982],[1222,990],[1270,974],[1286,1010],[1276,1048],[1246,1078],[1210,1080],[1196,1064],[1204,1034]];
  const tip=[[1212,1052],[1246,1058],[1278,1036],[1272,1070],[1250,1098],[1214,1114],[1178,1108],[1172,1090],[1194,1076]];
  const shut=(p,w)=>ink([...p,p[0],p[1]],w);
  return G('flamingo',
    cord([[850,862],[760,866],[660,872],[560,886],[484,924],[452,990]],[40,40,40,41,46,64],8,far,{side:1})+
    cord([[872,876],[800,900],[710,914],[630,938],[584,984],[572,1040]],[44,44,44,46,54,72],7,oranges,{side:1})+
    cord([[960,820],[1024,774],[1086,748],[1146,768],[1186,820],[1202,872]],[100,88,76,72,76,86],6,pinks,{side:-1,cap:0})+
    S(body,F.white)+clip('toy-body',curve(body),S([[760,870],[870,892],[980,866],[1060,820],[1060,930],[740,930]],F.whiteShade,'opacity=".6"')+S([[690,794],[780,740],[960,710],[1080,740],[1070,830],[1030,800],[960,800],[800,812]],F.shade))+shut(body,[9,12,12,12,10,9])+
    S(wing,F.pink)+clip('toy-wing',curve(wing),S(under,F.white))+shut(wing,[8,10,11,11,8])+
    '<g id="daisy-toy-head" transform="rotate(-26 1200 860)">'+S(tip,F.black)+shut(tip,[8,9,8])+
    S(beak,F.orange)+clip('toy-beak',curve(beak),S([[1180,970],[1206,1020],[1236,1080],[1180,1080]],F.orangeShade))+shut(beak,[9,10,9])+
    S(cuff,F.white)+shut(cuff,[8,9,8])+
    S(head,F.pink)+clip('toy-head',curve(head),S([[1250,830],[1238,890],[1210,940],[1180,970],[1290,970],[1290,850]],F.shade)+S([[1164,876],[1178,850],[1204,840],[1200,854],[1182,872],[1174,896]],F.lit))+
    ink([[1150,852],[1142,884],[1154,928],[1184,958],[1250,950],[1270,920],[1268,876],[1242,838],[1212,825]],[5,12,12,12,13,13,7])+
    `<ellipse cx="1216" cy="894" rx="10" ry="15" transform="rotate(10 1216 894)" fill="#1b1316"/><circle cx="1213" cy="888" r="3.6" fill="#fff"/></g>`);
}
const B={fleece:'#f3e9d8',fleeceLit:'#fdf7ec',fleeceShade:'#d9c8b4',inside:'#cbb8a4',wall:'#bcaea2',wallLit:'#d2c6ba',wallShade:'#9a8b80'};
const oval=(cx,cy,rx,up,down=up)=>Array.from({length:20},(_,i)=>{const a=i/20*Math.PI*2,y=Math.sin(a);return [cx+Math.cos(a)*rx,cy+y*(y<0?up:down)];});
const outer=oval(640,610,606,252,322),inner=oval(640,612,500,176,232),around=(p,w,c)=>ink([...p,p[0],p[1]],w,c);
const low=p=>p.map(([x,y,c])=>[x,y>700?700+(y-700)*.74:y,c]),half=(o,a,b)=>Array.from({length:15},(_,i)=>{const t=(a+(b-a)*i/14)*Math.PI;return [640+Math.cos(t)*o[0],o[2]+Math.sin(t)*o[1]];});
const wall=low([[34,600,1],[52,730],[100,880],[200,1010],[400,1078],[640,1092],[880,1078],[1080,1010],[1180,880],[1228,730],[1246,600,1],[1100,850],[640,940],[180,850]]);
const lip=half([500,232,612],1,0),corner=(p,i)=>i%14?p:[...p,1],rim=[...half([606,322,610],0,1).map(corner),...lip.map(corner)];
/** Drawn under her. */
export const back=G('shadow','<ellipse cx="650" cy="984" rx="560" ry="36" fill="#5b3a33" opacity=".16"/>')+
  G('bed-back',S(wall,B.wall)+S(outer,B.fleece)+clip('back',curve(outer),S(oval(640,440,560,140),B.fleeceLit))+S(inner,B.inside)+clip('floor',curve(inner),S([[490,750],[610,745],[770,735],[820,770],[770,802],[670,814],[560,804]],'#ad9885'))+around(outer,[12,13,12])+around(inner,[4,8,4],'#8d7767'));
/** The near half of the rim, drawn over her. */
export const front=G('bed-front',S(wall,B.wall)+clip('wall',curve(wall),S(low([[40,640],[180,880],[420,990],[440,1110],[160,1080],[10,800]]),B.wallLit)+S(low([[1270,640],[1130,880],[940,960],[900,1110],[1120,1100],[1280,800]]),B.wallShade))+
  ink(low([[37,660],[54,730],[100,880],[200,1010],[400,1078],[640,1092],[880,1078],[1080,1010],[1180,880],[1226,730],[1243,660]]),[1,11,15,15,14,14,15,15,11,1])+
  S(rim,B.fleece)+clip('rim',curve(rim),S([[20,600],[120,790],[320,890],[640,932],[960,890],[1160,790],[1260,620],[1260,960],[20,960]],B.fleeceShade))+
  ink(half([606,322,610],-.02,1.02),[13,13,13,13,13])+ink(lip,[5,9,9,9,5],'#8d7767')+
  [[120,742],[200,808],[300,850],[420,872],[1010,846],[1120,776]].map(([x,y])=>ink([[x-16,y],[x,y+9],[x+16,y+2]],[1,6,1],'#bfae9b')).join(''));
export const toy='<g transform="translate(905 792) scale(.72) translate(-905 -792)">'+flamingo()+'</g>';
