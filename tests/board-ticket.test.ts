import assert from 'node:assert/strict';
import test from 'node:test';
import { chromatic, parsePitch } from '../src/apps/tunotes/domain/notation.ts';
import { checkLibrary, dock, docked, duplicate, imported, initialLibrary, kinds } from '../src/board/library.ts';
import { fresh, portable, tools, validate } from '../src/board/model.ts';
import {
  allParts,
  concertKeys,
  findPart,
  placePart,
  recallChoices,
  shapes,
  tapPrompt,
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

test('the first words suit players, singers and a room with both', () => {
  assert.equal(tapPrompt(['flute', 'violin', 'keyboards']), 'Tap your instrument');
  assert.equal(tapPrompt(['soprano', 'bass']), 'Tap your voice part');
  assert.equal(tapPrompt(['soprano', 'flute']), 'Tap your part');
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
    const part = findPart(first)!, shape = shapes(part)[size]!;
    const parts = band.map((id) => {
      const placed = placePart(part, shape, concert, findPart(id)!);
      return id === 'horn-f' ? (placed.options[1] ?? placed.options[0]!).part : (placed.options[0]?.part ?? placed.own!);
    });
    const recalled = recallChoices(parts)!;
    const again = parts.map(({ id }) => {
      const placed = placePart(findPart(recalled.lead)!, shapes(findPart(recalled.lead)!)[recalled.size]!, recalled.concert, findPart(id)!);
      return recalled.own.has(id) ? placed.own! : (placed.options.find((o) => o.shift === recalled.octaves.get(id)) ?? placed.options[0]!).part;
    });
    assert.deepEqual(again, parts, `${first} ${size} ${concert}`);
  }
  assert.equal(recallChoices([{ id: 'flute', range: ['C4', 'D4'], key: 'C' }]), undefined);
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
  for (const change of [{ id: 'kazoo' }, { range: ['Bb5', 'Bb4'] }, { range: ['Bbb4', 'Bb5'] }, { range: ['Bb4', 'Fx5'] }, { range: ['Bb4', 'F##5'] }, { range: ['C1', 'C2'] }, { range: ['Bb4'] }, { range: [4, 5] }, { key: 'H' }, { key: 'G#' }, { score: 3 }, { id: 5 }])
    refuse({ parts: [{ ...parts[0], ...change }] });
  refuse({ parts: [null] });
});

test('a new tool joins the dock of a library saved before it, and stays put away once hidden', () => {
  const old = { ...initialLibrary(), visible: ['timer', 'tuner'] as (typeof kinds)[number][] };
  assert.deepEqual(docked(old), kinds.filter((k) => ['timer', 'tuner', 'ticket'].includes(k)));
  const away = dock(old, ['timer']);
  assert.deepEqual([away.visible, away.putAway, docked(checkLibrary(away))], [['timer'], ['ticket'], ['timer']]);
  const back = dock(away, ['timer', 'ticket']);
  // Earlier versions refuse a tool they do not know in this list.
  assert.deepEqual([back.visible, 'putAway' in back, docked(back)], [['timer'], false, ['timer', 'ticket']]);
  assert.deepEqual(docked(initialLibrary()), kinds);
});
