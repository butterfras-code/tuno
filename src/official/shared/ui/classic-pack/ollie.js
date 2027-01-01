import { knead } from '../ollie/beat.js';
import { BLUE, LIGHT, bow } from '../ollie/collar.js';
// Ollie · Classic. Stage coordinates follow the approved 320-unit model sheet.
const duration = 14;
const {sin,cos,PI}=Math;
const mix=(x,y,u)=>x+(y-x)*u;
const clamp=x=>Math.min(1,Math.max(0,x));
function ease(x){x=clamp(x);return x*x*(3-2*x)}
const ramp=(t,a,b)=>ease((t-a)/(b-a));
const pulse=(t,a,b,c)=>ramp(t,a,b)-ramp(t,b,c);
function key(t,...k){
  for(let i=2;i<k.length;i+=2)if(t<=k[i])return mix(k[i-1],k[i+1],ramp(t,k[i-2],k[i]));
  return k.at(-1);
}
const num=/-?\d*\.?\d+/g;
const n=x=>Math.round(x*10000)/10000;
const tr=(x,y)=>'translate('+n(x)+' '+n(y)+')';
const rot=(a,x,y)=>'rotate('+n(a)+' '+x+' '+y+')';
function blend(u,a,b){
 if(u<=0)return a;if(u>=1)return b;
 let i=0;const v=b.match(num);
 return a.replace(num,x=>' '+n(mix(+x,+v[i++],u))+' ');
}
function poses(u,...p){
 const i=Math.max(0,Math.min(p.length-2,Math.floor(u)));
 return blend(u-i,p[i],p[i+1]);
}
const path=(d,c='orange')=>'<path ' +paint[c]+' d="'+d+'"/>';
const group=(id,tf,content,show=true)=>'<g id="'+id+'" transform="'+tf+'" display="'+(show?'inline':'none')+'">'+content+'</g>';
const paint={orange:'fill="#e79850"',shade:'fill="#c97438"',cream:'fill="#ffe1b6"',ink:'fill="#432119"',stripe:'fill="#914320"'};
paint.armFill=paint.orange+' stroke="none" stroke-width="3.8"';
for(const [name,w] of Object.entries({outline:3.8,toes:2.35,smile:2.7}))
 paint[name]='fill="none" stroke="#432119" stroke-width="'+w+'"';
const header='<g stroke-linecap="round" stroke-linejoin="round"><defs>';
const face = `<path id="face" d="M61 110C63 77 93 58 133 58C176 58 207 78 210 112C215 149 175 169 131 169C88 169 56 147 61 110Z"/>
`;
const clips = `<clipPath id="tail-clip"><use href="#curl"/></clipPath>
<clipPath id="body-clip"><use href="#sitting"/></clipPath>
<clipPath id="rump-clip"><use href="#rump"/></clipPath>
<clipPath id="head-clip"><use href="#face"/></clipPath>
</defs>
`;
const skull = `<g id="ears">
<g id="far-ear" data-pivot="85 83">
<path fill="#e79850" stroke="#432119" stroke-width="3.8" d="M67 100C60 82 59 36 68 31C77 26 101 51 114 69Z"/>
<path fill="#f5b08b" d="M73 87Q66 58 73 41Q86 47 103 71Z"/>
</g>
<g id="near-ear" data-pivot="181 80">
<path fill="#e79850" stroke="#432119" stroke-width="3.8" d="M152 67C166 48 195 24 202 29C211 35 209 79 202 101Z"/>
<path fill="#f5b08b" d="M166 68Q183 47 198 39Q203 56 196 89Z"/>
</g></g>
<use href="#face" fill="#e79850"/>
<g clip-path="url(#head-clip)">
<path fill="#c97438" d="M59 132Q129 184 215 117V179H59Z"/>
<path fill="#ffc477" d="M70 103Q79 73 116 67Q86 79 80 101Z"/>
<path fill="#914320" d="M91 90Q101 88 111 79L122 93Q125 97 128 92L138 78Q148 87 164 87Q150 80 136 66L125 83L111 67Q101 82 91 90ZM55 112Q73 114 84 133Q70 125 55 127ZM217 113Q195 108 171 131Q195 122 218 133Z"/>
</g>
<use href="#face" fill="none" stroke="#432119" stroke-width="3.8"/>
`;
const mu = `<path fill="#ffe1b6" d="M0-8C-14-15-33-9-30 4C-28 16-12 17 0 12C14 19 34 13 33 0C32-11 14-15 0-8Z"/>
<path fill="#ef8e80" stroke="#432119" stroke-width="2.45" d="M-9-4Q-10-9 0-7Q10-9 9-4Q8 0 0 3Q-8 0-9-4Z"/>
`;
const farEye = `<path d="M-16-5Q-2-13 16-3C14 20-14 19-16-5Z" fill="#82ad52" stroke="#432119" stroke-width="3.1"/>
<path d="M-13-3Q-1-8 13-2C10 17-10 17-13-3Z" fill="#c3e67d"/>
<path d="M0-5C8-5 8 11 0 11C-8 11-8-5 0-5Z" fill="#181318"/>
<circle cx="-2.4" cy="0" r="2.65" fill="#fffdf6"/>
<path d="M-16-5Q-2-13 16-3" fill="none" stroke="#432119" stroke-width="3.5"/>
`;
const neaEye = `<path d="M-17-4Q-1-14 17-6C15 19-14 20-17-4Z" fill="#82ad52" stroke="#432119" stroke-width="3.1"/>
<path d="M-14-2Q0-9 14-4C12 16-11 18-14-2Z" fill="#c3e67d"/>
<path d="M0-6C9-6 9 11 0 11C-9 11-9-6 0-6Z" fill="#181318"/>
<circle cx="-2.6" cy="-1" r="2.85" fill="#fffdf6"/>
<path d="M-17-4Q-1-14 17-6" fill="none" stroke="#432119" stroke-width="3.5"/>
`;

