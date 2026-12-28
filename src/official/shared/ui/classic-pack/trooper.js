// Trooper — Excuse me? / Still listening. All joints in 320-unit stage space.
const duration = 14;
const seat = [
  "M211 247C255 267 285 249 289 214C290 205 298 206 298 215C299 263 257 286 210 263Z",
  "M282 228Q292 224 304 230V198H282Z",
  "M171 221Q158 238 166 259Q148 264 151 278Q153 282 165 280L208 274L201 224Z",
  "M104 181Q95 204 102 227L97 262L122 269L136 214L135 185Z",
  "M97 261C75 268 78 286 94 285Q100 289 109 286Q127 289 123 263Q117 265 112 261Q106 265 97 261Z",
  "M94 285Q92 278 98 273M109 286Q106 279 112 274",
  "M110 130C110 153 88 182 104 212C114 231 136 237 159 248Q196 266 229 252C233 208 198 176 188 152L181 121Z",
  "M91 137V246H147C132 206 155 193 153 166L149 146Z",
  "M173 229C180 194 224 194 235 229Q241 249 228 263Q235 282 212 283H180L169 264L171 248",
  "M184 258Q224 255 227 224Q238 251 216 264L224 273Q212 264 178 268Z",
  "M184 260Q164 260 164 278Q166 287 199 283Q199 266 184 260Z",
  "M185 284Q182 278 188 274",
  "M145 200Q147 188 161 184L166 208Z",
  "M145 196C138 215 148 242 145 270L176 275C172 249 186 217 179 199",
  "M143 266C122 272 122 292 140 290Q147 295 156 291Q179 294 173 267Q165 271 158 266Q152 270 143 266Z",
  "M140 290Q137 282 144 278M156 291Q153 284 159 279"
];
const offer = [
  "M211 247C252 263 284 241 284 204C284 196 293 195 294 204C300 257 255 282 210 263Z",
  "M277 220Q289 216 301 221V190H277Z",
  "M128 223Q117 242 128 259C104 263 105 284 126 282L196 278L201 224Z",
  "M128 259Q109 261 109 274Q110 285 140 282Q141 269 128 259Z",
  "M120 281Q118 275 123 271",
  "M131 172Q107 174 99 205C86 197 76 200 70 207L90 226Q107 245 120 239Q137 234 147 193Z",
  "M99 254C83 259 82 277 94 278Q100 287 109 282Q120 284 121 274Q116 272 116 266Q109 266 108 260Z",
  "M94 278Q93 272 100 268M109 282Q105 278 112 273",
  "M95 124C94 151 78 176 95 209C110 241 137 248 165 255Q201 265 229 252C233 208 191 171 178 144L167 116Z",
  "M78 135V251H156C137 217 151 185 145 156L136 141Z"
];
const sleep = [
  "M208 248C250 249 258 292 219 305Q187 315 144 312C133 311 133 303 145 302C194 300 226 289 223 268Q222 262 208 260Z",
  "M163 294Q167 308 161 318H127V294Z",
  "M172 208Q135 227 145 266L221 268L217 215Z",
  "M117 173C89 190 85 203 108 213Q142 229 181 241L187 216L134 183L142 174Z",
  "M111 252Q129 246 142 255C155 264 148 276 139 275Q134 280 124 277L108 274Q113 266 111 252Z",
  "M139 276Q141 269 134 264M125 278Q127 271 121 266",
  "M99 175C128 161 205 160 242 185C281 212 272 259 231 268L175 269L137 259L99 224Z",
  "M85 185V242L144 245L160 185Z",
  "M153 239C169 201 221 201 237 226C253 253 232 275 201 275H154L140 271",
  "M165 250Q217 266 237 237Q234 273 176 267Z",
  "M184 260Q164 260 164 278Q166 287 199 283Q199 266 184 260Z",
  "M185 284Q182 278 188 274",
  "M126 217Q129 180 168 177L174 207Z",
  "M135 195Q121 211 101 217L66 233L73 261C117 231 182 237 174 192",
  "M160 261C143 261 121 274 134 285Q138 294 150 291Q158 295 171 287Q174 274 160 261Z",
  "M134 285Q132 278 140 275M150 291Q146 282 155 277"
];
const clamp = x => Math.min(1,Math.max(0,x));
function ease(t,a,b) {
  const x=clamp((t-a)/(b-a));
  return x*x*(3-2*x);
}
const mix=(a,b,x)=>a+(b-a)*x;
const fmt=x=>+x.toFixed(5);
const move=(x,y)=>'translate('+fmt(x)+' '+fmt(y)+')';
const turn=(a,x,y)=>'rotate('+fmt(a)+' '+x+' '+y+')';
const about=(x,y,sx,sy)=>move(x,y)+' scale('+fmt(sx)+' '+fmt(sy)+') '+move(-x,-y);
const num=/-?(?:\d+\.?\d*|\.\d+)/g;
function blend(a,b,u) {
  if(u===0)return a;
  if(u===1)return b;
  const values=b.match(num); let j=0;
  return a.replace(num,n=>fmt(mix(+n,+values[j++],u)));
}
// Corresponding spans share anchors (shoulder, elbow, wrist, heel).
// Convert straight and quadratic spans to equivalent cubics before posing.
function spans(d,x=0,y=0) {
  let a=0,b=0;
  return d.replace(/([MLQCHVZ])([^MLQCHVZ]*)/g,(_,op,str)=>{
    if(op==='Z')return op;
    let v=(str.match(num)||[]).map(Number);
    if(op==='H')v=[v[0],b];
    if(op==='V')v=[a,v[0]];
    const [h,k]=v.slice(-2);
    if(op==='Q')v=[mix(a,v[0],2/3),mix(b,v[1],2/3),mix(h,v[0],2/3),mix(k,v[1],2/3),h,k];
    else if(v.length===2 && op!=='M')v=[mix(a,h,1/3),mix(b,k,1/3),mix(a,h,2/3),mix(b,k,2/3),h,k];
    a=h;b=k;
    return (op==='M'?'M':'C')+v.map((n,i)=>fmt(n+(i%2?y:x))).join(' ');
  });
}
function between(a,b,u) {
  if(!u)return a;
  if(u===1)return b;
  const A=spans(a),B=spans(b);
  if(A.replace(num,'')!==B.replace(num,''))throw Error('Unpaired anchors '+a+' / '+b);
  return blend(A,B,u);
}
function route(u,...keys) {
  for(let i=2;i<keys.length;i+=2)if(u<=keys[i])
    return between(keys[i-1],keys[i+1],clamp((u-keys[i-2])/(keys[i]-keys[i-2])));
  return keys.at(-1);
}
const braced='M104 181Q95 204 102 227L97 262L122 269L136 214L135 185Z';
function asking(d,b,reach,tap) {
  // The tucked foot peeks out only as the weight moves onto the near leg.
  const folded='M171 221Q158 238 166 259Q148 264 151 278Q153 282 165 280L208 274L201 224Z';
  d[2]=between(folded,offer[2].replace('L196','L126 282L196'),b);
  d[6]=between(seat[6],offer[8],b);
  d[7]=between(seat[7],offer[9],b);
  const lift=reach;
  d[3]=route(lift,0,braced,
    .38,'M104 176Q91 190 92 222Q82 232 73 247L90 257Q112 241 121 223L133 183Z',
    .73,'M110 166Q87 176 84 209Q71 207 54 217L68 234Q95 246 111 224L130 182Z',
    1,spans(offer[5],-21,-9));
  d[4]=between(seat[4],offer[6],lift);
  d[5]=between(seat[5],offer[7],lift);
  // Small wrist arcs, keeping the elbow anchored to the chest.
  const fore=turn(tap,95,220);
  return [fore,move(-48*lift-12*Math.sin(Math.PI*lift),-57*lift+5*Math.sin(Math.PI*lift))];
}
// Explicit breakdown drawings for the bow, the tucked elbows and hip roll.
function fold(d,ch,hip,step,cross) {
  d[6]=route(ch,0,seat[6].replace('Q196','L159 248Q196'),
    .32,'M98 147C92 168 83 199 102 223Q119 242 150 253L171 268Q208 264 233 251C235 205 196 166 176 148Q159 134 145 137Z',
    .68,'M93 170C82 202 90 220 105 239Q119 250 143 257L175 275Q205 268 234 259C256 219 225 173 189 162Q142 149 93 170Z',
    1,'M99 175L99 224L137 259L175 269L231 268C272 259 281 212 242 185C205 160 128 161 99 175Z');
  if(ch===1)d[6]=sleep[6];
  d[7]=between(seat[7],sleep[7].replace('L160 185','L160 185L160 185'),ch);
  d[2]=between(seat[2],spans(sleep[2].replace('L221','L145 266L145 266L221'),27,0),hip);
  d[8]=between(blend(seat[8],seat[8].replace("L171 248","L180 269"),ease(cross,0,.115)),spans(sleep[8].replace('H154L140 271','L201 275H154L140 271L140 271'),28,-4),hip);
  d[9]=between(seat[9],spans(sleep[9].replace('176 267Z','176 267L176 267L176 267Z'),28,-4),hip);
  d[12]=between(seat[12],spans(sleep[12],8,28),ch);
  // The far foot folds under first, then the near paw passes over it.
  d[3]=route(step,0,braced,
    .38,'M111 184C91 204 84 226 94 241Q100 250 112 256L127 248L128 219L136 202Z',
    .68,'M109 191C86 210 68 235 89 249Q102 257 127 271L139 252L120 227L133 207Z',
    .9,'M106 202C74 222 43 244 78 260Q101 269 136 284L145 263L116 226L126 212Z',
    1,'M103 210C66 231 42 250 65 260Q99 276 138 288L144 263L106 219L108 214Z');
  const pad='M111 252Q113 266 108 274L124 277Q134 280 139 275C148 276 155 264 142 255Q129 246 111 252Z';
  d[4]=between(seat[4],pad,step);
  d[5]=between(seat[5],'M125 278Q127 271 121 266M139 276Q141 269 134 264',step);
  if(ch>.83)d[3]=between(d[3],spans(sleep[3],-43,47),ease(ch,.83,1));
  if(step===1){d[4]=sleep[4];d[5]=sleep[5]}
  d[13]=route(cross,0,seat[13].replace('L176','L145 270L176'),
    .32,'M139 201Q137 223 135 236L123 251L144 258Q183 239 180 204',
    .66,'M135 215Q126 227 113 230L91 242L103 264Q183 259 181 212',
    1,spans(sleep[13],8,28));
  d[14]=between(seat[14],sleep[14].replace('Q174 274 160 261','Q172.5 280.5 169.75 274Q167 267.5 160 261'),cross);
  d[15]=between(seat[15],sleep[15],cross);
  return [move(21*step,13*step-13*Math.sin(Math.PI*step)),move(2-88*cross,-24*Math.sin(Math.PI*cross)),move(10*hip,-12*hip)];
}

