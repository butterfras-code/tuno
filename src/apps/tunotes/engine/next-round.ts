import { sequenceProblem, type TargetInput } from '../domain/playability.ts';
/** What the rope on the Chromatic Tug result screen can offer after a round. No screen code.
 * Every range made here is an ordinary one: none carries individual note choices. See docs/architecture/round-outro.md. */
import { chromatic, diatonic, keyAccidental, keyName, parsePitch, pitchAt, pitchCode, pitchLabel, spelling, type SpelledPitch } from '../domain/notation.ts';
import { clefForPitch, hasNameButton, normalizePreset, presets, workingRange, type Preset, type PresetSource } from '../domain/presets.ts';
import { customized } from '../domain/collection.ts';
import { editable, stops } from '../domain/tug-range.ts';
import { naturalAt } from '../domain/tug-edits.ts';
import { broaderPresets, covers, microphoneHears, microphoneMisses, type Invitation } from './invitation.ts';
import { instrumentAvailability, practiceInstruments, type InputMode } from '../domain/input.ts';
import { instrumentName, noteOffer, praise, roundKind, roundSentence, wayWords, type NoteOffer, type RoundKind, type RoundTally, type Way, type WayOffer, type Words } from './round-outro.ts';
import { Challenge, describeRules } from './challenge.ts';
import type { Practice } from './practice.ts';

export const inOrder = (pool: readonly SpelledPitch[]) => [...pool].sort((a, b) => chromatic(a) - chromatic(b) || diatonic(a) - diatonic(b));

/** An ordinary range between two notes, with the rest of its settings unchanged. */
function between(preset: Preset, id: string, name: string, low: SpelledPitch, high: SpelledPitch): Preset | undefined {
  const { pool, version, collection, expansion, endpointClefs, ...source } = preset;
  const range: PresetSource = { ...source, id, name, range: [pitchCode(low), pitchCode(high)],
    ...(preset.editorVersion === 2 ? { endpointClefs: [clefForPitch(preset, low), clefForPitch(preset, high)] as const } : { exactRange: true }) };
  // A key or a note that no saved format can hold has no ordinary range.
  try { return normalizePreset(range); } catch { return undefined; }
}

/** How high a range may grow: the instrument's or voice's own range, or four ledger lines. */
function ceiling(preset: Preset) {
  const own = presets.filter(item => preset.instrument && item.instrument === preset.instrument);
  return own.length ? Math.max(...own.map(item => chromatic(parsePitch((item.expansion ?? item.range)[1]))))
    : chromatic(pitchAt(16, preset.clef));
}
/** Wider sets that keep every note just practiced, smallest first. A built-in set uses the built-in ladder. A plain run in one
 * key, or a built-in one without a next step, grows up that key to Chromatic Tug's sizes inside the instrument's range.
 * Anything else has no clear next set. */
export function moreNotes(preset: Preset, practiced: Preset['pool'] = preset.pool): Preset[] {
  const wider = broaderPresets(preset, practiced);
  if (!wider.length && editable(preset) && !customized(preset.collection)) {
    const first = inOrder(preset.pool)[0]!, top = ceiling(preset);
    for (const size of stops) {
      if (diatonic(first) + size > 63) continue;
      const last = naturalAt(diatonic(first) + size - 1);
      const high = { ...last, accidental: keyAccidental(last.letter, preset.key) };
      const next = between(preset, workingRange, `${pitchLabel(first)}–${pitchLabel(high)} · ${spelling(preset.key.tonic)} major`, first, high);
      if (next && next.pool.length === size && chromatic(next.pool.at(-1)!) <= top && covers(next, practiced)) wider.push(next);
    }
    wider.push(...presets.filter(item => preset.instrument && item.instrument === preset.instrument && keyName(item.key) === keyName(preset.key) && covers(item, practiced)));
  }
  const seen = new Set<number>();
  return wider.sort((a, b) => a.pool.length - b.pool.length).filter(({ pool }) => !seen.has(pool.length) && !!seen.add(pool.length));
}

/** Three to five neighboring notes that cover the most misses, or nothing when the round is already that short.
 * It is played once and never saved. It keeps the ID of the range it came from, which is where its results belong. */
