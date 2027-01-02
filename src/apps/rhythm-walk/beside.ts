/** After Check, the counting keys come to the count being corrected instead of waiting below the music. They are the same
 * keys: only their place changes, so nothing has to be learned again. */
export function keepBeside(workspace: HTMLElement, panel: HTMLElement, options: { allowed: () => boolean; closed: () => void }) {
  let target: HTMLElement | null = null, frame = 0, arrived = false;
  // A short phone on its side already has the keys next to the music.
  const narrow = matchMedia('(max-width:980px) and (max-height:500px)');
  // Held counts and their line can sit lower than the selected count.
  const lowest = (slot: HTMLElement) => Math.max(...[...slot.closest('.answer-area')!.querySelectorAll('.count-slot, .inferred-duration')].map(n => n.getBoundingClientRect().bottom));
  function place() {
    frame = 0;
    const open = Boolean(target?.isConnected && options.allowed() && !narrow.matches);
    workspace.classList.toggle('is-beside', open);
    if (!open) { workspace.style.removeProperty('--beside-room'); return; }
    const box = workspace.getBoundingClientRect(), slot = target!.getBoundingClientRect(), room = panel.parentElement!.getBoundingClientRect();
    const wide = panel.offsetWidth, middle = Math.max(28, Math.min(box.width - 28, slot.left + slot.width / 2 - box.left));
    const left = Math.max(0, Math.min(box.width - wide, middle - wide / 2)), top = lowest(target!) - box.top + 15;
    panel.style.setProperty('--beside-left', `${left}px`); panel.style.setProperty('--beside-top', `${top}px`);
    panel.style.setProperty('--beside-arrow', `${Math.max(22, Math.min(wide - 22, middle - left))}px`);
    // The page stays long enough to scroll to every key.
    workspace.style.setProperty('--beside-room', `${Math.ceil(top + panel.offsetHeight - (room.top - box.top))}px`);
    // On a small phone, bring up Check Again too, as far as the music can stay in sight.
    if (arrived) { arrived = false; const hidden = panel.getBoundingClientRect().bottom + 8 - innerHeight; if (hidden > 0) scrollBy({ top: Math.max(0, Math.min(hidden, box.top - 8)), behavior: 'instant' }); }
  }
  function sync() { if (!frame) frame = requestAnimationFrame(place); }
  function close() { if (!target) return; target = null; place(); options.closed(); }
  const observer = new ResizeObserver(sync); observer.observe(workspace); observer.observe(panel);
  workspace.addEventListener('scroll', sync, { capture: true, passive: true });
  document.addEventListener('pointerdown', event => {
    const at = event.target as Element;
    if (workspace.classList.contains('is-beside') && !panel.contains(at) && !at.closest('.count-slot, .passage, dialog')) close();
  });
  workspace.addEventListener('keydown', event => { if (event.key === 'Escape' && workspace.classList.contains('is-beside')) close(); });
  return { to(slot: HTMLElement) { arrived ||= target !== slot; target = slot; sync(); }, sync };
}
