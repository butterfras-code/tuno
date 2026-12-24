// Records what a released version of tUno accepts in a class: example settings, every field and choice, and every message field.
// Usage: node tests/fixtures/classroom/record-baseline.mjs <folder with that release checked out> <its commit> > baseline-<commit>.json
// The baseline is frozen. Record a new one only to retire old format names. See docs/architecture/class-formats.md.
import path from 'node:path';
import { ordinaryClass } from '../../class-room.ts';
import { vocabulary } from '../../class-vocabulary.ts';
const [root, commit] = process.argv.slice(2);
const load = file => import(path.resolve(root, file));
let state = 7;
Math.random = () => (state = state * 16807 % 2147483647) / 2147483647;
const { validateProjectorDemo } = await load('src/shared/classroom/projector-demo.ts');
const { Room } = await load('classroom/worker.js');
const { classActivities } = await load('src/shared/classroom/activities.ts');
const { presets, normalizePreset, defaultPreset } = await load('src/apps/tunotes/domain/presets.ts');
const { keySignature } = await load('src/apps/tunotes/domain/notation.ts');
const { captureRange } = await load('src/apps/tunotes/sharing.ts');
const { captureYardRange } = await load('src/apps/tunotes/yard-sharing.ts');
const { gameNotes } = await load('src/apps/tunotes/arcade-sharing.ts');
const { defaultTimed } = await load('src/apps/tunotes/engine/challenge.ts');
const { Activity, defaultPreferences } = await load('src/apps/rhythm-walk/activity.ts');
const { generateExercise } = await load('src/apps/rhythm-walk/shared/generation.ts');
const { captureRhythm } = await load('src/apps/rhythm-walk/sharing.ts');
const { craftPresets, craftConfigForPreset, craftConfigToGeneration } = await load('src/apps/rhythm-craft/config.ts');
const { generateCraftPuzzle } = await load('src/apps/rhythm-craft/generator.ts');
const { TONE_SOUNDS } = await load('src/music/tone-sounds.ts');
const { captureRhythmCraft } = await load('src/apps/rhythm-craft/sharing.ts');
const { createPracticeStore } = await load('src/practice/state.ts');
const { captureTools } = await load('src/practice/sharing.ts');

const custom = { id: 'custom-shared', name: 'Custom', clef: 'treble', range: ['C4', 'C5'], content: 'lines-and-spaces', key: keySignature('D'), accidentals: 'both', ledgerBelow: 1, ledgerAbove: 1 };
const edited = { id: 'custom-shared', name: 'Custom', clef: 'treble', range: ['C4', 'C5'], content: 'lines-and-spaces', key: keySignature('D'), editorVersion: 2, modifiers: ['key', 'sharp'], availableClefs: ['treble'], endpointClefs: ['treble', 'treble'] };
const trumpet = presets.find(p => p.instrument === 'trumpet-bb');
const ranges = [defaultPreset, trumpet, normalizePreset(custom), normalizePreset(edited)];
const notes = (mode, range, more = {}) => ({ mode, ranges: [range], pace: 'instant', intro: false, rules: defaultTimed, format: 'turns', ...more });
const rhythm = () => { const preferences = defaultPreferences(); return captureRhythm(new Activity(preferences, generateExercise(preferences.generation))); };
const attempt = run => { try { return [run()]; } catch { return []; } };
const craft = craftPresets.flatMap(({ id }) => {
  const config = craftConfigForPreset(id), full = { ...config, elements: { ...config.elements, rests: true, dots: true, ties: true, dynamics: true, articulations: true } };
  return [config, full, { ...full, generation: craftConfigToGeneration(full) }].flatMap(value => attempt(() => captureRhythmCraft(value, 80, TONE_SOUNDS[0].value, generateCraftPuzzle(value))));
}).filter((_, i) => i % 3 === 0 || i < 6).slice(0, 14);
const tools = captureTools(createPracticeStore());
const relay = { players: 2, seats: [{ ...gameNotes(defaultPreset, 'names'), instrument: '' }], showKeySignature: false, speed: 'Steady' };
const samples = {
  practice: [...ranges.map(p => notes('practice', captureRange(p, p === defaultPreset, true))), notes('practice', captureRange(defaultPreset, false, false), { solfege: 'fixed' }),
    notes('practice', captureRange(defaultPreset, false, false), { pace: 'auto', auto: { value: { type: 'whole', dots: 0 }, bpm: 60, lookahead: true, sound: true } })],
  challenge: [notes('challenge', captureRange(defaultPreset, false, true)), notes('challenge', captureRange(trumpet, false, true), { rules: { goal: 'target', target: 10, timeout: 60, accuracyFloor: 80, correctOnly: true } })],
  memory: ranges.map(p => ({ range: gameNotes(p, 'names'), showKeySignature: true, micOffset: '0' })),
  'hot-dog': [relay, { ...relay, doghouse: true, speed: 'Custom', pace: { start: 60, increase: 5, rounds: 2, maximum: 120 } }],
  'mutt-merge': [{ layout: 3 }],
  'yard-sweeper': [{ size: 'Small', difficulty: 'Easy', key: true }],
  'yard-guard': ranges.flatMap(p => [{ timerMode: '2m', input: 'names', muted: false, expansionModel: 'yard-v1', range: captureYardRange(p, 'names', true, true) }, { timerMode: '5m', input: 'names', muted: false, range: captureRange(p, false, true) }]),
  'rhythm-craft': craft, 'rhythm-practice': [rhythm(), rhythm()], rhythm: [rhythm()],
  tuner: [{ ...tools, focus: 'tuner' }], tone: [{ ...tools, focus: 'tone' }], metronome: [{ ...tools, focus: 'metronome' }],
};
const activities = {};
for (const id of Object.keys(classActivities)) {
  const valid = samples[id].filter(value => { try { validateProjectorDemo(id, structuredClone(value)); return true; } catch (error) { console.error('left out', id, error.message); return false; } });
  if (!valid.length) throw Error('No example for ' + id);
  activities[id] = { examples: valid.map(value => JSON.parse(JSON.stringify(value))), accepts: vocabulary(value => validateProjectorDemo(id, value), valid) };
}
const line = value => JSON.stringify(value);
console.log(`{"commit":${line(commit)},"activities":{\n` + Object.entries(activities).map(([id, { examples, accepts }]) =>
  `${line(id)}:{"examples":[\n${examples.map(line).join(',\n')}\n],"accepts":{\n${Object.entries(accepts).map(([path, names]) => line(path) + ':' + line(names)).join(',\n')}\n}}`).join(',\n') + `\n},"messages":{\n${Object.entries(await ordinaryClass(Room, activities)).map(([role, names]) => line(role) + ':' + line(names)).join(',\n')}\n}}`);
