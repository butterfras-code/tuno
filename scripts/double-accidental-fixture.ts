/** Draws double accidentals with the app's own functions. Used only by notes-double-accidentals-browser-check.mjs and
 * notes-theoretical-keys-browser-check.mjs. No teacher or link can reach these notes yet, and Chromatic Tug is a preview. See docs/architecture/musical-model.md. */
import { renderPreviewStaff, renderRangeStaff, renderStaff, renderStaffQueue, type StaffKey, type StaffPitch } from '../src/apps/tunotes/ui/staff.ts';
import { tugScore } from '../src/apps/tunotes/ui/tug-score.ts';
import { keyNames, type Clef } from '../src/apps/tunotes/domain/notation.ts';
import { fifths, letters, majorRun, parsePitch, parseSpelling, pitchCode, type Alteration } from '../src/music/spelling.ts';
import { notes, type NoteOptions } from '../src/worksheets/engraving.ts';
import { sheet } from '../src/worksheets/layout.ts';
import { download } from '../src/worksheets/pdf.ts';
import '../src/apps/tunotes/ui/chromatic-tug.css';

const key = (name: string): StaffKey => ({ tonic: parseSpelling(name), fifths: fifths(parseSpelling(name)) });
const pool = (names: string) => names.split(' ').map(parsePitch);
const all: Clef[] = ['treble', 'treble-8', 'alto', 'tenor', 'bass'];

// ── Clear space ──
interface Box { left: number; right: number; top: number; bottom: number; what: string }
/** Painted size in the staff's own units, with strokes. */
function ink(root: SVGSVGElement, node: SVGGraphicsElement): Box {
  const box = node.getBBox(), at = root.getScreenCTM()!.inverse().multiply(node.getScreenCTM()!);
  const half = node.getAttribute('stroke') && node.getAttribute('stroke') !== 'none' ? Number(node.getAttribute('stroke-width') ?? 1) / 2 : 0;
  const a = new DOMPoint(box.x - half, box.y - half).matrixTransform(at), b = new DOMPoint(box.x + box.width + half, box.y + box.height + half).matrixTransform(at);
  return { left: a.x, right: b.x, top: a.y, bottom: b.y, what: node.getAttribute('class') ?? node.parentElement!.getAttribute('class') ?? node.tagName };
}
/** For each printed sign, the smallest sideways gap to anything beside it. Below zero means that they touch.
 * `others` leaves out the sign's own note: Chromatic Tug sets every sign, single or double, close to its note,
 * and its soft starting ring may lie behind the next sign. */
export function gaps(root: SVGSVGElement, others = false) {
  const marks = [...root.querySelectorAll<SVGGraphicsElement>(`path, ${others ? '' : 'circle, '}.ledger, .staff-barline, .doghouse-pitch-label`)].map(node => ({ node, box: ink(root, node) }))
    .filter(({ box }) => box.right - box.left < 60 || box.bottom - box.top > 5); // Not staff lines, which run under every sign.
  const view = root.viewBox.baseVal;
  return marks.filter(mark => mark.node.classList.contains('note-accidental')).map(sign => {
    if (sign.box.left < view.x || sign.box.right > view.x + view.width || sign.box.top < view.y || sign.box.bottom > view.y + view.height) return { gap: -99, what: 'edge' };
    let nearest = { gap: Infinity, what: '' };
    for (const { node, box } of marks) if (node !== sign.node && !(others && node.parentElement === sign.node.parentElement) && box.top < sign.box.bottom && box.bottom > sign.box.top) {
      const gap = Math.max(box.left - sign.box.right, sign.box.left - box.right);
      if (gap < nearest.gap) nearest = { gap, what: box.what };
    }
    return nearest;
  });
}
const holder = document.createElement('div');
holder.style.cssText = 'position:absolute;left:0;top:0;width:900px;visibility:hidden';
const measure = (svg: SVGSVGElement) => { holder.replaceChildren(svg); document.body.append(holder); const result = gaps(svg); holder.remove(); return result; };

