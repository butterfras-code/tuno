// The first strip of turf or soil meets the horizon painting at its bottom
// edge. Keep the seed stable as tools change height.
export function ground(c:CanvasRenderingContext2D,w:number,y:number,h:number,shed:boolean){
  const depth=h-y;
  if(depth<=0)return;
  let seed=971;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  const wash=c.createLinearGradient(0,y,0,h);
  const palette=shed?['#6e6554','#514b40','#48463f','#625440']:['#acba5f','#93af5a','#66874a','#486b3e'];
  palette.forEach((color,i)=>wash.addColorStop(i/3,color));
  c.fillStyle=wash;c.fillRect(0,y,w,depth);
  c.save();c.translate(0,y);
  const oval=(x:number,v:number,a:number,b:number,color:string)=>{
    c.fillStyle=color;c.beginPath();c.ellipse(x,v,a,b,-.13,0,Math.PI*2);c.fill();
  };
  // Broken pools of sunlight filtered through the oak canopy.
  for(let i=0;i<w/54;i++){
    const x=rand()*w,v=rand()*depth;
    c.save();c.translate(x,v);c.rotate(-.28);c.scale(1,.34);
    const size=70+rand()*230;
    const pool=c.createRadialGradient(0,0,0,0,0,size);
    pool.addColorStop(0,i%3?'#fffda957':'#19382666');pool.addColorStop(1,'#ffffb100');
    if(shed)c.globalAlpha=.27;
    c.fillStyle=pool;c.fillRect(-size,-size,size*2,size*2);
    for(let j=0;j<26;j++){
      oval((rand()-.5)*size*1.7,(rand()-.5)*size,5+rand()*32,3+rand()*12,i%3?'#fff5aa30':'#21432c1f');
    }
    c.restore();
  }
  if(shed){
    // A shallow root passes into the foreground beside the blocks.
    for(const side of [0,1]){
      c.save();c.translate(w*side,depth*(side?.26:.65));c.scale(side?-1:1,1);
      const root=new Path2D('M-20 -62 Q43 -14 72 -16 T204 17 Q118 -5 82 -2 Q57 6 98 34 L138 62 Q99 48 64 21 Q41 4 -20 -12Z');
      c.fillStyle='#332c27';c.fill(root);
      c.strokeStyle='#8f7556';c.lineWidth=5;c.stroke(new Path2D('M-9 -47Q34 -11 78 -10T182 11 M0 -29Q39 -9 61 7T104 40'));
      c.restore();
    }
  }
  const blades=new Path2D('M0 0Q-4 -12 -15 -16Q-4 -14 1 -6L-1 -25L5 -7Q8 -16 19 -19Q10 -12 7 0Z');
  for(let i=0;i<Math.min(5500,w*depth/220);i++){
    const x=rand()*w,v=rand()*depth,k=.23+.9*v/depth;
    oval(x,v,k*(rand()*9+1),k*(rand()*2+.5),i%2?'#ffeb9d33':'#1b261937');
    if(i%(shed?88:7))continue;
    c.save();c.translate(x,v);c.scale(k,k);c.rotate(rand()-.5);
    c.fillStyle=i%3?'#344a29a8':'#718745';c.fill(blades);
    c.scale(.6,.8);c.fillStyle=i%3?'#a7b64e':'#dcd974';c.fill(blades);
    c.restore();
  }
  c.restore();
}
