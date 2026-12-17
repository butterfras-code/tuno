// Keep the standard attack through 50%. Above halfway, extend the beep as
// well as raising its gain so small speakers can deliver more sustained sound.
export function beepHold(accent: boolean, part: number, volume: number) {
  const base = accent ? 0.024 : part === 0 ? 0.016 : 0.009;
  return base * (1 + Math.max(0, volume - 50) / 25);
}
