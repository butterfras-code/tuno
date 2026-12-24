import { syllableFor, type DoSystem } from '../apps/tunotes/domain/solfege.ts';
import { modelAnswer } from '../apps/rhythm-walk/shared/counting-example.ts';
import { displayCount } from '../apps/count-writing/input.ts';
import { appendNote, staffGeometry, accidentalGlyph, clefGlyph, renderStaff, signatureCount, signRoom, staffY, type StaffPitch, type StaffRange } from '../apps/tunotes/ui/staff.ts';
import { keyPositions, keySignature, type Clef } from '../apps/tunotes/domain/notation.ts';
import { clefForPitch } from '../apps/tunotes/domain/presets.ts';
import { renderMeasure, responsiveNotation } from '../apps/rhythm-walk/shared/notation.ts';
import { countGrid, slotX } from '../apps/count-writing/grid.ts';
import { buildCountingPlan } from '../music/counting/plan.ts';
import type { CountingPreferences } from '../music/counting/preferences.ts';
import { compare } from '../music/fraction.ts';
import type { RhythmScore } from '../music/score.ts';
import { printedAccidentals } from '../music/accidentals.ts';
import { label as noteLabel, pitchLabel } from '../music/spelling.ts';

export const line = (x: number, y: number, end: number, bottom = y, width = .65) =>
  `<path d="M${x} ${y} L${end} ${bottom}" stroke="currentColor" stroke-width="${width}"/>`;
export const label = (x: number, y: number, value: string, size = 11, weight = 700, anchor = 'start') =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}">${value.replaceAll('&','&amp;').replaceAll('<','&lt;')}</text>`;

/** An answer's name. Double signs are drawn, not typed: Chromium paints the downloaded page before a second embedded font is ready. */
function answerName(x: number, y: number, pitch: StaffPitch) {
  if (Math.abs(pitch.accidental) < 2) return label(x,y,noteLabel(pitch),15,800,'middle');
  const sign = pitch.accidental === 2 ? accidentalGlyph(2,x+6,y-5,'answer-sign') : accidentalGlyph(-2,x+10,y-5,'answer-sign');
  sign.setAttribute('transform',sign.getAttribute('transform')+' scale(.42)');
  sign.setAttribute('stroke-width','3.6');
  return label(x+.5,y,pitch.letter,15,800,'end')+sign.outerHTML;
}

export interface NoteOptions {
  continuous: boolean;
  answers: boolean;
  signature: boolean;
  format: 'letters' | DoSystem;
}

