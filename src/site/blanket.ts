import { drawing } from './environment.ts';
// A woven throw over a sleeping Uno. Draw once per size, with no animation loop.
export function blanket(c: CanvasRenderingContext2D,width:number,height:number,uno:HTMLImageElement,total=height){
  const u=height/210,w=width/u,compact=width<=700;
  c.save();c.scale(u,u);
  const box=(color:string|CanvasGradient,x:number,y:number,a:number,b:number)=>{c.fillStyle=color;c.fillRect(x,y,a,b)};
  const dot=(color:string,x:number,y:number,r:number)=>{
    c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill();
  };
  const knit=(left:number,top:number,right:number,bottom:number)=>{
    box('#b12d45',left,top,right-left,bottom-top);
    for(let x=left;x<right;x+=45){
      box('#193e37bb',x,top,17,bottom-top);
      box('#f5c873',x+25,top,2,bottom-top);
      box('#ffe1b599',x+30,top,1,bottom-top);
    }
    for(let y=top;y<bottom;y+=36){
      box('#152f2f88',left,y,right-left,13);
      box('#fbd694bb',left,y+19,right-left,2);
    }
  };
  const wall=c.createLinearGradient(0,0,0,210);
  wall.addColorStop(0,'#092f2b');wall.addColorStop(1,'#24604d');
  c.fillStyle=wall;c.fillRect(0,0,w,210);
  const x=compact?w*.154:w*.18;
  const size=Math.min(1.24,w*(compact ? .0011 : .00101));
  // A low fence and warm lights sit beyond the nearer oak. Keep the moon
  // circular even when the window narrows to leave room for the title.
  const {shape,line,oval,gradient,random}=drawing(c,312);
  // Leave room for the wordmark even on the 320px cover layout.
  const frame=compact ? Math.min(size,w*(width<=360 ? .00085 : .001)) : size;
  const center=compact ? w*(width<=360 ? .108 : .137) : x;
  c.save();c.translate(center,0);c.scale(frame,1);
  box('#092622',-137,0,279,185);
  box('#663c2b',-134,0,268,173);
  box('#e2a566',-131,0,262,168);
  box('#965234',-125,0,250,164);
  box('#40292a',-118,0,236,162);
  c.save();c.beginPath();c.rect(-114,0,228,158);c.clip();
  box(gradient(0,119,'#172944','#365987','#7bacc3'),-117,0,234,160);
  const moon=Math.min(15,frame*34);
  c.save();c.translate(49,compact?49:41);c.scale(1/frame,1);
  const halo=c.createRadialGradient(0,0,moon,0,0,moon*2.2);
  halo.addColorStop(0,'#f8f5c63a');halo.addColorStop(1,'#fff6c700');
  box(halo,-48,-48,96,96);
  dot('#fff4ce',0,0,moon);c.restore();
  for(let i=0;i<24;i++)dot('#fffbd6aa',random()*222-111,random()*74,.5+random()*.8);
  for(let i=-125;i<130;i+=13){
    const y=62+random()*14;
    oval('#294a60',i,y,22,8+random()*14);
    oval('#213a50',i+6,y+11,23,16);
  }
  // The cream shed catches cool light behind the boards.
  box('#9cabb4',-82,65,46,32);
  shape('#172d42','M-90 68L-72 50H-38L-26 68Z');
  line('#96c3d3',2,'M-89 66L-73 50H-38');
  box('#476477',-67,68,20,22);
  box('#152f3a',-116,96,232,70);
  for(let i=-118;i<118;i+=9){
    const y=70+random()*5;
    box(i%3?'#355063':'#3e596b',i,y,8,37);
    box('#7ea3ad',i,y,8,1.4);
  }
  box('#1e3344',-116,107,232,5);
  // Branches taper into clusters of rounded, overlapping leaves.
  shape('#142535','M-99 131Q-83 84-91 51L-118 19L-94 31L-97 2H-86L-80 37Q-62 23-57 1H-48L-59 25L-14 11Q-23 23-59 35L-74 54Q-83 99-62 129Z');
  shape('#415969','M-88 105Q-78 71-87 42L-80 48Q-70 32-48 29Q-80 42-79 72Z');
  shape('#142c39','M87 120Q103 101 94 68L72 56L95 61L102 43L82 28L105 35L117 12V116Z');
  for(const [cx,cy,r] of [[-95,12,61],[-51,14,35],[-114,42,25],[-43,32,21],[111,23,37],[93,54,17]] as const){
    for(let i=0;i<13;i++){
      const dx=(random()-.5)*r*1.9;
      oval(i<5?'#244351':'#132d35',cx+dx,cy+random()*15-6,r*(.16+.24*random()),4+random()*9);
    }
  }
  for(let i=0;i<13;i++){
    const px=-96+i*16,py=64+5*Math.sin(i*.72);
    dot('#ffd18440',px,py,4.2);
    dot(i%4?'#ffe2a1':'#ff8d62',px,py,1.8);
  }
  shape('#ffc57917','M-110 0H-53L-107 132H-116V58ZM48 0H59L-23 158H-46Z');
  line('#ffe0a136',2,'M-110 0V151H-42');
  c.restore();
  box('#4e302b',-9,0,15,159);box('#c57b42',-6,0,9,159);
  box('#ffd18a',-6,0,2,159);
  box('#4d3029',-115,94,230,10);box('#b97440',-115,95,230,6);
  box('#f6bc72',-115,95,230,2);
  for(const side of [-1,1]){
    c.save();c.scale(side,1);
    line('#f2c088',2,'M121 0V153M130 0V154');
    line('#783d29',1,'M126 0Q121 62 126 117T127 157');
    c.restore();
  }
  shape('#f2c388','M-132 152H132L147 162H-147Z');
  box('#81432b',-146,162,292,11);
  box('#c98145',-146,163,292,5);
  line('#ffd48a',2,'M-145 162H145');
  c.restore();
  // Warm reflected light on the wall and the woodwork.
  for(const at of [x,w*.91]){
    const glow=c.createRadialGradient(at,100,0,at,100,235);
    glow.addColorStop(0,'#ffc25e25');glow.addColorStop(1,'#ffb85300');
    c.fillStyle=glow;c.fillRect(0,0,w,175);
  }
  // Soft lights on a scalloped evergreen cord, clear of the central wordmark.
  for(let i=0;i<=w+10;i+=5){
    if(Math.abs(i-w/2)<Math.min(192,w*.22))continue;
    const y=5+(i<center+frame*130?7:20)*Math.sin(i/70)**2;
    c.fillStyle=i%10?'#24614c':'#184b39';
    c.beginPath();c.ellipse(i,y,15,5,i%10 ? .48 : -.48,0,Math.PI*2);c.fill();
    if(i%20===0){
      c.strokeStyle='#45815b';c.lineWidth=1.5;
      for(let j=-3;j<=3;j++){
        c.beginPath();c.moveTo(i,y);c.lineTo(i+j*3,y-13+Math.abs(j));c.stroke();
      }
    }
    if(i%35===0){
      c.save();c.shadowColor='#ffca5d';c.shadowBlur=13;
      dot(i%70?'#ffe5a0':'#ff8575',i,y+8,5);dot('#fff6c9',i-1,y+6,2);c.restore();
    }
  }
  throwFabric(c,w,total/u);
  if(uno.naturalWidth){
    c.save();c.translate(x,202);c.scale(size,size);
    c.fillStyle='#310f17aa';c.beginPath();c.ellipse(0,-12,125,15,0,0,Math.PI*2);c.fill();
    c.save();c.shadowColor='#fbc475';c.shadowBlur=3;c.shadowOffsetY=-1;
    c.drawImage(uno,-126,-124,252,123.48);c.restore();
    // The plaid rolls over his spine. Only the near hem has binding and
    // stitches. The far hem falls out of sight behind the sleeping pose.
    const hem=new Path2D('M-55 -98 Q-9 -71 -4 -35 Q8 -26 34 -26 Q59 -28 84 -17 Q109 -13 129 -20');
    const quilt=new Path2D(hem);
    quilt.bezierCurveTo(110,-47,118,-77,89,-101);
    quilt.bezierCurveTo(66,-122,36,-122,9,-115);
    quilt.bezierCurveTo(-17,-107,-36,-119,-55,-98);
    quilt.closePath();
    c.save();c.clip(quilt);
    c.save();c.rotate(-.13);knit(-72,-130,150,18);c.restore();
    shape('#ffe9b02b','M-55 -98Q-36 -103 -14 -100C21 -98 42 -123 88 -98L93 -127H-60Z');
    shape('#1d141f73','M-8 -72 Q-6 -35 58 -38Q82 -45 92 -77 Q79 -17 154 -6V22H-8Z');
    c.restore();
    c.lineJoin='round';
    c.strokeStyle='#301c23';c.lineWidth=2.5;c.stroke(quilt);
    c.strokeStyle='#4e2426';c.lineWidth=6;c.stroke(hem);
    c.strokeStyle='#ffc87d';c.lineWidth=2.7;c.stroke(hem);
    c.setLineDash([4,3]);c.lineWidth=1.5;
    c.stroke(new Path2D('M-49 -101Q-4 -72 0 -39 Q21 -29 35 -31 Q64 -33 84 -22 Q99 -19 121 -24'));
    c.restore();
  }
  c.restore();
}

