// The yard is drawn once at its display size, using a fixed seed for repeatable previews.
function crown(c: CanvasRenderingContext2D,x: number,y: number,r: number,color: string | CanvasGradient) {
  c.fillStyle=color;
  c.beginPath();
  for(let i=0;i<15;i++){
    const a=i*Math.PI*2/15;
    const size=r*(.22+.09*Math.sin(7*a));
    const px=x+Math.cos(a)*r*.82,py=y+Math.sin(a)*r*.39;
    c.moveTo(px+size,py);
    c.ellipse(px,py,size,size*.76,0,0,Math.PI*2);
  }
  c.moveTo(x+r*.85,y);
  c.ellipse(x,y,r*.85,r*.44,0,0,Math.PI*2);
  c.fill();
}

export function yard(c: CanvasRenderingContext2D,width: number,height: number,uno: HTMLImageElement,trooper: HTMLImageElement){
  const unit=height/200,w=width/unit;
  const compact=width<=700;
  let seed=41;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  const rect=(x: number,y: number,a: number,b: number,color: string | CanvasGradient)=>{c.fillStyle=color;c.fillRect(x,y,a,b)};
  const shape=(d: string,color: string | CanvasGradient)=>{c.fillStyle=color;c.fill(new Path2D(d))};
  function fleck(x: number,y: number,a: number,b: number,color: string | CanvasGradient){
    c.beginPath();c.ellipse(x,y,a,b,-.14,0,Math.PI*2);c.fillStyle=color;c.fill();
  }
  c.save();c.scale(unit,unit);
  rect(0,0,w,200,'#c5e6d3');
  for(let i=0;i<w+100;i+=38)crown(c,i,88-rand()*28,62,['#86ac69','#aec979','#699761'][Math.floor(rand()*3)]!);
  rect(0,124,w,76,'#83a85e');
  for(let x=0;x<w;x+=12){
    const y=82+rand()*5;
    rect(x,y,12,49,['#826f4e','#897853','#907d58'][Math.floor(rand()*3)]!);
    rect(x,y,1,49,'#584e3d');
  }
  rect(0,127,w,5,'#4c573a');
  // Cream vertical boards, then the blue house and its glazed white doors.
  c.save();
  if(compact){c.translate(-16,60);c.scale(.58,.58)}
  rect(-4,28,134,106,'#e2d5ac');
  for(let i=0;i<130;i+=15)rect(i,28,2,106,'#ad9d7a');
  rect(0,130,130,8,'#39372d');
  shape('M0 0H110L141 35H0Z','#584e40');
  rect(0,35,138,5,'#fff1c9');
  for(let i=0;i<46;i++)fleck(96+Math.sin(i/6)*9+rand()*9,i*2.8,5,3,i%3?'#386143':'#58814c');
  c.restore();
  c.save();c.translate(w,0);if(compact){c.translate(15,60);c.scale(.55,.55)}
  rect(-188,51,200,87,'#607f94');
  for(let y=53;y<140;y+=9)rect(-188,y,195,1,'#49677a');
  shape('M-206 52L-158 20H0V52Z','#424b4b');
  rect(-202,51,205,5,'#dfd7bd');
  for(const x of [-172,-144,-87,-47]){
    rect(x,68,28,68,'#e1e5cf');
    for(let i=0;i<2;i++)for(let j=0;j<4;j++)rect(x+4+i*11,72+j*13,9,11,'#334f57');
  }
  c.restore();
  // Pools of sun break up a shaded foreground.
  for(let i=0;i<w/4;i++)fleck(rand()*w,135+rand()*66,7+rand()*44,rand()*6,'#d8e57d99');
  shape('M0 147Q120 124 320 172T800 159L'+w+' 146V200H0Z','#315840aa');
  for(let i=0;i<w;i++)fleck(rand()*w,138+rand()*62,rand()*8+1,rand()*2,i%3?'#204e3e30':'#f8ee9680');
  function oak(x: number,y: number,k: number){
    c.save();c.translate(x,y);c.scale(k,k);
    shape('M-34 4Q-8 -1 -13 -37L-17 -78Q-21 -99 -92 -121L-119 -145L-65 -125L-23 -110L-54 -171L-29 -153L-4 -113Q12 -149 66 -171L25 -127Q58 -113 127 -156Q94 -115 35 -110L12 -91Q1 -32 17 -6L45 6Q18 4 8 1L-3 7L-13 1Z','#394437');
    shape('M-25 1Q-5 -6 -10 -37L-11 -85L-8 -94Q-1 -51 -5 -24L-10 -4Z','#75684e');
    for(let i=0;i<19;i++){
      const dx=rand()*320-160;
      crown(c,dx,-124-rand()*53,35+rand()*43,['#2f6748','#528448','#719849','#234f3c'][i%4]!);
    }
    c.restore();
  }
  oak(compact?54:156,151,compact ? .78 : 1);
  oak(w-(compact?65:213),145,.95);
  if(w>880)oak(w*.291,133,.89);
  for(let i=0;i<w;i+=64)crown(c,i,-10+rand()*19,68,i%3?'#214938':'#315a39');
  for(let i=0;i<w/2;i++)fleck(rand()*w,rand()*53,rand()*7+1,rand()*3,i%3?'#8bb95566':'#d2d96888');
  // Light falls between the oaks onto Uno. Both studies share the yard geometry.
  const dogs=compact?60:w*.205;
  const size=compact ? .61 : 1;
  {
    const px=dogs+44*size, sx=px-(compact?39:102), sy=compact?41:29;
    rect(0,0,w,200,'#ffdc5b30');
    const glow=c.createRadialGradient(sx,sy,4,sx,sy,compact?79:174);
    glow.addColorStop(0,'#fffde1');glow.addColorStop(.21,'#ffea80cc');
    glow.addColorStop(.6,'#ffdf5355');glow.addColorStop(1,'#ffe36c00');
    rect(0,0,w,200,glow);
    c.save();c.translate(sx,sy);
    for(let i=0;i<16;i++){
      c.rotate(Math.PI/8);
      const reach=i%2?29:42;
      shape('M-2 0L0 '+reach+'L2 0Z','#fffcc9');
    }
    c.restore();
    fleck(sx,sy,compact?12:19,compact?12:19,'#fffef1');
    const beam=c.createLinearGradient(0,sy,0,184);
    beam.addColorStop(0,'#fffdd080');beam.addColorStop(1,'#fff4962e');
    for(const [a,b] of [[-195,-172],[-150,-93],[-80,-71],[-60,36],[43,54],[80,148],[169,180]] as const){
      shape('M'+sx+' '+sy+'L'+(px+a*size)+' 200H'+(px+b*size)+'Z',beam);
    }
    c.save();c.translate(px,177);c.scale(size,size);
    const pool=c.createRadialGradient(0,0,6,0,0,105);
    pool.addColorStop(0,'#fff395');pool.addColorStop(.65,'#e8e577');pool.addColorStop(1,'#efed8200');
    c.save();c.scale(1,.26);rect(-110,-110,220,220,pool);c.restore();
    for(let i=0;i<75;i++)fleck(rand()*170-85,rand()*25-11,rand()*10+1,1.4,i%3?'#fff799aa':'#b0bc4f88');
    c.restore();
  }
  // Fade behind the title so lettering stays legible at every width.
  const shade=c.createLinearGradient(0,0,w,0);
  for(const [at,alpha] of [[0,.05],[.2,.12],[.41,.95],[.59,.96],[.81,.32],[1,.09]] as const)shade.addColorStop(at,'rgba(255,245,198,'+alpha+')');
  rect(0,0,w,200,shade);
  if(uno?.naturalWidth&&trooper?.naturalWidth){
    c.save();c.translate(dogs,188);
    c.scale(size,size);
    c.scale(-1,1);
    {
      c.save();c.shadowColor='#fff6a1';c.shadowBlur=8;
      c.drawImage(uno,-95,-94,103,103);c.restore();
    }
    if(!compact)c.drawImage(trooper,5,-98,107,107);
    else c.drawImage(trooper,8,-75,82,82);
    c.restore();
  }
  c.restore();
}
