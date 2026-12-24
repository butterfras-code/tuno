import { clefForPitch, type PresetSource } from '../domain/presets.ts';
import { printedAccidentals, spokenSign } from '../../../music/accidentals.ts';
import type { WrittenNote } from '../../../music/score.ts';
import { ledgerPositions, positionDescription, staffPosition, keyPositions } from '../domain/notation.ts';
import { label, pitchLabel, signatureOrder, spoken, spokenPitch, type Alteration, type SpelledPitch, type Spelling } from '../../../music/spelling.ts';
import type { Clef } from '../domain/notation.ts';
/** What a staff can draw. Wider than the app's `WrittenPitch`: drawing a double accidental does not let anyone choose, save or send one. */
export type StaffPitch = SpelledPitch;
export interface StaffKey { readonly tonic: Spelling; readonly fifths: number }
/** The notes and clefs of a range, for drawing only. Every `Preset` is one. */
export type StaffRange = Pick<PresetSource, 'clef' | 'availableClefs' | 'keyless'> & { readonly key: StaffKey; readonly pool: readonly StaffPitch[] };
export interface SignatureSign { readonly value: Alteration; readonly name: string; readonly position: number; readonly x: number }
/** The signs after a clef, and the room they take. Every letter keeps its usual line or space in every key.
 * `x` starts at 0 and `step` is the distance between signs. A double flat reaches further left, so it gets more room. */
