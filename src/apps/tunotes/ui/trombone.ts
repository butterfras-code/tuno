import { button, el } from '../../../shared/ui/components.ts';
import type { Bounds, Point } from '../../../shared/input/hand-geometry.ts';
import type { PromptToken } from '../../../shared/input/fingering-policy.ts';
import { device } from '../../../shared/input/hand-stage.ts';
import { Slide, type SlideTiming } from '../engine/slide.ts';
import { markHandControl } from '../../../shared/input/hand-icon.ts';
import { bellRim, slideStops, fitSlide, positionAt, type Swipe } from '../engine/slide-fit.ts';
import { slideCodes } from '../domain/fingering.ts';

const ordinal = (n: number) => n + (['','st','nd','rd'][n] || 'th');
function rail() {
  const node = el('div','slide-rail');
  const pads = slideCodes.map((_, i) => {
    const pad = el('span','',String(i+1));
    pad.style.left = (100*slideStops[i]!)+'%';
    node.append(pad);
    return pad;
  });
  const picture = horn();
  node.append(picture);
  function draw(fit: ReturnType<typeof fitSlide>) {
    const angle = Math.atan2(fit.vy,fit.vx);
    // Keep the bell on the inboard side, including a reversed or vertical swipe.
    const flip = fit.edge === 'bottom' ? fit.vx < 0 : fit.edge === 'left' ? fit.vy < 0 : fit.vy > 0;
    picture.classList.toggle('flipped', flip);
    node.style.setProperty('--pad', Math.min(38, fit.length*slideStops[1]!-3)+'px');
    node.style.left = fit.startX+'px'; node.style.top = (fit.startY-26)+'px';
    node.style.width = fit.length+'px';
    node.style.transform = `rotate(${angle}rad)`;
    node.style.setProperty('--upright',-angle+'rad');
  }
  return {node, pads, draw, picture};
}

/** A close view of the playing hand. The silver inner tubes stay put.
 * The brass sleeves and grip move as one piece, with the far bow beyond the frame. */
function horn() {
  const node = el('div','slide-horn');
  node.setAttribute('aria-hidden','true');
  const rim = 600*bellRim;
  node.innerHTML = `<svg viewBox="0 -76 600 106" preserveAspectRatio="none" fill="none" stroke-linejoin="round" stroke-linecap="round">
    <path d="M38 -52H4a16 15.5 0 0 0 0 31H36" stroke="#75421e" stroke-width="14"/>
    <path d="M38 -52H4a16 15.5 0 0 0 0 31H36" stroke="#ecab3e" stroke-width="9"/>
    <path d="M38 -55H4a19 18.5 0 0 0 0 37" stroke="#ffedab" stroke-width="2"/>
    <g transform="translate(${rim} 0)">
      <path d="M-200 -58H-134Q-40 -58 -3 -74V-30Q-40 -46 -134 -46H-200Z" fill="#e9a13b" stroke="#75421e" stroke-width="3"/>
      <path d="M-200 -55H-128Q-44 -55 -6 -68L-6 -58Q-60 -51 -128 -51H-200Z" fill="#ffeb98"/>
      <path d="M-136 -48Q-46 -48 -5 -42V-34Q-46 -46 -136 -48" fill="#ac5520"/>
      <path class="slide-rim" d="M0 -73V-31" stroke="#713911" stroke-width="9"/>
      <path d="M0 -73V-31" stroke="#ffd563" stroke-width="4"/>
    </g>
    <path d="M0 -21H650M-48 21H650" stroke="#415159" stroke-width="8"/>
    <path d="M0 -22H650M-48 20H650" stroke="#dce7ec" stroke-width="4"/>
    <g class="slide-bow">
      <path d="M-12 -21H650M-12 21H650" stroke="#79451f" stroke-width="12"/>
      <path d="M-12 -22H650M-12 20H650" stroke="#f4b340" stroke-width="7"/>
      <path d="M-12 -24H650M-12 18H650" stroke="#fff0a9" stroke-width="2"/>
      <path class="slide-grip" d="M0 -23V23" stroke="#723912" stroke-width="14"/>
      <path d="M0 -23V23" stroke="#ffc04a" stroke-width="9"/>
      <path d="M-2 -23V23" stroke="#fff2bf" stroke-width="3"/>
      <rect x="-15" y="-29" width="30" height="13" rx="4" fill="#ffcd57" stroke="#6b3810" stroke-width="3"/>
      <path d="M-10 -25H10" stroke="#fff7c6" stroke-width="3"/>
    </g></svg>`;
  return node;
}

export type SlideLayouts = Map<string, Swipe | undefined>;
/** One placement for every scored activity until the page reloads. */
export const slideLayouts: SlideLayouts = new Map();
export function trombone(submit: (code: string, token: PromptToken) => void, layouts: SlideLayouts, beforeFit?: () => () => void, live?: (code: string, held: boolean) => void, timing?: SlideTiming,
  /** For hosts whose other hand plays too. Fit my hand goes on to it. */
  otherHand?: (resume: () => void) => void) {
  const node = el('div','slide-input'), track = rail(), label = el('b','','1–7');
  const move = button('Fit my hand', () => place(beforeFit?.() ?? (() => {})));
  markHandControl(move);
  label.setAttribute('aria-live','polite');
  const cue = el('div','slide-cue');
  cue.append(label,el('small','','Hold'));
  node.append(cue,move,track.node);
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
      track.picture.style.setProperty('--travel', 600*slideStops[n-1]!+'px');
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
    // seventh, where the control clears both the swipe and the fixed bell.
    const bottom = next.edge === 'bottom';
    const clamp = (v: number, lo: number, hi: number) => Math.max(lo,Math.min(hi,v));
    const x = clamp(next.startX - next.vx*72,b.safe.left+32,b.width-b.safe.right-32);
    const y = clamp(next.startY - next.vy*72,b.top+30,b.height-b.safe.bottom-32);
    const beside = Math.hypot(x-next.startX,y-next.startY) < 64;
    const depth = next.depth + (beside ? 60 : 46);
    const cx = !beside ? x : bottom
      ? clamp(next.startX + next.vx*next.length, b.safe.left+32, b.width-b.safe.right-32)
      : next.edge === 'left' ? depth-30 : b.width-depth+30;
    const cy = !beside ? y : bottom ? b.height-depth+30
      : clamp(next.startY + next.vy*next.length, b.top+30, b.height-b.safe.bottom-32);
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
