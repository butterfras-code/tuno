// The handoff's 32 links in model space. Turn projects depth onto the page,
// leaving the taper and actual link lengths independent of tempo and power.
export function percySpine(beat:number, power:number, side:number) {
  const chain = [];
  const a = 2*Math.PI*beat;
  let x=351, y=697;
  for(let i=0;i<=32;i++){
    const t=i/32;
    const down = -.52-.32*t+(.46+.16*t)*Math.cos(a+.52-.83*t)+.07*Math.sin(a-.8*t);
    const across = -.47-.18*t+.32*Math.cos(a*.5+.31-.55*t);
    const angle = .35-.37*t+power*(down*(1-side)+side*across);
    const turn = power*((1-side)*.18*Math.sin(a-.58*t)+side*(.43+.65*Math.cos(a*.5+.23-.48*t)));
    const r=46-17*t-15*t*t;
    const dx=Math.cos(angle), dy=Math.sin(angle);
    chain.push({x,y,r,dx,dy,turn});
    x+=8.65*dx*Math.cos(turn);
    y+=8.65*dy;
  }
  return chain;
}

export function percyTail(tail:SVGElement) {
  const shadow=tail.querySelector('ellipse')!;
  const paths=tail.querySelectorAll('path');
  let power=0, side=0, last=performance.now();
  return (beat:number, strength:number, sides=false, instant=false)=>{
    const now=performance.now();
    const blend=instant ? 1 : 1-Math.exp(-Math.min(40,now-last)/80);
    last=now;
    if(power===0 && !strength)return;
    side+=(Number(sides)-side)*(power===0?1:blend);
    power+=(strength-power)*blend;
    if(!strength && power<.002)power=0;
    const points=percySpine(beat,power,side);
    const end=points[32]!;
    function point(i:number,k:number,l=0) {
      const {x,y,r,dx,dy}=points[i]!;
      return (x+r*(-dy*k+dx*l)).toFixed(2)+','+(y+r*(dx*k+dy*l)).toFixed(2);
    }
    function band(k:number,w=0,count=32) {
      return Array.from({length:count},(_,i)=>point(i,k+w*Math.sin(Math.PI*i/32)));
    }
    const stripe=(k:number,w:number)=>'M'+band(k).join('L')+'L'+band(k,w).reverse().join('L')+'Z';
    paths[0]!.setAttribute('d','M'+band(-1,0,33).join('L')+'C'+point(32,-1,1.45)+' '+point(32,1,1.45)+' '+point(32,1)+'L'+band(1).reverse().join('L')+'Z');
    paths[1]!.setAttribute('d',stripe(-.82,.39));
    paths[2]!.setAttribute('d',stripe(.89,-.49));
    shadow.setAttribute('cx',String(end.x-81));
    shadow.setAttribute('opacity',String(.08+.23*Math.min(1,Math.max(0,(end.y-500)/210))));
  };
}
