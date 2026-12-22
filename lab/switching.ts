import type { Student } from './behavior.ts';
import type { Config } from './config.ts';

export const tasks = ['Watching', 'Prepared', 'Private', 'Recovery', 'Distracted'];
// Capture BEFORE production cancels practice. Do not infer the prior task
// from the waiting screen displayed during the handoff.
export function notice(s: Student, now: number, c: Config, advance: boolean) {
  const { activity, engagement: focus, p } = s;
  const interrupted = Number.isFinite(s.due);
  const recognized = advance && p.switching() < (activity === 'away' ? p.awareness : focus);
  const task =
    activity === 'away'
      ? 4
      : activity === 'doghouse'
        ? 3
        : activity === 'practice'
          ? 2
          : now - s.lastMusic < 1000 && s.scores.practice.attempts > 0
            ? 2
            : recognized
              ? 1
              : 0;
  const draw = p.switching();
  const fraction = interrupted ? 0.5 + 0.5 * draw : draw;
  const cost = Math.round(
    c.switchScale * (c.switchMin[task]! + fraction * (c.switchMax[task]! - c.switchMin[task]!)),
  );
  return { at: now, advance, recognized, task, interrupted, focus, cost };
}
export type Notice = ReturnType<typeof notice>;
export function transition(n: Notice, opens: number, away: boolean) {
  const available = n.advance ? Math.max(0, opens - n.at) : 0;
  const credit = n.recognized ? Math.min(available, n.cost) : 0;
  // If attention returned on its own, don't charge the original distraction again.
  const residual = n.task === 4 && !away && !n.recognized ? 0 : n.cost - credit;
  return { ...n, available, credit, residual };
}
