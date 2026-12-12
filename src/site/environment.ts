// The header sets the scale of the drawing, never a clipping boundary.
export function drawing(c:CanvasRenderingContext2D, seed:number) {
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  type Paint=string|CanvasGradient;
  const fill=(color:Paint,x:number,y:number,w:number,h:number)=>{
    c.fillStyle=color;c.fillRect(x,y,w,h);
  };
  const shape=(color:Paint,d:string)=>{
    c.fillStyle=color;c.fill(new Path2D(d));
  };
  const line=(color:Paint,n:number,d:string)=>{
    c.strokeStyle=color;c.lineWidth=n;c.stroke(new Path2D(d));
  };
  function oval(color:Paint,x:number,y:number,a:number,b:number,angle=0){
    c.fillStyle=color;c.beginPath();c.ellipse(x,y,a,b,angle,0,Math.PI*2);c.fill();
  }
  function gradient(y:number,end:number,...colors:string[]){
    const g=c.createLinearGradient(0,y,0,end);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    return g;
  }
  // A broken patch of filtered light, with small islands along its edges.
  function patch(color:Paint,x:number,y:number,r:number,depth:number,angle:number){
    c.save();c.translate(x,y);c.rotate(angle);c.scale(r,depth);
    c.fillStyle=color;c.beginPath();
    for(let j=0;j<16;j++){
      const u=random()*2-1,v=(random()-.5)*(1.6-u*u);
      const a=.06+random()*.4,b=.06+random()*.34;
      c.moveTo(u+a,v);c.ellipse(u,v,a,b,0,0,Math.PI*2);
    }
    c.moveTo(.76,0);c.ellipse(0,0,.76,.51,0,0,Math.PI*2);c.fill();
    c.restore();
  }
  return {random,fill,shape,line,oval,gradient,patch};
}
