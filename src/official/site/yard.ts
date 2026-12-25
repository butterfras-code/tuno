import { meadow } from './ground.ts';
// The yard is drawn once at its display size, using a fixed seed for repeatable previews.
function crown(c: CanvasRenderingContext2D,x: number,y: number,r: number,color: string | CanvasGradient) {
  c.fillStyle=color;
  c.beginPath();
  for(let i=0;i<15;i++){
    const a=i*Math.PI*2/15;
    const size=r*(.237+.11*Math.sin(5*a+x)+.044*Math.cos(3*a+y));
    const px=x+Math.cos(a)*r*.82,py=y+Math.sin(a)*r*(.39+.12*Math.sin(x));
    c.moveTo(px+size,py);
    c.ellipse(px,py,size,size*.76,0,0,Math.PI*2);
  }
  c.moveTo(x+r*.85,y);
  c.ellipse(x,y,r*.85,r*.44,0,0,Math.PI*2);
  c.fill();
}
export function yard(c: CanvasRenderingContext2D,width: number,height: number,uno: HTMLImageElement,trooper: HTMLImageElement,total:number){
  const unit=height/200,w=width/unit;
  const compact=width<=700;
  let seed=41;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  const rect=(x: number,y: number,a: number,b: number,color: string | CanvasGradient)=>{c.fillStyle=color;c.fillRect(x,y,a,b)};
  const shape=(d: string,color: string | CanvasGradient)=>{c.fillStyle=color;c.fill(new Path2D(d))};
  function fleck(x: number,y: number,a: number,b: number,color: string | CanvasGradient,angle=-.14){
    c.beginPath();c.ellipse(x,y,a,b,angle,0,Math.PI*2);c.fillStyle=color;c.fill();
  }
  c.save();c.scale(unit,unit);
  rect(0,0,w,200,'#c5e6d3');
  for(let i=-30;i<w+100;i+=29+rand()*48){
    const r=34+rand()*65,y=85-rand()*41;
    crown(c,i,y,r,['#729d7b','#85ae71','#699761'][Math.floor(rand()*3)]!);
    crown(c,i-r*.18,y-r*.23,r*.66,i%3>1?'#b4cb72':'#a1bd67');
    if(i%4<1)crown(c,i+r*.29,y-r*.22,r*.41,'#c5d985');
  }
  rect(0,124,w,76,'#83a85e');
  for(let x=0;x<w;x+=12){
    const y=82+rand()*5;
    rect(x,y,12,49,['#826f4e','#897853','#907d58'][Math.floor(rand()*3)]!);
    rect(x,y,1,49,'#584e3d');
  }
  rect(0,127,w,5,'#4c573a');
  meadow(c,w,total/unit);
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
  for(let i=0;i<w/3;i++)fleck(rand()*w,132+rand()*15,2+rand()*12,rand()*2,'#43653655');
  function oak(x: number,y: number,k: number){
    c.save();c.translate(x,y);c.scale(k,k);
    fleck(51,4,92,8,'#243d2977',-.04);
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
  const dogs=w*(compact ? .154 : w<940 ? .225 : .187);
  const size=Math.min(1,w*(compact ? .00154 : .00105));
  {
    const px=dogs, sx=px-83*size, sy=compact?43:34;
    const warmth=c.createLinearGradient(0,103,0,240);
    warmth.addColorStop(0,'#ffdc5b30');warmth.addColorStop(1,'#ffdc5b00');
    rect(0,0,w,240,warmth);
    const glow=c.createRadialGradient(sx,sy,4,sx,sy,compact?79:174);
    glow.addColorStop(0,'#fffde1');glow.addColorStop(.21,'#ffea80cc');
    glow.addColorStop(.6,'#ffdf5355');glow.addColorStop(1,'#ffe36c00');
    rect(0,0,w,240,glow);
    c.save();c.translate(sx,sy);
    for(let i=0;i<16;i++){
      c.rotate(Math.PI/8);
      const reach=i%2?29:42;
      shape('M-2 0L0 '+reach+'L2 0Z','#fffcc9');
    }
    c.restore();
    fleck(sx,sy,compact?12:19,compact?12:19,'#fffef1');
    const beam=c.createLinearGradient(0,sy,0,184);
    beam.addColorStop(0,'#fffdd080');beam.addColorStop(.73,'#fff49648');beam.addColorStop(1,'#fff49600');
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
  // Sunlit clearing behind the title, with no horizontal cut at the header.
  c.save();c.translate(w/2,84);c.scale(Math.max(1.18,w/734),.89);
  const haze=c.createRadialGradient(0,0,58,0,0,202);
  haze.addColorStop(0,'#fff4c9d2');haze.addColorStop(.4,'#fff2bea8');haze.addColorStop(1,'#fff2be00');
  rect(-204,-90,408,300,haze);c.restore();
  {
    // Separate tiers of leaves catch the light at the edge of the canopy.
    const leaf=new Path2D('M0 0Q10 -14 32 -2Q14 10 0 0');
    for(const side of [0,1]){
      c.save();c.translate(side?w:0,0);c.scale(side?-1:1,1);
      const reach=Math.min(w*.33,364);
      const branch= Math.min(reach*.83,240);
      shape(`M-10 6Q58 37 ${branch} -8L${branch*.66} 8Q67 46 -6 29Z`,'#363e28');
      shape('M0 15Q56 37 133 16Q70 43 0 24','#725938');
      for(let layer=0;layer<3;layer++){
        for(let j=0;j<reach/9;j++){
          const x=rand()*reach, y=(1-x/reach)*(52-layer*13)+rand()*20-18;
          if(!side&&Math.abs(x-dogs+83*size)<38)continue;
          c.save();c.translate(x,y);c.rotate(.35+rand()*1.95);
          const k=.5+rand()*.97;c.scale(k,k*(.62+rand()*.85));
          c.translate(3,3);c.fillStyle='#1d39294f';c.fill(leaf);c.translate(-3,-3);
          c.fillStyle=['#a5b448','#55763a','#203f30'][layer]!;c.fill(leaf);

          shape('M0 0Q14 -3 32 -2Q13 9 0 0',['#cbcd53','#76923c','#345d39'][layer]!);
          if(j%4===1)shape('M1 0Q14 -7 30 -2Q17 -5 1 0',layer===2?'#9db551':'#e3de70');
          c.restore();
        }
      }
      c.restore();
    }
    if(uno?.naturalWidth){
      c.save();c.translate(dogs,192);c.scale(size,size);
      // Trooper is Uno's size. He sleeps just behind Uno's paws.
      if(!compact&&trooper?.naturalWidth){
        const span=Math.min(130,dogs/size-54), tall=span*518/1040, right=-53, ground=-14;
        fleck(right-span*.42,ground-3,span*.44,span*.045,'#3c392660',.01);
        fleck(right-span*.4,ground-2,span*.36,span*.025,'#3c392670',.01);
        c.drawImage(trooper,right-span,ground-tall,span,tall);
      }
      // On a phone, keep his hips clear of the title panel.
      if(compact){c.translate(-11,0);c.scale(.88,.88);}
      fleck(14,-1,108,9,'#40332285',.01);
      fleck(26,1,72,6,'#2827229c',0);
      fleck(-49,-8,42,4,'#2827229c',0);
      c.shadowColor='#ffed91';c.shadowBlur=3;c.shadowOffsetY=-1;
      c.drawImage(uno,-95,-102,226.2,111.8);c.restore();
    }
    // A few shoots overlap the paws at the edge of the sunny patch.
    for(let i=0;i<19;i++){
      const x=dogs+(rand()-.5)*231*size,y=190+rand()*16;
      c.save();c.translate(x,y);c.scale(size*.38,size*.38);
      shape('M0 0Q-1 -13 -9 -19Q-2 -16 1 -7L6 -23L4 -6Q11 -13 14 -12L6 0Z',i%2?'#718d3a':'#d1cf53');
      c.restore();
    }
  }
  c.restore();
}
