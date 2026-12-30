import { createAppFooter } from '../shared/ui/app-footer.ts';
import { above } from './dock.ts';
import { el, sym } from './ui.ts';

/**
 * What sits under the tools: Mute all and the suite's footer. Phones and short screens have no room for another line,
 * so there the footer's choices open from one small button. `fit` decides which, and foot.css draws it.
 */
export function dockFoot(dock: HTMLElement, mute: HTMLElement, status: HTMLElement, speaker: HTMLElement) {
  const node = el('div', 'dock-foot'),
    footer = createAppFooter({ status }),
    choices = footer.querySelector<HTMLElement>('.information-navigation')!,
    more = choices.querySelector<HTMLElement>('.footer-more')!;
  const dots = sym('More: appearance, accessibility and help', 'more', undefined, 'More');
  dots.classList.add('foot-more');
  node.append(mute, dots, footer);
  const small = () => dots.offsetWidth > 0;
  /** Phones and short screens get the buttons. Pass the board's own size, in its own pixels. */
  function fit({ width, height }: { width: number; height: number }) {
    dock.dataset.foot = width < 700 || height <= 640 ? 'buttons' : 'line';
    if (!dock.offsetWidth) return;
    if (!small()) {
      choices.popover = null;
      dots.popoverTargetElement = null;
    } else if (choices.popover !== 'auto') {
      choices.popover = 'auto';
      dots.popoverTargetElement = choices;
    }
    if (choices.popover && choices.matches(':popover-open')) above(dock, choices, dots);
  }
  let home: (() => void) | undefined;
  choices.addEventListener('beforetoggle', (e) => {
    if (e.target !== choices) return;
    const opening = (e as ToggleEvent).newState === 'open';
    if (opening) above(dock, choices, dots);
    // On the smallest phones the microphone button takes the speaker's place, so the speaker waits in this list.
    if (opening && !speaker.offsetWidth) {
      const row = speaker.parentElement!;
      choices.prepend(speaker);
      home = () => row.append(speaker);
    } else if (!opening) {
      home?.();
      home = undefined;
    }
    // A connection problem is worth reading here too. Routine progress already lives under More.
    if (opening ? status.parentElement === footer : status.parentElement === choices)
      (opening ? choices : footer).append(status);
  });
  // A dialog closes this list. About or Privacy reopens the inner list it came from, which needs this one open first.
  // Any other hands the keyboard back to the button in the dock.
  let inner = false;
  choices.addEventListener('click', (e) => {
    inner = more.contains(e.target as Node);
    if (!choices.popover || inner) return;
    document.querySelector('dialog[open]')?.addEventListener('close', () => dots.focus(), { once: true });
  });
  footer.addEventListener(
    'close',
    () => {
      if (inner && choices.popover && !choices.matches(':popover-open')) choices.showPopover();
    },
    true,
  );
  return { node, fit };
}