// The tip trails the base round the rump, staying on the ground at the end.
function curl(d,c) {
  // Split the seated contour exactly at the midway point.
  function split(s) {
    return s.replace(/C([^C]+)/g,(whole,list,at)=>{
      if(at!==s.indexOf('C') && !whole.endsWith('Z'))return whole;
      const p=s.slice(0,at).match(num).slice(-2).map(Number).concat(list.match(num).map(Number));
      const avg=q=>q.slice(2).map((n,i)=>(q[i]+n)/2);
      const q=avg(p),r=avg(q),m=avg(r);
      return 'C'+[...q.slice(0,2),...r.slice(0,2),...m].join(' ')+'C'+[...r.slice(-2),...q.slice(-2),...p.slice(-2)].join(' ')+(whole.endsWith('Z')?'Z':'');
    });
  }
  d[0]=route(c,0,split(d[0]),
   .32,'M223 242C250 255 268 253 281 246Q293 240 298 229C301 222 311 226 307 235Q299 255 282 262Q258 275 222 259Z',
   .46,'M230 236C250 243 267 242 283 241Q294 240 306 243C315 245 314 254 305 254Q292 253 282 257Q259 265 226 253Z',
   .57,'M235 225C259 221 281 227 292 236Q307 248 306 265C305 274 296 275 294 265Q290 249 271 247Q249 247 233 246Z',
   .71,'M245 221C276 218 303 233 298 260Q294 281 265 283C255 284 254 275 262 273Q285 265 276 251Q267 239 243 238Z',
   1,spans(sleep[0],45,-27));
  d[1]=route(c,0,spans(d[1]),
    .32,'M288 235Q296 235 308 247L318 222L294 215Z',
    .46,'M295 235Q291 244 293 260L319 260L319 233Z',
    .57,'M310 253Q302 256 286 254L287 281L317 280Z',
    .71,'M280 291Q278 276 270 264L248 271L245 295Z',
    1,'M206 291Q212 281 208 267L172 267L172 291Z');
  if(c===1)d[1]=spans(sleep[1],45,-27);
}

