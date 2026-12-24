import { clefForPitch, type Preset } from '../domain/presets.ts';
import type { WrittenNote } from '../../../music/score.ts';
import { parsePitch, ledgerPositions, positionDescription, staffPosition, keyAccidental, keyPositions, spelling, pitchLabel } from '../domain/notation.ts';
import type { Clef, KeySignature, WrittenPitch } from '../domain/notation.ts';
const ns = 'http://www.w3.org/2000/svg';
// Engraving only. The enharmonic sharp signature is twelve fifths above
// the stored flat key. Its first one to three signs are double sharps.
export function staffKey(preset: Preset): KeySignature {
  if (!preset.collection?.linked) return preset.key;
  const tonic = parsePitch(preset.range[0]);
  return tonic.letter === preset.key.tonic.letter ? preset.key : { tonic, fifths: preset.key.fifths + 12, mode: 'major' };
}
export function signatureAccidental(letter: WrittenPitch['letter'], key: KeySignature) {
  if (key.fifths > 7 && 'FCGDAEB'.indexOf(letter) < key.fifths - 7) return 2;
  return keyAccidental(letter, key);
}
export function signatureMarks(clef: Clef, key: KeySignature) {
  const sharp = key.fifths > 0;
  const positions = keyPositions[clef][sharp ? 'sharp' : 'flat'];
  return positions.slice(0, Math.abs(key.fifths)).map((pos, i) => ({
    pos, value: sharp ? (i < key.fifths - 7 ? 2 : 1) : -1,
    letter: (sharp ? 'FCGDAEB' : 'BEADGCF')[i]!,
  }));
}
export const staffY = (position: number) => 140 - position * 10;
export function staffGeometry(pitch: WrittenPitch, clef: Clef) {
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
function staffAriaLabel(pitch: WrittenPitch, clef: Clef, key: KeySignature, keyless: boolean, showKeySignature: boolean, value?: Pick<WrittenNote, 'type' | 'dots'>) {
  const base = `${clef} clef, ${keyless ? 'no key signature' : `${spelling(key.tonic)} major${showKeySignature ? '' : ', accidentals on notes'}`}, ${positionDescription(staffGeometry(pitch, clef).position)}`;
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
  pitch: WrittenPitch,
  clef: Clef,
  key: KeySignature,
  keyless = false,
  showKeySignature = false,
  value?: Pick<WrittenNote, 'type' | 'dots'>,
  upcoming?: { pitch: WrittenPitch; clef: Clef; value?: Pick<WrittenNote, 'type' | 'dots'> },
  layout: 'normal' | 'turn' | { reference: Preset; hideLabels?: boolean } = 'normal',
) {
  const signature = showKeySignature && !keyless;
  const sharedUpcoming = upcoming && upcoming.clef === clef ? upcoming : undefined;
  const geometry = staffGeometry(pitch, clef);
  const nextGeometry = sharedUpcoming ? staffGeometry(sharedUpcoming.pitch, sharedUpcoming.clef) : undefined;
  const keyWidth = signature ? Math.min(7, Math.abs(key.fifths)) * 19 : 0;
  const chart = typeof layout === 'object' ? referenceLabels(layout.reference, clef, keyWidth) : undefined;
  // Keep the normal target position unless grouped spellings need more room.
  const offset = keyWidth + (chart?.extra ?? 0);
  // A single shared prompt needs less empty staff after the note. Keep the
  // original clef and signature spacing and room for the accidental/ledger.
  const turn = layout === 'turn' && !sharedUpcoming;
  const width = (sharedUpcoming ? 510 : turn ? 272 : 360) + offset;
  // Reserve a clear strip above all printed marks for classroom feedback.
  const top = Math.min(chart?.top ?? (turn ? 14 : 0), geometry.noteY - 30, ...(nextGeometry ? [nextGeometry.noteY - 30] : []));
  const bottom = Math.max(chart?.bottom ?? (turn && clef !== 'treble-8' ? 186 : 200), geometry.noteY + 30, ...(nextGeometry ? [nextGeometry.noteY + 30] : []));
  const svg = svgNode('svg', { viewBox: `0 ${top} ${width} ${bottom - top}`, role: 'img', 'aria-label': staffAriaLabel(pitch, clef, key, keyless, showKeySignature, value), 'data-music': 'staff', class: 'staff' });
  for (let p = 0; p <= 8; p += 2) svg.append(svgNode('line', { x1: 24, x2: width - 24, y1: staffY(p), y2: staffY(p), stroke: 'currentColor', 'stroke-width': 1.5 }));
  svg.append(clefGlyph(clef));
  if (signature) signatureMarks(clef, key).forEach(({ pos, value }, i) =>
    svg.append(accidentalGlyph(value, 117 + i * 19, staffY(pos), 'key-accidental')));
  const drawPitch = (target: SVGElement, p: WrittenPitch, g: ReturnType<typeof staffGeometry>, x: number, noteValue?: Pick<WrittenNote, 'type' | 'dots'>) => {
    if (p.accidental !== (signature ? signatureAccidental(p.letter, key) : 0)) target.append(accidentalGlyph(p.accidental, x - 38, g.noteY, 'note-accidental'));
    for (const ledger of g.ledgers) target.append(svgNode('line', { class: 'ledger', x1: x - 23, x2: x + 23, y1: ledger.y, y2: ledger.y, stroke: 'currentColor', 'stroke-width': 2 }));
    appendNote(target, x, g.noteY, g.position, noteValue);
  };
  const currentX = (sharedUpcoming ? 218 : turn ? 158 : 230) + offset;
  if (value) svg.dataset.value = value.dots ? 'dotted-' + value.type : value.type;
  drawPitch(svg, pitch, geometry, currentX, value);
  if (sharedUpcoming && nextGeometry) {
    svg.append(svgNode('line', { class: 'staff-barline', x1: 308 + offset, x2: 308 + offset, y1: staffY(8), y2: staffY(0), 'aria-hidden': 'true' }));
    const nextGroup = svgNode('g', { class: 'upcoming-note', role: 'img', 'aria-label': `Next note, ${staffAriaLabel(sharedUpcoming.pitch, sharedUpcoming.clef, key, keyless, showKeySignature, sharedUpcoming.value)}` });
    drawPitch(nextGroup, sharedUpcoming.pitch, nextGeometry, 398 + offset, sharedUpcoming.value);
    svg.append(nextGroup);
  }
  if (chart) svg.classList.add('practice-staff');
  if (chart && typeof layout === 'object' && !layout.hideLabels) {
    svg.classList.add('doghouse-chart');
    svg.setAttribute('aria-label', `${svg.getAttribute('aria-label')}, practice note ${pitchLabel(pitch)}. Reference: ${chart.description}`);
    svg.append(chart.layer);
  }
  return svg;
}

/** Multi-note horizontal queue staff with a highlighted front target and mixed-clef transitions. */
export function renderStaffQueue(
  entries: readonly { pitch: WrittenPitch; clef: Clef }[],
  key: KeySignature,
  keyless = false,
  showKeySignature = false,
  options: { wrongFlash?: boolean; responseClef?: Clef } = {},
) {
  if (!entries.length && !options.responseClef) return svgNode('svg', { viewBox: '0 0 360 200', 'data-music': 'staff', class: 'staff staff-queue', role: 'img', 'aria-label': 'Empty note queue' });
  const signature = showKeySignature && !keyless;
  const sigCount = signature ? Math.min(7, Math.abs(key.fifths)) : 0;
  const offset = sigCount * 19;
  const first = entries[0];
  const initialClef = first?.clef ?? options.responseClef!;
  let currentClef = initialClef;
  let cursorX = 196 + offset;
  const placed: {
    entry: { pitch: WrittenPitch; clef: Clef };
    geometry: ReturnType<typeof staffGeometry>;
    x: number;
    hasAccidental: boolean;
    clefChange?: { clef: Clef; barX: number; clefX: number };
    separatorX?: number;
  }[] = [];

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]!;
    const hasAccidental = entry.pitch.accidental !== (signature ? signatureAccidental(entry.pitch.letter, key) : 0);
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
    if (i > 0 && hasAccidental) cursorX += 10;
    placed.push({ entry, geometry: staffGeometry(entry.pitch, entry.clef), x: cursorX, hasAccidental, clefChange, separatorX });
  }

  const width = Math.max(options.responseClef ? 550 + offset : 360, cursorX + 66);
  const firstY = placed[0]?.geometry.noteY ?? 100;
  const top = Math.min(0, firstY - 38, ...placed.map(p => p.geometry.noteY - 30));
  const bottom = Math.max(200, firstY + 38, ...placed.map(p => p.geometry.noteY + 30));
  const activeAria = first && staffAriaLabel(first.pitch, initialClef, key, keyless, showKeySignature);
  const queueAria = options.responseClef ? `Your notes: ${entries.map(e => pitchLabel(e.pitch)).join(', ') || 'none yet'}` : `Active note: ${activeAria}${entries.length > 1 ? `. ${entries.length - 1} upcoming in queue` : ''}`;
  const svg = svgNode('svg', { viewBox: `0 ${top} ${width} ${bottom - top}`, role: 'img', 'aria-label': queueAria, 'data-music': 'staff', class: 'staff staff-queue' });
  if (!options.responseClef) {
    const haloLeft = placed[0]!.x - (placed[0]!.hasAccidental ? 50 : 32);
    const haloWidth = placed[0]!.hasAccidental ? 82 : 64;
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
  if (signature) signatureMarks(initialClef, key).forEach(({ pos, value }, i) =>
    svg.append(accidentalGlyph(value, 117 + i * 19, staffY(pos), 'key-accidental')));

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
    if (item.hasAccidental) group.append(accidentalGlyph(item.entry.pitch.accidental, item.x - 38, item.geometry.noteY, 'note-accidental'));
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
export function renderRangeStaff(low: WrittenPitch, high: WrittenPitch, clef: Clef, key: KeySignature, keyless = false, showKeySignature = false) {
  const svg = renderStaff(low,clef,key,keyless,showKeySignature);
  const offset = showKeySignature && !keyless ? Math.min(7,Math.abs(key.fifths))*19 : 0;
  svg.classList.replace('staff','range-preset-staff');
  svg.setAttribute('aria-label',`${clef} clef, ${keyless ? 'no key signature' : `${spelling(key.tonic)} major${showKeySignature ? '' : ', accidentals on notes'}`}, ${clef === 'treble-8' ? 'sounding ' : ''}${pitchLabel(low)} to ${pitchLabel(high)}`);
  const ys = [staffGeometry(low,clef).noteY,staffGeometry(high,clef).noteY];
  const top = Math.min(0,...ys.map(y => y-30)), bottom = Math.max(190,...ys.map(y => y+30));
  svg.setAttribute('viewBox',`0 ${top} ${360+offset} ${bottom-top+45}`);
  const upper = renderStaff(high,clef,key,keyless,showKeySignature);
  for (const [source,shift,pitch] of [[svg,-60,low],[upper,60,high]] as const) {
    const note = svgNode('g',{transform:`translate(${shift} 0)`});
    source.querySelectorAll('.notehead, .ledger, .note-accidental').forEach(node => note.append(node));
    const label = svgNode('text',{x:230+offset,y:bottom+24,'text-anchor':'middle',fill:'currentColor',class:'range-preset-note-label'});
    label.textContent = pitchLabel(pitch); note.append(label); svg.append(note);
  }
  return svg;
}

// Original vector accidental glyphs centered on their staff position.
export function accidentalGlyph(value: number, x: number, y: number, kind: string) {
  // Only extended signatures use this mark. Written notes still use the shared single-accidental contract.
  if (kind === 'key-accidental' && value === 2) return svgNode('path', {
    class: kind, transform: `translate(${x} ${y})`, fill: 'currentColor',
    d: 'M-8 -8H-3V-5L0 -2L3 -5V-8H8V-3H5L2 0L5 3H8V8H3V5L0 2L-3 5V8H-8V3H-5L-2 0L-5 -3H-8Z',
  });
  const paths = value === 1 ? 'M -4 -17 V 18 M 4 -20 V 15 M -9 -5 L 9 -10 M -9 6 L 9 1' : value === -1 ? 'M -5 -22 V 12 C 15 3 9 -11 -5 -2' : 'M -5 -19 V 9 L 5 5 V -9 L -5 -5 M 5 5 V 19';
  return svgNode('path', { class: kind, d: paths, transform: `translate(${x} ${y})`, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.5 });
}

/** Instructional version of the exercise staff, with one centered pitch and its label. */
export function renderPreviewStaff(pitch: WrittenPitch, clef: Clef, key: KeySignature, keyless = false, showKeySignature = false) {
  const svg = renderStaff(pitch,clef,key,keyless,showKeySignature);
  svg.classList.replace('staff','preview-staff');
  svg.setAttribute('aria-label',`${clef} clef, ${keyless ? 'no key signature' : `${spelling(key.tonic)} major${showKeySignature ? '' : ', accidentals on notes'}`}, note introduction`);
  const width = 460+(showKeySignature && !keyless ? Math.min(7,Math.abs(key.fifths))*38 : 0);
  const y = staffGeometry(pitch,clef).noteY;
  const top = Math.min(0,y-60), bottom = Math.max(200,y+55);
  svg.setAttribute('viewBox',`0 ${top} ${width} ${bottom-top+55}`);
  svg.querySelectorAll(':scope > line:not(.ledger)').forEach(line=>line.setAttribute('x2',String(width-24)));
  const note = svgNode('g',{class:'preview-note','data-label':spelling(pitch)});
  svg.querySelectorAll('.notehead, .ledger, .note-accidental').forEach(n=>note.append(n));
  const label = svgNode('text',{x:width/2,y:bottom+12,'text-anchor':'middle',class:'preview-note-label'});
  label.textContent = spelling(pitch);
  const progress = svgNode('text',{x:width/2,y:bottom+34,'text-anchor':'middle',class:'preview-note-status'});
  note.append(label,progress); svg.append(note);
  return svg;
}

// Separate line and space columns. Only pitches in the active clef belong here.
function referenceLabels(preset: Preset, clef: Clef, keyWidth: number) {
  const rows = new Map<number, Set<string>>();
  for (const pitch of preset.pool) {
    if (clefForPitch(preset, pitch) !== clef) continue;
    const position = staffPosition(pitch, clef);
    if (!rows.has(position)) rows.set(position, new Set());
    rows.get(position)!.add(spelling(pitch));
  }
  const layer = svgNode('g', {class:'practice-labels', 'aria-hidden':'true'});
  const widths = [0, 0];
  const column = (position: number) => Math.abs(position % 2);
  for (const [position, names] of rows) {
    const col = column(position);
    const length = [...names].join('/').length;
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
    const label = svgNode('text', { x, y:staffY(position), dy:'.34em', 'text-anchor':'middle',
      class:'doghouse-pitch-label', fill:'currentColor', 'font-size':18, 'font-weight':700 });
    label.textContent = [...names].join('/');
    layer.append(label);
  }
  const ys = [...rows.keys()].map(staffY);
  return {
    layer, extra: Math.max(0, width - 50),
    top: Math.min(-12, ...ys.map(y => y - 74)),
    bottom: Math.max(200, ...ys.map(y => y + 30)),
    description: [...rows.values()].map(names => [...names].join(' or ')).join(', '),
  };
}
