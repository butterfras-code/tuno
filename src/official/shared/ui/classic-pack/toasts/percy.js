// Classic Percy's super toast: wrestling his pig. Time in ms. The rig is his sitting figure; what it cannot do is drawn here.
import * as rig from '../percy.js'
const {sin,cos,PI}=Math, D=PI/180, clamp=x=>Math.max(0,Math.min(1,x)), ease=x=>clamp(x)**2*(3-2*clamp(x))
function clock(ms){
 const t=ms/1000,r=(a,b)=>ease((t-a)/(b-a)),h=(a,b,c,d)=>r(a,b)-r(c,d),b=(a,m,z)=>h(a,m,m,z)
 function key(...v){let x=v[1];for(let i=2;i<v.length;i+=2)x+=(v[i+1]-v[i-1])*r(v[i-2],v[i]);return x}
 return {t,r,h,b,key}
}
const T=(x,y,a=0,z=1)=>`translate(${x} ${y}) rotate(${a}) scale(${z})`, R=(a,x,y)=>`rotate(${a} ${x} ${y})`
const g=(id,body,tr='',show=true)=>`<g id="${name}-${id}" transform="${tr}" display="${show?'inline':'none'}">${body}</g>`
const path=(d,f='none',w=0,c=ink)=>`<path d="${d}" fill="${f}" stroke="${w?c:'none'}" stroke-width="${w}"/>`
const dot=(x,y,r,f,ry=r)=>`<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${ry}" fill="${f}"/>`
function svg(body,view='seat'){return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${BOX.join(' ')}" data-drawing="classic/${name}/${view}" fill="none" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`}
function part(s,id,fn=x=>x){
 const a=s.search(new RegExp('<g [^>]*id="'+name+'-'+id+'"')),re=/<\/?g[ >]/g;re.lastIndex=a;let k=0,m
 if(a<0)throw Error(id)
 do{m=re.exec(s);k+=m[0][1]=='/'?-1:1}while(k)
 const end=re.lastIndex,sub=s.slice(a,end)
 return arguments.length===2?sub:s.slice(0,a)+fn(sub)+s.slice(end)
}
function place(s,tr){return s.replace(/^<g[^>]*>/,v=>v.includes('transform=')?v.replace(/transform="[^"]*"/,'transform="'+tr+'"'):v.replace('<g','<g transform="'+tr+'"'))}
const inner=s=>s.slice(s.indexOf('>')+1,s.lastIndexOf('</g>'))
const blend=(a,b,u)=>{let i=0,re=/-?(?:\d*\.)?\d+/g,v=b.match(re);return a.replace(re,x=>(+x+(+v[i++]-x)*u)+' ')}

const art={
  "tail3": "<g id=\"percy-tail\" transform=\"\"><path d=\"M332 244Q425 286 462 259Q477 253 475 266Q456 301 335 276Z\" fill=\"#222330\" stroke=\"#1d1921\" stroke-width=\"3.9\"/></g>",
  "far-hind-leg3": "<g id=\"percy-far-hind-leg\" transform=\"translate(302 205) rotate(-30) scale(1)\"><path d=\"M-34 13C-55 -28 -34 -82 -9 -86Q6 -90 25 -70L58 -42L76 -77L104 -63Q92 -18 70 -6Q55 2 13 -26Q20 0 5 13\" fill=\"#222330\" stroke=\"#1d1921\" stroke-width=\"3.9\"/><g id=\"percy-far-hind-paw\" transform=\"translate(90 -70) rotate(28) scale(1)\"><path d=\"M-20 10C-23 0 -23 -21 -12 -21Q-6 -30 4 -25Q17 -29 20 -17C31 -8 24 17 11 22Q-10 29 -20 10Z\" fill=\"#222330\" stroke=\"#1d1921\" stroke-width=\"3.6\"/><path d=\"M-11 8Q-10 -2 -2 -2Q10 -2 11 9Q9 16 -2 15Q-13 16 -11 8\" fill=\"#977979\" stroke=\"none\" stroke-width=\"0\"/><ellipse cx=\"-12\" cy=\"-10\" rx=\"4\" ry=\"5\" fill=\"#977979\" stroke=\"none\" stroke-width=\"0\"/><ellipse cx=\"0\" cy=\"-15\" rx=\"4\" ry=\"5\" fill=\"#977979\" stroke=\"none\" stroke-width=\"0\"/><ellipse cx=\"12\" cy=\"-9\" rx=\"4\" ry=\"5\" fill=\"#977979\" stroke=\"none\" stroke-width=\"0\"/></g></g>",
  "torso3": "<g id=\"percy-torso\" transform=\"\"><path d=\"M117 235C132 194 155 145 208 151C252 156 251 198 287 184C332 166 373 192 373 237C373 283 344 296 307 290Q274 279 244 290C184 310 119 290 117 235Z\" fill=\"#30313f\" stroke=\"#1d1921\" stroke-width=\"4\"/><path d=\"M138 269Q185 295 244 279Q270 270 305 280Q340 290 365 263Q353 296 307 288Q272 277 244 288Q172 307 138 269\" fill=\"#222330\" stroke=\"none\" stroke-width=\"0\"/><path d=\"M160 189Q183 143 228 164Q188 159 160 189\" fill=\"#494b5c\" stroke=\"none\" stroke-width=\"0\"/></g>",
  "near-hind-leg3": "<g id=\"percy-near-hind-leg\" transform=\"translate(317 257) rotate(2) scale(1)\"><path d=\"M-34 13C-55 -28 -34 -82 -9 -86Q6 -90 25 -70L58 -42L76 -77L104 -63Q92 -18 70 -6Q55 2 13 -26Q20 0 5 13\" fill=\"#30313f\" stroke=\"#1d1921\" stroke-width=\"3.9\"/><g id=\"percy-hind-paw\" transform=\"translate(90 -70) rotate(28) scale(1)\"><path d=\"M-20 10C-23 0 -23 -21 -12 -21Q-6 -30 4 -25Q17 -29 20 -17C31 -8 24 17 11 22Q-10 29 -20 10Z\" fill=\"#30313f\" stroke=\"#1d1921\" stroke-width=\"3.6\"/><path d=\"M-11 8Q-10 -2 -2 -2Q10 -2 11 9Q9 16 -2 15Q-13 16 -11 8\" fill=\"#977979\" stroke=\"none\" stroke-width=\"0\"/><ellipse cx=\"-12\" cy=\"-10\" rx=\"4\" ry=\"5\" fill=\"#977979\" stroke=\"none\" stroke-width=\"0\"/><ellipse cx=\"0\" cy=\"-15\" rx=\"4\" ry=\"5\" fill=\"#977979\" stroke=\"none\" stroke-width=\"0\"/><ellipse cx=\"12\" cy=\"-9\" rx=\"4\" ry=\"5\" fill=\"#977979\" stroke=\"none\" stroke-width=\"0\"/></g></g>",
  "far-ear3": "<g id=\"percy-far-ear\" transform=\"\"><path d=\"M144 244Q230 240 190 286Q141 305 121 275Z\" fill=\"#222330\" stroke=\"#1d1921\" stroke-width=\"3.7\"/></g>",
  "neck3": "<g id=\"percy-neck\" transform=\"\"><path d=\"M91 225Q121 144 195 171L165 269L122 272Z\" fill=\"#30313f\" stroke=\"none\" stroke-width=\"0\"/><g id=\"percy-collar\" transform=\"\"><path d=\"M141 166Q197 210 146 269L166 278Q220 217 161 156Z\" fill=\"#ff821c\" stroke=\"#1d1921\" stroke-width=\"3.6\"/></g><g id=\"percy-tag\" transform=\"translate(175 271) rotate(20) scale(1)\" data-pivot=\"0 -11\"><circle r=\"12\" fill=\"#e8e4dc\" stroke=\"#1d1921\" stroke-width=\"2.6\"/><path fill=\"none\" stroke=\"#484451\" stroke-width=\"2.8\" d=\"M-3 5V-5H1C7-5 7 2 1 2H-3\"/></g></g>",
  "head3": "<g id=\"percy-head\" transform=\"\"><g id=\"percy-portrait\" transform=\"translate(96 227) rotate(19) scale(1) translate(-108 -228)\"><g id=\"percy-skull\" transform=\"\"><path d=\"M29 226C29 183 67 163 114 166C157 168 187 192 186 230C185 274 150 289 106 290C58 292 27 271 29 226Z\" fill=\"#30313f\" stroke=\"#1d1921\" stroke-width=\"4\"/><path d=\"M32 238Q52 287 151 281C100 301 38 282 32 238\" fill=\"#222330\" stroke=\"none\" stroke-width=\"0\"/><path d=\"M42 218Q44 186 87 179Q56 190 42 218\" fill=\"#494b5c\" stroke=\"none\" stroke-width=\"0\"/></g><g id=\"percy-eyes\" transform=\"translate(0 0)\" data-pivot=\"\"><g id=\"percy-far-eye\" transform=\"translate(141 240) rotate(174) scale(.94 1)\" data-pivot=\"0 0\"><defs><clipPath id=\"percy-far-eye-socket\"><path d=\"M-13.8 1C-13.8-20.8 13.8-20.8 13.8 1C13.8 21-13.8 21-13.8 1Z\"/></clipPath><clipPath id=\"percy-far-eye-reveal\"><path d=\"M-18 -20H-14Q-2 -23 14 -20H18V18H14Q-2 30 -14 18H-18Z\"/></clipPath></defs><g display=\"inline\" clip-path=\"url(#percy-far-eye-reveal)\"><path d=\"M-13.8 1C-13.8-20.8 13.8-20.8 13.8 1C13.8 21-13.8 21-13.8 1Z\" fill=\"#904523\" stroke=\"#1d1921\" stroke-width=\"3.1\" transform=\"translate(0 0)\"/><g clip-path=\"url(#percy-far-eye-socket)\"><path d=\"M-11 0C-11-15.6 11-15.6 11 0C11 18-11 18-11 0Z\" fill=\"#ffb348\" transform=\"translate(-1.5 5)translate(0 0)\"/><path d=\"M-9.45-1C-9.45-15.8 9.45-15.8 9.45-1C9.45 13.2-9.45 13.2-9.45-1Z\" fill=\"#181318\" transform=\"translate(-1.5 5)translate(0.6 1)\"/><path d=\"M-3.5 0a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0Z\" fill=\"#fffdf6\" transform=\"translate(3 9)\"/></g><path d=\"M-13.8 1C-13.8-20.8 13.8-20.8 13.8 1\" fill=\"none\" stroke=\"#1d1921\" stroke-width=\"3.5\" transform=\"translate(0 0)\"/></g><g display=\"inline\" clip-path=\"url(#percy-far-eye-socket)\"><path d=\"M-14 -19Q-2 -22 14 -19V-24H-14Z\" fill=\"#30313f\" stroke=\"none\" stroke-width=\"0\" transform=\"translate(0 0)\" display=\"inline\"/><path d=\"M-14 -19Q-2 -22 14 -19\" fill=\"none\" stroke=\"#1d1921\" stroke-width=\"3.8\" transform=\"translate(0 0)\" display=\"inline\"/></g><path d=\"M-14 2Q-2 14 14 2\" fill=\"none\" stroke=\"#1d1921\" stroke-width=\"3.8\" transform=\"translate(0 0)\" display=\"none\"/><g display=\"none\"><path d=\"M-18 28Q0 9 18 28V19H-18Z\" fill=\"#30313f\" stroke=\"none\" stroke-width=\"0\" transform=\"translate(0 0)\" display=\"inline\"/><path d=\"M-13 23Q0 13 13 23\" fill=\"none\" stroke=\"#1d1921\" stroke-width=\"4\" transform=\"translate(0 0)\" display=\"inline\"/></g></g><g id=\"percy-near-eye\" transform=\"translate(73 238) rotate(186) scale(1.03)\" data-pivot=\"0 0\"><defs><clipPath id=\"percy-near-eye-socket\"><path d=\"M-13.8 1C-13.8-20.8 13.8-20.8 13.8 1C13.8 21-13.8 21-13.8 1Z\"/></clipPath><clipPath id=\"percy-near-eye-reveal\"><path d=\"M-18 -20H-14Q-2 -23 14 -20H18V18H14Q-2 30 -14 18H-18Z\"/></clipPath></defs><g display=\"inline\" clip-path=\"url(#percy-near-eye-reveal)\"><path d=\"M-13.8 1C-13.8-20.8 13.8-20.8 13.8 1C13.8 21-13.8 21-13.8 1Z\" fill=\"#904523\" stroke=\"#1d1921\" stroke-width=\"3.1\" transform=\"translate(0 0)\"/><g clip-path=\"url(#percy-near-eye-socket)\"><path d=\"M-11 0C-11-15.6 11-15.6 11 0C11 18-11 18-11 0Z\" fill=\"#ffb348\" transform=\"translate(-1.5 5)translate(0 0)\"/><path d=\"M-9.45-1C-9.45-15.8 9.45-15.8 9.45-1C9.45 13.2-9.45 13.2-9.45-1Z\" fill=\"#181318\" transform=\"translate(-1.5 5)translate(-0.6 1)\"/><path d=\"M-3.5 0a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0Z\" fill=\"#fffdf6\" transform=\"translate(3 9)\"/></g><path d=\"M-13.8 1C-13.8-20.8 13.8-20.8 13.8 1\" fill=\"none\" stroke=\"#1d1921\" stroke-width=\"3.5\" transform=\"translate(0 0)\"/></g><g display=\"inline\" clip-path=\"url(#percy-near-eye-socket)\"><path d=\"M-14 -19Q-2 -22 14 -19V-24H-14Z\" fill=\"#30313f\" stroke=\"none\" stroke-width=\"0\" transform=\"translate(0 0)\" display=\"inline\"/><path d=\"M-14 -19Q-2 -22 14 -19\" fill=\"none\" stroke=\"#1d1921\" stroke-width=\"3.8\" transform=\"translate(0 0)\" display=\"inline\"/></g><path d=\"M-14 2Q-2 14 14 2\" fill=\"none\" stroke=\"#1d1921\" stroke-width=\"3.8\" transform=\"translate(0 0)\" display=\"none\"/><g display=\"none\"><path d=\"M-18 28Q0 9 18 28V19H-18Z\" fill=\"#30313f\" stroke=\"none\" stroke-width=\"0\" transform=\"translate(0 0)\" display=\"inline\"/><path d=\"M-13 23Q0 13 13 23\" fill=\"none\" stroke=\"#1d1921\" stroke-width=\"4\" transform=\"translate(0 0)\" display=\"inline\"/></g></g><g id=\"percy-brows\" transform=\"translate(226 312) rotate(180)\" data-pivot=\"\"><path transform=\"translate(1 -4)\" fill=\"#a38873\" d=\"M67 61Q73 48 89 50C95 51 94 57 89 57Q77 55 67 61M140 53C147 47 164 51 170 63Q158 56 145 59Q137 60 140 53\"/></g></g><g id=\"percy-jaw\" transform=\"\"><path d=\"M72 204Q84 143 126 149Q168 151 174 202Z\" fill=\"#3c1d2a\" stroke=\"#1d1921\" stroke-width=\"3.3\"/><g id=\"percy-tongue\" transform=\"translate(233 310) rotate(180)\" data-pivot=\"108 131\"><path fill=\"#f28d93\" stroke=\"#1d1921\" stroke-width=\"2.6\" d=\"M87 135Q94 126 106 130Q119 125 129 134C133 171 86 173 87 135Z\"/><path fill=\"#82566c\" d=\"M89 136Q93 131 100 132Q106 142 91 144ZM111 131Q123 129 127 136L126 144Q112 144 111 131M106 150C102 143 113 140 116 151Q111 156 106 150Z\"/><path stroke=\"#ac4958\" stroke-width=\"2.1\" fill=\"none\" d=\"M106 131Q109 136 107 140\"/></g></g><g id=\"percy-muzzle\" transform=\"translate(232 313) rotate(180)\" data-pivot=\"111 108\"><path stroke=\"#1d1921\" stroke-width=\"3\" fill=\"#56535e\" d=\"M61 112C62 101 84 91 108 91C134 91 153 100 159 109C162 116 143 135 106 124C81 133 59 127 61 112Z\"/><path stroke=\"#1d1921\" stroke-width=\"2.9\" fill=\"none\" d=\"M104 111Q104 120 106 124\"/><path fill=\"#18161c\" d=\"M82 103C82 92 126 92 126 103C126 111 111 118 104 118C96 118 82 111 82 103Z\"/><path fill=\"#897c80\" d=\"M88 104Q90 97 110 100Q114 102 108 102Q97 102 91 106Q87 107 88 104\"/><path fill=\"#1d1921\" d=\"M135 111a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M129 117a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0 -3.4 0\"/></g></g><g id=\"percy-near-ear\" transform=\"\"><path d=\"M43 218Q32 253 62 276C41 307 -21 290 -8 270Q13 225 43 218Z\" fill=\"#222330\" stroke=\"#1d1921\" stroke-width=\"3.8\"/><path d=\"M1 271Q18 286 45 278Q27 291 1 271\" fill=\"#494b5c\" stroke=\"none\" stroke-width=\"0\"/></g></g>",
  "pig3": "<g id=\"percy-pig\" transform=\"translate(177 66) rotate(-9) scale(1)\"><path d=\"M85 -5C103 -9 94 -23 90 -15Q87 -7 102 -17\" fill=\"none\" stroke=\"#602b3a\" stroke-width=\"3\"/><path d=\"M19 13L18 27Q25 31 31 27L33 17M63 13L66 27Q73 30 79 25L77 11\" fill=\"#db637d\" stroke=\"#602b3a\" stroke-width=\"3\"/><path d=\"M13 0C13 -28 86 -40 88 -2C90 30 27 29 13 15Z\" fill=\"#f18fa2\" stroke=\"#602b3a\" stroke-width=\"3.4\"/><ellipse cx=\"39\" cy=\"-12\" rx=\"3.7\" ry=\"3.7\" fill=\"#fff1df\" stroke=\"none\" stroke-width=\"0\"/><ellipse cx=\"55\" cy=\"2\" rx=\"3.7\" ry=\"3.7\" fill=\"#fff1df\" stroke=\"none\" stroke-width=\"0\"/><ellipse cx=\"71\" cy=\"-12\" rx=\"3.7\" ry=\"3.7\" fill=\"#fff1df\" stroke=\"none\" stroke-width=\"0\"/><ellipse cx=\"75\" cy=\"9\" rx=\"3.7\" ry=\"3.7\" fill=\"#fff1df\" stroke=\"none\" stroke-width=\"0\"/><ellipse cx=\"38\" cy=\"12\" rx=\"3.7\" ry=\"3.7\" fill=\"#fff1df\" stroke=\"none\" stroke-width=\"0\"/><path d=\"M1 -10Q-3 -32 15 -21Q39 -22 34 2Q28 21 7 13Q-6 7 1 -10Z\" fill=\"#f18fa2\" stroke=\"#602b3a\" stroke-width=\"3\"/><path d=\"M17 -18Q34 -34 32 -22Q31 -13 24 -10\" fill=\"#d8647e\" stroke=\"#602b3a\" stroke-width=\"2.6\"/><ellipse cx=\"11\" cy=\"-8\" rx=\"3\" ry=\"3\" fill=\"#602b3a\" stroke=\"none\" stroke-width=\"0\"/><ellipse cx=\"-1\" cy=\"4\" rx=\"11\" ry=\"8.5\" fill=\"#ffb9bd\" stroke=\"#1d1921\" stroke-width=\"2.6\"/><ellipse cx=\"-5\" cy=\"4\" rx=\"1.45\" ry=\"2.7\" fill=\"#602b3a\" stroke=\"none\" stroke-width=\"0\"/><ellipse cx=\"2\" cy=\"4\" rx=\"1.45\" ry=\"2.7\" fill=\"#602b3a\" stroke=\"none\" stroke-width=\"0\"/></g>",
  "head4": "<g id=\"percy-head\" transform=\"\"><g id=\"percy-portrait\" transform=\"translate(102 222) rotate(40) scale(1) translate(-108 -228)\"><g id=\"percy-skull\" transform=\"\"><path d=\"M29 226C29 183 67 163 114 166C157 168 187 192 186 230C185 274 150 289 106 290C58 292 27 271 29 226Z\" fill=\"#30313f\" stroke=\"#1d1921\" stroke-width=\"4\"/><path d=\"M32 238Q52 287 151 281C100 301 38 282 32 238\" fill=\"#222330\" stroke=\"none\" stroke-width=\"0\"/><path d=\"M42 218Q44 186 87 179Q56 190 42 218\" fill=\"#494b5c\" stroke=\"none\" stroke-width=\"0\"/></g><g id=\"percy-eyes\" transform=\"translate(0 0)\" data-pivot=\"\"><g id=\"percy-far-eye\" transform=\"translate(141 240) rotate(174) scale(.94 1)\" data-pivot=\"0 0\"><path d=\"M-14 2Q0 -11 14 2\" fill=\"none\" stroke=\"#1d1921\" stroke-width=\"4.6\"/></g><g id=\"percy-near-eye\" transform=\"translate(73 238) rotate(186) scale(1.03)\" data-pivot=\"0 0\"><path d=\"M-14 2Q0 -11 14 2\" fill=\"none\" stroke=\"#1d1921\" stroke-width=\"4.6\"/></g><g id=\"percy-brows\" transform=\"translate(226 312) rotate(180)\" data-pivot=\"\"><path transform=\"translate(1 -4)\" fill=\"#a38873\" d=\"M67 61Q73 48 89 50C95 51 94 57 89 57Q77 55 67 61M140 53C147 47 164 51 170 63Q158 56 145 59Q137 60 140 53\"/></g></g><g id=\"percy-jaw\" transform=\"\"><path d=\"M72 204Q84 143 126 149Q168 151 174 202Z\" fill=\"#3c1d2a\" stroke=\"#1d1921\" stroke-width=\"3.3\"/><g id=\"percy-tongue\" transform=\"translate(233 310) rotate(180)\" data-pivot=\"108 131\"><path fill=\"#f28d93\" stroke=\"#1d1921\" stroke-width=\"2.6\" d=\"M87 135Q94 126 106 130Q119 125 129 134C133 171 86 173 87 135Z\"/><path fill=\"#82566c\" d=\"M89 136Q93 131 100 132Q106 142 91 144ZM111 131Q123 129 127 136L126 144Q112 144 111 131M106 150C102 143 113 140 116 151Q111 156 106 150Z\"/><path stroke=\"#ac4958\" stroke-width=\"2.1\" fill=\"none\" d=\"M106 131Q109 136 107 140\"/></g></g><g id=\"percy-muzzle\" transform=\"translate(232 313) rotate(180)\" data-pivot=\"111 108\"><path stroke=\"#1d1921\" stroke-width=\"3\" fill=\"#56535e\" d=\"M61 112C62 101 84 91 108 91C134 91 153 100 159 109C162 116 143 135 106 124C81 133 59 127 61 112Z\"/><path stroke=\"#1d1921\" stroke-width=\"2.9\" fill=\"none\" d=\"M104 111Q104 120 106 124\"/><path fill=\"#18161c\" d=\"M82 103C82 92 126 92 126 103C126 111 111 118 104 118C96 118 82 111 82 103Z\"/><path fill=\"#897c80\" d=\"M88 104Q90 97 110 100Q114 102 108 102Q97 102 91 106Q87 107 88 104\"/><path fill=\"#1d1921\" d=\"M135 111a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M129 117a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0 -3.4 0\"/></g></g><g id=\"percy-near-ear\" transform=\"\"><path d=\"M40 214C23 243 48 265 64 272Q55 296 9 288C-24 279 7 224 40 214Z\" fill=\"#222330\" stroke=\"#1d1921\" stroke-width=\"3.8\"/><path d=\"M1 271Q18 286 45 278Q27 291 1 271\" fill=\"#494b5c\" stroke=\"none\" stroke-width=\"0\"/></g></g>"
}
export const BOX=[-20,5,505,300],LENGTH=7200,HELD=4350
const name='percy',ink='#1d1921'
export function draw(ms){
 const shoulder=.59
 const {t,h,r,b}=clock(ms),w=h(1.2,1.65,3.16,3.7),hug=r(5,5.87),up=h(3.22,3.92,4.95,5.77),flop=b(.12,.43,shoulder)
 // The landing and the roll share a grip. Animate the turn of his body
 // underneath it so the pig stays between his paws as he hits the floor.
 const fall=r(.36,shoulder),reach=r(.375,shoulder),settle=1-r(shoulder,.84)
 const roll=1-r(shoulder,.87),bounce=b(shoulder,.715,.84),rock=w*sin(t*12),kick=sin(t*12-1)
 const x=205-28*up-54*hug+16*rock,y=129-47*up+36*hug+16*w*sin(12*t+.9)-13*b(3.6,3.84,4.1),angle=-14+25*rock+21*hug
 const toy=place(art.pig3,T(x,y,angle))
 const shadow=dot(209,292,214,'#48293a23',11)
 // Touch down on the shoulder first. His spine continues rolling while
 // the hip drops and the paws reach past the pig.
 const turn='translate(0 '+(-20*roll+12*bounce)+') '+R(-9*roll+3*bounce+2*rock,195,259)
 if(t<.36){
   const c={...rig.channels(0),lookY:r(0,.25),tilt:-flop*16,wag:sin(15*t)}
   return svg(shadow+g('fall','<g fill="#30313f">'+part(rig.figure(c),'dog')+'</g>',T(65,0))+place(art.pig3,T(119,244,-21)))
 }
 const dx=65+68*fall,dy=-9*fall-18*sin(PI*fall),tilt=-49*fall
 // Map a seated joint through the body turn and back into the pig’s frame.
 function joint(x,y){
   const a=tilt*D,b=9*D
   const X=dx+130+(x-136)*cos(a)-(y-275)*sin(a)-195
   const Y=dy+275+(x-136)*sin(a)+(y-275)*cos(a)+20-259
   return [195+X*cos(b)-Y*sin(b),259+X*sin(b)+Y*cos(b)]
 }
 function arm(near){
 const side=near?'near':'far',c=near?'#30313f':'#222330'
 let ax=near?187:176,ay=near?217:174,dx=near?65:27,dy=near?18:-23
 let px=x+dx*cos(angle*D)-dy*sin(angle*D),py=y+dx*sin(angle*D)+dy*cos(angle*D)
 const vx=px-ax,vy=py-ay,dist=Math.hypot(vx,vy),len=near?79:74
 if(dist>len*2)throw Error('reach '+t+' '+dist)
 const k=Math.sqrt(len*len-dist*dist/4)/dist
 let ex=(ax+px)/2-vy*k,ey=(ay+py)/2+vx*k
 const q=r(.36,shoulder)
 if(t<shoulder){
   const onto=([u,v],x,y)=>[u+(x-u)*q,v+(y-v)*q]
   ;[ax,ay]=onto(near?joint(159,195):joint(92,186),ax,ay)
   ;[ex,ey]=onto(near?joint(163,239):joint(86,225),ex,ey)
   ;[px,py]=onto(near?joint(151,277):joint(72,267),px,py)
 }
 const d='M'+ax+' '+ay+'L'+ex+' '+ey+'L'+px+' '+py
 const paw=g(side+'-paw',path('M-21 6C-26 -6 -18 -17 -10 -17Q-2 -24 8 -18Q23 -17 22 2Q20 19 0 19Q-18 19 -21 6',c,3.6)+path('M-10 -17Q-4 -14 -5 -8M8 -18Q14 -15 12 -8','none',2.5),T(px,py,180+(angle+(near?360:168)-180)*q,.84))
 return [g(side+'-foreleg',path(d,'none',43,ink)+path(d,'none',36,c)+dot(ax,ay,22,c)),paw]
 }
 const [fa,fp]=arm(false),[na,np]=arm(true)
 if(t<shoulder){
   const c={...rig.channels(0),lookY:r(0,.25),tilt:-flop*16-53*reach,lid:r(.45,.56),wag:sin(15*t)}
   let dog=part(rig.figure(c),'dog')
   const pivot=(id,a,x,y)=>{dog=part(dog,id,s=>place(s,R(a*reach,x,y)))}
   pivot('tail',50,227,246)
   pivot('near-hind-leg',-106,229,230)
   pivot('far-hind-leg',-154,171,232)
   const intoBody=T(6,0)+R(-tilt,130,275)+T(-dx,-dy)+turn
   dog=part(dog,'far-foreleg',()=>'<g transform="'+intoBody+'">'+fa+'</g>')
   dog=part(dog,'near-foreleg',()=>'<g transform="'+intoBody+'">'+na+'</g>')
   const falling=g('fall','<g fill="#30313f">'+dog+'</g>',T(dx,dy)+R(tilt,130,275))
   const pig=place(art.pig3,T(119+86*reach,252-123*reach,-12-2*reach))
   return svg(shadow+falling+'<g transform="'+turn+'">'+pig+fp+np+'</g>','fall')
 }
 const closed=t>5.54||t<.92||Math.abs(t-2.36)<.08
 const tuck=1-r(shoulder,.766)
 let head=part(art.head3,'portrait',s=>place(s,T(99+6*hug-9*settle+30*tuck,225-11*roll-5*settle-6*rock-21*tuck,22+48*roll+27*settle+12*rock+16*hug-8*up)+' translate(-108 -228)'))
 head=part(head,'near-ear',s=>place(s,T(39*tuck,-20*b(shoulder,.736,.88))+R(-33*tuck,43,218)))
 head=part(head,'eyes',s=>g('awake',s,'',!closed)+g('shut',inner(part(art.head4,'eyes')).replaceAll('id="percy-','id="percy-rest-'),'',closed))
 const legs=[true,false].map(far=>{
   const folded=far?1-r(shoulder,.804):1-r(shoulder,.734)
   const x=(far?302:317)-14*settle-(far?31:25)*folded
   const y=(far?205:251)-15*settle+(far?51:-21)*folded
   const a=(far?-28:0)+(far?1:-1)*(w*17*kick+5*sin(5*t))+hug*9-22*folded
   const stretch=far?b(shoulder,.762,.976):b(shoulder,.686,.895)
   let leg=art[far?'far-hind-leg3':'near-hind-leg3']
   // Open the knee and hock together. The pad follows the end of the shin.
   if(stretch){
     leg=leg.replace(/ d="([^"]+)"/,(_,d)=>' d="'+blend(d,'M-34 13C-55 -28 -39 -88 -15 -96Q4 -104 31 -91L63 -74L76 -118L104 -104Q97 -53 76 -37Q53 -22 13 -46Q20 0 5 13',stretch)+'"')
     leg=part(leg,far?'far-hind-paw':'hind-paw',p=>place(p,T(90,-70-41*stretch,28-13*stretch)))
   }
   return place(leg,T(x,y,a+(far?32:38)*folded,1-.24*settle-(far?.2:.11)*folded))
 })
 const wag=-15+14*sin(14*t)*(1-.78*hug)
 const tail=place(art.tail3,T(343-34*tuck,258-42*tuck,0,1-.33*tuck)+' skewY('+(wag+(14-wag)*tuck)+') translate(-343 -258)')
 const torso=place(art.torso3,T(117,235-9*tuck)+' scale('+(1-.13*tuck)+' 1) skewY('+(-8*tuck)+') translate(-117 -235)')
 const ear=place(art['far-ear3'],T(-3*settle-44*tuck,-31*settle-128*tuck)+R(-26*tuck,162,264))
 const neck=place(art.neck3,T(14*tuck,-25*tuck)+R(16*tuck,166,217))
 const body=tail+legs[0]+fa+torso+legs[1]+ear+neck+na+head+toy+fp+np
 return svg(shadow+g('dog',body,turn),'roll')
}
