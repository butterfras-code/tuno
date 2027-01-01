import { button, el } from '../../../shared/ui/components.ts';
import type { Bounds, Point } from '../../../shared/input/hand-geometry.ts';
import type { PromptToken } from '../../../shared/input/fingering-policy.ts';
import { device } from '../../../shared/input/hand-stage.ts';
import { Slide, type SlideTiming } from '../engine/slide.ts';
import { markHandControl } from '../../../shared/input/hand-icon.ts';
import { fitSlide, positionAt, type Swipe } from '../engine/slide-fit.ts';
import { slideCodes } from '../domain/fingering.ts';

const ordinal = (n: number) => n + (['','st','nd','rd'][n] || 'th');
function rail() {
  const node = el('div','slide-rail');
  const pads = slideCodes.map((_, i) => {
    const pad = el('span','',String(i+1));
    pad.style.left = (100*i/6)+'%';
    node.append(pad);
    return pad;
  });
  function draw(fit: ReturnType<typeof fitSlide>) {
    const angle = Math.atan2(fit.vy,fit.vx);
    node.style.left = fit.startX+'px'; node.style.top = (fit.startY-26)+'px';
    node.style.width = fit.length+'px';
    node.style.transform = `rotate(${angle}rad)`;
    node.style.setProperty('--upright',-angle+'rad');
  }
  return {node, pads, draw};
}

/** Only the U-shaped outer slide and its brace travel. The bell stays put. */
function horn() {
  const node = el('div','slide-horn');
  node.setAttribute('aria-hidden','true');
  node.innerHTML = `<svg viewBox="0 0 216 62" fill="none" stroke-linejoin="round" stroke-linecap="round">
    <path d="M80 16H21a11 11 0 0 0 0 22h89M26 54h83M49 19v18" stroke="#723d19" stroke-width="8"/>
    <path d="M80 16H21a11 11 0 0 0 0 22h89M26 54h83M49 19v18" stroke="#ffcc58" stroke-width="4"/>
    <path d="M44 13Q74 13 89 3v26Q74 19 44 19Z" fill="#ffc34b" stroke="#874416" stroke-width="2"/>
    <path d="M88 3v26M23 49v10" stroke="#874416" stroke-width="5"/>
    <path d="M87 4v24M23 50v8" stroke="#ffe791" stroke-width="2"/>
    <g class="slide-bow">
      <path d="M32 38h80a8 8 0 0 1 0 16H32M39 38v16" stroke="#714015" stroke-width="8"/>
      <path d="M32 38h80a8 8 0 0 1 0 16H32M39 38v16" stroke="#ffbc3c" stroke-width="4"/>
      <path d="M32 37h80M32 53h80" stroke="#fff1b0" stroke-width="2"/>
    </g></svg>`;
  return node;
}

