// A woven throw over a sleeping Uno. Draw once per size, with no animation loop.
export function blanket(c: CanvasRenderingContext2D,width:number,height:number,uno:HTMLImageElement){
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
  const x=compact?w*.112:w*.176;
  const size=compact?Math.min(.76,w*.0011):Math.min(1.33,w*.00125);
  // Winter window, with little snowdrifts and flakes beyond the panes.
  c.save();c.translate(x,0);c.scale(size,1);
  box('#693e2e',-129,-5,258,178);
  box('#d4955e',-123,-4,246,175);
  box('#315269',-116,-4,232,165);
  c.beginPath();c.rect(-116,0,232,161);c.clip();
  dot('#fff4c7',65,55,21);
  for(let i=0;i<68;i++)dot('#fff9df',i*103%226-113,i*i*17%137,1+i%3*.6);
  for(const tree of [-104,-67,84,104]){
    c.save();c.translate(tree,133);c.fillStyle='#163b3a';
    c.fill(new Path2D('M-32 0L-14 -27H-23L-9 -53H-16L0 -86L16 -53H9L23 -27H14L32 0Z'));c.restore();
  }
  box('#ecf4ec',-116,129,232,30);
  box('#d4955e',-5,0,10,159);box('#d4955e',-116,79,232,8);
  c.restore();
  // Soft lights on a scalloped evergreen cord, clear of the central wordmark.
  for(let i=0;i<=w+10;i+=5){
    if(Math.abs(i-w/2)<Math.min(192,w*.22))continue;
    const y=7+20*Math.sin(i/70)**2;
    c.fillStyle=i%10?'#24614c':'#184b39';
    c.beginPath();c.ellipse(i,y,15,5,i%10 ? .48 : -.48,0,Math.PI*2);c.fill();
    if(i%35===0){
      c.save();c.shadowColor='#ffca5d';c.shadowBlur=13;
      dot(i%70?'#ffe5a0':'#ff8575',i,y+8,5);dot('#fff6c9',i-1,y+6,2);c.restore();
    }
  }
  knit(0,173,w,40+173);
  box('#e9be81',0,172,w,3);
  for(let i=0;i<w;i+=12)box('#ffe3b5',i,178,7,2);
  if(uno.naturalWidth){
    c.save();c.translate(x,193);c.scale(size,size);
    c.drawImage(uno,-108,-176,218,218);
    const quilt=new Path2D('M-131 5 Q-125 -59 -80 -62 Q-39 -80 -4 -61 Q-27 -41 0 3 Q-63 -3 -131 5Z');
    c.save();c.clip(quilt);knit(-136,-84,8,9);c.restore();
    c.strokeStyle='#ffe1a1';c.lineWidth=4;c.stroke(quilt);
    c.setLineDash([4,4]);c.lineWidth=1.7;
    c.stroke(new Path2D('M-123 -1 Q-115 -54 -78 -56 Q-37 -72 -16 -60 Q-33 -40 -10 -4'));
    c.restore();
  }
  c.restore();
}
