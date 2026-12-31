import { createFingeringPanel } from '../../../shared/input/fingering-panel.ts';
import type { Bounds } from '../../../shared/input/hand-geometry.ts';
import { el } from '../../../shared/ui/components.ts';
import { brassInstruments, brassPitch } from '../domain/brass-series.ts';
import { fingeringFor, OPEN_FINGERING, slideCodes } from '../domain/fingering.ts';
import { pitchLabel } from '../domain/notation.ts';
import type { explorerAudio } from './explorer-audio.ts';
import { explorerStaff } from './explorer-staff.ts';
import { partialAxis } from './partial-axis.ts';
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
  const axis = partialAxis({ instrument:id, keys, change:() => { slideBlows = false; draw(); bend(); } });
  let code = slide ? slideCodes[0]! : OPEN_FINGERING, blown = false;
  /** A slide position held with no partial sounds by itself. A partial takes over the air, so letting it go is still silence. */
  let slideBlows = false, slideHeld = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Where the slide still sounds while it waits to return to 1st. */
  let leaving: string | undefined;
  const pitchNow = () => brassPitch(id,code,axis.partial);
  const blowing = () => axis.blowing || slideBlows;
  function draw() {
    blown ||= blowing();
    const {partial} = axis, pitch = pitchNow();
    const shape = pitch.position ? 'Position '+pitch.position : pitch.valves.join(' + ') || 'Open';
    const side = pitch.side ? pitch.side+' side · ' : '';
    staff.replaceChildren(explorerStaff(pitch.clef,pitch.written));
    note.textContent = pitchLabel(pitch.written);
    note.parentElement!.dataset.code = code;
    detail.textContent = side+shape+' · Partial '+partial;
    if (pitch.transpose) detail.append(el('small','','Sounds '+pitchLabel(pitch.sounding)));
    const invite = slide ? 'Hold a slide position or a partial' : 'Hold a partial to blow';
    detail.append(el('small','',!blown ? invite : partial === 1 ? 'Pedal · may be hard to sound' : 'Nominal pitch · tuning varies'));
  }
  /** One voice. While it sounds, a new position, valve or partial only changes its pitch. */
  function sound() {
    clearTimeout(timer);
    leaving = undefined;
    if (!blowing()) return audio.release();
    const pitch = pitchNow();
    audio.hold(pitch.written,pitch.transpose);
  }
  /** A partial changed. A slide on its way back to 1st keeps its position until the wait is over. */
  function bend() {
    if (!leaving || !blowing()) return sound();
    const pitch = brassPitch(id,leaving,axis.partial);
    audio.hold(pitch.written,pitch.transpose);
  }
  function live(next: string, wait = 65) {
    if (next === code) return;
    code = next;
    draw();
    clearTimeout(timer);
    // Valves in one fingering rarely land together. A slide passes through its positions, but waits before it returns
    // to 1st, so changing fingers or keys does not sound 1st in between.
    if (axis.blowing) timer = setTimeout(sound,wait);
  }
  function slideTo(next: string, held: boolean) {
    // A finger trembling in place is not a new note.
    if (next === code && held === slideHeld) return;
    slideHeld = held;
    if (axis.blowing) {
      leaving = held ? undefined : code;
      return live(next,held ? 0 : 65);
    }
    slideBlows = held;
    // Stop before the slide returns to 1st, or start on the position touched, which may be 1st itself.
    if (!held) sound();
    code = next;
    draw();
    if (held) sound();
  }
  function silence() {
    axis.reset();
    slideBlows = false;
    leaving = undefined;
    clearTimeout(timer);
    audio.stop();
  }
  function beforeFit() {
    silence();
    return layout;
  }
  // Laying out again is all this host resumes, and Back may have come through a second first step.
  function otherHand() {
    axis.fit({ home:node.closest<HTMLElement>('#home') ?? document.body, back:() => hand.fit(), finish() {
      layout();
      axis.focus();
    }});
  }
  const panel = slide ? undefined : createFingeringPanel(node,{
    active:()=>true, paused:()=>false, locked:()=>false, instrument:()=>id,
    submit:()=>{}, live:next => live(next), beforeFit, otherHand,
  });
  const bone = slide ? trombone(()=>{},layouts,beforeFit,slideTo,undefined,otherHand) : undefined;
  const hand = panel ?? bone!;
  node.append(axis.node,hand.node);
  home.append(node);
  panel?.configure(chart);
  panel?.sync();
  hand.node.hidden = false;
  draw();
  function reset() { silence(); hand.reset(); }
  window.addEventListener('blur',reset);
  // Touch only counts as a gesture for audio once it lifts.
  node.addEventListener('pointerup',audio.enable,true);
  return {
    focus: axis.focus,
    reset,
    dock(b: Bounds) {
      const g = hand.dock(b,layout) ?? {edge:'bottom',depth:160};
      const right = g.edge === 'left' || (g.edge === 'bottom' && horn);
      const left = b.safe.left + 8 + (g.edge === 'left' ? g.depth : 0);
      const end = b.width - b.safe.right - 8 - (g.edge === 'right' ? g.depth : 0);
      const height = b.height-b.top-b.safe.bottom-8-(g.edge === 'bottom' ? g.depth : 0);
      return axis.dock({left,top:b.top,width:end-left,height},right ? 'right' : 'left');
    },
    keydown(e: KeyboardEvent) {
      // macOS never reports a key lifted while Command is down.
      if (e.metaKey) { axis.reset(); bone?.reset(); }
      if (e.altKey || e.ctrlKey || e.metaKey || e.target instanceof HTMLSelectElement) return false;
      return axis.keydown(e) || hand.keydown(e);
    },
    keyup(e: KeyboardEvent) { axis.keyup(e); hand.keyup(e); },
    dispose() {
      window.removeEventListener('blur',reset);
      reset();
      panel?.dispose();
      bone?.dispose();
      axis.dispose();
      node.remove();
    },
  };
}
