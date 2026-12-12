import {underShed} from './under.js';
import restingSvg from '../src/assets/uno-rest.svg' with {type:'text'};
import {yard,crown} from './yard.js';
import trooperPose from '../src/assets/yard-pack/trooper-rest.svg';
import {createShed} from '../src/apps/tunotes/ui/yard-guard-shed.ts';

export const directions = [
  {id:'paper',label:'Paper & Ink'},
  {id:'sunny',label:'Sunny Yard'},
  {id:'under',label:'Under the Shed'},
  {id:'shade',label:'Shady Afternoon'},
  {id:'shed',label:'Nightfall (original)'}
];

// Draw at display resolution. Keep the original Yard Guard silhouette and joinery.
function landscape(canvas, night, uno, trooper, sunny, under) {
  const ctx=canvas.getContext('2d');
  const {clientWidth:w,clientHeight:h}=canvas;
  if(!w||!h)return;
  const scale=Math.min(2,devicePixelRatio);
  canvas.width=w*scale;canvas.height=h*scale;
  ctx.scale(scale,scale);
  if(under)return underShed(ctx,w,h,uno);
  if(trooper)return yard(ctx,w,h,uno,trooper,sunny);
  function path(d,color,stroke=0){
    const p=new Path2D(d);
    if(stroke){ctx.strokeStyle=color;ctx.lineWidth=stroke;ctx.stroke(p)}
    else {ctx.fillStyle=color;ctx.fill(p)}
  }
  function circle(x,y,r,color){
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  }
  const unit=Math.min(h/200,w/660);
  const x=w<701?w*.105:Math.max(w*.135,w/2-510);
  const y=h-24*unit;
  ctx.save();ctx.translate(x,y);ctx.scale(unit,unit);
  if(night){
    if(w<701)ctx.translate(-44,-28);
    const light=ctx.createRadialGradient(54,-120,5,54,-120,160);
    light.addColorStop(0,'#6be5f951');light.addColorStop(1,'#529efa00');
    circle(54,-120,160,light);
    path('M67 -151 A29 29 0 1 0 88 -111 Q48 -109 67 -151','#fff3c4');
  }else{
    circle(w<701?0:74,-105,40,'#ffcc60');
    path('M-130 -99q9 -16 23 -12q8 -29 38 -10q22 -7 32 19Z M71 -90q12 -14 21 -10q16 -26 37 -6q16 -1 24 16Z','#fffdf6');
  }
  ctx.restore();
  if(night) for(let i=1;i<74;i++){
    const sx=(i*199.45)%w,sy=(i*i*31.07)%(h*.9);
    if(Math.abs(sx-w*.5)<145 && sy<h*.78)continue;
    circle(sx,sy,i%3===0?1.35:.8,'#b0f9ff99');
    if(i%9===0)path('M'+sx+' '+sy+'l-1 -5 -1 5 -4 1 4 1 1 5 1 -5 4 -1Z','#ffe7ac');
  }
  for(let side=0;side<2;side++){
    ctx.save();ctx.translate(side?w:0,h);ctx.scale(side?-1:1,unit);
    const length=w*.43;
    for(let i=0;i<2;i++){
      ctx.save();ctx.scale(length/520,1);
      path(i?'M0 0V-52 Q80 -74 192 -35 T520 0Z':'M0 0V-90 Q96 -36 190 -58 T520 0Z',
        (night?['#25415a','#195050']:['#bcded5','#83bca6'])[i]);
      ctx.restore();
      if(!i)for(const [px,size] of [[.02,1.2],[.086,.9],[.4,.75],[.47,.51]]){
        ctx.save();ctx.translate(px*length,px<.1?-48:-33);ctx.scale(size,size);
        const leaf=night?'#193e4c':'#58988a';
        path('M-5 4L-3 -27L-23 -51L-4 -38L8 -65L4 -36L26 -48L4 -24L6 4Z',leaf);
        crown(ctx,0,-57,39,leaf);ctx.restore();
      }
    }
    ctx.restore();
  }
  if(night){
    ctx.save();ctx.translate(x-53*unit,y-129*unit);ctx.scale(unit*.62,unit*.62);
    ctx.translate(-822,-243);ctx.filter='brightness(.78) saturate(.85)';
    createShed()(ctx,false);ctx.restore();
    if(uno?.naturalWidth){
      ctx.save();
      ctx.translate(x-33*unit,y-19*unit);
      ctx.scale(unit,unit);
      ctx.drawImage(uno,0,0,44,30);
      ctx.restore();
    }
    for(let i=0;i<21;i++){
      ctx.shadowColor='#ffcb56';ctx.shadowBlur=9;
      circle((i*81.1)%w,h-(10+i*i%41)*unit,1.7,'#ffec89');
    }
    ctx.shadowBlur=0;
  }
  if(w<1000)return;
  ctx.save();ctx.translate(x+unit*117,y);ctx.scale(unit,unit);
  ctx.lineCap='round';
  for(let i=0;i<5;i++)path('M0 '+(-46+i*6)+' q62 8 139 -45',night?'#82dcd553':'#32596d54',1.3);
  for(const [nx,ny,color] of [[42,-37,night?'#75eed4':'#166a6a'],[93,-62,night?'#ffca7c':'#c3533e']]){
    ctx.save();ctx.translate(nx,ny);ctx.rotate(-.21);path('M0 0v-22h15v5H3V0Z',color);circle(-3,1,5,color);ctx.restore();
  }
  ctx.restore();
}

export function decorate(doc,id){
  if(!directions.some(d=>d.id===id))return;
  const night=id==='shed';
  doc.documentElement.dataset.direction=id;
  const css=doc.createElement('link');
  css.rel='stylesheet';css.href='/studio/directions.css';
  const ready=new Promise((resolve,reject)=>{css.onload=resolve;css.onerror=reject});
  doc.head.append(css);
  const header=doc.querySelector('.launcher-heading-row,main > .launcher-brand');
  if(header){
    const sky=doc.createElement('canvas');
    sky.className='yard';sky.setAttribute('aria-hidden','true');
    header.prepend(sky);
    const backyard=id==='shade'||id==='sunny';
    const under=id==='under';
    const uno=night||backyard||under?new Image():null;
    const trooper=backyard?new Image():null;
    const paint=()=>landscape(sky,night,uno,trooper,id==='sunny',under);
    if(trooper){trooper.onload=paint;trooper.src=trooperPose}
    if(uno){
      uno.onload=paint;
      // Remove the indoor mat only from the studio's close-up.
      const onDirt=restingSvg.replace(/<path id="[^"]*part 0[45]"[^>]*>/g,'');
      uno.src='data:image/svg+xml,'+encodeURIComponent(under?onDirt:restingSvg);
    }
    const observer=new ResizeObserver(paint);
    observer.observe(sky);
    doc.defaultView.addEventListener('pagehide',()=>observer.disconnect(),{once:true});
    const back=doc.querySelector('.arcade-back');
    if(back)header.append(back);
    doc.querySelectorAll('.launcher-card').forEach(card=>{
      const art=doc.createElement('div');
      art.className='art';
      card.prepend(art);art.append(card.querySelector('img'));
    });
  }
  return ready;
}