export function printedSignature(key: StaffKey, clef: Clef, shown = true, step = 19): { readonly signs: readonly SignatureSign[]; readonly width: number } {
  const places = keyPositions[clef][key.fifths > 0 ? 'sharp' : 'flat'], order = signatureOrder(Math.sign(key.fifths) * 7).map(({ letter }) => letter);
  let width = 0;
  const signs = (shown ? signatureOrder(key.fifths) : []).map(sign => {
    const x = width + (sign.accidental === -2 ? signRoom(-2) : 0);
    width = x + step;
    return { value: sign.accidental, name: label(sign), position: places[order.indexOf(sign.letter)]!, x };
  });
  return { signs, width };
}
const ns = 'http://www.w3.org/2000/svg';
export const staffY = (position: number) => 140 - position * 10;
export function staffGeometry(pitch: StaffPitch, clef: Clef) {
  const position = staffPosition(pitch, clef);
  return { position, noteY: staffY(position), ledgers: ledgerPositions(position).map(p => ({ position: p, y: staffY(p), x1: 207, x2: 253 })) };
}
function svgNode<T extends keyof SVGElementTagNameMap>(tag: T, attrs: Record<string, string | number>) {
  const node = document.createElementNS(ns, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}
// Original project-owned vector clefs. No system music font or remote glyph dependency.
const treble = 'M 66 156 C 87 159 87 132 76 105 L 62 64 C 53 35 72 19 76 38 C 81 58 45 82 43 104 C 39 130 79 142 88 116 C 96 93 59 82 55 105 C 52 116 64 123 73 118 M 66 156 C 52 154 54 143 61 143';
const bass = 'M 45 83 C 43 59 76 58 77 80 C 79 99 59 115 44 121 M 45 82 C 57 85 58 70 48 70 C 40 70 39 79 45 82';
/** Every note on one staff is its own question, so it repeats its own sign. */
const promptSigns = (pitches: readonly StaffPitch[], key: StaffKey, signature: boolean) => printedAccidentals(pitches, signature ? key.fifths : 0, 'prompts');
function keyDescription(clef: Clef, key: StaffKey, keyless: boolean, showKeySignature: boolean) {
  return `${clef} clef, ${keyless ? 'no key signature' : `${spoken(key.tonic)} major${showKeySignature ? '' : ', accidentals on notes'}`}`;
}
/** Says what is printed, and never the note's name: that would give away the answer. */
function staffAriaLabel(pitch: StaffPitch, clef: Clef, key: StaffKey, keyless: boolean, showKeySignature: boolean, value?: Pick<WrittenNote, 'type' | 'dots'>, sign = promptSigns([pitch], key, showKeySignature && !keyless)[0]) {
  const base = `${keyDescription(clef, key, keyless, showKeySignature)}, ${positionDescription(staffGeometry(pitch, clef).position)}${sign === undefined ? '' : `, ${spokenSign(sign)} before the note`}`;
  return value ? `${base}, ${value.dots ? 'dotted ' : ''}${value.type} note` : base;
}
export function clefGlyph(clef: Clef, transform?: string) {
  const glyph = svgNode('g', { 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...(transform ? { transform } : {}) });
  if (clef !== 'alto' && clef !== 'tenor') {
    glyph.append(svgNode('path', { d: clef !== 'bass' ? treble : bass, transform: clef !== 'bass' ? 'translate(0 10)' : 'translate(0 0)' }));
    if (clef === 'treble-8') {
      const octave = svgNode('text',{x:64,y:186,fill:'currentColor',stroke:'none','font-size':24});
      octave.textContent = '8'; glyph.append(octave);
    }
    if (clef === 'bass') for (const y of [70, 90]) glyph.append(svgNode('circle', { cx: 88, cy: y, r: 3, fill: 'currentColor', stroke: 'none' }));
  } else {
    const center = staffY(clef === 'alto' ? 4 : 6);
    glyph.append(svgNode('path', { d: `M 44 ${center - 40} V ${center + 40} M 51 ${center - 40} V ${center + 40}` }));
    glyph.append(svgNode('path', { fill: 'currentColor', stroke: 'none', d: `M 57 ${center - 40} H 73 C 103 ${center - 40} 99 ${center - 4} 80 ${center - 4} L 65 ${center} L 80 ${center + 4} C 99 ${center + 4} 103 ${center + 40} 73 ${center + 40} H 57 V ${center + 32} H 72 C 87 ${center + 32} 87 ${center + 12} 72 ${center + 12} H 68 L 57 ${center} L 68 ${center - 12} H 72 C 87 ${center - 12} 87 ${center - 32} 72 ${center - 32} H 57 Z` }));
  }
  return glyph;
}

export function renderStaff(
  pitch: StaffPitch,
  clef: Clef,
  key: StaffKey,
  keyless = false,
  showKeySignature = false,
  value?: Pick<WrittenNote, 'type' | 'dots'>,
  upcoming?: { pitch: StaffPitch; clef: Clef; value?: Pick<WrittenNote, 'type' | 'dots'> },
  layout: 'normal' | 'turn' | { reference: StaffRange; hideLabels?: boolean } = 'normal',
) {
  const signature = showKeySignature && !keyless;
  const sharedUpcoming = upcoming && upcoming.clef === clef ? upcoming : undefined;
  const [sign, nextSign] = promptSigns([pitch, ...(sharedUpcoming ? [sharedUpcoming.pitch] : [])], key, signature);
  const geometry = staffGeometry(pitch, clef);
  const nextGeometry = sharedUpcoming ? staffGeometry(sharedUpcoming.pitch, sharedUpcoming.clef) : undefined;
  const { signs: keySigns, width: keyWidth } = printedSignature(key, clef, signature);
  const chart = typeof layout === 'object' ? referenceLabels(layout.reference, clef, keyWidth) : undefined;
  // Keep the normal target position unless grouped spellings need more room.
  const base = keyWidth + (chart?.extra ?? 0), offset = base + signRoom(sign), nextOffset = offset + signRoom(nextSign);
  // A single shared prompt needs less empty staff after the note. Keep the
  // original clef and signature spacing and room for the accidental/ledger.
  const turn = layout === 'turn' && !sharedUpcoming;
  const width = (sharedUpcoming ? 510 : turn ? 272 : 360) + base;
  // Reserve a clear strip above all printed marks for classroom feedback.
  const top = Math.min(chart?.top ?? (turn ? 14 : 0), geometry.noteY - 30, ...(nextGeometry ? [nextGeometry.noteY - 30] : []));
  const bottom = Math.max(chart?.bottom ?? (turn && clef !== 'treble-8' ? 186 : 200), geometry.noteY + 30, ...(nextGeometry ? [nextGeometry.noteY + 30] : []));
  const svg = svgNode('svg', { viewBox: `0 ${top} ${width} ${bottom - top}`, role: 'img', 'aria-label': staffAriaLabel(pitch, clef, key, keyless, showKeySignature, value), 'data-music': 'staff', class: 'staff' });
  for (let p = 0; p <= 8; p += 2) svg.append(svgNode('line', { x1: 24, x2: width - 24, y1: staffY(p), y2: staffY(p), stroke: 'currentColor', 'stroke-width': 1.5 }));
  svg.append(clefGlyph(clef));
  for (const { value, position, x } of keySigns) svg.append(accidentalGlyph(value, 117 + x, staffY(position), 'key-accidental'));
  const drawPitch = (target: SVGElement, mark: typeof sign, g: ReturnType<typeof staffGeometry>, x: number, noteValue?: Pick<WrittenNote, 'type' | 'dots'>) => {
    if (mark !== undefined) target.append(accidentalGlyph(mark, x - 38, g.noteY, 'note-accidental'));
    for (const ledger of g.ledgers) target.append(svgNode('line', { class: 'ledger', x1: x - 23, x2: x + 23, y1: ledger.y, y2: ledger.y, stroke: 'currentColor', 'stroke-width': 2 }));
    appendNote(target, x, g.noteY, g.position, noteValue);
  };
  const currentX = (sharedUpcoming ? 218 : turn ? 158 : 230) + offset;
  if (value) svg.dataset.value = value.dots ? 'dotted-' + value.type : value.type;
  drawPitch(svg, sign, geometry, currentX, value);
  if (sharedUpcoming && nextGeometry) {
    svg.append(svgNode('line', { class: 'staff-barline', x1: 308 + offset, x2: 308 + offset, y1: staffY(8), y2: staffY(0), 'aria-hidden': 'true' }));
    const nextGroup = svgNode('g', { class: 'upcoming-note', role: 'img', 'aria-label': `Next note, ${staffAriaLabel(sharedUpcoming.pitch, sharedUpcoming.clef, key, keyless, showKeySignature, sharedUpcoming.value, nextSign)}` });
    drawPitch(nextGroup, nextSign, nextGeometry, 398 + nextOffset, sharedUpcoming.value);
    svg.append(nextGroup);
  }
  if (chart) svg.classList.add('practice-staff');
  if (chart && typeof layout === 'object' && !layout.hideLabels) {
    svg.classList.add('doghouse-chart');
    svg.setAttribute('aria-label', `${svg.getAttribute('aria-label')}, practice note ${spokenPitch(pitch)}. Reference: ${chart.description}`);
    svg.append(chart.layer);
  }
  return svg;
}

/** Multi-note horizontal queue staff with a highlighted front target and mixed-clef transitions. */
export function renderStaffQueue(
  entries: readonly { pitch: StaffPitch; clef: Clef }[],
  key: StaffKey,
  keyless = false,
  showKeySignature = false,
  options: { wrongFlash?: boolean; responseClef?: Clef } = {},
) {
  if (!entries.length && !options.responseClef) return svgNode('svg', { viewBox: '0 0 360 200', 'data-music': 'staff', class: 'staff staff-queue', role: 'img', 'aria-label': 'Empty note queue' });
  const signature = showKeySignature && !keyless;
  const first = entries[0];
  const initialClef = first?.clef ?? options.responseClef!;
  const { signs: keySigns, width: offset } = printedSignature(key, initialClef, signature);
  let currentClef = initialClef;
  let cursorX = 196 + offset;
  const signs = promptSigns(entries.map(entry => entry.pitch), key, signature);
  const placed: {
    entry: { pitch: StaffPitch; clef: Clef };
    geometry: ReturnType<typeof staffGeometry>;
    x: number;
    sign: typeof signs[number];
    clefChange?: { clef: Clef; barX: number; clefX: number };
    separatorX?: number;
  }[] = [];

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]!;
    const sign = signs[i];
    let clefChange: { clef: Clef; barX: number; clefX: number } | undefined;
    let separatorX: number | undefined;
    if (i === 1) {
      if (!options.responseClef) separatorX = cursorX + 44;
      cursorX += 92;
    } else if (i > 1) {
      cursorX += 84;
    }
    if (i > 0 && entry.clef !== currentClef) {
      const barX = separatorX ?? (cursorX - 38);
      separatorX = undefined;
      clefChange = { clef: entry.clef, barX, clefX: barX + 12 };
      cursorX = Math.max(cursorX, barX + 106);
      currentClef = entry.clef;
    }
    if (i > 0 && sign !== undefined) cursorX += 10;
    cursorX += signRoom(sign);
    placed.push({ entry, geometry: staffGeometry(entry.pitch, entry.clef), x: cursorX, sign, clefChange, separatorX });
  }

  const width = Math.max(options.responseClef ? 550 + offset : 360, cursorX + 66);
  const firstY = placed[0]?.geometry.noteY ?? 100;
  const top = Math.min(0, firstY - 38, ...placed.map(p => p.geometry.noteY - 30));
  const bottom = Math.max(200, firstY + 38, ...placed.map(p => p.geometry.noteY + 30));
  const activeAria = first && staffAriaLabel(first.pitch, initialClef, key, keyless, showKeySignature);
  const queueAria = options.responseClef ? `Your notes: ${entries.map(e => spokenPitch(e.pitch)).join(', ') || 'none yet'}` : `Active note: ${activeAria}${entries.length > 1 ? `. ${entries.length - 1} upcoming in queue` : ''}`;
  const svg = svgNode('svg', { viewBox: `0 ${top} ${width} ${bottom - top}`, role: 'img', 'aria-label': queueAria, 'data-music': 'staff', class: 'staff staff-queue' });
  if (!options.responseClef) {
    const haloLeft = placed[0]!.x - (placed[0]!.sign !== undefined ? 50 : 32) - signRoom(placed[0]!.sign);
    const haloWidth = (placed[0]!.sign !== undefined ? 82 : 64) + signRoom(placed[0]!.sign);
    svg.append(svgNode('rect', {
      class: 'queue-active-halo',
      x: haloLeft,
      y: firstY - 28,
      width: haloWidth,
      height: 56,
      rx: 14,
      'data-wrong': options.wrongFlash ? 'true' : 'false',
      'aria-hidden': 'true',
    }));
  }
  for (let p = 0; p <= 8; p += 2) svg.append(svgNode('line', { x1: 24, x2: width - 24, y1: staffY(p), y2: staffY(p), stroke: 'currentColor', 'stroke-width': 1.5 }));
  svg.append(clefGlyph(initialClef));
  for (const { value, position, x } of keySigns) svg.append(accidentalGlyph(value, 117 + x, staffY(position), 'key-accidental'));

  placed.forEach((item, index) => {
    if (item.separatorX !== undefined) {
      svg.append(svgNode('line', { class: 'staff-barline', x1: item.separatorX, x2: item.separatorX, y1: staffY(8), y2: staffY(0), 'aria-hidden': 'true' }));
    }
    if (item.clefChange) {
      svg.append(svgNode('line', { class: 'staff-barline queue-clef-barline', x1: item.clefChange.barX, x2: item.clefChange.barX, y1: staffY(8), y2: staffY(0), 'aria-hidden': 'true' }));
      svg.append(clefGlyph(item.clefChange.clef, `translate(${item.clefChange.clefX} 16) scale(0.8) translate(-43 -10)`));
    }
    const group = svgNode('g', {
      class: options.responseClef ? 'queue-note' : index === 0 ? 'queue-note queue-note--active' : 'queue-note queue-note--upcoming',
      'data-index': index,
      'data-pitch': pitchLabel(item.entry.pitch),
      ...(!options.responseClef && index > 0 ? { style: `opacity: ${Math.max(0.68, 0.85 - (index - 1) * 0.05).toFixed(2)}` } : {}),
    });
    if (item.sign !== undefined) group.append(accidentalGlyph(item.sign, item.x - 38, item.geometry.noteY, 'note-accidental'));
    for (const ledger of item.geometry.ledgers) group.append(svgNode('line', { class: 'ledger', x1: item.x - 23, x2: item.x + 23, y1: ledger.y, y2: ledger.y, stroke: 'currentColor', 'stroke-width': 2 }));
    appendNote(group, item.x, item.geometry.noteY, item.geometry.position);
    svg.append(group);
  });
  return svg;
}

