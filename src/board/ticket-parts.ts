import type { Collection } from '../apps/tunotes/domain/collection.ts';
import {
  chromatic,
  diatonic,
  keyAccidental,
  keyNames,
  keySignature,
  letters,
  parsePitch,
  parseSpelledPitch,
  pitchLabel,
  type Clef,
  type Letter,
  type SpelledPitch,
} from '../apps/tunotes/domain/notation.ts';
import { instruments, normalizePreset, vocalRanges, type Preset } from '../apps/tunotes/domain/presets.ts';
import { code, conventionalTonic, label, parseSpelling, pitchCode, transpose, type Spelling } from '../music/spelling.ts';
import { concertPart, registers, shiftOctaves, worksheetInstruments } from '../worksheets/ensemble.ts';

// Entry Ticket sets one range for the first part and writes it for the others, as the worksheet generator does.

/** What a board keeps for one part: written pitches and the written key. `collection` is there only when Chromatic Tug
 * added or left out single notes, because older builds refuse it. It is the saved format of tuNotes, version 1. */
export type TicketPart = { id: string; range: [string, string]; key: string; collection?: Collection };
type Level = { readonly name?: string; readonly range: readonly [string, string]; readonly key: string | null };
export type Part = {
  readonly id: string;
  readonly name: string;
  readonly clef: Clef;
  readonly transpose: Parameters<typeof concertPart>[2]['transpose'];
  readonly ranges: { readonly start: Level; readonly levels: readonly Level[]; readonly full: readonly [string, string] };
};
const voices: Part[] = vocalRanges.map((voice) => ({
  id: voice.name.toLowerCase(),
  name: voice.name,
  clef: voice.clef,
  // Voices sound as written. The tenor clef already carries its octave.
  transpose: 0,
  ranges: { start: { range: voice.ranges[0], key: null }, levels: [], full: voice.ranges[2] },
}));
export const allParts: readonly Part[] = [...(worksheetInstruments as readonly Part[]), ...voices];
export const findPart = (id: string) => allParts.find((part) => part.id === id);
/** What students tap first. Singers have a part, and a room with both needs a word for everyone. */
export function partWord(ids: readonly string[]) {
  const singers = ids.filter((id) => voices.some((voice) => voice.id === id)).length;
  return !singers ? 'instrument' : singers === ids.length ? 'voice part' : 'part';
}
const flute = instruments.find((i) => i.id === 'flute') as Part;

/** The notes a student in this part can be asked. */
export function ticketPreset({ id, range, key, collection }: TicketPart): Preset {
  const part = findPart(id)!;
  return normalizePreset({
    id: 'ticket-' + id,
    name: part.name,
    clef: part.clef,
    range,
    content: 'lines-and-spaces',
    key: keySignature(key),
    ...(collection ? { collection } : { exactRange: true }),
  });
}
const names = (part: TicketPart) => ticketPreset(part).pool.map(pitchLabel).join(' ');
export const samePart = (a: TicketPart, b: TicketPart) => a.id === b.id && a.key === b.key && names(a) === names(b);
/** The three fields every build reads, whenever they give the same notes. */
function shortest(part: TicketPart): TicketPart {
  const { pool } = ticketPreset(part);
  const plain: TicketPart = { id: part.id, range: [pitchCode(pool[0]!), pitchCode(pool.at(-1)!)], key: part.key };
  return samePart(plain, part) ? plain : part;
}
/** What Chromatic Tug made of a part. */
export function partFrom(id: string, { range, key, collection }: Preset): TicketPart {
  return shortest({ id, range: [...range], key: code(key.tonic), ...(collection ? { collection } : {}) });
}
/** Why a ticket cannot ask these notes, or nothing. */
export function outside(id: string, { pool }: Preset) {
  const part = findPart(id)!;
  if (inside(pool, part)) return '';
  return 'This part reads ' + part.ranges.full.map((pitch) => pitchLabel(parsePitch(pitch))).join('–') + '. Move or shorten the range.';
}
/** The lowest and highest note a student can be asked. */
export function ends(part: TicketPart) {
  const { pool } = ticketPreset(part);
  return [pool[0]!, pool.at(-1)!] as const;
}
/** What the key and range give a letter before any single note is changed. */
const usual = ({ range, key }: TicketPart, letter: Letter) => {
  const first = parsePitch(range[0]);
  return letter === first.letter ? first.accidental : keyAccidental(letter, keySignature(key));
};
/** Single notes the teacher added or left out, by name. */
export function changes(part: TicketPart) {
  if (!part.collection) return { added: [], left: [] };
  const added = new Map<string, SpelledPitch>();
  for (const pitch of ticketPreset(part).pool) if (pitch.accidental !== usual(part, pitch.letter)) added.set(label(pitch), pitch);
  const [low, high] = part.range.map((pitch) => diatonic(parseSpelledPitch(pitch))) as [number, number];
  const left = part.collection.exclude.map(parseSpelling).filter(({ letter, accidental }) => {
    const up = (diatonic({ letter, accidental, octave: 0 }) - low) % 7;
    return accidental === usual(part, letter) && low + ((up + 7) % 7) <= high;
  });
  return { added: [...added.values()], left };
}
export function validTicketPart(raw: unknown): raw is TicketPart {
  const part = raw as TicketPart;
  if (
    !part ||
    typeof part !== 'object' ||
    !['id,key,range', 'collection,id,key,range'].includes(Object.keys(part).sort().join()) ||
    typeof part.id !== 'string' ||
    !(keyNames as readonly unknown[]).includes(part.key) ||
    !Array.isArray(part.range) ||
    part.range.length !== 2 ||
    !part.range.every((pitch) => typeof pitch === 'string')
  )
    return false;
  const known = findPart(part.id);
  if (!known) return false;
  try {
    return ('collection' in part ? !!part.collection : true) && inside(ticketPreset(part).pool, known);
  } catch {
    return false;
  }
}
const sound = (pitch: string) => chromatic(parsePitch(pitch));
const inside = (pool: readonly SpelledPitch[], { ranges: { full } }: Part) =>
  pool.every((pitch) => chromatic(pitch) >= sound(full[0]) && chromatic(pitch) <= sound(full[1]));

