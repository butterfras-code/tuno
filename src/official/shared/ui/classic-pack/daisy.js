// Daisy · approved family drawings, in seat, offer and sleep order.
const duration = 14;
const [seat,offer,sleep] = [
  {
    "tail": [
      "M213 241C260 263 297 235 276 205C268 194 256 197 257 190C259 180 282 184 294 201C319 236 286 289 212 265Z",
      "M274 200C264 194 258 196 259 190C262 183 279 188 287 196Q278 195 274 200Z"
    ],
    "far-hind-leg": [
      "M174 214Q137 213 136 254C116 258 111 278 132 278L199 278L211 219Z",
      "M125 276Q123 270 129 266"
    ],
    "far-foreleg": [
      "M100 183Q93 204 96 222L84 257C67 262 66 283 82 283Q87 287 96 284Q112 287 112 273L123 221L136 180Z",
      "M82 283Q80 276 86 272M94 284Q92 277 98 272"
    ],
    "torso": [
      "M112 123C123 152 95 162 99 198Q102 222 139 234Q183 255 230 250C236 199 186 165 185 120Z",
      "M101 200Q119 223 179 222L208 246Q178 251 139 233C119 226 104 217 101 200Z"
    ],
    "neck": [
      "M114 137L183 133Q165 168 112 176Z",
      "M111 150L149 154Q126 179 128 212Q103 195 108 168Z"
    ],
    "harness": [
      "M107 162Q139 179 190 148L211 184Q207 207 197 226L184 221Q193 201 197 185L184 168Q139 194 101 176Z",
      "M111 171Q120 175 127 175"
    ],
    "near-hind-leg": [
      "M186 259C158 219 211 179 236 217Q252 245 229 264Q236 284 212 284H186C164 284 163 264 186 259Z",
      "M183 229Q196 192 226 213Q199 205 183 229Z",
      "M181 283Q179 276 186 272M193 283Q191 276 198 272"
    ],
    "near-foreleg": [
      "M139 198Q132 213 142 239L144 266C126 272 127 291 143 291Q151 295 158 292Q176 293 174 279L170 259Q170 237 174 219Q179 202 168 191",
      "M143 291Q141 283 147 279M156 292Q153 284 160 279"
    ],
    "eyes": [
      "M88 74Q96 68 109 74Q113 78 107 79Q98 74 88 74M142 66C143 57 165 56 173 70Q156 62 148 69Q142 71 142 66"
    ]
  },
  {
    "tail": [
      "M213 241C260 263 297 235 276 205C268 194 256 197 257 190C259 180 282 184 294 201C319 236 286 289 212 265Z",
      "M274 200C264 194 258 196 259 190C262 183 279 188 287 196Q278 195 274 200Z"
    ],
    "far-hind-leg": [
      "M174 214Q137 213 136 254C116 258 111 278 132 278L199 278L211 219Z",
      "M125 276Q123 270 129 266"
    ],
    "far-foreleg": [
      "M119 175C115 196 108 218 88 217Q76 217 47 197C43 213 18 209 16 193C14 173 28 158 48 165L78 179Q90 158 111 163Z",
      "M22 202Q20 191 29 186M35 206Q32 197 40 192"
    ],
    "torso": [
      "M129 116C141 146 103 167 116 205Q126 237 176 246Q200 252 230 250C234 196 195 168 195 115Z",
      "M117 202Q131 226 183 223L209 248Q133 244 117 202Z"
    ],
    "neck": [
      "M129 134L194 128Q183 158 122 167Z",
      "M128 149L165 151Q137 171 143 209Q115 188 122 165Z"
    ],
    "harness": [
      "M123 155Q155 175 198 141L215 183Q212 207 201 225L188 220Q197 201 201 184L192 163Q153 190 117 169Z",
      "M127 165Q133 168 143 169"
    ],
    "near-hind-leg": [
      "M186 259C158 219 211 179 236 217Q252 245 229 264Q236 284 212 284H186C164 284 163 264 186 259Z",
      "M183 229Q196 192 226 213Q199 205 183 229Z",
      "M181 283Q179 276 186 272M193 283Q191 276 198 272"
    ],
    "near-foreleg": [
      "M145 194Q135 209 142 235L144 266C126 272 127 291 143 291Q151 295 158 292Q176 293 174 279L170 259Q170 237 175 213Q179 195 168 184",
      "M143 291Q141 283 147 279M156 292Q153 284 160 279"
    ],
    "eyes": [
      "M88 74Q96 68 109 74Q113 78 107 79Q98 74 88 74M142 66C143 57 165 56 173 70Q156 62 148 69Q142 71 142 66"
    ]
  },
  {
    "tail": [
      "M196 235C255 230 260 279 201 289C190 291 173 287 172 294C171 301 202 306 227 297C290 273 247 203 187 207Z",
      "M201 290.6Q194 295 201 300.3C186 300 173 297 173.6 294Q174 291.5 186 291.5Q195 291.6 201 290.6Z"
    ],
    "far-hind-leg": [
      "M168 228Q155 240 158 258C134 257 131 279 149 279H214L222 236Z",
      "M149 279Q147 271 154 268"
    ],
    "far-foreleg": [
      "M132 169L97 194L58 199C31 197 30 223 46 223Q56 228 67 224L128 218Q154 215 155 179Z",
      "M46 223Q44 215 51 211M57 225Q55 218 62 213"
    ],
    "torso": [
      "M94 207Q105 269 155 273Q200 280 254 260C278 221 251 196 207 191Q175 187 147 182Z",
      "M118 246Q148 264 225 251L238 267Q142 286 118 246Z"
    ],
    "neck": [
      "M110 211L157 191Q171 235 128 254Z",
      "M111 221L147 243L143 263Q125 254 111 221Z"
    ],
    "harness": [
      "M130 241Q161 221 156 183L196 189Q217 227 206 271L192 272Q201 229 187 201L173 199Q170 236 142 256Z",
      "M152 231Q159 222 160 216"
    ],
    "near-hind-leg": [
      "M190 252C153 208 223 184 235 229Q244 265 213 277H163C139 277 145 253 164 254Z",
      "M181 233Q180 200 214 209Q189 209 181 233Z",
      "M161 277Q159 270 166 266M173 277Q172 270 178 266"
    ],
    "near-foreleg": [
      "M156 181Q143 183 127 209L56 217C31 213 24 243 43 246Q50 251 60 248Q68 250 78 247L146 239C166 236 179 202 168 187",
      "M43 246Q41 236 49 232M56 248Q54 239 62 235"
    ],
    "eyes": [
      "M87 79Q94 71 106 75Q111 79 105 80Q98 77 87 79M140 76Q156 65 170 78Q155 73 146 80Q140 82 140 76"
    ]
  }
];
// Convert corresponding ink segments to cubics. Split only where a landmark
// (elbow, heel, tip of a toe) needs a second handle in the adjacent drawing.
const lerp=(x,y,u)=>x+(y-x)*u;
const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
const mix=(a,b,u)=>a.map((x,i)=>lerp(x,b[i],u));

