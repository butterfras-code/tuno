import { preset, sizes, groups, type Config } from './config.ts';
import { classroom } from './classroom.ts';
import { response, probability } from './music.ts';
import { distribution } from './distribution.ts';

export const conditions = ['A', 'B', 'C', 'D', 'E'] as const;
export function comparisons(c: Config) {
  return conditions.map((id, i) => ({
    id,
    config: { ...c, legacy: id === 'A', switchScale: [1, 0, 1, 0.5, 2][i]! },
  }));
}
export function grid() {
  const cases: Record<string, Config> = {};
  for (const n of sizes)
    for (const { id, config } of comparisons(preset(n))) {
      for (const horizon of n === 50 ? [600, 1800] : [600])
        for (const speed of ['Classic', 'Steady'])
          for (const doghouse of [true, false]) {
            cases[[id, n, horizon / 60, speed, doghouse ? 'on' : 'off'].join('-')] = {
              ...config,
              horizon,
              speed,
              doghouse,
            };
          }
    }
  return cases;
}
export const tempos = [60, 80, 100, 120, 140, 160, 180];
export function prepared(c: Config, classes: number) {
  const rows = [...groups, '10–15 per minute'].map((group) => ({
    group,
    latencies: [] as number[],
    correct: tempos.map(() => 0),
  }));
  for (let i = 0; i < classes; i++) {
    for (const p of classroom({ ...c, seed: (c.seed + i) >>> 0 })) {
      // One trial per seat, same draw at each tempo. No switching, median pitch cost.
      const elapsed = response(p, c, 0, 60, 1).elapsed;
      const draw = p.responses();
      for (const row of [rows[p.group]!, ...(p.npm >= 10 && p.npm <= 15 ? [rows[5]!] : [])]) {
        row.latencies.push(elapsed);
        tempos.forEach((bpm, j) => {
          if (elapsed < 240000 / bpm && draw < probability(p, 1, bpm)) row.correct[j]!++;
        });
      }
    }
  }
  return rows.map(({ group, latencies: xs, correct }) => {
    const hist = Array<number>(41).fill(0);
    for (const x of xs) hist[Math.min(40, Math.floor(x / 150))]!++;
    return {
      group,
      hist,
      timing: distribution(xs),
      windows: tempos.map((bpm, i) => ({
        bpm,
        timely: xs.filter((x) => x < 240000 / bpm).length,
        correct: correct[i]!,
      })),
    };
  });
}