export const concertKeys = ['Bb', 'Eb', 'F', 'Ab', 'C', 'G', 'D', 'A'] as const;
export type ConcertKey = (typeof concertKeys)[number];
/** B♭, as it is printed. */
export const printed = (key: string) => label(parseSpelling(key));

export type Shape = { name: string; low: SpelledPitch; high: SpelledPitch; key: Spelling };
/** The ranges the first part already has in tuNotes. A voice borrows the usual sizes. */
export function shapes(lead: Part): Shape[] {
  const { start, levels } = lead.ranges.levels.length ? lead.ranges : flute.ranges;
  // "Big 5: F" and "Big 5: B♭" are one size once the teacher picks the concert key.
  return [{ ...start, name: 'Big 5' }, ...levels.filter((level) => !level.name?.startsWith('Big 5'))].map((level) => ({
    name: level.name!,
    low: parsePitch(level.range[0]),
    high: parsePitch(level.range[1]),
    key: keySignature(level.key ?? 'C').tonic,
  }));
}
/** Whether a size starts on its key note, so it can be said to go up from it. */
export const fromTonic = ({ low, key }: Shape) => low.letter === key.letter && low.accidental === key.accidental;

export type Option = { shift: number; part: TicketPart; warning: string };
export type Placed = { key: string; options: Option[]; own?: TicketPart };
/** One group range, written for one part. The first option sits best on that instrument.
 * `own` is offered only when no octave fits, and nothing uses it until the teacher says so. */
export function placePart(lead: Part, shape: Shape, concert: string, target: Part): Placed {
  const from = concertPart(
    shiftOctaves([shape.low, shape.high], 4 - shape.low.octave),
    { tonic: shape.key, fifths: 0 },
    lead,
    flute,
  );
  const home = { ...from.key.tonic, octave: 4 },
    tonic = keySignature(concert).tonic,
    goal = { ...tonic, octave: 4 };
  const interval = {
    steps: 'CDEFGAB'.indexOf(goal.letter) - 'CDEFGAB'.indexOf(home.letter),
    semitones: chromatic(goal) - chromatic(home),
  };
  const written = concertPart(
    from.pitches.map((pitch) => transpose(pitch, interval)),
    { tonic, fifths: 0 },
    flute,
    target,
  );
  return fit({ id: target.id, range: ranged(written.pitches), key: code(written.key.tonic) }, target);
}
const ranged = ([low, high]: readonly SpelledPitch[]): [string, string] => [pitchCode(low!), pitchCode(high!)];