export const NECK=[140,140];
export const LIPS=[130,135];

export function channels(t) {
  t=((t%duration)+duration)%duration;
  const ramp=(a,b)=>ease(t,a,b);
  const stay=(a,b,c,d)=>ramp(a,b)-ramp(c,d);
  const beat=(a,b,c)=>stay(a,b,b,c);
  const beg=stay(1.41,1.97,4.27,4.91);
  const lean=stay(1.30,1.89,4.40,4.98);
  const look=stay(1.20,1.42,1.7,2)+beat(2.32,2.68,3.1)+beat(3.26,3.53,3.94);
  const reach=.38*stay(1.42,1.62,4.61,4.87)+.62*stay(1.71,2,4.22,4.67);
  const tap=beat(2.32,2.56,2.83)+.85*beat(3.09,3.38,3.61);
  const step=stay(6.31,7.20,12.28,13.02);
  const cross=stay(6.62,7.54,11.99,12.87);
  const chest=stay(6.44,7.67,11.87,13.08);
  const hip=stay(6.88,7.82,11.78,12.72);
  const low=stay(6.58,7.74,11.72,13.06);
  const coil=stay(6.86,7.98,11.84,12.98);
  const check=beat(7.39,7.65,7.99);
  const rest=stay(8,8.18,11.22,11.5);
  const dream=beat(9.63,9.73,9.87)+.5*beat(9.88,9.95,10.09);
  const breath=rest*Math.sin((t-8)*Math.PI*2/3.5);
  const sitBreath=beat(0,.6,1.21)+beat(5.04,5.32,5.77)+beat(13.25,13.57,14);
  const sigh=beat(5.21,5.76,6.17);
  const anticipate=beat(6.15,6.38,6.69);
  const search=beat(11.49,11.78,12.22);
  const settle=beat(13,13.10,13.2);
  const close=stay(7.04,7.35,11.53,11.82);
  const tailLift=stay(1.5,1.99,4.46,5);
  const filmSweep=stay(.02,.18,1.01,1.2)*Math.sin(t*8)
    +stay(2.01,2.26,3.99,4.19)*Math.sin((t-2)*8.7)
    +stay(13.21,13.36,13.85,14)*Math.sin((t-13.2)*8);
  const nod=beat(1.18,1.33,1.55)+beat(4.71,4.86,5);
  const heave=beat(6.52,7.09,7.79)+beat(11.8,12.46,13.15);
  const lag=beat(1.42,1.7,1.99)-beat(4.42,4.7,5)+beat(6.74,7.24,7.74)-beat(12,12.64,13.16);
  const ear=6*lag-4*nod+3*beat(.64,.72,.91)+3*tap-5*search+3*settle;
  const blink=stay(.58,.65,.69,.79)+stay(4.78,4.86,4.9,4.99)+stay(5.48,5.66,5.82,6.08)+stay(12.85,12.92,12.94,13.05);
  const alert=stay(1.23,1.66,4.43,4.94);
  const squint=stay(7.36,7.58,7.72,7.96);
  const smile=1-stay(6.57,7.17,11.98,12.88);
  return {beg,lean,look,reach,tap,step,cross,chest,hip,low,coil,check,rest,dream,breath,sitBreath,sigh,anticipate,search,settle,close,tailLift,filmSweep,nod,heave,lag,ear,blink,alert,squint,smile,
    beating:0,sweep:0,raise:0,mouth:0,glad:0,lookX:0,lookY:0,tilt:0,lift:0,wag:0,lid:0,treat:0};
}