export function appendNote(svg: SVGElement, x: number, y: number, position: number, value?: Pick<WrittenNote,'type' | 'dots'>) {
  const stem = value && value.type !== 'whole';
  const down = position >= 4;
  if (stem) {
    const stemX = x + (down ? -13 : 13);
    svg.append(svgNode('line', { class: 'note-stem', x1:stemX,x2:stemX,y1:y,y2:y+(down ? 56 : -56),stroke:'currentColor','stroke-width':2.5}));
  }
  if (value?.dots) svg.append(svgNode('circle',{ class: 'note-dot', cx:x+24,cy:y-(position % 2 === 0 ? 10 : 0),r:3.5,fill:'currentColor'}));
  svg.append(svgNode('path', { class: 'notehead', fill: 'currentColor', 'fill-rule': 'evenodd', d: stem ? 'M -14 0 a 14 9 0 1 0 28 0 a 14 9 0 1 0 -28 0' + (value.type === 'half' ? ' M -10 0 a 10 5 0 1 0 20 0 a 10 5 0 1 0 -20 0' : '') : 'M -17 0 a 17 10 0 1 0 34 0 a 17 10 0 1 0 -34 0 M -7 0 a 7 8 0 1 0 14 0 a 7 8 0 1 0 -14 0', transform: `translate(${x} ${y}) rotate(-15)` }));
}