function curves(d, splits={}) {
  const tok=d.match(/[A-Z]|-?\d*\.?\d+/g);
  const out=[];
  let p=[0,0], i=0;
  const point=()=>[+tok[i++],+tok[i++]];
  while(i<tok.length){
    const op=tok[i++];
    if(op==='Z'){out.push('Z'); continue}
    if(op==='M'){p=point();out.push(['M',...p]);continue}
    let a,b,q;
    if(op==='C'){a=point();b=point();q=point()}
    else if(op==='Q'){const h=point();q=point();a=mix(p,h,2/3);b=mix(q,h,2/3)}
    else {q=op==='H'?[+tok[i++],p[1]]:point();a=mix(p,q,1/3);b=mix(p,q,2/3)}
    const u=splits?.[out.length];
    if(u){
      const r=mix(p,a,u),s=mix(a,b,u),t=mix(b,q,u),l=mix(r,s,u),h=mix(s,t,u);
      out.push(['C',...r,...l,...mix(l,h,u)]);a=h;b=t;
    }
    out.push(['C',...a,...b,...q]);p=q;
  }
  return out;
}
const fmt=x=>Math.round(x*10000)/10000;
function ink(a,b,u,sa,sb) {
  if(u===0||a===b)return a;
  if(u===1)return b;
  const A=curves(a,sa),B=curves(b,sb);
  if(A.length!==B.length)throw Error(a+' / '+b);
  return A.map((c,i)=>c==='Z'?'Z':c[0]+mix(c.slice(1),B[i].slice(1),u).map(fmt).join(' ')).join('');
}
function track(x,keys) {
  let i=1;
  while(i<keys.length-1&&x>keys[i][0])i++;
  const [l,a,sa]=keys[i-1], [r,b,sb]=keys[i];
  const u=Math.max(0,Math.min(1,(x-l)/(r-l)));
  return a.map((d,j)=>ink(d,b[j],u,sa?.[j],sb?.[j]));
}
const move=(x,y)=>'translate('+fmt(x)+' '+fmt(y)+')';
const turn=(a,x,y)=>' rotate('+fmt(a)+' '+x+' '+y+')';