export function trickyRun(preset: Preset, practiced: Preset['pool'], tally: RoundTally, input: TargetInput = {}): Preset | undefined {
  const pool = inOrder(practiced), misses = pool.map(pitch => tally.missed(pitch));
  const runs: { low: number; high: number; caught: number; lean: number }[] = [];
  for (let size = 3; size <= Math.min(5, pool.length - 1); size++) for (let low = 0; low + size <= pool.length; low++) {
    const part = misses.slice(low, low + size), caught = part.reduce((sum, n) => sum + n, 0);
    // Between equal runs, keep the tricky note in the middle, with a neighbor on each side.
    const lean = Math.abs(part.reduce((sum, n, i) => sum + n * (i - (size - 1) / 2), 0));
    if (caught) runs.push({ low, high: low + size - 1, caught, lean });
  }
  runs.sort((a, b) => b.caught - a.caught || (a.high - a.low) - (b.high - b.low) || a.lean - b.lean);
  for (const { low, high } of runs) {
    const notes = pool.slice(low, high + 1), ends = [pitchLabel(notes[0]!), pitchLabel(notes.at(-1)!)];
    const run = between(preset, 'custom-tricky', `Tricky notes: ${ends.join(' to ')}`, notes[0]!, notes.at(-1)!);
    if (run && !sequenceProblem(run.pool, input) && inOrder(run.pool).map(pitchLabel).join() === notes.map(pitchLabel).join()) return { ...run, id: preset.id };
  }
}

/** One sentence for a student whose instrument can play notes that the microphone cannot name. */
function micExplains({ instrument, ...preset }: Preset, transpose: number) {
  const side = instrument && !instrument.startsWith('vocal-') && microphoneMisses(preset, transpose);
  return side ? `The mic can’t hear notes this ${side}, but they’ll sound great on your ${instrumentName(instrument)}!` : undefined;
}