export function durationIcon(value: Pick<WrittenNote,'type' | 'dots'>) {
  const svg = svgNode('svg',{viewBox:'0 0 52 72',width:16,height:22,'aria-hidden':'true',class:'auto-duration-icon'});
  appendNote(svg,18,value.type === 'whole' ? 52 : 58,1,value);
  return svg;
}

/** Two inclusive range endpoints on one staff, with aligned labels below. */
export function renderRangeStaff(low: StaffPitch, high: StaffPitch, clef: Clef, key: StaffKey, keyless = false, showKeySignature = false) {
  const signature = showKeySignature && !keyless;
  const svg = renderStaff(low,clef,key,keyless,showKeySignature);
  const offset = printedSignature(key,clef,signature).width;
  const signs = promptSigns([low,high],key,signature), lowRoom = signRoom(signs[0]), highRoom = signRoom(signs[1]);
  svg.classList.replace('staff','range-preset-staff');
  svg.setAttribute('aria-label',`${keyDescription(clef,key,keyless,showKeySignature)}, ${clef === 'treble-8' ? 'sounding ' : ''}${spokenPitch(low)} to ${spokenPitch(high)}`);
  const ys = [staffGeometry(low,clef).noteY,staffGeometry(high,clef).noteY];
  const top = Math.min(0,...ys.map(y => y-30)), bottom = Math.max(190,...ys.map(y => y+30));
  const width = 360+offset+lowRoom+highRoom;
  svg.setAttribute('viewBox',`0 ${top} ${width} ${bottom-top+45}`);
  svg.querySelectorAll(':scope > line:not(.ledger)').forEach(line => line.setAttribute('x2',String(width-24)));
  const upper = renderStaff(high,clef,key,keyless,showKeySignature);
  const reminder = signs[1];
  if (reminder !== undefined && !upper.querySelector('.note-accidental')) upper.append(accidentalGlyph(reminder,192+offset+highRoom,ys[1]!,'note-accidental'));
  for (const [source,shift,pitch,room] of [[svg,-60,low,lowRoom],[upper,60+lowRoom,high,highRoom]] as const) {
    const note = svgNode('g',{transform:`translate(${shift} 0)`});
    source.querySelectorAll('.notehead, .ledger, .note-accidental').forEach(node => note.append(node));
    const label = svgNode('text',{x:230+offset+room,y:bottom+24,'text-anchor':'middle',fill:'currentColor',class:'range-preset-note-label'});
    label.textContent = pitchLabel(pitch); note.append(label); svg.append(note);
  }
  return svg;
}