// Far shoulder to elbow, wrist, paw and back. The offer's outline is
// traversed from the shoulder in the same direction as the planted leg.
const far='far-foreleg', near='near-foreleg';
const reach=[
 [0,seat[far]],
 [.34,['M100 176Q87 189 88 211L60 237C42 237 35 259 50 263Q58 269 68 266Q78 266 83 254Q107 235 115 220Q127 202 134 180Z','M50 263Q50 255 56 252M63 267Q62 258 69 255']],
 [.7,['M110 164Q94 165 86 199L50 193C27 189 18 211 26 225Q30 233 43 234Q54 234 60 221Q91 236 104 228Q123 223 134 178Z','M30 230Q29 220 36 216M42 234Q41 224 48 221']],
 [1,['M111 163Q90 158 78 179L48 165C28 158 14 173 16 193C18 209 43 213 47 197Q76 217 88 217C108 218 115 196 119 175Z',offer[far][1]],[{4:.57}]]
];
// The wrists travel ahead of the descending shoulders. Separate keys for
// the two paws let one take the load while the other reaches.
const slide=[
 [0,seat[far]],
 [.36,['M96 197Q91 216 88 230L54 256C33 258 32 282 48 282Q56 287 67 283L120 244Q135 225 132 193Z','M48 282Q46 275 53 270M60 285Q59 276 66 271'],[{5:.3}]],
 [.72,['M97 214L79 241L33 257C12 255 7 280 22 281Q33 286 44 282L105 267Q135 247 130 215Z','M22 281Q21 274 28 269M34 283Q33 276 39 271'],[{5:.3}]],
 [1,sleep[far],[{5:.3}]]
];
const fold=[
 [0,seat[near]],
 [.32,['M133 205Q127 223 135 239L113 266C94 268 94 290 112 291Q121 295 130 292Q144 294 150 280Q163 263 168 250Q175 232 168 212Q163 198 156 194','M112 291Q110 283 117 279M126 293Q124 285 131 280']],
 [.68,['M143 217Q133 223 135 246L74 265C52 265 47 289 65 291Q74 296 83 293Q93 295 105 290Q149 281 158 272Q176 260 175 237Q174 219 165 211','M65 291Q63 283 71 278M79 294Q77 285 85 280']],
 [1,sleep[near],[{7:.55}]]
];
// Smooth joint velocities through the intermediate drawings in world
// coordinates. Each anatomical landmark keeps its own tangent.
function articulated(keys,offsets){
  const frames=keys.map(([time,paths,splits],i)=>paths.map((d,j)=>
    curves(d,splits?.[j]).map(c=>c==='Z'?c:[c[0],...c.slice(1).map((v,k)=>v+offsets[i][k%2])])));
  return x=>{
    const last=keys.length-1;
    if(x===0||x===1)return keys[x?last:0][1];
    let i=0;
    while(x>keys[i+1][0])i++;
    const lo=Math.max(0,i-1),hi=Math.min(last,i+2);
    const dt=keys[i+1][0]-keys[i][0], u=(x-keys[i][0])/dt;
    const h0=u*(1-u)**2*dt/(keys[i+1][0]-keys[lo][0]);
    const h1=u*u*(u-1)*dt/(keys[hi][0]-keys[i][0]);
    const offset=mix(offsets[0],offsets[last],x);
    return frames[i].map((path,j)=>path.map((c,k)=>c==='Z'?'Z':c[0]+c.slice(1).map((v,m)=>{
      const at=n=>frames[n][j][k][m+1], w=at(i+1);
      return fmt(lerp(v,w,smooth(u))+h0*(w-at(lo))+h1*(at(hi)-v)-offset[m%2]);
    }).join(' ')).join(''));
  };
}
// The two approved curls wind in opposite directions. Traverse both from
// the top of the root around the white tip, carrying the bend along the tail.
const sweepKeys=[
 [0,seat.tail,[{1:.48,5:.5}]],
 [.22,[
  'M207 233C225 246 240 251 256 250C276 249 289 234 285 217C282 205 272 201 276 195C282 187 302 205 304 219C308 247 285 273 255 274C229 275 210 265 195 253Z',
  'M286 214C283 204 275 201 278 196C282 192 295 202 300 213Q292 210 286 214Z']],
 [.42,[
  'M214 215C240 238 241 256 262 260C277 263 289 258 295 245C301 233 297 224 304 223C314 222 316 244 309 258C299 278 279 286 257 282C227 277 214 244 196 235Z',
  'M298 243C303 233 300 225 304 225C310 224 313 238 310 249Q306 243 298 243Z']],
 [.55,[
  'M200 211C237 217 244 254 264 264C274 269 282 270 291 265C302 259 305 249 311 254C317 260 310 277 296 283C283 289 266 289 252 281C227 267 217 240 192 236Z',
  'M291 267C303 261 305 252 310 255C314 259 310 274 297 281Q298 272 291 267Z']],
 [.65,[
  'M191 204C227 199 246 230 268 250C275 256 283 261 292 263C303 265 312 261 313 269C314 277 300 286 286 285C271 284 260 278 248 267C228 248 210 226 191 230Z',
  'M292 265C303 267 311 263 311 269C312 276 299 284 286 283Q294 276 292 265Z']],
 [.727,[
  'M195 200C236 191 266 217 285 240C295 252 300 258 307 265C316 274 314 282 309 285C300 290 287 286 277 278C268 271 262 261 252 250C238 235 218 221 197 228Z',
  'M303 263C313 272 314 279 308 283C300 288 288 285 279 277Q293 276 303 263Z']],
 [.79,[
  'M200 200C245 190 281 209 299 247C304 257 306 270 302 278C297 288 283 294 278 290C272 285 282 281 282 270C282 264 280 259 276 253C260 228 235 217 205 227Z',
  'M302 269C301 284 286 292 279 289C275 286 284 280 283 265Q293 271 302 269Z']],
 [.9,[
  'M221 199C263 191 302 211 305 248C307 267 295 283 277 288C261 293 244 293 243 286C242 280 255 280 267 274C278 269 285 260 282 250C278 233 253 222 227 226Z',
  'M273 287C258 291 246 290 245 286C244 282 255 282 268 275Q264 283 273 287Z']],
 [1,[
  'M235 197C295 193 338 263 275 287C250 296 219 291 220 284C221 277 238 281 249 279C308 269 303 220 244 225Z',
  'M249 290.3C233 290 221 287 221.6 284C222 280 239 282.4 249 280.6Q242 285 249 290.3Z'],[{1:.43,5:.51}]]
];
const sweep=articulated(sweepKeys,sweepKeys.map(()=>[0,0]));
// Measure the spine between the paired edges. The rest drawing exposes
// more of the root. Carry that reserve under the hip in the other views.
function spine(d){
  const c=curves(d,d===seat.tail[0]?{1:.48,5:.5}:d===sweepKeys.at(-1)[1][0]?{1:.43,5:.51}:{});
  const knots=[c[0].slice(1)];
  for(const edge of c.slice(1,-1))for(let i=1;i<7;i+=2)knots.push(edge.slice(i,i+2));
  const center=knots.slice(0,10).map((p,i)=>mix(p,knots[18-i],.5));
  let length=0,prev=center[0];
  for(let i=0;i<9;i+=3)for(let k=1;k<=12;k++){
    const t=k/12,v=1-t;
    const p=[0,1].map(j=>v**3*center[i][j]+3*v*v*t*center[i+1][j]+3*v*t*t*center[i+2][j]+t**3*center[i+3][j]);
    length+=Math.hypot(p[0]-prev[0],p[1]-prev[1]);prev=p;
  }
  return length;
}
const fullLength=spine(sweepKeys.at(-1)[1][0]);
function sweepTail(roll){
  const [outline,tip]=sweep(roll);
  if(roll===0)return seat.tail;
  const root=curves(outline), [x,y]=root[0].slice(1);
  const [a,b]=root.at(-2).slice(-2);
  const reserve=fullLength-spine(outline);
  return ['M'+fmt(x-reserve)+' '+y+'L'+x+' '+y+outline.slice(outline.indexOf('C'),-1)+'L'+fmt(a-reserve)+' '+b+'Z',tip];
}

