// Classic Uno • lengths in viewBox units, time in seconds.
const duration = 14;
const ink='#1d1921', coat='#302e32', dark='#24212a', light='#464249', cream='#fff6e4';
const mix=(a,b,k)=>a+(b-a)*k;
const ease=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
const num=/-?(?:\d*\.)?\d+/g;
function between(a,b,k) {
  if(k<=0)return a;
  if(k>=1)return b;
  const n=b.match(num);
  let i=0;
  const d=a.replace(num,v=>+mix(+v,+n[i++],k).toFixed(4)+' ');
  if(i!==n.length)throw Error(a+' / '+b);
  return d;
}
function track(k,...poses){
  const x=Math.max(0,Math.min(1,k))*(poses.length-1), i=Math.min(poses.length-2,Math.floor(x));
  return between(poses[i],poses[i+1],x-i);
}
const tr=(x,y)=>'translate('+x+' '+y+') ';
const rot=(a,x=0,y=0)=>'rotate('+a+' '+x+' '+y+') ';
const sc=(x,y=x)=>'scale('+x+' '+y+') ';
const path=(d,f,w=0,s=ink,t='',on=true)=>`<path d="${d}" fill="${f}" stroke="${w?s:'none'}" stroke-width="${w}" transform="${t}" opacity="${on?1:0}"/>`;
const line=(d,w,c=ink,t='',on=true)=>path(d,'none',w,c,t,on);
const dot=(x,y,r,f,h=r,w=0)=>`<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${h}" fill="${f}" stroke="${w?ink:'none'}" stroke-width="${w}"/>`;
const g=(id,parts,t='',on=true,pivot='')=>`<g id="uno-${id}" transform="${t}" opacity="${on?1:0}" data-pivot="${pivot}">${parts}</g>`;

export const NECK = [142,137];
export const LIPS = [129,132];

function placement(c) {
  return [10*c.b-43*c.head+c.dx, -17*c.b+111*c.head+c.dy+c.lift, c.a+c.tilt];
}
export function headPlace(c) {
  const [x,y,angle]=placement(c);
  const u=Math.cos(angle*Math.PI/180), v=Math.sin(angle*Math.PI/180);
  const [p,q]=NECK;
  return [u,v,-v,u,x+p-u*p+v*q,y+q-v*p-u*q];
}
export function channels(time){
  const t=((time%duration)+duration)%duration;
  const ramp=(a,b)=>ease((t-a)/(b-a));
  const hold=(a,b,c,d)=>ramp(a,b)-ramp(c,d);
  const hit=(a,b,c)=>ramp(a,b)-ramp(b,c);
  const sin=(start,hz)=>Math.sin(2*Math.PI*(t-start)*hz);
  const look=hold(1.2,1.34,4.25,4.56);
  const b=hold(1.39,1.73,4.36,4.83);
  const spring=hit(1.22,1.39,1.54)*8-hit(1.49,1.67,1.96)*6
    -hit(4.2,4.34,4.52)*4+hit(4.52,4.8,5)*6;
  // Shift the elbow inward to make room for the outward stroke.
  const waving=hold(2,2.15,4.02,4.2);
  const beat=2*Math.PI*(t-2.04)*1.91;
  const wave=waving*Math.sin(beat);
  const elbow=16*waving+25*wave;
  const follow=waving*(17*Math.sin(beat-.88)-11*Math.sin(beat));
  const bob=waving*Math.sin(beat-.52);
  const idle=hit(0,.48,1.2)+hit(13.2,13.6,14);
  const sigh=hit(5,5.43,6.04);
  const sniff=hit(5.45,6.16,6.66);
  const neck=hold(6.46,7.23,11.65,12.62);
  const flop=hold(6.46,7.21,11.84,12.66);
  const hips=hold(6.85,7.48,11.98,12.53);
  const head=hold(6.47,7.23,11.56,12.58);
  const bounce=hit(7.22,7.38,7.63);
  const exhale=hit(7.46,7.63,8);
  const breath=hit(8.03,8.87,9.86)+hit(9.86,10.59,11.5);
  const alert=hit(11.54,11.83,12.4);
  const pop=hit(12.34,12.65,13.18);
  const dy=spring-2*idle-4*sigh+6*sniff-9*bounce-6*exhale-1.6*breath-16*alert-7*pop-5*bob;
  const dx=5*(waving+wave)+3*sniff-6*hit(6.55,7.04,7.49)+7*alert;
  const a=-8+15*b+13*head+6*idle-5*sniff+3*wave+7*bounce-13*alert-5*pop;
  const ears=hit(1.32,1.54,1.71)*-11+hit(1.65,1.8,1.99)*9
    +waving*(12*Math.sin(beat-1.28)-4)+hit(4.27,4.5,4.76)*9-hit(4.69,4.84,5)*7
    +hit(6.58,7.1,7.34)*29+hit(7.34,7.46,7.63)*8
    +hit(11.56,11.82,12.22)*16+hit(12.29,12.7,13.18)*21;
  const sway=hold(.02,.21,.95,1.2)*sin(0,1.8)*.42+hold(1.29,1.61,1.79,2)*sin(1.3,2)*.63
    +hold(4.21,4.36,4.77,5)*sin(4.2,2)*.57
    +hold(11.6,12,12.91,13.2)*sin(11.6,2.7)*.65;
  const tap=hit(9.21,9.35,9.47)+.72*hit(9.49,9.61,9.72);
  const tailDown=hold(6.89,7.71,11.62,12.48);
  const tailBeat=waving*(20*sin(2.08,2.25)-9);
  const twitch=7*hit(.57,.69,.95);
  const chestY=spring*.64-1.8*idle-3*sigh-4*exhale-3*breath-7*alert-5*pop-4*bob;
  const slide=hold(6.37,7.14,12.06,12.74);
  const reach=hold(6.25,6.99,11.91,12.53);
  const arm=hold(1.36,1.83,4.27,4.84);
  const flick=hit(1.61,1.78,2)*15-hit(4.21,4.39,4.56)*10;
  const swing=wave*9-24*hit(1.38,1.63,1.87)+16*hit(1.73,1.85,2)+20*hit(4.38,4.72,5)
    -36*hit(6.52,7.09,7.39)+16*bounce-28*alert+26*pop;
  const spill=hold(7.06,7.55,11.53,11.9);
  const blink=hold(.55,.62,.65,.73)+hold(4.60,4.67,4.70,4.78)+hold(6.78,7.1,11.5,11.61)+hold(12.47,12.54,12.57,12.65);
  const shut=hold(5.6,6.47,11.54,11.83);
  return {look,b,waving,wave,elbow,follow,bob,idle,sigh,sniff,neck,flop,hips,head,bounce,alert,dy,dx,a,ears,sway,tap,tailDown,tailBeat,twitch,chestY,slide,reach,arm,flick,swing,spill,blink,shut,
    mouth:0,glad:0,lookX:0,lookY:0,tilt:0,lift:0,wag:0,lid:0,treat:0,beating:0,sweep:0,raise:0};
}

