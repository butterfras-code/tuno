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
 // Unfold over the two little jumps. The shoulders, head and feet enter
 // and leave the dance at the same anchors as the sitting drawing.
 const up=h(.91,1.27,6.85,7.25)
 if(!up)return svg(g('sit',f,T(26,0)))
 const mix=(a,b)=>a+(b-a)*up
 const x=mix(228,165+100*s),y=mix(236,171-24*Math.abs(s)-9*tip)
 const tx=mix(72,89*sin(t*18)*(.7-.5*tip)+48*s-14*tip),ty=mix(-40,-85+13*Math.abs(tx/100))
 const sweep=`M0 8Q${mix(65,tx)} ${mix(34,-25)} ${tx} ${ty}`
 const tail=g('tail',path(sweep,'none',18)+path(sweep,'none',11,coat)+path('M'+tx+' '+ty+'l0 9','none',10,'#fff6e4'),T(x+12*(1-up),y+15*(1-up),13*c.wag*(1-up)))
 function hind(side){
   let i=1
   while(i<swings.length-1&&t>swings[i][0])i++
   const [a,v]=swings[i-1],[z,u]=swings[i],phase=clamp((t-a)/(z-a))
   const steps=z-a>.30?2:1,step=Math.min(steps-1,Math.floor(phase*steps))
   const p=clamp(2*(phase*steps-step)-(side===1?0:1))
   // Stagger the two weight transfers so a foot stays down under the rump.
   const near=side===1,load=near?ease((up-.35)/.65):ease(up/.65)
   const offset=90*(v+(u-v)*ease((step+ease(p))/steps))
   const fx=(near?218:201)*(1-load)+(165+side*36-(near?10*tip:0)+offset)*load
   const fy=272-17*load-13*sin(PI*load)-(u===v?0:24*sin(PI*p))-(near?32*h(4.58,4.85,5.17,5.34):0)
   const ax=x+side*mix(6,18),ay=y+10*up
   const kneeX=.57*ax+.43*fx+side*5,kneeY=.57*ay+.43*fy
   const hockX=fx+side*mix(14,5),hockY=fy-mix(19,28)
   const width=mix(20,17)
   const extended=`M${ax-width} ${ay-8}Q${kneeX-width} ${kneeY} ${hockX-11} ${hockY}Q${hockX-10} ${fy-18} ${fx-13} ${fy-7}Q${fx} ${fy+5} ${fx+13} ${fy-7}Q${hockX+10} ${fy-18} ${hockX+11} ${hockY}Q${kneeX+width} ${kneeY} ${ax+width} ${ay-8}Q${ax} ${ay-8} ${ax-width} ${ay-8}Z`
   // A single contour carries the round seated thigh into the standing leg.
   // Its white paw stays attached to the same ankle for the whole movement.
   const seated='M199 229Q196 246 201 260Q205 273 213 278Q231 287 250 280Q260 275 254 263Q267 249 261 229Q253 194 199 229Z'
   const lift=ease(up/.55)
   const d=near?blend(seated,extended,lift):extended
   const crease=near?'<g transform="'+T(246-20*lift,254-30*lift,0,1-lift)+' translate(-220 -254)">'+path('M184 258Q224 255 227 224Q238 251 216 264L224 273Q212 264 178 268Z','#974a2c')+'</g>':''
   return g(near?'near-hind-leg':'far-hind-leg',path(d,near?coat:dark,3.7)+crease+place(art['hind-paw2'].replace('trooper-hind-paw','trooper-foot'+side),T(fx,fy)))
 }
 const back=`M165 185 Q${(x+165)/2} ${y+16} ${x} ${y}`
 const spine=path(back,'none',mix(63,81))+path(back,'none',mix(56,74),coat)
 // Both chest silhouettes meet the same forelegs.
 const chest=g('chest',
   path(blend('M136 132Q96 214 185 248Q198 251 201 215Q217 198 237 207Q227 180 214 137Z','M119 132Q96 224 160 234Q179 234 191 223Q203 212 207 191Q211 169 208 137Z',ease(up/.53)),coat,3.8)+
   path(blend('M134 146Q153 161 178 150L173 239Q114 221 134 146','M122 151Q158 170 191 153L166 232Q111 218 122 151',up),'#fff6e4'))
 const head=place(part(f,'head'),T(mix(26,22-15*s+6*tip),mix(c.lift,2-8*jump))+R(mix(9+c.tilt,13*s-22*tip),140,140))
 const gear=place(part(f,'equipment'),T(mix(26,16-9*s),mix(.78*c.lift,0))+R(mix(.1*c.tilt,11*s),143,155))
 const fore=(id,dx,angle,pivot)=>place(part(f,id),T(mix(26,dx),0)+R(angle*up,pivot,275))
 const hips='<g stroke="none">'+dot(x,y,mix(28,37),coat)+dot(165+.78*(x-165),y+4,30,coat)+'</g>'
 const body=tail+hind(-1)+spine+hind(1)+hips+fore('far-foreleg',19,9,110)+chest+fore('near-foreleg',40,-9,158)+gear+head
 const shadows=dot(mix(198,163),284,mix(102,150),'#48293a23',11)+dot(165,265,154,'#48293a19',10*up)
 return svg(shadows+'<g fill="'+coat+'" stroke="'+ink+'" stroke-width="3.7">'+body+'</g>','wiggle')
}
