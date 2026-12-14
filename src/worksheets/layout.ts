import { community, names } from '../shared/brand/names.ts';
import poses from '../official/assets/worksheet-poses.png';
import { line, label } from './engraving.ts';

const paw = (x:number,y:number,scale=1,angle=0) => `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})" fill="none" stroke="currentColor" stroke-width="1.25">
<ellipse cx="-7" cy="-2" rx="1.9" ry="2.6"/><ellipse cx="7" cy="-2" rx="1.9" ry="2.6"/>
<ellipse cx="-2.6" cy="-6" rx="1.8" ry="2.6"/><ellipse cx="2.6" cy="-6" rx="1.8" ry="2.6"/>
<path d="M-6 5 Q0 -6 6 5 Q9 11 1 8 Q0 7 -1 8 Q-9 11 -6 5Z"/></g>`;

// Measure with the same typeface and weight as the printed SVG. Prefer a
// single line, then wrap near the middle and fit both lines together.
function titleBlock(title: string, x: number, playful: boolean, weight: number) {
  const context = document.createElement('canvas').getContext('2d')!;
  const limit = playful ? 362 : 428;
  const max = playful ? 25 : 24;
  context.font = weight+' '+max+'px Nunito, sans-serif';
  const width = (text: string) => context.measureText(text).width;
  const single = Math.min(max,max*limit/Math.max(1,width(title)));
  if (single >= 16) return label(x,playful?55:58,title,single,weight);
  const chars = Array.from(title);
  let split = Math.floor(chars.length/2);
  for (let i=0;i<chars.length/4;i++) {
    const left = Math.floor(chars.length/2)-i, right = Math.floor(chars.length/2)+i;
    if (chars[left]===' ' || chars[right]===' ') {
      split = chars[left]===' ' ? left : right;
      break;
    }
  }
  const lines = [chars.slice(0,split).join('').trim(),chars.slice(split).join('').trim()];
  const size = Math.min(15, max*limit/Math.max(...lines.map(width)));
  if (size<9) throw Error('This title would print too small. Shorten it to fit two lines.');
  return lines.map((part,i)=>label(x,(playful?46:49)+(i-.5)*(size+1)+size*.34,part,size,weight)).join('');
}

export interface Layout {
  type: 'notes'|'rhythm'|'paper'; design: number; heading: string; name: boolean; date: boolean;
  answers: boolean; instructions: string;
}
export function sheet(o: Layout, music: string) {
  const playful = o.design === 2, warm = o.design === 1;
  const pose = { notes:0,rhythm:1,paper:2 }[o.type];
  const side = playful ? 84 : 74;
  const x = playful ? 132 : 36;
  const art = o.design === 0 ? '' : `<svg x="${playful?36:502}" y="${playful?30:31}" width="${side}" height="${side}" viewBox="${community?0:pose} 0 1 1" overflow="hidden">
    <image href="${poses.replaceAll('"','%22')}" width="${community?1:3}" height="1" preserveAspectRatio="none"/></svg>`;
  const title = o.answers ? (o.heading ? o.heading + " · Answer key" : "Answer key") : o.heading;
  const heading = titleBlock(title,x,playful,o.design?1000:800);
  const end = warm?492:576;
  let fields = '';
  if (o.name) fields += label(x,103,'Name')+line(x+36,104,o.date?end-162:end);
  if (o.date) fields += label(end-142,103,'Date')+line(end-112,104,end);
  const copy = community ? names.suite : 'Music is more fun with a friend like Uno!';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="612" height="792" viewBox="0 0 612 792"
    style="--music-paper:white;--music-staff:black;color:black" font-family="Nunito,sans-serif" role="img" aria-label="US Letter worksheet">
    <rect width="612" height="792" fill="white"/>${art}
    ${warm?paw(483,50,.60,-23):''}
    ${playful?paw(528,44,.72,-18)+paw(552,58,.8,22)+paw(568,36,.6,12):''}
    ${playful && title ? '<path d="M122 52 L110 46 L122 44 V40 Q122 28 135 28 H494 Q506 28 506 40 V54 Q506 65 494 65 H135 Q122 65 122 54Z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/>' : ''}
    <g id="sheet-title">${heading}</g>
    ${label(x,78,o.instructions,10.5,700)}${fields}
    ${warm?line(36,117,576,117,1):''}
    <g id="exercises">${music}</g>
    ${line(36,725,576)}${paw(46,745,.85)}${label(59,752,names.tuno,19,1000)}
    ${label(576,742,copy,10,900,'end')}
    ${community?'':label(576,755,'Practice with him at tuno.cc',10,850,'end')}
  </svg>`;
}
