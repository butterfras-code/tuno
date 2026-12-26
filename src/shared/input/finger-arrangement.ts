export type FingerSize = { x: number; y: number };

export function fitFingerArrangement(width: number, height: number, along: number, across: number, spacing: number, requested: number | FingerSize, targetSize = 64) {
  // Retain full-size pads before compressing the preset spacing on small screens.
  const step = Math.max(targetSize, Math.min(spacing, along ? (width - targetSize) / along : Infinity, across ? (height - targetSize) / across : Infinity));
  const baseWidth = targetSize + along * step, baseHeight = targetSize + across * step;
  const maximum = Math.max(0, Math.min(width / baseWidth, height / baseHeight));
  const size = typeof requested === 'number' ? { x: requested, y: requested } : requested;
  const scaleX = Math.min(size.x, width / baseWidth), scaleY = Math.min(size.y, height / baseHeight);
  // Numeric callers retain the original proportional fit.
  const scale = Math.min(size.x, size.y, maximum);
  return { step, scale, scaleX: typeof requested === 'number' ? scale : scaleX, scaleY: typeof requested === 'number' ? scale : scaleY, maximum, baseWidth, baseHeight };
}

export type FingerPosition = { x: number; y: number };
const bounded = (value: number) => Math.max(0, Math.min(1, value));
export function fingerArrangementOffset(width: number, height: number, handWidth: number, handHeight: number, position: FingerPosition) {
  return { x: (bounded(position.x) - 0.5) * Math.max(0, width - handWidth), y: (bounded(position.y) - 0.5) * Math.max(0, height - handHeight) };
}

/** Lays out the usual arrangement in whatever space the panel has, where no host docks the hand. `held` keeps pads still under fingers. */
export function fingerArrangement(node: HTMLElement, held: () => boolean) {
  let requested: FingerSize = { x: 1, y: 1 }, spacing = 84, frame = 0, position: FingerPosition = { x: 0.5, y: 0.5 };
  const fit = () => {
    frame = 0;
    if (!node.isConnected) return;
    const rect = node.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    if (node.hasAttribute('data-docked') || held()) return;
    const style = getComputedStyle(node);
    const widthSpan = Number(style.getPropertyValue('--layout-width'));
    const heightSpan = Number(style.getPropertyValue('--layout-height'));
    const targetSize = Number(style.getPropertyValue('--finger-target-size')) || 64;
    const geometry = fitFingerArrangement(rect.width, rect.height, widthSpan, heightSpan, spacing, requested, targetSize);
    node.style.setProperty('--hand-scale', String(geometry.scale));
    node.style.setProperty('--finger-step', `${geometry.step}px`);
    // Keep each graphic proportional; the remaining extent becomes space between pads.
    const padSize = targetSize * geometry.scale;
    node.style.setProperty('--finger-step-x', `${widthSpan ? (geometry.baseWidth * geometry.scaleX - padSize) / widthSpan : 0}px`);
    node.style.setProperty('--finger-step-y', `${heightSpan ? (geometry.baseHeight * geometry.scaleY - padSize) / heightSpan : 0}px`);
    const offset = fingerArrangementOffset(rect.width, rect.height, geometry.baseWidth * geometry.scaleX, geometry.baseHeight * geometry.scaleY, position);
    node.style.setProperty('--hand-offset-x', `calc(${offset.x}px / var(--play-scale, 1))`);
    node.style.setProperty('--hand-offset-y', `calc(${offset.y}px / var(--play-scale, 1))`);
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(fit); };
  const observer = new ResizeObserver(schedule); observer.observe(node);
  window.addEventListener('resize',schedule);
  return {
    update(scale: FingerSize, step: number, placement: FingerPosition) { requested = scale; spacing = step; position = { ...placement }; cancelAnimationFrame(frame); frame = 0; fit(); schedule(); },
    dispose() { window.removeEventListener('resize',schedule); observer.disconnect(); cancelAnimationFrame(frame); },
  };
}
