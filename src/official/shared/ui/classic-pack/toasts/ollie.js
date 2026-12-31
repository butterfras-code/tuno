// Classic Ollie's super toast: the daydream. Time in ms. The rig is his sitting figure; what it cannot do is drawn here.
import * as rig from '../ollie.js'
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
  "head2": "<g id=\"ollie-head\" transform=\"translate(132 135) rotate(-4) scale(1.05) translate(-132 -150)\" display=\"inline\"><g id=\"ollie-ears\"><g id=\"ollie-far-ear\" transform=\"translate(79 75) rotate(-26) scale(1)\" data-pivot=\"85 83\"><path d=\"M-23 12C-39 -34 34 -37 23 12Z\" fill=\"#47221a\" stroke=\"#432119\" stroke-width=\"3.8\"/><path d=\"M-14 6Q-13 -18 2 -14Q15 -13 15 6Z\" fill=\"#ffcca2\" stroke=\"none\" stroke-width=\"0\"/></g><g id=\"ollie-near-ear\" transform=\"translate(189 75) rotate(26) scale(1)\" data-pivot=\"181 80\"><path d=\"M-23 12C-39 -34 34 -37 23 12Z\" fill=\"#47221a\" stroke=\"#432119\" stroke-width=\"3.8\"/><path d=\"M-14 6Q-13 -18 2 -14Q15 -13 15 6Z\" fill=\"#ffcca2\" stroke=\"none\" stroke-width=\"0\"/></g></g><use href=\"#ollie-face\" fill=\"#e79850\"/><g clip-path=\"url(#ollie-head-clip)\"><path fill=\"#c97438\" d=\"M59 132Q129 184 215 117V179H59Z\"/><path fill=\"#ffc477\" d=\"M70 103Q79 73 116 67Q86 79 80 101Z\"/><path fill=\"#52251c\" d=\"M91 90Q101 88 111 79L122 93Q125 97 128 92L138 78Q148 87 164 87Q150 80 136 66L125 83L111 67Q101 82 91 90ZM55 112Q73 114 84 133Q70 125 55 127ZM217 113Q195 108 171 131Q195 122 218 133Z\"/></g><use href=\"#ollie-face\" fill=\"none\" stroke=\"#432119\" stroke-width=\"3.8\"/><path d=\"M68 117Q63 126 56 130L67 132Q66 143 61 148Q79 159 89 155Q98 180 123 193Q151 192 166 164Q195 166 206 147L199 143Q212 139 216 128Q205 125 198 115Q166 138 127 129Q95 138 68 117Z\" fill=\"#fff2d9\" stroke=\"#432119\" stroke-width=\"3.6\"/><path d=\"M69 105Q81 109 92 118Q75 115 67 115ZM202 98Q183 100 169 116Q186 108 205 109Z\" fill=\"#52251c\" stroke=\"none\" stroke-width=\"0\"/><g id=\"ollie-eyes\" transform=\"translate(0 0)\" display=\"inline\"><g id=\"ollie-far-eye\" transform=\"translate(97 113) scale(0.91 0.95)\" display=\"inline\"><clipPath id=\"ollie-far-eye-visible\"><path d=\"M-16-5Q-2-13 16-3V24H-16Z\"/></clipPath><g clip-path=\"none\" display=\"inline\"><path d=\"M-16-5Q-2-13 16-3C14 20-14 19-16-5Z\" fill=\"#82ad52\" stroke=\"#432119\" stroke-width=\"3.1\"/><g clip-path=\"url(#ollie-far-eye-opening)\"><g transform=\"translate(0 -1.6)\"><path d=\"M-13-3Q-1-8 13-2C10 17-10 17-13-3Z\" fill=\"#c3e67d\"/><path d=\"M0-5C8-5 8 11 0 11C-8 11-8-5 0-5Z\" fill=\"#181318\"/><circle cx=\"-2.4\" cy=\"0\" r=\"2.65\" fill=\"#fffdf6\"/></g></g><path d=\"M-16-5Q-2-13 16-3\" fill=\"none\" stroke=\"#432119\" stroke-width=\"3.5\"/></g><clipPath id=\"ollie-far-eye-opening\"><path d=\"M-16-5Q-2-13 16-3C14 20-14 19-16-5Z\"/></clipPath><g clip-path=\"url(#ollie-far-eye-opening)\" display=\"none\"><path fill=\"#e79850\" d=\"M-16-5Q-2-13 16-3L23 0V-22H-23V0Z\"/></g><path d=\"M-16-5Q-2-13 16-3\" fill=\"none\" stroke=\"#432119\" stroke-width=\"3.6\" display=\"none\"/></g><g id=\"ollie-near-eye\" transform=\"translate(153 114) scale(1 1)\" display=\"inline\"><clipPath id=\"ollie-near-eye-visible\"><path d=\"M-17-4Q-1-14 17-6V24H-17Z\"/></clipPath><g clip-path=\"none\" display=\"inline\"><path d=\"M-17-4Q-1-14 17-6C15 19-14 20-17-4Z\" fill=\"#82ad52\" stroke=\"#432119\" stroke-width=\"3.1\"/><g clip-path=\"url(#ollie-near-eye-opening)\"><g transform=\"translate(0 -1.6)\"><path d=\"M-14-2Q0-9 14-4C12 16-11 18-14-2Z\" fill=\"#c3e67d\"/><path d=\"M0-6C9-6 9 11 0 11C-9 11-9-6 0-6Z\" fill=\"#181318\"/><circle cx=\"-2.6\" cy=\"-1\" r=\"2.85\" fill=\"#fffdf6\"/></g></g><path d=\"M-17-4Q-1-14 17-6\" fill=\"none\" stroke=\"#432119\" stroke-width=\"3.5\"/></g><clipPath id=\"ollie-near-eye-opening\"><path d=\"M-17-4Q-1-14 17-6C15 19-14 20-17-4Z\"/></clipPath><g clip-path=\"url(#ollie-near-eye-opening)\" display=\"none\"><path fill=\"#e79850\" d=\"M-17-4Q-1-14 17-6L23 0V-22H-23V0Z\"/></g><path d=\"M-17-4Q-1-14 17-6\" fill=\"none\" stroke=\"#432119\" stroke-width=\"3.6\" display=\"none\"/></g><path fill=\"#432119\" d=\"M83 100Q93 89 108 101Q96 97 83 100ZM138 99Q150 78 170 95Q154 89 138 99Z\"/></g><g id=\"ollie-jaw\" transform=\"translate(0 0)\" display=\"inline\"><path d=\"M94 138Q93 192 124 193Q157 191 155 137Z\" fill=\"#fff2d9\" stroke=\"#432119\" stroke-width=\"3.5\"/><path d=\"M98 138C101 201 151 201 151 138Z\" fill=\"#612332\" stroke=\"#432119\" stroke-width=\"3\"/><path d=\"M106 171Q108 161 124 164Q140 161 143 171Q126 196 106 171\" fill=\"#f48d87\" stroke=\"none\" stroke-width=\"0\"/><path d=\"M124 165V171\" fill=\"none\" stroke=\"#bd5156\" stroke-width=\"2\"/><path d=\"M100 139L111 141Q110 154 105 158Q101 153 100 139M138 141L149 139Q148 153 143 158Q139 154 138 141\" fill=\"#fff6e4\" stroke=\"#432119\" stroke-width=\"2\"/></g><g id=\"ollie-open\" transform=\"translate(124 138)\" display=\"none\"><clipPath id=\"ollie-bowl\"><path d=\"M-7 4Q0 3 7 4C6 5 3 6 0 6C-3 6-6 5-7 4Z\"/></clipPath><path fill=\"#642834\" d=\"M-7 4Q0 3 7 4C6 5 3 6 0 6C-3 6-6 5-7 4Z\"/><g clip-path=\"url(#ollie-bowl)\"><path fill=\"#f68d87\" d=\"M-13 28Q-12 14 0 17Q12 14 14 28Z\"/><path fill=\"#ffb1a0\" d=\"M-8 21Q-6 17 0 19Q-6 20-8 21\"/></g><path fill=\"none\" stroke=\"#432119\" stroke-width=\"2.7\" d=\"M-7 4Q0 3 7 4C6 5 3 6 0 6C-3 6-6 5-7 4Z\"/></g><g id=\"ollie-treat\" transform=\"translate(124 145)\" opacity=\"0\"/><g id=\"ollie-muzzle\" transform=\"translate(124 132)\" display=\"inline\"><clipPath id=\"ollie-lip\"><path d=\"M-40 -20H40V20H23L 17 5 Q 9 13 0 6 Q -6 12 -13 8L-23 21H-40Z\"/></clipPath><g clip-path=\"none\"><path fill=\"#fff2d9\" d=\"M0-8C-14-15-33-9-30 4C-28 16-12 17 0 12C14 19 34 13 33 0C32-11 14-15 0-8Z\"/><path fill=\"#ef8e80\" stroke=\"#432119\" stroke-width=\"2.45\" d=\"M-9-4Q-10-9 0-7Q10-9 9-4Q8 0 0 3Q-8 0-9-4Z\"/></g><path fill=\"none\" stroke=\"#432119\" stroke-width=\"2.7\" d=\"M0 3V6Q-6 12-13 8M0 6Q9 13 17 5\"/><g id=\"ollie-whiskers\" fill=\"none\" stroke=\"#562a1d\" stroke-width=\"1.8\" transform=\"rotate(0 0 0)\"><path d=\"M-24 0Q-55-7-81 1M-24 5Q-54 4-76 17M25-1Q59-7 89 2M25 5Q63 5 84 19\"/></g></g></g>"
}
export const BOX=[-75,-180,470,480],LENGTH=9400,HELD=4360,REVEAL=3760,LOUD=true
const name='ollie',ink='#432119'
export function draw(ms){
 const {t,h,r,b,key}=clock(ms)
 const growth=key(0,0,1,0,1.48,.29,1.8,.21,2.28,.62,2.62,.53,3.32,1.04,3.66,1,4.84,1,5.18,-.05,5.43,0)
 const tiger=clamp((growth-.15)/.85), roar=h(3.61,3.93,6.08,6.38), shut=h(4.57,4.78,7.08,7.24)
 const down=h(7.84,8.27,8.87,9.37),idea=b(.14,.59,1.12)
 const c={...rig.channels(0),lift:-idea*8-10*tiger-6*roar+9*down,tilt:14*idea+15*down+roar*(2*sin(30*t)-3),lookY:down-.92*idea,glad:shut,lid:b(.82,.91,1.02),wag:.55*sin(7*t)*h(.2,.6,8,9),mouth:roar}
 let f=rig.figure(c)
 const ear=(id,x,a,b)=>{const d=blend(a,b,tiger)
 f=part(f,id,()=>g(id,path(d,tiger>.69?'#54281c':'#e79850',3.8)+g(id+'-inside',path(d,'#f5b08b'),T(x,78,0,.65)+' translate('+(-x)+' -78)'),R((x<100?-1:1)*(18*down+10*tiger-7*idea),x,80)))}
 ear('far-ear',85,'M67 100C60 82 59 36 68 31C77 26 101 51 114 69Z','M60 98C43 83 45 56 64 51C85 44 100 52 105 75Z')
 ear('near-ear',181,'M152 67C166 48 195 24 202 29C211 35 209 79 202 101Z','M159 72C165 47 188 40 204 50C224 63 218 88 202 99Z')
 const cheeks=art.head2.match(/<path d="M68 117.*?(?=<g id="ollie-eyes")/)[0]
 f=part(f,'eyes',s=>g('ruff',cheeks,T(132,135,0,Math.max(.001,tiger))+' translate(-132 -135)',tiger>.05)+s)
 // The ruff comes down over his throat, so the collar sits a little lower while he is a tiger.
 f=part(f,'collar',s=>g('collar-low',s,T(0,8*tiger)))
 const maw=inner(part(art.head2,'jaw')),idx=maw.lastIndexOf('<path')
 f=part(f,'jaw',s=>s+g('roar',maw.slice(0,idx)+g('fangs',maw.slice(idx),T(124,139,0,Math.max(.001,tiger))+' translate(-124 -139)',tiger>.05),'translate(0 139) scale(1 '+Math.max(.001,roar)+') translate(0 -139)',roar>.02))
 f=part(f,'open',s=>s.replace('display="inline"','display="none"'))
 for(const id of ['far-eye','near-eye'])f=part(f,id,s=>g(id+'-surprise',s,'translate(0 114) scale(1 '+(1+.48*h(7.08,7.26,8.81,9.35))+') translate(0 -114)'))
 const rays=Array.from({length:12},(_,i)=>g('ray'+i,path('M0 0h'+(10+8*tiger+4*sin(23*t+i)),'none',3.6,'#ef9c32'),T(130,112,i*15-172)+' translate('+(101+6*sin(17*t))+ ' 0)',roar>.7)).join('')
 return svg(g('growth',f.replaceAll('#914320',tiger>.65?'#52251c':'#914320')+rays,T(151,284,0,1+.53*growth)+' translate(-151 -284)'))
}
