import classicUno from '../official/assets/character/classic/happy.svg';
import boneAsset from '../official/assets/volume-bone.svg';
import wonderlandBoneAsset from '../official/assets/volume-bone-wonderland.svg';
import unoAsset from '../official/assets/uno-happy.svg';
import wonderlandUnoAsset from '../official/assets/uno-happy-wonderland.svg';
import { noteName } from '../music/pitch.ts';
import { fromTarget, pitchReading, displayedHz } from '../practice/state.ts';
import type { PracticeState } from '../practice/state.ts';
import { pickAsset } from '../shared/theme/assets.ts';
import { subscribeTheme, type ThemeId } from '../shared/theme/state.ts';
import { onUnmount } from '../shared/ui/unmount.ts';

const volumeBones = { default: boneAsset, wonderland: wonderlandBoneAsset } as const;
const unoArt = { classic: classicUno, default: unoAsset, wonderland: wonderlandUnoAsset } as const;

export { el, button, actionButton, unavailableButton, row, field, select, numberInput } from '../shared/ui/components.ts';
import { el, button, field } from '../shared/ui/components.ts';
export function uno(className = ''): HTMLImageElement {
  const image = el('img', `uno ${className}`);
  Object.assign(image, { src: pickAsset(unoArt), alt: '', width: 300, height: 300 });
  onUnmount(image, subscribeTheme(theme => { image.src = pickAsset(unoArt, theme); }));
  return image;
}
/** The settings beside a tool's Start: one light strip, so that Start stays the main action. */
export function optionGroup(...options: HTMLElement[]) {
  const node = el('div', 'option-group');
  node.append(...options);
  for (const control of node.querySelectorAll('.control')) control.classList.replace('control', 'ui-control');
  return node;
}
/** One of two or three words, on the same track as the tools above. */
export function segmented<Value extends string | number>(label: string, options: readonly { value: Value; label: string }[], choose: (value: Value) => void) {
  const node = el('div', 'segmented');
  node.setAttribute('role', 'group');
  node.ariaLabel = label;
  const choices = options.map(option => {
    const choice = button(option.label, () => choose(option.value));
    choice.classList.replace('control', 'ui-control');
    node.append(choice);
    return choice;
  });
  return { node, update(value: Value, fits: (value: Value) => boolean = () => true) {
    choices.forEach((choice, index) => {
      choice.setAttribute('aria-pressed', String(options[index]!.value === value));
      choice.disabled = !fits(options[index]!.value);
    });
  } };
}
/** Something shown or hidden, drawn as a picture. Hidden, the picture is grey and struck through. */
export function iconToggle(label: string, picture: Element, toggle: () => void) {
  const node = button(label, toggle);
  node.classList.replace('control', 'ui-control');
  node.classList.add('icon-toggle');
  node.ariaLabel = node.title = label;
  const face = el('span', 'icon-toggle-face');
  face.append(picture);
  node.replaceChildren(face);
  return node;
}
/** A longer list in the strip opens the device's own menu, like the lists in tuNotes and Uno234. */
export function optionSelect(label: string, control: HTMLSelectElement) {
  const node = field(label, control);
  node.classList.add('option-select');
  return node;
}
/** A setting's name and value. A phone stacks them, with the name small above. */
export function optionText(node: HTMLElement, name: string, value: string) {
  if (node.textContent !== name + value) node.replaceChildren(el('span', 'option-name', name), el('span', '', value));
}
export function view(id: string, heading: string): HTMLElement {
  const node = el('section', 'practice-view');
  node.id = `view-${id}`;
  node.setAttribute('aria-label', heading);
  return node;
}
export function heading(title: string, subtitle: string): HTMLDivElement {
  const node = el('div', 'view-heading');
  node.append(el('h2', '', title), el('p', 'muted', subtitle));
  return node;
}
export function micStatusText(status: PracticeState['micStatus']) {
  return status === 'unreliable' ? 'None' : status;
}

export function pitchText(state: PracticeState) {
  const reading = pitchReading(state);
  if (!reading) return { note: '—', detail: 'No pitch selected', direction: 'Ready when you are.', brief: [''], summary: 'Activate Mic' };
  const cents = Math.abs(reading.cents) < 0.05 ? 0 : reading.cents;
  const signed = `${cents > 0 ? '+' : cents < 0 ? '−' : ''}${Math.abs(cents).toFixed(1)}`;
  const aimed = fromTarget(state);
  const direction = aimed ? aimed.words : cents === 0 ? 'In tune' : `${Math.abs(cents).toFixed(1)} cents ${cents > 0 ? 'sharp' : 'flat'}`;
  return {
    note: noteName(reading.writtenNote),
    detail: `${displayedHz(state)!.toFixed(1)} Hz · ${signed} cents`,
    direction,
    /** For the small box in the bottom strip. */
    brief: aimed ? aimed.off ? [`${aimed.cents}¢`, `${aimed.off > 0 ? 'above' : 'below'} target`] : ['', aimed.unit] : [`${signed}¢`],
    summary: `Concert ${noteName(reading.concertNote)} · Written ${noteName(reading.writtenNote)} · ${direction}`,
  };
}

