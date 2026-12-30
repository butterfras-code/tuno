import type { Speaker } from './scene.ts';

/** How Steph and Carl say a line, worked out from its words alone. Nobody has to mark anything in the script. The sound in
 * voices.ts and the mouths both follow the same syllables. */
export interface Syllable {
  /** Milliseconds into the turn, and how long it lasts. */
  at: number; length: number;
  /** Where the pitch begins, its peak and where it ends, in semitones from the middle of the voice. */
  from: number; top: number; to: number;
  /** The shape of the mouth. */
  vowel: Vowel;
  /** 1 is an ordinary word that matters. */
  loud: number;
  /** The first one in its word. */
  begins: boolean;
  /** What comes after it: the rest of the word, the next word, a pause or nothing at all. */
  then: 'more' | 'word' | 'pause' | 'end';
}
export type Vowel = 'a' | 'e' | 'i' | 'o' | 'u' | 'y';

/** Before the first syllable, in milliseconds, and a syllable of ordinary length for each of them. */
const LEAD = 50, beats = { steph: 138, carl: 158 } as const satisfies Record<Speaker, number>;
/** How much of the melody they use. Justin chose this by ear. */
const VARIETY = .8, LOWEST = -11, HIGHEST = 17;
/** Every pause inside a line gives it this much longer. */
const PAUSE = 170;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
/** Words that carry little meaning, so the voice passes over them. */
const small = new Set('a an the this that these those i you he she it we they me him her us them my your his its our their and or but so if as at by for from in into of off on out over to up with is am are was were be been do does did has have had can could will would must may some i’m i’ll i’d i’ve it’s he’s she’s we’re they’re you’re that’s there’s what’s that’ll they’ll y’all when unless just than then gonna like'.split(' '));
const asking = new Set(['what', 'why', 'how', 'who', 'where', 'when', 'which', 'what’s', 'where’s', 'who’s', 'how’s']);
/** A question may begin with one of these: “But why?” */
const openers = new Set(['but', 'so', 'and', 'well', 'oh', 'wait', 'hey', 'carl', 'steph']);
const plain = (word: string) => word.toLowerCase().replace(/'/g, '’').replace(/[^a-z’-]/g, '').replace(/^[’-]+|[’-]+$/g, '');
const inCapitals = (word: string) => /[A-Z]{2,}/.test(word);

/** Close enough for a squirrel: every group of vowels, without a silent e. */
function syllables(word: string) {
  const letters = word.toLowerCase().replace(/[^a-z]/g, ''), groups = letters.match(/[aeiouy]+/g)?.length ?? 1;
  return clamp(groups - Number(/[^aeiouyl]es?$/.test(letters)), 1, 4);
}
/** Which syllable is the strong one: the first, unless the word has a common beginning or ending that moves it. */
function strong(word: string, count: number) {
  if (count < 2) return 0;
  if (/(tion|sion|ic|ity)$/.test(word)) return Math.max(0, count - (word.endsWith('ity') ? 3 : 2));
  return Number(/^(a(?!nd|ft|ll|ny|pp)|be|re(?!st)|de|en(?!d)|ex|sur|for(?=g)|un|per(?=f)|dis)[a-z]/.test(word));
}
/** The words between two pauses belong together. */
function phrases(says: string) {
  const found: string[][] = [[]];
  for (const word of says.split(/\s+/)) {
    if (!/[a-z0-9]/i.test(word)) continue;
    found.at(-1)!.push(word);
    if (/[.?!…,:;][”’"')]*$/.test(word)) found.push([]);
  }
  return found.filter(words => words.length);
}
/** What the pauses inside a line add to it, in milliseconds. */
export const pausing = (says: string) => PAUSE * Math.max(0, phrases(says).length - 1);

/** “(whistles, very sharp)” is something to do, not to say. */
export const whistled = (says: string) => says.startsWith('(');

/** The pitch follows the words, as it does when people talk. A word in capitals takes the emphasis and what comes after it
 * drops. Otherwise the last word that means something takes it. The mark at the end decides how the phrase ends. The same
 * line never sounds quite the same twice. `room` is how long there is to say it. */
export function speech(who: Speaker, says: string, room: number, chance: () => number = Math.random): Syllable[] {
  if (whistled(says)) return [{ at: LEAD + 10, length: Math.min(920, room - LEAD - 10), from: 0, top: 0, to: 0, vowel: 'u', loud: .6, begins: true, then: 'end' }];
  const about = (part: number) => (chance() * 2 - 1) * part;
  const muttered = !/[A-Z]/.test(says), all = phrases(says);
  // Before and after each one is a rest, counted in beats like its length.
  const found: (Syllable & { before: number; rest: number })[] = [];
  all.forEach((words, place) => {
    const names = words.map(plain), mark = words.at(-1)!.match(/[.?!…,:;]/g)?.at(-1) ?? '.', trails = mark === '…', excited = mark === '!';
    // “So, Carl, why?” asks why, however many commas come first.
    let start = place;
    while (start && /[,:;]$/.test(all[start - 1]!.at(-1)!)) start--;
    const opening = (list: readonly string[]) => list.find(word => !openers.has(word)) ?? list[0]!;
    const wondering = mark === '?' && (asking.has(opening(names)) || asking.has(opening(all.slice(start, place + 1).flat().map(plain)))), rising = mark === '?' && !wondering;
    const capitals = words.map(inCapitals), matters = names.map((word, i) => capitals[i]! || !small.has(word) && !asking.has(word));
    const focus = [capitals.lastIndexOf(true), matters.lastIndexOf(true), words.length - 1].find(index => index >= 0)!;
    const range = (muttered ? .35 : 1) * (excited ? 1.25 : 1) * (trails ? .6 : 1), base = (muttered ? -2.5 : 0) + Number(excited) - Math.min(2, place * .6);
    const pitch = (value: number) => clamp((value * range + base + about(.55)) * VARIETY, LOWEST, HIGHEST);
    words.forEach((word, i) => {
      const name = names[i]!, count = syllables(word), stress = Math.min(count - 1, strong(name, count)), capital = capitals[i]!, focal = i === focus, later = i > focus;
      const vowels = name.match(/[aeiouy]+/g);
      for (let part = 0; part < count; part++) {
        const stressed = part === stress, ends = part === count - 1, last = ends && i === words.length - 1;
        // A phrase drifts down, and small words sit a little under the others.
        const level = (capital ? 1 : 1.2 - 3.4 * (words.length > 1 ? i / (words.length - 1) : .5) - (matters[i] || asking.has(name) ? 0 : .8)) - (later ? 1.5 : 0);
        const push = !stressed ? capital ? 3.5 : 0 : capital ? 8.5 : focal ? 5.6 : matters[i] && !later ? 3 : asking.has(name) ? wondering ? 4.5 : 1.5 : .4;
        let from = level + push * .35, top = level + push, to = level + push * .3;
        if (rising) {
          if (focal || later) {
            if (capital) to = top - 2;
            else { from -= 2.5; top -= 2.5; to -= 1; }
            if (later) { const past = (i - focus) / (words.length - focus); from += past * 4; top += past * 5; to += past * 5; }
          }
          if (last) { to = Math.max(top, 3) + 5; top = (from + to) / 2; }
        } else if (last) to = /[,:;]/.test(mark) ? level + 3 : trails ? level - .5 : wondering ? level - 1.5 : -6;
        const length = (stressed ? matters[i] ? 1.12 : .86 : .74) * (capital ? stressed ? 1.5 : 1.15 : focal && stressed ? 1.1 : 1) * (last ? trails ? 1.35 ** 2 : 1.35 : 1) * (1 + about(.1));
        found.push({
          at: 0, length, from: pitch(from), top: pitch(top), to: pitch(to), vowel: (vowels?.[part]?.[0] ?? 'e') as Vowel,
          loud: (!stressed ? .72 : capital ? 1.35 : focal ? 1.12 : matters[i] ? 1 : .72) * (muttered ? .75 : 1),
          begins: !part, then: last ? place === all.length - 1 ? 'end' : 'pause' : ends ? 'word' : 'more',
          before: word.startsWith('…') && !part ? 1.4 : 0,
          rest: last ? place === all.length - 1 ? 0 : /[,:;]/.test(mark) ? 1.4 : trails ? 2.3 : 2 : ends ? .24 : 0,
        });
      }
    });
  });
  // The last one ends just before the mouth has to stop.
  const total = found.reduce((sum, { before, length, rest }) => sum + before + length + rest, 0), beat = Math.min(1.2 * beats[who], (room - LEAD - 20) / total);
  let at = LEAD;
  return found.map(({ before, rest, length, ...syllable }) => {
    at += before * beat;
    const placed = { ...syllable, at, length: length * beat };
    at += (length + rest) * beat;
    return placed;
  });
}

/** Between two syllables that touch, the mouth does not quite shut. */
const SEAM = .18;
/** From 0 to 1, how far the mouth is open this many milliseconds into the turn. */
export function opening(line: readonly Syllable[], time: number) {
  const index = line.findIndex(({ at, length }) => time < at + length), now = line[index];
  if (!now) return 0;
  const seam = line[index - 1]?.then === 'pause' || !index ? 0 : SEAM;
  // It stays there on the way to the next word, and shut in a pause.
  if (time < now.at) return seam;
  const wide = Math.min(1, now.loud * .75), peak = .4, part = (time - now.at) / now.length, [low, along] = part < peak ? [seam, part / peak] : [now.then === 'pause' || now.then === 'end' ? 0 : SEAM, (1 - part) / (1 - peak)];
  return low + (wide - low) * (1 - Math.cos(Math.PI * along)) / 2;
}
