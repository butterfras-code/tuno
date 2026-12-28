// Classic Daisy's super toast: zoomies. Time in ms. The rig is her sitting figure; what it cannot do is drawn here.
import * as rig from '../daisy.js'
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
  "tail1": "<g id=\"daisy-tail\" data-pivot=\"218 252\" transform=\"translate(316 154) rotate(3) scale(1) translate(-218 -252)\"><path d=\"M213 241C260 263 297 235 276 205C268 194 256 197 257 190C259 180 282 184 294 201C319 236 286 289 212 265Z\"/><path fill=\"#fff6e4\" stroke=\"#fff6e4\" stroke-width=\"0\" d=\"M274 200C264 194 258 196 259 190C262 183 279 188 287 196Q278 195 274 200Z\" clip-path=\"none\"/><path d=\"M213 241C260 263 297 235 276 205C268 194 256 197 257 190C259 180 282 184 294 201C319 236 286 289 212 265Z\" fill=\"none\" display=\"none\"/></g>",
  "harness1": "<g id=\"daisy-harness\" transform=\"\"><path d=\"M113 176Q146 184 164 116L207 135Q221 172 209 216L193 219Q206 171 194 147L174 139Q155 194 120 191Z\" fill=\"#8850ae\" stroke=\"#382224\" stroke-width=\"3.8\"/></g>",
  "tag1": "<g id=\"daisy-tag\" transform=\"translate(125 198) rotate(-44) scale(1)\" data-pivot=\"0 -12\" stroke-width=\"2.5\"><path d=\"M-5 -9C-5 -18 5 -18 5 -9C14 -15 20 -4 11 0C20 5 14 15 5 9C5 18 -5 18 -5 9C-14 15 -20 5 -11 0C-20 -4 -14 -15 -5 -9Z\" fill=\"#fffaf0\"/><circle r=\"8.5\" fill=\"#ffd15e\" stroke-width=\"2\"/><path d=\"M-2.8 -4V4H-.5C5.5 4 5.5 -4 -.5 -4Z\" stroke=\"#74371d\" stroke-width=\"2.4\" fill=\"none\"/></g>",
  "dust3": "<g id=\"daisy-dust\" transform=\"translate(306 275) rotate(0) scale(1.05)\"><path d=\"M0 0C-31 -6 -18 -37 2 -33C-6 -58 24 -74 42 -63C32 -97 82 -114 95 -84C120 -90 130 -57 111 -46C139 -34 119 -3 101 -8Q83 10 65 -3Q44 10 28 -2Z\" fill=\"#f4dfbd\" stroke=\"#d2ad80\" stroke-width=\"2.5\"/><ellipse cx=\"141\" cy=\"-48\" rx=\"8\" ry=\"8\" fill=\"#f2d9b6\" stroke=\"none\" stroke-width=\"0\"/><ellipse cx=\"157\" cy=\"-72\" rx=\"4\" ry=\"4\" fill=\"#e3c396\" stroke=\"none\" stroke-width=\"0\"/><path d=\"M6 -39Q10 -59 31 -56M52 -80Q62 -96 77 -88\" fill=\"none\" stroke=\"#fff2d5\" stroke-width=\"5\"/></g>",
  "skid": "<defs>\n    <clipPath id=\"daisy-tail-edge\">\n      <path d=\"M213 241C260 263 297 235 276 205C268 194 256 197 257 190C259 180 282 184 294 201C319 236 286 289 212 265Z\"/>\n    </clipPath>\n    <clipPath id=\"daisy-opening\">\n      <path d=\"M-16.8 1C-16.8 -25 16.8 -25 16.8 1C16.8 25 -16.8 25 -16.8 1Z\"/>\n    </clipPath>\n    <clipPath id=\"daisy-gaze\">\n      <path d=\"M-13.8 1C-13.8 -20.8 13.8 -20.8 13.8 1C13.8 21 -13.8 21 -13.8 1Z\"/>\n    </clipPath>\n    <clipPath id=\"daisy-mouth\">\n      <path d=\"M-24 8.5C-20 10.6667 -15 11 -9 9.5C2.5 14.25 18.75 11.25 25.25 -1.75C20.25 14 6.25 20.75 -8 17C-16.1667 18 -21.5 15.1667 -24 8.5Z\"/>\n    </clipPath>\n  </defs>\n  <g id=\"daisy-dog\" transform=\"\" fill=\"#e5a151\" stroke=\"#382224\" stroke-width=\"3.7\">\n    <g id=\"daisy-tail\" data-pivot=\"218 252\" transform=\"translate(315 207) rotate(-35) scale(1) translate(-218 -252)\">\n      <path d=\"M213 241C260 263 297 235 276 205C268 194 256 197 257 190C259 180 282 184 294 201C319 236 286 289 212 265Z\"/>\n      <path fill=\"#fff6e4\" stroke=\"#fff6e4\" stroke-width=\"0\" d=\"M274 200C264 194 258 196 259 190C262 183 279 188 287 196Q278 195 274 200Z\" clip-path=\"none\"/>\n      <path d=\"M213 241C260 263 297 235 276 205C268 194 256 197 257 190C259 180 282 184 294 201C319 236 286 289 212 265Z\" fill=\"none\" display=\"none\"/>\n    </g>\n    <g id=\"daisy-far-hind-leg\" transform=\"\">\n      <path d=\"M282 189L251 236Q219 242 208 261Q199 278 226 279L302 267L323 222Z\" fill=\"#b96e39\" stroke=\"#382224\" stroke-width=\"3.8\"/>\n    </g>\n    <g id=\"daisy-far-foreleg\" transform=\"\">\n      <path d=\"M118 159Q97 191 90 218L43 246Q13 242 15 262Q18 275 39 274L113 244L155 189Z\" fill=\"#b96e39\" stroke=\"#382224\" stroke-width=\"3.8\"/>\n    </g>\n    <g id=\"daisy-torso\" transform=\"\">\n      <path d=\"M107 125C105 190 154 222 206 219C241 221 269 266 321 260C370 255 368 185 324 170Q236 150 168 104Z\" fill=\"#e5a151\" stroke=\"#382224\" stroke-width=\"3.8\"/>\n    </g>\n    <g id=\"daisy-harness\" transform=\"\">\n      <path d=\"M117 168Q156 164 165 100L219 132Q232 172 211 219L195 219Q216 173 205 142L178 125Q165 179 128 184Z\" fill=\"#8850ae\" stroke=\"#382224\" stroke-width=\"3.8\"/>\n    </g>\n    <g id=\"daisy-near-hind-leg\" transform=\"\">\n      <path d=\"M306 173C270 160 241 196 263 227L280 246L236 255C212 255 208 283 231 284L311 282Q345 281 341 249Q362 206 335 181\" fill=\"#e5a151\" stroke=\"#382224\" stroke-width=\"3.8\"/>\n    </g>\n    <g id=\"daisy-near-foreleg\" transform=\"\">\n      <path d=\"M138 176L111 219L72 255C41 246 31 278 56 284L81 283Q108 269 140 248Q177 211 173 183\" fill=\"#e5a151\" stroke=\"#382224\" stroke-width=\"3.8\"/>\n    </g>\n    <g id=\"daisy-tag\" transform=\"translate(135 179) rotate(18) scale(1)\" data-pivot=\"0 -12\" stroke-width=\"2.5\">\n      <path d=\"M-5 -9C-5 -18 5 -18 5 -9C14 -15 20 -4 11 0C20 5 14 15 5 9C5 18 -5 18 -5 9C-14 15 -20 5 -11 0C-20 -4 -14 -15 -5 -9Z\" fill=\"#fffaf0\"/>\n      <circle r=\"8.5\" fill=\"#ffd15e\" stroke-width=\"2\"/>\n      <path d=\"M-2.8 -4V4H-.5C5.5 4 5.5 -4 -.5 -4Z\" stroke=\"#74371d\" stroke-width=\"2.4\" fill=\"none\"/>\n    </g>\n    <g id=\"daisy-head\" transform=\"translate(117 108) rotate(15) scale(1) translate(-135 -101)\" data-pivot=\"140 139\">\n      <g id=\"daisy-far-ear\" data-pivot=\"97 70\" transform=\"rotate(-27 97 70)\">\n        <path d=\"M85 90C61 79 55 23 64 22C79 19 120 48 124 67Z\"/>\n        <path d=\"M89 78Q68 69 67 33Q95 48 107 66Z\" fill=\"#a45135\" stroke=\"none\"/>\n        <path d=\"M86 65Q73 58 67 33Q92 47 96 60L87 55Z\" fill=\"#f2ac86\" stroke=\"none\"/>\n      </g>\n      <g id=\"daisy-near-ear\" data-pivot=\"186 74\" transform=\"rotate(-18 186 74)\">\n        <path d=\"M162 66C187 39 242 25 246 34C249 44 214 99 180 95Z\"/>\n        <path d=\"M180 69Q202 48 235 42Q217 78 188 87Z\" fill=\"#a45135\" stroke=\"none\"/>\n        <path d=\"M190 66Q207 51 235 42Q218 65 201 70L203 64Z\" fill=\"#f2ac86\" stroke=\"none\"/>\n      </g>\n      <g id=\"daisy-skull\">\n        <path d=\"M77 102C75 71 98 52 135 52C177 52 204 71 203 103C202 136 167 159 130 161Q83 160 77 102Z\" stroke-width=\"3.8\"/>\n        <path d=\"M91 139Q143 166 201 108C197 137 164 157 130 159.5Q105 159 91 139\" fill=\"#bd7139\" stroke=\"none\"/>\n        <path d=\"M96 70Q116 51 151 59Q118 59 96 70\" fill=\"#ffcb76\" stroke=\"none\"/>\n        <path d=\"M118 78Q117 68 126 62Q134 71 118 78Z\" fill=\"#fff9e9\" stroke=\"none\"/>\n      </g>\n      <g fill=\"none\" stroke=\"none\">\n        <g id=\"daisy-eyes\">\n          <g id=\"daisy-far-eye\" transform=\"translate(98 94) rotate(-10) scale(.86 .84)\" data-pivot=\"0 0\">\n            <path d=\"M-13.8 1C-13.8 -20.8 13.8 -20.8 13.8 1C13.8 21 -13.8 21 -13.8 1Z\" fill=\"#6f3927\" stroke=\"#332022\" stroke-width=\"3.1\" display=\"none\"/>\n            <g clip-path=\"none\">\n              <path d=\"M-11 0C-11-15.6 11-15.6 11 0C11 18-11 18-11 0Z\" fill=\"#c67634\" display=\"none\" transform=\"translate(0 0) \"/>\n              <path d=\"M-9.45-1C-9.45-15.8 9.45-15.8 9.45-1C9.45 13.2-9.45 13.2-9.45-1Z\" fill=\"#181318\" transform=\"translate(0 0) translate(0.6 1)\" display=\"none\"/>\n              <path d=\"M-7 -4.7a3.65 3.65 0 1 0 7.3 0a3.65 3.65 0 1 0 -7.3 0Z\" fill=\"#fffdf6\" display=\"none\" transform=\"translate(0 0) \"/>\n            </g>\n            <path d=\"M-13.8 1C-13.8 -20.8 13.8 -20.8 13.8 1\" fill=\"none\" stroke=\"#332022\" stroke-width=\"3.5\" display=\"none\"/>\n            <g display=\"none\" clip-path=\"url(#daisy-opening)\">\n              <path d=\"M-17 25Q0 13 17 25L20 24H-20Z\" fill=\"#e5a151\"/>\n              <path d=\"M-17 25Q0 13 17 25\" stroke=\"#382224\" stroke-width=\"3.3\"/>\n            </g>\n            <g clip-path=\"url(#daisy-opening)\" display=\"none\">\n              <path d=\"M-17 9Q-2 24 17 9L26 -24H-26Z\" fill=\"#e5a151\"/>\n              <path d=\"M-17 9Q-2 24 17 9\" stroke=\"#382224\" stroke-width=\"3.8\"/>\n            </g>\n            <path d=\"M-13 0Q-2 13 13 0\" stroke=\"#382224\" stroke-width=\"4.3\" display=\"inline\"/>\n          </g>\n          <g id=\"daisy-near-eye\" transform=\"translate(153 93) rotate(17) scale(1.08 .89)\" data-pivot=\"0 0\">\n            <path d=\"M-13.8 1C-13.8 -20.8 13.8 -20.8 13.8 1C13.8 21 -13.8 21 -13.8 1Z\" fill=\"#6f3927\" stroke=\"#332022\" stroke-width=\"3.1\" display=\"none\"/>\n            <g clip-path=\"none\">\n              <path d=\"M-11 0C-11-15.6 11-15.6 11 0C11 18-11 18-11 0Z\" fill=\"#c67634\" display=\"none\" transform=\"translate(0 0) \"/>\n              <path d=\"M-9.45-1C-9.45-15.8 9.45-15.8 9.45-1C9.45 13.2-9.45 13.2-9.45-1Z\" fill=\"#181318\" transform=\"translate(0 0) translate(-0.6 1)\" display=\"none\"/>\n              <path d=\"M-7 -4.7a3.65 3.65 0 1 0 7.3 0a3.65 3.65 0 1 0 -7.3 0Z\" fill=\"#fffdf6\" display=\"none\" transform=\"translate(0 0) \"/>\n            </g>\n            <path d=\"M-13.8 1C-13.8 -20.8 13.8 -20.8 13.8 1\" fill=\"none\" stroke=\"#332022\" stroke-width=\"3.5\" display=\"none\"/>\n            <g display=\"none\" clip-path=\"url(#daisy-opening)\">\n              <path d=\"M-17 25Q0 13 17 25L20 24H-20Z\" fill=\"#e5a151\"/>\n              <path d=\"M-17 25Q0 13 17 25\" stroke=\"#382224\" stroke-width=\"3.3\"/>\n            </g>\n            <g clip-path=\"url(#daisy-opening)\" display=\"none\">\n              <path d=\"M-17 9Q-2 24 17 9L26 -24H-26Z\" fill=\"#e5a151\"/>\n              <path d=\"M-17 9Q-2 24 17 9\" stroke=\"#382224\" stroke-width=\"3.8\"/>\n            </g>\n            <path d=\"M-13 0Q-2 13 13 0\" stroke=\"#382224\" stroke-width=\"4.3\" display=\"inline\"/>\n          </g>\n          <path d=\"M88 74Q96 68 109 74Q113 78 107 79Q98 74 88 74M142 66C143 57 165 56 173 70Q156 62 148 69Q142 71 142 66\" transform=\"translate(0 0) rotate(0 108 72)\" fill=\"#8b482a\"/>\n        </g>\n      </g>\n      <g id=\"daisy-muzzle\" transform=\"translate(113 132) rotate(-4)\" data-pivot=\"0 0\">\n        <g id=\"daisy-jaw\" data-pivot=\"13 14\">\n          <path d=\"M-38 3.25C-36 -12.75 -18 -21 2 -21C24 -21 36 -9.75 36 4.25C35.3333 20.4167 24.75 28.5 4.25 28.5C-27.75 28.5 -39.5 22.5 -38 3.25Z\" fill=\"#ffdda3\" stroke-width=\"3\"/>\n          <g display=\"inline\">\n            <path d=\"M-24 8.5C-20 10.6667 -15 11 -9 9.5C2.5 14.25 18.75 11.25 25.25 -1.75C20.25 14 6.25 20.75 -8 17C-16.1667 18 -21.5 15.1667 -24 8.5Z\" fill=\"#542632\" stroke-width=\"3\"/>\n            <g clip-path=\"url(#daisy-mouth)\">\n              <g transform=\"translate(-6 15.75) scale(1 0.655)\" stroke=\"none\">\n                <path d=\"M-21 19C-21 -6 -2 -5 2 -1C16 -6 23 4 24 18Z\" fill=\"#ef8080\"/>\n                <path d=\"M0 -2Q3 -2 2 7Q1 10 0 -2\" fill=\"#ae4558\"/>\n              </g>\n            </g>\n          </g>\n        </g>\n        <g id=\"daisy-treat\" opacity=\"0\" transform=\"rotate(4) translate(-5 12)\"/>\n        <path d=\"M-24 8.5C-20 10.6667 -15 11 -9 9.5C2.5 14.25 18.75 11.25 25.25 -1.75L23 -10Q1 -21 -26 -8Z\" stroke=\"none\" fill=\"#ffdda3\" display=\"none\"/>\n        <path d=\"M-24 8.5C-20 10.6667 -15 11 -9 9.5C2.5 14.25 18.75 11.25 25.25 -1.75M-9 9.5V-2\" fill=\"none\" stroke-width=\"3.1\"/>\n        <g id=\"daisy-nose\" transform=\"translate(-9 -5) scale(.94 .94)\" stroke=\"none\">\n          <path d=\"M-18-5C-18-14 18-14 18-5C18 2 6 10 0 10C-6 10-18 2-18-5Z\" fill=\"#382326\" stroke=\"#321e21\" stroke-width=\"1.25\"/>\n          <path d=\"M-12-5Q-9-11 6-7Q8-5 5-5Q-4-6-10-3Q-13-2-12-5\" fill=\"#97716a\"/>\n        </g>\n      </g>\n    </g>\n    <g id=\"daisy-toes\" transform=\"\">\n      <path d=\"M28 273Q25 266 31 263M55 283Q52 275 59 272M68 283Q65 274 72 272M230 284Q225 276 233 273M243 284Q238 276 246 273\" fill=\"none\" stroke=\"#382224\" stroke-width=\"2.6\"/>\n    </g>\n  </g>\n"
}
export const BOX=[114,40,540,360],LENGTH=8200,HELD=3900
const name='daisy',ink='#382224',gold='#e5a151'
// All contacts are measured in her left-facing drawing, before the pass is scaled or flipped.
// The forefeet catch her on the stretch and the hind feet push off under the folded spine.
const stride=590
const mix=(a,b,k)=>a+(b-a)*k
function foot(front,near,u){
 const start=front?.12:.60, down=front?.22:.23
 const p=((u-start+(near?0:.09))%1+1)%1
 const x=front?83:211, y=near?278:272
 if(p<=down)return [x+stride*p,y,0]
 // The paw leaves and enters stance at floor speed. Round the swing through
 // the tucked and extended poses, with the wrist flexed on the way back.
 const keys=front
  ? [[down,x+down*stride,y,0],[.35,232,226,-62],[.53,145,232,-78],[.7,75,215,-35],[.85,24,202,-14],[1,x,y,0]]
  : [[down,x+down*stride,y,0],[.39,410,211,-164],[.53,373,218,-139],[.7,279,234,-50],[.86,181,241,-15],[1,x,y,0]]
 let i=1
 while(p>keys[i][0])i++
 const a=keys[i-1],b=keys[i],span=b[0]-a[0],k=(p-a[0])/span
 function slope(j,l){
   if(j===0||j===keys.length-1)return l===1?stride:0
   const left=keys[j-1],right=keys[j+1]
   return (right[l]-left[l])/(right[0]-left[0])
 }
 return [1,2,3].map(l=>mix(a[l],b[l],ease(k))+span*k*(1-k)*((1-k)*slope(i-1,l)-k*slope(i,l)))
}