/** Every clef, every signature and every letter: a double sign keeps at least the clear space of a single one. */
export function clearSpace(only: string) {
  const drawings: Record<string, (pitch: StaffPitch, clef: Clef, key: StaffKey) => SVGSVGElement> = {
    prompt: (p, c, k) => renderStaff(p, c, k, false, true),
    turn: (p, c, k) => renderStaff(p, c, k, false, true, undefined, undefined, 'turn'),
    next: (p, c, k) => renderStaff(p, c, k, false, true, undefined, { pitch: p, clef: c }),
    queue: (p, c, k) => renderStaffQueue([{ pitch: p, clef: c }, { pitch: p, clef: c }, { pitch: p, clef: c === 'bass' ? 'tenor' : 'bass' }, { pitch: p, clef: c }], k, false, true),
    range: (p, c, k) => renderRangeStaff(p, { ...p, octave: p.octave + 1 }, c, k, false, true),
    preview: (p, c, k) => renderPreviewStaff(p, c, k, false, true),
    reference: (p, c, k) => renderStaff(p, c, k, false, true, undefined, undefined, { reference: { clef: c, key: k, pool: [p, { ...p, octave: p.octave + 1 }] } }),
  };
  const draw = drawings[only]!;
  let singles = Infinity, doubles = Infinity, drawn = 0; const close: string[] = [];
  for (const clef of all) for (const name of keyNames) for (const letter of letters) for (const octave of clef === 'bass' ? [2, 3] : clef === 'treble' ? [4, 5] : [3, 4]) {
    const least = (accidental: Alteration) => measure(draw({ letter, accidental, octave }, clef, key(name)));
    const single = Math.min(...([-1, 0, 1] as const).flatMap(value => least(value).map(row => row.gap)));
    singles = Math.min(singles, single);
    for (const accidental of [-2, 2] as const) for (const row of least(accidental)) {
      drawn++; doubles = Math.min(doubles, row.gap);
      // A plain sharp stands 3.7 units from its own ledger line. Nothing needs more than that.
      if (row.gap < Math.min(single, 3.7) - .1) close.push(`${pitchCode({ letter, accidental, octave })} ${clef} ${name}: ${row.gap.toFixed(1)} from ${row.what}, single ${single.toFixed(1)}`);
    }
  }
  return { singles, doubles, drawn, close };
}

/** Every clef and every major key, conventional and theoretical, on each kind of staff. Returns the smallest sideways gap beside a
 * signature's signs in each, so that a double sign can be held to the clear space of ordinary signatures. */
export function signatureSpace() {
  const drawings: Record<string, (clef: Clef, key: StaffKey, first: StaffPitch) => SVGSVGElement> = {
    prompt: (c, k, p) => renderStaff(p, c, k, false, true),
    turn: (c, k, p) => renderStaff(p, c, k, false, true, undefined, undefined, 'turn'),
    queue: (c, k, p) => renderStaffQueue([{ pitch: p, clef: c }, { pitch: p, clef: c }], k, false, true),
    range: (c, k, p) => renderRangeStaff(p, { ...p, octave: p.octave + 1 }, c, k, false, true),
    preview: (c, k, p) => renderPreviewStaff(p, c, k, false, true),
    reference: (c, k, p) => renderStaff(p, c, k, false, true, undefined, undefined, { reference: { clef: c, key: k, pool: [p, { ...p, octave: p.octave + 1 }] } }),
    worksheet: (c, k, p) => worksheet(Array.from({ length: 10 }, () => pitchCode(p)).join(' '), pitchCode(p).slice(0, -1), c),
    tug: (c, k, p) => { const box = tug(majorRun(p, k.tonic, 8).map(pitchCode).join(' '), pitchCode(p).slice(0, -1), c, true, true, 900, 190), svg = box.querySelector<SVGSVGElement>('svg.staff')!; box.remove(); return svg; },
  };
  const result: { drawing: string; clef: Clef; key: string; signs: string[]; noteSigns: number; gap: number }[] = [];
  for (const [drawing, draw] of Object.entries(drawings)) for (const clef of all) for (const letter of letters) for (const accidental of [-1, 0, 1] as const) {
    const tonic = { letter, accidental, octave: clef === 'treble' ? 4 : clef === 'bass' ? 2 : 3 }, own = { tonic, fifths: fifths(tonic) };
    const svg = draw(clef, own, tonic);
    holder.replaceChildren(svg); document.body.append(holder);
    const signs = [...svg.querySelectorAll<SVGGraphicsElement>(drawing === 'worksheet' ? '.staff-start:first-of-type .key-accidental' : '.key-accidental')], boxes = signs.map(sign => ink(svg, sign));
    const rest = [...svg.querySelectorAll<SVGGraphicsElement>('.notehead, .note-accidental, .ledger, .doghouse-pitch-label')].map(node => ink(svg, node));
    const scale = drawing === 'worksheet' ? boxes[0] && signs[0]!.getBBox().width / (boxes[0].right - boxes[0].left) : 1;
    const beside = boxes.flatMap((box, i) => [...boxes.slice(i + 1), ...rest].filter(other => other.top < box.bottom && other.bottom > box.top).map(other => (other.left - box.right) * (scale || 1)));
    result.push({ drawing, clef, key: pitchCode(tonic).slice(0, -1), noteSigns: svg.querySelectorAll('.note-accidental').length, gap: beside.length ? Math.min(...beside) : 99,
      signs: signs.map(sign => sign.getAttribute('d')!) });
    holder.remove();
  }
  return result;
}

