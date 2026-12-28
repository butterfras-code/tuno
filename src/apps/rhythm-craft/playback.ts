import { mixedOutput } from '../../shared/audio/mix.ts';
import { add, compare, toNumber } from '../../music/fraction.ts';
import type { Fraction } from '../../music/fraction.ts';
import { deriveScore } from '../../music/score.ts';
import { TONE_SOUNDS, type ToneSound } from '../../music/tone-sounds.ts';
import { noteFrequency } from '../../music/pitch.ts';
import { createTimeline } from '../../music/rhythm.ts';
import { scheduleClick } from '../../shared/audio/click.ts';
import { activityClickSettings } from '../../shared/audio/click-preferences.ts';
import { createToneSource } from '../../shared/audio/tone.ts';
import { writtenToConcert } from '../tunotes/domain/presets.ts';
import { measureOffset, placedEventDuration, type CraftPuzzle, type DynamicMark, type EventExpression, type WorkspaceState } from './model.ts';

export { TONE_SOUNDS };
export interface PlaybackSegment { readonly start: Fraction; readonly duration: Fraction; readonly dynamic: DynamicMark }
export interface PlaybackAttack {
  readonly start: Fraction;
  duration: Fraction;
  readonly articulation?: EventExpression['articulation'];
  readonly segments: PlaybackSegment[];
  /** Sounding pitch as a MIDI note, in melodic mode. A rhythm-only attack has none. */
  readonly concert?: number;
  staccato: boolean;
}
export interface PlaybackPlan { readonly attacks: readonly PlaybackAttack[]; readonly length: Fraction }

/** Incomplete responses retain their actual positions; unfilled slots stay silent. */
export function craftPlaybackPlan(puzzle: CraftPuzzle, workspace?: WorkspaceState): PlaybackPlan {
  const derived = deriveScore(puzzle.score);
  const events = workspace ? workspace.events.map(event => ({
    id: event.id, kind: event.kind,
    start: add(measureOffset(puzzle.score, event.measure), event.start),
    duration: placedEventDuration(event), expression: event as EventExpression, pitch: event.pitch,
  })) : derived.symbols.map(symbol => ({
    id: symbol.source.id, kind: symbol.source.kind, start: symbol.start,
    duration: symbol.duration, expression: puzzle.expressions[symbol.source.id] ?? {},
    pitch: puzzle.melody?.pitches[symbol.source.id],
  }));
  events.sort((a, b) => compare(a.start, b.start));
  const ties = workspace ? new Map(workspace.ties.map(tie => [tie.fromId, tie.toId])) :
    new Map(derived.symbols.flatMap((symbol, i) => symbol.source.tieNext ? [[symbol.source.id, derived.symbols[i + 1]!.source.id]] : []));
  const attacks: PlaybackAttack[] = [];
  let dynamic: DynamicMark = 'mf';
  let previous: typeof events[number] | undefined;
  for (const event of events) {
    dynamic = event.expression.dynamic ?? dynamic;
    if (event.kind === 'note') {
      const segment = { start: event.start, duration: event.duration, dynamic };
      const tied = previous?.kind === 'note' && ties.get(previous.id) === event.id &&
        compare(add(previous.start, previous.duration), event.start) === 0;
      if (tied) {
        const attack = attacks.at(-1)!;
        attack.duration = add(attack.duration, event.duration);
        attack.segments.push(segment);
        attack.staccato = event.expression.articulation === 'staccato';
      } else attacks.push({ start: event.start, duration: event.duration,
        articulation: event.expression.articulation, segments: [segment], staccato: event.expression.articulation === 'staccato',
        ...(puzzle.melody && event.pitch ? { concert: writtenToConcert(event.pitch, puzzle.melody.range.transpose) } : {}) });
    }
    previous = event;
  }
  return { attacks, length: derived.length };
}

/** Each dynamic doubles the one below it (6 dB), so a change is easy to hear. An accented f, at three times its level,
 * still leaves headroom. */
export const levels: Record<DynamicMark, number> = { p: 0.035, mp: 0.07, mf: 0.14, f: 0.28 };
/** Tempo is the grouped pulse: a dotted quarter in 6/8, otherwise a quarter. */
export function playbackSeconds(value: Fraction, meter: CraftPuzzle['meter'], bpm: number): number {
  return toNumber(value) / (meter === '6/8' ? 3 / 8 : 1 / 4) * 60 / bpm;
}

