import assert from 'node:assert/strict';
import test from 'node:test';
import type { Collection } from '../src/apps/tunotes/domain/collection.ts';
import { chromatic, keyAccidental, keyNames, keySignature, parsePitch, pitchLabel, spelling } from '../src/apps/tunotes/domain/notation.ts';
import { normalizePreset } from '../src/apps/tunotes/domain/presets.ts';
import { blank } from '../src/apps/tunotes/domain/tug-edits.ts';
import { rangeSource } from '../src/apps/tunotes/domain/tug-range.ts';
import { checkLibrary, dock, docked, duplicate, imported, initialLibrary, kinds } from '../src/board/library.ts';
import { fresh, portable, tools, validate } from '../src/board/model.ts';
import {
  allParts,
  changes,
  concertKeys,
  findPart,
  matchPart,
  partFrom,
  partWord,
  placePart,
  recallChoices,
  shapes,
  ticketPreset,
  validTicketPart,
  type TicketPart,
} from '../src/board/ticket-parts.ts';

const lead = (id: string, name: string) => {
  const part = findPart(id)!;
  return [part, shapes(part).find((shape) => shape.name === name)!] as const;
};
const sound = (pitch: string) => chromatic(parsePitch(pitch));

// Approved by Justin on 2026-12-27.
test('the whole band matches one octave from concert B flat in the approved octaves', () => {
  const approved = {
    flute: 'Bb4-Bb5', oboe: 'Bb4-Bb5', 'clarinet-bb': 'C4-C5', 'tenor-sax': 'C4-C5', 'trumpet-bb': 'C4-C5',
    'alto-sax': 'G4-G5', 'horn-f': 'F3-F4', bassoon: 'Bb2-Bb3', trombone: 'Bb2-Bb3', euphonium: 'Bb2-Bb3',
    tuba: 'Bb1-Bb2', keyboards: 'Bb3-Bb4',
  };
  // It does not depend on which part the teacher sets first.
  for (const first of Object.keys(approved)) {
    const [part, shape] = lead(first, '1 octave');
    for (const [id, range] of Object.entries(approved))
      assert.equal(placePart(part, shape, 'Bb', findPart(id)!).options[0]!.part.range.join('-'), range, `${first} to ${id}`);
  }
});

test('the word for a part suits players, singers and a room with both', () => {
  assert.equal(partWord(['flute', 'violin', 'keyboards']), 'instrument');
  assert.equal(partWord(['soprano', 'bass']), 'voice part');
  assert.equal(partWord(['soprano', 'flute']), 'part');
});

test('every part, size and key stays inside the instrument, or asks the teacher', () => {
  let stuck = 0;
  for (const first of allParts) for (const shape of shapes(first)) for (const concert of concertKeys) for (const target of allParts) {
    const label = [first.id, shape.name, concert, target.id].join(' ');
    const { options, own, key } = placePart(first, shape, concert, target);
    const [low, high] = target.ranges.full.map(sound) as [number, number];
    assert.equal(!options.length, !!own, label);
    if (own) stuck++;
    for (const part of [...options.map((o) => o.part), ...(own ? [own] : [])]) {
      assert(validTicketPart(part), label);
      assert.equal(part.key, key, label);
      const { pool } = ticketPreset(part);
      assert(pool.length > 1, label);
      for (const pitch of pool) assert(chromatic(pitch) >= low && chromatic(pitch) <= high, label);
    }
  }
  assert(stuck > 0, 'some combinations do not fit, so the choice has to exist');
});