/** One part's range written for another, with the same single notes added and left out. */
export function matchPart(from: TicketPart, target: Part): Placed {
  const source = findPart(from.id)!,
    { tonic } = keySignature(from.key),
    moved = concertPart([], { tonic, fifths: 0 }, source, target).key.tonic,
    // Seven sharps for the flute would be nine for a clarinet. The part gets the everyday key instead: E♭, not D♯.
    key = conventionalTonic(moved),
    respell = key === moved ? 0 : key.accidental < moved.accidental ? 1 : -1;
  /** An added note can need a triple sharp or a double one. It gets the plain name of the same sound. */
  function name(pitch: SpelledPitch): SpelledPitch {
    try {
      const [there] = concertPart([pitch], { tonic, fifths: 0 }, source, target).pitches;
      const result = transpose(there!, { steps: respell, semitones: 0 });
      if (Math.abs(result.accidental) < 2) return result;
    } catch {
      // Named by sound below.
    }
    const middle: SpelledPitch = { letter: 'C', accidental: 0, octave: 4 };
    const [there] = concertPart([middle], { tonic, fifths: 0 }, source, target).pitches;
    return plainName(chromatic(pitch) + chromatic(there!) - chromatic(middle), key);
  }
  // Every part starts from the same octave, so the teacher's choice of octave survives a change to the first part's.
  const low = shiftOctaves(from.range.map(parseSpelledPitch), 4 - parsePitch(from.range[0]).octave);
  const part: TicketPart = { id: target.id, range: ranged(low.map(name)), key: code(key) };
  if (!from.collection) return fit(part, target);
  const { added, left } = changes(from),
    exclude = [...new Set(left.map((value) => label(name({ ...value, octave: 4 }))))],
    include = added
      .map(name)
      .filter((pitch) => pitch.accidental !== usual(part, pitch.letter))
      .map(label);
  part.collection = {
    version: 1,
    linked: from.collection.linked,
    include: [...new Set(include)].filter((value) => !exclude.includes(value)),
    exclude,
  };
  return fit(shortest(part), target);
}
/** The everyday name of a sound: natural when there is one, otherwise a sharp or flat as the key has them. */
function plainName(goal: number, key: Spelling): SpelledPitch {
  const flat = key.accidental < 0 || key.letter === 'F';
  for (const accidental of [0, flat ? -1 : 1] as const)
    for (const letter of letters) {
      const octave = (goal - chromatic({ letter, accidental, octave: 0 })) / 12;
      if (Number.isInteger(octave)) return { letter, accidental, octave };
    }
  throw new RangeError('Every sound has a name.');
}

/** The octaves in which a part can read these notes. */
function fit(base: TicketPart, target: Part): Placed {
  const { key } = base;
  const { pool } = ticketPreset(base);
  const at = (shift: number): TicketPart => ({ ...base, range: ranged(shiftOctaves(base.range.map(parseSpelledPitch), shift)) });
  const found = registers(pool, target);
  // Two octaves can suit an instrument about equally. The lower one is usually easier, unless it is at the edge.
  const lower = found.find(
    (o) => o.shift < found[0]!.shift && o.distance <= found[0]!.distance + 2 && !o.warning.startsWith('Near'),
  );
  if (lower) found.unshift(...found.splice(found.indexOf(lower), 1));
  const { start, levels, full } = target.ranges;
  const usual = levels.find((level) => !level.name?.startsWith('Big 5'))?.range ?? start.range;
  const middle = (sound(usual[0]) + sound(usual[1])) / 2;
  const options = found.map(({ shift, warning }) => {
    const pitches = shiftOctaves([pool[0]!, pool.at(-1)!], shift);
    const higher = (chromatic(pitches[0]!) + chromatic(pitches[1]!)) / 2 > middle;
    return {
      shift,
      part: at(shift),
      warning: !warning
        ? ''
        : warning.startsWith('Near')
          ? 'At the edge of their range'
          : higher
            ? 'A bit higher than usual'
            : 'A bit lower than usual',
    };
  });
  if (options.length) return { key, options };
  const signature = keySignature(key);
  const inKey = ticketPreset({ id: target.id, range: [full[0], full[1]], key }).pool.filter(
    (pitch) => pitch.accidental === keyAccidental(pitch.letter, signature),
  );
  return { key, options, own: { id: target.id, range: ranged([inKey[0]!, inKey.at(-1)!]), key } };
}
/** The key everyone hears. */
export function concertKey(part: TicketPart) {
  const { tonic } = keySignature(part.key);
  return code(conventionalTonic(concertPart([], { tonic, fifths: 0 }, findPart(part.id)!, flute).key.tonic));
}

export type Choices = {
  lead: string;
  octaves: Map<string, number>;
  /** Parts that do not match the first one. */
  own: Map<string, TicketPart>;
};
/** The setup that wrote these parts, so that Setup reopens where the teacher left it. The board keeps only the result.
 * The part that most of the others match was the first one. */
export function recallChoices(parts: readonly TicketPart[]): Choices | undefined {
  let best: Choices | undefined;
  for (const lead of parts) {
    const octaves = new Map<string, number>(),
      own = new Map<string, TicketPart>();
    for (const part of parts) {
      if (part === lead) continue;
      const { options } = matchPart(lead, findPart(part.id)!);
      const option = options.find((o) => samePart(o.part, part));
      if (!option) own.set(part.id, part);
      else if (option !== options[0]) octaves.set(part.id, option.shift);
    }
    if (!best || own.size < best.own.size) best = { lead: lead.id, octaves, own };
    if (!own.size) break;
  }
  return best;
}
