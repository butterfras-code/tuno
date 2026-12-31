import { mixedOutput } from '../../shared/audio/mix.ts';
import { add, compare, fraction, toNumber } from '../../music/fraction.ts';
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

/** One measure of a plan on its own. A sound tied in from the measure before starts here with a fresh attack. */
export function measurePlan(plan: PlaybackPlan, puzzle: CraftPuzzle, measure: number): PlaybackPlan {
  const [count, value] = puzzle.score.measures[measure]!.meter, length = fraction(count, value);
  const from = measureOffset(puzzle.score, measure), back = fraction(-from[0], from[1]), until = add(from, length);
  const attacks = plan.attacks.flatMap((attack): PlaybackAttack[] => {
    // A written note never crosses a barline, so each segment belongs to one measure.
    const segments = attack.segments.filter(segment => compare(segment.start, from) >= 0 && compare(segment.start, until) < 0)
      .map(segment => ({ ...segment, start: add(segment.start, back) }));
    if (!segments.length) return [];
    const whole = segments.length === attack.segments.length;
    return [{ ...attack, start: segments[0]!.start, segments, duration: segments.reduce((sum, segment) => add(sum, segment.duration), fraction(0)),
      staccato: attack.staccato && segments.at(-1)!.duration === attack.segments.at(-1)!.duration,
      ...(whole ? {} : { articulation: compare(attack.start, from) >= 0 ? attack.articulation : undefined }) }];
  });
  return { attacks, length };
}

/** What a student played: each press where it really fell, and as long as it really was. */
export interface TakePlayback {
  /** Seconds from the first beat. An early start is below zero. */
  readonly presses: readonly { readonly down: number; readonly up: number }[];
  readonly duration: number;
}
export type Scheduled = { readonly duration: number; stop(): void };
/** The shortest press that can still be heard as a note. */
const shortestSound = 0.09;
/** Live taps and replay use the same pitch, independent of the target and the student's timing. */
function schedulePress(context: BaseAudioContext, sound: ToneSound, onset: number, until: number) {
  const gain = context.createGain(), release = Math.min(0.012, (until - onset) / 5), level = levels.mf / 2;
  gain.connect(mixedOutput(context));
  gain.gain.setValueAtTime(0, onset);
  gain.gain.linearRampToValueAtTime(level, onset + 0.004);
  gain.gain.setValueAtTime(level, until - release);
  gain.gain.linearRampToValueAtTime(0, until);
  const sources = [53, 65].map(note => createToneSource(context, noteFrequency(note), sound, gain, { startTime: onset, bloom: false }));
  let remaining = sources.length;
  for (const source of sources) {
    source.oscillator.onended = () => { source.dispose(); if (--remaining === 0) gain.disconnect(); };
    source.oscillator.start(onset); source.oscillator.stop(until);
  }
  return sources.map(source => source.oscillator);
}

export function soundPadPress(context: BaseAudioContext, sound: ToneSound) {
  const now = context.currentTime;
  schedulePress(context, sound, now, now + shortestSound);
}

/** Play a take back in one neutral tone, over the beat it was played to. Nothing is moved onto the beat. */
export function scheduleTakePlayback(context: BaseAudioContext, take: TakePlayback, meter: CraftPuzzle['meter'], bpm: number, sound: ToneSound, start: number): Scheduled {
  const voices: AudioScheduledSourceNode[] = [], output = mixedOutput(context), clicks = activityClickSettings();
  const lead = Math.max(0, ...take.presses.map(press => -press.down)), origin = start + lead;
  const timeline = createTimeline(origin);
  while (timeline.time < origin + take.duration - 0.000001) {
    voices.push(scheduleClick(context, timeline.next({ tempo: bpm, beats: meter === '6/8' ? 2 : Number(meter[0]), subdivision: 1 }), clicks, output).source);
  }
  let end = origin + take.duration;
  take.presses.forEach((press, i) => {
    const onset = origin + press.down, next = take.presses[i + 1];
    const until = Math.min(origin + Math.max(press.up, press.down + shortestSound), next ? origin + next.down : Infinity);
    if (until <= onset) return;
    end = Math.max(end, until);
    voices.push(...schedulePress(context, sound, onset, until));
  });
  return { duration: end - start, stop() { for (const voice of voices) { try { voice.stop(); } catch { /* Already ended. */ } } } };
}

export function scheduleCraftPlayback(context: BaseAudioContext, plan: PlaybackPlan, meter: CraftPuzzle['meter'], bpm: number, sound: ToneSound, start: number) {
  const voices: AudioScheduledSourceNode[] = [];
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
    voices.push(scheduleClick(context, pulse, clickSettings, output).source);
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
  let scheduled: Scheduled | undefined;
  function stop() {
    generation++;
    clearTimeout(timer); scheduled?.stop(); scheduled = undefined;
    const old = context; context = undefined;
    if (old) { old.onstatechange = null; void old.close().catch(() => {}); }
    onStop();
  }
  const play = (plan: PlaybackPlan, meter: CraftPuzzle['meter'], bpm: number, sound: ToneSound) =>
    run((audio, start) => scheduleCraftPlayback(audio, plan, meter, bpm, sound, start));
  /** Play whatever `schedule` puts on the audio clock. */
  async function run(schedule: (audio: AudioContext, start: number) => Scheduled) {
    stop();
    const token = generation;
    try {
      const audio = new AudioContext(); context = audio;
      await audio.resume();
      if (token !== generation) return;
      if (audio.state !== 'running') throw new Error('Audio could not start. Try Play again.');
      audio.onstatechange = () => { if (audio.state !== 'running' && token === generation) stop(); };
      scheduled = schedule(audio, audio.currentTime + 0.04);
      timer = setTimeout(stop, (scheduled.duration + 0.08) * 1000);
    } catch (error) { if (token === generation) { stop(); throw error; } }
  }
  return { play, run, stop };
}