export function scheduleCraftPlayback(context: BaseAudioContext, plan: PlaybackPlan, meter: CraftPuzzle['meter'], bpm: number, sound: ToneSound, start: number) {
  const voices: OscillatorNode[] = [];
  const seconds = (value: Fraction) => playbackSeconds(value, meter, bpm);
  // Keep the beat audible through rests and unfinished response slots, using
  // the same grouped pulse and audio clock as the rhythm (two beats in 6/8).
  const timeline = createTimeline(start);
  const duration = seconds(plan.length);
  const beats = meter === '6/8' ? 2 : Number(meter[0]);
  const output = mixedOutput(context);
  const clickSettings = activityClickSettings();
  while (timeline.time < start + duration - 0.000001) {
    const pulse = timeline.next({ tempo: bpm, beats, subdivision: 1 });
    voices.push(scheduleClick(context, pulse, clickSettings, output).oscillator);
  }
  for (const attack of plan.attacks) {
    const gain = context.createGain();
    gain.connect(output);
    const onset = start + seconds(attack.start);
    // Balanced F3/F4 octaves share one envelope; split the existing level so
    // adding the second pitch preserves playback headroom and dynamics.
    // A melody sounds its one written pitch at concert pitch, with the whole level.
    const notes = attack.concert === undefined ? [53, 65] : [attack.concert];
    const sources = notes.map(note => createToneSource(context, noteFrequency(note), sound, gain, { startTime: onset, bloom: false }));
    const last = attack.segments.at(-1)!;
    const end = start + seconds(add(last.start, last.duration)) -
      (attack.staccato ? seconds(last.duration) * 0.54 : 0);
    const release = Math.min(0.012, (end - onset) / 5);
    gain.gain.setValueAtTime(0, onset);
    for (const [i, segment] of attack.segments.entries()) {
      const time = start + seconds(segment.start);
      const level = levels[segment.dynamic] / notes.length;
      if (i === 0) {
        const accented = attack.articulation === 'accent';
        const peak = level * (accented ? 3 : 1);
        gain.gain.linearRampToValueAtTime(peak, onset + 0.004);
        if (accented) {
          // A distinct front peak, then return to the written dynamic. Scale
          // the envelope for short notes and never carry it into a tied member.
          const firstDuration = seconds(segment.duration);
          gain.gain.setValueAtTime(peak, onset + Math.min(0.035, firstDuration * 0.2));
          gain.gain.linearRampToValueAtTime(level, Math.min(onset + Math.min(0.14, firstDuration * 0.8), end - release));
        }
      } else gain.gain.linearRampToValueAtTime(level, time + 0.004);
    }
    gain.gain.setValueAtTime(levels[last.dynamic] / notes.length, end - release);
    gain.gain.linearRampToValueAtTime(0, end);
    let remaining = sources.length;
    for (const source of sources) {
      source.oscillator.onended = () => {
        source.dispose();
        if (--remaining === 0) gain.disconnect();
      };
      source.oscillator.start(onset); source.oscillator.stop(end);
      voices.push(source.oscillator);
    }
  }
  return { duration, stop() { for (const voice of voices) { try { voice.stop(); } catch { /* Already ended. */ } } } };
}

export function createCraftPlayer(onStop: () => void) {
  let context: AudioContext | undefined;
  let generation = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let scheduled: ReturnType<typeof scheduleCraftPlayback> | undefined;
  function stop() {
    generation++;
    clearTimeout(timer); scheduled?.stop(); scheduled = undefined;
    const old = context; context = undefined;
    if (old) { old.onstatechange = null; void old.close().catch(() => {}); }
    onStop();
  }
  async function play(plan: PlaybackPlan, meter: CraftPuzzle['meter'], bpm: number, sound: ToneSound) {
    stop();
    const token = generation;
    try {
      const audio = new AudioContext(); context = audio;
      await audio.resume();
      if (token !== generation) return;
      if (audio.state !== 'running') throw new Error('Audio could not start. Try Play again.');
      audio.onstatechange = () => { if (audio.state !== 'running' && token === generation) stop(); };
      scheduled = scheduleCraftPlayback(audio, plan, meter, bpm, sound, audio.currentTime + 0.04);
      timer = setTimeout(stop, (scheduled.duration + 0.08) * 1000);
    } catch (error) { if (token === generation) { stop(); throw error; } }
  }
  return { play, stop };
}
