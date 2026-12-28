// Classic Trooper's super toast: Mr. Wiggle Buttz. Time in ms. The rig is his sitting figure; what it cannot do is drawn here.
import * as rig from '../trooper.js'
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
  "hind-paw2": "<g id=\"trooper-hind-paw\" transform=\"translate(322 253) rotate(-12) scale(1)\"><path d=\"M-14 -14Q-34 -8 -30 5Q-27 12 -16 10Q-8 15 -1 11Q20 14 14 -14Q7 -10 1 -14Q-7 -10 -14 -14Z\" fill=\"#fff6e4\" stroke=\"#321c1d\" stroke-width=\"3.4\"/><path d=\"M-16 10Q-18 3 -12 0M-1 11Q-3 4 3 1\" fill=\"none\" stroke=\"#321c1d\" stroke-width=\"2.5\"/></g>"
}
export const BOX=[-8,8,340,296],LENGTH=8000,HELD=4980
const name='trooper',ink='#321c1d',coat='#cb8043',dark='#90482d'
const swings=[[1.1,0],[1.55,.42],[1.95,-.44],[2.33,.66],[2.72,-.72],[3.12,.86],[3.51,-.74],[3.96,.99],[4.53,-1.06],[4.72,-1.06],[5.4,-1.06],[5.87,.88],[6.22,-.65],[6.6,.69],[7.02,0]].map(([time, offset]) => [time, offset < 0 ? offset * .67 : offset])
export function draw(ms){
 const {t,h,r,b,key}=clock(ms),tip=h(4.14,4.53,5.34,5.85),s=key(...swings.flat()),wag=h(.32,.72,7.47,8),jump=b(.94,1.1,1.35)+b(6.84,7.03,7.3)
 const c={...rig.channels(0),tilt:-14*b(.07,.34,.89)+10*b(7.02,7.31,7.64),lift:6*b(.8,.94,1.1)-10*jump,lookX:h(.12,.3,.82,1)-h(4,4.25,5.45,5.69),lookY:.78*tip,mouth:.65*h(1.11,1.42,4.06,4.35)+.6*h(5.58,5.91,7.38,7.8),glad:h(1.47,2,3.7,4.11)+h(5.52,5.99,7.54,8),lid:jump,wag:wag*sin(19*t)}
 const f=rig.figure(c)
 if(t<1.1||t>=7.02)return svg(g('sit',f,T(26,0)))
 const x=165+100*s,y=171-24*Math.abs(s)-9*tip,tx=89*sin(t*18)*(.7-.5*tip)+48*s-14*tip,ty=-85+13*Math.abs(tx/100)
 const tail=g('tail',path('M0 8Q'+tx+' -25 '+tx+' '+ty,'none',18)+path('M0 8Q'+tx+' -25 '+tx+' '+ty,'none',11,coat)+path('M'+tx+' '+ty+'l0 9','none',10,'#fff6e4'),T(x,y))
 function hind(side){
 let i=1;while(i<swings.length-1&&t>swings[i][0])i++
 const [a,v]=swings[i-1],[z,u]=swings[i],phase=(t-a)/(z-a),steps=z-a>.30?2:1,step=Math.min(steps-1,Math.floor(phase*steps)),p=clamp(2*(phase*steps-step)-(side===1?0:1))
 const fx=165+side*36-(side===1?10*tip:0)+90*(v+(u-v)*ease((step+ease(p))/steps)),fy=255-(u===v?0:24*sin(PI*p))-(side===1?32*h(4.58,4.85,5.17,5.34):0)
 const ax=x+side*22,ay=y+10,kx=(ax+fx)/2+side*6,ky=fy-32
 const d='M'+ax+' '+ay+'Q'+((ax+kx)/2)+' '+ky+' '+kx+' '+ky+'L'+fx+' '+(fy-12)
 return g(side<0?'far-hind-leg':'near-hind-leg',path(d,'none',37)+path(d,'none',30,side<0?dark:coat)+place(art['hind-paw2'].replace('trooper-hind-paw','trooper-foot'+side),T(fx,fy)))
 }

 const spine=path(`M165 185 Q${(x+165)/2} ${y+16} ${x} ${y}`,'none',81)+path(`M165 185 Q${(x+165)/2} ${y+16} ${x} ${y}`,'none',74,coat)
 const chest=g('chest',path('M119 132Q96 224 160 234Q218 233 208 137Z',coat,3.8)+path('M122 151Q158 170 191 153L166 232Q111 218 122 151','#fff6e4'))
 const head=place(part(f,'head'),T(22-15*s+6*tip,2-8*jump,0)+R(13*s-22*tip,140,140))
 const gear=place(part(f,'equipment'),T(16-9*s,0)+R(11*s,143,155))
 const body=tail+hind(-1)+spine+hind(1)+'<g stroke="none">'+dot(x,y,37,coat)+dot(165+.78*(x-165),y+4,30,coat)+'</g>'+place(part(f,'far-foreleg'),'translate(19 0) rotate(9 110 275)')+chest+place(part(f,'near-foreleg'),'translate(40 0) rotate(-9 158 275)')+gear+head
 return svg(dot(163,284,150,'#48293a23',11)+dot(165,265,154,'#48293a19',10)+'<g fill="'+coat+'" stroke="'+ink+'" stroke-width="3.7">'+body+'</g>','wiggle')
}
