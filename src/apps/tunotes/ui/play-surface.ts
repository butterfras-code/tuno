import { stringRegion } from './string-region.ts';
import type { createFingeringPanel } from '../../../shared/input/fingering-panel.ts';
import { device } from '../../../shared/input/hand-stage.ts';
import { button, el } from '../../../shared/ui/components.ts';

/** Fit a flexible play layout to the space left by the real navigation/footer.
 * Scale up on classroom displays; scale down only below the layout's minimum
 * usable dimensions. Transforming the stage preserves SVG and pointer geometry.
 * Setup, introduction and results retain normal document scrolling and browser text zoom.
 */
export function playSurface(home: HTMLElement, options: HTMLElement, dock?: ReturnType<typeof createFingeringPanel>['dock']) {
  const preferenceKey = 'tunotes:classroom-display';
  let classroom = false;
  try { classroom = localStorage.getItem(preferenceKey) === 'true'; } catch { /* Session-only preference. */ }
  const label = el('label','setting');
  const setting = el('input'); setting.type = 'checkbox'; setting.checked = classroom;
  label.append(setting,document.createTextNode(' Classroom display'));
  const description = el('p','muted','Larger notes and controls during play. Saved on this display.');
  description.id = 'classroom-display-help'; setting.setAttribute('aria-describedby',description.id);
  const group = el('section','display-settings'); group.append(label,description); options.insertBefore(group,options.children[1] ?? null);
  let stage: HTMLElement | undefined, viewport: HTMLElement | undefined;
  let frame = 0, disposed = false;
  let readyBounds: {width:number; height:number; top:number} | undefined;
  const header = home.querySelector<HTMLElement>('.notes-workspace-header')!;
  const footer = home.querySelector<HTMLElement>('footer')!;
  const tools = button('Tools', () => {
    if (home.hasAttribute('data-tools')) return closeTools();
    home.setAttribute('data-tools','');
    document.addEventListener('pointerdown',dismiss);
    document.addEventListener('keydown',dismiss);
    tools.setAttribute('aria-expanded','true');
    (home.matches('[data-fold]:not([data-beside])')
      ? home.querySelector<HTMLElement>('.interaction-selector button') : footer.querySelector<HTMLElement>('button'))?.focus();
  });
  tools.classList.add('stand-tools');
  tools.setAttribute('aria-expanded','false');
  const closeTools = () => {
    if (!home.hasAttribute('data-tools')) return;
    document.removeEventListener('pointerdown',dismiss);
    document.removeEventListener('keydown',dismiss);
    home.removeAttribute('data-tools'); tools.setAttribute('aria-expanded','false');
  };
  const selected = (event: Event) => {
    if (event.target instanceof Element && event.target.closest('.interaction-selector button:not([aria-haspopup]),.instrument-picker button')) closeTools();
  };
  const dismiss = (e: Event) => {
    if (!home.hasAttribute('data-tools')) return;
    if (e instanceof KeyboardEvent) {
      if (e.key === 'Escape' && !home.querySelector(':popover-open,dialog[open]:not(.tug-inline)')) { closeTools(); tools.focus(); }
    } else if (e.target instanceof Element && !e.target.closest('.stand-tools,.interaction-selector,.instrument-picker,footer,dialog,:popover-open')) closeTools();
  };
  const insets = el('div','stand-insets');
  if (dock) {
    header.append(tools,insets);
    home.addEventListener('click',selected);
  }
  const clear = () => {
    closeTools(); dock?.(); readyBounds = undefined;
    home.classList.remove('music-stand');
    stringRegion(home);
    for (const name of ['short','hand','compact','display','fold','slim','tight','beside']) home.removeAttribute('data-'+name);
    stage?.classList.remove('play-stage','play-stage--compact','play-stage--short','play-stage--turn-wide');
    stage?.style.removeProperty('width'); stage?.style.removeProperty('height'); stage?.style.removeProperty('transform'); stage?.style.removeProperty('top');
    stage?.style.removeProperty('--play-scale');
    viewport?.classList.remove('play-viewport');
  };
  const fit = () => {
    frame = 0;
    const next = [...home.querySelectorAll<HTMLElement>('.practice-view[data-screen="playing"], .multiplayer-round:not([hidden])')]
      .find(node => !node.closest('[hidden]'));
    if (next !== stage) {
      clear(); stage = next;
      viewport = stage?.closest<HTMLElement>('.notes-workspace > section') ?? undefined;
      home.classList.toggle('is-playing',Boolean(stage));
      const fullscreen = home.querySelector<HTMLButtonElement>('.notes-fullscreen')!;
      if (fullscreen) fullscreen.hidden = !stage || stage.classList.contains('multiplayer-round') || !document.fullscreenEnabled;
      stage?.classList.add('play-stage'); viewport?.classList.add('play-viewport');
      // Starting after scrolling setup must not leave the play surface offscreen.
      if (stage) window.scrollTo(0,0);
    }
    if (!stage || !viewport) return;
    const challenge = stage.matches('.practice-view.challenge-active');
    const stands = !!dock && stage.matches('.practice-view');
    if (!stands && home.classList.contains('music-stand')) { const kept = [stage, viewport] as const; clear(); kept[0].classList.add('play-stage'); kept[1].classList.add('play-viewport'); }
    if (stands) {
      stage.style.width = stage.style.height = stage.style.transform = ''; stage.classList.remove('play-stage--compact','play-stage--short');
      home.classList.add('music-stand');
      home.style.setProperty('--stand-top',home.offsetTop+'px');
      home.toggleAttribute('data-display',classroom);
      const style = getComputedStyle(insets);
      const top = header.getBoundingClientRect().bottom;
      const safe = {left:parseFloat(style.paddingLeft),right:parseFloat(style.paddingRight),bottom:parseFloat(style.paddingBottom)};
      // Collapsing navigation at Go must not stretch a calibrated grip, even on a side edge.
      const screen = device();
      if (!readyBounds || readyBounds.width !== screen.width || readyBounds.height !== screen.height ||
          !header.querySelector('.round-bar:not([hidden])')) readyBounds = {...screen,top};
      const hand = dock({...screen,height:home.offsetTop+home.clientHeight,safe,top:readyBounds.top,
        sideNavigation:innerWidth >= 560 ? {top:home.offsetTop+parseFloat(getComputedStyle(home).paddingTop),width:370} : undefined,
        reading:{width:196,height:118}},schedule,challenge);
      stringRegion(home,hand && 'reading' in hand ? hand.reading : undefined);
      home.toggleAttribute('data-hand',!!hand);
      for (const edge of ['bottom','left','right'] as const) {
        home.style.setProperty('--reserve-'+edge,(hand?.edge === edge ? hand.depth : edge === 'right' && hand && 'rightInset' in hand ? hand.rightInset : 0)+'px');
      }
      home.style.setProperty('--tools-top',top+'px');
      const width = viewport.clientWidth, height = viewport.clientHeight;
      home.toggleAttribute('data-short',height < 344 && width >= 440);
      home.toggleAttribute('data-compact',width < 720);
      home.toggleAttribute('data-slim',width < 300);
      // A hand that needs half of a small phone. The buttons share one row so the notes stay readable.
      home.toggleAttribute('data-tight',hand?.edge === 'bottom' && height < 290 && width >= 300 && width < 440);
      // Beside a side hand on an upright phone, the ways to answer stay under the music in two rows, so their names stay whole.
      home.toggleAttribute('data-beside',!!hand && hand.edge !== 'bottom' && width < 440 && height >= 380);
      home.toggleAttribute('data-fold',width < 300 || height < 505 || width < 800 && height < 680);
      return;
    }
    const multiplayer = stage.classList.contains('multiplayer-round');
    const warning = viewport.querySelector<HTMLElement>('.multiplayer-fit-warning:not([hidden])');
    const inset = warning ? warning.offsetHeight+16 : 0;
    const width = viewport.clientWidth, height = viewport.clientHeight-inset;
    if (!width || !height) return;
    stage.style.top = `${inset}px`;
    const head = stage.classList.contains('multiplayer-round--head-to-head');
    const pairs = multiplayer && stage.querySelectorAll('.multiplayer-seat').length > 1;
    const portrait = width < height;
    // Base the split on the usable play area after navigation and browser chrome.
    const turnWide = stage.classList.contains('multiplayer-round--turns') && width >= 540 && height < 470 && width >= 1.5 * height;
    stage.classList.toggle('play-stage--turn-wide',turnWide);
    const compact = turnWide || !pairs && width < 700;
    const short = !multiplayer && width >= 700 && height < 500;
    stage.classList.toggle('play-stage--short',short);
    stage.classList.toggle('play-stage--compact',compact);
    // The staff flexes above the reserved answer rows. Below these sizes the
    // entire surface still fits, with the multiplayer warning left actionable.
    const minWidth = turnWide ? 640 : head ? portrait ? 440 : 1120 : pairs ? 960 : compact ? 344 : 700;
    const physicalInput = Boolean(stage.querySelector('.note-entry[data-input-method="fingering"], .note-entry[data-input-method="keyboard"]'));
    // Thumb controls need a second row without shrinking their fixed touch targets.
    const inputMinHeight = stage.querySelector('.note-entry .fingering-trigger') ? 800 : 710;
    const minHeight = turnWide ? 282 : head ? portrait ? 1120 : 600 : short ? 280 : compact ? physicalInput ? inputMinHeight : 600 : 560;
    const preferredWidth = classroom ? 1000 : 1280;
    const preferredHeight = classroom ? 650 : 800;
    const grow = Math.max(1,Math.min(width/preferredWidth,height/preferredHeight));
    const scale = Math.min(grow,width/minWidth,height/minHeight);
    stage.style.width = `${width/scale}px`;
    stage.style.height = `${height/scale}px`;
    stage.style.transform = `scale(${scale})`;
    // Hand distances and touch targets stay physical even when the notation grows.
    stage.style.setProperty('--play-scale', String(scale));
  };
  const schedule = () => { if (!disposed && !frame) frame = requestAnimationFrame(fit); };
  setting.addEventListener('change',() => {
    classroom = setting.checked;
    try { localStorage.setItem(preferenceKey,String(classroom)); } catch { /* Still works without storage. */ }
    schedule();
  });
  const resize = new ResizeObserver(schedule);
  resize.observe(header); resize.observe(home); resize.observe(home.querySelector('.app-header')!);
  resize.observe(home.querySelector('footer')!);
  const changes = new MutationObserver(records => {
    if (records.some(record => record.type === 'childList'
      ? record.target instanceof Element && record.target.matches('.multiplayer-panels,.fingering-panel')
      : record.oldValue !== (record.target as Element).getAttribute(record.attributeName!))) schedule();
  });
  changes.observe(home,{subtree:true,childList:true,attributes:true,attributeOldValue:true,attributeFilter:['hidden','data-screen','data-input-method','data-grip-position','data-instrument']});
  window.addEventListener('resize',schedule);
  document.fonts.ready.then(schedule);
  schedule();
  return () => { disposed = true; cancelAnimationFrame(frame); resize.disconnect(); changes.disconnect(); window.removeEventListener('resize',schedule);
    home.removeEventListener('click',selected);
    clear(); tools.remove(); insets.remove();
  };
}
