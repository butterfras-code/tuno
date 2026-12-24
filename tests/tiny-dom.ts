/** Just enough DOM to build a settings view and operate it in a unit test. No layout or CSS. */
type Listener = (event: TinyEvent) => void;
interface TinyEvent { type: string; target: TinyElement; preventDefault(): void; [key: string]: unknown }

const kebab = (name: string) => name.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase());

export class TinyElement {
  readonly tag: string;
  children: TinyElement[] = [];
  parentElement: TinyElement | null = null;
  readonly attributes = new Map<string, string>();
  hidden = false; disabled = false; checked = false; open = false; tabIndex = 0;
  type = ''; name = ''; title = ''; scrollTop = 0;
  private text = '';
  private chosen: string | undefined;
  private readonly listeners = new Map<string, Listener[]>();
  readonly dataset: Record<string, string>;
  readonly classList = {
    add: (...names: string[]) => { this.className = [...new Set([...this.classes(), ...names])].join(' '); },
    remove: (...names: string[]) => { this.className = this.classes().filter(name => !names.includes(name)).join(' '); },
    toggle: (name: string, on = !this.classes().includes(name)) => { this.classList[on ? 'add' : 'remove'](name); return on; },
    replace: (from: string, to: string) => { this.className = this.classes().map(name => name === from ? to : name).join(' '); },
    contains: (name: string) => this.classes().includes(name),
  };
  constructor(tag: string) {
    this.tag = tag;
    this.dataset = new Proxy({}, {
      get: (_, key) => this.getAttribute('data-' + kebab(String(key))) ?? undefined,
      set: (_, key, value) => { this.setAttribute('data-' + kebab(String(key)), String(value)); return true; },
    });
  }
  private classes() { return this.className.split(/\s+/).filter(Boolean); }
  get className() { return this.getAttribute('class') ?? ''; }
  set className(value: string) { this.setAttribute('class', value); }
  get id() { return this.getAttribute('id') ?? ''; }
  set id(value: string) { this.setAttribute('id', value); }
  get value() { return this.chosen ?? this.children[0]?.value ?? ''; }
  set value(value: string) { this.chosen = String(value); }
  get textContent(): string { return this.text + this.children.map(child => child.textContent).join(''); }
  set textContent(value: string) { this.children = []; this.text = value; }
  set innerHTML(_: string) { /* Decorative icons only. */ }
  get nextElementSibling(): TinyElement | null { const row = this.parentElement?.children ?? []; return row[row.indexOf(this) + 1] ?? null; }
  setAttribute(name: string, value: string) { this.attributes.set(name, String(value)); }
  getAttribute(name: string) { return this.attributes.get(name) ?? null; }
  append(...nodes: (TinyElement | string)[]) {
    for (const node of nodes) {
      if (typeof node === 'string') { this.text += node; continue; }
      node.remove(); node.parentElement = this; this.children.push(node);
    }
  }
  add(node: TinyElement) { this.append(node); }
  remove() {
    if (this.parentElement) this.parentElement.children = this.parentElement.children.filter(node => node !== this);
    this.parentElement = null;
  }
  replaceChildren(...nodes: TinyElement[]) { for (const node of [...this.children]) node.remove(); this.text = ''; this.append(...nodes); }
  replaceWith(node: TinyElement) {
    const parent = this.parentElement!;
    node.parentElement = parent; parent.children = parent.children.map(child => child === this ? node : child); this.parentElement = null;
  }
  insertBefore(node: TinyElement, before: TinyElement) {
    node.remove(); node.parentElement = this; this.children.splice(this.children.indexOf(before), 0, node);
  }
  addEventListener(type: string, listener: Listener) { this.listeners.set(type, [...this.listeners.get(type) ?? [], listener]); }
  fire(type: string, details: Record<string, unknown> = {}) {
    for (const listener of this.listeners.get(type) ?? []) listener({ type, target: this, preventDefault() {}, ...details });
  }
  click() { if (!this.disabled) this.fire('click'); }
  /** What a browser does when someone taps a checkbox or radio button. */
  check(on = true) { this.checked = on; this.fire('change'); }
  focus() {}
  private matches(simple: string) {
    return [...simple.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]|\.([\w-]+)|#([\w-]+)|([\w-]+)/g)].every(([, attribute, value, cls, id, tag]) =>
      attribute ? this.attributes.has(attribute) && (value === undefined || this.getAttribute(attribute) === value)
        : cls ? this.classes().includes(cls) : id ? this.id === id : this.tag === tag);
  }
  querySelectorAll(selector: string): TinyElement[] {
    return selector.split(',').flatMap(option => option.trim().split(/\s+/).reduce<TinyElement[]>(
      (from, simple) => [...new Set(from.flatMap(node => node.descendants()))].filter(node => node.matches(simple)), [this]));
  }
  querySelector(selector: string) { return this.querySelectorAll(selector)[0] ?? null; }
  private descendants(): TinyElement[] { return this.children.flatMap(child => [child, ...child.descendants()]); }
}

/** Installed for the whole test file; Node runs each file in its own process. */
export function installTinyDom() {
  Object.assign(globalThis, {
    HTMLElement: TinyElement,
    document: { createElement: (tag: string) => new TinyElement(tag), createElementNS: (_: string, tag: string) => new TinyElement(tag) },
    Option: class extends TinyElement { constructor(label: string, value: string) { super('option'); this.textContent = label; this.value = value; } },
  });
}