// Tail poses use the same two long cubics and rounded cap as the seated drawing.
// Each row holds the cap centre, departure angle, tip angle and handle lengths.
const floorPose=[304,273,18,-4,30,27];
const cross=[
  [26,174,-167,-104,76,55],
  [44,160,-161,-103,71,47],
  [72,148,-150,-100,59,43],
  [126,130,-135,-95,52,46],
  [186,121,-107,-91,49,45],
  [247,129,-63,-92,47,46],
  [287,162,-28,-78,45,42],
  [302,210,2,-53,38,37],
  floorPose
];
const interpolate=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
function sweepPose(x){
  const k=(x+1)*4, i=Math.min(7,Math.floor(k));
  return interpolate(cross[i],cross[i+1],k-i);
}
function beatPose(sweep,raise) {
  const u=raise, late=u-.42*u*(1-u);
  const lifted=[304-32*u*u,273-119*late,18-66*u,-4-96*late,30+17*u,27+15*u];
  if(!u)return sweepPose(sweep);
  return interpolate(sweepPose(sweep),lifted,u/(u+(1-u)*(1-sweep)));
}
const pair=(x,y)=>x+' '+y;
function metronome(body,spot,amount,sweep,raise) {
  // Turn through the back of the silhouette on the way to the far side.
  const entry=amount*(2-amount);
  const target=beatPose(sweep<0?sweep*amount:sweep,raise);
  const [x,y,base,end,h,k]=target;
  const radians=Math.PI/180;
  const along=(x,y,angle,d)=>[x+d*Math.cos(angle*radians),y+d*Math.sin(angle*radians)];
  const root=[214,259];
  const side=(sign)=>{
    const p=along(...root,base+90,sign*10.5);
    const q=along(x,y,end+90,sign*7.4);
    return [p,along(...p,base,h),along(...q,end,-k),q];
  };
  const [a,b,c]=side(-1), [j,i,h2]=side(1);
  // Rotate the cap as a solid piece throughout the handover.
  const raw=body.match(num).map(Number);
  const ox=(raw[6]+raw[12])/2, oy=(raw[7]+raw[13])/2;
  const angle=Math.atan2(raw[13]-raw[7],raw[12]-raw[6])/radians-90;
  const tip=(px,py)=>{
    const theta=(end-angle)*entry*radians, u=px-ox,v=py-oy;
    return [mix(ox,x,entry)+u*Math.cos(theta)-v*Math.sin(theta),
            mix(oy,y,entry)+v*Math.cos(theta)+u*Math.sin(theta)];
  };
  const points=[a,b,c,null,null,null,null,h2,i,j].map((p,n)=>{
    const start=raw.slice(2*n,2*n+2);
    if(n>=3&&n<=6)return tip(...start);
    return interpolate(start,p,entry);
  }).map(p=>pair(...p));
  const outline='M'+points[0]+'C'+points.slice(1,4).join(' ')+'C'+points.slice(4,7).join(' ')+'C'+points.slice(7).join(' ')+'Z';
  const marker=spot.replace(/(-?[\d.]+)\s+(-?[\d.]+)/g,(_,px,py)=>pair(...tip(+px,+py)));
  return [outline,marker];
}

