import pip from './pip.svg';

export function createDrummer() {
  const holder = document.createElement('span');
  holder.className = 'rhythm-drummer';
  holder.setAttribute('aria-hidden', 'true');
  holder.innerHTML = '<svg viewBox="0 0 100 80"><path d="M15 60V30m23 30V10m24 50V24m23 36V40" stroke="#409a96" stroke-width="12" stroke-linecap="round"/></svg>';
  return holder;
}

export function beatDog(_who?: () => string) {
  const node = document.createElement('div');
  node.className = 'uno uno-animated pulse-dog';
  node.setAttribute('aria-hidden', 'true');
  node.innerHTML = `<svg viewBox="0 0 120 120"><image x="14" y="2" width="92" height="92"/>
    <rect x="26" y="88" width="68" height="24" rx="12" fill="#133951"/>
    <circle cx="60" cy="100" r="9" fill="#ffc45c"/></svg>`;
  const indicator = node.querySelector('circle')!;
  const face = node.querySelector('image')!;
  face.setAttribute('href', pip);
  face.style.transformOrigin = '60px 48px';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let tap: Animation | undefined;
  return {
    node,
    nod() {
      tap?.cancel();
      if (!reduced.matches) tap = face.animate([{ translate: '0 5px' }, { translate: 'none' }], 180);
    },
    look(active: boolean, angle = 0) {
      face.style.rotate = active && !reduced.matches ? angle + 'deg' : '';
    },
    accent(amount: number) { indicator.setAttribute('fill', amount > .5 ? '#fff' : '#ffc45c'); },
    tail(angle: number, playing: boolean, index: number | null, mode: string, fraction: number, _barEdge?: 'first' | 'last') {
      const move = playing && !reduced.matches;
      const x = move && mode === 'sides' ? 22 * Math.cos(Math.PI * ((index ?? 0) + fraction)) : 0;
      const y = move && mode === 'bounce' ? angle * .4 : 0;
      indicator.setAttribute('transform', `translate(${x} ${y})`);
    },
    recast() { /* One member in this edition. */ },
    dispose() { tap?.cancel(); },
  };
}
