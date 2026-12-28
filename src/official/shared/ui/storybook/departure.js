// The yard pans left. In body space a planted paw must move right by exactly
// the distance travelled. Choose its next contact at midstance and ease to
// that spot while airborne, even while the stride is still accelerating.
export function departure(ms, speed, length, stance, start) {
  const period = length / speed;
  const distance = t => speed * (t < 420 ? t * t / 840 : t - 210);
  const x = distance(ms);
  const phase = start + ms / period;
  const plant = (p, initial, neutral) => {
    const time = ms - (p - Math.floor(p)) * period;
    const at = t => t < 0.16 * period ? initial : neutral - distance(t + stance * period / 2);
    const swing = Math.max(0, (p - Math.floor(p) - stance) / (1 - stance));
    const from = at(time), to = at(time + period);
    return x + from + (to - from) * swing * swing * (3 - 2 * swing);
  };
  return { x, phase, plant };
}