export function figure(c) {
  const {look,b,waving,wave,elbow:rotation,follow,bob,idle,sigh,sniff,neck,flop,hips,head,bounce,alert,dy,dx,a,ears,sway,tap,tailDown,tailBeat,twitch,chestY,slide,reach:extension,arm:raise,flick,swing,spill,blink:filmBlink,shut:filmShut,mouth,glad,lookX,lookY,tilt,lift,wag}=c;
  // Opposing foreleg gestures share one travel axis through the planted paw.
  const travel=raise-.65*extension;
  const arm=extension===0?raise:Math.max(0,travel);
  const reach=raise===0?extension:Math.max(0,-travel/.65);
  const elbow=rotation*ease((arm-.64)/.36);
  const blink=filmBlink+(1-filmBlink)*c.lid;
  const shut=filmShut*(1-mouth)*(1-glad);
  const amount=c.beating??0, free=1-amount;
  const tailT=tr(10*hips*free,4*hips*free)+tr(224,259)+'matrix('+(1-.074*sway*free)+' 0 '+(-.23*sway*free)+' 1 0 0) '+rot(free*(-11*tap+tailBeat+wag*(wag>0?Math.max(0,11-tailBeat):24)*(1-tailDown)+wag*tailDown*9))+tr(-224,-259);
  let outline=between(between(S.tail[0],B.tail[0],b),R.tail[0],tailDown);
  let marker=tailDown===1?R.tail[1]:b===1?B.tail[1]:!tailDown&&!b?S.tail[1]:between(between('M283 190Q279 184 281 179Q285 173 291 182Q292.5 185 294 188Q290 186 283 190Z',
    'M267 134Q259 123 267 121Q274 119 281 132Q281 132 281 132Q274 129 267 134Z',b),
    'M285 260Q296 252 296 261Q296 264 289 268Q289 268 289 268Q288 263 282 262Z',tailDown);
  if(amount)[outline,marker]=metronome(outline,marker,amount,c.sweep??0,c.raise??0);
  const tail=g('tail',path(outline,coat,3.7)+path(marker,cream),tailT,true,'224 259');


  // The hip rolls after the forequarters have started to fold.
  const hind='near-hind-leg', back='far-hind-leg';
  const farHind=g(back,path(hips===0?S[back][0]:hips===1?R[back][0]:between('M163 213Q133 217 144 258C126 262 123 279 143 279L191 276Q198.5 245 206 214Q184.5 213.5 163 213Z',
   'M148 223Q134 237 131 252C128.33 262 131.67 267.67 141 269L193 272Q214 272 212 256Q190 205 148 223Z',hips),dark,3.6)
    +line(between(S[back][1],R[back][1],hips),2.4,'#58535c'),tr(24*hips,9*hips),true,'183 236');
  const nearHind=g(hind,path(hips===0?S[hind][0]:between('M181 233C184 202 225 191 241 222C249.667 238.667 248.667 252.667 238 264Q247 282 222 283L184 283C159 282 157 264 176 259',R[hind][0],hips),coat,3.8)
    +path(between(S[hind][1],R[hind][1],hips),dark)
    +line(hips===0?S[hind][2]:between('M188 282Q186 276 191 272',R[hind][2],hips),2.5)
    +line('M199 282Q196 276 202 272',2.5,ink,tr(199,282)+sc(1-hips)+tr(-199,-282),hips>0&&hips<1),tr(17*hips,2*hips),true,'210 235');
  const chest=track(flop,
    between('M103 136C104 158 85 174 93 203C99 228 130 234 157 254Q184 276 234 258C238 231.5 229.5 210.5 218.875 192.5Q218.875 192.5 218.875 192.5C208.25 174.5 195.5 159.5 191 145C190 136.33 189 127.67 188 119Z',
    'M113 116C110 144 88 160 95 194C101 224 128 236 157 254Q184 276 234 258C238 231.5 229.75 210.5 220.125 190.75Q220.125 190.75 220.125 190.75C210.5 171 199.5 152.5 198 131C197.33 123.33 196.67 115.67 196 108Z',b),
    'M90 166C83 183 77 207 88 228C104 258 143 264 182 269Q218 270 242 259C246 235 234 211 215 193Q215 193 215 193C196 175 176 159 151 156C128 152 107 158 90 166Z',
    'M106 187C101 205.667 96 224.333 91 243C94.333 262.333 108.333 274.667 133 280Q179 280 225 280C246.333 278 258 268.333 260 251Q260 251 260 251C265 210 235 182 187 179C161 176 138 176 106 187Z');
  const torso=g('torso',path(flop===1?R.torso[0]:flop===0&&b===0?S.torso[0]:b===1?B.torso[0]:chest,coat,3.7)
    +path(track(flop,between(S.torso[1],B.torso[1],b),
    'M93 232Q122 254 185 247L219 255L181 267C143 264 112 256 93 232',
    'M117 237Q165 264 247 248L232 276L136 278C129.667 264.333 123.333 250.667 117 237'),dark),
    tr(0,263)+sc(1,1-chestY/110)+tr(0,-263));
  const blaze=g('blaze',path(between(S.blaze[0],B.blaze[0],b),cream),
    tr(-23*neck,87*neck+chestY-29*alert)+tr(135,164)+sc(1-.6*flop,1-.86*neck)+tr(-135,-164),neck<.94);


  const near='near-foreleg', far='far-foreleg';
  const nearLeg=g(near,path(slide===1?R[near][0]:slide===0?S[near][0]:track(slide,
    'M151 200C145 214 150 234 152 250L151 266C135 272 134 290 150 290Q158 294 164 291Q184 294 182 279L181 261C182.333 243 184.667 229.667 188 221C191.333 213 191.667 206.333 189 201',
    'M151 207C145 222 152 232 146 241L128 266C108 269 105 288 121 290Q130 294 137 291Q151 294 159 283L180 255C190 243 193 231 191 223C190 217 189 212 186 209',
    'M164 221C164 238 150 246 137 253L103 263C85 265 78 285 94 288Q103 292 112 290Q123 294 132 289L172 276C192 268 197 253 198 241C199 232 197 226 195 222',
    'M177 230C176 252 148 256 129 257L104 257C85 257 77 281 92 286Q99 290 108 288Q115 292 126 288L165 285C178.5 284.5 189.75 278 196.625 268.5C203.5 259 206 246.5 202 234'),light,3.7,ink,slide===1?tr(20,37):'')
    +path(slide===1?R[near][1]:slide===0?S[near][1]:track(slide,
      'M149.6 214Q170 216 183 239Q192 213 187.6 200L154 195Q151.8 204.5 149.6 214Z',
      'M151 220Q170 222 185 244Q193 224 184 208L154 204Q151 211 151 220Z',
      'M157 244Q179 231 190 247Q195 231 194 218L164 216Q165 232 157 244Z',
      'M141 257Q164 265 177 261Q181 239 199 230L177 228Q171 245 141 257Z'),coat,0,ink,slide===1?tr(20,37):'')
    +line(track(slide,S[near][2],'M121 290Q119 283 126 279M136 291Q134 284 140 280',
      'M96 288Q93 281 100 276M113 290Q110 282 116 277','M108 288Q104 279 111 274M126 288Q122 280 129 276'),2.7),'',true,'168 198');

  // Rotate the wrist and forearm as one unit. Blend only the elbow join into the upper arm.
  const swivel=rot(elbow,71,163);
  function bend(d, weights){
    if(!elbow)return d;
    let i=0;
    return d.replace(/([\d.]+)\s+([\d.]+)/g,(_,x,y)=>{
      const angle=elbow*weights[i++]*Math.PI/180;
      const s=Math.sin(angle), c=Math.cos(angle);
      return [71+c*(x-71)-s*(y-163),163+s*(x-71)+c*(y-163)].join(' ');
    });
  }
  const seatLeg='M94 186C92 200.667 93 212.667 97 222C93 234 89 246 85 258C72 268 72 284 88 284Q94 288 103 285Q114 288 118 278Q122.5 250 127 222C129.667 209.667 132.333 197.333 135 185Q135 185 135 185Z';
  const prone=track(reach,seatLeg,
    'M96 190C92 206 101 219 96 229C89 241 79 250 68 257C53 264 53 283 68 284Q76 288 84 285Q98 288 103 278Q126 252 130 231C136 186 136 186 136 186Q136 186 136 186Z',
    'M105 211C103 230 109 239 96 243C79 249 68 252 54 255C31 255 29 282 46 283Q53 287 62 284Q73 287 85 280Q126 272 142 256C144 218 144 218 144 218Q144 218 144 218Z',
    'M137 245C111 239 85 248 65 257C36 253 26 267 32 277C34 281.667 38.333 283.667 45 283Q53 287 62 284Q75 287 91 280Q120.5 275.5 150 271C150 271 150 271 150 271Q150 271 150 271Z');
  const raised=track(arm,prone,
    'M98 179C93 189 91 201 87 210C78 216 65 221 52 224C34 225 27 244 42 251Q48 258 58 256Q69 260 79 251Q105 242 117 229C132 181 132 181 132 181Q132 181 132 181Z',
    'M106 165C96 167 89 177 80 185C68 184 56 178 42 173C38 173 36 181 34 188Q31 195 33 201Q34 205 39 206Q39 206 39 206C64 217 80 224 96 218Q126 193 126 193Z',
    'M115 161C103 155 92 162 85 163C72 159 61 146 51 136C51 136 33 148 30 151Q30 151 30 151Q30 151 30 151Q30 151 30 151C43 174 60 193 76 197Q119 202 119 202Z',
    'M120 160C104 154 96 155 91 156C78 159 62 125 56 111C56 111 30 123 30 123Q30 123 30 123Q30 123 30 123Q30 123 30 123C38 153 49 180 69 190Q90 198 119 202Z');
  const turn=ease((arm-.27)/.27);
  const wrist=track(arm,'98 268','58 237','45 188','44 143','42 111').split(' ').filter(Boolean).map(Number);
  const padT=swivel+tr(...wrist)+rot(follow+flick,3,14)+rot(-100+84*arm)+sc(.59+.41*turn,.56+.44*turn)+tr(-37,-120);
  const farLeg=g(far,path(arm===1?bend(B[far][0],[0,0,.3,.7,1,1,1,1,1,1,.75,.12,0]):reach===1?R[far][0]:!arm&&!reach?S[far][0]:bend(raised,[0,0,.3,.7,...Array(14).fill(1),.75,.12,0]),arm>.48?coat:dark,3.6,ink,reach===1?tr(11,59):"")
    +line(track(reach,S[far][1],'M61 283Q58 276 64 271M76 284Q74 277 79 272',
      'M45 283Q42 276 48 271M62 284Q59 276 65 272'),2.6,ink,tr(wrist[0]-98,wrist[1]-268)+tr(98,268)+rot(arm*104)+sc(1-turn)+tr(-98,-268),turn<1)
    +path(bend(B[far][1],[1,.65,0,0,.5,1]),dark,0,ink,tr(0,14*(1-arm))+tr(82,176)+sc(ease((arm-.82)/.18))+tr(-82,-176),arm>.82)
    +g('paw',path(B[far][2],light,3.6)+path(B[far][3],'#978071')
      +dot(20,111,4.6,'#978071',5.8)+dot(36,102,4.6,'#978071',5.8)+dot(55,115,4.6,'#978071',5.8),padT,turn>.16,'42 138'),
    tr(-1*waving-6*wave,-3*bob),true,'112 194');


  const nod=dy*.71+lift*.7;
  const collar=g('collar',path(neck===1?R.collar[0]:b===1?B.collar[0]:!neck&&!b?S.collar[0]:track(neck,
    between('M101 142Q143 166 190 135L195 147Q196 150 193 152C174 170 120 181 99 161Q96 160 98 155C99 150 100 146 101 142Z',B.collar[0].replace('Z','C100 149 101 146 103 140Z'),b),
    'M91 191Q144 215 162 155L173 165Q181 176 176 189C168 211 126 232 94 210Q90 208 91 203C91 199 91 195 91 191Z',
    'M134 175Q152 179 170 183L170 183Q190 218 177 240C163 248.667 152 251.667 144 249Q144 249 144 249C153 205 157 228 144 249Z'), '#e14233',3.4)
    +line(track(neck,S.collar[1],'M101 206Q113 211 125 209',R.collar[1]),2.5,'#ff9470'),
    tr(6*b+dx*.6,-13*b+nod)+rot(2*b+tilt*.36,142,148));
  const tag=g('tag',dot(0,0,11,'#ffca63',11,2.35)+line(S.tag[0],2.4,'#894626'),
    tr(136-tilt*.16+7*b+26*neck-14*Math.sin(Math.PI*neck)+dx*.6,172-13*b+79*neck+nod-2*Math.sin(Math.PI*neck))+rot(-4+20*b+19*neck)+rot(swing+tilt*.2,0,-11),true,'0 -11');


  const farEar=g('far-ear',path(!spill?S['far-ear'][0]:between('M105 60C94 43 76 48 63 62C59.667 67.333 60.333 77.333 65 92C73 113 82 110 89 93Q93 84.75 97 76.5Z',R['far-ear'][0],spill),dark,3.6)
    +path(between(S['far-ear'][1],R['far-ear'][1],spill),light),rot(32*b+ears+17*glad+7*idle,93,60),true,'93 60');
  const nearEar=g('near-ear',path(!spill?S['near-ear'][0]:between('M178 56C195 40 225 56 239 74C243 79.5 240 87.25 234.5 94.375C229 101.5 221 108 215 111C198 118 210 77 178 56Z',R['near-ear'][0],spill),dark,3.7)
    +path(between(S['near-ear'][1],R['near-ear'][1],spill),light),rot(-42*b-ears-21*glad+twitch,186,59),true,'186 59');
  const glint=c.glint??0;
  function eye(id,x,y,r,sx,sy,offset){
    const smile=glad*(1-blink), open=(1-blink)*(1-glad), px=mix(offset,-2.65,look), py=1-2.5*look+2.1*sniff;
    // A fixed iris behind an aperture. The lower lid rises slightly to meet the upper lid.
    const lid=between(between(S[id][3],'M-14 4C-9 -9 7 -10 14 4',glad),R[id][0],blink);
    const bottom=between(between('C13.8 21 -13.8 21 -13.8 1Z','C7 -10 -9 -9 -14 4Z',glad),'C6 11 -8 10 -14 0Z',blink+0.5*blink*(1-blink));
    const aperture=lid+bottom;
    const clip='uno-'+id+'-opening';
    return g(id,`<clipPath id="${clip}"><path d="${aperture}"/></clipPath>`
      +path(S[id][0],coat,0,ink,'',blink>0&&open>0)
      +g(id+'-open',path(aperture,look>.5?'#bb7c48':'#904523',3.1)
      +`<g clip-path="url(#${clip})"><g transform="${tr(5*lookX,5*lookY)}">`
      +path(S[id][1],'#ffb348',0,ink,tr(-1.94*look,-1.55*look+1.6*sniff)+sc(1-.17*look,1-.18*look))
      +path(S[id][2],'#181318',0,ink,tr(px,py)+sc(1-.18*look,1-.2*look))
      +dot(px-3.3+look+2*glint,py-5.7+1.4*look+3*glint,3.65,'#fffdf6')
      +'</g></g>'+line(aperture,3.1,ink,'',blink>0),'',open>.16)
      +line(lid,3.5+blink+1.7*smile),tr(x,y)+rot(r)+sc(sx,sy),true,'0 0');
  }
  const eyes=g('eyes',eye('far-eye',101.7,85.6,-6,.9025,.95,.6)+eye('near-eye',164,90,8,1.03,1.03,-.6)
    +path(head===1?R.eyes[0]:between(between(S.eyes[0],B.eyes[0],look),'M90 75Q97 65 110 68C112.667 69.333 113 71.333 111 74Q100 71 90 75M151 71C161 67.667 170 70.333 178 79Q165 73 154 76Q149 76 151 71',head),'#978071',0,ink,tr(0,-5*alert-3*sigh-5*glad)));
  // Keep the upper lip in front of the treat. The tongue rests in the bowl of the jaw.
  const expression=(normal,pleased,catching)=>between(between(normal,pleased,glad),catching,mouth);
  const jaw=g('jaw',path(expression(shut===1?R.jaw[0]:between(between(S.jaw[0],B.jaw[0],b+sigh),'M104 118Q115.5 129 128 129.25Q140.5 129.5 154 119Z',shut),
    'M98 117Q105 154 130 155Q155 154 161 115Z',
    'M99 113Q101 162 129 162Q157 162 160 113Z'),'#3d1e27',2.7)
    +g('tongue',path(expression(between(S.tongue[0],B.tongue[0],b),
      'M115 137Q123 131 131 134Q138 130 145 135C153 163 116 168 115 137Z',
      'M109 145Q118 138 127 141Q136 138 145 145C140 163 114 163 109 145Z'),'#f1847b',2.4)+line(expression(between(S.tongue[1],B.tongue[1],b),'M131 134V142','M127 141V147'),1.8,'#ae4349'),
    tr(2, -28*shut+(wave*2+3*sigh)*(1-mouth)),shut<.92),'',true,'128 122');
  const m=S.muzzle;
  const muzzle=g('muzzle',path(between(m[0],'M-35 5Q-25 -1 -17 -11C-9 -20 9 -20 17 -11L35 4C28 23 13 27 0 19C-14 27 -27 23 -35 5Z',glad),'#887770',2.6)
    +line(!shut?S.muzzle[1]:between('M0 7V20M0 20C0 20 0 20 0 20',R.muzzle[1],shut),2.7-.35*shut)
    +path(m[2],'#18161c',1.25)+path(m[3],'#827780')
    +dot(-19,6,1.6,ink)+dot(-13,10,1.35,ink)+dot(19,6,1.6,ink)+dot(13,10,1.35,ink),tr(129,112-1.2*b+3*shut-6*mouth-2*glad)+rot(2)+sc(.96),true,'0 0');
  const [x,y,angle]=placement(c);
  const treat=`<g id="uno-treat" transform="translate(${LIPS.join(' ')})" opacity="${c.treat}"></g>`;
  const face=g('head',farEar+path(S.head[0],coat,3.8)+path(S.head[1],dark)+path(S.head[2],light)+nearEar+eyes+jaw+treat+muzzle,
    tr(x,y)+rot(angle,...NECK),true,'142 137');
  return '<g stroke-linecap="round" stroke-linejoin="round">'+
    dot(174-19*flop,282,106+29*flop,'#48293a23',11-flop)+g('dog',tail+farHind+farLeg+torso+nearHind+blaze+nearLeg+collar+tag+face)+'</g>';
}