function pose({lean,low,heave,anticipate,search,sitBreath,sigh,check,nod,tap,settle,breath,look,tilt,lift}) {
  const hx=-18*lean-35*low-12*heave+4*anticipate-3*search;
  const hy=-4*lean+99*low-2*sitBreath+7*sigh-4*anticipate-3*check-8*search+2*nod-2*tap-2*settle-.9*breath;
  const ha=9-13*lean-14*low-4*look+4*sigh-3*heave+4*check+6*search+tap*2;
  return [fmt(hx),fmt(hy+lift),fmt(ha+tilt)];
}

export function headPlace(c) {
  const [x,y,a]=pose(c), r=a*Math.PI/180, u=Math.cos(r), v=Math.sin(r);
  const [i,j]=NECK;
  return [u,v,-v,u,x+i-i*u+j*v,y+j-i*v-j*u];
}

// Add the lean relative to the seated contour, preserving the elbow
// and the extra span that rounds the chest during the bow.
function offset(path,base,target,k) {
  const a=spans(base).match(num), b=spans(target).match(num);
  let j=0;
  return spans(path).replace(num,n=>{const i=j++;return fmt(+n+k*(b[i]-a[i]));});
}

const drawing=[...seat,"M107 142Q143 161 183 136Q190 143 191 153Q152 179 103 160Q102 150 107 142Z","M127 174Q127 169 132 168","M106 54C93 38 69 53 62 73Q58 86 72 101Q78 108 85 93L106 54Z","M65 83Q64 60 88 54Q70 64 65 83","M77 93C77 58 101 37 139 37C183 37 209 59 206 96C204 132 179 152 139 154C96 156 77 128 77 93Z","M78 118Q153 166 212 92L212 160H78Z","M98 58Q115 38 154 44Q123 46 98 58","M174 51C191 39 220 56 226 74Q229 86 212 102C201 112 200 96 196 84Q189 64 174 51Z","M183 52Q202 47 220 75Q198 57 198 80Q194 65 183 52Z","M-13.8 1C-13.8-20.8 13.8-20.8 13.8 1C13.8 21-13.8 21-13.8 1Z","M-11 0C-11-15.6 11-15.6 11 0C11 18-11 18-11 0Z","M-9.45-1C-9.45-15.8 9.45-15.8 9.45-1C9.45 13.2-9.45 13.2-9.45-1Z","M-6.35 -4.7a3.65 3.65 0 1 0 7.3 0a3.65 3.65 0 1 0 -7.3 0Z","M-13.8 1C-13.8-20.8 13.8-20.8 13.8 1","M-13.8 1C-13.8-20.8 13.8-20.8 13.8 1C13.8 21-13.8 21-13.8 1Z","M-11 0C-11-15.6 11-15.6 11 0C11 18-11 18-11 0Z","M-9.45-1C-9.45-15.8 9.45-15.8 9.45-1C9.45 13.2-9.45 13.2-9.45-1Z","M-7.55 -4.7a3.65 3.65 0 1 0 7.3 0a3.65 3.65 0 1 0 -7.3 0Z","M-13.8 1C-13.8-20.8 13.8-20.8 13.8 1","M89 70Q97 57 109 54C117 52 120 58 113 61Q100 63 89 70M150 53C154 48 174 57 180 69Q167 61 154 60Q147 59 150 53","M121 105Q130 94 131 77Q138 89 137 104Z","M107 122Q113 151 130 150Q148 150 154 122Z","M118 141Q121 137 130 139Q138 136 142 141C140 154 120 154 118 141Z","M130 139V144","M-32 6C-29 -5 -17 -14 -3 -14C15 -15 31 -4 33 6C35 17 17 27 0 18C-18 27 -37 17 -32 6Z","M0 6V18","M-16 -5C-16 -14 16 -14 16 -5C16 2 6 9 0 9S-16 2 -16 -5Z","M-11 -4Q-8 -10 5 -7Q7 -5 4 -5Q-2 -6 -9 -3Q-12 -2 -11 -4","M17 6a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0 -3.4 0M12 11a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0"];