// Metronome: sweep = +1 is the shared right-hand floor contact.
// Carry a fixed length through depth, rather than scaling the SVG (which
// would also thin the outline and the ivory marking as it turns edge-on).
function beatRibbon(side, height) {
  const rad=Math.PI/180;
  const right=smooth(Math.max(0,side));
  const left=smooth(Math.max(0,-side));
  const spread=Math.sin((side+.15*side*(1-side*side))*Math.PI/2);
  const span=spread>0 ? .595*spread : .99*spread;
  const count=48;
  const center=[[211-20*left,248]];
  for(let i=0;i<count;i++){
    const s=(i+.5)/count;
    const floor=right*(36*(1-smooth(s/.53))-9*smooth((s-.76)/.24))
               -(1-right)*(15-11*left+left*36*smooth((s-.68)/.32));
    // Progressively later along the spine. Both ends settle together.
    const h=height+.57*height*(1-height)*(1-2*s);
    const pitch=lerp(floor,-37-49*s,h)*rad;
    const bearing=lerp(span,.91,h**4);
    const p=center[i], step=(fullLength-4)/count;
    center.push([p[0]+step*Math.cos(pitch)*bearing,p[1]+step*Math.sin(pitch)]);
  }
  const add=(a,b,k)=>[a[0]+b[0]*k,a[1]+b[1]*k];
  function edge(i,sign) {
    const a=center[Math.max(0,i-1)], b=center[Math.min(count,i+1)];
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const t=[(b[0]-a[0])/length,(b[1]-a[1])/length];
    const s=i/count;
    const r=12-2*s-5.6*smooth((s-.76)/.24);
    return {p:add(center[i],[t[1],-t[0]],r*sign),t,r};
  }
  const xy=p=>p.map(fmt).join(' ');
  const cubic=(a,b,c)=>'C'+xy(a)+' '+xy(b)+' '+xy(c);
  const start=edge(0,1),u=edge(40,1),v=edge(40,-1);
  const tip=edge(count,1),nose=add(center[count],tip.t,tip.r);
  const normal=[tip.t[1],-tip.t[0]];
  function flank(sign){
    // Interpolate the two interior guide points of the broad part.
    const p=edge(0,sign).p,q=edge(40,sign).p;
    const a=edge(13,sign).p,b=edge(27,sign).p;
    const f=(p,a,b,q)=>p.map((x,i)=>(-5*x+18*a[i]-9*b[i]+2*q[i])/6);
    const root=f(p,a,b,q), elbow=f(q,b,a,p);
    const tangent=edge(40,sign).t;
    const handle=add(q,tangent,-Math.hypot(q[0]-elbow[0],q[1]-elbow[1]));
    return sign>0?cubic(root,handle,q):cubic(handle,root,p);
  }
  const reach=Math.hypot(nose[0]-center[40][0],nose[1]-center[40][1]);
  const tuft=cubic(add(u.p,u.t,reach*.52),add(nose,normal,tip.r*1.66),nose)
            +cubic(add(nose,normal,-tip.r*1.66),add(v.p,v.t,reach*.52),v.p);
  return ['M'+xy(start.p)+flank(1)+tuft+flank(-1)+'Z',
          'M'+xy(u.p)+tuft+'Q'+xy(add(center[40],u.t,5))+' '+xy(u.p)+'Z'];
}

// Unwind the familiar curl before turning the tail away from the viewer.
const uncurl=[
 'M211 236C254 253 278 249 286 226C293 208 285 196 292 194C301 191 310 213 306 231C297 274 251 278 209 260Z',
 'M286 226C293 208 285 196 292 194C301 191 310 213 306 231Q293 225 286 226Z'
];
const lowArc=[
 'M211 236C237 242 259 264 289 248C302 241 305 230 311 233C318 237 309 254 299 262C266 287 229 264 208 260Z',
 'M289 248C302 241 305 230 311 233C318 237 309 254 299 262Q297 253 289 248Z'
];
function metronome(amount,side,height){
  const unwind=1-.46*smooth(1-side);
  const turn=unwind===1 ? 0 : smooth((amount-unwind)/(1-unwind));
  const goal=beatRibbon(lerp(1,side,turn),height);
  if(amount>=unwind)return goal;
  // Approach a lifted beat directly, without tapping the floor on entry.
  const midway=track(height,[[0,lowArc],[1,beatRibbon(1,.8)]]);
  return track(smooth(amount/unwind),[[0,seat.tail],[.37,uncurl],[.69,midway],[1,goal]]);
}

const offerPaw=articulated(reach,[[0,0],[3,-2],[7,-4],[11,-5]]);
const stretchFar=articulated(slide,[[0,0],[0,0],[0,0],[-26,56]]);
const stretchNear=articulated(fold,[[0,0],[0,0],[0,0],[19,45]]);
const chest=[
 [0,seat.torso,[{4:.68}]],
 [.49,['M94 164C92 195 95 219 116 235Q133 252 165 256Q205 262 238 254C252 203 210 176 172 149Z','M111 232Q134 248 201 236L218 255Q175 262 147 251C134 247 119 241 111 232Z'],[{4:.68}]],
 [1,sleep.torso,[{1:.58},{3:.48}]]
];
// The clock belongs only to the approved choreography.
export function channels(t) {

  t=(t%duration+duration)%duration;
  const ramp=(a,b)=>smooth((t-a)/(b-a));
  const hold=(a,b,c,d)=>ramp(a,b)-ramp(c,d);
  const beat=(a,b,c)=>hold(a,b,b,c);
  const beg=hold(1.26,1.88,4.28,4.89);
  const paw=hold(1.38,1.89,4.25,4.82);
  const down=hold(6.36,7.73,11.84,13.06);
  const hip=hold(6.72,7.81,11.83,12.78);
  const chin=hold(6.29,7.96,11.56,13.09);
  const front=hold(6.43,7.62,11.87,13.04);
  const back=hold(6.32,7.5,12,12.91);
  const air=beat(.01,.53,1.18)+beat(2.15,3.1,4.19)+beat(13.26,13.62,14);
  const sigh=beat(5.04,5.4,6.16);
  const breath=beat(8.03,8.93,9.84)+beat(9.85,10.59,11.47);
  const ask=hold(2.84,3.37,3.89,4.26);
  const dip=beat(1.16,1.31,1.54)+beat(4.62,4.86,5)+beat(11.5,11.72,11.97);
  const flick=beat(2.15,2.28,2.47)+beat(3.55,3.68,3.88);
  const swing=beat(1.67,1.85,2)-beat(4.54,4.76,4.98);
  const lag=beat(6.72,7.27,7.86)-beat(12,12.58,13.13);
  const roll=hold(6.68,7.95,11.95,13.18);
  const filmWag=beat(.12,.42,.85)+.6*beat(.85,1.02,1.31)+.7*beat(1.43,1.74,2)+beat(13.2,13.42,13.82);
  const wait=beat(5.39,5.99,6.88);
  const nod=beat(7.44,7.8,8);
  const filmLift=beat(12.65,13.02,13.2);
  const filmTilt=hold(1.28,1.91,4.25,4.91);
  const ear=hold(1.29,1.93,4.33,4.96);
  const listen=hold(9.13,9.35,9.74,10.24);
  const flop=hold(6.56,7.94,11.62,13.18);
  const filmBlink=beat(.65,.733333,.817)+beat(3.05,3.133333,3.217)+beat(4.78333,4.866667,4.95)+hold(7.28,7.52,11.55,11.79)+beat(13.25,13.333333,13.417);
  const glance=beat(1.13,1.38,1.9);
  const gazeY=-1.35*glance+1.65*hold(5.33,5.65,6.83,7.48);
  const brow=3.7*beat(1.13,1.42,1.99)+3*flick+2.5*ask;
  const browRest=hold(7.07,7.7,11.59,12.13);
  const farEar=-6*beat(.54,.66,.94);
  const listenBack=-4*beat(9.35,9.43,9.57);
  return {
    beg, paw, down, hip, chin, front, back, air, sigh, breath, ask, dip, flick, swing, lag, roll, filmWag, wait, nod, filmLift, filmTilt, ear, listen, flop, filmBlink, glance, gazeY, brow, browRest, farEar, listenBack,
    mouth:0, glad:0, lookX:0, lookY:0, tilt:0, lift:0, wag:0, lid:0, treat:0, beating:0, sweep:0, raise:0
  };
}

