import './landscape.css';
import { ground } from './ground.ts';
import sunny from '../assets/character/uno-basking.svg';
import under from '../assets/character/uno-resting.svg';
import wonderland from '../assets/character/uno-sleeping.svg';
import trooperPose from '../assets/character/trooper-yard.svg';
import { getTheme, subscribeTheme } from '../shared/theme/state.ts';
import { onUnmount } from '../shared/ui/unmount.ts';
import { yard } from './yard.ts';
import { underShed } from './under.ts';
import { blanket } from './blanket.ts';

export function mountLandscape(header: HTMLElement) {
  const sky = document.createElement('canvas');
  sky.className = 'landscape';
  sky.setAttribute('aria-hidden','true');

  const ctx = sky.getContext('2d');
  if (!ctx) return;
  document.body.prepend(sky);
  const landing = header.matches('.launcher-heading-row,.launcher-brand');
  const uno = new Image();
  const trooper = new Image();
  const paint = () => {
    const w = sky.clientWidth, total = sky.clientHeight;
    const edge = Math.ceil(header.getBoundingClientRect().bottom - sky.getBoundingClientRect().top);
    if (!w || !total || edge <= 0) return;
    // In practice the scenery recedes behind the instrument panel, leaving
    // the header controls at their usual height on a short screen.
    const h = landing ? edge : Math.max(edge, Math.min(300, w * .19));
    const scale = Math.min(devicePixelRatio, 2, Math.sqrt(3200000/(w*total)));
    sky.width = Math.ceil(w * scale);
    sky.height = Math.ceil(total * scale);
    ctx.scale(scale,scale);
    const theme=getTheme();
    if(theme!=='wonderland') ground(ctx,w,h,total,theme==='under');
    switch (theme) {
      case 'sunny': yard(ctx,w,h,uno,trooper); break;
      case 'under': underShed(ctx,w,h,uno); break;
      case 'wonderland': blanket(ctx,w,h,uno,total); break;
    }
  };
  uno.onload = trooper.onload = paint;
  const refresh = () => {
    const theme = getTheme();
    if (landing) uno.src = {sunny,under,wonderland}[theme];
    if (landing && theme === 'sunny' && !trooper.src) trooper.src = trooperPose;
    paint();
  };
  const observer = new ResizeObserver(paint);
  observer.observe(sky);
  observer.observe(header);
  refresh();
  const unsubscribe = subscribeTheme(refresh);
  onUnmount(header, () => { observer.disconnect(); unsubscribe(); sky.remove(); });
}
