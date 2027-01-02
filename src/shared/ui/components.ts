import './focus-ring.ts';

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}
export function button(label: string, onClick?: () => void, primary = false): HTMLButtonElement {
  const node = el('button', primary ? 'control control--primary' : 'control', label);
  node.type = 'button';
  if (onClick) node.addEventListener('click', onClick);
  return node;
}
// Keep legacy paint off explicitly adopted actions. The containing group owns the palette.
export function actionButton(role: 'transport' | 'cta' | 'primary' | 'alternative', label: string, onClick: () => void) {
  const node = button(label, onClick);
  node.classList.replace('control', 'ui-control');
  if (role === 'alternative') recommendAction(node, false);
  else node.classList.add('control--' + role);
  return node;
}
// For action buttons only. Availability and selection belong to the caller.
export function recommendAction(node: HTMLButtonElement, recommended: boolean) {
  node.classList.remove('control', 'control--primary');
  node.classList.add('ui-control', 'control--cta');
  node.classList.toggle('control--alternative', !recommended);
}
export function unavailableButton(label: string, descriptionId: string): HTMLButtonElement {
  const node = button(label);
  node.disabled = true;
  node.setAttribute('aria-describedby', descriptionId);
  return node;
}
export function row(...children: HTMLElement[]): HTMLDivElement {
  const node = el('div', 'control-row');
  node.append(...children);
  return node;
}
export function field(label: string, control: HTMLInputElement | HTMLSelectElement): HTMLLabelElement {
  const node = el('label', 'field');
  // Keep options/output text out of the control's accessible name.
  control.setAttribute('aria-label', label);
  node.append(el('span', 'field-label', label), control);
  return node;
}
export function select(options: readonly { value: string | number; label: string }[], onChange?: (value: string) => void): HTMLSelectElement {
  const node = el('select', 'control');
  for (const item of options) node.add(new Option(item.label, String(item.value)));
  if (onChange) node.addEventListener('change', () => onChange(node.value));
  return node;
}
export function numberInput(min: number, max: number, value: number, step = '1'): HTMLInputElement {
  const node = el('input', 'control');
  Object.assign(node, { type: 'number', min: String(min), max: String(max), step, value: String(value), required: true });
  return node;
}
/** Native checkboxes or radios with a shared segmented presentation. */
export function segmentedOption(options: {
  label: string;
  content: Node;
  type: 'checkbox' | 'radio';
  checked: boolean;
  name?: string;
  value: string;
  changed: (input: HTMLInputElement) => void;
}) {
  const label = el('label', 'segmented-option');
  const input = el('input');
  Object.assign(input, { type: options.type, checked: options.checked, value: options.value, name: options.name ?? '' });
  input.setAttribute('aria-label', options.label);
  input.addEventListener('change', () => options.changed(input));
  label.append(input, options.content);
  return { label, input };
}