export const NECK=[140,139];
export const LIPS=[108,144];

// SVG and hit-testing share the rounded transforms used by the film.
function placement(c) {
  const {air,sigh,chin,ask,wait,dip,nod,filmTilt,filmLift,swing,tilt,lift}=c;
  const x=fmt(17*filmTilt-33*chin-13*Math.sin(Math.PI*chin)-8*ask-4*wait);
  const y=fmt(-8*filmTilt+108*chin-(1.65*air+2.8*sigh)+3*dip+5*wait+nod-2*filmLift+3*ask);
  const angle=fmt(10+8*filmTilt-23*chin-25*ask-7*wait+2*swing-2*filmLift);
  return {x,y,angle,svg:move(0,lift)+move(x,y)+turn(angle,140,107)+turn(tilt,...NECK)};
}
export function headPlace(c) {
  const {x,y,angle}=placement(c);
  const r=angle*Math.PI/180, a=(angle+fmt(c.tilt))*Math.PI/180;
  const cos=Math.cos(a), sin=Math.sin(a);
  const nx=x+140-32*Math.sin(r), ny=y+fmt(c.lift)+107+32*Math.cos(r);
  return [cos,sin,-sin,cos,nx-140*cos+139*sin,ny-140*sin-139*cos];
}

// Preserve the bend of a partially folded limb while adding the shoulder
// displacement of the offer. The seat is the common zero of both poses.
function combine(paths,base,target,amount,splits=[],bs=[],ts=[]) {
  if(!amount)return paths;
  return paths.map((d,j)=>{
    const a=curves(base[j],bs[j]), b=curves(target[j],ts[j]);
    return curves(d,splits[j]).map((row,i)=>row==='Z'?'Z':row[0]+row.slice(1).map((n,k)=>
      fmt(n+amount*(b[i][k+1]-a[i][k+1]))).join(' ')).join('');
  });
}

// Let an ear pivot outward if a live gesture takes its tip to the edge.
// Use the same head matrix that positions the reward.
function listeningEar(c,angle,farSide) {
  if(!c.tilt&&!c.lift)return angle;
  const [a,b,d,e,x,y]=headPlace(c);
  const [u,v,tx,ty]=farSide?[97,70,64,22]:[186,74,246,34];
  for(let i=0;i<10;i++){
    const r=angle*Math.PI/180;
    const X=u+(tx-u)*Math.cos(r)-(ty-v)*Math.sin(r)-(farSide?0:6*c.flop);
    const Y=v+(tx-u)*Math.sin(r)+(ty-v)*Math.cos(r)+(farSide?0:3*c.flop);
    const left=a*X+d*Y+x, top=b*X+e*Y+y;
    if(left<7)angle+=1.35*(7-left);
    else if(top<7)angle+=(farSide?-1:1)*1.25*(7-top);
    else break;
  }
  return angle;
}