// Elbows point towards the ribs. Stifles point towards the nose.
// Build a soft outline around those joints, thinning from thigh to hock.
function leg(front,near,u,x,y,push,brake){
 const id=(near?'near-':'far-')+(front?'foreleg':'hind-leg'), color=near?gold:'#b96e39'
 const [tx,ty,angle]=foot(front,near,u)
 const fold=front?push:near?1:push
 const fx=mix(mix(front?(near?156:101):151,tx,fold),front?(near?75:49):(near?256:238),brake)
 const turn=angle*fold*(1-brake)
 // Clear the toe tips as the pads roll off. The near hind paw is the last
 // one supporting the launch. All the other feet peel away first.
 const lift=(front||!near)?18*sin(PI*push):0
 const floor=(near?278:272)+29*sin(turn*D)
 const fy=Math.min(floor,mix(mix(near?278:270,ty,fold),near?271:264,brake)-lift)
 const reach=front?ease((x-fx-36)/73):ease((fx-x-28)/64)
 const wristX=fx+(front?6*cos(turn*D)+13*sin(turn*D)+28*reach:mix(22,-35,reach))
 const wristY=fy-(front?18:mix(33,12,reach))
 const dx=wristX-x,dy=wristY-y,dist=Math.hypot(dx,dy)||1
 const bend=(front?1:-1)*Math.sqrt(Math.max(5**2,(front?58:60)**2-dist**2/4))
 const flex=front?mix(.08,1,push):mix(.62,1,push)
 const kx=x+.51*dx+flex*bend*Math.max(.46,dy/dist)
 const ky=y+.51*dy-flex*bend*dx/dist
 const points=[[x,y],[kx,ky],[wristX,wristY],[fx,fy]]
 const radii=front?[18,14,10,10]:[27,19,11,10]
 function edge(i,sign){
   const a=points[Math.max(0,i-1)],b=points[Math.min(3,i+1)]
   const vx=b[0]-a[0],vy=b[1]-a[1],s=sign*radii[i]/(Math.hypot(vx,vy)||1)
   return [points[i][0]+vy*s,points[i][1]-vx*s]
 }
 const side=sign=>points.map((_,i)=>edge(i,sign))
 const [a,b,c,d]=side(1),[e,f,h,j]=side(-1)
 const mid=(p,q)=>p.map((v,i)=>(v+q[i])/2)
 const outline=`M${a}Q${b} ${mid(b,c)}Q${c} ${d}L${j}Q${h} ${mid(h,f)}Q${f} ${e}`
 const pad=path('M-10 -11Q-27 -12 -30 2Q-32 12 -21 13Q-15 16 -10 14Q5 16 10 8Q13 3 10 -5',color,3.5)
  +path('M-22 13Q-24 7 -19 4M-11 14Q-14 8 -9 5','none',2.3)
 return g(id,path(outline,color,3.7)+g(id+'-paw',dot(0,0,10,color)+pad,T(fx,fy,turn)))
}
function runner(u,push,brake,flip){
 const curl=(1-cos(u*2*PI))*.5*(1-brake),bob=-13*cos(u*4*PI)*(1-brake)
 const f=rig.figure({...rig.channels(0),mouth:push*(.88-.8*brake),lid:1-push+brake,lookX:-1})
 const defs=f.slice(0,f.indexOf('</defs>')+7)
 const hx=mix(135,106-14*curl+11*brake,push),hy=mix(104,133+24*curl+bob-23*brake,push)
 let head=place(part(f,'head'),T(hx,hy,mix(10,6+9*brake+3*sin(u*2*PI),push))+' translate(-135 -101)')
 head=part(head,'near-ear',s=>place(s,R(push*(32-48*brake+6*sin(2*PI*u)),186,74)))
 head=part(head,'far-ear',s=>place(s,R(push*(26-50*brake),97,70)))
 const ax=154-9*curl*push,ay=mix(193,179+12*curl+bob,push)
 const px=mix(211,307-23*curl,push),py=mix(229,173-20*curl+bob+42*brake,push)
 const back=path(`M103 ${hy}C104 ${ay+35} 167 ${ay+58} 213 ${ay+31}Q250 ${py+21} ${px} ${py+37}C${px+55} ${py+41} ${px+59} ${py-33} ${px+6} ${py-41}Q240 ${py-36-38*curl} 172 ${hy-12}Z`,gold,3.8)
 const harness=place(art.harness1,T(0,ay-179-10*(1-push),-2*curl))
 const tag=place(art.tag1,T(125,ay+mix(-10,18,push),mix(-9,-28+18*sin(2*PI*u),push))+(flip?' scale(-1 1)':''))
 const tail=place(art.tail1,T(px+mix(7,16,push),py+mix(20,-16,push),9*sin(2*PI*u)-17*brake)+' translate(-218 -252)')
 const limbs=near=>leg(false,near,u,px,py,push,brake)+leg(true,near,u,ax-(near?0:24),ay,push,brake)
 return defs+'<g fill="'+gold+'" stroke="'+ink+'" stroke-width="3.7">'+tail+limbs(false)+back+harness+limbs(true)+'<g stroke="none">'+dot(px,py,27,gold)+dot(ax,ay,19,gold)+'</g>'+tag+head+'</g>'
}
export function draw(ms,half=384){
 const {t,r,h,b}=clock(ms),edge=Math.max(384,half)+315
 const dust=Array.from({length:11},(_,i)=>{
 const a=r(5.55+i*.028,6.08+i*.016)-r(6.51+i*.038,7.16+i*.046)
 const x=384+140*cos(i*2.4)*(i%3===0?.6:1)+80*r(6.5,7.5)
 return g('cloud'+i,inner(art.dust3).split('<ellipse')[0],T(x,226+60*sin(i*2.4)-42*r(6.4,7.4),i*34,Math.max(.001,a*1.9))+' translate(-53 38)',a>0)
 }).join('')
 if(t<.47||t>=6.4){
 const c={...rig.channels(0),tilt:-17*b(.02,.24,.47)-17*h(6.4,6.98,7.58,8.2),lift:10*b(.25,.39,.5),lookX:-r(0,.21)+r(.5,1)+.9*h(6.5,6.96,7.47,7.96),lid:b(.33,.47,.57)+b(7.4,7.46,7.55)}
 return svg(g('home',rig.figure(c),T(222,77))+dust)
 }
 const push=r(.47,.66),brake=r(5.36,5.64)
 let x=0,y=77,z=1,flip=false
 // Clear the whole tail by 1.22 s, including on wide stages, before the distant pass turns around.
 if(t<1.3)x=50*(1-push)-(699+(edge-699)*r(.75,1.22))*clamp((t-.47)/.75)**1.35
 else if(t<3.02){flip=true;z=.55;y=93;x=edge*(2*clamp((t-1.4)/1.51)-1)}
 else if(t<4.65)x=edge*(1-2*clamp((t-3.12)/1.42))
 else {flip=true;x=-edge*(1-clamp((t-4.74)/1.24))**1.35}
 // Phase follows distance in body units, including the smaller pass at the back.
 const travel=t<1.3?50-x:edge+(flip?x:-x)
 const u=.60+travel/(z*stride)
 const tr=T(384+x,y,0,z)+' scale('+(flip?-1:1)+' 1) translate(-212 0)'
 if(t>=5.64){
 const skid=part(art.skid,'tag',s=>place(s,T(135,179,18)+' scale(-1 1)'))
 return svg(g('skid',dot(213,292,115,'#48293a23',10)+skid,tr)+dust,'skid')
 }
 return svg(g('pass',dot(213,292,115,'#48293a23',10)+runner(u,push,brake,flip),tr)+dust,'run')
}
