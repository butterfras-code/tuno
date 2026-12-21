// Only the Workshop bundle sees this controllable visual clock.
let time=0, sequence=0;
const frames=new Map();
export const performance={now:()=>time};
export const requestAnimationFrame=fn=>{frames.set(++sequence,fn);return sequence};
export const cancelAnimationFrame=id=>frames.delete(id);
export const motion=new EventTarget();
motion.matches=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const matchMedia=query=>query.includes('reduced-motion')?motion:window.matchMedia(query);
export function advance(dt){
  time+=dt;
  for(const [id,fn] of [...frames])if(frames.delete(id))fn(time);
}