export function notes(preset: StaffRange, pitches: readonly StaffPitch[], options: NoteOptions) {
  const { continuous, answers, signature, format } = options;
  const columns = continuous ? (pitches.length===30 ? 6 : 5) : Math.min(5,pitches.length/5);
  const rows = pitches.length/columns;
  const step = Math.min(154,588/rows);
  const entries = pitches.map(pitch=>{
    const clef = clefForPitch(preset,pitch);
    const geometry = staffGeometry(pitch,clef);
    const answer = format==='letters' ? undefined : syllableFor(pitch.letter,format==='fixed'?'C':preset.key.tonic.letter);
    return { pitch, clef, geometry, answer };
  });
  const fifths = signature && !preset.keyless ? preset.key.fifths : 0;
  const keyWidth = signatureCount(preset.key,signature && !preset.keyless)*19;
  // Scale the whole page together so adjacent prompts share a baseline.
  const scale = Math.min(.52, (continuous ? .42 : .37)*step/98,
    continuous ? Infinity : (540/columns-6)/(272+keyWidth),
    ...entries.map(({geometry}) => (step*.34)/(Math.abs(geometry.noteY-100)+24)));
  let result = '';
  for (let row=0;row<rows;row++) {
    const y = 125+step*(row+.37), baseline = 125+step*(row+.86);
    const group = entries.slice(row*columns,(row+1)*columns);
    const firstClef = group[0]!.clef;
    const offset = continuous ? (96+keyWidth)*scale : 0;
    const cell = (540-offset)/columns;
    // An unbarred exercise starts fresh on each line and otherwise reads as one measure.
    const signs = printedAccidentals(group.map(({pitch}) => pitch),fifths,'measure');
    if (continuous) {
      for (let n=-2;n<=2;n++) result += line(36,y+n*20*scale,576,y+n*20*scale,1.5*scale);
      const positions = keyPositions[firstClef][fifths>0?'sharp':'flat'];
      const key = positions.slice(0,Math.abs(fifths)).map((pos,i)=>
        accidentalGlyph(Math.sign(fifths),100+i*19,staffY(pos),'key-accidental').outerHTML).join('');
      result += `<g class="staff-start" transform="translate(36 ${y-100*scale}) scale(${scale})">${clefGlyph(firstClef,'translate(-22 0)').outerHTML}${key}</g>`;
    }
    group.forEach(({pitch,clef,geometry,answer},column)=>{
      const number = row*columns+column+1;
      const x = 36+offset+cell*(column+.5);
      let mark = '';
      if (continuous) {
        const glyph = document.createElementNS('http://www.w3.org/2000/svg','g');
        const sign = signs[column];
        if (column && group[column-1]!.clef!==clef) glyph.append(clefGlyph(clef,`translate(${-142-signRoom(sign)} 20) scale(.8)`));
        if (sign !== undefined) glyph.append(accidentalGlyph(sign,-38,geometry.noteY,'note-accidental'));
        for (const ledger of geometry.ledgers) mark += line(-23,ledger.y,23,ledger.y,2);
        appendNote(glyph,0,geometry.noteY,geometry.position);
        mark += glyph.innerHTML;
      } else {
        const staff = renderStaff(pitch,clef,preset.key,preset.keyless,signature,undefined,undefined,'turn');
        mark = `<g transform="translate(${-staff.viewBox.baseVal.width/2} 0)">${staff.innerHTML}</g>`;
      }
      const half = Math.min(36,cell*.26);
      result += `<g class="question" data-pitch="${pitchLabel(pitch)}">
        <g transform="translate(${x} ${y-100*scale}) scale(${scale})">${mark}</g>
        ${label(x-half-5,baseline-1,number+'.',10,800,'end')}${line(x-half,baseline,x+half)}
        ${answers ? '<g class="solution">'+(answer ? label(x,baseline-4,answer,15,800,'middle') : answerName(x,baseline-4,pitch))+'</g>' : ''}
      </g>`;
    });
  }
  return result;
}

export function rhythms(scores: RhythmScore[], prefs: CountingPreferences, answers: boolean) {
  let row = 0;
  return scores.map((score, exercise) => {
    const plan = buildCountingPlan(score, prefs);
    const answer = modelAnswer(plan);
    let result = '';
    // Wrap only at barlines. Keep the complete plan so ties and held counts
    // continue into the next system without inventing a second attack.
    for (let start=0; start<score.measures.length; start+=2) {
      const y = 164 + row++ * 97;
      if (!start) result += label(36,y+4,String(exercise+1)+'.',12,900);
      result += line(65,y+46,576);
      const positions = new Map<string, number>();
      const events: { x: number; tie: boolean }[] = [];
      const measures = score.measures.slice(start,start+2);
      measures.forEach((measure, i) => {
        const width = 518 / measures.length, left = 58 + width*i;
        const grid = countGrid(measure);
        const svg = renderMeasure(measure, 'Write counts', { first: i === 0, last: start+i === score.measures.length-1 });
        const scale = grid.fine ? .35 : .41;
        responsiveNotation(svg)(width,scale);
        result += `<g transform="translate(${left} ${y-100*scale}) scale(${scale})">${svg.innerHTML}</g>`;
        const xAt = (slot: number) => left + width*slotX(slot,grid.slots.length,grid.fine)/100;
        for (const event of grid.events) events.push({ x: xAt(event.startSlot), tie: !!event.written.tieNext });
        for (const count of plan.counts) if (count.measure === start+i) {
          const slot = grid.slots.findIndex(s => compare(s.position,count.localPosition) === 0);
          if (slot < 0) throw Error('Count outside the printed measure.');
          positions.set(count.id,xAt(slot));
        }
      });
      const tieArc = (x:number, end:number) =>
        `<path d="M${x} ${y+6} Q${(x+end)/2} ${y+19} ${end} ${y+6} Q${(x+end)/2} ${y+23} ${x} ${y+6}"/>`;
      if (score.measures[start-1]?.notes.at(-1)?.tieNext) result += tieArc(84,events[0]!.x);
      events.forEach(({x,tie},i) => {
        if (tie) result += tieArc(x,events[i+1]?.x ?? 576);
      });
      if (!answers) continue;
      for (const unit of plan.units) {
        const counts = unit.counts.filter(c=>positions.has(c.id));
        if (!counts.length) continue;
        const first = positions.get(counts[0]!.id)!, last = positions.get(counts.at(-1)!.id)!;
        const { restMarked, durationIndicated } = answer.units[unit.id]!;
        if (durationIndicated && prefs.showDurationLine) {
          const level = y + { above:18, beside:31, below:44 }[prefs.linePlacement];
          const from = counts[0] === unit.counts[0] ? first : 80;
          const to = counts.at(-1) === unit.counts.at(-1) ? last : 576;
          result += line(from,level,to,level,1);
        }
        if (restMarked && prefs.restAppearance==='parentheses') {
          result += label(first-5,y+35,'(',11,700,'end') + label(last+5,y+35,')');
        }
        for (const count of counts) {
          const token = displayCount(answer.counts[count.id]!,prefs.offbeat);
          const small = count !== unit.counts[0] && durationIndicated && prefs.internalAppearance!=='unchanged';
          const x = positions.get(count.id)!;
          const center = y+31+(small ? prefs.internalAppearance==='raised' ? -5 : 5 : 0);
          const radius = token.length===1 ? 4.5 : 6.5;
          result += `<rect x="${x-radius}" y="${center-6}" width="${2*radius}" height="12" fill="white"/>`;
          result += label(x,center+(small?3:4),token,small?9:11,800,'middle');
          if (restMarked && prefs.restAppearance==='slashes') result += line(x-5,center+6,x+5,center-6,1);
        }
      }
    }
    return result;
  }).join('');
}
export interface Paper {
  clef: Clef | 'none' | 'grand' | 'percussion';
  systems: number; size: number; spacing: number; measures: number; meter: string; key: string;
}

