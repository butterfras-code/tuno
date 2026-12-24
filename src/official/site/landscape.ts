import './landscape.css';
import trooperPose from '../assets/character/trooper-yard.svg';
import { getTheme, subscribeTheme } from '../../shared/theme/state.ts';
import { onUnmount } from '../../shared/ui/unmount.ts';
import { yard } from './yard.ts';
import { underShed } from './under.ts';
import { blanket } from './blanket.ts';
import { basking, underShed as resting, asleep } from '../shared/ui/uno/story/stills.js';

const poses = { sunny: basking, under: resting, wonderland: asleep };

export function mountLandscape(header: HTMLElement) {
  const sky = document.createElement('canvas');
  sky.className = 'landscape';
  sky.setAttribute('aria-hidden','true');

  const ctx = sky.getContext('2d');
  if (!ctx) return;
  document.body.prepend(sky);
  const landing = header.matches('.launcher-heading-row,.launcher-brand,.projector-heading');
  // Resources scrolls inside the viewport above its packet controls.
  const scrollArea = header.closest<HTMLElement>('main[data-page="resources"]');
  const uno = new Image();
  const trooper = new Image();
  let lastPaint = '';
  const paint = () => {
    if (getTheme() === 'classic') return;
    const w = sky.clientWidth, total = sky.clientHeight;
    // A teacher can switch to live results while the launcher's hero is hidden.
    const guide = header.closest('[hidden]') ? document.querySelector('.suite-toolbar') ?? header : header;
    const edge = Math.ceil(guide.getBoundingClientRect().bottom + (scrollArea?.scrollTop ?? 0) - sky.getBoundingClientRect().top);
    if (!w || !total || edge <= 0) return;
    // In practice the scenery recedes behind the instrument panel, leaving
    // the header controls at their usual height on a short screen.
    const h = landing ? edge : Math.max(edge, Math.min(300, w * .19));
    const scale = Math.min(devicePixelRatio, 2, Math.sqrt(3200000/(w*total)));
    const theme = getTheme();
    const key = [theme,w,total,h,scale,uno.naturalWidth,trooper.naturalWidth].join('/');
    if (key === lastPaint) return;
    lastPaint = key;
    sky.width = Math.ceil(w * scale);
    sky.height = Math.ceil(total * scale);
    ctx.scale(scale,scale);
    switch (theme) {
      case 'sunny': yard(ctx,w,h,uno,trooper,total); break;
      case 'under': underShed(ctx,w,h,uno,total); break;
      case 'wonderland': blanket(ctx,w,h,uno,total); break;
    }
  };
  uno.onload = trooper.onload = () => { lastPaint = ''; paint(); };
  const refresh = () => {
    const theme = getTheme();
    if (theme === 'classic') {
      lastPaint = '';
      sky.width = sky.height = 0;
      return;
    }
    const showDogs = landing && !header.classList.contains('resource-hero');
    if (showDogs) { lastPaint = ''; uno.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(poses[theme]()); }
    if (showDogs && theme === 'sunny' && !trooper.src) trooper.src = trooperPose;
    paint();
  };
  const observer = new ResizeObserver(paint);
  observer.observe(sky);
  observer.observe(header);
  refresh();
  const unsubscribe = subscribeTheme(refresh);
  onUnmount(header, () => { uno.onload = trooper.onload = null; observer.disconnect(); unsubscribe(); sky.remove(); });
}
