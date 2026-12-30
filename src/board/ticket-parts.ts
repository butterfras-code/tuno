import {
  chromatic,
  keyAccidental,
  keyNames,
  keySignature,
  parsePitch,
  type Clef,
  type SpelledPitch,
} from '../apps/tunotes/domain/notation.ts';
import { instruments, normalizePreset, vocalRanges, type Preset } from '../apps/tunotes/domain/presets.ts';
import { code, label, parseSpelling, pitchCode, transpose, type Spelling } from '../music/spelling.ts';
import { concertPart, registers, shiftOctaves, worksheetInstruments } from '../worksheets/ensemble.ts';

// Entry Ticket sets one range for the first part and writes it for the others, as the worksheet generator does.

/** What a board keeps for one part: written pitches and the written key. */
export type TicketPart = { id: string; range: [string, string]; key: string };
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
/** What a student does first. Singers have a part, and a room with both needs a word for everyone. */
export function tapPrompt(ids: readonly string[]) {
  const singers = ids.filter((id) => voices.some((voice) => voice.id === id)).length;
  return 'Tap your ' + (!singers ? 'instrument' : singers === ids.length ? 'voice part' : 'part');
}
const flute = instruments.find((i) => i.id === 'flute') as Part;

/** The notes a student in this part can be asked. */
export function ticketPreset({ id, range, key }: TicketPart): Preset {
  const part = findPart(id)!;
  return normalizePreset({
    id: 'ticket-' + id,
    name: part.name,
    clef: part.clef,
    range,
    content: 'lines-and-spaces',
    key: keySignature(key),
    exactRange: true,
  });
}
export function validTicketPart(raw: unknown): raw is TicketPart {
  const part = raw as TicketPart;
  if (
    !part ||
    typeof part !== 'object' ||
    Object.keys(part).sort().join() !== 'id,key,range' ||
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
    ticketPreset(part);
    return inside(part.range, known);
  } catch {
    return false;
  }
}
const sound = (pitch: string) => chromatic(parsePitch(pitch));
const inside = ([low, high]: readonly [string, string], { ranges: { full } }: Part) =>
  sound(low) >= sound(full[0]) && sound(high) <= sound(full[1]);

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
  const key = code(written.key.tonic);
  const make = ([low, high]: readonly SpelledPitch[]): TicketPart => ({
    id: target.id,
    range: [pitchCode(low!), pitchCode(high!)],
    key,
  });
  const found = registers(written.pitches, target);
  // Two octaves can suit an instrument about equally. The lower one is usually easier, unless it is at the edge.
  const lower = found.find(
    (o) => o.shift < found[0]!.shift && o.distance <= found[0]!.distance + 2 && !o.warning.startsWith('Near'),
  );
  if (lower) found.unshift(...found.splice(found.indexOf(lower), 1));
  const { start, levels, full } = target.ranges;
  const usual = levels.find((level) => !level.name?.startsWith('Big 5'))?.range ?? start.range;
  const middle = (sound(usual[0]) + sound(usual[1])) / 2;
  const options = found.map(({ shift, warning }) => {
    const pitches = shiftOctaves(written.pitches, shift);
    const higher = (chromatic(pitches[0]!) + chromatic(pitches[1]!)) / 2 > middle;
    return {
      shift,
      part: make(pitches),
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
  return { key, options, own: make([inKey[0]!, inKey.at(-1)!]) };
}

export type Choices = {
  lead: string;
  size: number;
  concert: string;
  octaves: Map<string, number>;
  own: Set<string>;
};
const same = (a: TicketPart, b: TicketPart) => a.key === b.key && a.range[0] === b.range[0] && a.range[1] === b.range[1];
/** The setup that wrote these parts, so that Setup reopens where the teacher left it. The board keeps only the result. */
export function recallChoices(parts: readonly TicketPart[]): Choices | undefined {
  for (const { id: lead } of parts) {
    const leader = findPart(lead)!;
    for (const [size, shape] of shapes(leader).entries())
      for (const concert of concertKeys) {
        const octaves = new Map<string, number>(),
          own = new Set<string>();
        const matches = (part: TicketPart) => {
          const placed = placePart(leader, shape, concert, findPart(part.id)!);
          const option = placed.options.find((o) => same(o.part, part));
          if (option) {
            if (option !== placed.options[0]) octaves.set(part.id, option.shift);
            return true;
          }
          if (!placed.own || !same(placed.own, part)) return false;
          own.add(part.id);
          return true;
        };
        // The lead part itself always fits, so it settles most combinations at once.
        const first = parts.find((part) => part.id === lead)!;
        if (matches(first) && !own.size && parts.every(matches)) return { lead, size, concert, octaves, own };
      }
  }
  return undefined;
}