// Original vector accidental glyphs centered on their staff position.
const accidentalPaths: Readonly<Record<number, string>> = {
  [-2]: 'M -19 -22 V 12 C 1 3 -5 -11 -19 -2 M -5 -22 V 12 C 15 3 9 -11 -5 -2',
  [-1]: 'M -5 -22 V 12 C 15 3 9 -11 -5 -2',
  0: 'M -5 -19 V 9 L 5 5 V -9 L -5 -5 M 5 5 V 19',
  1: 'M -4 -17 V 18 M 4 -20 V 15 M -9 -5 L 9 -10 M -9 6 L 9 1',
  // One staff space tall. The stroke fills the four square tips.
  2: 'M -7 -7 L 7 7 M -7 7 L 7 -7 M -8.6 -8.6 h 2 v 2 h -2 Z M 6.6 -8.6 h 2 v 2 h -2 Z M -8.6 6.6 h 2 v 2 h -2 Z M 6.6 6.6 h 2 v 2 h -2 Z',
};
/** Extra room before a note with a double sign. Two flats reach 14 units further left than one. A double sharp often
 * follows a signature of sharps, where a single sharp is never printed, so it needs 4. The clear space stays as it was. */
export function signRoom(value: number | undefined) { return value === -2 ? 14 : value === 2 ? 4 : 0; }
/** A sign without a drawing is refused. It must never appear as a different sign. */
export function accidentalGlyph(value: number, x: number, y: number, kind: string) {
  const path = accidentalPaths[value];
  if (!path) throw new Error(`No drawing for this accidental: ${value}.`);
  return svgNode('path', { class: kind, d: path, transform: `translate(${x} ${y})`, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.5 });
}

