import type { Preset } from '../domain/presets.ts';
import type { SurvivalView } from '../../../shared/classroom/survival.ts';
import { Doghouse } from './doghouse.ts';

/** How long scored answers stay closed when a turn replaces practice without the usual cue. */
export const HANDOFF_MS = 600;

/** Whether this student has free time in the round. Someone who is out always does. Everyone else gives practice up
 * as soon as the server names them next, and gets it back once their own four beats are over. */
export function canPractice(r: SurvivalView, name?: string) {
  const p = r.self,
    t = p && r.sides[p.team];
  if (!p || r.phase !== 'playing') return false;
  if (p.status === 'out') return true;
  return ['waiting', 'earned', 'returning'].includes(p.status) && t?.next !== name && t?.active !== name;
}

/**
 * Private practice for one student in one relay round. It lives in this page's memory, sends nothing and scores
 * nothing. `choice` is what the student decided. `question` is what is on screen now. Gameplay only ever clears the
 * second, so practice comes back by itself after a turn and stays away after a deliberate stop.
 */
export class WaitingPractice {
  choice: 'on' | 'off' | undefined;
  question: Doghouse | undefined;
  private session: Doghouse | undefined;
  private shown = -Infinity;
  private preset: Preset;
  private random: () => number;
  constructor(preset: Preset, random = Math.random) {
    this.preset = preset;
    this.random = random;
  }
  /** The student's own decision, from the button. Missed notes keep their place in review for the whole round. */
  choose(on: boolean) {
    this.choice = on ? 'on' : 'off';
    this.question = on ? (this.session ??= new Doghouse(this.preset, this.random)) : undefined;
  }
  /** Follow the game. `settled` holds an automatic return until the last result has been seen. */
  follow(available: boolean, settled: boolean, now: number) {
    if (this.question) this.shown = now;
    if (!available) this.question = undefined;
    else if (this.choice === 'on' && settled) this.question ??= this.session;
  }
  /** A tap or key meant for the practice note must not land on a scored note that has just replaced it. */
  handingOff(now: number) {
    return !this.question && now - this.shown < HANDOFF_MS;
  }
}