// Pose in a frame aligned with the tail's chord. The approved curl
// faces up by about 26 degrees, the extended tail down by 11.
// Unwind that difference before changing the bend, so a handoff
// to the opposite side travels round the body without collapsing.
function beatTail(d,weight,sweep,raise) {
  const rad=Math.PI/180;
  const rotate=(x,y,a)=>[x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a)];
  // sweep=1 is the shared contact pose for the two strokes.
  const side=(1-sweep)/2;
  const lag=4*raise*(1-raise)*(1-side);
  const base=198-1.6*lag;
  const x=mix(210.5,base-42*side,weight);
  const y=mix(255,255-17*side,weight);
  const angle=(-37+weight*(37-180*side-24*Math.sin(Math.PI*side)-(70.65*raise-4*lag)*(1-side)))*rad;
  // The base starts the lift. The trailing section catches up by
  // the top of the stroke. Each paired point moves across both edges.
  function point(a,b,h){
    const [u,v]=rotate(a-base,b-255,-lag*h*rad);
    return [base+u,255+v];
  }
  const edge=[[base+5,248],point(237,268,24),point(270,270,9),[307,271],
    [314,271],[314,280],[307,280],point(270,282,9),point(230,282,24),[base-5,262]];
  const tip=[point(288,264,3),point(283,275,3),point(287,288,3),[319,288],[319,263]];
  function pose(path,target) {
    const src=path.match(num).map(Number);
    const points=target.map(([a,b],i)=>{
      const [u,v]=rotate(src[2*i]-210.5,src[2*i+1]-255,37*rad);
      const [p,q]=rotate(mix(u,a-base,weight),mix(v,b-255,weight),angle);
      return fmt(x+p)+' '+fmt(y+q);
    });
    return points;
  }
  const p=pose(d[0],edge);
  const q=pose(d[1].replace(/V([\d.]+)H([\d.]+)Z/,(_,a,b)=>'L'+d[1].match(num)[4]+' '+a+'L'+b+' '+a+'Z'),tip);
  d[0]='M'+p[0]+'C'+p.slice(1,4).join(' ')+'C'+p.slice(4,7).join(' ')+'C'+p.slice(7).join(' ')+'Z';
  d[1]='M'+q[0]+'Q'+q[1]+' '+q[2]+'L'+q[3]+'L'+q[4]+'Z';
}

