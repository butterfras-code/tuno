// Mounts one drawing and keeps it alive. A story drawing returns a whole SVG string for every pose, and says
// which drawing it is with data-drawing on its <svg>. The same name means the same elements, order and attributes,
// so a frame only patches what changed. A new name, as when Trooper stands up, is mounted again in the same place.
let sequence = 0;
export const nextId = () => 'uno' + ++sequence;
// One entry for each element: its opening tag, and everything that closes before the next one opens.
const tags = /<[a-zA-Z][^>]*>[^<]*(?:<\/[^<]*)*/g;
const attrs = /([\w:-]+)="([^"]*)"/g;
const nameOf = (tag) => tag.match(/ data-drawing="([^"]+)"/)?.[1];
// What may not change between two poses of one drawing: each element, its id, its attributes and where it closes.
const shape = (tag) => tag.replace(/(?<! id)="[^"]*"/g, '').replace(/>[^<]+/g, '>');

// A drawing with no name, or one that changes shape under its name, is a mistake in the art. Tests replace this
// with a throw. In the app the dog is mounted again, which is always drawn correctly, and it is mentioned once.
const told = new Set();
export const faults = {
  report(message, drawing) {
    if (!told.has(drawing)) console.warn(message);
    told.add(drawing);
  },
};

// mounted(art) runs now and after every remount: the place to label a part or keep hold of one.
export function actor(markup, mounted = () => {}) {
  const id = nextId();
  // Several dogs share a page. Every id and paint reference belongs to one of them.
  const own = (value) =>
    value.includes('uno-') || value.includes('trooper-') ? value.replace(/\b(?:uno|trooper)-/g, id + '-') : value;
  const host = document.createElement('div');
  host.innerHTML = own(markup);
  const root = host.firstElementChild;
  let nodes = [root, ...root.querySelectorAll('*')],
    drawn = [...root.children];
  let shown = markup,
    previous = markup.match(tags);
  root.dataset.uno = 'storybook';
  root.setAttribute('aria-hidden', 'true');
  root.removeAttribute('role');

  function patch(node, before, tag) {
    if (before === tag) return;
    for (const [, key, value] of tag.matchAll(attrs)) {
      // The live dog is decoration. The words beside him carry the meaning.
      if (key === 'role') continue;
      const text = own(value);
      if (node.getAttribute(key) !== text) node.setAttribute(key, text);
    }
  }
  // The root stays, with its place on the page, its classes and anything the page added to it.
  function remount(next, now) {
    host.innerHTML = own(next);
    const fresh = host.firstElementChild;
    nodes = [root, ...fresh.querySelectorAll('*')];
    for (const node of drawn) node.remove();
    drawn = [...fresh.children];
    root.prepend(...drawn);
    for (const [, key] of previous[0].matchAll(attrs)) if (!now[0].includes(` ${key}="`)) root.removeAttribute(key);
    patch(root, previous[0], now[0]);
    previous = now;
    mounted(art);
  }
  // Whether these are two poses of one drawing. Unchanged text needs no closer look.
  function sameDrawing(now) {
    const name = nameOf(now[0]);
    if (!name) faults.report('A live drawing has no data-drawing name', '');
    if (!name || name !== nameOf(previous[0])) return false;
    const [a, b] = now.length < previous.length ? [now, previous] : [previous, now];
    const at = b.findIndex((tag, i) => tag !== a[i] && (!a[i] || shape(tag) !== shape(a[i])));
    if (at < 0) return true;
    const [was, is] = [previous, now].map((list) => (list[at] ? shape(list[at]) : 'nothing'));
    faults.report(`Drawing "${name}" changed shape at element ${at}: ${was} became ${is}`, name);
    return false;
  }
  const art = {
    root,
    part: (name) => root.querySelector('#' + id + '-' + name),
    draw(next) {
      if (next === shown) return;
      shown = next;
      const now = next.match(tags);
      if (!sameDrawing(now)) return remount(next, now);
      for (let i = 0; i < now.length; i++) patch(nodes[i], previous[i], now[i]);
      previous = now;
    },
  };
  if (!nameOf(previous[0])) faults.report('A live drawing has no data-drawing name', '');
  mounted(art);
  return art;
}

// Frames for a drawing that lives on its own clock. The caller answers true to keep going.
// Nothing runs while the page is hidden, off screen, or after the last answer.
export function ticker(node, frame, gap = 15) {
  let raf = 0,
    last = -Infinity;
  function tick(now) {
    raf = 0;
    if (document.hidden) return;
    if (now - last < gap) return request();
    last = now;
    if (!node.checkVisibility()) return node.isConnected ? request() : undefined;
    if (frame(performance.now())) request();
  }
  function request() {
    if (!raf && !document.hidden) raf = requestAnimationFrame(tick);
  }
  const resume = () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else request();
  };
  document.addEventListener('visibilitychange', resume);
  return {
    request,
    dispose() {
      cancelAnimationFrame(raf);
      raf = 0;
      document.removeEventListener('visibilitychange', resume);
    },
  };
}

// A blink every four or five seconds, never in step with a neighbor. Between blinks nothing runs.
export function blinks(wake) {
  let began = -Infinity,
    timer = 0;
  (function plan() {
    timer = setTimeout(
      () => {
        began = performance.now();
        wake();
        plan();
      },
      3400 + Math.random() * 2600,
    );
  })();
  return {
    moving: (now) => now - began < 190,
    value: (now) => (now - began < 190 ? Math.sin((Math.PI * Math.max(0, now - began)) / 190) : 0),
    dispose: () => clearTimeout(timer),
  };
}