// The gaze moves before the chin. The sleeping arc replaces the aperture only at closure.
export const NECK=[132,150];
export const LIPS=[124,145];
function placement({q,b,tap,breath,stretch,nod,prep,tilt:turn,lift,bump=0}){
 const lower=key(q,0,0,.12,-.032,.56,.74,.76,.93,.89,.91,1,1);
 const x=-8*bump+6*b+key(q,0,0,.16,-4,.48,-27,.68,-29,1,-29)+10*stretch;
 const y=-7*b+92*lower+6*nod+2*tap+4*prep-2*breath+6*stretch;
 const tilt=-5+12*b+key(q,0,0,.45,-4,.78,4,1,10)-7*nod-2*stretch+tap*1.7;
 return [n(x),n(y+lift),n(tilt+turn)];
}
export function headPlace(c){
 const [x,y,degrees]=placement(c),r=degrees*PI/180,u=cos(r),v=sin(r);
 const [h,k]=NECK;
 return [u,v,-v,u,x+h-h*u+k*v,y+k-h*v-k*u];
}
function portrait(c){
 const {q,b,ear,lag,flick,look,twitch,mouth,glad}=c;
 const [x,y,tilt]=placement(c);
 const blink=1-(1-c.blink)*(1-c.lid)*(1-glad);
 // Turn an ear at its root when a combined lift and tilt crowds the stage.
 let far=4*lag+9*flick, near=-6*lag-18*flick-6*ear;
 if(c.lift||c.tilt){
   const [a,h,d,k,e,f]=headPlace(c);
   function fit(angle,x,y,dx,dy,side){
     for(let i=0;i<4;i++){
       const r=angle*PI/180;
       const u=x+dx*cos(r)-dy*sin(r),v=y+dx*sin(r)+dy*cos(r);
       angle+=1.1*Math.max(0,8-a*u-d*v-e)+side*1.25*Math.max(0,5-h*u-k*v-f);
     }
     return angle;
   }
   far=fit(far,85,83,-17,-52,-1);
   near=fit(near,181,80,21,-51,1);
 }
 const ears=skull.replace('114 69Z',n(114-8*ramp(-far,7,21))+' '+n(69+14*ramp(-far,7,21))+'Z').replace('id="far-ear"', 'id="far-ear" transform="'+rot(far,85,83)+'"')
 .replace('id="near-ear"', 'id="near-ear" transform="'+rot(near,181,80)+'"');
 function eye(near){
   const name=near?'near-eye':'far-eye';
   const height=near?1-.27*b:.95-.26*b;
   const tf=tr(near?153:97,near?114:113)+' scale('+(near?1:.91)+' '+height+')';
   let src=near?neaEye:farEye;
   // The aperture and iris stay fixed. The lid sweeps over their original outline.
   const opening=src.match(/d="([^"]+)"/)[1];
   const gaze=tr(7*c.lookX,4*c.lookY);
   const glint=c.glint??0;
   src=src.replace('<circle ', '<circle transform="'+tr(glint,2*glint)+'" ');
   src=src.replace('\n<path','\n<g clip-path="'+(c.lookX||c.lookY?'url(#'+name+'-opening)':'none')+'"><g transform="'+gaze+'"><path')
    .replace('\n<path d="M-'+(near?'17':'16'),'</g></g><path d="M-'+(near?'17':'16'));
   const travel=clamp(blink/.83);
   const sweep=blink<.83?blend(travel,near?'M-17-4Q-1-14 17-6':'M-16-5Q-2-13 16-3','M-15 0Q0 19 15 0'):
     blend((blink-.83)/.17,'M-15 0Q0 19 15 0','M-14-1Q0 12 14-1');
   const edge=blend(glad,sweep,near?'M-15 5Q0-11 15 3':'M-14 3Q0-10 14 5');
   const mask=name+'-opening';
   const lid='<clipPath id="'+mask+'"><path d="'+opening+'"/></clipPath>'+
      '<g clip-path="url(#'+mask+')" display="'+(blink>0&&blink<.72?'inline':'none')+'">'+
      path(edge+'L23 0V-22H-23V0Z')+'</g>';
   const exposed=edge+'V24H'+edge.match(num)[0]+'Z';
   return group(name,tf,'<clipPath id="'+name+'-visible"><path d="'+exposed+'"/></clipPath>'+
    '<g clip-path="'+(blink?'url(#'+name+'-visible)':'none')+'" display="'+(blink>=.72?'none':'inline')+'">'+src+'</g>'+lid+
    '<path d="'+edge+'" fill="none" stroke="#432119" stroke-width="3.6" display="'+(blink?'inline':'none')+'"/>');

 }
 const eyes=group('eyes',tr(-2*b,-2*b-2*look-2*glad),eye(false)+eye(true)+path(blend(b,'M83 100Q93 89 108 101Q96 97 83 100ZM138 99Q150 78 170 95Q154 89 138 99Z','M83 100Q93 89 108 101Q96 97 83 100ZM139 101Q153 84 170 96Q154 91 139 101Z'),'ink'));
 const jaw=group('jaw',tr(-2*b,-4*b+4*mouth),path('M108 147Q112 161 124 161Q138 161 143 147Z','cream'));
 const baseSmile=blend(q,'M0 3V6Q-6 12-13 8M0 6Q9 13 17 5','M0 3V6Q-5 10-11 7M0 6Q6 10 12 7');
 const smile=blend(glad,baseSmile,'M0 3V6Q-9 15-17 4M0 6Q10 16 20 2');
 const origin=tr(124-2*b,138-4*b-4*mouth-glad);
 const bowl=blend(mouth,'M-7 4Q0 3 7 4C6 5 3 6 0 6C-3 6-6 5-7 4Z',
 'M-16 6Q0 3 17 6C15 19 10 26 0 26C-10 26-15 18-16 6Z');
 const open=group('open',origin,'<clipPath id="bowl"><path d="'+bowl+'"/></clipPath>'+
 '<path fill="#642834" d="'+bowl+'"/><g clip-path="url(#bowl)"><path fill="#f68d87" d="M-13 28Q-12 14 0 17Q12 14 14 28Z"/><path fill="#ffb1a0" d="M-8 21Q-6 17 0 19Q-6 20-8 21"/></g>'+path(bowl,'smile'),mouth>0);
 const [, , ,lx,ly,left,bottom,,,rx,ry,right,end]=smile.match(num);
 const lip='M-40 -20H40V20H23L '+[right,end,'Q',rx,ry,0,6,'Q',lx,ly,left,bottom].join(' ')+'L-23 21H-40Z';
 const upper='<clipPath id="lip"><path d="'+lip+'"/></clipPath><g clip-path="'+(mouth?'url(#lip)':'none')+'">'+mu+'</g>';
 const treat='<g id="treat" transform="'+tr(...LIPS)+'" opacity="'+c.treat+'"></g>';
 const whiskers='<g id="whiskers" fill="none" stroke="#562a1d" stroke-width="1.8" transform="'+rot(1.6*twitch,0,0)+'"><path d="M-24 0Q-55-7-81 1M-24 5Q-54 4-76 17M25-1Q59-7 89 2M25 5Q63 5 84 '+(19-4*q)+'"/></g>';
 return group('head',tr(x,y)+rot(tilt,132,150),ears+eyes+jaw+open+treat+group('muzzle',origin,upper+path(smile,'smile')+whiskers));
}

