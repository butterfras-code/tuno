import { drawing } from './environment.ts';

// One meadow from the fence line to the bottom of the page. Depth, blade
// size and the width of the shadow penumbra are tied to the same horizon.
export function meadow(c:CanvasRenderingContext2D,w:number,bottom:number){
  const {random,fill,oval,shape,patch,line}=drawing(c,971);
  const depth=(y:number)=>Math.min(1.95,.18+(y-128)/355);
  const turf=c.createLinearGradient(0,128,0,Math.max(bottom,540));
  turf.addColorStop(0,'#c7ce64');turf.addColorStop(.24,'#9db553');
  turf.addColorStop(.66,'#699349');turf.addColorStop(1,'#507544');
  fill(turf,0,128,w,bottom);
  // Broken canopy shadow sweeps across the lawn, leaving broad clearings.
  c.save();c.beginPath();c.rect(0,131,w,bottom);c.clip();
  const bands=Math.min(14,Math.ceil((bottom-128)/168));
  for(let row=0;row<bands;row++){
    const y=165+row*(bottom-128)/bands;
    const offset=random()*6;
    for(let x=-65;x<w+150;x+=50+random()*92){
      const v=y+Math.sin(offset+x/190)*68+random()*56;
      const k=depth(v);
      const light=Math.cos(x/200+offset)+Math.sin(x/127-row)+random()*.55>.35;
      patch(light?'#efec7944':'#204e4147',x,v,102+k*65,37+26*k,-.14-random()*.22);
      for(let j=0;j<6;j++){
        const sx=x+random()*260-130,sy=v+random()*94-47;
        patch(j%3===0?'#254e3b2e':light?'#fff29a59':'#b6d46159',
          sx,sy,13+random()*48*k,4+random()*12*k,-.22);
      }
    }
  }
  c.restore();
  // Little bare patches and windblown leaves sit underneath the grass.
  for(let i=0;i<Math.min(65,w*bottom/86500);i++){
    const y=204+random()*(bottom-204), x=random()*w,k=depth(y);
    c.save();c.translate(x,y);c.scale(.78*k,k*(.39+random()*.5));
    if(i%4===0){
      patch('#ab864c85',0,0,56,12,-.2);
      for(let j=0;j<8;j++)oval('#edbd754d',random()*80-40,random()*9-6,3+random()*8,1,-.16);
    }
    c.rotate(random()*1.68-.84);
    oval('#29372280',4,4,17,4);
    shape(i%2?'#c67a33':'#d6a044','M-17 0Q-14 -7 -6 -4Q-3 -9 3 -5Q9 -8 19 -1Q14 4 7 3Q6 9 -2 5Q-11 8-17 0');
    shape('#ffe29380','M-17 0Q-14 -7 -6 -4Q-3 -9 3 -5Q9 -8 19 -1L4 -2L-5 1Z');
    line('#795329',1,'M-21 2Q-4 -2 13 0M-4 0L1 -4M3 0L8 3');c.restore();
  }
  // Surround small groups of tall blades with shorter outlying shoots.
  function tuft(x:number,y:number,k:number,lit:boolean){
    c.save();c.translate(x,y);c.scale(k,k);c.rotate(random()*.46-.23);
    oval('#18351d62',7,1,14,2.7,.08);
    const lean=random()*10-5;
    for(let j=0;j<6;j++){
      const dx=(j-2.5)*5+lean, h=(10+random()*17)*(1-Math.abs(dx)*.02);
      const base=(j-3)*1.65;
      shape((lit?['#606f27','#9ca635','#c9d547']:['#274f31','#437534','#82a644'])[j%3]!,
        `M${base-2} 1Q${base} ${-h*.7} ${dx} ${-h}Q${base+2} ${-h*.5} ${base+1} 1`);
      if(j===4)line(lit?'#fff299':'#c0d45f',.9,`M${base} 0Q${base} ${-h*.7} ${dx} ${-h}`);
    }
    c.restore();
  }
  const area=w*(bottom-128);
  for(let i=0;i<Math.min(3400,area/460);i++){
    const x=random()*w,y=131+random()*(bottom-131),k=depth(y);
    oval(i%3?'#234e312d':'#ffe89555',x,y,k*(1+random()*6),k*.89,-.19);
  }
  for(let i=0;i<Math.min(290,area/14100);i++){
    const x=random()*w,y=141+random()*(bottom-141),k=depth(y);
    const lit=random()>.57;
    for(let j=0;j<6;j++){
      const dx=random()-.5;
      tuft(x+dx*(45+110*k),y+random()*23*k,k*(.94-Math.abs(dx))*(.34+random()*.8),lit);
    }
    if(i%8===0 && y>214){
      for(let j=0;j<2+i%3;j++){
        c.save();c.translate(x+random()*48*k,y+random()*10*k);
        c.scale(k*.78,k*.78);c.rotate(random()-.5);
        line('#425627',1.6,'M0 0Q3 -9 0 -21');
        c.translate(0,-21);
        for(let n=0;n<5;n++){c.rotate(Math.PI*.4);oval(i%2?'#ffdc6e':'#fff6cb',0,-3,1.8,3)}
        oval('#d68026',0,0,2,2);c.restore();
      }
    }
  }
}
