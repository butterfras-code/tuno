/** Perform gives the music the height it has: bigger notes on a taller screen, but never so big that
 * a passage starts to scroll or its notes crowd each other. Counts keeps the size its boxes are made for. */
export function musicSize(passage: HTMLElement, strip: HTMLElement) {
  let on = false, now = '';
  function fit() {
    strip.style.removeProperty('--practice-note-scale');
    const style = getComputedStyle(strip), base = Number(style.getPropertyValue('--practice-note-scale')) || .6;
    const bar = strip.firstElementChild?.getBoundingClientRect().width ?? 0;
    // The densest bar needs this much width at full size. In a narrow bar, big notes would also crowd the meter.
    const needed = .76 * (Number.parseFloat(style.getPropertyValue('--passage-measure-width')) || 280);
    const spare = innerHeight - 650 - (passage.classList.contains('counts-hidden') ? 0 : 90);
    const size = on && bar ? Math.max(base, Math.min(1.4, base + Math.max(0, spare) * .0014, bar / needed, bar / 400)) : base;
    if (size > base) strip.style.setProperty('--practice-note-scale', size.toFixed(2));
    if (now === (now = `${strip.childElementCount} ${size.toFixed(2)}`)) return;
    for (const card of strip.children) card.dispatchEvent(new Event('music-size'));
  }
  addEventListener('resize', () => { if (on) fit(); });
  return (performing: boolean) => { on = performing; fit(); };
}