// The hook opens outward, then the tip slides along the floor toward the chin.
function tail({q,sway,wag,beating=0,sweep=0,raise=0,lagTip=0}){
 const grounded=ramp(q,.75,.98);
 sway-=1.5*wag*(1-ramp(q,.36,.49));
 // A wrapped tail can slide only a little along the floor.
 sway+=.46*grounded*wag;
 // Unwind the hook clockwise. Each row is a pair of joined cubics, from rump to tip.
 const keys=[
  [.36,192,264.5,233.5,278.5,276.5,259,278,218.5,278.5,190,255,180.5,238.5,196],
  [.475,201,262,240,275,277,258,282,223,285,202,280,188,263,183],
  [.552,215,249,243,266,278,254,289,232,295,220,299,204,295,191],
  [.604,219,234,240,249,267,253,283,243,293,237,299,230,302,222],
  [.65,213,218,237,222,260,228,278,235,289,239,298,246,302,253],
  [.699,206,205,236,205,278,215,287,240,291,251,289,263,284,268],
  [.743,209,209,247,209,282,220,282,244,282,263,267,269,247,269],
  [.806,214,216,252,216,271,220,271,243,271,270,238,270,184,270],
  [.89,220,219,253,219,268,225,268,243,268,269,216,269,117,268],
  [.977,221,221,252,221,265,225,265,243,265,269,197,269,83,267.5]
 ];
 const i=Math.max(1,keys.findIndex(k=>k[0]>=q));
 const j=q>=.977?keys.length-1:i;
 const first=keys[j-1],last=keys[j],u=clamp((q-first[0])/(last[0]-first[0]));
 // Hermite interpolation preserves velocity through the sweep.
 const controls=first.slice(1).map((v,index)=>{
   const k=index+1,pre=keys[j-2]||first,post=keys[j+1]||last;
   const h=last[0]-first[0];
   const m0=j===1?0:h*(last[k]-pre[k])/(last[0]-pre[0]);
   const m1=j===keys.length-1?0:h*(post[k]-first[k])/(post[0]-first[0]);
   return mix(v,last[k],ease(u))+u*(1-u)*((1-u)*m0-u*m1);
 });
 const hook=1-ramp(q,.36,.455),loaf=ramp(q,.859,.977);
 const radius=11.75+2.9*ramp(q,.58,.745);
 function cubic(c,s){
   const h=s<.5?0:6,f=2*s-h/6,g=1-f;
   return [h,h+1].map(k=>g*g*g*c[k]+3*g*g*f*c[k+2]+3*g*f*f*c[k+4]+f*f*f*c[k+6]);
 }
 // Match the painted edges of the approved poses where the sweep starts and ends.
 const seatA=[193,253,229,264,264,249,266,219,267,201,256,196,245,205];
 const seatB=[191,276,238,293,289,269,290,218,291,179,254,165,232,187];
 const restA=[242,243,268,229,283,257,260,271,236,286,159,287,82,282];
 const restB=[242,243,220,252.5,193.75,253.25,166.375,252.5,139,251.75,110.5,249.5,84,253];
 const point=p=>p.map(n).join(' ');
 function frame(s){
   const p=cubic(controls,s);
   const a=cubic(controls,Math.max(0,s-.0001)),b=cubic(controls,Math.min(1,s+.0001));
   const angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
   return (width,length=0)=>[p[0]+width*sin(angle)+length*cos(angle),p[1]-width*cos(angle)+length*sin(angle)];
 }
 function edge(s,side){
   const pt=frame(s)(side*radius);
   const start=cubic(side>0?seatA:seatB,s),end=cubic(side>0?restA:restB,s);
   return pt.map((v,k)=>mix(mix(v,start[k],hook),end[k],loaf));
 }
 const cap=frame(1);
 const capHandle=(sign,a,b)=>cap(sign*radius,radius*1.3333).map((v,k)=>mix(mix(v,a[k],hook),b[k],loaf));
 const a=[],z=[];
 for(let step=0;step<=64;step++){
   a.push(point(edge(step/64,1)));
   z.unshift(point(edge(step/64,-1)));
 }
 const hookPath='M193 253C229 264 264 249 266 219C267 201 256 196 245 205C232 215 220 199 232 187C254 165 291 179 290 218C289 269 238 293 191 276Z';
 const loafPath='M242 243C268 229 283 257 260 271C236 286 159 287 82 282C61 280 61 254 84 253C137 246 198 262 242 243Z';
 let curve=hook===1?hookPath:loaf===1?loafPath:'M'+a.join('L')+'C'+point(capHandle(1,[232,215],[61,280]))+' '+point(capHandle(-1,[220,199],[61,254]))+' '+z.join('L')+'Z';
 // Closed rings are cross sections normal to the moving spine.
 const ring=(s)=>{
   const f=frame(s),r=radius+5,w=radius*(.62-.19*sin(PI*clamp((q-.46)/.43)));
   return 'M'+point(f(r,-w))+'Q'+point(f(0,-w-5))+' '+point(f(-r,-w))+'L'+point(f(-r,w))+'Q'+point(f(0,w-5))+' '+point(f(r,w))+'Z';
 };
 const baseBands='M218 244Q233 262 220 290L240 289Q250 268 232 244ZM245 233Q268 234 277 260L288 244Q280 224 254 222ZM254 214Q279 194 298 209L291 190Q277 181 251 199Z';
 const sleepBands='M245 285Q257 265 232 246L211 235Q241 265 222 289ZM198 291Q211 269 184 234L171 234Q195 269 179 291ZM154 288Q168 266 143 235L127 235Q149 270 136 288Z';
 const slide=ramp(q,.69,.957);
 let bands=loaf===1?'M211 235Q241 265 222 289L245 285Q257 265 232 246ZM171 234Q195 269 179 291L198 291Q211 269 184 234ZM127 235Q149 270 136 288L154 288Q168 266 143 235Z':blend(loaf,blend(hook,ring(.185+.36*slide)+ring(.394+.32*slide)+ring(.637+.184*slide),baseBands),sleepBands);
 const tipFrame=frame(.84+.079*slide);
 const tipShape='M'+point(tipFrame(radius+6))+'Q'+point(tipFrame(0,-5))+' '+point(tipFrame(-radius-6))+'L'+point(cap(-radius-7,24))+'L'+point(cap(radius+7,24))+'Z';
 let tip=loaf===1?'M50 239L104 239Q123 268 104 292L50 292Z':blend(loaf,blend(hook,tipShape,'M245 216Q241 191 257 170L214 170L214 219Z'),'M104 292Q123 268 104 239L50 239L50 292Z');
 // The beat uses the hook's own arc length. Interpolate tangent angles,
 // not point positions, so the hook opens before it swings behind the spine.
 const amount=beating*(1-ramp(q,.1,.36));
 if(amount>0){
   const count=96, source=[], chain=[];
   let length=0;
   for(let i=0;i<=count;i++){
     const [x,y]=cubic(controls,i/count), prev=source[i-1];
     if(i)length+=Math.hypot(x-prev.x,y-prev.y);
     source.push({x,y,length});
   }
   const start=source[0];
   let x=mix(start.x,185,amount),y=mix(start.y,263,amount);
   const angle=(dx,dy)=>{const a=Math.atan2(dy,dx);return a>1?a-2*PI:a};
   // A floor beat starts at the right end of the sweep. The last part
   // of the tail trails the root, then turns up in a little hook.
   const swing=sweep+.21*sweep*(1-sweep*sweep);
   const theta=(swing-1)*PI/2;
   // Fade the lift out on the backswing, even during a mode change.
   const lift=raise*ramp(sweep,0,1);
   const elevation=lift*1.23;
   // Project a fixed-length chain. On the right it recedes into the
   // stage, turning back toward the picture plane as the tail lifts.
   const depth=.74*Math.max(0,sin(swing*PI/2))*(1-.49*lift);
   const reach=Math.sqrt(1-depth*depth);
   for(let i=0;i<=count;i++){
     const p=source[i],u=p.length/length;
     const a=source[Math.max(i-1,0)],b=source[Math.min(count,i+1)];
     p.angle=angle(b.x-a.x,b.y-a.y);
     const lag=lagTip*1.12*(u*u-.17);
     const turn=theta-elevation+lag;
     const roll=(.17-.26*u)*sweep;
     const curl=(.31+.60*ramp(-sweep,0,1)+.44*lift)*ramp(u,.74,1);
     const target=turn+roll-curl*sweep;
     const dir=mix(p.angle,target,amount);
     if(i){
       const ds=(p.length-a.length)*mix(1,reach,amount);
       const mid=(dir+chain[i-1].dir)/2;
       x+=cos(mid)*ds;y+=sin(mid)*ds;
     }
     chain.push({x,y,dir});
   }
   // Contain the outermost arc as the hook unfurls.
   const fit=Math.min(1,(304-chain[0].x)/Math.max(1,...chain.map(p=>p.x-chain[0].x)));
   for(const p of chain){
     p.x=chain[0].x+(p.x-chain[0].x)*fit;
     p.dir=angle(fit*cos(p.dir),sin(p.dir));
   }
   const section=(i,w,h=0)=>{
     const {x,y,dir}=chain[i];
     return [x+w*sin(dir)+h*cos(dir),y-w*cos(dir)+h*sin(dir)];
   };
   // Retain the small variations of the inked hook at the handover.
   function carry(i,original,target){
     const p=source[i],dir=chain[i].dir-p.angle;
     const dx=original[0]-p.x,dy=original[1]-p.y;
     return [mix(chain[i].x+dx*cos(dir)-dy*sin(dir),target[0],amount),
             mix(chain[i].y+dx*sin(dir)+dy*cos(dir),target[1],amount)];
   }
   const upper=[],lower=[];
   for(let i=0;i<=count;i++){
     upper.push(point(carry(i,cubic(seatA,i/count),section(i,radius))));
     lower.unshift(point(carry(i,cubic(seatB,i/count),section(i,-radius))));
   }
   const handle=(w,p)=>point(carry(count,p,section(count,w,radius*4/3)));
   curve='M'+upper.join('L')+'C'+handle(radius,[232,215])+' '+handle(-radius,[220,199])+' '+lower.join('L')+'Z';
   function mark(u,original,coords){
     const i=source.findIndex(p=>p.length>=u*length);
     const raw=original.match(num).map(Number);
     let k=0;
     return original.replace(/-?\d+ -?\d+/g,()=>{
       const xy=carry(i,raw.slice(k*2,k*2+2),section(i,...coords[k++]));
       return point(xy);
     });
   }
   const stripes=baseBands.match(/M[^Z]+Z/g);
   bands=[.25,.475,.735].map((u,i)=>mark(u,stripes[i],
     [[18,-9],[0,-13],[-18,-9],[-18,8],[0,3],[18,8]])).join('');
   tip=mark(.87,'M245 216Q241 191 257 170L214 170L214 219Z',
     [[20,-1],[0,5],[-20,-1],[-36,48],[36,48]]);
   sway*=1-amount;
 }
 const root=wag?204+38*grounded:204;
 const tf=tr(root,266)+' scale('+(1-.115*sway)+' 1) skewX('+(-3*sway)+') translate('+(-root)+' -266)';
 return {curve,art:group('tail',tf,'<use href="#curl" fill="#e79850"/><g clip-path="url(#tail-clip)">'+path(bands,'stripe')+'<path fill="#69311e" d="'+tip+'"/></g><use href="#curl" fill="none" stroke="#432119" stroke-width="3.8"/>')};
}

