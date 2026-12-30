import type { Mood } from './commentary.ts';
import type { Speaker } from './scene.ts';

/** Steph and Carl talk in squeaks, one for each syllable, while the bubble has the words. This file decides which squeaks
 * and plays them. Nothing is recorded: each squeak is a short tone that slides up and down, with a little rasp. */
export interface Squeak {
  /** Milliseconds into the turn, and how long it lasts. */
  at: number; length: number;
  /** Where the pitch begins, its peak and where it ends, in hertz. */
  from: number; top: number; to: number;
  /** From 0 to 1. */
  loud: number;
}
/** Steph is quick and high. Carl is an octave lower and takes his time. Both stay softer than a note in the apps. */
export const registers = { steph: { hz: 1180, beat: 122, level: .05 }, carl: { hz: 580, beat: 148, level: .075 } } as const satisfies Record<Speaker, unknown>;
/** How a reaction changes the pitch, how far the pitch moves, and the time each squeak takes. */
const moods: Partial<Record<Mood, readonly [pitch: number, range: number, beat: number]>> = {
  dry: [.94, .45, 1.1], cheer: [1.09, 1.35, .92], protest: [1.05, 1.3, .95], skeptical: [.98, 1.1, 1.05], sly: [.95, .8, 1.08],
  hopeful: [1.05, 1.1, 1], down: [.96, .8, 1.05], startled: [1.14, 1.5, .85], asleep: [.88, .4, 1.3],
};
/** Close enough for a squirrel: every group of vowels, without a silent e. */
function syllables(word: string) {
  const letters = word.toLowerCase().replace(/[^a-z]/g, ''), groups = letters.match(/[aeiouy]+/g)?.length ?? 1;
  return Math.min(4, Math.max(1, groups - Number(/[^aeiouyl]es?$/.test(letters))));
}

/** The same line never sounds quite the same twice. `room` is how long the mouth moves. */
export function squeaks(who: Speaker, says: string, room: number, mood?: Mood, chance: () => number = Math.random): Squeak[] {
  const about = (value: number, part: number) => value * (1 + (chance() * 2 - 1) * part);
  const { hz, beat } = registers[who], [pitch, range, pace] = moods[mood!] ?? [1, 1, 1], voice = about(hz * pitch, .03), tempo = about(beat * pace, .08);
  // “(whistles, very sharp)” is something to do, not to say.
  if (says.startsWith('(')) return [{ at: 60, length: Math.min(900, room - 60), from: voice * 1.7, top: voice * 2.6, to: voice * 2.35, loud: .8 }];
  const found: Squeak[] = [], words = says.split(/\s+/).filter(word => /[a-z]/i.test(word));
  let at = 0;
  words.forEach((word, place) => {
    if (word.startsWith('…')) at += 220;
    const count = syllables(word), tune = about(1, .07 * range), shouted = /[A-Z]{2,}/.test(word), asked = /\?/.test(word), called = /!/.test(word);
    for (let i = 0; i < count; i++) {
      const last = i === count - 1, length = about(tempo * (shouted ? 1.15 : 1) * (last ? 1.08 : .94), .24);
      // People and squirrels both begin high and settle. A question goes up at the end instead.
      const base = about(voice * (1.05 - .1 * place / words.length) * (shouted ? 1.13 : 1) * (asked && last ? 1.12 : 1) * tune, .08 * range);
      found.push({ at, length: length * .72, from: base * .86, top: base * (1 + about(.2, .5) * range), to: base * (asked && last ? 1 + .3 * range : 1 - .16 * range), loud: about(shouted || called ? 1 : .8, .15) });
      at += length;
    }
    at += /[.?!…]$/.test(word) ? 190 : /[,:;]$/.test(word) ? 110 : about(30, .6);
  });
  // The last one ends with the mouth.
  const end = found.at(-1), fit = end ? Math.min(1.35, (room - 60) / (end.at + end.length)) : 1;
  return found.map(item => ({ ...item, at: 60 + item.at * fit, length: item.length * Math.min(1, fit) }));
}

/** One squeak on this audio clock. */
export function play(audio: BaseAudioContext, out: AudioNode, who: Speaker, { length, from, top, to, loud }: Squeak, now = audio.currentTime) {
  const tone = audio.createOscillator(), rasp = audio.createOscillator(), depth = audio.createGain(), soft = audio.createBiquadFilter(), volume = audio.createGain();
  const end = now + length / 1000, peak = now + length / 1000 * .35;
  tone.type = 'triangle';
  tone.frequency.setValueAtTime(from, now);
  tone.frequency.exponentialRampToValueAtTime(top, peak);
  tone.frequency.exponentialRampToValueAtTime(to, end);
  // A fast shake in the pitch makes it an animal and not a telephone.
  rasp.frequency.value = who === 'carl' ? 46 : 62;
  depth.gain.value = top * (length > 300 ? .008 : .035);
  rasp.connect(depth).connect(tone.frequency);
  soft.type = 'lowpass';
  soft.frequency.value = Math.min(3600, registers[who].hz * 3);
  volume.gain.setValueAtTime(0, now);
  volume.gain.linearRampToValueAtTime(registers[who].level * loud, now + .012);
  volume.gain.setTargetAtTime(0, peak, (end - peak) / 2.2);
  volume.gain.linearRampToValueAtTime(0, end + .03);
  tone.connect(soft).connect(volume).connect(out);
  for (const part of [tone, rasp]) { part.start(now); part.stop(end + .04); }
  tone.onended = () => { volume.disconnect(); };
}

/** Speakers for the booth, once a viewer has asked for sound. The host says how far into the turn it is, so a pause, a new
 * speed or a skip needs nothing here. */
export function voices() {
  /** One that comes this late was skipped, or the computer was busy. */
  const LATE = 140;
  let audio: AudioContext | undefined, said: object | undefined, waiting: Squeak[] = [];
  return {
    sound(on: boolean) {
      if (on) { audio ??= new AudioContext(); void audio.resume().catch(() => {}); }
      else { void audio?.close().catch(() => {}); audio = undefined; }
    },
    /** `turn` stands for the line that is being said, and `time` counts from its beginning. */
    say(turn: object, who: Speaker, says: string, time: number, room: number, mood?: Mood) {
      if (!audio) return;
      if (turn !== said) { said = turn; waiting = squeaks(who, says, room, mood); }
      while (waiting[0] && waiting[0].at <= time) {
        const next = waiting.shift()!;
        if (time - next.at < LATE && audio.state === 'running') play(audio, audio.destination, who, next);
      }
    },
  };
}
