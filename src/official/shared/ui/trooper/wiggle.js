// Mr. Wiggle Buttz: the good news reaches his tail first, the tail takes his hips with it, and everything behind his shoulders goes.
import {trooper} from './figure.js';
import {rear} from './rear.js';import {clamp,keys,pulse} from './time.js';
export const BOX='-385 -210 1430 1430',LENGTH=7800;
const VIEW=50;
const TAU=Math.PI*2;
// one beat of the wiggle, in turns. It winds up, runs, and winds down
const TURN=(()=>{const a=[0];for(let i=1;i<=LENGTH;i++)a.push(a[i-1]+keys(i,[[1100,1.2],[2100,3.1],[3500,3.3],[3900,2.4],[4400,3.4],[5700,3.4],[6500,1.4]])/1000);return t=>a[Math.max(0,Math.min(LENGTH,Math.round(t)))];})();
export function wiggle(t,extra={},on={}){
  const n=TURN(t),amp=keys(t,[[1250,0],[1700,.22],[2400,1],[3500,1],[3850,.6],[4400,1.12],[5600,1.12],[6250,.3],[6500,.15]]),s=Math.sin(n*TAU),lag=Math.sin(n*TAU-.9),
    up=keys(t,[[980,0],[1190,1.2],[1330,.94],[1480,1],[6180,1],[6420,0]]),stand=keys(t,[[925,0],[1240,1],[6120,1],[6470,0]]),squat=pulse(t,760,1000,170,120)+.7*pulse(t,6380,6480,110,240);
  const back=pulse(t,3680,4180,130,190); // his own back end nearly tips him over, and he looks round at it
  const whirl=keys(t,[[1100,.35],[2100,1],[5800,1],[6400,.4]]);
  const joy=pulse(t,2300,5900,500,400)*(1-back),look={
    gaze:keys(t,[[0,[-5,1]],[480,[-5,1]],[560,[0,-1]],[3650,[0,0]],[3780,[12,3]],[4180,[12,3]],[4330,[0,0]],[LENGTH,[0,0]]]),
    blink:Math.max(clamp(1-Math.abs(t-300)/110),.62*joy*(.7+.3*Math.sin(t/300)),pulse(t,4600,5500,220),pulse(t,6560,6900,120),clamp(1-Math.abs(t-7450)/110)),
    worry:keys(t,[[0,.3],[560,.9],[1000,.6],[1300,0],[3650,0],[3780,1],[4180,1],[4400,0],[6500,0],[7300,.25]]),
    mouth:keys(t,[[900,0],[1300,.4],[2400,.62],[3650,.6],[3780,.12],[4180,.12],[4450,.7],[5700,.6],[6500,.35],[7300,.22]])+.05*joy*lag,
    lick:Math.max(pulse(t,6620,6840,120),pulse(t,7000,7160,110)),lickAt:t<6930?.2+.6*clamp((t-6620)/330):.8-.6*clamp((t-7000)/300),
    earN:keys(t,[[0,0],[480,0],[590,13],[980,12],[1180,-12],[1400,0]])+11*amp*lag*(stand?1:0)+9*back-4*joy,earF:keys(t,[[0,0],[480,0],[600,12],[980,11],[1180,-12],[1400,0]])-10*amp*lag*(stand?1:0)+5*back-4*joy};
  // his hips draw a circle against the tail, tipping and twisting as they go. It dies away up his back, a beat later at each rib
  const hips=k=>{const e=Math.pow(clamp((k-.28)/.72),1.5),a=(n-.13*(1-k))*TAU;return {x:-37*amp*e*Math.cos(a),y:17*amp*e*Math.sin(a),roll:15*amp*e*Math.cos(a+.5),yaw:17*amp*e*Math.sin(a+.5)};},
    a0=n*TAU,steps=[{x:0,lift:.32*clamp(Math.sin(a0)-.25)*amp},{x:0,lift:.32*clamp(-Math.sin(a0)-.25)*amp}];
  const wag=t<1100?keys(t,[[500,2],[1100,12]])*Math.sin(t/60):16*Math.sin(n*TAU)*keys(t,[[6300,1],[7700,.55]]);
  return trooper({drawing:'trooper/wiggle',...extra,look:{...look,...on},bend:.045*amp*Math.cos(n*TAU-1)-.1*back,rise:96*up-20*squat*stand,hop:46*pulse(t,1080,1230,110,130),
    headTurn:keys(t,[[0,2],[480,2],[600,-6],[1000,-4],[1300,0]])-2.6*amp*Math.cos(n*TAU-1.2)+9*back,headAt:[keys(t,[[760,0],[980,0],[1200,0]])+16*back,34*squat-12*pulse(t,560,900,130)+3*amp*Math.sin(n*TAU-1.2)],breath:.5+.5*Math.sin(t/260)-1.5*squat,
    wag,
    rear:stand?rear({stand,wag,swing:VIEW,shoulder:16,tail:-n,whirl,steps,hips}).svg:''});}