test('Setup reopens on the choices that wrote the ticket', () => {
  const band = ['flute', 'clarinet-bb', 'alto-sax', 'horn-f', 'tuba'];
  for (const [first, size, concert] of [['flute', 1, 'Bb'], ['clarinet-bb', 2, 'F'], ['tuba', 0, 'Eb']] as const) {
    const part = findPart(first)!, base = placePart(part, shapes(part)[size]!, concert, part).options[0]!.part;
    const parts = band.map((id) => {
      if (id === first) return base;
      const placed = matchPart(base, findPart(id)!);
      return id === 'horn-f' ? (placed.options[1] ?? placed.options[0]!).part : (placed.options[0]?.part ?? placed.own!);
    });
    // One part was then set by hand.
    const alone: TicketPart = { id: 'tuba', range: ['C2', 'E2'], key: 'C' };
    if (first !== 'tuba') parts[4] = alone;
    const recalled = recallChoices(parts)!, lead = parts.find((p) => p.id === recalled.lead)!;
    const again = parts.map((p) => {
      if (p === lead) return p;
      const { options } = matchPart(lead, findPart(p.id)!);
      return recalled.own.get(p.id) ?? (options.find((o) => o.shift === recalled.octaves.get(p.id)) ?? options[0]!).part;
    });
    assert.deepEqual(again, parts, `${first} ${size} ${concert}`);
    if (first !== 'tuba') assert.deepEqual(recalled.own.get('tuba'), alone);
  }
  assert.equal(recallChoices([]), undefined);
  // A range from any build opens in Setup, whatever wrote it.
  assert.equal(recallChoices([{ id: 'flute', range: ['C4', 'D4'], key: 'C' }])?.lead, 'flute');
});

const tug = (id: string, first: string, size: number, key: string, change: Partial<Collection> = {}) =>
  partFrom(id, normalizePreset(rangeSource(ticketPreset({ id, range: ['C4', 'D4'], key: 'C' }), {
    first: parsePitch(first), size, key: keySignature(key), rule: { ...blank(first.slice(0, -1) === key), ...change },
  })));
const read = (part: TicketPart) => ticketPreset(part).pool.map(pitchLabel).join(' ');

test('a range from Chromatic Tug keeps the old form until single notes change', () => {
  assert.deepEqual(tug('flute', 'Bb4', 8, 'Bb'), { id: 'flute', range: ['Bb4', 'Bb5'], key: 'Bb' });
  // It may start away from the key note.
  assert.deepEqual(tug('flute', 'A4', 6, 'Bb'), { id: 'flute', range: ['A4', 'F5'], key: 'Bb' });
  const part = tug('flute', 'Bb4', 8, 'Bb', { include: ['F♯'], exclude: ['E♭'] });
  assert.equal(read(part), 'B♭4 C5 D5 F5 F♯5 G5 A5 B♭5');
  assert(validTicketPart(JSON.parse(JSON.stringify(part))));
  assert.deepEqual([changes(part).added, changes(part).left].map((list) => list.map(spelling)), [['F♯'], ['E♭']]);
});

test('the others match single notes in their own spelling', () => {
  const part = tug('flute', 'Bb4', 8, 'Bb', { include: ['F♯'], exclude: ['E♭'] });
  const match = (id: string) => read(matchPart(part, findPart(id)!).options[0]!.part);
  assert.equal(match('trumpet-bb'), 'C4 D4 E4 G4 G♯4 A4 B4 C5');
  assert.equal(match('alto-sax'), 'G4 A4 B4 D5 D♯5 E5 F♯5 G5');
  assert.equal(match('tuba'), 'B♭1 C2 D2 F2 F♯2 G2 A2 B♭2');
  // Concert C sharp would be nine sharps for a trumpet. It reads E flat, and nothing doubled.
  const sharp = matchPart(tug('flute', 'C#5', 5, 'C#'), findPart('trumpet-bb')!);
  assert.equal(sharp.key, 'Eb');
  assert.equal(read(sharp.options[0]!.part), 'E♭4 F4 G4 A♭4 B♭4');
});

