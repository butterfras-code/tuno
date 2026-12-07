import { generateYard, yards } from '../src/apps/tunotes/engine/yard-sweeper.ts';

let seed = 20261206;
const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
const rows = [];
for (const [size, { width }] of Object.entries(yards)) {
  for (const difficulty of ['Easy', 'Normal', 'Hard']) {
    const row = { size, difficulty };
    for (const [location, first] of Object.entries({
      corner: 0, edge: Math.floor(width / 2), center: Math.floor(width / 2) * (width + 1),
    })) {
      const samples = [];
      for (let i = 0; i < 300; i++) {
        const start = performance.now();
        generateYard(size, difficulty, first, random);
        samples.push(performance.now() - start);
      }
      samples.sort((a, b) => a - b);
      row[location + ' p95 (ms)'] = samples[284].toFixed(3);
      row[location + ' max (ms)'] = samples.at(-1).toFixed(3);
    }
    rows.push(row);
  }
}
console.table(rows);
