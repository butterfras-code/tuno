// Classic Uno's super toast: the long biscuit. Time in ms. The rig is his sitting figure; what it cannot do is drawn here.
import * as rig from '../uno.js'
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
  "biscuit2": "<g id=\"uno-biscuit\" transform=\"translate(0 3) rotate(4) scale(1.12)\"><path d=\"M-47 -11C-58 -34 -81 -19 -69 0C-80 19 -57 32 -47 11H47C58 32 80 19 69 0C81 -19 58 -34 47 -11Z\" fill=\"#f6b24d\" stroke=\"#50251d\" stroke-width=\"3.5\"/><path d=\"M-70 7Q-65 17 -49 5H49Q63 16 70 6C71 20 56 24 48 9H-48C-56 24 -71 20 -70 7\" fill=\"#d5742e\" stroke=\"none\" stroke-width=\"0\"/><path d=\"M-65 -11Q-60 -18 -54 -10M-41 -6H28\" fill=\"none\" stroke=\"#ffe2a0\" stroke-width=\"3\"/><ellipse cx=\"-32\" cy=\"1\" rx=\"2.3\" ry=\"2.3\" fill=\"#af5524\" stroke=\"none\" stroke-width=\"0\"/><ellipse cx=\"-16\" cy=\"1\" rx=\"2.3\" ry=\"2.3\" fill=\"#af5524\" stroke=\"none\" stroke-width=\"0\"/><ellipse cx=\"0\" cy=\"1\" rx=\"2.3\" ry=\"2.3\" fill=\"#af5524\" stroke=\"none\" stroke-width=\"0\"/><ellipse cx=\"16\" cy=\"1\" rx=\"2.3\" ry=\"2.3\" fill=\"#af5524\" stroke=\"none\" stroke-width=\"0\"/><ellipse cx=\"32\" cy=\"1\" rx=\"2.3\" ry=\"2.3\" fill=\"#af5524\" stroke=\"none\" stroke-width=\"0\"/></g>"
}
export const BOX=[-15,8,350,292],LENGTH=9000,HELD=2350
const name='uno',ink='#1d1921'
export function draw(ms,half=300){
 // The biscuit is thrown from beyond the edge of the screen, however wide that is.
 const from=Math.min(-161,80-half)
 const {t,r,h,b,key}=clock(ms), catchUp=h(.42,.93,1.04,1.39),shake=h(1.45,1.75,2.66,3.05),happy=h(1.27,1.5,2.81,3.18)+h(6.54,6.93,7.58,7.96)+h(8.13,8.46,8.76,9)
 const c=rig.channels(key(0,5,3.08,5,4.45,7.84,7.36,11.46,8.42,12.85,9,14))
 const bites=[4.65,5.16,5.69,6.22], chew=bites.reduce((a,x)=>a+b(x-.16,x,x+.22),0)
 Object.assign(c,{blink:b(.96,1.04,1.15)+b(3.54,3.68,3.84)+chew*.85,shut:0,lookX:-h(.12,.36,1,1.48),lookY:-.55*h(.12,.36,.66,1)+h(3,4,6.39,6.7),tilt:23*catchUp+shake*24*sin(t*15),lift:7*b(.18,.43,.6)-18*catchUp-12*h(3.74,4.32,7.3,7.67)-12*happy+8*chew,mouth:catchUp+.5*h(1.04,1.4,6.18,6.4)*(1-chew),glad:happy,wag:sin(14*t)*h(.28,.9,8.45,9),treat:1})
 c.ears+=shake*18*sin(t*15-1);c.swing+=shake*22*sin(t*15-1.4)
 let f=rig.figure(c)
 for(const id of ['muzzle','jaw','eyes'])f=part(f,id,s=>g('reach-'+id,s,T(-(id==='eyes'?6:22)*catchUp,-3*catchUp)))
 const u=clamp((t-.23)/.79),size=1.06-bites.reduce((a,x)=>a+.265*r(x-.03,x+.12),0)
 const biscuit=inner(art.biscuit2)
 f=part(f,'treat',s=>s.replace('</g>',g('bite',biscuit,T(-22*catchUp,2,4+3*chew,Math.max(.001,size)),t>=1.02&&size>.01)+'</g>'))
 const crumbs=bites.map((x,j)=>Array.from({length:3},(_,i)=>{let a=clamp((t-x)/.44);return g('bit'+j+i,dot(86+sin(12*i+4*j)*62*a,218+76*a*a-19*sin(PI*a)+7*sin(i*4+j*7),1.7+i%3*.6,'#d48330'),'',a>0&&t<8.96)}).join('')).join('')
 return svg(f+g('flight',biscuit,T(from+(105-from)*u**2,44+59*u-7*sin(PI*u),-36+52*u,1.06),t>.23&&t<1.02)+crumbs)
}
