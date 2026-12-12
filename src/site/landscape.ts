import rest from '../assets/uno-rest.svg' with {type:'text'};
import trooperPose from '../assets/yard-pack/trooper-rest.svg';
import { getTheme, subscribeTheme } from '../shared/theme/state.ts';
import { onUnmount } from '../shared/ui/unmount.ts';
import { yard } from './yard.ts';
import { underShed } from './under.ts';
import { blanket } from './blanket.ts';

export function mountLandscape(header: HTMLElement) {
  const sky = document.createElement('canvas');
  sky.className = 'yard';
  sky.setAttribute('aria-hidden','true');
  header.prepend(sky);
  const ctx = sky.getContext('2d');
  if (!ctx) return;
  const uno = new Image();
  const trooper = new Image();
  const paint = () => {
    const w = sky.clientWidth, h = sky.clientHeight;
    if (!w || !h) return;
    const scale = Math.min(devicePixelRatio, 2);
    sky.width = w * scale;
    sky.height = h * scale;
    ctx.scale(scale,scale);
    switch (getTheme()) {
      case 'sunny': yard(ctx,w,h,uno,trooper); break;
      case 'under': underShed(ctx,w,h,uno); break;
      case 'wonderland': blanket(ctx,w,h,uno); break;
    }
  };
  uno.onload = trooper.onload = paint;
  const refresh = () => {
    const theme = getTheme();
    const onDirt = rest.replace(/<path id="[^"]*part 0[45]"[^>]*>/g,'');
    const asleep = onDirt.replace(/<path class="uno-rest-eye"[^>]*>/g,'');
    uno.src = 'data:image/svg+xml,' + encodeURIComponent(theme === 'sunny' ? rest : theme === 'under' ? onDirt : asleep);
    if (theme === 'sunny' && !trooper.src) trooper.src = trooperPose;
    paint();
  };
  const observer = new ResizeObserver(paint);
  observer.observe(sky);
  refresh();
  const unsubscribe = subscribeTheme(refresh);
  onUnmount(sky, () => { observer.disconnect(); unsubscribe(); });
}
