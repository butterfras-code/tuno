import { previewPitches } from '../engine/preview.ts';
import { actionButton, el } from '../../../shared/ui/components.ts';
import { animatedUno } from './notes-uno.ts';
import { spokenSpelling } from '../domain/notation.ts';
import { clefForPitch } from '../domain/presets.ts';
import type { Preset } from '../domain/presets.ts';
import { renderPreviewStaff } from './staff.ts';
import { button } from './setup.ts';
export interface PreviewExposure { shown: boolean; skipped: boolean; completed: boolean }
/** Own all callbacks; finishing a preview can never start play without a user action. */
export function notePreview(preset: Preset, begin: (exposure: PreviewExposure) => void, showKeySignature = false, onBack?: () => void) {
  const node = el('section','note-preview');
  const header = el('div','preview-header');
  const heading = el('h2','','Meet your notes'); heading.tabIndex = -1;
  const caption = el('p','muted preview-caption','Quick note preview — or press Start Practice to jump straight in.');
  const status = el('p'); status.setAttribute('role','status');
  const scene = el('div','preview-scene');
  const viewport = el('div','preview-staff-viewport');
  const stage = el('div','preview-staff-stage'); viewport.append(stage);
  const dog = animatedUno();
  const toy = el('span','preview-toy'); toy.setAttribute('aria-hidden','true');
  toy.append(el('span','toy-ball'),el('span','toy-streamer one'),el('span','toy-streamer two'),el('span','toy-streamer three'));
  scene.append(viewport,dog.node);
  let disposed = false, completed = false, introducing = false, noteIndex = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let flight: Animation | undefined;
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const pitches = previewPitches(preset);
  const total = pitches.length;
  const previous = button('Previous',()=>showNote(noteIndex-1,true));
  const next = button('Next',()=>showNote(noteIndex+1,true));
  const navigation = el('div','control-row preview-navigation'); navigation.append(previous,next); navigation.hidden = true;
  const announce = () => { status.textContent = `${spokenSpelling(pitches[noteIndex]!)}, ${noteIndex+1} of ${total}`; };
  function showNote(index: number, labeled = false) {
    noteIndex = Math.max(0,Math.min(total-1,index));
    const pitch = pitches[noteIndex]!;
    const svg = renderPreviewStaff(pitch,clefForPitch(preset,pitch),preset.key,preset.keyless,showKeySignature);
    svg.querySelector('.preview-note')!.classList.toggle('revealed',labeled);
    svg.querySelector('.preview-note-status')!.textContent = `${noteIndex+1} of ${total}`;
    stage.replaceChildren(svg);
    if (labeled) announce();
    previous.disabled = noteIndex===0; next.disabled = noteIndex===total-1;
  }
  let nextStep: (() => void) | undefined, due = 0, remaining = 0, paused = false;
  function schedule(step: () => void, delay = 750) {
    nextStep = step;
    remaining = delay;
    if (paused) return;
    due = performance.now() + delay;
    timer = setTimeout(() => { nextStep = undefined; step(); }, delay);
  }
  function pause() {
    if (paused || disposed) return;
    paused = true;
    remaining = Math.max(0,due - performance.now());
    clearTimeout(timer);
    flight?.pause();
  }
  function resume() {
    if (!paused || disposed) return;
    paused = false;
    if (flight?.playState === 'paused') flight.play();
    if (nextStep) schedule(nextStep,remaining);
  }
  const cancel = () => { clearTimeout(timer); nextStep = undefined; flight?.cancel(); flight = undefined; };
  const dispose = () => { if (disposed) return; disposed = true; cancel(); media.removeEventListener('change',replay); dog.dispose(); };
  const enter = (skipped: boolean) => { if (disposed) return; const exposure = { shown: true, skipped, completed }; dispose(); begin(exposure); };
  const start = actionButton('cta', '', () => enter(introducing));
  start.classList.add('preview-start');
  start.setAttribute('aria-label','Start Practice');
  const skipHint = el('span','preview-skip-hint','(Skip Intro)');
  skipHint.setAttribute('aria-hidden','true');
  start.append(el('span','','Start Practice'),skipHint);
  const again = button('Replay',() => replay());
  const actions = el('div','control-row preview-actions'); actions.append(navigation,again); actions.hidden = true;
  const controls = el('div','activity-setup-toolbar preview-toolbar ui-controls');
  if (onBack) {
    const back = button('',() => { if (disposed) return; dispose(); onBack(); });
    back.classList.add('preview-back');
    const arrow = el('span','','← '); arrow.setAttribute('aria-hidden','true');
    back.append(arrow, document.createTextNode('Back to setup'));
    controls.append(back);
  }
  controls.append(start);
  const caught = () => {
    if (disposed) return;
    toy.hidden = true; node.classList.remove('preview-introducing'); dog.pose('happy');
    introducing = false; completed = true; skipHint.hidden = true; again.disabled = false; again.hidden = false; navigation.hidden = total < 2; actions.hidden = false;
    caption.textContent = 'You’ve met your notes — review them, or press Start Practice.';
    status.textContent = 'You’ve met your notes. Start when you’re ready, or replay.';
  };
  const finish = () => {
    if (media.matches) { caught(); return; }
    const origin = toy.getBoundingClientRect();
    flight?.cancel();
    dog.pose('catch');
    // Follow the same muzzle anchor as the reward, including fitted stages.
    const mouth = dog.mouth();
    if (!mouth) { caught(); return; }
    dog.node.append(toy); toy.hidden = false;
    const bounds = dog.node.getBoundingClientRect();
    const scale = bounds.width / dog.node.offsetWidth || 1;
    toy.style.transformOrigin = '11px 11px';
    toy.style.left = `${(mouth.x-bounds.left)/scale-11}px`;
    toy.style.top = `${(mouth.y-bounds.top)/scale-11}px`;
    const target = toy.getBoundingClientRect();
    const dx = (origin.left-target.left)/scale, dy = (origin.top-target.top)/scale;
    flight = toy.animate([{ transform: `translate(${dx}px,${dy}px) rotate(-30deg)` },{ transform: 'translate(0,0) rotate(20deg)' }],{ duration: 750, easing: 'ease-out', fill: 'forwards' });
    schedule(caught);
  };
  function replay() {
    if (disposed) return; cancel(); node.classList.add('preview-introducing'); dog.pose('happy'); toy.hidden = true;
    introducing = true; skipHint.hidden = false; again.disabled = true; again.hidden = true; navigation.hidden = true; actions.hidden = true; status.textContent = '';
    caption.textContent = 'Quick note preview — or press Start Practice to jump straight in.';
    showNote(0,media.matches);
    if (media.matches) { caught(); return; }
    let index = 0;
    const bounce = () => {
      if (disposed) return;
      if (index === total) { finish(); return; }
      flight?.cancel(); showNote(index);
      stage.append(toy); toy.style.transformOrigin = ''; toy.hidden = false;
      const head = stage.querySelector('.notehead')!.getBoundingClientRect(), bounds = stage.getBoundingClientRect();
      const scale = bounds.width / stage.offsetWidth || 1;
      const x = (head.left+head.width/2-bounds.left)/scale-11;
      toy.style.left = `${x}px`; toy.style.top = `${(head.top-bounds.top)/scale-22}px`;
      const left = -x-32, right = stage.offsetWidth-x+32;
      const desktop = matchMedia('(min-width: 769px)').matches;
      const apex = desktop ? -105 : -49;
      const edge = desktop ? -90 : -65;
      // Both sides of the wrap are outside the clipped staff: never fly backwards across it.
      // Each cycle enters from the left, touches the centered note, then bounces out right.
      flight = toy.animate([
        {transform:`translate(${right}px,${edge}px) rotate(20deg)`,offset:0},
        {transform:`translate(${right}px,${edge}px) rotate(20deg)`,offset:.01,easing:'steps(1,end)'},
        {transform:`translate(${left}px,${edge}px) rotate(-20deg)`,offset:.011},
        {transform:`translate(${left/2}px,${apex}px) rotate(-10deg)`,offset:.2555},
        {transform:'translate(0,0) rotate(0)',offset:.5},
        {transform:`translate(${right/2}px,${apex}px) rotate(10deg)`,offset:.75},
        {transform:`translate(${right}px,${edge}px) rotate(20deg)`,offset:1},
      ],{duration:1500,fill:'forwards'});
      schedule(() => {
        if (disposed) return;
        stage.querySelector('.preview-note')!.classList.add('revealed');
        announce();
        index++;
        if (index === total) dog.pose('beg');
        schedule(bounce);
      },750);
    };
    bounce();
  }
  again.hidden = true;
  header.append(heading,actions,caption);
  node.append(controls,header,status,scene);
  media.addEventListener('change',replay);
  return { node, dispose, pause, resume, start: () => { heading.focus(); replay(); } };
}
