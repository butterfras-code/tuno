// Ground-level cross section. Work in header-height units so the timber and
// foreground stay close to the viewer even on a very wide projector.
export function underShed(c: CanvasRenderingContext2D,width: number,height: number,uno: HTMLImageElement){
  const scale=height/220,w=width/scale,small=width<=700;
  c.save();c.scale(scale,scale);
  let seed=21;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  const fill=(color: string | CanvasGradient,x: number,y: number,a: number,b: number)=>{c.fillStyle=color;c.fillRect(x,y,a,b)};
  const shape=(color: string | CanvasGradient,d: string)=>{c.fillStyle=color;c.fill(new Path2D(d))};
  const line=(color: string | CanvasGradient,n: number,d: string)=>{
    c.strokeStyle=color;c.lineWidth=n;c.stroke(new Path2D(d));
  };
  function oval(color: string | CanvasGradient,x: number,y: number,a: number,b: number,angle=0){
    c.fillStyle=color;c.beginPath();c.ellipse(x,y,a,b,angle,0,Math.PI*2);c.fill();
  }
  function gradient(y: number,end: number,...colors: string[]){
    const g=c.createLinearGradient(0,y,0,end);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    return g;
  }
  // Bright slices of yard beyond the low sill.
  fill(gradient(46,148,'#9bdef3','#fffec2','#b8d859'),0,0,w,220);
  for(let i=0;i<w/3;i++)oval(random()>.5?'#75a4439e':'#efffa5d9',random()*w,72+random()*29,random()*17+2,random()*7);
  for(let x=-6;x<w;x+=21){
    const y=89+random()*11;
    fill(['#d7af72','#edca85','#cba069'][Math.floor(random()*3)]!,x,y,20,126-y);
    fill('#ffda91',x,y,2,125-y);
    fill('#75573977',x+17,y,3,125-y);
    oval('#745332',x+10,108,1.2,1);
  }
  fill('#85653f',0,113,w,7);
  fill('#ebca86',0,113,w,1.6);
  for(let i=0;i<w/3;i++)oval(random()>.46?'#fff493':'#699340',random()*w,125+random()*14,random()*12+2,random()*2);
  // The ground changes from warm dry earth to deep, cool umber in the shade.
  fill(gradient(135,214,'#efcb7a','#a28b62','#796b55','#6e6554'),0,135,w,90);
  for(let i=0;i<w;i++){
    const y=134+random()*85;
    oval(i%3?'#251c183d':'#ffdb983b',random()*w,y,random()*(y-127)*.1+1,.5+random()*1.1,-.08);
  }
  function grass(x: number,y: number,k: number){
    c.save();c.translate(x,y);c.scale(k,k);
    shape('#53632e','M0 0Q-6 -18 -17 -20Q-7 -20 0 -7Q-4 -29 4 -33Q0 -25 4 -8Q9 -20 17 -16Q8 -15 5 0Z');
    shape('#acc64c','M1 0Q-1 -19 -9 -29Q2 -21 3 -6Q6 -29 12 -29Q6 -16 5 0Z');
    c.restore();
  }
  for(let x=0;x<w;x+=6+random()*29)grass(x,137+random()*4,.16+random()*.48);
  // Daylight spills across the dirt at the mouth of the shed.
  for(const x of [w*.13,w*.76]){
    c.save();c.translate(x,137);c.scale(1,.23);
    const spill=c.createRadialGradient(0,0,0,0,0,145);
    spill.addColorStop(0,'#fffcb4be');spill.addColorStop(1,'#fff5ad00');
    fill(spill,-145,-145,290,290);c.restore();
  }
  // Oak trunk and winding surface roots receding to the fence.
  c.save();c.translate(w*(small ? .34 : .29),0);
  shape('#514b35','M-36 18H33Q17 100 38 124L91 144L43 137Q4 147 83 163L119 186L69 171Q-20 158 -5 137L-54 148L-103 151L-46 137Q-10 126 -36 18Z');
  line('#87744c',5,'M-9 52Q-2 125 -24 132L-62 144M14 80Q0 132 27 130L56 138M20 138Q9 151 74 166L102 177');
  line('#332e25',3,'M-14 68Q0 126 -31 135M8 126Q-16 150 61 165');
  c.restore();
  // Paired concrete piers with a recessed end face and two hollow cores.
  function pier(x: number,mirror: number,k: number){
    c.save();c.translate(x,148);c.scale(mirror*k,k);
    oval('#241f1b7a',-23,0,116,9);
    shape('#67695e','M0 -108L48 -95V-12L0 1Z');
    fill(gradient(-110,0,'#323839','#626764','#505858'),-151,-108,151,109);
    for(let i=0;i<200;i++)oval(i%2?'#dfe5c229':'#19242455',-150*random(),-105*random(),random()*2+.4,.9);
    for(const y of [-94,-51]){
      shape('#353e3a','M8 '+y+'l31 5v27l-31 -1Z');
      shape('#1f2928','M8 '+y+'l25 5v21l-25 -2Z');
    }
    line('#aeb4a0',2,'M0 -102V0L48 -12');
    c.restore();
  }
  pier(w*.065,1,1);
  pier(w*.93,-1,1.07);
  // Near plywood, knots, seams, joists and a thin lit edge.
  fill(gradient(0,56,'#463328','#856242','#c79d5d'),0,0,w,55);
  for(let i=0;i<w/3;i++){
    const x=random()*w,y=random()*49;
    line(i%3?'#22181166':'#ffd17b42',.6+random(), 'M'+x+' '+y+'q30 '+(random()*8-4)+' 68 1t58 -1');
  }
  for(let x=26;x<w;x+=247){
    for(let i=1;i<5;i++)line('#2d211991',1.3,'M'+(x-12*i)+' 29q'+(i*12)+' '+(-4*i)+' '+(i*24)+' 0q-'+(i*12)+' '+(i*5)+' -'+(i*24)+' 0');
    oval('#372719',x,29,9,2);
  }
  for(const fraction of [.07,.33,.67,.93]){
    const x=w*fraction,dx=(fraction-.5)*210;
    shape('#302721','M'+x+' 52l'+dx+' -55h42L'+(x+18)+' 52Z');
    line('#aa8155',2,'M'+x+' 51l'+dx+' -55');
  }
  fill(gradient(44,61,'#221b17','#493224'),0,44,w,17);
  fill('#c6975e',0,60,w,2);
  // Darken the central bay behind the lettering, retaining daylight at both sides.
  const shade=c.createLinearGradient(0,0,w,0);
  for(const [p,a] of [[0,.14],[.18,0],[.34,0],[.46,.84],[.54,.84],[.66,0],[.84,0],[1,.16]] as const)shade.addColorStop(p,'rgba(28,51,45,'+a+')');
  fill(shade,0,0,w,220);
  const bounce=gradient(163,220,'#6e655400','#6e6554');
  fill(bounce,0,163,w,57);
  grass(w*.32,165,.83);grass(w*.885,163,.95);grass(w*.9,166,.6);
  for(let i=0;i<w/37;i++){
    const x=random()*w,y=166+random()*49,r=2+random()*7;
    if(Math.abs(x-w*.5)<w*.13)continue;
    oval('#181c19',x+1,y+2,r+1,r*.4);
    oval('#777060',x,y,r,r*.45,-.22);
  }
  // Exposed root, with a thin strip of reflected light on the top edge.
  c.save();c.translate(w*.31,175);
  shape('#2d231f','M-58 -29Q16 8 53 1Q12 20 -11 8Q-24 21 -17 40Q-45 23 -29 1Z');
  shape('#604632','M-55 -27Q9 6 44 3Q26 10 -18 4Q-31 9 -20 33Q-33 26 -27 1Z');
  line('#99704c',3,'M-53 -27Q-19 4 40 4M-26 5Q-29 16 -22 28');
  c.restore();
  if(uno?.naturalWidth){
    const k=Math.min(1,w*(small ? .00173 : .00145));
    const x=w*(small ? .154 : .182);
    c.save();c.translate(x,211);c.scale(k,k);
    oval('#121815bf',0,-7,100,12);
    c.shadowColor='#ffe4a1';c.shadowBlur=3;c.shadowOffsetY=-2;
    c.drawImage(uno,-86,-147,174,147);
    c.restore();
  }
  grass(w*.04,215,1.27);grass(w*.055,212,.74);
  c.restore();
}
