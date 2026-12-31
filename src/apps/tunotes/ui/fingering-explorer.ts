import { names } from '../../../shared/brand/names.ts';
import { stringStop } from '../../../shared/input/fingering-code.ts';
import { placementKey } from '../../../shared/input/string-input.ts';
import { device } from '../../../shared/input/hand-stage.ts';
import { openBounds } from '../../../shared/input/hand-geometry.ts';
import { fitStrings, stringSurface } from '../../../shared/input/string-surface.ts';
import { createAppHeader } from '../../../shared/ui/app-header.ts';
import { el, select } from '../../../shared/ui/components.ts';
import { onUnmount } from '../../../shared/ui/unmount.ts';
import { mountLandscape } from '../../../official/site/landscape.ts';
import { pitchLabel, spokenPitch } from '../domain/notation.ts';
import { stringInstruments } from '../domain/presets.ts';
import { stringFingerings, writtenStringPitch } from '../domain/string-fingering.ts';
import { placementName } from '../domain/string-practice.ts';
import { explorerAudio } from './explorer-audio.ts';
import { stringRegion } from './string-region.ts';
import { explorerStaff } from './explorer-staff.ts';
import { brassChoices, brassExplorer } from './brass-explorer.ts';
import type { SlideLayouts } from './trombone.ts';
import './fingering-explorer.css';

/** A free instrument has one continuous input session. No Practice, prompt
 * generator, answer loop or student store is mounted here. */