// Front and back are drawn separately. The rib cage turns while the pelvis is still seated.
function spine(roll){return poses(roll,
 'M222 225C219 204.5 206.75 193 195.625 180.75C184.5 168.5 174.5 155.5 176 132',
 'M232 217C226 190 207 167 181 166C145 164 124 177 99 186',
 'M255 231C273 195 245 161 211 159C145 150 107 196 72 222',
 'M262 232C279 205 260 163 218 153C150 137 86 174 77 241');
}
function trunk({q,b,stretch,breath,lift,tilt,bump=0}){
 const fold=key(q,0,0,.12,0,.48,1,.71,2,.97,3,1,3);
 const roll=key(q,0,0,.30,0,.54,1,.71,2,.9,3,1,3);
 // On a downbeat move the shoulders but keep the seam at the hip fixed.
 let back=roll===0?blend(bump,'M222 225C216 184 173 179 176 132','M222 225C216 184 168 187 176 132'):spine(roll);
 let front=poses(fold,blend(b,blend(bump,'M110 145C107 170 105 193 111 223','M110 145C102 178 105 193 111 223'),'M108 135C99 178 106 200 111 223'),
 'M78 162C85 192 85 221 102 242','M71 193C73 219 72 240 87 255','M77 241C88 246 99 251 110 255');
 // Carry the hidden tips of both neck contours under the turning jaw.
 const neck=1-ramp(q,.3,.55);
 if(neck&&(lift||tilt)){
   const follow=(x,y)=>n(+x+neck*(.23*tilt-5*bump))+' '+n(+y+neck*(lift- .56*Math.abs(tilt)));
   front=front.replace(/^M *([.0-9]+) +([.0-9]+)/,(_,x,y)=>'M'+follow(x,y));
   back=back.replace(/([.0-9]+) +([.0-9]+) *$/,(_,x,y)=>follow(x,y));
 }
 const belly=poses(fold,blend(b,'Q123 223.5 135 224','Q127 256 157 270'),
 'Q138 266 181 268','Q126 274 187 269','Q143 255 178 249');
 const join=poses(roll,blend(b,'L140 258L194 264L222 225','L157 270L194 264L222 225'),'L178 268L210 269L232 217','L199 271L234 269L255 231','L194 247L227 242L262 232');
 const body=fold===3?'M77 241C86 174 150 137 218 153C260 163 279 205 262 232Q213 244 178 249Q143 255 110 255Z':front+belly+join+back.replace('M','L')+'Z';
 const bib=poses(fold,blend(b,'M103 154L155 148Q131 175 125 206Q109 190 103 154Z','M100 141L159 143Q131 172 125 204Q105 189 100 141Z'),
 'M80 162L141 154Q156 207 128 230Q98 211 80 162Z','M83 201L166 222Q170 251 154 264Q110 262 83 201L83 201Z','M98 207L98 207Q127 242 176 235Q177 265 177 265L98 265Z');
 const bands=poses(roll,'M184 151Q175 170 147 183Q177 180 195 166ZM205 174Q192 194 162 203Q196 204 216 189Z',
 'M156 152Q154 178 133 198Q162 191 173 155ZM187 154Q181 181 156 202Q186 198 204 164Z',
 'M168 148Q166 177 179 190Q177 170 190 144ZM198 139Q184 158 201 188Q199 168 218 135Z',
 'M185 132Q177 155 195 178Q189 157 206 137ZM216 137Q200 158 215 174Q216 160 237 148Z');
 const coat=blend(clamp(fold/2),blend(b,'M100 202Q122 222 146 215L170 245L232 245L232 119L100 119Z','M92 208Q127 235 171 236L199 257L232 257L232 119L92 119Z'),'M50 300Q120 307 161 306L270 306L320 306L320 88L50 88Z');
 // Do not draw a belly line across the weight-bearing far leg.
 const border=b?blend(clamp(b*4),'Q111 223 111 223',belly):'';
 const waist=q>0&&fold<3?'M'+front.match(num).slice(-2).join(' ')+belly:'M0 0';
 const chestEdge='<path d="'+waist+'" fill="none" stroke="#432119" stroke-width="'+n(3.8*ramp(q,.31,.45))+'"/>';
 const tf=tr(0,5*clamp(roll-2))+' translate(0 245) scale(1 '+(1+breath*.009+stretch*.014)+') translate(0 -245)';
 return {body,art:group('torso',tf,'<use href="#sitting" fill="#c97438"/><g clip-path="url(#body-clip)">'+path(coat)+path(bib,'cream')+path(bands,'stripe')+'</g>'+path(fold===3?'M77 241C86 174 150 137 218 153C260 163 279 205 262 232M110 255Q143 255 178 249':front+border+back,'outline')+chestEdge),collar:collar(front,back,q,tilt,tf)};
}
// His collar is held by the two contours of the neck: each end lies along its contour and rounds away behind it, in every
// pose. Curled up, both ends tuck behind his head, so only a sliver shows past his cheek and the tag is under his chin.
function along(p,far){
 const at=t=>[0,1].map(i=>(1-t)**3*p[i]+3*(1-t)**2*t*p[i+2]+3*(1-t)*t*t*p[i+4]+t**3*p[i+6]);
 let was=at(0),gone=0;
 for(let i=1;i<=60;i++){
  const now=at(i/60),step=Math.hypot(now[0]-was[0],now[1]-was[1]);
  if(gone+step>=far)return was.map((v,k)=>mix(v,now[k],(far-gone)/step));
  gone+=step;was=now;
 }
 return was;
}
function collar(front,back,q,tilt,tf){
 const down=ramp(q,.45,1),both=(a,b,u=down)=>a.map((v,i)=>mix(v,b[i],u)),s=p=>n(p[0])+' '+n(p[1]);
 const a=front.match(num).slice(0,8).map(Number),z=back.match(num).slice(-8).map(Number),b=[6,7,4,5,2,3,0,1].map(i=>z[i]);
 const A=both(along(a,23),[150,234]),B=both(along(a,31),[149,242]),D=both(along(b,29),[169,174]),C=both(along(b,38),[174,168]);
 const w=Math.hypot(C[0]-B[0],C[1]-B[1])||1,ux=(C[0]-B[0])/w,uy=(C[1]-B[1])/w,move=(p,x,y)=>[p[0]+ux*x-uy*y,p[1]+uy*x+ux*y];
 const sag=mix(.27,.52,down)*w,edge=(p,r,y)=>'C'+s(move(both(p,r,.26),0,y))+' '+s(move(both(p,r,.74),0,y))+' '+s(r);
 const [a1,b1,c1,d1]=[move(A,-1,0),move(B,-1,0),move(C,1,0),move(D,1,0)];
 const band='M'+s(a1)+edge(a1,d1,sag)+'Q'+s(move(both(d1,c1,.5),3.5,0))+' '+s(c1)+edge(c1,b1,sag+4*down)+'Q'+s(move(both(b1,a1,.5),-3.5,0))+' '+s(a1)+'Z';
 const la=both(a1,b1,.34),ld=both(d1,c1,.34),l1=move(both(la,ld,.09),0,sag*.25),l2=move(both(la,ld,.86),0,sag*.36);
 const hang=move(both(b1,c1,.36),0,sag*.7+9),x=mix(hang[0],130,down),y=mix(hang[1],212,down);
 return group('collar',tf,'<path d="'+band+'" fill="'+BLUE+'"/><path d="M'+s(l1)+edge(l1,l2,sag*.72)+'" fill="none" stroke="'+LIGHT+'" stroke-width="1.5" opacity="'+n(1-down)+'"/><path d="'+band+'" fill="none" stroke="#432119" stroke-width="3.4"/>'+
  group('bow',rot(-.35*tilt,x,y-12),bow(n(x),n(y-3),.62)));

}
function hip(q,stretch){
 const r=key(q,0,0,.3,0,.54,1,.71,2,.9,3);
 const foot=key(q,0,0,.69,0,.88,1);
 const raw=poses(r,
 'M214.624 204.096C218.12 210.04 220.8 216.8 222 225C229 263 214 280 190 280L162 280C143 280 146 260 163 259',
 'M216 184C224 193 230 204 232 217C244 252 225 280 194 280L164 280C145 280 148 260 165 259',
 'M241 179C260 193 264 214 255 231C251 257 234 280 202 280L176 280C157 280 159 260 176 259',
 'M262.125 186.125C270 201.25 270.5 218.5 262 232C248 257 218 255 178 249L178 249C178 249 178 249 178 249');
 // Subdivide at a shared tangent, so the back and the rolling hip share a seam.
 const back=spine(r).match(num).map(Number);
 function half(a,b,c,d,k){return mix(mix(mix(a,b,k),mix(b,c,k),k),mix(mix(b,c,k),mix(c,d,k),k),k)}
 const k=.4+.1*clamp(r);
 const seam=[3,2,1,0].map(i=>[0,1].map(j=>n(half(...[0,1,2,3].map(m=>back[2*Math.min(m,i)+j]),k))));
 // First and second control points come from the de Casteljau triangle.
 for(let j=0;j<2;j++){
   seam[1][j]=n(mix(mix(back[j],back[2+j],k),mix(back[2+j],back[4+j],k),k));
   seam[2][j]=n(mix(back[j],back[2+j],k));
 }
 const outer='M'+seam[0].join(' ')+'C'+seam.slice(1).flat().join(' ')+raw.slice(raw.indexOf('C',raw.indexOf('C')+1));
 const inner=poses(r,'C151 229 175 204 205 207Q210 206 214.624 204.096Z','C153 228 183 198 210 201Q213 192 216 184Z','C170 225 188 195 226 193Q236 184 241 179Z','C178 249 178 211 178 211Q221 182 262.125 186.125Z');
 const knee=poses(r,'M161 260C148 229 177 201 207 211C174 208 155 234 165 259Z',
 'M163 260C149 223 183 190 221 205C183 199 158 226 167 259Z','M174 260C160 221 196 183 237 196C200 189 170 226 178 260Z','M176 250C166 204 197 167 241 181C200 174 174 207 180 250Z');
 const bands=blend(r/3,'M228 219Q205 208 183 230Q208 221 231 234ZM230 245Q212 231 191 248Q209 245 222 261Z','M277 197Q245 173 221 210Q249 193 277 216ZM272 223Q247 205 229 232Q248 222 263 240Z');
 const shade=blend(r/3,'M216 211Q228 254 172 282L235 282L235 282L235 204Z','M263 183Q273 242 190 248L226 267L282 267L282 178Z');
 const tf=tr(0,5*clamp(r-2));
 const toes=group('hind-toes',tr(2*Math.min(r,1)+12*clamp(r-1)+4*foot,-26*clamp(r-2)),
 path(blend(foot,'M162 257Q177 255 184 262Q174 259 162 261Z','M161 260Q165 260 168 260Q165 260 161 260Z'),'ink')+
 path(blend(foot,'M168 280Q166 274 170 270M178 280Q176 274 180 271','M169 280Q169 280 169 280M179 280Q179 280 179 280'),'toes'),foot<.96);
 return {rump:r===0?raw+'C151 229 175 204 205 207Z':r===3?'M262.125 186.125Q221 182 178 211L178 249C218 255 248 257 262 232C270.5 218.5 270 201.25 262.125 186.125Z':outer+inner,art:group('near-hind-leg',tf,'<use href="#rump" fill="#e79850"/><g clip-path="url(#rump-clip)">'+path(shade,'shade')+path(bands,'stripe')+'</g>'+group('knee','',path(knee,'ink'))+group('hock','',path(outer,'outline')+'<g clip-path="'+(foot>0?'url(#rump-clip)':'none')+'">'+toes+'</g>'))};
}

