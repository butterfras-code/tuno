import { stringRegion } from './string-region.ts';
import { device } from '../../../shared/input/hand-stage.ts';
import { el } from '../../../shared/ui/components.ts';
import type { noteEntry } from './note-entry.ts';

/**
 * Lays a game out around the student's hand. The pads stay exactly where the hand screen showed them, the hand's edge
 * is reserved, and the game takes the rest of the window without scrolling. Any other input keeps the game's own page.
 * The bounds match Practice's (navigation, 318 px above a hand, 470 px beside one on a sideways phone), so one
 * hand has the same place in every activity.
 */
export function gameStand(play: HTMLElement, entry: Pick<ReturnType<typeof noteEntry>, 'dock' | 'node' | 'isFingering'>) {
  const insets = el('div','stand-insets'); play.append(insets);
  let home: HTMLElement | undefined, frame = 0, disposed = false;
  const schedule = () => { if (!disposed && !frame) frame = requestAnimationFrame(fit); };
  function leave() {
    if (!home) return;
    entry.dock();
    home.classList.remove('game-stand');
    stringRegion(home);
    for (const name of ['fold','wide','slim']) home.removeAttribute('data-'+name);
    for (const edge of ['bottom','left','right']) home.style.removeProperty('--reserve-'+edge);
    home.style.removeProperty('--stand-top');
    home = undefined;
  }
  function fit() {
    cancelAnimationFrame(frame); frame = 0;
    const here = play.closest<HTMLElement>('#home');
    if (!here || play.hidden || entry.node.hidden || !entry.isFingering) return leave();
    const { width, height, touch } = device(), small = Math.min(width,height) < 600, style = getComputedStyle(insets);
    const safe = {left:parseFloat(style.paddingLeft),right:parseFloat(style.paddingRight),bottom:parseFloat(style.paddingBottom)};
    // In a class the student bar sits above the game.
    const hand = entry.dock({width,height,touch,safe,top:here.offsetTop+(small ? 120 : 140),
      sideNavigation:width >= 560 ? {top:here.offsetTop,width:370} : undefined,reading:{width:196,height:118}},schedule,true);
    // A window too small for any hand keeps the pads in the page.
    if (!hand) return leave();
    if (!home) { home = here; home.classList.add('game-stand'); scrollTo(0,0); }
    home.style.setProperty('--stand-top',home.offsetTop+'px');
    const region = 'reading' in hand ? hand.reading : undefined;
    stringRegion(home, region);
    home.style.setProperty('--reserve-top',region ? (region.top-home.offsetTop)+'px' : '0px');
    const rightInset = 'rightInset' in hand ? hand.rightInset : 0;
    for (const edge of ['bottom','left','right'] as const) home.style.setProperty('--reserve-'+edge,(region && edge === 'left' ? region.left : hand.edge === edge ? hand.depth : edge === 'right' ? rightInset : 0)+'px');
    const w = region?.width ?? width-(hand.edge === 'bottom' ? safe.left+Math.max(safe.right,rightInset) : hand.depth), h = region?.height ?? height-home.offsetTop-(hand.edge === 'bottom' ? hand.depth : safe.bottom);
    home.toggleAttribute('data-fold',small || h < 560);
    home.toggleAttribute('data-wide',w >= 440 && w > h*1.15);
    home.toggleAttribute('data-slim',w < 300);
  }
  const resize = new ResizeObserver(schedule); resize.observe(play);
  const changes = new MutationObserver(schedule);
  changes.observe(entry.node,{attributes:true,attributeFilter:['hidden','data-input-method']});
  changes.observe(play,{attributes:true,attributeFilter:['hidden']});
  window.addEventListener('resize',schedule);
  return {
    /** Lay out now, before anything opens over the game. */
    fit,
    dispose() {
      disposed = true; cancelAnimationFrame(frame); leave();
      resize.disconnect(); changes.disconnect(); window.removeEventListener('resize',schedule);
    },
  };
}
