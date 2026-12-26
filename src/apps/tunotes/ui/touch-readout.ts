import { el } from '../../../shared/ui/components.ts';

/**
 * For testing hands on real phones: /notes/?touches shows what the phone reports while a hand rests.
 * It stays on this screen. Nothing is stored or sent, and without the address nobody sees it.
 */
export function touchReadout() {
  if (!new URLSearchParams(location.search).has('touches')) return;
  const node = el('p', 'touch-readout'); node.setAttribute('aria-hidden', 'true');
  let most = 0, widest = 0, cancels = 0, cancelledWith = 0, last = -Infinity, hand = 'waiting for a hand';
  const draw = () => { const text = `Most touches: ${most} · Phone cancelled: ${cancels ? `${cancels}×, last with ${cancelledWith} down` : 'never'} · Widest: ${widest ? `${widest} px` : '–'} · Guess: ${hand}`; if (node.textContent !== text) node.textContent = text; };
  draw();
  return {
    node,
    touched(now: number, width: number, type: string) { if (type !== 'touch') return; most = Math.max(most, now); widest = Math.max(widest, Math.round(width)); draw(); },
    /** One system gesture cancels every finger in turn. That is one interruption. */
    cancelled(down: number) { const now = performance.now(); if (now - last > 200) { cancels++; cancelledWith = down; } last = now; draw(); },
    guess(text: string) { hand = text; draw(); },
  };
}