/** Instructional version of the exercise staff, with one centered pitch and its label. */
export function renderPreviewStaff(pitch: StaffPitch, clef: Clef, key: StaffKey, keyless = false, showKeySignature = false) {
  const svg = renderStaff(pitch,clef,key,keyless,showKeySignature);
  svg.classList.replace('staff','preview-staff');
  svg.setAttribute('aria-label',`${spoken(pitch)}: ${staffAriaLabel(pitch,clef,key,keyless,showKeySignature)}`);
  const signature = showKeySignature && !keyless;
  // The note stays in the middle, above its name.
  const width = 460+printedSignature(key,clef,signature).width*2+signRoom(promptSigns([pitch],key,signature)[0])*2;
  const y = staffGeometry(pitch,clef).noteY;
  const top = Math.min(0,y-60), bottom = Math.max(200,y+55);
  svg.setAttribute('viewBox',`0 ${top} ${width} ${bottom-top+55}`);
  svg.querySelectorAll(':scope > line:not(.ledger)').forEach(line=>line.setAttribute('x2',String(width-24)));
  const note = svgNode('g',{class:'preview-note','data-label':label(pitch)});
  svg.querySelectorAll('.notehead, .ledger, .note-accidental').forEach(n=>note.append(n));
  const name = svgNode('text',{x:width/2,y:bottom+12,'text-anchor':'middle',class:'preview-note-label'});
  name.textContent = label(pitch);
  const progress = svgNode('text',{x:width/2,y:bottom+34,'text-anchor':'middle',class:'preview-note-status'});
  note.append(name,progress); svg.append(note);
  return svg;
}

// Separate line and space columns. Only pitches in the active clef belong here.
function referenceLabels(preset: StaffRange, clef: Clef, keyWidth: number) {
  const rows = new Map<number, Set<string>>(), spokenRows = new Map<number, Set<string>>();
  for (const pitch of preset.pool) {
    if (clefForPitch(preset, pitch) !== clef) continue;
    const position = staffPosition(pitch, clef);
    if (!rows.has(position)) { rows.set(position, new Set()); spokenRows.set(position, new Set()); }
    rows.get(position)!.add(label(pitch)); spokenRows.get(position)!.add(spoken(pitch));
  }
  const layer = svgNode('g', {class:'practice-labels', 'aria-hidden':'true'});
  const widths = [0, 0];
  const column = (position: number) => Math.abs(position % 2);
  for (const [position, names] of rows) {
    const col = column(position);
    const length = Array.from([...names].join('/')).length; // 𝄪 and 𝄫 count once.
    widths[col] = Math.max(widths[col]!, length === 1 ? 24 : 12 * length + 8);
  }
  const start = 110 + keyWidth;
  const gap = 6;
  const width = widths[0]! + gap + widths[1]!;
  for (const ledger of new Set([...rows.keys()].flatMap(ledgerPositions))) {
    layer.append(svgNode('line', {x1:start - 3, x2:start + width + 3, y1:staffY(ledger), y2:staffY(ledger), stroke:'currentColor'}));
  }
  for (const [position, names] of rows) {
    const col = column(position);
    const x = start + (col ? widths[0]! + gap : 0) + widths[col]! / 2;
    const text = svgNode('text', { x, y:staffY(position), dy:'.34em', 'text-anchor':'middle',
      class:'doghouse-pitch-label', fill:'currentColor', 'font-size':18, 'font-weight':700 });
    text.textContent = [...names].join('/');
    layer.append(text);
  }
  const ys = [...rows.keys()].map(staffY);
  return {
    layer, extra: Math.max(0, width - 50),
    top: Math.min(-12, ...ys.map(y => y - 74)),
    bottom: Math.max(200, ...ys.map(y => y + 30)),
    description: [...spokenRows.values()].map(names => [...names].join(' or ')).join(', '),
  };
}
