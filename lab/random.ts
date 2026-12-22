// FNV-1a stream keys, Mulberry32 draws. No shared global RNG.
export function stream(...keys: (string | number)[]) {
  let a = 2166136261;
  for (const c of keys.join('/')) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export type Draw = ReturnType<typeof stream>;
export function choose(weights: number[], draw: Draw) {
  let x = draw() * 100;
  return weights.findIndex((w) => (x -= w) < 0);
}
export const clamp = (x: number) => Math.min(1, Math.max(0, x));

export function normal(draw: Draw) {
  return Math.sqrt(-2 * Math.log(1 - draw())) * Math.cos(2 * Math.PI * draw());
}
