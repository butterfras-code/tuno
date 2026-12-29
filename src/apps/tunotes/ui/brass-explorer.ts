import { createFingeringPanel } from '../../../shared/input/fingering-panel.ts';
import type { Bounds } from '../../../shared/input/hand-geometry.ts';
import { el } from '../../../shared/ui/components.ts';
import { brassInstruments, brassPitch } from '../domain/brass-series.ts';
import { fingeringFor, OPEN_FINGERING, slideCodes } from '../domain/fingering.ts';
import { pitchLabel } from '../domain/notation.ts';
import type { explorerAudio } from './explorer-audio.ts';
import { explorerStaff } from './explorer-staff.ts';
import { trombone, type SlideLayouts } from './trombone.ts';

export const brassChoices = brassInstruments.flatMap(i => i.id === 'tuba' || i.id === 'euphonium'
  ? [3,4].map(n => ({value:n === 3 ? i.id : i.id+'-4', label:i.name.split(' (')[0]+' · '+n+' valves'}))
  : [{value:i.id,label:i.name}]);

export function brassExplorer(choice: string, home: HTMLElement, staff: HTMLElement, note: HTMLElement,
  detail: HTMLElement, audio: ReturnType<typeof explorerAudio>, layouts: SlideLayouts, layout: () => void) {
  const id = choice.replace(/-4$/,'');
  const chart = fingeringFor(id,choice === id ? 3 : 4)!;
  const horn = id === 'horn-f', slide = id === 'trombone';
  const keys = horn || slide ? 'YUIOP[' : '123456';
  const node = el('div','brass-input');
  const axis = el('div','partial-axis');
  const rail = el('div','partial-rail');
  axis.append(el('strong','','Partial'),rail);
  rail.tabIndex = 0;
  rail.setAttribute('role','slider');
  rail.setAttribute('aria-label','Partial');
  rail.setAttribute('aria-orientation','vertical');
  rail.setAttribute('aria-valuemin','1');
  rail.setAttribute('aria-valuemax','6');
  rail.setAttribute('aria-keyshortcuts',[...keys,'ArrowUp','ArrowDown'].join(' '));
  const stops = [...keys].map((key,i) => {
    const stop = el('span','',String(i+1));
    stop.append(el('kbd','',key));
    rail.append(stop);
    return stop;
  });
  let partial = 2, code = slide ? slideCodes[0]! : OPEN_FINGERING;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function draw(play: boolean) {
    clearTimeout(timer);
    const pitch = brassPitch(id,code,partial);
    const shape = pitch.position ? 'Position '+pitch.position : pitch.valves.join(' + ') || 'Open';
    const side = pitch.side ? pitch.side+' side · ' : '';
    rail.setAttribute('aria-valuenow',String(partial));
    stops.forEach((stop,i) => stop.toggleAttribute('data-selected',i+1 === partial));
    staff.replaceChildren(explorerStaff(pitch.clef,pitch.written));
    note.textContent = pitchLabel(pitch.written);
    note.parentElement!.dataset.code = code;
    detail.textContent = side+shape+' · Partial '+partial;
    if (pitch.transpose) detail.append(el('small','','Sounds '+pitchLabel(pitch.sounding)));
    detail.append(el('small','',partial === 1 ? 'Pedal · may be hard to sound' : 'Nominal pitch · tuning varies'));
    if (play) {
      audio.enable();
      timer = setTimeout(() => audio.play(pitch.written,pitch.transpose),65);
    }
  }
  function select(n: number) {
    partial = Math.max(1,Math.min(6,n));
    draw(true);
  }
  let pointer: number | undefined;
  function follow(e: PointerEvent) {
    if (pointer !== e.pointerId) return;
    const box = rail.getBoundingClientRect();
    const n = Math.max(1,Math.min(6,Math.floor(6*(box.bottom-e.clientY)/box.height)+1));
    if (partial !== n || e.type === 'pointerdown') select(n);
  }
  rail.onpointerdown = e => {
    if (pointer !== undefined || e.button !== 0) return;
    e.preventDefault();
    pointer = e.pointerId;
    rail.setPointerCapture(pointer);
    follow(e);
  };
  rail.onpointermove = follow;
  rail.onpointerup = rail.onpointercancel = rail.onlostpointercapture = e => {
    if (pointer === e.pointerId) pointer = undefined;
  };
  rail.oncontextmenu = e => e.preventDefault();
  function live(next: string, intentional = true) {
    code = next;
    draw(intentional);
  }
  function silence() {
    clearTimeout(timer);
    audio.stop();
    pointer = undefined;
  }
  function beforeFit() {
    silence();
    return layout;
  }
  const panel = slide ? undefined : createFingeringPanel(node,{
    active:()=>true, paused:()=>false, locked:()=>false, instrument:()=>id,
    submit:()=>{}, live, beforeFit,
  });
  const bone = slide ? trombone(()=>{},layouts,beforeFit,live) : undefined;
  const hand = panel ?? bone!;
  node.append(axis,hand.node);
  home.append(node);
  panel?.configure(chart);
  panel?.sync();
  hand.node.hidden = false;
  draw(false);
  function reset() { silence(); hand.reset(); }
  window.addEventListener('blur',reset);
  return {
    focus: () => rail.focus({preventScroll:true}),
    reset,
    dock(b: Bounds) {
      const g = hand.dock(b,layout) ?? {edge:'bottom',depth:160};
      const right = g.edge === 'left' || (g.edge === 'bottom' && horn);
      const width = b.width < 520 ? 66 : 100;
      const left = b.safe.left + 8 + (g.edge === 'left' ? g.depth : 0);
      const end = b.width - b.safe.right - 8 - (g.edge === 'right' ? g.depth : 0);
      const height = b.height-b.top-b.safe.bottom-8-(g.edge === 'bottom' ? g.depth : 0);
      Object.assign(axis.style,{left:(right ? end-width : left)+'px',top:b.top+'px',width:width+'px',height:height+'px'});
      return {left:left+(right ? 0 : width),top:b.top,width:end-left-width,height};
    },
    keydown(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.target instanceof HTMLSelectElement) return false;
      const key = keys.indexOf(e.key.toUpperCase());
      if (key < 0 && e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return hand.keydown(e);
      e.preventDefault();
      if (!e.repeat) select(key >= 0 ? key+1 : partial+(e.key === 'ArrowUp' ? 1 : -1));
      return true;
    },
    keyup:hand.keyup,
    dispose() {
      window.removeEventListener('blur',reset);
      reset();
      panel?.dispose();
      bone?.stopPlacing();
      node.remove();
    },
  };
}
