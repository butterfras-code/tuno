/** Shared drivers for the musical-model safety net. See tests/fixtures/musical-model/README.md.
 * Everything here calls production code. Expected spellings live in reference.json and are entered by hand.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fingeringFor, type FingeringConfiguration } from '../src/apps/tunotes/domain/fingering.ts';
import { inputInstruments, instrumentAvailability } from '../src/apps/tunotes/domain/input.ts';
import { chromatic, diatonic, keyNames, keySignature, parsePitch, pitchLabel, spelling, staffPosition, type Clef, type SpelledPitch, type WrittenPitch } from '../src/apps/tunotes/domain/notation.ts';
import { fingerprint, normalizePreset, playablePreset, presets, type Preset, type PresetSource } from '../src/apps/tunotes/domain/presets.ts';
import { movableReady } from '../src/apps/tunotes/domain/solfege.ts';
import { expansionPlan } from '../src/apps/tunotes/engine/adaptive.ts';
import { NoteMemory, type MemoryInput } from '../src/apps/tunotes/engine/memory.ts';
import { Practice } from '../src/apps/tunotes/engine/practice.ts';
import { YardGuard, yardExpansionPlan } from '../src/apps/tunotes/engine/yard-guard.ts';
import { nextClassPrompt } from '../src/apps/tunotes/class-prompt.ts';
import { captureRange } from '../src/apps/tunotes/sharing.ts';

const folder = new URL('./fixtures/musical-model/', import.meta.url);
export const fixture = <T>(name: string): T => JSON.parse(readFileSync(new URL(name, folder), 'utf8')) as T;
export interface Reference {
  conventionalMajorScales: Record<string, string>;
  soundingNumbers: Record<string, number>;
  staffPlaces: [string, string, boolean][];
  writtenC4Sounds: Record<string, number>;
  microphoneOffsets: number[];
  answers: [string, string, string, boolean][];
}
export const reference = fixture<Reference>('reference.json');

/** ASCII fixture text to the display text used in pools, history and links. */
export const display = (code: string) => code.replace('#', '♯').replace(/(?<=[A-G])b/, '♭');
export const labels = (pool: readonly SpelledPitch[]) => pool.map(pitchLabel).join(' ');
export const digest = (value: unknown) => createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(value)).digest('hex').slice(0, 16);

/** Park–Miller. A recording depends on the order of draws, so an added or reordered draw is visible too. */
export function seeded(seed = 7) {
  let state = seed;
  return () => (state = state * 16807 % 2147483647) / 2147483647;
}
export function withRandom<T>(random: () => number, run: () => T): T {
  const original = Math.random;
  Math.random = random;
  try { return run(); } finally { Math.random = original; }
}

export const range = (key: string, overrides: Partial<PresetSource> = {}): PresetSource => ({
  id: 'custom-range', name: 'Range', clef: 'treble', range: ['C4', 'C6'], content: 'lines-and-spaces',
  key: keySignature(key), accidentals: 'key-only', ...overrides,
});
/** An exact list of notes. Selecting notes in the app also produces a filtered pool. */
export const selection = (notes: string, overrides: Partial<Preset> = {}): Preset =>
  ({ ...presets[2]!, id: 'custom-selection', pool: notes.split(' ').map(parsePitch), ...overrides });

/** Instrument inputs that can answer every note of a card for its own instrument. */
export function chartsFor(preset: Preset) {
  return inputInstruments.flatMap(item => {
    if (!item.instrument || item.instrument !== preset.instrument) return [];
    const { chart, disabled } = instrumentAvailability(item, preset);
    return chart && !disabled ? [{ input: item.value, chart }] : [];
  });
}

/** Practice or Challenge selection. `wrong` picks the prompts answered incorrectly. */
export function practiceNotes(preset: Preset, count: number, options: { chart?: FingeringConfiguration; adaptive?: boolean; seed?: number; wrong?: (prompt: number) => boolean } = {}) {
  const { chart, adaptive = false, seed, wrong = () => false } = options;
  const game = new Practice(preset, false, () => 0, seeded(seed), { continueAfter: 'instant', adaptive, inputFingering: () => chart });
  const notes = [game.pitch];
  while (notes.length < count) {
    const pool = game.activePreset.pool, pitch = game.pitch;
    const other = pool.find(p => spelling(p) !== spelling(pitch)) ?? pitch;
    const answer = wrong(notes.length) ? other : pitch;
    game.answer(game.token, { letter: answer.letter, accidental: answer.accidental });
    game.advance(game.token);
    notes.push(game.pitch);
  }
  return notes;
}
export function unoSaysNotes(preset: Preset, count: number, input: MemoryInput, chart?: FingeringConfiguration, seed?: number) {
  const game = new NoteMemory(preset, seeded(seed), input, chart);
  game.start(0);
  while (game.sequence.length < count) { game.phase = 'complete'; game.advance(game.deadline); }
  return [...game.sequence];
}
/** The opening queue. It is drawn before any scoring or animation can consume the random stream. */
export const yardNotes = (preset: Preset, chart?: FingeringConfiguration, seed?: number) =>
  [...new YardGuard({ preset, chart, random: seeded(seed) }).queue];
export function classNotes(preset: Preset, count: number, seed?: number) {
  const selected = captureRange(preset, false, true);
  return withRandom(seeded(seed), () => {
    let previous: { id: number; pitch: WrittenPitch } | undefined;
    return Array.from({ length: count }, () => (previous = nextClassPrompt(selected, undefined, previous)).pitch);
  });
}