/** Keep descriptive accessible names while using the shorter mobile captions. */
export function responsiveLabel(node: HTMLElement, desktop: string, mobile: string) {
  if (node.dataset.desktopLabel === desktop && node.dataset.mobileLabel === mobile) return;
  node.dataset.desktopLabel = desktop;
  node.dataset.mobileLabel = mobile;
  if (node instanceof HTMLButtonElement) node.setAttribute('aria-label', desktop);
  node.replaceChildren(el('span', 'desktop-label', desktop), el('span', 'mobile-label', mobile));
}

/** Compact volume button opens the existing range control without losing keyboard access. */
export function volumePopover(label: string, input: HTMLInputElement, options: { heading?: string; formatValue?: (value: string) => string } = {}) {
  const formatValue = options.formatValue ?? ((value: string) => `${value}%`);
  const applyThumb = (theme?: ThemeId) => {
    const asset = pickAsset(volumeBones, theme);
    // Base64 avoids embedded SVG quotes invalidating a CSS url() token.
    const thumb = asset.includes(';base64,') ? asset : `data:image/svg+xml;base64,${btoa(decodeURIComponent(asset.slice(asset.indexOf(',') + 1)))}`;
    input.style.setProperty('--volume-thumb', `url("${thumb}")`);
  };
  applyThumb();
  onUnmount(input, subscribeTheme(applyThumb));
  const wrapper = el('div', 'volume-popover mobile-only');
  const popup = el('div', 'volume-popup');
  popup.id = `${label.toLowerCase().replaceAll(' ', '-')}-popup`;
  popup.setAttribute('popover', 'auto');
  const value = el('output', '', formatValue(input.value || '0'));
  const title = el('div', 'volume-popup-heading');
  title.append(el('span', '', options.heading ?? 'Volume'), value);
  input.setAttribute('aria-label', label);
  popup.append(title, input, el('p', 'small muted', 'Drag the bone or use arrow keys'));
  const updateValue = () => {
    value.textContent = formatValue(input.value);
    const percent = (Number(input.value) - Number(input.min || 0)) / (Number(input.max || 100) - Number(input.min || 0)) * 100;
    input.style.setProperty('--volume-percent', `${percent}%`);
  };
  input.addEventListener('input', updateValue);
  const trigger = button('Volume');
  trigger.setAttribute('popovertarget', popup.id);
  popup.addEventListener('toggle', event => {
    if (event.newState !== 'open') return;
    updateValue();
    const box = trigger.getBoundingClientRect();
    popup.style.left = `${Math.max(8, Math.min(box.left, innerWidth - popup.offsetWidth - 8))}px`;
    popup.style.top = `${box.bottom + popup.offsetHeight + 8 < innerHeight ? box.bottom + 6 : Math.max(8, box.top - popup.offsetHeight - 6)}px`;
    input.focus();
  });
  wrapper.append(trigger, popup);
  return { node: wrapper, trigger };
}

/** Shared, anchored selector. Native popover dismissal preserves keyboard focus. */
let popupId = 0;
export function selectorPopover(label: string, options: readonly { value: string | number; label: string }[], onChange: (value: string) => void) {
  const trigger = button(label);
  trigger.setAttribute('aria-label', label);
  trigger.setAttribute('aria-haspopup', 'menu');
  const popup = el('div', 'selector-popup');
  popup.id = `selector-${++popupId}`;
  popup.setAttribute('popover', 'auto');
  popup.setAttribute('role', 'menu');
  popup.setAttribute('aria-label', label);
  trigger.setAttribute('popovertarget', popup.id);
  const choices = options.map(option => {
    const choice = button(option.label, () => { onChange(String(option.value)); popup.hidePopover(); trigger.focus(); });
    choice.setAttribute('role', 'menuitemradio');
    popup.append(choice);
    return choice;
  });
  popup.addEventListener('toggle', event => {
    trigger.setAttribute('aria-expanded', String(event.newState === 'open'));
    if (event.newState !== 'open') return;
    const box = trigger.getBoundingClientRect();
    popup.style.width = `${Math.max(120, box.width)}px`;
    popup.style.left = `${Math.max(8, Math.min(box.left, innerWidth - popup.offsetWidth - 8))}px`;
    popup.style.top = `${box.bottom + popup.offsetHeight + 8 < innerHeight ? box.bottom + 6 : Math.max(8, box.top - popup.offsetHeight - 6)}px`;
    (choices.find(choice => choice.getAttribute('aria-checked') === 'true') || choices[0])?.focus();
  });
  popup.addEventListener('keydown', event => {
    const index = choices.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === 'ArrowDown' ? (index + 1) % choices.length : event.key === 'ArrowUp' ? (index - 1 + choices.length) % choices.length : event.key === 'Home' ? 0 : event.key === 'End' ? choices.length - 1 : -1;
    if (next >= 0) { event.preventDefault(); choices[next]!.focus(); }
  });
  return { trigger, popup, update(value: string | number, text?: string) {
    trigger.textContent = `${text ?? options.find(option => String(option.value) === String(value))?.label ?? value} ▾`;
    choices.forEach((choice, index) => choice.setAttribute('aria-checked', String(String(options[index]!.value) === String(value))));
  } };
}
