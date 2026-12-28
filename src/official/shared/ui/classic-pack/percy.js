// Percy • approved artwork in stage coordinates, before the shared dog offset.
const [S,B,R] = [
 {
  "tail": [
   "M213 235C241 230 243 255 295 256Q328 257 314 267C289 279 242 281 215 266Z",
   "M244 250Q264 260 299 259Q312 259 314 262Q273 274 244 250"
  ],
  "far-hind-leg": [
   "M165 207Q132 221 140 252C112 252 104 276 127 277L155 275L186 232Z",
   "M120 276Q116 269 126 264"
  ],
  "far-foreleg": [
   "M77 181Q64 202 71 227L66 254C42 261 42 287 61 286Q69 290 78 287Q101 290 102 276L110 224L122 183Z",
   "M61 286Q56 277 65 272M78 287Q73 278 81 273"
  ],
  "torso": [
   "M86 120C92 150 58 166 67 204C73 234 108 241 148 260Q187 279 246 253C267 207 209 175 200 128L192 101Z",
   "M68 197Q86 229 156 229L211 244L191 266Q165 267 143 256C101 237 71 232 68 197",
   "M81 212Q66 184 90 164L100 171Q77 184 81 212"
  ],
  "near-hind-leg": [
   "M198 218C220 173 281 197 273 242Q271 257 258 266Q264 283 242 284L204 285C186 284 182 261 205 258Q190 242 198 218Z",
   "M202 249Q246 266 263 221Q268 252 240 263Q251 266 253 274Q230 261 197 266L211 259Z",
   "M203 284Q199 276 208 272M218 285Q214 278 222 273"
  ],
  "near-foreleg": [
   "M139 199C133 211 144 237 143 262C118 270 117 294 138 293Q147 297 156 294Q182 296 181 279Q177 252 184 220Q188 207 184 196",
   "M138.6 212Q166 213 179 234Q187 208 182 194L141 188Z",
   "M138 293Q133 284 143 279M156 294Q151 285 160 280"
  ],
  "collar": [
   "M83 137Q139 168 202 127L209 145Q158 186 77 157Z",
   "M155 158Q169 155 181 150"
  ],
  "far-ear": [
   "M80 48C60 30 39 46 32 67C23 93 14 106 30 116Q54 132 64 104Z",
   "M29 95Q39 48 63 49Q41 62 29 95"
  ],
  "near-ear": [
   "M173 43C194 29 224 49 232 77C238 99 251 111 226 123C197 137 196 115 190 87Q185 56 173 43Z",
   "M183 45Q209 40 227 81Q213 59 197 59Q207 78 205 100Q198 68 183 45"
  ],
  "jaw": [
   "M62 111Q70 153 108 153Q143 154 158 112Z"
  ]
 },
 {
  "tail": [
   "M213 235C241 230 243 255 295 256Q328 257 314 267C289 279 242 281 215 266Z",
   "M244 250Q264 260 299 259Q312 259 314 262Q273 274 244 250"
  ],
  "far-hind-leg": [
   "M167 213C128 178 76 206 94 254C61 253 50 284 80 285Q145 287 156 269Q180 265 167 213Z",
   "M78 285Q74 276 83 272M94 285Q90 277 98 272"
  ],
  "far-foreleg": [
   "M118 149Q94 143 76 164L51 156C27 146 13 161 17 183Q20 198 32 196Q39 202 48 197Q59 198 61 186Q93 218 111 188L118 185Z",
   "M32 196Q27 191 30 183M48 197Q43 192 46 185"
  ],
  "torso": [
   "M108 107C102 141 78 169 85 215C92 269 135 282 189 278Q251 276 247 226C243 188 217 168 211 112Z",
   "M87 213Q113 265 221 239L199 275Q105 289 87 213",
   "M101 218Q87 185 110 159Q100 187 101 218"
  ],
  "near-hind-leg": [
   "M198 218C220 173 281 197 273 242Q271 257 258 266Q264 283 242 284L204 285C186 284 182 261 205 258Q190 242 198 218Z",
   "M202 249Q246 266 263 221Q268 252 240 263Q251 266 253 274Q230 261 197 266L211 259Z",
   "M203 284Q199 276 208 272M218 285Q214 278 222 273"
  ],
  "near-foreleg": [
   "M175 168Q171 180 162 184L142 178C117 170 108 187 111 203Q112 216 124 216Q131 221 140 217Q151 218 153 206Q189 235 204 197Q209 183 205 171",
   "M176 170Q200 176 203 193Q207 180 203 166L178 164Z",
   "M124 216Q120 211 123 203M140 217Q135 212 138 204"
  ],
  "collar": [
   "M99 119Q145 148 214 124L219 142Q162 171 93 145Z",
   "M155 148Q172 148 186 143"
  ],
  "far-ear": [
   "M80 48C60 30 39 46 32 67C23 93 14 106 30 116Q54 132 64 104Z",
   "M29 95Q39 48 63 49Q41 62 29 95"
  ],
  "near-ear": [
   "M173 43C194 29 224 49 232 77C238 99 251 111 226 123C197 137 196 115 190 87Q185 56 173 43Z",
   "M183 45Q209 40 227 81Q213 59 197 59Q207 78 205 100Q198 68 183 45"
  ],
  "jaw": [
   "M62 111Q70 153 108 153Q143 154 158 112Z"
  ]
 },
 {
  "tail": [
   "M259 240Q289 252 304 232C313 220 322 229 317 241Q302 266 261 268Z"
  ],
  "far-hind-leg": [
   "M239 212Q216 225 224 260Q198 267 207 278L265 277L280 235Z"
  ],
  "far-foreleg": [
   "M117 225Q77 244 46 252C22 249 9 261 11 277Q12 288 25 287Q32 292 43 289Q54 291 69 282L118 266Z",
   "M25 287Q21 279 29 274M43 289Q38 280 46 275"
  ],
  "torso": [
   "M101 210C143 202 159 153 230 164C285 171 306 222 287 257Q268 286 150 279L99 260Z",
   "M161 246L283 232Q294 285 154 277Z",
   "M197 176Q252 155 278 204Q246 173 197 176"
  ],
  "near-hind-leg": [
   "M223 242C219 204 275 189 289 229Q308 280 257 282L217 282C190 282 195 259 229 259Q223 253 223 242Z",
   "M231 251Q281 257 288 232Q293 276 243 276L229 276Q251 266 231 251",
   "M214 282Q211 274 219 271M229 282Q225 275 234 271"
  ],
  "near-foreleg": [
   "M194 218C238 232 228 279 206 286Q194 294 181 293Q169 298 160 293Q142 293 145 279L165 235",
   "M160 293Q155 285 164 280M181 293Q177 285 184 280"
  ],
  "collar": [
   "M151 191Q203 148 224 222Q226 234 221 249L204 251Q202 194 147 207Z"
  ],
  "far-ear": [
   "M80 48Q50 35 38 76C34 96 33 102 24 110Q10 122 42 124Q68 126 78 110Z",
   "M38 108Q39 62 63 52Q46 69 38 108"
  ],
  "near-ear": [
   "M173 43C201 26 217 64 216 93Q216 107 227 116C244 131 193 136 185 123Q178 116 185 87Q192 58 173 43Z",
   "M183 45Q203 40 212 84Q205 62 196 60Q202 80 191 108Q199 64 183 45"
  ],
  "jaw": [
   "M70 111Q105 149 149 111Z"
  ]
 }
];
const art = {
 "skull": "<path stroke=\"#1d1921\" stroke-width=\"3.9\" d=\"M52 81C53 39 83 24 128 24C177 24 207 41 209 82C212 126 181 151 126 151C69 151 48 124 52 81Z\"/>\n    <path fill=\"#222330\" d=\"M54 103Q134 164 207 86C206 128 172 150 126 150Q63 150 54 103\"/>\n    <path fill=\"#494b5c\" d=\"M78 46Q104 20 151 33Q108 32 78 46\"/>",
 "tongue": "<path fill=\"#f28d93\" stroke=\"#1d1921\" stroke-width=\"2.6\" d=\"M87 135Q94 126 106 130Q119 125 129 134C133 171 86 173 87 135Z\"/>\n     <path fill=\"#82566c\" d=\"M89 136Q93 131 100 132Q106 142 91 144ZM111 131Q123 129 127 136L126 144Q112 144 111 131M106 150C102 143 113 140 116 151Q111 156 106 150Z\"/>\n     <path stroke=\"#ac4958\" stroke-width=\"2.1\" fill=\"none\" d=\"M106 131Q109 136 107 140\"/>",
 "muzzle": "<path stroke=\"#1d1921\" stroke-width=\"3\" fill=\"#56535e\" d=\"M61 112C62 101 84 91 108 91C134 91 153 100 159 109C162 116 143 135 106 124C81 133 59 127 61 112Z\"/>\n    <path stroke=\"#1d1921\" stroke-width=\"2.9\" fill=\"none\" d=\"M104 111Q104 120 106 124\"/>\n    <path fill=\"#18161c\" d=\"M82 103C82 92 126 92 126 103C126 111 111 118 104 118C96 118 82 111 82 103Z\"/>\n    <path fill=\"#897c80\" d=\"M88 104Q90 97 110 100Q114 102 108 102Q97 102 91 106Q87 107 88 104\"/>\n    <path fill=\"#1d1921\" d=\"M135 111a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M129 117a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0 -3.4 0\"/>",
 "far-eye": "<path d=\"M-13.8 1C-13.8-20.8 13.8-20.8 13.8 1C13.8 21-13.8 21-13.8 1Z\" fill=\"#904523\" stroke=\"#1d1921\" stroke-width=\"3.1\"/>\n          <path d=\"M-11 0C-11-15.6 11-15.6 11 0C11 18-11 18-11 0Z\" fill=\"#ffb348\"/>\n          <path d=\"M-9.45-1C-9.45-15.8 9.45-15.8 9.45-1C9.45 13.2-9.45 13.2-9.45-1Z\" fill=\"#181318\" transform=\"translate(0.6 1)\"/>\n          <path d=\"M-6.35 -4.7a3.65 3.65 0 1 0 7.3 0a3.65 3.65 0 1 0 -7.3 0Z\" fill=\"#fffdf6\"/>\n          <path d=\"M-13.8 1C-13.8-20.8 13.8-20.8 13.8 1\" fill=\"none\" stroke=\"#1d1921\" stroke-width=\"3.5\"/>",
 "near-eye": "<path d=\"M-13.8 1C-13.8-20.8 13.8-20.8 13.8 1C13.8 21-13.8 21-13.8 1Z\" fill=\"#904523\" stroke=\"#1d1921\" stroke-width=\"3.1\"/>\n          <path d=\"M-11 0C-11-15.6 11-15.6 11 0C11 18-11 18-11 0Z\" fill=\"#ffb348\"/>\n          <path d=\"M-9.45-1C-9.45-15.8 9.45-15.8 9.45-1C9.45 13.2-9.45 13.2-9.45-1Z\" fill=\"#181318\" transform=\"translate(-0.6 1)\"/>\n          <path d=\"M-7.55 -4.7a3.65 3.65 0 1 0 7.3 0a3.65 3.65 0 1 0 -7.3 0Z\" fill=\"#fffdf6\"/>\n          <path d=\"M-13.8 1C-13.8-20.8 13.8-20.8 13.8 1\" fill=\"none\" stroke=\"#1d1921\" stroke-width=\"3.5\"/>",
 "tag": "<circle r=\"12\" fill=\"#e8e4dc\" stroke=\"#1d1921\" stroke-width=\"2.6\"/>\n   <path fill=\"none\" stroke=\"#484451\" stroke-width=\"2.8\" d=\"M-3 5V-5H1C7-5 7 2 1 2H-3\"/>",
 "brow": "<path transform=\"translate(1 -4)\" fill=\"#a38873\" d=\"M67 61Q73 48 89 50C95 51 94 57 89 57Q77 55 67 61M140 53C147 47 164 51 170 63Q158 56 145 59Q137 60 140 53\"/>"
};
const duration=14;
const ink='#1d1921', coat='#30313f', shade='#222330', light='#494b5c';
const mix=(a,b,t)=>a+(b-a)*t;
function ease(v){v=Math.min(1,Math.max(0,v));return v*v*(3-2*v)}
const tr=(x,y)=>`translate(${x} ${y})`, rot=(a,x,y)=>`rotate(${a} ${x} ${y})`;
function group(id,tf,body,pivot=''){
 return `<g id="percy-${id}" transform="${tf||'translate(0 0)'}" data-pivot="${pivot}">${body}</g>`;
}
const path=(d,f,w=0,tf='',on=true)=>`<path d="${d}" fill="${f}" stroke="${w?ink:'none'}" stroke-width="${w}" transform="${tf||'translate(0 0)'}" display="${on?'inline':'none'}"/>`;
// Convert corresponding contour sections to cubic curves, splitting only at joint landmarks.
function curve(d,split=[]){
 let x,y,i=0,pts=[];
 for(const token of d.match(/[MLQC][^MLQCZ]*/g)){
  const [a,b,c,e,f,g]=token.slice(1).trim().split(/\s+/).map(Number);
  if(token[0]==='M'){pts.push([a,b]);x=a;y=b;continue}
  let p=token[0]==='C'?[a,b,c,e,f,g]:token[0]==='Q'?[mix(x,a,2/3),mix(y,b,2/3),mix(c,a,2/3),mix(e,b,2/3),c,e]:[x,y,a,b,a,b];
  if(split.includes(i)){
   let [u,v,w,z,j,k]=p;
   let l=(x+2*u+w)/4,m=(y+2*v+z)/4,r=(u+2*w+j)/4,s=(v+2*z+k)/4;
   pts.push([(x+u)/2,(y+v)/2,l,m,(l+r)/2,(m+s)/2]);p=[r,s,(w+j)/2,(z+k)/2,j,k];
  }
  pts.push(p);x=p[4];y=p[5];i++;
 }
 return pts
}
function between(a,b,v,sa=[],sb=[]){
 if(v<=0)return a;if(v>=1)return b;
 let A=curve(a,sa),D=curve(b,sb);
 if(A.length!==D.length)throw Error(a+' / '+b);
 return A.map((p,i)=>(p.length===2?'M':'C')+p.map((n,j)=>+mix(n,D[i][j],v).toFixed(4)).join(' ')).join('')+(a.endsWith('Z')?'Z':'')
}
const toe=(a,b,v)=>a.replace(/-?[\d.]+/g,((i)=>n=>mix(+n,+b.match(/-?[\d.]+/g)[i++],v))(0));
const mid=(a,m,b,v,sa=[],sb=[])=>v<.5?between(a,m,v*2,sa):between(m,b,2*v-1,[],sb);
// Rest contours are traversed in the same direction as their seated counterparts.
const restTorso=R.torso[0],restFront=R["near-foreleg"][0];
R.torso[1]=R.torso[1].replace('Z','L161 246Z');
R.torso[0]='M101 210L99 260L150 279Q268 286 287 257C306 222 285 171 230 164C159 153 143 202 101 210Z';
R['near-foreleg'][0]='M165 235L145 279Q142 293 160 293Q169 298 181 293Q194 294 206 286C228 279 238 232 194 218';
const chestLow='M77 186C64 218 74 246 104 258Q125 268 163 269Q209 278 253 248C264 171 239 119 172 132Q119 142 77 186Z';
function cross(b,d,draw,splits=[]){
 if(!b||!d)return draw(b,d);
 // Keep the subdivided joint landmarks even at the full extension.
 const v=Math.min(1-Number.EPSILON,b+d),a=draw(v,0),z=draw(0,v);
 let i=0;
 const paths=[...z.matchAll(/ d="([^"]+)"/g)];
 return a.replace(/ d="([^"]+)"/g,(_,p)=>{
  const q=paths[i][1],split=splits[i++]||[];
  return ` d="${between(p,q,d/(b+d),[],split)}"`
 })
}
function chest(b,d,breath){
 if(b&&d)return cross(b,d,(u,v)=>chest(u,v,breath));
 const key='torso', a=S[key],z=R[key];
 let body=d===1?restTorso:d?mid(a[0],chestLow,z[0],d):between(a[0],B.torso[0],b,[],[3]);
 let shadow=d?between(a[1],z[1],d,[],[0,1]):between(a[1],B.torso[1],b,[],[0,2]);
 let gleam=d?between(a[2],z[2],d,[],[0]):between(a[2],B.torso[2],b,[],[0]);
 return group(key,`translate(0 267) scale(1 ${1+breath}) translate(0 -267)`,path(body,coat,3.8-.1*Math.max(b,d))+path(shadow,shade)+path(gleam,light),'161 187')
}
// Elbows fold on a separate beat. Keep the planted near toes still through the first bend.
function legs(b,d,far,paddle,depth=d){
 if(b&&d)return cross(b,d,(u,v)=>legs(u,v,far,paddle,d),[far?[5]:[0,1]]);
 const k=far?'far-foreleg':'near-foreleg',a=S[k],z=d?R[k]:B[k],v=d||b;
 let outline;
 if(far){
  const bend='M94 163Q74 175 69 196L43 213C22 213 16 235 26 246Q31 256 43 253Q52 258 60 253Q72 252 76 238Q93 227 104 209L121 176Z';
  outline=d?between(a[0],z[0],v,[],[0]):mid(a[0],bend,z[0],v,[5]);
 }else{
  const bend='M152 184Q148 200 151 217Q153 225 126 235C103 236 101 260 113 266Q120 272 126 269Q134 274 142 269Q150 269 156 260Q192 242 191 218Q194 194 187 181';
  const tucked='M176 222Q182 249 150 273C135 279 134 292 151.2 293Q161 298 171 293.4Q192 294 196.4 283.6Q201 257 201 241Q201 225 192 214';
  const fold='M155 205Q162 231 144 263C122 269 118 291 138 293Q147 298 156 294Q181 296 182 280Q184 257 191 234Q194 214 183 202';
  outline=d===1?restFront:d?(v<.5?between(a[0],fold,2*v):v<.8?between(fold,tucked,(v-.5)/.3):between(tucked,z[0],(v-.8)/.2,[],[4])):mid(a[0],bend,z[0],v,[0,1]);
 }
 let toes=toe(a.at(-1),z.at(-1),v);
 if(b>0)toes=mid(a.at(-1),far?'M43 253Q38 247 42 240M60 253Q55 247 59 241':'M126 269Q121 263 125 257M142 269Q137 263 142 257',z.at(-1),b);
 if(d&&!far)toes=toe(a.at(-1),z.at(-1),Math.max(0,2*d-1));
 let top=far?'':path(d?between(a[1],'M151 207Q164 207 180 207Q178 205 174 203L159 204Z',ease(d/.42)):mid(a[1],'M152 198Q179 200 189 218Q193 194 186 179L154 179Z',z[1],b),coat,0,'',depth<.42);
 return group(k,far?rot(paddle,97,171):rot(paddle,188,177),path(outline,far?shade:'#404252',far?3.7:3.8-.1*v)+top+path(toes,'none',2.8-.1*v),far?'92 186':'159 195')
}
// The projected base travels behind the rump. Rotate the original contour
// through the hidden centre rather than flipping it or scaling through zero.
function beatTail({beating,sweep,raise},wag,side){
 const s=1-beating*(1-sweep);
 const arc=Math.sin(Math.PI*(s+.37*s*(1-s*s))/2);
 const turn=88*(1-arc);
 const up=raise*beating*ease(s/.48);
 const rootX=213-47*(1-arc)+21*up*up;
 const rootY=250-11*(1-arc)-17*up;
 const angle=-turn-69*up;
 const quiet=1-beating;
 return tr(rootX,rootY)+rot(angle,0,0)+tr(-213,-250)+
  `translate(227 246) rotate(${-17*side*quiet}) scale(${1+wag*quiet} 1) translate(-227 -246)`
}
function rear(b,h,wag,side,c){
 const tail='tail',far='far-hind-leg';
 const draw=(k,j,sa=[],sb=[])=>between(S[k][j],R[k][j],h,sa,sb);
 const fold=b&&h?between(between(S[far][0],B[far][0],b),R[far][0],h):between(S[far][0],(h?R:B)[far][0],h||b);
 const marks=b===0?toe(S[far][1],'M215 272Q209 267 223 265',h):between(S[far][1]+'M121 276Q120 270 126 264',B[far][1],b);
 const beat=c.beating*(1-h);
 const tf=beat?beatTail({...c,beating:beat},wag,side):`translate(227 246) rotate(${-17*side}) scale(${1+wag} 1) translate(-227 -246)`;
 // Bend the distal section in the same local frame as its highlight.
 const lag=beat?7*beat*Math.sin(Math.PI*c.raise)*ease(c.sweep/.48):0;
 function follow(d){
  if(!lag)return d;
  return d.replace(/([\d.]+) ([\d.]+)/g,(_,x,y)=>{
   const a=lag*ease((x-240)/72)*Math.PI/180;
   return `${266+(x-266)*Math.cos(a)-(y-261)*Math.sin(a)} ${261+(x-266)*Math.sin(a)+(y-261)*Math.cos(a)}`
  })
 }
 return group(tail,tf,path(follow(draw(tail,0)),shade,3.7)+path(follow(between(S.tail[1],'M278 248Q279 248 280 248Q280 249 279 249Q278 249 278 248',h)),coat,0,'',h<1),'227 246')+
 group(far,tr(0,-13*Math.sin(Math.PI*b)),path(fold,shade,3.6+.1*(b||h))+path(marks,'none',2.6+.1*b,'',h<.15),'171 232')
}
function haunch(h,lift){
 const k='near-hind-leg',a=S[k],z=R[k];
 const rise=rot(-10*lift,205+10*h,283);
 const arch=between(a[0],z[0],h,[],[1]);
 return group(k,'',path(arch,coat,3.8-.1*h,rise)+path(between(a[1],z[1],h,[],[1]),shade,0,rise)+path(toe(a[2],z[2],h),'none',2.6+.1*h,rise),'229 230')
}
function gear(b,d,swing,band){
 const a=S.collar;
 return group('collar',tr(39*band,-9*band),path(d?between(between(a[0],B.collar[0],b),R.collar[0],d,[1]):between(a[0],B.collar[0],b),'#ff8125',3.5)+path(d?between(between(a[1],B.collar[1],b),'M196 200Q197 201 199 202',d):between(a[1],B.collar[1],b),'none',3,'',d<.82).replace(ink,"#ffbf67"),'141 147')+
 group('tag',tr(134+b+26*d,171-12*b+49*d)+rot(6-13*b+12*d,0,0)+rot(swing,0,-11),art.tag,'0 -11')
}
function eye(far,open,gaze,c){
 const key=far?'far-eye':'near-eye',tf=far?'translate(83 73) rotate(-6) scale(.95 1)':'translate(154 74) rotate(8) scale(1.06)';
 // Sweep the coat across a stationary eye. The lower rim tucks under
 // the closed line in the last part of the blink.
 const lid=1-open, edge=mix(-19,2,lid), bow=mix(-3,12,lid);
 const opening='M-13.8 1C-13.8-20.8 13.8-20.8 13.8 1C13.8 21-13.8 21-13.8 1Z';
 const line=`M-14 ${edge}Q-2 ${edge+bow} 14 ${edge}`;
 const rim=18-16*ease((lid-.46)/.39);
 const clips=`<defs><clipPath id="percy-${key}-socket"><path d="${opening}"/></clipPath><clipPath id="percy-${key}-reveal"><path d="M-18 ${edge-1}H-14Q-2 ${edge+bow-1} 14 ${edge-1}H18V${rim}H14Q-2 ${rim+12} -14 ${rim}H-18Z"/></clipPath></defs>`;
 let idx=0;
 const shapes=art[key].replace(/<path[^>]+\/>/g,p=>{
  const i=idx++,glint=i===3?(c.glint??0):0;
  const offset=i>=1&&i<=3?tr(5*c.lookX-gaze+2*glint,5*c.lookY-gaze*1.5+3*glint):'';
  return (i===1?`<g clip-path="${c.lookX||c.lookY?'url(#percy-'+key+'-socket)':'none'}">`:'')+p.replace(/( transform="([^"]+)")?\s*\/>$/,(_,a,t)=>` transform="${offset}${t||'translate(0 0)'}"/>`)+(i===3?'</g>':'')
 });
 // The lower cheek rises into a curved squint when he beams.
 const joy=c.glad*(1-lid), h=23-20*joy;
 const cheek=`M-18 ${h+5}Q0 ${h-14} 18 ${h+5}`;
 const beam=`<g display="${joy?'inline':'none'}">${path(cheek+'V19H-18Z',coat)}${path(`M-13 ${h}Q0 ${h-10} 13 ${h}`,'none',4)}</g>`;
 const shutter=path(line+'V-24H-14Z',coat)+path(line,'none',3.8);
 return group(key,tf,clips+`<g display="${lid>=.80?'none':'inline'}" clip-path="url(#percy-${key}-reveal)">${shapes}</g><g display="${lid>=.80?'none':'inline'}" clip-path="url(#percy-${key}-socket)">${shutter}</g>`+path('M-14 2Q-2 14 14 2','none',3.8,'',lid>=.80)+beam,'0 0')
}
function face(x,y,angle,b,d,pool,flop,lick,open,gaze,c){
 const {mouth:m,glad:g,treat}=c;
 const base=between(S.jaw[0],R.jaw[0],d,[],[0]);
 const grin=between(base,'M57 106Q73 151 106 153Q148 152 165 101Z',g,d===1?[0]:[]);
 const jaw=between(grin,'M63 105Q68 174 107 174Q149 174 157 106Z',m,d===1&&!g?[0]:[]);
 const cheeks=path('M56 111Q59 103 68 104M153 104Q162 98 167 105','none',3.2,'',g>0);
 const smile=group('smile',tr(0,-4*b+7*d),`<g opacity="${g*(1-m)}">${cheeks}</g>`);
 const catchPoint=`<g id="percy-treat" transform="${tr(...LIPS)}" opacity="${treat}"></g>`;
 function ear(k,split,pivot){
  const a=S[k],z=R[k];
  return group(k,rot(flop+(k==='far-ear'?7:-8)*g,...pivot),path(between(a[0],z[0],pool,[split]),shade,3.8-.1*pool)+path(between(a[1],z[1],pool),light),pivot.join(' '))
 }
 const tongue=group('tongue',tr(6+46*d+8*g,17+36*d+13*m+3*g)+rot(6*d,63,75)+`scale(${.94-.39*d} ${.87-.32*d})`+rot(lick-19*g,108,131),art.tongue,'108 131');
 return group('head',tr(x,y)+`scale(1 ${1-.075*pool})`+rot(angle,132,128),
 ear('far-ear',1,[68,51])+group('skull','',art.skull)+ear('near-ear',1,[181,50])+
 group('eyes',tr(0,-4*b),eye(true,open,gaze,c)+eye(false,open,gaze,c)+group('brows',tr(0,-5*g),art.brow))+
 group('jaw',tr(0,-3*b+7*d),path(jaw,'#3c1d2a',3.3)+`<g opacity="${m}">${path('M78 120Q107 109 137 120Q131 157 105 156Q81 153 78 120Z','#251622')}${path('M82 148Q106 128 134 149Q108 177 82 148Z','#b54961')}</g>`+tongue,'154 115')+
 catchPoint+smile+group('muzzle',tr(0,-4*b+7*d-5*m-2*g)+(g?rot(-3*g,106,111):''),art.muzzle,'111 108'),'132 128')
}
export function channels(t){
 t=((t%duration)+duration)%duration;
 const ramp=(a,b)=>ease((t-a)/(b-a)),hold=(a,b,c,d)=>ramp(a,b)-ramp(c,d);
 const pulse=(a,b,c)=>hold(a,b,b,c);
 // Seat, balance, bow and rise each have their own timing. The head leads on waking.
 const beg=hold(1.31,1.93,4.29,4.93),down=hold(6.34,7.65,11.83,13.08);
 const hip=hold(7.02,7.64,11.85,12.48);
 const fore=hold(6.25,7.33,12.01,13.04);
 const arm=hold(1.36,1.94,4.32,4.89);
 const lag=hold(1.43,2,4.26,4.83);
 const wob=hold(2,2.25,3.88,4.2)*Math.sin((t-2)*6.6);
 const bob=hold(2,2.23,3.9,4.2)*Math.sin((t-2)*6.6-1);
 const prep=pulse(1.15,1.34,1.58)+pulse(4.63,4.9,5.1);
 const settle=pulse(1.64,1.86,2)-pulse(4.25,4.52,4.88);
 const nod=pulse(5.13,5.75,6.23);
 const sleep=hold(8,8.48,11.12,11.5)*Math.sin((t-8)*2.08);
 const start=hold(0,.25,.8,1.18)*Math.sin(t*4.6)+pulse(13.2,13.6,14);
 const twitch=pulse(9.86,9.96,10.17);
 const pool=hold(7.51,8,11.54,11.98);
 const lowering=hold(6.32,7.64,11.71,13);
 const dip=pulse(6.41,7.08,7.81)+pulse(11.68,12.26,13.1);
 const push=pulse(12.55,13,13.2);
 const tip=hold(1.21,1.89,4.23,4.86);
 const x=15*tip+1*wob+7*settle-3*prep+down+24*(lowering-pool)-19*dip-5*nod;
 const y=-12*tip+5*prep+2*bob+8*nod+138*lowering+11*pool-2*sleep-2*start-3*push;
 const angle=4+7*tip-1.5*wob+3*settle-7*nod-6*lowering-8*dip+2*push;
 const blink=pulse(.41,.50,.59)+pulse(4.78,4.867,4.955)+pulse(5.60,5.70,5.79)+hold(7.14,7.34,11.61,11.80)+pulse(11.91,12,12.09);
 const wag=.018*start-.14*(hold(.15,.4,1.61,2)+hold(2,2.23,3.83,4.2))*(.5-.5*Math.cos(12*t))-.12*twitch;
 const ears=3*start+4*bob+6*settle+6*twitch-5*dip;
 const neck=hold(6.34,7.68,11.75,13.05);
 const breath=.018*start+.04*sleep-.027*prep+.015*bob;
 const rock=pulse(6.47,7.06,7.52)+pulse(11.87,12.43,13.05);
 // Hold the hips and both hind feet on the floor while the upper body rocks.

 const paddle=hold(2,2.22,3.92,4.2)*Math.sin(6.6*(t-2)-.42);
 const front=hold(6.35,7.68,11.78,13.02);
 return {beg,down,hip,fore,arm,lag,wob,tip,x,y,angle,lowering,pool,ears,blink,neck,breath,rock,paddle,front,
  filmSweep:wag,beating:0,sweep:0,raise:0,hind:hold(1.4,1.77,4.43,4.82),swing:9*bob-11*dip+10*settle,
  band:hold(6.98,7.37,11.94,12.30)*(1-pool),lick:-13*wob+8*settle+4*dip,gaze:hold(.95,1.24,1.75,2)+.6*bob,
  mouth:0,glad:0,lookX:0,lookY:0,tilt:0,lift:0,wag:0,lid:0,treat:0}
}
export const NECK=[132,128], LIPS=[107,132];
function turn(a,x,y){
 const r=a*Math.PI/180,C=Math.cos(r),S=Math.sin(r);
 return [C,S,-S,C,x-C*x+S*y,y-S*x-C*y]
}
function mul([a,b,c,d,e,f],[g,h,i,j,k,l]){
 return [a*g+c*h,b*g+d*h,a*i+c*j,b*i+d*j,a*k+c*l+e,b*k+d*l+f]
}
export function headPlace(c){
 return [[1,0,0,1,-6,0],turn(4*c.wob,204,259),
  [1,0,0,1-.075*c.pool,c.x,c.y+c.lift],turn(c.angle+c.tilt,...NECK)].reduce(mul)
}
export function figure(c){
 const {beg,down,hip,fore,arm,lag,wob,tip,x,y,angle,lowering,pool,ears,blink,neck,breath,rock,paddle,front,
  filmSweep,hind,swing,band,lick,gaze,mouth,glad,lookX,lookY,tilt,lift,wag,lid,treat}=c;
 const sway=rot(4*wob,204,259);
 const collar=group('neck',tr(0,.62*lift)+rot(.48*tilt,138,146+65*neck),gear(beg,neck,swing-.4*tilt,band));
 const limbs=rear(hind,hip,filmSweep-.19*Math.abs(wag),wag,c)+
  group('upper',sway,legs(arm,fore,true,18*paddle)+chest(beg,down,breath))+
  haunch(hip,rock)+group('balance',sway,legs(lag,front,false,-19*paddle)+collar);
 const head=face(x,y+lift,angle+tilt,tip,lowering,pool,ears,lick, (1-blink)*(1-lid),gaze,c);
 return `<g fill="#30313f" stroke-linecap="round" stroke-linejoin="round"><ellipse id="percy-contact" cx="168" cy="282" rx="${133+17*hip}" ry="12" fill="#48293a23"/>${group('dog','translate(-6 0)',limbs+group("look",sway,head))}</g>`;
}
