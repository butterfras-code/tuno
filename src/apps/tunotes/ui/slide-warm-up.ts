import { actionButton, button, el } from '../../../shared/ui/components.ts';
import { device } from '../../../shared/input/hand-stage.ts';
import { primarySlide, slideRestriction, tromboneFingering } from '../domain/fingering.ts';
import { chromatic } from '../domain/notation.ts';
import type { Preset } from '../domain/presets.ts';
import { trombone, type SlideLayouts } from './trombone.ts';
import { warmUpStaff } from './warm-up-staff.ts';

/** The same continuous slide as Practice. No Practice session, clock or records. */
export function slideWarmUp(preset: Preset, layouts: SlideLayouts, skip: () => void, play: () => void) {
  const reason = slideRestriction(preset.pool);
  if (reason) throw new Error(reason);
  const node = el('dialog','slide-lesson warm-up');
  node.setAttribute('aria-label','Trombone fingering warm-up');
  const paper = el('div','slide-paper'), message = el('strong'), area = el('div','slide-lesson-area');
  message.setAttribute('role','status');
  const notes = preset.pool.filter((note,i,pool) => !i || primarySlide(note)!==primarySlide(pool[i-1]!)).slice(0,4);
  // Even a two-position set can alternate for the four-note introduction.
  if (notes.length === 2) notes.push(...notes);
  if (notes.length === 3) notes.push(notes[1]!);
  let index = 0;
  const slide = trombone(code => {
    const note = notes[index];
    if (!note) return;
    const ok = tromboneFingering.pitches[chromatic(note)]!.includes(code);
    if (ok) index++;
    draw(!ok);
  },layouts);
  const replay = button('Play again',()=>{ index = 0; draw(); slide.focus(); });
  const next = actionButton('cta','Start Practice',play);
  const controls = el('div');
  const leave = button('Skip',skip);
  controls.append(leave,next,replay);
  area.append(el('b','','Trombone · Four notes, no score'),paper,message,
    el('span','','One position can play several notes. Listen and adjust on your horn.'),slide.node,controls);
  node.append(area);
  function layout() {
    const g = slide.dock({...device(),top:0,safe:{bottom:0,left:0,right:0},reading:{width:196,height:118}},layout);
    area.style.inset = '0'; area.style.setProperty(g.edge,g.depth+'px');
  }
  function draw(missed = false) {
    const note = notes[index];
    slide.node.hidden = !note; replay.hidden = !!note; leave.hidden = !note;
    slide.update({session:0,prompt:index},!note);
    paper.replaceChildren(warmUpStaff(notes,preset.clef,index,missed));
    const n = note && primarySlide(note);
    message.textContent = !note ? 'You got all four!' :
      (missed ? 'Try again. ' : '') + (index ? 'Move to ' : 'Press or touch ') + n + ' and hold.';
    if (!note) { slide.reset(); next.focus(); }
  }
  const down = (e: KeyboardEvent) => {
    if (!e.ctrlKey && !e.altKey && !e.metaKey && notes[index]) slide.keydown(e);
  };
  node.onkeydown = down; node.onkeyup = slide.keyup;
  node.oncancel = e => { e.preventDefault(); skip(); };
  return {
    node,
    start() {
      node.showModal(); layout(); draw(); slide.placeFirst(slide.focus);
      window.addEventListener('resize',layout); window.addEventListener('blur',slide.reset);
    },
    dispose() {
      window.removeEventListener('resize',layout); window.removeEventListener('blur',slide.reset);
      slide.reset(); slide.stopPlacing(); node.close(); node.remove();
    },
  };
}
