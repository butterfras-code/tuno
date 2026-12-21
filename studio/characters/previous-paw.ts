// Frozen review A, before the December 21 shoulder pass.
// Keep each joint a function of the current lift, including on reversal.
export function previousPaw(part:(id:string)=>SVGGElement) {
  const [edge,light]=part('leg-left').children;
  const paw=part('paw-left');
  const shadow=part('contact').children[2]!;

  return (lift:number)=>{

    // The shoulder leads. Swing the upper arm from the chest and project
    // it toward the viewer. The elbow travels with it, never on its own.
    const lead=lift+.55*lift*(1-lift);
    const shoulderAngle=19*lead;
    const shoulder=new DOMMatrix().translate(110,382).rotate(shoulderAngle)
      .scale(1,1-.29*lead).translate(-110,-382);
    const elbow=shoulder.transformPoint({x:116,y:527});
    // Pass the joint position down the chain without inheriting the upper
    // arm's foreshortening. The wrist and toes keep their original size.
    const arm=new DOMMatrix().translate(elbow.x,elbow.y).rotate(shoulderAngle+51*lift)
      .scale(1,1-.475*lift).translate(-116,-527);
    const end=arm.transformPoint({x:101,y:749});
    const wrist=new DOMMatrix().translate(end.x,end.y).rotate(12*lift);
    function point(x:number,y:number,matrix=arm){
      const p=matrix.transformPoint({x,y});
      return p.x.toFixed(2)+' '+p.y.toFixed(2);
    }
    const upper=(x:number,y:number)=>point(x,y,shoulder);
    const toe=(x:number,y:number)=>point(x-101,y-749,wrist);
    const front=`Q${upper(79-6*lift,531-23*lift)} ${point(81,566+28*lift)} Q${point(96,657)} ${toe(82,721)}`;
    const toes=`Q${toe(46,735)} ${toe(55,762)} Q${toe(66,778)} ${toe(119,779)} Q${toe(155,777)} ${toe(148-7*lift,731+23*lift)}`;
    const back=`Q${point(147,646)} ${point(157,567)} Q${upper(166-12*lift,540+24*lift)} ${upper(168,508)}`;
    edge!.setAttribute('d',`M81 381 Q${upper(53+14*lift,430)} ${upper(73+3*lift,493-17*lift)} ${front} ${toes} ${back}Z`);
    light!.setAttribute('d',`M${upper(81,499-18*lift)} Q${point(129,619)} ${toe(104,708+26*lift)} Q${point(129,659)} ${point(118,559)}Z`);
    shadow.setAttribute('opacity',String(.46*(1-lift)));
    paw.setAttribute('transform',wrist.toString());
    return [new DOMPoint(110,382),elbow,wrist.transformPoint({x:18,y:-27}),end];
  };
}
