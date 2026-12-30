import words from './commentary.json' with { type: 'json' };
import type { Moment, Speaker } from './scene.ts';

/** What Steph and Carl say in Watch. The words are in commentary.json and `npm run commentary` edits them.
 *
 * A demonstration owns its takes. A take has the lines before it and the lines after it, written to go together. A break is
 * put together when it happens: what they say after the last demonstration, then what they say before the next one. So a
 * new order, a shuffle or a skipped demonstration never leaves them talking about the wrong thing. */
export const moods = ['dry', 'cheer', 'protest'] as const;
export type Mood = typeof moods[number];
export interface Turn {
  who: Speaker;
  /** Without words it is a look. */
  says?: string;
  /** How they both take it. */
  mood?: Mood;
  /** The mood changes to this halfway, for someone who catches himself. */
  then?: Mood;
  /** Seconds on top of the time it takes to read. */
  extra?: number;
}
/** With a pace under 1 everything in it takes longer. */
export interface Conversation { turns: readonly Turn[]; pace?: number }
export interface Take { before: Conversation; after?: Conversation }
export interface Commentary {
  /** For the banner: a plain sentence or two in the hushed voice of a golf commentator. The jokes stay with the squirrels. */
  about: string;
  takes: readonly Take[];
}
export const commentary = words as Readonly<Record<string, Commentary>>;

export const limits = { line: 41, about: 69, pace: [.6, 1.4], extra: [-1, 4] } as const;

// ── Time, in milliseconds at normal speed ──
const START = 300, BREATH = 450, LOOK = 1200, END = 350;
/** Finding the bubble, and then reading it. */
const reading = (words: string) => 1000 + 42 * words.length;
export const turnTime = ({ says, extra = 0 }: Turn, pace = 1) => Math.max(600, (says ? reading(says) : LOOK) / pace + extra * 1000);

export interface Coming { title: string; about: string }
export interface Cue { turn: Turn; part: 'before' | 'after'; from: number; to: number }
export interface Break { cues: readonly Cue[]; coming: Coming; /** The banner is there from here on. */ banner: number; length: number }

export function planBreak(after: Conversation | undefined, before: Conversation, coming: Coming): Break {
  const cues: Cue[] = [];
  let at = START;
  const talk = (part: Cue['part'], { turns, pace }: Conversation) => {
    for (const turn of turns) { const from = at; at += turnTime(turn, pace); cues.push({ turn, part, from, to: at }); }
  };
  if (after?.turns.length) { talk('after', after); at += BREATH; }
  const banner = at - (after?.turns.length ? BREATH : 0) + 100;
  talk('before', before);
  // However short the talk, the banner stays long enough to read.
  return { cues, coming, banner, length: Math.max(at, banner + reading(coming.title + coming.about)) + END };
}

export function momentAt({ cues, coming, banner, length }: Break, time: number): Moment {
  const cue = cues.find(({ from, to }) => time >= from && time < to), next = time < banner ? undefined : coming;
  const rest = { ...(next ? { banner: next } : {}), done: time >= length };
  if (!cue) return { speaker: 'none', line: '', voice: 'none', ...rest };
  const { who, says = '', mood, then } = cue.turn, half = (cue.from + cue.to) / 2;
  const now = then && time >= half ? then : mood;
  return {
    speaker: says ? who : 'none', line: says, ...(now ? { mood: now } : {}), ...rest,
    // The mouth stops before the bubble does.
    voice: says && time < Math.min(cue.to - 400, cue.from + 350 + 45 * says.length) ? who : 'none',
  };
}

/** Keeps track of the takes. A demonstration that comes round again gets its next one. */
export function commentator(all = commentary) {
  const takes = new Map<string, number>();
  let introduced = '';
  const next = (id: string) => { takes.set(id, (takes.get(id) ?? -1) + 1); };
  const take = (id: string) => { const list = all[id]!.takes; return list[takes.get(id)! % list.length]!; };
  return {
    knows: (id: string) => Boolean(all[id]),
    /** The break before `id`, after `last` played to its end. */
    between({ id, title }: { id: string; title: string }, last?: string): Break {
      const known = last !== undefined && all[last] ? last : undefined;
      // What they say afterwards goes with what they said before it. They may not have introduced it at all.
      if (known && known !== introduced) next(known);
      const after = known ? take(known).after : undefined;
      next(id);
      introduced = id;
      return planBreak(after, take(id).before, { title, about: all[id]!.about });
    },
  };
}

/** What is wrong with it, in words for whoever is writing. An empty list means it can be used. */
export function problems(all: Readonly<Record<string, Commentary>>, ids: readonly string[]): string[] {
  const found: string[] = [], seen = new Map<string, string>();
  const between = (value: unknown, [low, high]: readonly [number, number]) => value === undefined || typeof value === 'number' && value >= low && value <= high;
  for (const id of ids) if (!all[id]) found.push(`${id}: nobody has written anything yet`);
  for (const [id, { about, takes }] of Object.entries(all)) {
    if (!ids.includes(id)) found.push(`${id}: there is no such demonstration`);
    if (!about.trim()) found.push(`${id}: the banner needs a description`);
    if (about.length > limits.about) found.push(`${id}: the banner is ${about.length - limits.about} too long`);
    if (!takes.length) found.push(`${id}: needs a take`);
    takes.forEach((take, index) => {
      if (!take.before.turns.length) found.push(`${id}, take ${index + 1}: needs a line before it`);
      for (const part of ['before', 'after'] as const) {
        const talk = take[part];
        if (!talk) continue;
        if (!between(talk.pace, limits.pace)) found.push(`${id}, take ${index + 1}, ${part}: the pace is out of range`);
        for (const { who, says, mood, then, extra } of talk.turns) {
          const where = `${id}, take ${index + 1}, ${part}: “${says ?? 'a look'}”`;
          if (who !== 'steph' && who !== 'carl') found.push(`${where} belongs to nobody`);
          if ([mood, then].some(item => item !== undefined && !moods.includes(item))) found.push(`${where} has an unknown mood`);
          if (!between(extra, limits.extra)) found.push(`${where} has too much or too little extra time`);
          if (says === undefined) continue;
          if (!says.trim()) found.push(`${where} is empty`);
          if (says.length > limits.line) found.push(`${where} is ${says.length - limits.line} too long`);
          if (seen.has(says)) found.push(`${where} is also in ${seen.get(says)}`);
          seen.set(says, id);
        }
      }
    });
  }
  return found;
}
