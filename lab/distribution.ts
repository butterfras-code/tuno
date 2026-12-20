import { sum } from './config.ts';
export function distribution(xs: number[]) {
  const sorted = xs.toSorted((a, b) => a - b);
  const q = (p: number) => {
    const i = (xs.length - 1) * p,
      a = sorted[Math.floor(i)]!,
      b = sorted[Math.ceil(i)]!;
    return xs.length ? a + (b - a) * (i - Math.floor(i)) : null;
  };
  return {
    n: xs.length,
    mean: xs.length ? sum(xs) / xs.length : null,
    p10: q(0.1),
    median: q(0.5),
    p90: q(0.9),
    max: q(1),
  };
}