// ── Pictures of ordinary music that uses double accidentals ──
export const lines = {
  'G# major': ['G#', 'G#4 A#4 B#4 C#5 D#5 E#5 F##5 G#5', 'treble'],
  'Fb major': ['Fb', 'Fb3 Gb3 Ab3 Bbb3 Cb4 Db4 Eb4 Fb4', 'bass'],
  'G# minor, leading tone': ['B', 'G#4 F##4 G#4 D#5 F##4 F#4 E4 D#4', 'treble'],
  'Eb minor, passing notes': ['Gb', 'Eb5 D5 Db5 Cb5 Bb4 Bbb4 Ab4 Bb4', 'treble'],
} as const;
export const staff = (note: string, name: string, clef: Clef = 'treble', signature = true, layout: 'normal' | 'turn' = 'normal', next?: string) =>
  renderStaff(parsePitch(note), clef, key(name), false, signature, undefined, next ? { pitch: parsePitch(next), clef } : undefined, layout);
export const queue = (names: string, name: string, clef: Clef = 'treble', signature = true) => renderStaffQueue(pool(names).map(pitch => ({ pitch, clef })), key(name), false, signature);
export const range = (low: string, high: string, name: string, clef: Clef = 'treble', signature = true) => renderRangeStaff(parsePitch(low), parsePitch(high), clef, key(name), false, signature);
export const preview = (note: string, name: string, clef: Clef = 'treble', signature = true) => { const svg = renderPreviewStaff(parsePitch(note), clef, key(name), false, signature); svg.querySelector('.preview-note')!.classList.add('revealed'); return svg; };
/** Tug's own staff in a box of the size that the dialog gives it. */
export function tug(names: string, name: string, clef: Clef, signature: boolean, labels: boolean, width: number, height: number) {
  const score = tugScore(), dialog = document.createElement('div');
  dialog.className = 'chromatic-tug'; dialog.style.cssText = `display:block;position:static;min-height:0;width:${width}px;height:${height}px;padding:0`;
  score.node.style.cssText = `width:${width}px;height:${height}px`;
  dialog.append(score.node); document.body.append(dialog);
  const notes = pool(names);
  score.update({ clef, key: key(name), pool: notes, range: [pitchCode(notes[0]!), pitchCode(notes.at(-1)!)] }, signature, labels, 8);
  return dialog;
}
export function worksheet(names: string, name: string, clef: Clef, options: Partial<NoteOptions> = {}) {
  const pitches = pool(names), box = document.createElement('div');
  box.innerHTML = sheet({ type: 'notes', heading: 'Double sharps and double flats', name: true, date: true, design: 1, answers: options.answers ?? true, instructions: 'Write the letter name of each note.' },
    notes({ clef, key: key(name), pool: pitches }, pitches, { continuous: true, answers: true, signature: true, format: 'letters', ...options }));
  return box.querySelector('svg')!;
}
export { download };
/** The app's text font draws both signs itself. Another font would give another width. */
export async function labelFont() {
  await Promise.all(['Nunito', 'Nunito Sans'].map(family => document.fonts.load(`20px "${family}"`, 'F𝄪𝄫')));
  const context = document.createElement('canvas').getContext('2d')!;
  return ['Nunito', 'Nunito Sans'].flatMap(family => ['𝄪', '𝄫'].map(sign => { context.font = `100px "${family}"`; return Math.round(context.measureText(sign).width); }));
}
