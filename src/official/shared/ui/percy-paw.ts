// The controller already eases lift. Keep a single reversible path so a
// change of cue never resets the shoulder or the wrist.
export function offerPaw(part:(id:string)=>SVGGElement) {
  const [edge,light]=part('leg-left').children;
  const paw=part('paw-left'), shadow=part('contact').children[2]!;
  const chest=part('chest'), sheen=chest.children[2]!;
  const rest=chest.firstElementChild!.getAttribute('d')!;
  let previous=-1;
  return (lift:number)=>{
    if(previous===lift)return;
    previous=lift;
    // Start transferring weight before the toes clear. On reversal they
    // land before the chest relaxes. Only the far chest edge participates.
    const load=1-(1-lift)**3;
    const t=Math.max(0,(lift-.065)/.935);
    const roll=load*(1-t)+t;
    const shoulder=new DOMPoint(110-9*roll,382-12*roll);
    chest.firstElementChild!.setAttribute('d',lift===0?rest:
      `M116 248 C${54-9*roll} ${358-9*roll} ${30-6*roll} ${414-12*roll} ${112+5*load} 536 Q${167+6*load} 617 222 667 L231 745 Q360 781 392 624 C431 496 385 410 355 370 Q350 252 239 211Z`);
    sheen.setAttribute('transform',`translate(${4*load} ${-5*roll})`);
    // In this three-quarter view the far elbow tucks behind the brisket.
    // Aim the carpus first. Rotate the full-size paw about it, never scale
    // the leg or drag the wrist back to shorten the reach at the end.
    const elbow=new DOMPoint(116-6*t*(2-t),527-50*t);
    // Fixed elbow-to-carpus length in depth. Turn toward the viewer
    // early so the projection is almost constant during the final offer.
    const bend=1.52*t*(.2+.8*t);
    const depth=.815*Math.sin(t*Math.PI/2);
    const radius=Math.hypot(3,195)*Math.cos(depth);
    const angle=bend-Math.atan2(3,195);
    const wrist=new DOMPoint(elbow.x-radius*Math.sin(angle),elbow.y+radius*Math.cos(angle));
    const curl=-17*t*t*(3-2*t)+4*Math.sin(2*Math.PI*t)*t;
    const foot=new DOMMatrix().translate(wrist.x,wrist.y).rotate(curl).translate(-18,27);
    function toe(x:number,y:number){
      const p=foot.transformPoint({x:x-101,y:y-749});
      return p.x+' '+p.y;
    }
    // Sweep both sides around the moving elbow. Rotate the cross section
    // with the projected forearm, preserving its width under occlusion.
    function arm(x:number,y:number){
      const f=(y-527)/195;
      const offset=x-116-3*f;
      return (elbow.x+(wrist.x-elbow.x)*f+offset*Math.cos(bend))+' '+
        (elbow.y+(wrist.y-elbow.y)*f+offset*Math.sin(bend));
    }
    const front=`Q${79-15*roll} ${531-83*roll} ${arm(81-8*t,566)} Q${arm(96+4*t,657)} ${toe(82,721)}`;
    const toes=`Q${toe(46,735)} ${toe(55,762)} Q${toe(66,778)} ${toe(119,779)} Q${toe(155,777)} ${toe(148-7*t,731+27*t)}`;
    const back=`Q${arm(147-6*t,646)} ${arm(157-7*t,567)} Q${elbow.x+50} ${elbow.y+13} 168 508`;
    edge!.setAttribute('d',`M81 381 Q${53-5*roll} ${430-18*roll} ${73-10*roll} ${493-62*roll} ${front} ${toes} ${back}Z`);
    light!.setAttribute('d',`M${81-6*roll} ${499-54*roll} Q${arm(129,619)} ${toe(104,708+23*t)} Q${arm(129,659)} ${arm(118,559)}Z`);
    shadow.setAttribute('opacity',String(.46*(1-t)**4));
    paw.setAttribute('transform',foot.toString());
    return [shoulder,elbow,wrist,foot.transformPoint({x:0,y:0})];
  };
}