test('every range from Tug matches in sound, stays inside each instrument and can be saved', () => {
  const rules: Partial<Collection>[] = [{}, { include: ['F♯', 'B♭'] }, { bulk: [1] }, { bulk: [-1, 0] }, { exclude: ['C', 'D', 'E♭'] }];
  let compared = 0;
  for (const [id, octave] of [['flute', 4], ['horn-f', 4], ['tuba', 2]] as const)
    for (const key of keyNames) for (const first of [key, 'E', 'Ab']) for (const size of [5, 12]) for (const rule of rules) {
      let part: TicketPart;
      try { part = tug(id, first + octave, size, key, rule); } catch { continue; } // Tug refuses it too: no notes are left.
      if (!validTicketPart(part)) continue;
      const from = ticketPreset(part).pool.map(chromatic);
      for (const target of allParts) for (const { part: other } of matchPart(part, target).options) {
        const label = [id, key, first, size, JSON.stringify(rule), target.id].join(' ');
        assert(validTicketPart(other), label);
        const to = ticketPreset(other).pool;
        assert(to.every((pitch) => Math.abs(pitch.accidental) < 2), label);
        const classes = (sounds: number[]) => [...new Set(sounds.map((sound) => (sound % 12 + 12) % 12))].sort((a, b) => a - b);
        const shift = findPart(target.id)!.transpose - findPart(id)!.transpose;
        const want = classes(from.map((sound) => sound + shift)), got = classes(to.map(chromatic));
        // A start outside the key, or every sharp or flat at once, can gain or lose a second name at the edge.
        const { letter, accidental } = parsePitch(part.range[0]);
        if (rule.bulk || accidental !== keyAccidental(letter, keySignature(key))) continue;
        assert.deepEqual(got, want, label);
        compared++;
      }
    }
  assert(compared > 5000);
});

test('a board keeps the parts, ranges and buddy, and nothing about a student', () => {
  const parts: TicketPart[] = [{ id: 'flute', range: ['Bb4', 'Bb5'], key: 'Bb' }, { id: 'tenor', range: ['A3', 'F4'], key: 'F' }];
  const box = { x: 0, y: 0, w: 0.5, h: 0.5 };
  const board = { ...fresh(), items: [{ box, data: { kind: 'ticket' as const, parts } }, { box, data: { ...tools.ticket.initial(), buddy: 'Ollie' as const } }] };
  assert.deepEqual(validate(portable(board, false)), board);
  assert.deepEqual(imported(JSON.parse(JSON.stringify(board)), 'door.json')[0]!.board, board);
  for (const mode of ['all', 'anonymous', 'clean'] as const) assert.deepEqual(duplicate(board, mode), board);
  const refuse = (data: object) => assert.throws(() => validate({ ...board, items: [{ box, data: { kind: 'ticket', parts, ...data } as never }] }), JSON.stringify(data));
  refuse({ answers: [] });
  refuse({ buddy: 'Bob' });
  refuse({ parts: [parts[0], parts[0]] });
  refuse({ parts: 'flute' });
  for (const change of [{ id: 'kazoo' }, { range: ['Bb5', 'Bb4'] }, { range: ['Bbb4', 'Bb5'] }, { range: ['Bb4', 'Fx5'] }, { range: ['Bb4', 'F##5'] }, { range: ['C1', 'C2'] }, { range: ['Bb4'] }, { collection: undefined }, { collection: { version: 2, linked: true, include: [], exclude: [] } }, { collection: { version: 1, linked: true, include: ['F𝄪'], exclude: [] } }, { collection: { version: 1, linked: false, include: [], exclude: ['B♭', 'C', 'D', 'E♭', 'F', 'G', 'A'] } }, { range: [4, 5] }, { key: 'H' }, { key: 'G#' }, { score: 3 }, { id: 5 }])
    refuse({ parts: [{ ...parts[0], ...change }] });
  refuse({ parts: [null] });
});

test('a new tool joins the dock of a library saved before it, and stays put away once hidden', () => {
  const old = { ...initialLibrary(), visible: ['timer', 'tuner'] as (typeof kinds)[number][] };
  assert.deepEqual(docked(old), kinds.filter((k) => ['timer', 'tuner', 'ticket', 'noise'].includes(k)));
  const away = dock(old, ['timer']);
  assert.deepEqual([away.visible, away.putAway, docked(checkLibrary(away))], [['timer'], ['ticket', 'noise'], ['timer']]);
  const back = dock(away, ['timer', 'ticket', 'noise']);
  // Earlier versions refuse a tool they do not know in this list.
  assert.deepEqual([back.visible, 'putAway' in back, docked(back)], [['timer'], false, ['timer', 'ticket', 'noise']]);
  assert.deepEqual(docked(initialLibrary()), kinds);
});