export function figure(c) {
  const {beg, paw, down, hip, front, back, air, sigh, breath, ask, dip, flick,
    swing, lag, roll, filmWag, ear, listen, flop, filmBlink, glance, gazeY,
    brow, browRest, farEar, listenBack, mouth, glad, lookX, lookY, tilt,
    lift, wag, lid, treat}=c;
  const art={...seat},tr={};
  const cx=fmt(164+26*beg-6*front),rx=fmt(108-19*paw+36*front);
  const blend=(k,v,p,sa,sb)=>track(p,[[0,seat[k],sa],[1,v[k],sb]]);
  const heave=1.65*air+2.8*sigh;
  const rib=move(0,265)+' scale(1 '+(1+(heave/109+breath*.027))+') '+move(0,-265);
  tr.torso=rib;
  art.torso=down?track(down,chest):blend('torso',offer,beg,null,[null,{3:.46}]);
  for(const k of ['neck','harness']){
    tr[k]=rib;
    art[k]=down?blend(k,sleep,down):blend(k,offer,beg);
  }
  if(down){
    const buckle=['M111 205Q148 205 173 161L204 185Q210 221 204 254L190 250Q197 224 191 193L176 181Q152 220 121 222Z','M123 212Q134 212 140 209'];
    art.harness=track(down,[[0,seat.harness],[.5,buckle],[1,sleep.harness]]);
  }
  if(down && beg){
    const split=[{4:.68}];
    art.torso=combine(art.torso,seat.torso,offer.torso,beg,down===1?[{1:.58},{3:.48}]:[],split,[{4:.68},{3:.46}]);
    for(const k of ['neck','harness'])art[k]=combine(art[k],seat[k],offer[k],beg);
  }

  // Rotate the fixed tag drawing around the strap, retaining the model's
  // own mounting angles at rest.
  tr.tag=move(123+12*beg+33*down-6*Math.sin(Math.PI*down)-2*lag,183-9*beg+71*down-.78*heave-.3*breath)+turn(-9-4*beg+23*down,0,0)+turn(12*swing+14*lag+4*flick,0,-12);
  const collar=move(0,lift*.22)+turn(tilt*.14,140,139+down*90);
  if(tilt||lift){
    // Carry the throat outline into the head, leaving the ribs planted.
    const outline=curves(art.torso[0]);
    const last=outline.at(-2);
    const stretch=(1-down)*Math.min(0,lift-Math.abs(tilt)*.22);
    outline[0][2]+=stretch;
    outline[1][2]+=stretch*.45;
    // Tuck the back of the neck underneath the turning cheek.
    last[5]-=(1-down*.4)*Math.max(0,tilt)*.45;
    last[4]+=stretch*.55;
    last[6]+=stretch;
    art.torso[0]=outline.map(p=>p==='Z'?'Z':p[0]+p.slice(1).map(fmt).join(' ')).join('');
    tr.neck=move(0,lift*.24)+turn(tilt*.10,140,139+down*90)+tr.neck;
  }
  tr.harness=collar+tr.harness;
  tr.tag=collar+tr.tag+turn(-tilt*.16,0,-12);
  for(const [k,x,y] of [['near-hind-leg',32,2],['far-hind-leg',35,-1]]){
    art[k]=blend(k,sleep,hip,null,x===32?[{2:.69}]:null);
    tr[k]=move(x*hip,y*hip);
  }
  art[near]=front?combine(stretchNear(front),seat[near],offer[near],beg,front===1?[{7:.55}]:[]):blend(near,offer,beg);
  tr[near]=move(2*beg+19*front,45*front);
  art[far]=back?stretchFar(back):paw===1?offer[far]:offerPaw(paw);
  if(back && paw){
    const u=Math.min(1,back+paw);
    art[far]=track(paw/(back+paw),[[0,stretchFar(u),u===1?[{5:.3}]:null],[1,offerPaw(u),u===1?[{4:.57}]:null]]);
  }
  tr[far]=move(11*paw-26*back,-5*paw+56*back)+turn(4*swing*paw+4*flick,115,186);
  const {beating=0,sweep:side=0,raise=0}=c;
  // A transition interrupted during the hip roll passes through the
  // seated curl first. At zero the film and its ordinary wag are untouched.
  const settle=roll*.32;
  const amount=Math.max(0,(beating-settle)/(1-settle));
  const phase=settle ? roll*(1-smooth(beating/settle)) : 0;
  const remaining=1-smooth(amount/.54);
  art.tail=amount>0 ? metronome(amount,side,raise) : phase===1 ? sleep.tail : sweepTail(phase);
  tr.tail=phase===1?'translate(48 -10)':move(218,244)+' scale('+(1-.20*filmWag*remaining)+' 1) '+move(-218,-244);
  if(wag && remaining){
    const x=218+26*phase, y=252-41*phase;
    const spread=wag<0 ? .30*wag : .108*wag*(1-.94*smooth(phase/.36));
    tr.tail=move(x,y)+turn(-4*wag*remaining*(1-phase),0,0)+' scale('+(1+spread*remaining)+' 1) '+move(-x,-y)+' '+tr.tail;
  }
  const bleed=amount>0 ? .01*smooth(amount/.15) : 5*smooth(phase/.18)*smooth((1-phase)/.105);
  const trim=bleed>0?'url(#daisy-tail-edge)':'none';
  tr.head=placement(c).svg;
  const farAngle=-30*ear+24*flop+21*ask+16*listen+listenBack+farEar-5*swing;
  const adjusted=listeningEar(c,farAngle,true);
  const tuck=smooth((farAngle-adjusted-8)/18);
  tr['far-ear']=move(-2*tuck,6*tuck)+turn(adjusted,97,70);
  tr['near-ear']=move(-6*flop,3*flop)+turn(listeningEar(c,32*flop+7*ask+6*lag+4*swing+4*dip,false),186,74);
  // Stationary opening and gaze. Only the coat-coloured upper lid moves.
  const blink=filmBlink+(1-filmBlink)*lid;
  const shut=blink>.895,closed=shut?'inline':'none',open=shut?'none':'inline';
  const upper='M-13.8 1C-13.8 -20.8 13.8 -20.8 13.8 1';
  const eyeShape=upper+'C13.8 21 -13.8 21 -13.8 1Z';
  const lidEdge=ink(upper,'M-17 9Q-2 24 17 9',Math.min(1,blink/.91));
  const asleepLid=ink('M-12 6Q-2 24 12 6','M-13 0Q-2 13 13 0',smooth((blink-.895)/.105));
  const moving=blink>0&&!shut?'inline':'none';
  const gazeX=-.65*glance;
  // The two eyes have different cant and scale. Undo both, plus the
  // current head turn, so a shared gaze target stays in stage coordinates.
  function gaze(angle,sx,sy) {
    const r=(placement(c).angle+tilt+angle)*Math.PI/180;
    const dx=4.1*lookX,dy=3.7*lookY;
    return move(gazeX+(dx*Math.cos(r)+dy*Math.sin(r))/sx,
                gazeY+(dy*Math.cos(r)-dx*Math.sin(r))/sy);
  }
  const farLook=gaze(-10,.86,.84), nearLook=gaze(17,1.08,.89);
  const glint=move(2*(c.glint??0),3*(c.glint??0));
  const gazeClip=lookX||lookY?'url(#daisy-gaze)':'none';
  const joy=glad*(1-blink);
  const cheek=joy>0?'inline':'none';
  const cheekEdge=ink('M-17 25Q0 13 17 25','M-13.6 10Q-3 2 13.6 10',joy);

  // The upper lip keeps Daisy's high corner. The jaw drops farther at the
  // front, leaving room for the treat between the tongue and the nose.
  const gap=mouth+(1-mouth)*.52*glad;
  const lip=ink('M-23 10Q-18 13 -9 11C3 16 19 13 25 -1',
    'M-27 4Q-18 8 -9 5C1 9 18 6 26 -4',gap);
  const inside=lip+ink('M25 -1C19 13 3 16 -9 11Q-18 13 -23 10',
    'M26 -4C24 17 16 35 -5 35Q-27 35 -27 4',gap).replace(/^M[^C]*/,'')+'Z';
  const chinPath=ink('M-38 4C-36 -12 -18 -20 2 -20C24 -20 36 -9 36 5Q36 24 7 24C-28 24 -40 21 -38 4Z',
    'M-38 1C-36 -15 -18 -24 2 -24C24 -24 36 -12 36 2Q32 42 -4 42C-27 42 -38 27 -38 1Z',gap);
  const tongueY=14+gap*7-1.2*glad;
  const tongue=move(-6,tongueY)+' scale(1 '+(.54+.46*gap)+')';

  art.eyes=blend('eyes',sleep,browRest);
  art.eyes[0]=art.eyes[0].replace(/M142 66.*/,()=>`M142 ${66-brow}C143 ${57-brow} 165 ${56-brow} 173 ${70-brow}Q156 ${62-brow} 148 ${69-brow}Q142 ${71-brow} 142 ${66-brow}`);

  return `  <defs><clipPath id="daisy-tail-edge"><path d="${art.tail[0]}"/></clipPath><clipPath id="daisy-opening"><path d="M-16.8 1C-16.8 -25 16.8 -25 16.8 1C16.8 25 -16.8 25 -16.8 1Z"/></clipPath><clipPath id="daisy-gaze"><path d="${eyeShape}"/></clipPath>
    <clipPath id="daisy-mouth"><path d="${inside}"/></clipPath></defs>
  <ellipse id="daisy-contact" cx="${cx}" cy="283" rx="${rx}" ry="11" fill="#48293a" opacity=".14" />
  <g id="daisy-dog" stroke-linecap="round" stroke-linejoin="round" fill="#e5a151" stroke="#382224" stroke-width="3.7">
    <g id="daisy-tail" data-pivot="218 252" transform="${tr['tail']}">
      <path d="${art['tail'][0]}" />
      <path fill="#fff6e4" stroke="#fff6e4" stroke-width="${bleed}" d="${art.tail[1]}" clip-path="${trim}"/>
      <path d="${art.tail[0]}" fill="none" display="${trim==='none'?'none':'inline'}"/>
    </g>
    <g id="daisy-far-hind-leg" data-pivot="188 234" fill="#b96e39" transform="${tr['far-hind-leg']}">
      <path d="${art['far-hind-leg'][0]}" />
      <path fill="none" stroke-width="2.4" d="${art['far-hind-leg'][1]}" />
    </g>
    <g id="daisy-far-foreleg" data-pivot="115 186" fill="#bc723d" transform="${tr['far-foreleg']}">
      <path d="${art['far-foreleg'][0]}" />
      <path fill="none" stroke-width="2.6" d="${art['far-foreleg'][1]}" />
    </g>
    <g id="daisy-torso" transform="${tr['torso']}">
      <path d="${art['torso'][0]}" />
      <path fill="#bd7139" stroke="none" d="${art['torso'][1]}" />
    </g>
    <g id="daisy-neck" stroke="none" transform="${tr['neck']}">
      <path d="${art['neck'][0]}" fill="#bd7139" />
      <path d="${art['neck'][1]}" fill="#ffedc9" />
    </g>
    <g id="daisy-harness" fill="#8850ae" stroke-width="3.2" transform="${tr['harness']}">
      <path d="${art['harness'][0]}" />
      <path d="${art['harness'][1]}" fill="none" stroke="#cb92df" stroke-width="2.6" />
    </g>
    <g id="daisy-near-hind-leg" data-pivot="211 229" transform="${tr['near-hind-leg']}">
      <path d="${art['near-hind-leg'][0]}" />
      <path d="${art['near-hind-leg'][1]}" fill="#ffcb76" stroke="none" />
      <path d="${art['near-hind-leg'][2]}" fill="none" stroke-width="2.5" />
    </g>
    <g id="daisy-near-foreleg" data-pivot="156 193" transform="${tr['near-foreleg']}">
      <path d="${art['near-foreleg'][0]}" />
      <path d="${art['near-foreleg'][1]}" fill="none" stroke-width="2.7" />
    </g>
    <g id="daisy-tag" transform="${tr['tag']}" data-pivot="0 -12" stroke-width="2.5">
      <path d="M-5 -9C-5 -18 5 -18 5 -9C14 -15 20 -4 11 0C20 5 14 15 5 9C5 18 -5 18 -5 9C-14 15 -20 5 -11 0C-20 -4 -14 -15 -5 -9Z" fill="#fffaf0" />
      <circle r="8.5" fill="#ffd15e" stroke-width="2" />
      <path d="M-2.8 -4V4H-.5C5.5 4 5.5 -4 -.5 -4Z" stroke="#74371d" stroke-width="2.4" fill="none" />
    </g>
    <g id="daisy-head" transform="${tr['head']}" data-pivot="140 139">
      <g id="daisy-far-ear" data-pivot="97 70" transform="${tr['far-ear']}">
        <path d="M85 90C61 79 55 23 64 22C79 19 120 48 124 67Z" />
        <path d="M89 78Q68 69 67 33Q95 48 107 66Z" fill="#a45135" stroke="none" />
        <path d="M86 65Q73 58 67 33Q92 47 96 60L87 55Z" fill="#f2ac86" stroke="none" />
      </g>
      <g id="daisy-near-ear" data-pivot="186 74" transform="${tr['near-ear']}">
        <path d="M162 66C187 39 242 25 246 34C249 44 214 99 180 95Z" />
        <path d="M180 69Q202 48 235 42Q217 78 188 87Z" fill="#a45135" stroke="none" />
        <path d="M190 66Q207 51 235 42Q218 65 201 70L203 64Z" fill="#f2ac86" stroke="none" />
      </g>
      <g id="daisy-skull">
        <path d="M77 102C75 71 98 52 135 52C177 52 204 71 203 103C202 136 167 159 130 161Q83 160 77 102Z" stroke-width="3.8" />
        <path d="M91 139Q143 166 201 108C197 137 164 157 130 159.5Q105 159 91 139" fill="#bd7139" stroke="none" />
        <path d="M96 70Q116 51 151 59Q118 59 96 70" fill="#ffcb76" stroke="none" />
        <path d="M118 78Q117 68 126 62Q134 71 118 78Z" fill="#fff9e9" stroke="none" />
      </g>
      <g fill="none" stroke="none">
      <g id="daisy-eyes">
        <g id="daisy-far-eye" transform="translate(98 94) rotate(-10) scale(.86 .84)" data-pivot="0 0">
          <path d="${eyeShape}" fill="#6f3927" stroke="#332022" stroke-width="3.1" display="${open}" />
          <g clip-path="${gazeClip}">
          <path d="M-11 0C-11-15.6 11-15.6 11 0C11 18-11 18-11 0Z" fill="#c67634" display="${open}" transform="${farLook} " />
          <path d="M-9.45-1C-9.45-15.8 9.45-15.8 9.45-1C9.45 13.2-9.45 13.2-9.45-1Z" fill="#181318" transform="${farLook} translate(0.6 1)" display="${open}" />
          <path d="M-7 -4.7a3.65 3.65 0 1 0 7.3 0a3.65 3.65 0 1 0 -7.3 0Z" fill="#fffdf6" display="${open}" transform="${farLook}${glint}" />
          </g>
          <path d="${upper}" fill="none" stroke="#332022" stroke-width="3.5" display="${open}" />
          <g display="${cheek}" clip-path="url(#daisy-opening)">
            <path d="${cheekEdge}L20 24H-20Z" fill="#e5a151"/>
            <path d="${cheekEdge}" stroke="#382224" stroke-width="3.3"/>
          </g>
          <g clip-path="url(#daisy-opening)" display="${moving}">
            <path d="${lidEdge}L26 -24H-26Z" fill="#e5a151"/>
            <path d="${lidEdge}" stroke="#382224" stroke-width="3.8"/>
          </g>
        <path d="${asleepLid}" stroke="#382224" stroke-width="4.3" display="${closed}" />
        </g>
        <g id="daisy-near-eye" transform="translate(153 93) rotate(17) scale(1.08 .89)" data-pivot="0 0">
          <path d="${eyeShape}" fill="#6f3927" stroke="#332022" stroke-width="3.1" display="${open}" />
          <g clip-path="${gazeClip}">
          <path d="M-11 0C-11-15.6 11-15.6 11 0C11 18-11 18-11 0Z" fill="#c67634" display="${open}" transform="${nearLook} " />
          <path d="M-9.45-1C-9.45-15.8 9.45-15.8 9.45-1C9.45 13.2-9.45 13.2-9.45-1Z" fill="#181318" transform="${nearLook} translate(-0.6 1)" display="${open}" />
          <path d="M-7 -4.7a3.65 3.65 0 1 0 7.3 0a3.65 3.65 0 1 0 -7.3 0Z" fill="#fffdf6" display="${open}" transform="${nearLook}${glint}" />
          </g>
          <path d="${upper}" fill="none" stroke="#332022" stroke-width="3.5" display="${open}" />
          <g display="${cheek}" clip-path="url(#daisy-opening)">
            <path d="${cheekEdge}L20 24H-20Z" fill="#e5a151"/>
            <path d="${cheekEdge}" stroke="#382224" stroke-width="3.3"/>
          </g>
          <g clip-path="url(#daisy-opening)" display="${moving}">
            <path d="${lidEdge}L26 -24H-26Z" fill="#e5a151"/>
            <path d="${lidEdge}" stroke="#382224" stroke-width="3.8"/>
          </g>
        <path d="${asleepLid}" stroke="#382224" stroke-width="4.3" display="${closed}" />
        </g>

        <path d="${art['eyes'][0]}" transform="${move(0,-.8*glad)+turn(2*glad,108,72)}" fill="#8b482a" />
      </g>
      </g>
      <g id="daisy-muzzle" transform="translate(113 132) rotate(-4)" data-pivot="0 0">
        <g id="daisy-jaw" data-pivot="13 14">
          <path d="${chinPath}" fill="#ffdda3" stroke-width="3"/>
          <g display="${gap?'inline':'none'}">
            <path d="${inside}" fill="#542632" stroke-width="3"/>
            <g clip-path="url(#daisy-mouth)">
              <g transform="${tongue}" stroke="none">
                <path d="M-21 19C-21 -6 -2 -5 2 -1C16 -6 23 4 24 18Z" fill="#ef8080"/>
                <path d="M0 -2Q3 -2 2 7Q1 10 0 -2" fill="#ae4558"/>
              </g>
            </g>
          </g>
        </g>
        <g id="daisy-treat" opacity="${treat}" transform="rotate(4) translate(-5 12)"></g>
        <path d="${lip}L23 -10Q1 -21 -26 -8Z" stroke="none" fill="#ffdda3" display="${treat?'inline':'none'}"/>
        <path d="${lip}M-9 ${11-6*gap}V-2" fill="none" stroke-width="3.1"/>
        <g id="daisy-nose" transform="translate(-9 ${-4-4*gap}) scale(.94 .94)" stroke="none">
        <path d="M-18-5C-18-14 18-14 18-5C18 2 6 10 0 10C-6 10-18 2-18-5Z" fill="#382326" stroke="#321e21" stroke-width="1.25" />
        <path d="M-12-5Q-9-11 6-7Q8-5 5-5Q-4-6-10-3Q-13-2-12-5" fill="#97716a" />

        </g>
      </g>
    </g>
  </g>
`;
}