// The far foot gets a head start. The two feet slide forward, then fold back under the bib.
// The outline, toes, stripes and clips all follow the same bent limb.
function press(leg, pose, near){
 if(!pose)return leg;
 const bend=knead(pose,near,true);
 return leg.replace(/ d="([^"]+)"/g,(_,d)=>' d="'+bend(d)+'"');
}
function farSide(q,b,stretch,left){
 const t=key(q,0,0,.16,0,.42,1,.59,2,.71,3);
 const x=key(t,0,0,1,-36,2,-14,3,23)-stretch*13;
 const y=-34*clamp(t-2);
 const ankle=tr(x,y);
 const legBase=poses(t,'M111 223Q115 240 114 260','M103 228Q94 237 78 260','M116 246Q111 250 100 260','M133 227Q135 226 137 226');
 const leg=legBase.replace(/[-.0-9]+ +[-.0-9]+ *$/, ' '+n(114+x)+' '+n(260+y));
 const edge=poses(t,'L142 219','L136 225','L140 233','L162 221');
 const bottom='C99 264 99 281 111 281Q117 284 123 282Q136 284 137 275';
 const foot=offset(bottom,x,y);
 const band=offset(blend(b,'M112 231Q126 239 141 229L140 242Q127 250 113 243Z','M113 242Q126 249 141 241L140 251Q127 259 114 253Z'),x*.54,y);
 const rear=group('far-hind-leg',tr(62*ramp(q,.14,.57),-34*ramp(q,.19,.62)),'<path fill="#c97438" stroke="#432119" stroke-width="3.6" d="'+blend(b,'M137 202C99 209 87 250 112 269L143 272Z','M137 202C99 209 87 250 112 269L132 268Z')+'"/>',q<.62);
 return rear+press(group('far-foreleg','','<clipPath id="far-bounds"><path d="'+leg+foot+edge+'Z"/></clipPath>'+path(leg+foot+edge+'Z','shade')+group('far-elbow','','<g clip-path="'+(t===0&&!left?'none':'url(#far-bounds)')+'">'+path(band,'stripe')+'</g>'+group('far-wrist',ankle,path('M110 281Q107 276 111 273M119 282Q116 278 120 273','toes')))+path(leg+foot+edge,'outline'),t<3),left,false);
}
function offset(d,x,y){
 let i=0;return d.replace(num,v=>' '+n(+v+(i++%2?y:x))+' ');
}
function offer(q,a,tap,stretch,right){
 const l=key(q,0,0,.25,0,.5,1,.65,2,.945,3);
 const move=key(l,0,0,1,-43,2,-33,2.52,-18,3,-14)-21*stretch;
 const lift=key(l,0,0,1,0,2,-1,2.52,-3,3,-36);
 // Follow the outside arc of the elbow rather than taking a chord through the ribs.
 const arc=sin(a*PI);
 const dx=-74*a-18*arc+move,dy=-81*a+15*arc+lift;
 const bent=rot(-10*tap,150,199);
 const wrist=tr(dx,dy);
 const palm=blend(a,'M137 263C121 268 124 284 136 284Q141 287 147 285Q161 287 161 275','M137 263C125 272 125 292 133 294Q139 298 145 294Q157 296 156 281');
 const toes=blend(a,'M136 284Q133 278 138 274M147 285Q144 279 149 274','M136 295Q134 288 137 284M146 294Q144 288 147 284');
 const paw=group('near-wrist',wrist,path(!a&&!l?'M0 0':palm+'L'+(152+10*a)+' '+(265+8*a)+'Z')+path(!a&&!l?'M0 0':palm,'outline')+path(toes,'toes'));
 const left=poses(l,'M132 216C136 228.67 137.33333 244.33333 137 263','M145 224C132 239 112 251 94 263','M154 239C134 250 126 257 104 262','M158 217C142 216 125 219 123 227');
 const lx=137+dx,ly=263+dy,rx=161+dx-5*a,ry=275+dy+6*a;
 const upper=blend(a,left,'M127 202C106 195 83 164 63 182').match(num).map(Number);
 const side='M'+upper[0]+' '+upper[1]+'C'+n(upper[2]-9*arc)+' '+n(upper[3]+4*arc)+' '+n(upper[4]-15*arc-10*stretch)+' '+n(upper[5]+12*arc)+' '+n(lx)+' '+n(ly);
 const outer=poses(a*2,poses(l,'M164 228C164 228 164 228 164 228','M166 218C170 226 170 235 167 239','M171 229C172 239 170 245 169 247','M163 214C168 218 171 225 173 231'),
 'M166 205C169 224 160 234 146 241','M166 192C174 229 145 242 124 232');
 const edge=blend(a,poses(l,'Q159 243 161 275','Q154 268 118 275','Q160 271 128 274','Q166 237 147 239'),'Q100 225 82 200').match(num).map(Number);
 const bottom=outer+'Q'+n(edge[0]-5*arc-6*stretch)+' '+n(edge[1]+17*arc)+' '+n(rx)+' '+n(ry);
 const band=poses(a*4,poses(l,'M134 225Q147 232 163.5 228L162 235Q148 245 136 238Z','M122 244Q126 255 142 267L154 260Q139 252 135 235Z','M129 249Q132 261 142 272L155 266Q145 260 143 242Z','M150 221Q150 233 157 236L167 233Q162 230 160 219Z'),
 'M110 222Q135 242 166 240L159 253Q128 254 103 234Z',
 'M106 199Q113 239 133 257L116 264Q101 247 90 210Z',
 'M109 180Q104 218 112 233L95 229Q88 213 89 180Z',
 'M91 181Q97 196 84 209L97 219Q111 205 106 189Z');
 const inside=side+'L'+n(rx)+' '+n(ry)+'Q'+n(edge[0]-5*arc-6*stretch)+' '+n(edge[1]+17*arc)+' '+outer.slice(1).match(num).slice(-2).join(' ')+'L'+outer.match(num).slice(0,2).join(' ')+'Z';
 const crease=blend(a,poses(l,'M132 216Q131 208 127 203','M145 224Q145 218 142 213','M154 239Q154 235 151 231','M158 217Q152 210 151 208'),'M127 202Q132 202 134 191');
 const fill=blend(a,poses(l,'M129 206Q138 230 137 263L161 275Q158 244 166 213Z','M128 201Q143 226 142 242L167 239Q173 222 162 204Z','M129 213Q135 237 147 249L169 249Q180 235 169 202Z','M134 203Q147 225 153 232L175 230Q184 207 169 195Z'),'M134 191Q130 200 115 199L124 232Q165 237 166 192Z');
 const clip='<clipPath id="arm-clip"><path d="'+inside+'"/></clipPath>';

 const planted=a===0&&l===0, offered=a===1;
 const fore=offered?'M136 207C111 199 84 164 63 182L77 202Q97 224 127 233Z':inside;
 const line=offered?'M127 202C106 195 83 164 63 182M81 206Q100 225 129 233.6':side+bottom;
 const shoulder=planted?'M129 206Q138 230 137 263C121 268 124 284 136 284Q141 287 147 285Q161 287 161 275Q158 244 166 213Z':offered?'M166 192C174 229 145 242 124 232L115 199Q132 207 134 191Z':fill;
 const arm=path(shoulder)+path(planted?'M0 0':offered?outer+'M127 202Q132 202 134 191':outer+'Z',offered?'outline':'armFill')+path(planted?'M0 0':fore)+clip+'<g clip-path="'+(offered||planted&&!right?'none':'url(#arm-clip)')+'">'+path(offset(band,-10*stretch,0),'stripe')+'</g>'+path(planted?'M132 216Q138 235 137 263C121 268 124 284 136 284Q141 287 147 285Q161 287 161 275Q159 243 164 228':line,'outline')+paw;
 const taper=path(blend(a,'M130 217L134 216Q131 206 127 203Q129 210 130 217Z','M125 203L129 202Q132 202 134 191Q130 199 125 203Z'),'ink');
 return press(group('near-foreleg',bent,group('near-elbow','',arm)+group('crease','',taper,a<.001&&l===0)+group('elbow-line','',path(crease,'outline'),(a>=.001&&a<1)||l>0),l<3),right,true);
}

