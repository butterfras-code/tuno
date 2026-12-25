// Trooper's living minute, sitting beside a student. Quiet most of the time; the moments are his own.
import {clamp,keys,pulse} from './time.js';
export const LENGTH=60000;
const add=(a,b,k=1)=>Array.isArray(a)?a.map((v,i)=>v+b[i]*k):a+b*k;
const flick=(t,...a)=>a.reduce((s,b)=>{const d=t-b;return s+(d<0||d>340?0:Math.sin(d/340*Math.PI*3)*(1-d/340));},0);
const BLINKS=[1400,4200,4520,8900,11800,14300,24900,27200,32600,46900,49300,57400,59000];
export function minutePose(t){
  t=((t%LENGTH)+LENGTH)%LENGTH;
  const sway=Math.sin(t/60000*Math.PI*2*7);
  // ---- where he is looking: the music on his left, a noise on the right, then you
  const gaze=keys(t,[[0,[-8,1]],[3000,[-8,3]],[3300,[-7,0]],[6350,[-7,0]],[6420,[9,-7]],[8300,[9,-6]],[8600,[-8,0]],[10300,[-8,1]],[10600,[-1,0]],[13200,[-1,-1]],[14600,[-1,-1]],[15200,[-1,-9]],[18200,[-1,-9]],[18800,[-3,4]],[19600,[-8,1]],[23600,[-8,2]],[24200,[-7,1]],[30500,[-7,1]],[33500,[-7,3]],[41250,[-6,4]],[41330,[8,-6]],[42200,[8,-5]],[42600,[-9,-3]],[43600,[-9,-3]],[44200,[-1,0]],[46500,[-1,0]],[47800,[-1,-3]],[54300,[0,0]],[55500,[-8,1]],[60000,[-8,1]]]);
  let headTurn=keys(t,[[0,2],[6350,1],[6480,-6],[8300,-5],[9000,1],[10300,2],[10900,8],[13400,8],[14600,2],[60000,2]]),headAt=keys(t,[[0,[0,0]],[6350,[0,0]],[6480,[12,-14]],[8300,[10,-10]],[9200,[0,0]],[60000,[0,0]]]);
  let earN=flick(t,2600,29900,45600)*12+keys(t,[[0,0],[6340,0],[6440,13],[8300,11],[9000,0],[10600,0],[11000,6],[13500,6],[14600,-3],[24000,0],[60000,0]]),earF=flick(t,2680,5200,51800,56200)*11+keys(t,[[0,0],[6340,0],[6440,12],[8300,10],[9000,0],[10600,0],[11000,5],[13500,5],[14600,-3],[24000,0],[60000,0]]);
  let blink=Math.max(0,...BLINKS.map(b=>{const d=Math.abs(t-b);return d<110?1-d/110:0;})),worry=keys(t,[[0,.25],[6340,.25],[6440,1],[8300,1],[9200,.3],[10500,.4],[11000,1],[14600,.8],[17000,0],[24000,.2],[60000,.25]]),mouth=0,teeth=0,lick=0,lickAt=.5,near=blink,far=blink;
  let wag=keys(t,[[0,1],[10500,1],[11000,3],[14500,4],[15400,3],[15900,7],[17800,7],[19000,1],[25000,1],[47000,1],[48500,8],[54500,6],[56500,1],[60000,1]]),lean=0,breath=.5-.5*Math.cos(t/60000*Math.PI*2*16);
  // ---- 14.6 s: he offers you his head. He tips it down toward you, looks up from under his brow, and gives two small nudges.
  // If you touch him, pet.mjs takes over from here; if nobody does, he sighs and goes back to listening.
  let bend=0;
  { const n=pulse(t,14700,18300,520,700),nudge=[15900,16900].reduce((s,a)=>s+pulse(t,a,a+130,150,260),0);
    bend=.34*n+.05*nudge;headTurn+=-15*n-2.5*nudge;headAt=add(headAt,[-6*n-3*nudge,26*n-15*nudge]);earN+=-8*n+4*nudge;earF+=-9*n+4*nudge;worry+=.5*n;
    const s=.8*pulse(t,18500,19050,220,260);near=Math.max(near,s);far=Math.max(far,s);breath+=1.3*pulse(t,18350,18900,300,500);}
  // ---- 26 s: a yawn that gets away from him
  { const y=pulse(t,26000,28300,900,420);mouth=Math.max(mouth,y);const s=pulse(t,26500,28350,500,260);near=Math.max(near,s);far=Math.max(far,s);teeth=Math.max(teeth,y);headTurn+=9*y;headAt=add(headAt,[-4,-16],y);earN-=10*y;earF-=9*y;breath+=1.6*y;
    const l=pulse(t,28700,29100,120);lick=Math.max(lick,l);if(l)lickAt=.15+.7*clamp((t-28650)/500);}
  // ---- 33 s: he will just rest his eyes. His head sinks, catches itself, sinks again, and he wakes with a start
  { const d=keys(t,[[33500,0],[36000,.35],[36300,.25],[38600,.75],[38900,.55],[41240,1.1],[41330,-.35],[41800,-.1],[42500,0]]),e=keys(t,[[33000,0],[34500,.5],[35200,.35],[36500,.8],[37000,.6],[38600,1],[41240,1],[41300,0]]);
    headAt=add(headAt,[-6,44],d);headTurn+=-8*d;near=Math.max(near,e);far=Math.max(far,e);earN+=-4*d+13*pulse(t,41250,42500,60,500);earF+=-4*d+12*pulse(t,41250,42500,60,500);worry+=.8*pulse(t,41250,43800,60,600);mouth=Math.max(mouth,.12*pulse(t,38700,41200,400,60)*(0.5+0.5*Math.sin(t/480)));
    const l=pulse(t,43000,43380,120);if(l){lick=Math.max(lick,l);lickAt=.85-.6*clamp((t-42950)/480);}}
  const l0=(t,L)=>Math.max(0,...L.map(a=>pulse(t,a-120,a+60,90)));
  // ---- 48 s: kisses for whoever is practicing. He stays the size he is
  { const n=pulse(t,48000,53400,460,700),L=[49000,49560,50120,52000],i=L.findLastIndex(a=>t>=a-60);
    if(n){headAt=add(headAt,[-4,-10],n);headAt[1]-=14*Math.sin(Math.PI*clamp((t-48000)/460))-10*l0(t,L);bend+=.12*n*Math.sin((t-48300)/520);const l=Math.max(0,...L.map(a=>pulse(t,a,a+240,115)));lick=Math.max(lick,l);if(i>=0){const p=clamp((t-L[i])/350);lickAt=i%2?.9-.7*p:.1+.7*p;}
      headTurn+=n*keys(t,[[48000,0],[49000,-7],[50000,6],[51000,-3],[52000,5],[53400,0]]);teeth=Math.max(teeth,...L.map(a=>pulse(t,a-130,a+330,110)));mouth=Math.max(mouth,.16*pulse(t,48500,53300,300)+.2*Math.max(...L.map(a=>pulse(t,a-120,a+300,130))));const s=.3*pulse(t,48700,52900,300)+.7*Math.max(...L.map(a=>pulse(t,a-60,a+250,110)));near=Math.max(near,s);far=Math.max(far,s);earN-=8*n;earF-=7*n;worry*=1-n;}}
  headAt=add(headAt,[1.5*sway,2.4*(1-breath)]);
  return {look:{gaze,blink:[clamp(near),clamp(far)],worry:clamp(worry),mouth,teeth,lick,lickAt,earN,earF},headAt,headTurn,lean,bend,breath,wag:wag*Math.sin(t/60000*Math.PI*2*112)};}
