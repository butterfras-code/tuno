import { drawing } from './environment.ts';
// Ground-level cross section. Work in header-height units so the timber and
// foreground stay close to the viewer even on a very wide projector.
export function underShed(c: CanvasRenderingContext2D,width: number,height: number,uno: HTMLImageElement,total:number){
  const scale=height/220,w=width/scale,small=width<=700;
  c.save();c.scale(scale,scale);
  const bottom=total/scale;
  const {random,fill,shape,line,oval,gradient,patch}=drawing(c,21);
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
  // The soil runs from the grass line to the viewer, through the header edge.
  fill(gradient(134,282,'#efd583','#ad9168','#806950','#645646','#51493e'),0,134,w,bottom);
  fill(gradient(230,Math.max(480,bottom),'#1c343300','#1f33354a','#312e2a54'),0,230,w,bottom);
  for(let i=0;i<Math.min(260,w*bottom/19000);i++){
    const y=147+random()*(bottom-147), k=Math.min(1.6,.25+(y-130)/370);
    patch(i%3?'#e9ae7320':'#1b1d2424',random()*w,y,(70+random()*148)*k,24*k,-.08);
  }
  // Daylight rakes in from the upper right. The gaps between the beams
  // project long broken shapes onto the packed dirt.
  for(const f of [.21,.354,.686,.88]){
    const x=w*f, reach=180+random()*290;
    c.save();c.translate(x,134);c.scale(Math.min(1,w/1300)*(.7+random()*.5),reach/440);
    shape(gradient(0,440,'#fff3aa77','#ffce7630','#f7b95200'),
      'M-58 0H93L73 24Q101 16 61 44L-14 88Q8 94-45 117L-123 194Q-177 245-176 218L-321 352Q-428 413-378 367L-501 453L-402 346Q-464 365-351 287L-237 174Q-293 191-258 169L-164 112Q-186 109-152 84L-120 62Q-158 64-94 31Z');
    for(let i=0;i<15;i++){
      const y=random()*410;
      patch(i%3?'#ffe29828':'#ffe49b44',-y*1.12+random()*92-36,y,16+random()*70,3+random()*12,-.46);
    }
    c.restore();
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
  // The rear girder sits on a shaded central pier. Its broad face keeps
  // the wordmark quiet while the yard remains bright through both bays.
  const middle=small?0:Math.min(w*.22,Math.max(180,177/scale));
  if (!small) {
    const base=185;
    c.save();c.translate(w/2,0);
    oval('#251e1b77',0,base,1.4*middle,12);
    shape('#201e2466',`M${-middle} 171H${middle}l-122 111l${-2*middle} 32Z`);
    fill(gradient(57,base,'#1a2120','#374a42','#374640','#283331'),-middle,56,middle*2,base-55);
    for(const side of [-1,1]){
      c.save();c.scale(side,1);c.translate(middle,0);
      shape('#616954',`M0 57L15 61V${base-12}L0 ${base}Z`);
      line('#a19465',2,`M13 67V${base-13}`);
      fill('#d9bd7517',-6,65,5,base-72);
      c.restore();
    }
    for(let i=0;i<middle;i++){
      oval(i%2?'#b9ca9718':'#12171a3d',(random()*2-1)*middle,65+random()*(base-70),random()*2+.4,random()+.3);
    }
    fill('#20292570',-middle,116,2*middle,3);
    fill('#bfc78322',-middle,119,2*middle,1);
    for (const [offset,y] of [[-.43,64],[.53,119]] as const){
      fill('#1d2423ac',middle*offset,y,3,54);
      fill('#9da28337',middle*offset+3,y,2,53);
    }
    for(const side of [-1,1]){
      for(let n=0;n<7;n++)grass(side*(middle+random()*33-30),base+random()*6,.24+random()*.57);
    }
    c.restore();
  }

  // Plywood underside. Rings follow the grain around knots.
  fill(gradient(0,62,'#49342a','#875d3c','#c2965d'),0,0,w,62);
  for(let x=-68;x<w;x+=294){
    fill('#34261c',x,0,3,51);fill('#d9a459',x+3,0,1.6,50);
    const knot=x+62+random()*128, y=12+random()*19;
    for(let i=0;i<23;i++){
      const v=2*i, bend=(v<y?-1:1)*Math.max(0,16-Math.abs(v-y)*.8);
      line(i%4?'#331f1959':'#ffe2925e',.45+random(),
        `M${x+4} ${v} Q${knot-68} ${v+random()*4} ${knot-39} ${v} q38 ${bend} 84 0 T${x+294} ${v+1}`);
    }
    for(let i=3;i>0;i--)oval(i%2?'#40281e':'#99653a',knot,y,i*8,i*1.8);
  }
  for(const section of [.08,.34,.66,.92]){
    const x=section*w,dx=(section-.5)*240;
    shape('#36261f',`M${x} 52l${dx} -55h46L${x+18} 52Z`);
    shape('#674329',`M${x} 44l${dx} -52h15L${x+5} 44Z`);
    line('#d59954',2,`M${x} 48l${dx} -51`);
  }
  fill(gradient(43,62,'#271f1b','#503224','#704e32'),0,43,w,20);
  for(const edge of [0,w/2+middle])fill('#cf9953',edge,61,w/2-middle,2);
  fill('#1a1717ac',w/2-middle,43,middle*2,20);
  fill('#120e1080',w/2-middle,63,middle*2,6);

  // Both inner corners share the same bearing line as their timber.
  // The near faces extend below the title and are cropped by the canvas.
  const foot=small?198:277;
  const block=Math.min(w*(small ? .054 : .065),156);
  function pier(side:number){
    c.save();c.translate(side===1?0:w,0);c.scale(side,1);
    const face=block, end=block+Math.min(w*.05,87);
    const back=foot-66;
    shape('#1b1b20a6',`M-5 ${foot+33}L${face+12} ${foot+8}L${end+9} ${back}L0 ${back-22}Z`);
    oval('#1716198f',face*.46,foot,face*.83,10);
    c.translate(face,0);
    const d=end-face;
    c.save();c.scale(d/80,1);
    // Foreshortened return face and the recesses on the inward side.
    shape(gradient(49,foot,'#242424','#536058','#354346','#252d30'),
      `M0 44L80 63V${back}L0 ${foot}Z`);
    // Project each recess between the same top and bottom planes. Even
    // the short phone block has a solid web and a closed lower edge.
    const at=(x:number,v:number)=>`${x} ${44+19*x/80+v*(foot-44-85*x/80)}`;
    for(const top of [.1,.55]){
      const low=top+.35;
      shape('#969075',`M${at(9,top)}L${at(70,top)}L${at(70,low+.025)}L${at(9,low+.025)}Z`);
      shape('#293534',`M${at(9,top)}L${at(70,top)}L${at(70,low)}L${at(9,low)}Z`);
      shape('#141f20',`M${at(9,top)}L${at(53,top)}L${at(53,low-.025)}L${at(9,low)}Z`);
    }
    line('#cabb7d',2,`M79 66V${back-2}`);
    line('#131c1cc4',5,`M0 ${foot}L81 ${back}`);
    shape('#211915', 'M-5 0H100L81 64L0 45Z');
    shape('#815333','M0 0H38L81 42V60L0 42Z');
    line('#e0ab62',2,'M0 42L81 61');
    shape('#161a1bd6','M0 44L80 62V70L0 61Z');
    c.restore();
    fill(gradient(44,foot,'#242322','#5b5951','#555b56','#464842','#302f2c'),-face-1,44,face+1,foot-44);
    for(let i=0;i<face*1.1;i++){
      const x=-random()*face, y=53+random()*(foot-60), r=.5+random()**3*3;
      oval('#c5b79249',x,y+1.3,r,r*.67);
      oval('#1d21218f',x,y,r,r*.65);
    }
    line('#97917b',2,`M0 53V${foot-3}`);
    fill('#171616bb',-face-1,44,face+1,9);
    fill(gradient(0,44,'#492f24','#72432b','#593323'),-face-1,0,face+1,44);
    for(let i=0;i<8;i++)line('#2c1c1780',1.5,`M0 ${i*5}q-26 -5 -53 0t-104 -3`);
    fill('#c0864b',-face-1,40,face+1,3);
    c.restore();
  }
  pier(1);pier(-1);

  // Forks and ridges are drawn over their cast shadow, with warm upper edges.
  function root(x:number,y:number,k:number,angle:number){
    c.save();c.translate(x,y);c.rotate(angle);c.scale(k,Math.abs(k));
    const branch='M-36 -38C44 -40 39 0 107 -6Q152 -12 190 -3L229 4Q168 1 155 10Q111 24 88 16Q99 43 136 51L172 66Q145 58 117 58Q70 47 59 19Q32 -6 -34 5Z';
    c.save();c.translate(-5,7);shape('#201c207a',branch);c.restore();
    shape('#2f2522',branch);
    shape('#694632','M-30 -31Q12 -31 47 -12Q66 1 99 -2Q163 -10 196 -2Q149 -4 122 8Q59 16 39 -4Q18 -17 -30 -15Z');
    shape('#ab7850','M-8 -31Q18 -30 53 -11Q83 2 122 -4Q80 10 46 -9Z');
    shape('#80593e','M65 8Q89 16 91 31Q110 50 136 53Q89 52 65 8');
    shape('#3a2921','M118 2Q159 -17 163 -36Q191 -54 218 -50Q171 -44 162 -19L150 1Z');
    line('#956d49',2,'M138 -4Q156 -14 165 -32L181 -42');
    c.restore();
  }
  root(w,w>800?313:262,-Math.min(1.32,w/630),-.32);
  root(0,Math.min(530,bottom*.77),Math.min(1.6,w/640),.23);
  for(let y=690;y<bottom;y+=530){
    const left=y%1060<530;
    root(left?0:w,y,left?1.38:-1.7,left ? .15 : -.17);
  }
  // Pebbles collect in pockets. Leave the paths between them worn smooth.
  for(let j=0;j<Math.min(210,w*(bottom-145)/32000);j++){
    const x=random()*w,y=154+random()*(bottom-154);
    if(y<foot+35&&(x<block*1.7||x>w-block*1.7))continue;
    const k=Math.min(1.75,.25+(y-130)/380);
    for(let i=0;i<11;i++){
      const px=x+(random()-.5)*160*k,py=y+(random()-.5)*51*k;
      const r=(i<1?6+random()*9:1+random()*4)*k;
      oval('#1a171795',px-r*.28,py+r*.2,r*1.36,r*.39,-.12);
      oval(i%2?'#70675a':'#4a4640',px,py-r*.2,r,r*.53,-.16);
      oval(i%2?'#b89b6f':'#928571',px+r*.23,py-r*.52,r*.55,r*.12,-.18);
    }
  }
  for(const f of [.14,.32,.71,.82,.87]){
    const x=w*f,y=151+random()*24;
    for(let i=0;i<6;i++){
      const px=x+random()*38-19;
      oval('#372d2066',px-9,y+2,14,2,-.16);
      grass(px,y+random()*4,.21+random()*.52);
    }
  }
  // A few curled, windblown leaves settle in the lee of the piers.
  for(let i=0;i<Math.min(38,w*bottom/57000);i++){
    const y=foot+45+random()*Math.max(0,bottom-foot-45);
    const k=.46+random()*.78;
    c.save();c.translate(random()*w,y);c.scale(k,k);c.rotate(random()*.9-.45);
    oval('#241b1c85',-2,4,20,4);
    shape(i%3?'#996038':'#b2844e','M-21 3Q-12 -12 4 -6L1 -3Q9 -7 22 -3Q14 4 4 4L8 1Q-5 8-21 3');
    shape('#e8ad6166','M-21 3Q-12 -12 4 -6L1 -3Q9 -7 22 -3Q5 -4-21 3');
    line('#533421',1.4,'M-26 5Q-5 -3 14 -3');c.restore();
  }
  if(uno.naturalWidth){
    const k=Math.min(1,w*(small ? .00173 : .00145));
    const x=w*(small ? .154 : .182);
    c.save();c.translate(x,211);c.scale(k,k);
    // On a phone, keep his hips clear of the title panel.
    if(small){c.translate(-2,0);c.scale(.88,.88);}
    oval('#22181b55',2,-4,124,14);
    oval('#151715cc',24,-5,82,8);
    oval('#151715cc',-54,-15,46,4);
    c.shadowColor='#ffe4a1';c.shadowBlur=3;c.shadowOffsetY=-2;
    c.drawImage(uno,-104,-115,240,118.6);
    c.restore();
  }
  c.restore();
}