export function channels(seconds){
 const t=seconds===duration?0:Math.max(0,Math.min(duration,seconds));
 const q=t>=13.2?0:t>=8&&t<=11.5?1:clamp((t-6.2)/1.8)-clamp((t-11.5)/1.7);
 const b=ramp(t,1.22,1.94)-ramp(t,4.28,5);
 const a=ramp(t,1.36,2)-ramp(t,4.2,4.91);
 // A raised preparation, two distinct contacts and a still beat in between.
 const tap=key(t,2,0,2.22,-.44,2.45,1,2.52,1,2.76,-.44,3.02,-.44,3.26,1,3.33,1,3.6,-.44,3.94,0);
 const stretch=pulse(t,11.92,12.38,12.97);
 const breath=pulse(t,0,.58,1.2)+pulse(t,5,5.32,6.2)+pulse(t,8,8.9,9.77)+pulse(t,9.77,10.65,11.5)+pulse(t,13.2,13.59,14);
 const blink=Math.max(pulse(t,.51,.60,.69),ramp(t,3.24,3.41)-ramp(t,3.64,3.81),
 pulse(t,5.61,5.7,5.79),ramp(t,7.11,7.28)-ramp(t,11.76,11.93),pulse(t,12.33,12.42,12.51),pulse(t,13.54,13.62,13.71));
 const nod=pulse(t,5.15,5.72,6.19), prep=pulse(t,1.2,1.32,1.53);
 const flick=pulse(t,9.55,9.61,9.8)-.38*pulse(t,9.7,9.81,10.01);
 const twitch=sin((t-9.61)*41)*pulse(t,9.61,9.77,10.16);
 const lag=pulse(t,1.34,1.59,1.96)-pulse(t,4.35,4.62,4.99)+pulse(t,6.54,6.89,7.36)-pulse(t,12.22,12.8,13.16);
 const look=pulse(t,1.21,1.4,1.95)-pulse(t,5.07,5.35,5.94);
 const sway=key(t,0,0,.52,.68,1.12,0,1.54,-.58,2,0,2.58,1,3.41,-.56,4.2,0,4.63,.63,5,0,5.63,-.55,6.2,0,13.2,0,13.58,.42,14,0);

 const ear=pulse(t,.76,.86,1.09);
 return {q,b,a,tap,stretch,breath,blink,nod,prep,flick,twitch,lag,look,sway,ear,
   mouth:0,glad:0,lookX:0,lookY:0,tilt:0,lift:0,wag:0,lid:0,treat:0,beating:0,sweep:0,raise:0};
}

export function figure(c){
 const {q,b,tap,stretch,breath}=c;
 // Return the paw to the floor before the elbow starts folding in a mixed pose.
 const a=c.a*(1-ramp(q,0,.25));
 const swish=tail(c),chest=trunk(c),rear=hip(q,stretch);
 return (header+'<path id="curl" d="'+swish.curve+'"/><path id="sitting" d="'+chest.body+'"/>'+face+
 '<path id="rump" d="'+rear.rump+'"/>'+clips+'<ellipse id="ground" cx="'+(169-4*q)+'" cy="279" rx="'+(106+18*q)+'" ry="10" fill="#48293a" opacity=".14"/><g id="body">'+
 swish.art+farSide(q,b,stretch,c.left)+chest.art+rear.art+offer(q,a,tap,stretch,c.right)+chest.collar+portrait(c)+'<g id="equipment"/></g></g>')
 .replaceAll('id="','id="ollie-').replaceAll('href="#','href="#ollie-').replaceAll('url(#','url(#ollie-');
}