export function mountExplorer(root: HTMLElement) {
  const home = el('main', 'notes-home explorer');
  home.id = 'home';
  home.tabIndex = -1;
  document.title = names.explorer + ' · ' + names.arcade;
  const header = createAppHeader(names.explorer, '');
  const paper = el('section', 'explorer-paper ui-controls');
  const chooser = select([...stringInstruments.map(i => ({ value:i.id, label:i.name })), ...brassChoices], change);
  chooser.setAttribute('aria-label', 'Instrument');
  chooser.className = 'ui-control';
  const staff = el('div','explorer-music');
  const reading = el('div','explorer-reading');
  reading.setAttribute('role','status');
  reading.setAttribute('aria-atomic','true');
  const note = el('strong'), detail = el('span');
  reading.append(note, detail);
  paper.append(chooser, staff, reading);
  const insets = el('div','stand-insets');
  home.append(header, paper, insets);
  root.append(home);
  mountLandscape(header);

  const audio = explorerAudio();
  const layouts: SlideLayouts = new Map();
  let brass: ReturnType<typeof brassExplorer> | undefined;
  let surface: ReturnType<typeof stringSurface>;
  let fitting: ReturnType<typeof fitStrings> | undefined;
  function layout() {
    const style = getComputedStyle(insets);
    const bounds = openBounds(device());
    bounds.safe = { left:parseFloat(style.paddingLeft), right:parseFloat(style.paddingRight), bottom:parseFloat(style.paddingBottom) };
    bounds.sideNavigation = {top:header.getBoundingClientRect().bottom + 6, width:370};
    bounds.top = bounds.sideNavigation.top;
    if (brass) {
      const area = brass.dock(bounds);
      stringRegion(home,area);
      paper.toggleAttribute('data-wide',area.width >= 440 && area.height < 360);
      home.removeAttribute('data-inline');
      return;
    }
    const g = surface.dock(bounds);
    stringRegion(home,g?.reading);
    paper.toggleAttribute('data-wide',!!g?.reading && g.reading.width >= 500 && g.reading.height < 360);
    // On touch the shared surface names the calibrated directions instead.
    if (matchMedia('(pointer: fine)').matches && !surface.input.actions.querySelector('.string-position')) {
      surface.input.actions.querySelector('.string-tip')!.textContent = 'High keys above · Low keys below';
    }
    home.style.setProperty('--explorer-right', (g?.edge === 'right' ? g.depth : g?.rightInset ?? 0) + 'px');
    home.style.setProperty('--explorer-bottom', (g?.edge === 'bottom' ? g.depth : 0) + 'px');
    home.toggleAttribute('data-inline', !g);
  }
  function change(id: string) {
    const instrument = stringInstruments.find(i => i.id === id);
    if (brass) {
      brass.dispose();
      brass = undefined;
    } else if (surface) {
      surface.input.dispose();
      surface.input.node.remove();
      audio.stop();
    }
    if (!instrument) {
      audio.enable();
      brass = brassExplorer(id,home,staff,note,detail,audio,layouts,layout);
      layout();
      if (document.activeElement === chooser) brass.focus();
      return;
    }
    const chart = stringFingerings.find(c => c.instrument === id)!;
    staff.replaceChildren(explorerStaff(instrument.clef));
    note.textContent = 'Play a string';
    detail.textContent = 'Hold a finger or string to see the other hand’s notes.';
    delete reading.dataset.code;
    const fit = () => {
      audio.stop();
      surface.input.enable(false);
      fitting = fitStrings(chart, {home, first:false, bounds:() => surface.bounds, finish() {
        fitting = undefined;
        surface.input.enable(true);
        layout();
        surface.move.focus({preventScroll:true});
      }});
    };
    surface = stringSurface(chart, code => {
      const pitch = writtenStringPitch(chart, code), stop = stringStop(code);
      if (!pitch || !stop) return;
      audio.play(pitch, instrument.transpose, stop.string);
      staff.replaceChildren(explorerStaff(instrument.clef, pitch));
      const held = placementName(stop.placement);
      const position = stop.position ? ' · ' + stop.position + ' position' : '';
      note.textContent = pitchLabel(pitch);
      detail.textContent = (stop.finger ? held + ' on ' : 'Open ') + stop.string + ' string' + position;
      if (instrument.transpose) {
        const sounding = pitchLabel({...pitch, octave:pitch.octave-instrument.transpose/12});
        detail.append(el('small', '', 'Sounds ' + sounding));
      }
      surface.input.strings.querySelectorAll('button').forEach(pad =>
        pad.toggleAttribute('data-played', pad.dataset.string === stop.string));
      reading.dataset.code = code;
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        note.getAnimations().forEach(a => a.cancel());
        note.animate([{transform:'scale(.90)'},{transform:'scale(1.06)'},{transform:'scale(1)'}], {duration:230});
      }
    }, fit, layout);
    const input = surface.input;
    const tip = input.actions.querySelector('.string-tip')!;
    if (instrument.transpose) tip.textContent = 'Sounds one octave lower';

    home.append(input.node);
    input.node.addEventListener('pointerdown', audio.enable, true);
    input.node.addEventListener('pointerup', audio.enable, true);
    input.node.addEventListener('click', audio.enable, true);
    input.strings.querySelectorAll('button').forEach(b => {
      b.prepend(el('strong','explorer-pitch'));
    });
    input.stops.querySelectorAll<HTMLButtonElement>('.string-stop').forEach(b => {
      for (const placement of chart.placements!) {
        if (placement.length === 1 || placement[0] !== b.dataset.finger) continue;
        const key = el('kbd',placement.endsWith('-') ? 'key-low' : 'key-high',placementKey(placement).toUpperCase());
        key.setAttribute('aria-hidden','true');
        b.lastElementChild!.before(key);
      }
      b.lastElementChild!.before(el('strong','explorer-finger-pitch'));
    });
    input.showPitches((pad, code) => {
      if (pad.dataset.code === code) return;
      if (!code) {
        delete pad.dataset.code;
        pad.querySelector('.explorer-finger-pitch')!.textContent = '';
        pad.setAttribute('aria-label', 'Finger ' + pad.dataset.finger + ', normal');
        return;
      }
      const stop = stringStop(code)!;
      const pitch = writtenStringPitch(chart, code)!;
      pad.dataset.code = code;
      if (pad.dataset.finger) {
        pad.querySelector('.explorer-finger-pitch')!.textContent = pitchLabel(pitch);
        pad.setAttribute('aria-label', placementName(stop.placement) + ' on ' + stop.string + ' string, ' + spokenPitch(pitch));
        return;
      }
      pad.querySelector('span')!.textContent = stop.finger ? stop.string + ' string' : '';
      pad.firstElementChild!.textContent = pitchLabel(pitch);
      pad.setAttribute('aria-label', 'Play ' + pad.dataset.string + ' string, ' + spokenPitch(pitch));
    });
    input.update({session:1,prompt:1},false);
    input.enable(true);
    layout();
    if (document.activeElement === chooser) input.stops.querySelector('button')?.focus({preventScroll:true});
  }
  change(chooser.value);
  const down = (e: KeyboardEvent) => {
    if (!fitting && !e.defaultPrevented && !document.querySelector('dialog[open], :popover-open') && (brass ?? surface.input).keydown(e)) audio.enable();
  };
  const up = (e: KeyboardEvent) => (brass ?? surface.input).keyup(e);
  const hidden = () => { if (document.hidden) { brass?.reset(); audio.stop(); } };
  window.addEventListener('keydown',down);
  window.addEventListener('keyup',up);
  window.addEventListener('resize',layout);
  document.addEventListener('visibilitychange',hidden);
  const unwatch = onUnmount(home, dispose);
  function dispose() {
    unwatch();
    window.removeEventListener('keydown',down);
    window.removeEventListener('keyup',up);
    window.removeEventListener('resize',layout);
    document.removeEventListener('visibilitychange',hidden);
    fitting?.close(false,false);
    if (brass) brass.dispose();
    else surface.input.dispose();
    audio.dispose();
    home.remove();
  }
  return dispose;
}