const steps = 24;
/** Fresh behavior in the same shape as recorded.json. */
export function characterize() {
  const catalog = Object.fromEntries(presets.map(preset => {
    const charts = chartsFor(preset);
    return [preset.id, {
      pool: labels(preset.pool),
      history: digest([false, true].flatMap(adaptive => (['practice', 'challenge'] as const).map(activity => fingerprint(preset, adaptive, activity)))),
      expansion: digest([expansionPlan(preset).map(labels), yardExpansionPlan(preset).map(labels)]),
      inputs: [...charts.map(c => c.input), ...(movableReady(preset) ? ['movable-do'] : [])].join(' '),
      sequences: digest([
        labels(practiceNotes(preset, steps)),
        labels(practiceNotes(preset, 120, { adaptive: true })),
        labels(practiceNotes(preset, 120, { adaptive: true, wrong: prompt => prompt % 5 < 2 })),
        labels(unoSaysNotes(preset, steps, 'direct')), labels(unoSaysNotes(preset, steps, 'mic')),
        labels(yardNotes(preset)), labels(classNotes(preset, steps)),
        ...charts.map(({ chart }) => [labels(practiceNotes(preset, steps, { chart })), labels(unoSaysNotes(preset, steps, 'fingering', chart)), labels(yardNotes(preset, chart))]),
      ]),
    }];
  }));
  // A few complete sequences, so that a reviewer can read what a digest protects.
  const examples = Object.fromEntries(['trumpet-bb-starter', 'horn-f-two-octaves', 'euphonium-one-octave', 'violin-starter'].map(id => {
    const preset = presets.find(p => p.id === id)!, { chart } = chartsFor(preset)[0]!;
    return [id, {
      practiceNames: labels(practiceNotes(preset, steps)), practiceFingering: labels(practiceNotes(preset, steps, { chart })),
      unoSaysMic: labels(unoSaysNotes(preset, steps, 'mic')), unoSaysFingering: labels(unoSaysNotes(preset, steps, 'fingering', chart)),
      yardGuardFingering: labels(yardNotes(preset, chart)), classPractice: labels(classNotes(preset, steps)),
    }];
  }));
  const keys = Object.fromEntries(keyNames.map(name => {
    const whole = normalizePreset(range(name, { range: ['C4', 'C5'] }), { legacySpellings: true });
    const practice = name === 'Cb' ? 'refused' : labels(normalizePreset(range(name, { range: ['C4', 'C5'] })).pool);
    return [name, { practice, gamesAndWorksheets: labels(whole.pool), gamesByName: labels(playablePreset(whole, 'names')!.pool) }];
  }));
  // Every key with every accidental policy, editor combination and clef, for both note policies.
  const policies = Object.fromEntries(keyNames.map(name => {
    const rows: unknown[] = [];
    for (const legacySpellings of [false, true]) {
      const attempt = (source: PresetSource) => {
        try { const p = normalizePreset(source, { legacySpellings }); rows.push([labels(p.pool), fingerprint(p)]); }
        catch (error) { rows.push((error as Error).message); }
      };
      for (const clef of ['treble', 'bass', 'alto', 'tenor'] as const) for (const accidentals of ['key-only', 'sharps', 'flats', 'both'] as const)
        attempt(range(name, { clef, accidentals, range: clef === 'treble' ? ['C4', 'C6'] : ['C2', 'C4'] }));
      for (let mask = 0; mask < 16; mask++) attempt(range(name, {
        editorVersion: 2, modifiers: (['key', 'flat', 'natural', 'sharp'] as const).filter((_, i) => mask & 1 << i),
        availableClefs: ['treble', 'bass'], endpointClefs: ['bass', 'treble'], clef: 'bass', range: ['Bb2', 'F#5'],
      }));
      attempt(range(name, { exactRange: true, range: ['Eb4', 'F#5'], accidentals: 'both' }));
    }
    return [name, digest(rows)];
  }));
  const spellings = Object.fromEntries((['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const).flatMap(letter => ['b', '', '#'].map(sign => {
    const pitch = parsePitch(`${letter}${sign}4`);
    return [pitchLabel(pitch), [chromatic(pitch), diatonic(pitch), ...(['treble', 'bass', 'alto', 'tenor', 'treble-8'] as Clef[]).map(clef => staffPosition(pitch, clef))].join(' ')];
  })));
  const charts = Object.fromEntries(inputInstruments.flatMap(item => item.instrument ? [[item.value, digest(fingeringFor(item.instrument, item.valves)!.pitches)]] : []));
  return { spellings, keys, policies, charts, examples, catalog };
}
export type Recording = ReturnType<typeof characterize>;

/** `node tests/musical-model-support.ts --record` rewrites recorded.json. Read the README first. */
if (import.meta.main && process.argv.includes('--record')) {
  const { catalog, ...rest } = characterize();
  const rows = Object.entries(catalog).map(([id, row]) => `  ${JSON.stringify(id)}: ${JSON.stringify(row)}`).join(',\n');
  const body = JSON.stringify(rest, null, 1).replace(/\n}$/, `,\n "catalog": {\n${rows}\n }\n}\n`);
  writeFileSync(new URL('recorded.json', folder), body);
  console.log('Recorded', Object.keys(catalog).length, 'cards.');
}