export interface FinishedRound {
  readonly challenge?: Words;
  readonly kind: RoundKind;
  readonly praise: string;
  readonly sentence: Words;
  readonly details: readonly (readonly [string, string])[];
  /** With every note asked, including those Adaptive added. */
  readonly preset: Preset;
  readonly tally: RoundTally;
  readonly signature: boolean;
  /** How the student answers now. Practice starts this way unless the rope says otherwise. */
  readonly way: Way;
  readonly notes: readonly NoteOffer[];
  readonly ways: readonly WayOffer[];
  /** Why there is no microphone offer, when these notes are the reason. */
  readonly micNote?: string;
  /** Concert to written, in semitones, so that a tapped note sounds like the student's instrument. */
  readonly transpose: number;
}
/** What the student chose. Nothing chosen means the same notes and the same way to answer. */
export interface NextRound { readonly notes?: NoteOffer; readonly way?: WayOffer }
export interface RoundContext {
  readonly player?: string;
  readonly session: Practice;
  /** The set a short run came from, when this round was one. */
  readonly whole?: Preset;
  /** This device and page can use the microphone. */
  readonly micHere: boolean;
  /** What `invitations` allows. Its rules decide which ways to answer may appear. */
  readonly steps: readonly Invitation[];
  readonly input: Readonly<{ mode: InputMode; selectedInstrument: { value: string }; mic: { transpositionOffset: string } }>;
  readonly signature: boolean;
  readonly points: string;
  readonly accuracy: string;
  readonly treats: number;
}
export function describeRound({ session, player, whole, micHere, steps, input, signature, points, accuracy, treats }: RoundContext, tally: RoundTally): FinishedRound {
  const { attempts, correct } = session, preset = session.activePreset, size = preset.pool.length;
  const kind = roundKind(attempts, correct), transpose = Number(input.mic.transpositionOffset);
  const chosen = practiceInstruments.find(item => item.value === input.selectedInstrument.value)!;
  const piano = chosen.value === 'piano', instrument = preset.instrument ?? chosen.instrument;
  const words = (mode: InputMode) => wayWords(mode, { piano, instrument });
  // Asked again when the notes change: the microphone and the fingering charts both have limits.
  const targetInput = (mode: InputMode): TargetInput => mode === 'mic' ? { micOffset: transpose }
    : mode === 'instrument' ? { chart: instrumentAvailability(chosen, preset).chart } : {};
  const suits = (mode: InputMode) => (next: Preset) => !sequenceProblem(next.pool, targetInput(mode)) && (mode === 'mic' ? microphoneHears(next, transpose)
    : mode === 'instrument' ? !instrumentAvailability(chosen, next).disabled
    : mode === 'names' ? next.pool.every(pitch => hasNameButton(next, pitch)) : true);
  const notes: NoteOffer[] = [], ways: WayOffer[] = [];
  let micNote: string | undefined;
  if (kind === 'strong') {
    const wider = whole ? [whole, ...moreNotes(whole)] : moreNotes(session.preset, preset.pool);
    notes.push(...wider.filter(suits(input.mode)).map(next => noteOffer(next === whole ? 'home' : 'more', next, size)));
    for (const { kind } of steps) if (kind !== 'notes') {
      const mode = kind === 'fingering' ? 'instrument' : 'mic';
      if (!suits(mode)(preset)) continue;
      const sings = !!preset.instrument?.startsWith('vocal-');
      ways.push({ kind, way: words(mode), suits: suits(mode),
        label: mode === 'mic' ? sings ? 'Sing them' : `My ${instrumentName(instrument)}` : piano ? 'Piano keys' : 'Fingerings',
        detail: mode === 'mic' ? 'With the mic' : 'Same notes' });
    }
    // Fingerings work wherever the student is, so an instrument's own come first and the microphone second.
    // Piano keys are not the fingerings of a voice or a wind instrument, so there the microphone comes first.
    const own = !piano || !preset.instrument || preset.instrument === 'keyboards';
    const place = (way: WayOffer) => way.kind === 'instrument' ? 1 : own ? 0 : 2;
    ways.sort((a, b) => place(a) - place(b));
    if (micHere && input.mode !== 'mic') micNote = micExplains(preset, transpose);
  } else if (kind === 'rough' || kind === 'between') {
    const run = trickyRun(session.preset, preset.pool, tally, targetInput(input.mode));
    if (run && (chosen.value !== 'trombone' || input.mode !== 'instrument' || suits(input.mode)(run))) notes.push(noteOffer('tricky', run, size));
  }
  const mode = tally.modes.size === 1 ? [...tally.modes][0]! : undefined;
  const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
  if (session instanceof Challenge) {
    const { rules, end, interrupted, qualified } = session;
    const elapsed = (Math.floor(session.activeMs) / 1000).toFixed(2);
    const result = rules.goal === 'timed' ? `${session.score.toFixed(2)} points` : `${correct} of ${rules.target} in ${elapsed} s`;
    const reason = end === 'partial' ? 'Round ended early' : end === 'timeout' ? 'Time’s up' : interrupted ? 'Paused during play'
      : !qualified && rules.goal === 'target' ? `Aim for ${rules.accuracyFloor}% accuracy` : '';
    const heading = reason ? `${reason} · Unranked` : rules.goal === 'target' ? 'Goal reached!' : 'Time’s up!';
    const details: [string,string][] = [
      ['Rules',describeRules(rules)], ['Preset',preset.name], ['Correct',String(correct)], ['Attempts',String(attempts)],
      ['Accuracy',accuracy], ['Best streak',String(session.bestStreak)], ['Active time',elapsed+' s'], ['Treats',String(treats)],
      ['Result',qualified ? 'Qualified' : heading],
    ];
    if (player) details.unshift(['Player',player]);
    if (!notes.length && !ways.length) notes.push(noteOffer('same', preset, size));
    const challenge: Words = rules.goal === 'target'
      ? ['Next, I’ll aim for ', { b: rules.target === 1 ? 'one correct note' : `${rules.target} correct notes` }, '.']
      : ['Next, I’ll try ', { b: `${rules.seconds} seconds` }, ' again.'];
    return { kind, challenge, praise: heading, preset, tally, notes, ways, micNote, way: words(input.mode), signature, transpose, details,
      sentence: [{b:result}, rules.goal === 'timed' ? ` · ${correct} correct` : '', ` · ${accuracy} accuracy`] };
  }
  return { kind, praise: praise(kind, correct === attempts), preset, tally, notes, ways, micNote, way: words(input.mode), signature, transpose,
    sentence: roundSentence({ attempts, correct, pool: size, preset, way: mode && words(mode), retries: session.continueAfter === 'correct' }),
    details: !attempts ? [] : [['Points', points], ['Accuracy', accuracy], ['Best streak', String(session.bestStreak)],
      session.auto ? ['Pace', `${session.beats} ${session.beats === 1 ? 'beat' : 'beats'} at ${session.auto.bpm} BPM`] : ['Average answer', seconds(session.responseTotalMs / attempts)],
      ['Practice time', seconds(session.activeMs)], ['Treats', String(treats)]] };
}