export function manuscript(p: Paper) {
  const grand = p.clef === 'grand';
  const gap = p.size, height = gap * (grand ? 14 : 4);
  const step = height + p.spacing;
  if (p.systems < 1 || (p.systems-1)*step + height > 566 || (p.systems > 1 && p.spacing < 2.6*gap)) {
    throw Error('Allow more room between systems. Try fewer systems, smaller staves or a different spacing.');
  }
  const start = grand ? 53 : 36;
  const fifths = ['none','percussion'].includes(p.clef) ? 0 : keySignature(p.key).fifths;
  const scale = gap/20;
  let result = '';
  for (let i=0; i<p.systems; i++) {
    const top = 139 + i*step;
    const bottom = top + height;
    if (grand) {
      result += line(start,top,start,bottom,1);
      // Two mirrored halves, with a pointed waist between the staves.
      for (const sign of [1,-1]) result += `<path transform="translate(50 ${sign===1 ? top : bottom}) scale(1 ${sign*height/200})" d="M0 0 C-21 23 7 77 -14 100 L-10 100 C10 80 -13 24 0 0Z"/>`;
    }
    const hasTime = i===0 && p.meter !== 'none';
    let musicStart = start;
    for (const [index,clef] of (grand ? ['treble','bass'] as const : [p.clef]).entries()) {
      const y = top + index*10*gap;
      for (let n=0;n<5;n++) result += line(start,y+n*gap,576,y+n*gap,Math.max(.5,gap*.085));
      let cursor = start + gap*.6;
      if (clef === 'percussion') {
        for (const dx of [0,1]) result += line(cursor+dx*gap,y+gap,cursor+dx*gap,y+3*gap,gap*.48);
        cursor += 2*gap;
      } else if (clef !== 'none' && clef !== 'grand') {
        result += `<g transform="translate(${cursor-38*scale} ${y-60*scale}) scale(${scale})">${clefGlyph(clef).outerHTML}</g>`;
        cursor += 3.6*gap;
        const steps = keyPositions[clef][fifths>0?'sharp':'flat'];
        for (const pos of steps.slice(0,Math.abs(fifths))) {
          result += `<g transform="translate(${cursor} ${y-60*scale}) scale(${scale})">${accidentalGlyph(Math.sign(fifths),0,staffY(pos),'key-accidental').outerHTML}</g>`;
          cursor += 1.18*gap;
        }
      }
      if (hasTime) {
        result += '<g font-family="serif">' + p.meter.split('/').map((digit,n) =>
          label(cursor+gap,y+(1.86+2*n)*gap,digit,2.65*gap,700,'middle')).join('') + '</g>';
        cursor += 2.5*gap;
      }
      musicStart = cursor;
    }
    for (let bar=1; bar<=p.measures; bar++) {
      const x = musicStart+(576-musicStart)*bar/p.measures;
      result += line(x,top,x,bottom,.9);
    }
  }
  return result;
}