// Sample the same fold field along both sets of yarn. The paths bend
// continuously across a crease instead of resetting the check at each row.
function throwFabric(c:CanvasRenderingContext2D,w:number,bottom:number){
  const top=173;
  const {fill,gradient}=drawing(c,84);
  const rise=(x:number)=>Math.sin(x/81)*8+Math.sin(x/43+.5)*3.6+Math.cos(x/159)*10;
  function point(x:number,y:number){
    const depth=y-top;
    const u=x+49*Math.tanh(depth/900)*Math.sin(x/147)+Math.sin(depth/117+x/277)*13;
    const v=y+rise(x+depth*.14)*Math.min(1,.28+depth/175)+6*Math.sin(y/96);
    return [u,v] as const;
  }
  function band(color:string,at:number,span:number,vertical:boolean){
    c.beginPath();
    for(const side of [0,1]){
      const start=vertical?top-42:-w*.16-52,end=vertical?bottom+50:w*1.16+52;
      const steps=Math.ceil((end-start)/(vertical?34:16));
      for(let i=0;i<=steps;i++){
        const along=start+(end-start)*(side?steps-i:i)/steps;
        const across=at+span*side;
        const [x,y]=vertical?point(across,along):point(along,across);
        c.lineTo(x,y);
      }
    }
    c.closePath();c.fillStyle=color;c.fill();
  }
  c.save();
  c.beginPath();c.moveTo(0,bottom);
  for(let x=0;x<=w+8;x+=8)c.lineTo(x,top+rise(x)*.23);
  c.lineTo(w+8,bottom);c.clip();
  fill('#a42b40',0,top-12,w,bottom);
  for(let x=-90;x<w+100;x+=45){
    band('#183e39bf',x,17,true);
    band('#ffc769a3',x+25,1.9,true);
    band('#ffdd9f75',x+30,1,true);
  }
  for(let y=top-36;y<bottom+70;y+=36){
    band('#102d33a6',y,13,false);
    band('#ffd68d92',y+19,1.9,false);
  }
  // Side light, soft troughs and a narrow turning edge on the near folds.
  const shade=c.createLinearGradient(0,top,w,top+w*.14);
  for(let i=0;i<=120;i++){
    const a=i/120,x=a*w;
    const slope=(rise(x+14)-rise(x-14))/28;
    shade.addColorStop(a,slope>0?`rgba(29,12,29,${Math.min(.58,slope*1.86)})`:`rgba(255,164,99,${Math.min(.2,-slope*.67)})`);
  }
  fill(shade,0,top-10,w,bottom);
  fill(gradient(top,Math.max(360,bottom),'#37172622','#2810226e','#190d206e'),0,top-8,w,bottom);
  // Quiet diagonal twill. A single repeated tile keeps the draw cost fixed.
  const tile=document.createElement('canvas');tile.width=tile.height=8;
  const thread=tile.getContext('2d')!;
  thread.strokeStyle='#ffe7bf12';
  thread.beginPath();thread.moveTo(0,8);thread.lineTo(8,0);thread.stroke();
  const weave=c.createPattern(tile,'repeat');
  if(weave){c.fillStyle=weave;c.fillRect(0,top-6,w,bottom)}
  c.restore();
  for(const [dy,color,n] of [[0,'#481e29',6],[1,'#e9be81',3],[7,'#ffe3b5',1.8]] as const){
    c.beginPath();
    for(let x=0;x<=w+8;x+=8)c.lineTo(x,top+rise(x)*.23+dy);
    c.strokeStyle=color;c.lineWidth=n;c.setLineDash(dy===7?[7,5]:[]);c.stroke();
  }
  c.setLineDash([]);
}