export type SlideLayouts = Map<string, Swipe | undefined>;
/** One placement for every scored activity until the page reloads. */
export const slideLayouts: SlideLayouts = new Map();
export function trombone(submit: (code: string, token: PromptToken) => void, layouts: SlideLayouts, beforeFit?: () => () => void, live?: (code: string, held: boolean) => void, timing?: SlideTiming,
  /** For hosts whose other hand plays too. Fit my hand goes on to it. */
  otherHand?: (resume: () => void) => void) {
  const node = el('div','slide-input'), track = rail(), picture = horn(), label = el('b','','1–7');
  const move = button('Fit my hand', () => place(beforeFit?.() ?? (() => {})));
  markHandControl(move);
  label.setAttribute('aria-live','polite');
  const cue = el('div','slide-cue');
  cue.append(label,el('small','','Hold'));
  node.append(picture,cue,move,track.node);
  node.hidden = true;
  track.node.tabIndex = 0;
  track.node.setAttribute('role','slider');
  track.node.setAttribute('aria-label','Hold a slide position. Use keys 1 to 7 or arrows.');
  track.node.setAttribute('aria-valuemin','1'); track.node.setAttribute('aria-valuemax','7');
  track.node.setAttribute('aria-valuenow','1');
  let selected = 1;
  const input = new Slide((n,token) => submit(slideCodes[n-1]!,token), n => {
    if (n) selected = n;
    // An unscored slide rests in 1st, like valves that come up when they are let go.
    if (live) { live(slideCodes[(n ?? 1)-1]!,!!n); n ??= 1; }
    track.pads.forEach((pad,i) => pad.classList.toggle('held',i+1===n));
    if (n) {
      picture.style.setProperty('--travel', (n-1)*12+'px');
      track.node.setAttribute('aria-valuenow',String(n));
    }
    label.textContent = n ? ordinal(n) : '1–7';
  }, timing);
  if (live) input.reset();
  let contact: number | undefined, anchor: Point | undefined;
  let bounds: Bounds | undefined, fit: ReturnType<typeof fitSlide> | undefined;
  let invalidate: (() => void) | undefined;
  let dialog: HTMLDialogElement | undefined, resumeHost: (() => void) | undefined;
  let stopResize: (() => void) | undefined;
  const orientation = () => innerWidth > innerHeight ? 'wide' : 'tall';
  function reset() {
    if (contact !== undefined && track.node.hasPointerCapture(contact)) track.node.releasePointerCapture(contact);
    contact = anchor = undefined; input.reset();
  }
  function follow(e: PointerEvent, fresh = false) {
    if (contact !== e.pointerId || !fit) return;
    const x = e.clientX, y = e.clientY;
    const n = positionAt(fit,x,y,input.position);
    // Heard, not scored, so a key still held keeps the same note under the finger and after it lifts.
    if (live) return n ? input.hold('pointer',n) : input.release('pointer');
    if (!n) { input.reset(); anchor = undefined; return; }
    // Slow travel through a stop must settle too. Ignore small finger tremors.
    const moving = !anchor || Math.hypot(x-anchor[0],y-anchor[1]) > 5;
    if (moving || input.position !== n) anchor = [x,y];
    input.select(n,moving,fresh);
  }
  track.node.onpointerdown = e => {
    if ((!live && !e.isPrimary) || e.button !== 0 || contact !== undefined || dialog || !fit) return;
    e.preventDefault(); if (!live) input.reset(); contact = e.pointerId;
    track.node.setPointerCapture(contact); follow(e,true);
  };
  track.node.onpointermove = e => follow(e);
  track.node.onpointerup = track.node.onpointercancel = track.node.onlostpointercapture = e => {
    if (e.pointerId !== contact) return;
    if (!live) return reset();
    contact = undefined; input.release('pointer');
  };
  track.node.oncontextmenu = e => e.preventDefault();
  function dock(b: Bounds, schedule: () => void) {
    bounds = b; invalidate = schedule;
    const next = fitSlide(b,layouts.get(orientation()));
    if (!fit || next.startX !== fit.startX || next.startY !== fit.startY || next.length !== fit.length || next.vx !== fit.vx || next.vy !== fit.vy) {
      if (fit) reset();
      fit = next; track.draw(fit);
      track.node.setAttribute('aria-orientation',fit.edge === 'bottom' ? 'horizontal' : 'vertical');
    }
    // Continue past first position where there is room. Otherwise stay beside
    // that end of the rail, clear of both the swipe and the edge gesture area.
    const bottom = next.edge === 'bottom';
    const clamp = (v: number, lo: number, hi: number) => Math.max(lo,Math.min(hi,v));
    const x = clamp(next.startX - next.vx*72,b.safe.left+32,b.width-b.safe.right-32);
    const y = clamp(next.startY - next.vy*72,b.top+30,b.height-b.safe.bottom-32);
    const beside = Math.hypot(x-next.startX,y-next.startY) < 64;
    const depth = next.depth + (beside ? 60 : 0);
    const cx = !bottom && beside ? next.edge === 'left' ? depth-30 : b.width-depth+30 : x;
    const cy = bottom && beside ? b.height-depth+30 : y;
    move.style.left = cx-24+'px'; move.style.top = cy-24+'px';
    return { edge:next.edge, depth };
  }
  function stopPlacing() {
    stopResize?.(); stopResize = undefined;
    dialog?.close(); dialog?.remove(); dialog = resumeHost = undefined;
  }
  // Runs before the activity's own pause, so what it pauses is the activity as the student left it.
  const classPause = () => { const resume = resumeHost; stopPlacing(); resume?.(); };
  window.addEventListener('class-pause',classPause,true);
  function place(resume: () => void) {
    if (dialog) return;
    reset(); resumeHost = resume;
    const sheet = dialog = el('dialog','slide-place');
    sheet.setAttribute('aria-label','Place your slide');
    const on = otherHand ? 'choose Next' : 'play';
    const preview = rail(), box = el('div','slide-invite');
    const hint = el('p','','Start at 1st and swipe to 7th. Choose a comfortable reach.');
    hint.setAttribute('role','status');
    let swipe = layouts.get(orientation()), origin: Point | undefined, pointer: number | undefined;
    const draw = (trial = swipe) => {
      const b = bounds ?? { ...device(),top:90,safe:{left:0,right:0,bottom:0},reading:{width:196,height:118} };
      const g = fitSlide({...b,...device()},trial);
      preview.draw(g);
      sheet.dataset.edge = g.edge;
      return g;
    };
    function done(value?: Swipe, kept = true) {
      layouts.set(orientation(), value);
      stopPlacing(); invalidate?.();
      if (kept && otherHand) otherHand(resume); else resume();
    }
    const play = button(otherHand ? 'Next' : 'Play',()=>done(swipe),true);
    box.append(el('strong','',(otherHand ? '1 of 2 · ' : '')+"Swipe where you'd like your slide to go."),hint,
      button('Use default',()=>done()),button('Cancel',()=>{ stopPlacing(); resume(); }),play);
    sheet.append(preview.node,box);
    (node.closest('#home') ?? document.body).append(sheet);
    sheet.oncancel = e => {e.preventDefault(); done(layouts.get(orientation()),false);};
    sheet.onpointerdown = e => {
      if (!e.isPrimary || e.button !== 0 || (e.target as Element).closest('button')) return;
      origin = [e.clientX,e.clientY]; pointer = e.pointerId; sheet.setPointerCapture(pointer);
    };
    sheet.onpointermove = e => {
      if (origin && e.pointerId === pointer && Math.hypot(e.clientX-origin[0],e.clientY-origin[1]) >= 72) {
        draw([origin,[e.clientX,e.clientY]]);
      }
    };
    sheet.onpointerup = e => {
      if (!origin || pointer !== e.pointerId) return;
      const length = Math.hypot(e.clientX-origin[0],e.clientY-origin[1]);
      if (length >= 72) swipe = [origin,[e.clientX,e.clientY]];
      origin = pointer = undefined;
      const g = draw();
      hint.textContent = length < 72 ? 'Try a longer swipe or use the default.' :
        g.adjusted || Math.abs(g.length-length)>1 ? 'Adjusted to leave room for the notes. Swipe again or '+on+'.' : 'Looks good! Swipe again or '+on+'.';
    };
    sheet.onpointercancel = sheet.onlostpointercapture = e => {
      if (pointer === e.pointerId) { origin = pointer = undefined; draw(); }
    };
    const resize = () => { origin = pointer = undefined; swipe = layouts.get(orientation()); draw(); };
    window.addEventListener('resize',resize);
    stopResize = () => window.removeEventListener('resize',resize);
    sheet.showModal(); draw();
  }
  return {
    fit() { place(() => {}); },
    dispose() { reset(); stopPlacing(); window.removeEventListener('class-pause',classPause,true); },
    get attackStart() { return input.attackStart; },
    node, dock, reset, stopPlacing, update:input.update.bind(input),
    focus: () => track.node.focus({ preventScroll:true }),
    placeFirst(resume: () => void) {
      if (!device().touch || layouts.has(orientation())) return false;
      place(resume); return true;
    },
    keydown(e: KeyboardEvent) {
      if (dialog || contact !== undefined && !live) return false;
      const arrow = e.target === track.node && ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key);
      if (!arrow && !/^[1-7]$/.test(e.key)) return false;
      e.preventDefault();
      // Arrows go on from the last position chosen, or a resting slide could never step past 2nd.
      const current = selected;
      const n = arrow ? Math.min(7,Math.max(1,current+(['ArrowLeft','ArrowDown'].includes(e.key)?-1:1))) : Number(e.key);
      if (!e.repeat) input.press(e.code || e.key,n);
      return true;
    },
    keyup(e: KeyboardEvent) { input.release(e.code || e.key); },
  };
}