const [S,B,R] = [
  {
    "dog": [],
    "tail": [
      "M212 249C263 254 296 219 279 184C274 173 285 168 292 177C321 217 285 277 214 270Z",
      "M283 190Q279 184 281 179Q285 173 291 182L294 188Q290 186 283 190"
    ],
    "far-hind-leg": [
      "M163 213Q133 217 144 258C126 262 123 279 143 279L191 276L206 214Z",
      "M135 277Q133 272 138 269"
    ],
    "far-foreleg": [
      "M94 186Q91 208 97 222L85 258C72 268 72 284 88 284Q94 288 103 285Q114 288 118 278L127 222L135 185Z",
      "M89 284Q87 278 92 274M102 285Q100 278 105 274"
    ],
    "torso": [
      "M103 136C104 158 85 174 93 203C99 228 130 234 157 254Q184 276 234 258C242 205 200 174 191 145L188 119Z",
      "M94.5 201Q114 226 159 229L205 245L177 263C151 245 99 228 94.5 201"
    ],
    "near-hind-leg": [
      "M181 233C184 202 225 191 241 222Q254 247 238 264Q247 282 222 283L184 283C159 282 157 264 176 259",
      "M231 223Q252 251 221 265L233 273Q213 265 191 266Q232 257 231 223",
      "M188 282Q186 276 191 272M199 282Q196 276 202 272"
    ],
    "blaze": [
      "M105 157Q110 186 114 193L118 191Q120 204 136 219L144 197L149 200L163 161Z"
    ],
    "near-foreleg": [
      "M151 200C145 214 150 234 152 250L151 266C135 272 134 290 150 290Q158 294 164 291Q184 294 182 279L181 261Q183 234 188 221Q193 209 189 201",
      "M149.6 214Q170 216 183 239Q192 213 187.6 200L154 195Z",
      "M151 290Q149 283 154 279M164 291Q162 284 168 280"
    ],
    "collar": [
      "M101 142Q143 166 190 135L195 147Q196 150 193 152C174 170 120 181 99 161Q96 160 98 155Z",
      "M104 156Q114 162 125 163"
    ],
    "tag": [
      "M-3.6-2.5V1C-3.6 6 3.6 6 3.6 1V-2.5"
    ],
    "head": [
      "M77 91C77 61 101 39 140 39C180 39 209 57 210 93C211 128 182 149 139 153C103 156 77 133 77 91Z",
      "M81.7 111Q127 157 207 104C201 132 174 148 139 151.3Q93 153 83 112",
      "M98 60Q117 40 157 47Q121 48 98 60"
    ],
    "far-ear": [
      "M105 60C94 43 76 48 63 62Q58 70 65 92C73 113 82 110 89 93Z",
      "M65 79Q66 55 89 55Q73 60 72 88Z"
    ],
    "near-ear": [
      "M178 56C195 40 225 56 239 74C247 85 227 105 215 111C198 118 210 77 178 56Z",
      "M190 55Q212 50 236 80Q213 66 213 91Q205 65 190 55"
    ],
    "eyes": [
      "M89 71Q95 58 109 60C115 60 115 66 109 66Q98 65 89 71M152 64C158 57 177 63 182 76Q170 68 157 70Q149 70 152 64"
    ],
    "far-eye": [
      "M-13.8 1C-13.8-20.8 13.8-20.8 13.8 1C13.8 21-13.8 21-13.8 1Z",
      "M-11 0C-11-15.6 11-15.6 11 0C11 18-11 18-11 0Z",
      "M-9.45-1C-9.45-15.8 9.45-15.8 9.45-1C9.45 13.2-9.45 13.2-9.45-1Z",
      "M-13.8 1C-13.8-20.8 13.8-20.8 13.8 1"
    ],
    "near-eye": [
      "M-13.8 1C-13.8-20.8 13.8-20.8 13.8 1C13.8 21-13.8 21-13.8 1Z",
      "M-11 0C-11-15.6 11-15.6 11 0C11 18-11 18-11 0Z",
      "M-9.45-1C-9.45-15.8 9.45-15.8 9.45-1C9.45 13.2-9.45 13.2-9.45-1Z",
      "M-13.8 1C-13.8-20.8 13.8-20.8 13.8 1"
    ],
    "jaw": [
      "M104 122Q108 148 128 149Q150 150 156 123Z"
    ],
    "tongue": [
      "M114 138Q121 133 127 136Q133 133 140 138C143 160 113 160 114 138Z",
      "M127 136V143"
    ],
    "muzzle": [
      "M-33 9Q-25-1-17-11C-9-20 9-20 17-11L33 9C26 24 14 26 0 19C-14 26-26 24-33 9Z",
      "M0 7V20",
      "M-18-5C-18-14 18-14 18-5C18 2 6 10 0 10C-6 10-18 2-18-5Z",
      "M-12-5Q-9-11 6-7Q8-5 5-5Q-4-6-10-3Q-13-2-12-5"
    ]
  },
  {
    "dog": [],
    "tail": [
      "M212 249C266 247 298 192 263 132C256 120 269 112 278 123C325 184 289 270 214 270Z",
      "M267 134Q259 123 267 121Q274 119 281 132Q274 129 267 134"
    ],
    "far-hind-leg": [
      "M163 213Q133 217 144 258C126 262 123 279 143 279L191 276L206 214Z",
      "M135 277Q133 272 138 269"
    ],
    "far-foreleg": [
      "M120 160 C104 154 96 155 91 156 C78 159 62 125 56 111 L30 123 C38 153 49 180 69 190 Q90 198 119 202 Z",
      "M43 155 Q68 177 101 178 L100 196 Q55 190 43 155 Z",
      "M16 131 C3 116 12 98 25 100 C30 83 49 88 49 103 C66 101 70 121 57 133 Q51 149 34 146 Q22 144 16 131 Z",
      "M23 124 C26 120 33 113 39 116 C45 118 49 126 46 132 C43 137 38 133 33 133 C28 133 19 134 23 124 Z"
    ],
    "torso": [
      "M113 116C110 144 88 160 95 194C101 224 128 236 157 254Q184 276 234 258C242 205 201 174 198 131L196 108Z",
      "M96.5 192Q118 219 167 226L205 245L177 263C143 243 101 224 96.5 192"
    ],
    "near-hind-leg": [
      "M181 233C184 202 225 191 241 222Q254 247 238 264Q247 282 222 283L184 283C159 282 157 264 176 259",
      "M231 223Q252 251 221 265L233 273Q213 265 191 266Q232 257 231 223",
      "M188 282Q186 276 191 272M199 282Q196 276 202 272"
    ],
    "blaze": [
      "M111 144Q114 172 118 181L123 178Q126 195 140 210L149 185L155 188L170 148Z"
    ],
    "near-foreleg": [
      "M151 200C145 214 150 234 152 250L151 266C135 272 134 290 150 290Q158 294 164 291Q184 294 182 279L181 261Q183 234 188 221Q193 209 189 201",
      "M149.6 214Q170 216 183 239Q192 213 187.6 200L154 195Z",
      "M151 290Q149 283 154 279M164 291Q162 284 168 280"
    ],
    "collar": [
      "M103 140 Q144 164 190 134 L195 147 Q196 150 193 152 C174 170 120 181 99 161 Q96 160 98 155 Z",
      "M104 156Q114 162 125 163"
    ],
    "tag": [
      "M-3.6-2.5V1C-3.6 6 3.6 6 3.6 1V-2.5"
    ],
    "head": [
      "M77 91C77 61 101 39 140 39C180 39 209 57 210 93C211 128 182 149 139 153C103 156 77 133 77 91Z",
      "M81.7 111Q127 157 207 104C201 132 174 148 139 151.3Q93 153 83 112",
      "M98 60Q117 40 157 47Q121 48 98 60"
    ],
    "far-ear": [
      "M105 60C94 43 76 48 63 62Q58 70 65 92C73 113 82 110 89 93Z",
      "M65 79Q66 55 89 55Q73 60 72 88Z"
    ],
    "near-ear": [
      "M178 56C195 40 225 56 239 74C247 85 227 105 215 111C198 118 210 77 178 56Z",
      "M190 55Q212 50 236 80Q213 66 213 91Q205 65 190 55"
    ],
    "eyes": [
      "M90 69 Q95 58 108 59 C114 59 114 65 108 65 Q98 64 90 69 M151 63 C157 55 172 59 179 70 Q169 64 156 68 Q148 68 151 63"
    ],
    "far-eye": [
      "M-13.8 1C-13.8-20.8 13.8-20.8 13.8 1C13.8 21-13.8 21-13.8 1Z",
      "M-11 0C-11-15.6 11-15.6 11 0C11 18-11 18-11 0Z",
      "M-9.45-1C-9.45-15.8 9.45-15.8 9.45-1C9.45 13.2-9.45 13.2-9.45-1Z",
      "M-13.8 1C-13.8-20.8 13.8-20.8 13.8 1"
    ],
    "near-eye": [
      "M-13.8 1C-13.8-20.8 13.8-20.8 13.8 1C13.8 21-13.8 21-13.8 1Z",
      "M-11 0C-11-15.6 11-15.6 11 0C11 18-11 18-11 0Z",
      "M-9.45-1C-9.45-15.8 9.45-15.8 9.45-1C9.45 13.2-9.45 13.2-9.45-1Z",
      "M-13.8 1C-13.8-20.8 13.8-20.8 13.8 1"
    ],
    "jaw": [
      "M102 120 Q107 155 128 155 Q153 155 158 120 Z"
    ],
    "tongue": [
      "M113 139 Q120 133 127 137 Q134 133 142 139 C145 167 111 167 113 139 Z",
      "M127 137V145"
    ],
    "muzzle": [
      "M-33 9Q-25-1-17-11C-9-20 9-20 17-11L33 9C26 24 14 26 0 19C-14 26-26 24-33 9Z",
      "M0 7V20",
      "M-18-5C-18-14 18-14 18-5C18 2 6 10 0 10C-6 10-18 2-18-5Z",
      "M-12-5Q-9-11 6-7Q8-5 5-5Q-4-6-10-3Q-13-2-12-5"
    ]
  },
  {
    "dog": [],
    "tail": [
      "M213 251 C238 264 267 267 286 256 C296 250 303 258 296 266 C282 280 248 280 214 270 Z",
      "M285 260 Q296 252 296 261 Q296 264 289 268 Q288 263 282 262 Z"
    ],
    "far-hind-leg": [
      "M148 223 Q190 205 212 256 Q214 272 193 272 L141 269 Q127 267 131 252 Z",
      "M139 267 Q137 262 142 259"
    ],
    "far-foreleg": [
      "M126 186 C100 180 74 189 54 198 C25 194 15 208 21 218 Q24 225 34 224 Q42 228 51 225 Q64 228 80 221 L139 212 Z",
      "M34 224 Q31 217 37 212 M51 225 Q48 217 54 213"
    ],
    "torso": [
      "M106 187 C138 176 161 176 187 179 C235 182 265 210 260 251 Q257 277 225 280 L133 280 Q96 272 91 243 Z",
      "M117 237 Q165 264 247 248 L232 276 L136 278 Z"
    ],
    "near-hind-leg": [
      "M181 245 C175 215 207 195 234 216 C248 227 252 249 239 261 Q244 279 226 280 L168 280 C148 277 160 259 178 262",
      "M238 231 Q248 252 226 264 L232 272 Q205 262 182 269 Q236 258 238 231",
      "M181 280 Q179 273 185 270"
    ],
    "blaze": [
      "M107 227 Q115 257 141 272 L154 239 Z"
    ],
    "near-foreleg": [
      "M157 193 C156 215 128 219 109 220 L84 220 C65 220 57 244 72 249 Q79 253 88 251 Q95 255 106 251 L145 248 C172 247 190 222 182 197",
      "M121 220 Q151 219 157 191 L181 193 Q161 202 157 224 Q144 228 121 220 Z",
      "M88 251 Q84 242 91 237 M106 251 Q102 243 109 239"
    ],
    "collar": [
      "M134 175 C153 205 157 228 144 249 Q156 253 177 240 Q190 218 170 183 Z",
      "M172 220 Q171 233 162 238"
    ],
    "tag": [
      "M-3.6-2.5V1C-3.6 6 3.6 6 3.6 1V-2.5"
    ],
    "head": [
      "M77 91C77 61 101 39 140 39C180 39 209 57 210 93C211 128 182 149 139 153C103 156 77 133 77 91Z",
      "M81.7 111Q127 157 207 104C201 132 174 148 139 151.3Q93 153 83 112",
      "M98 60Q117 40 157 47Q121 48 98 60"
    ],
    "far-ear": [
      "M104 58 C92 53 79 57 71 70 C61 88 63 107 52 119 C46 128 61 134 74 127 Q90 119 96 91 Z",
      "M66 106 Q73 60 93 62 Q79 72 75 100 Z"
    ],
    "near-ear": [
      "M178 56 C203 48 220 66 226 82 C232 96 239 99 249 102 C258 106 249 116 235 116 C199 118 203 77 178 56 Z",
      "M190 58 Q211 55 223 87 Q209 76 209 92 Q202 68 190 58"
    ],
    "eyes": [
      "M90 75 Q97 65 110 68 Q114 70 111 74 Q100 71 90 75 M151 71 Q166 66 178 79 Q165 73 154 76 Q149 76 151 71"
    ],
    "far-eye": [
      "M-14 0 C-8 10 6 11 14 0"
    ],
    "near-eye": [
      "M-14 0 C-8 10 6 11 14 0"
    ],
    "jaw": [
      "M104 118 Q127 140 154 119 Z"
    ],
    "tongue": [
      "M114 138Q121 133 127 136Q133 133 140 138C143 160 113 160 114 138Z",
      "M127 136V143"
    ],
    "muzzle": [
      "M-33 9Q-25-1-17-11C-9-20 9-20 17-11L33 9C26 24 14 26 0 19C-14 26-26 24-33 9Z",
      "M0 7 V15 M-26 9 C-17 18 16 18 26 9",
      "M-18-5C-18-14 18-14 18-5C18 2 6 10 0 10C-6 10-18 2-18-5Z",
      "M-12-5Q-9-11 6-7Q8-5 5-5Q-4-6-10-3Q-13-2-12-5"
    ]
  }
];
