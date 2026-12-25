// Mounts one drawing and keeps it alive. Story drawings return a whole SVG string for every
// pose, always with the same elements in the same order, so a frame only patches attributes.
// A drawing that really changes, as when Trooper stands up, is mounted again in the same place.
let sequence = 0;
export const nextId = () => 'uno' + ++sequence;
const tags = /<[a-zA-Z][^>]*>/g;
const attrs = /([\w:-]+)="([^"]*)"/g;

export function actor(markup) {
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
  return {
    root,
    part: (name) => root.querySelector('#' + id + '-' + name),
    draw(next) {
      if (next === shown) return;
      shown = next;
      const now = next.match(tags);
      const changed = now.length !== previous.length;
      if (changed) {
        host.innerHTML = own(next);
        const fresh = host.firstElementChild;
        nodes = [root, ...fresh.querySelectorAll('*')];
        for (const node of drawn) node.remove();
        drawn = [...fresh.children];
        root.prepend(...drawn);
      }
      for (let i = 0; i < (changed ? 1 : now.length); i++) {
        if (previous[i] === now[i]) continue;
        for (const [, key, value] of now[i].matchAll(attrs)) {
          const text = own(value);
          if (nodes[i].getAttribute(key) !== text) nodes[i].setAttribute(key, text);
        }
      }
      previous = now;
    },
  };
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
