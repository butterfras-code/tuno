// A woven throw over a sleeping Uno. Draw once per size, with no animation loop.
export function blanket(c: CanvasRenderingContext2D,width:number,height:number,uno:HTMLImageElement,total=height){
  const u=height/210,w=width/u,compact=width<=700;
  c.save();c.scale(u,u);
  const box=(color:string,x:number,y:number,a:number,b:number)=>{c.fillStyle=color;c.fillRect(x,y,a,b)};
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
  // Winter window, with little snowdrifts and flakes beyond the panes.
  c.save();c.translate(x,0);c.scale(size,1);
  box('#693e2e',-129,-5,258,178);
  box('#d4955e',-123,-4,246,175);
  const night=c.createLinearGradient(0,0,0,161);
  night.addColorStop(0,'#1e3654');night.addColorStop(1,'#83a5b8');
  c.fillStyle=night;c.fillRect(-116,-4,232,165);
  c.beginPath();c.rect(-116,0,232,161);c.clip();
  c.save();c.translate(60,53);c.scale(1/size,1);
  const moon=Math.min(20,size*47);
  dot('#fff4c7',0,0,moon);c.restore();
  for(let i=0;i<68;i++)dot('#fff9df',i*103%226-113,i*i*17%137,1+i%3*.6);
  for(const tree of [-104,-67,98,122]){
    c.save();c.translate(tree,133);c.fillStyle='#163b3a';
    c.fill(new Path2D('M-32 0L-14 -27H-23L-9 -53H-16L0 -86L16 -53H9L23 -27H14L32 0Z'));c.restore();
  }
  c.fillStyle='#ecf4ec';
  c.fill(new Path2D('M-116 125Q-44 136 16 128T116 121V163H-116Z'));
  box('#d4955e',-5,0,10,159);box('#d4955e',-116,79,232,8);
  c.restore();
  c.fillStyle='#d4955e';c.fillRect(x-size*136,158,size*272,8);
  box('#693e2e',x-size*136,166,size*272,5);
  // Warm reflected light on the wall and the woodwork.
  for(const at of [x,w*.91]){
    const glow=c.createRadialGradient(at,100,0,at,100,235);
    glow.addColorStop(0,'#ffc25e25');glow.addColorStop(1,'#ffb85300');
    c.fillStyle=glow;c.fillRect(0,0,w,175);
  }
  // Soft lights on a scalloped evergreen cord, clear of the central wordmark.
  for(let i=0;i<=w+10;i+=5){
    if(Math.abs(i-w/2)<Math.min(192,w*.22))continue;
    const y=7+20*Math.sin(i/70)**2;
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
  knit(0,173,w,total/u);
  const folds=c.createLinearGradient(0,180,0,total/u);
  folds.addColorStop(0,'#381e2600');folds.addColorStop(.22,'#471e2bd1');folds.addColorStop(1,'#281923bb');
  c.fillStyle=folds;c.fillRect(0,180,w,total/u);
  box('#e9be81',0,172,w,3);
  for(let i=0;i<w;i+=12)box('#ffe3b5',i,178,7,2);
  if(uno.naturalWidth){
    c.save();c.translate(x,202);c.scale(size,size);
    c.fillStyle='#310f17aa';c.beginPath();c.ellipse(0,-12,125,15,0,0,Math.PI*2);c.fill();
    c.save();c.shadowColor='#fbc475';c.shadowBlur=3;c.shadowOffsetY=-1;
    c.drawImage(uno,-126,-124,252,123.48);c.restore();
    // The fold starts just past the collar and drops behind his outstretched paw.
    const quilt=new Path2D('M-52 -95 Q-23 -98 -3 -102 C49 -115 91 -109 104 -73 Q111 -42 129 -20 Q109 -13 84 -17 Q59 -28 34 -26 Q8 -26 -4 -35 Q-9 -71 -52 -95Z');
    c.save();c.clip(quilt);c.rotate(-.13);
    knit(-72,-130,150,18);
    c.fillStyle='#1d141f73';
    c.fill(new Path2D('M-8 -72 Q-6 -35 58 -38Q82 -45 92 -77 Q79 -17 154 -6V22H-8Z'));
    c.restore();
    c.strokeStyle='#4e2426';c.lineWidth=6;c.stroke(quilt);
    c.strokeStyle='#ffc87d';c.lineWidth=2.7;c.stroke(quilt);
    c.setLineDash([4,3]);c.lineWidth=1.5;
    c.stroke(new Path2D('M-33 -91Q-4 -70 0 -39 Q21 -29 35 -31 Q64 -33 84 -22 Q99 -19 121 -24'));
    c.restore();
  }
  c.restore();
}