export function figure(c) {
  const {beg,lean,look,reach,tap,step,cross,chest,hip,low,coil,check,rest,dream,breath,sitBreath,sigh,anticipate,search,settle,close,tailLift,filmSweep,nod,heave,lag,ear,blink,alert,squint,smile,
    mouth,glad,lookX,lookY,tilt,lift,wag,lid,treat}=c;
  const d=drawing.slice();
  // Both actions use the same wrist. Pass through the planted position
  // on the way from a polite tap to the tucked foreleg.
  let arm=turn(14*tap,95,220),pad,nearPad=move(2,0),backPad=move(0,0);
  if(step||cross||chest||hip) {
    [pad,nearPad,backPad]=fold(d,chest,hip,Math.max(0,step-reach),cross);
    if(beg) {
      d[2]=offset(d[2],seat[2],offer[2].replace('L196','L126 282L196'),beg);
      d[6]=offset(d[6],seat[6].replace('Q196','L159 248Q196'),offer[8].replace('Q201','L165 255Q201'),beg);
      d[7]=offset(d[7],seat[7],offer[9],beg);
    }
    if(reach>step) {
      const raised=[];
      [arm,pad]=asking(raised,beg,reach-step,14*tap);
      for(const i of [3,4,5])d[i]=raised[i];
    }
  } else [arm,pad]=asking(d,beg,reach,14*tap);
  d[0]=blend(seat[0],offer[0],tailLift);
  d[1]=blend(seat[1],offer[1],tailLift);
  // Project a lateral sweep into the drawing. Move both sides of each
  // cross-section together; the end travels farther than the root.
  if(filmSweep) {
    const shift=(i,offsets)=>{
      let j=0;
      d[i]=d[i].replace(num,n=>{
        const k=j++;
        return k%2?n:fmt(+n+filmSweep*offsets[k/2]);
      });
    };
    shift(0,[0,2,8,11,11,11,11,11,2,0]);
    shift(1,[11,11,11,11,11]);
  }
  const weight=(c.beating??0)*(1-ease(Math.max(chest,hip,coil,step),0,.35));
  if(weight)beatTail(d,weight,c.sweep??0,c.raise??0);
  if(coil)curl(d,coil*(1-weight)**4);
  const rootX=216+45*coil,rootY=254-27*coil;
  const liveWag=wag*(1-weight);
  const tail=turn(13*liveWag,rootX,rootY)+' '+about(rootX,rootY,1-.075*Math.abs(liveWag),1);
  const [hx,hy,ha]=pose(c);
  const head=move(hx,hy)+' '+turn(ha,...NECK);
  const follow=1-.73*chest;
  // Let the top of the bib and the nape travel with the band.
  // Ease the displacement out before the shoulder and preserve the back.
  if((lift||tilt)&&chest<1) {
    const pivot=143-12*beg-12*heave+7*chest;
    const angle=.56*tilt*Math.PI/180;
    for(const i of [6,7]){
      let x;
      d[i]=spans(d[i]).replace(num,n=>{
        if(x===undefined){x=+n;return n;}
        const weight=(1-ease(+n,145+40*chest,196+40*chest))*(1-ease(x,184,220))*(1-chest);
        const y=+n+weight*(.75*lift+(x-pivot)*Math.sin(angle));
        x=undefined;
        return fmt(y);
      });
    }
  }
  const collar=move(-12*beg+7*chest-12*heave,-2*beg+64*chest-1.3*sitBreath+3*sigh-breath+.78*lift*follow)+' '+turn(-4*beg-29*chest+.64*tilt*follow,143,155);
  // Lying down, the band keeps going round his neck and tucks in behind his ear.
  d[16]=blend(d[16],"M107 142Q160 162 186 120Q194 116 199 127Q177 186 103 160Q102 150 107 142Z",chest);
  d[16]=blend(d[16],"M103 138Q143 161 183 136Q190 143 191 153Q152 179 100 161Q99 149 103 138Z",heave);
  const tag=turn(-13*lag+5*tap+4*sigh-.32*tilt*follow,133,166);
  const chestMotion=about(163,255,1+.009*breath,1+.026*breath+.016*sitBreath-.019*sigh);
  const happyLid=blend('M-13 1Q-1 12 13 1','M-13 4Q-1 -13 13 4',glad);
  const glint=move(2*(c.glint??0),3*(c.glint??0));
  const eyes=[0,1].map(i=>{
    const open=clamp(1-blink-close+(i?.74*squint+.32*search:0))*(1-lid)*(1-glad);
    const crease=blend('M-13 1C-5 8.333 3.667 8.333 13 1','M-13 4C-5 -7.333 3.667 -7.333 13 4',glad);
    const show=open>.08;
    return {visible:+show,shut:+!show,
      opening:blend(crease+blend('C3.667 8.333 -5 8.333 -13 1Z','C3.667 -7.333 -5 -7.333 -13 4Z',glad),d[25],open),
      lid:blend(crease,d[29],open),
      gaze:move(5*lookX-.7*look+(i?-.5:.5)*search,4*lookY-1.35*look+1.6*sigh+1.7*heave),
      size:i?1.03+.05*alert:.95+.06*alert};
  });
  d[22]=blend(d[22],'M108 50Q125 38 154 44Q129 45 108 50',alert);
  d[28]=blend(d[28],'M-6.7 -4.7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0Z',alert);
  d[33]=blend(d[33],'M-7.9 -4.7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0Z',alert);
  const raised=blend(d[35],'M89 67Q96 54 110 51C117 50 119 57 112 58Q99 59 89 67M150 51C156 46 174 54 180 66Q167 57 154 58Q147 57 150 51',alert);
  // Independent arcs so a single brow can move without waking the muzzle.
  const brow=between(raised,'M91 74Q100 63 111 67Q117 72 109 72Q100 70 91 74M150 65Q159 55 178 70Q164 64 155 69Q149 70 150 65',close);
  const [left,right]=brow.slice(1).split('M');
  let index=0;
  const plain='M'+left+'M'+right.replace(num,n=>index++%2?fmt(+n-3*dream-2*squint):n);

  const eyebrows=between(plain,'M90 66Q98 51 110 55Q116 58 110 61Q100 59 90 66M151 56Q166 48 179 65Q166 57 156 61Q150 62 151 56',glad);
  // The lips lift off the lower jaw. A soft, off-centre tongue
  // rolls over the chin when he beams.
  const wide=mouth+glad*(1-mouth);
  const opening=mix(smile*(1+.12*look+.08*sigh),1,wide);
  const jaw=about(130,126,1,Math.max(.01,opening));
  d[37]=blend(d[37],blend('M105 117Q110 166 130 165Q151 166 155 117Z',
    'M102 117Q105 160 130 159Q155 160 158 117Z',glad),wide);
  d[38]=blend(d[38],blend('M115 151Q119 144 130 147Q141 144 145 151C143 167 118 167 115 151Z',
    'M118 144Q122 137 134 141Q143 136 148 143C148 173 121 171 118 144Z',glad),wide);
  d[39]=blend(d[39],blend('M130 147V153','M134 141V148',glad),wide);
  d[40]=blend(d[40],'M-32 4C-29 -5 -17 -14 -3 -14C15 -15 31 -4 33 4C35 15 18 21 0 16C-18 21 -37 15 -32 4Z',glad);
  d[41]=blend(d[41],'M0 6V16',glad);
  return `<g stroke-linecap="round" stroke-linejoin="round">
<ellipse id="trooper-contact" cx="${172-11*hip}" cy="282" rx="${102+30*hip}" ry="11" fill="#48293a23"/>
<g id="trooper-dog" fill="#cb8043" stroke="#321c1d" stroke-width="3.7">
<g id="trooper-tail" transform="${tail}" data-pivot="216 254">
<defs><path id="trooper-whip" d="${d[0]}"/><clipPath id="trooper-tip"><use href="#trooper-whip"/></clipPath></defs>
<use href="#trooper-whip"/>
<path d="${d[1]}" clip-path="url(#trooper-tip)" fill="#fff6e4" stroke="none"/>
<use href="#trooper-whip" fill="none"/>
</g>
<g id="trooper-far-hind-leg" fill="#90482d" data-pivot="183 236">
<path d="${d[2]}"/>
<g transform="${move(43*(1-beg)+26*hip,-17*hip)}" opacity="${+(beg>0)}">
<path fill="#fff6e4" stroke-width="3.3" d="${offer[3]}"/>
<path fill="none" stroke-width="2.4" d="${offer[4]}"/></g>
</g>
<g id="trooper-far-foreleg" transform="${arm}" data-pivot="118 189">
<path fill="#90482d" d="${d[3]}"/>
<g id="trooper-far-paw" transform="${pad}" data-pivot="111 262">
<path fill="#fff6e4" d="${d[4]}"/>
<path fill="none" stroke-width="2.5" d="${d[5]}"/></g></g>
<g id="trooper-torso" transform="${chestMotion}">
<defs><path id="trooper-chest" d="${d[6]}"/><clipPath id="trooper-bib-edge"><use href="#trooper-chest"/></clipPath></defs>
<use href="#trooper-chest" stroke="none"/>
<path fill="#fff6e4" stroke="none" clip-path="url(#trooper-bib-edge)" d="${d[7]}"/>
<use href="#trooper-chest" fill="none"/>
</g>
<g id="trooper-near-hind-leg" data-pivot="202 235">
<path d="${d[8]}"/>
<path stroke="none" fill="#974a2c" d="${d[9]}"/>
<g id="trooper-hind-paw" transform="${backPad}" data-pivot="219 266">
<path fill="#fff6e4" stroke-width="3.3" d="${d[10]}"/>
<path fill="none" stroke-width="2.4" d="${d[11]}"/></g></g>
<g id="trooper-near-foreleg" data-pivot="159 198">
<path stroke="none" d="${d[12]}"/>
<path d="${d[13]}"/>
<g id="trooper-near-paw" transform="${nearPad}" data-pivot="158 267">
<path fill="#fff6e4" d="${d[14]}"/>
<path stroke-width="2.6" fill="none" d="${d[15]}"/></g></g>
<g id="trooper-equipment" transform="${collar}" data-pivot="143 155">
<path id="trooper-collar" fill="#463540" stroke-width="3.4" d="${d[16]}"/>
<g id="trooper-tag" transform="${tag}" data-pivot="133 166">
<circle cx="133" cy="174" r="11.6" fill="#2f6fbe" stroke-width="2.6"/>
<path d="M126.6 169.4H139.4M133 169.4V181.4" stroke="#fff6e4" stroke-width="3.2" stroke-linecap="butt" fill="none"/></g></g>
<g id="trooper-head" transform="${head}" data-pivot="140 140">
<g id="trooper-far-ear" transform="${turn(-ear*.8+7*glad,92,56)}" data-pivot="92 56">
<path fill="#8e462a" d="${d[18]}"/>
<path fill="#cf8044" stroke="none" d="${d[19]}"/>
</g>
<defs><path id="trooper-skull" d="${d[20]}"/><clipPath id="trooper-face-edge"><use href="#trooper-skull"/></clipPath></defs>
<use href="#trooper-skull" stroke="none"/>
<path stroke="none" clip-path="url(#trooper-face-edge)" fill="#98492b" d="${d[21]}"/>
<use href="#trooper-skull" fill="none"/>
<path stroke="none" fill="#efad66" d="${d[22]}"/>
<g id="trooper-near-ear" transform="${turn(ear-8*glad,184,56)}" data-pivot="184 56">
<path fill="#8e462a" d="${d[23]}"/>
<path fill="#cf8044" stroke="none" d="${d[24]}"/></g>
<g stroke="none">
<g id="trooper-eyes">
        <g id="trooper-far-eye" transform="translate(104 87) rotate(-6) scale(${eyes[0].size}) scale(0.95 1)" data-pivot="0 0">
          <clipPath id="trooper-aperture-0"><path d="${eyes[0].opening}"/></clipPath>
          <g opacity="${eyes[0].visible}"><path d="${eyes[0].opening}" fill="#853f22" stroke="#321c1d" stroke-width="3.1"/>
          <g clip-path="url(#trooper-aperture-0)"><g transform="${eyes[0].gaze}"><path d="${d[26]}" fill="#ffb44f"/>
          <path d="${d[27]}" fill="#181318" transform="translate(0.6 1)"/>
          <path d="${d[28]}" fill="#fffdf6" transform="${glint}"/>
          </g></g><path d="${eyes[0].lid}" fill="none" stroke="#321c1d" stroke-width="3.5"/></g>
<path opacity="${eyes[0].shut}" d="${happyLid}" stroke="#321c1d" stroke-width="3.6" fill="none"/>
        </g>
        <g id="trooper-near-eye" transform="translate(163 85) rotate(8) scale(${eyes[1].size}) scale(1 1)" data-pivot="0 0">
          <clipPath id="trooper-aperture-1"><path d="${eyes[1].opening}"/></clipPath>
          <g opacity="${eyes[1].visible}"><path d="${eyes[1].opening}" fill="#853f22" stroke="#321c1d" stroke-width="3.1"/>
          <g clip-path="url(#trooper-aperture-1)"><g transform="${eyes[1].gaze}"><path d="${d[31]}" fill="#ffb44f"/>
          <path d="${d[32]}" fill="#181318" transform="translate(-0.6 1)"/>
          <path d="${d[33]}" fill="#fffdf6" transform="${glint}"/>
          </g></g><path d="${eyes[1].lid}" fill="none" stroke="#321c1d" stroke-width="3.5"/></g>
<path opacity="${eyes[1].shut}" d="${happyLid}" stroke="#321c1d" stroke-width="3.6" fill="none"/>
        </g>

<path fill="#703520" d="${eyebrows}" transform="${move(0,-1.3*look)}"/>
</g>
<path fill="#fff6e4" d="${d[36]}"/>
</g>
<g id="trooper-jaw" transform="${jaw}" opacity="${+(opening>.02)}" data-pivot="141 123">
<path stroke-width="2.8" fill="#401e29" d="${d[37]}"/>
<path stroke-width="2.2" fill="#f48e82" d="${d[38]}"/>
<path fill="none" stroke="#b54346" stroke-width="1.8" d="${d[39]}"/></g>
<g id="trooper-treat" transform="${move(...LIPS)}" opacity="${treat}"></g>
<g id="trooper-muzzle" transform="${move(130,115-5*mouth-2*glad)}" data-pivot="0 0">
<path stroke-width="2.9" fill="#704034" d="${d[40]}"/>
<path fill="none" stroke-width="2.6" d="${d[41]}"/>
<path fill="#21171b" stroke-width="1.2" d="${d[42]}"/>
<path stroke="none" fill="#99776d" d="${d[43]}"/>
<path stroke="none" fill="#321c1d" d="${d[44]}"/>
</g></g></g></g>`;
}
