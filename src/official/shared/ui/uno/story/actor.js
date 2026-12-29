// Mounts one drawing and keeps it alive. A story drawing returns a whole SVG string for every pose, and says
// which drawing it is with data-drawing on its <svg>. The same name means the same elements, order and attributes,
// so a frame only patches what changed. A new name, as when Trooper stands up, is mounted again in the same place.
let sequence = 0;
export const nextId = () => 'uno' + ++sequence;
// One entry for each element: its opening tag, and everything that closes before the next one opens.
const ownTestRe = /\b(?:uno|trooper|percy|daisy|ollie|squirrels)-/;
const ownRe = /\b(?:uno|trooper|percy|daisy|ollie|squirrels)-/g;
const isAsciiLetter = (code) => (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
const isAttrChar = (code) =>
  (code >= 97 && code <= 122) || (code >= 65 && code <= 90) || (code >= 48 && code <= 57) || code === 95 || code === 58 || code === 45;
function splitTags(str) {
  const out = [];
  const len = str.length;
  let i = 0;
  while (i < len) {
    const start = str.indexOf('<', i);
    if (start < 0) break;
    if (start + 1 >= len || !isAsciiLetter(str.charCodeAt(start + 1))) {
      i = start + 1;
      continue;
    }
    const gt = str.indexOf('>', start + 2);
    if (gt < 0) break;
    let end = gt + 1;
    while (end < len) {
      const nextLt = str.indexOf('<', end);
      if (nextLt < 0) { end = len; break; }
      if (str.charCodeAt(nextLt + 1) === 47) end = nextLt + 2;
      else { end = nextLt; break; }
    }
    out.push(str.slice(start, end));
    i = end;
  }
  return out;
}
function seedAttrs(tag, own) {
  const map = new Map();
  const gt = tag.indexOf('>');
  const limit = gt < 0 ? tag.length : gt;
  let pos = 0;
  while (pos < limit) {
    const eq = tag.indexOf('="', pos);
    if (eq < 0 || eq >= limit) break;
    let kStart = eq - 1;
    while (kStart >= 0 && isAttrChar(tag.charCodeAt(kStart))) kStart--;
    const key = tag.slice(kStart + 1, eq);
    const valStart = eq + 2;
    const valEnd = tag.indexOf('"', valStart);
    if (valEnd < 0 || valEnd >= limit) break;
    if (key && key !== 'role') map.set(key, own(tag.slice(valStart, valEnd)));
    pos = valEnd + 1;
  }
  return map;
}
const nameOf = (tag) => {
  const idx = tag.indexOf(' data-drawing="');
  if (idx < 0) return undefined;
  const start = idx + 15;
  const end = tag.indexOf('"', start);
  return end > start ? tag.slice(start, end) : undefined;
};
// What may not change between two poses of one drawing: each element, its id, its attributes and where it closes.
const shape = (tag) => tag.replace(/(?<! id)="[^"]*"/g, '').replace(/>[^<]+/g, '>');
// Fast allocation-free comparison matching shape(a) === shape(b).
function sameShape(a, b) {
  let i = 0, j = 0;
  const la = a.length, lb = b.length;
  while (i < la || j < lb) {
    if (i >= la || j >= lb || a.charCodeAt(i) !== b.charCodeAt(j)) return false;
    const ch = a.charCodeAt(i);
    if (ch === 61 && a.charCodeAt(i + 1) === 34) { // '="'
      // Keep id="..." verbatim; skip value of all other attributes.
      const keepId = i >= 3 && a.charCodeAt(i - 1) === 100 && a.charCodeAt(i - 2) === 105 && a.charCodeAt(i - 3) === 32;
      if (!keepId) {
        const ea = a.indexOf('"', i + 2);
        const eb = b.indexOf('"', j + 2);
        if (ea < 0 || eb < 0) return a.slice(i) === b.slice(j);
        i = ea + 1;
        j = eb + 1;
        continue;
      }
    } else if (ch === 62) { // '>'
      i++;
      j++;
      const na = a.indexOf('<', i);
      const nb = b.indexOf('<', j);
      const ta = na < 0 ? la : na;
      const tb = nb < 0 ? lb : nb;
      if (ta > i || tb > j) {
        i = ta;
        j = tb;
      }
      continue;
    }
    i++;
    j++;
  }
  return true;
}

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
  const own = (value) => (value.indexOf('-') < 0 || !ownTestRe.test(value) ? value : value.replace(ownRe, id + '-'));
  const host = document.createElement('div');
  host.innerHTML = own(markup);
  const root = host.firstElementChild;
  let nodes = [root, ...root.querySelectorAll('*')],
    drawn = [...root.children];
  let shown = markup,
    previous = splitTags(markup);
  let attrMaps = previous.map((tag) => seedAttrs(tag, own));
  root.dataset.uno = 'storybook';
  root.setAttribute('aria-hidden', 'true');
  root.removeAttribute('role');

  function patch(node, before, tag, cache) {
    if (before === tag) return;
    const gt = tag.indexOf('>');
    const limit = gt < 0 ? tag.length : gt;
    let pos = 0;
    while (pos < limit) {
      const eq = tag.indexOf('="', pos);
      if (eq < 0 || eq >= limit) break;
      let kStart = eq - 1;
      while (kStart >= 0 && isAttrChar(tag.charCodeAt(kStart))) kStart--;
      const key = tag.slice(kStart + 1, eq);
      const valStart = eq + 2;
      const valEnd = tag.indexOf('"', valStart);
      if (valEnd < 0 || valEnd >= limit) break;
      pos = valEnd + 1;
      // The live dog is decoration. The words beside him carry the meaning.
      if (!key || key === 'role') continue;
      const text = own(tag.slice(valStart, valEnd));
      if (cache.get(key) !== text) {
        cache.set(key, text);
        node.setAttribute(key, text);
      }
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
    const prevAttrs = seedAttrs(previous[0], own);
    const nextAttrs = seedAttrs(now[0], own);
    for (const key of prevAttrs.keys()) if (!nextAttrs.has(key)) root.removeAttribute(key);
    attrMaps = now.map((tag) => seedAttrs(tag, own));
    for (const [key, text] of nextAttrs) {
      if (root.getAttribute(key) !== text) root.setAttribute(key, text);
    }
    previous = now;
    mounted(art);
  }
  // Whether these are two poses of one drawing. Unchanged text needs no closer look.
  function sameDrawing(now) {
    const name = nameOf(now[0]);
    if (!name) faults.report('A live drawing has no data-drawing name', '');
    if (!name || name !== nameOf(previous[0])) return false;
    const [a, b] = now.length < previous.length ? [now, previous] : [previous, now];
    const at = b.findIndex((tag, i) => tag !== a[i] && (!a[i] || !sameShape(tag, a[i])));
    if (at < 0) return true;
    const [was, is] = [previous, now].map((list) => (list[at] ? shape(list[at]) : 'nothing'));
    faults.report(`Drawing "${name}" changed shape at element ${at}: ${was} became ${is}`, name);
    return false;
  }
  const art = {
    root,
    part: (name) => root.querySelector('#' + id + '-' + name) ?? root.querySelector(`[data-part="${name}"]`),
    draw(next) {
      if (next === shown) return;
      shown = next;
      const now = splitTags(next);
      if (!sameDrawing(now)) return remount(next, now);
      for (let i = 0; i < now.length; i++) patch(nodes[i], previous[i], now[i], attrMaps[i]);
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
    hiddenTimer = 0,
    last = -Infinity;
  function tick(now) {
    raf = 0;
    if (document.hidden) return;
    if (now - last < gap) return request();
    last = now;
    if (!node.checkVisibility()) {
      if (node.isConnected && !hiddenTimer) {
        hiddenTimer = setTimeout(() => { hiddenTimer = 0; request(); }, 250);
      }
      return;
    }
    if (frame(performance.now())) request();
  }
  function request() {
    if (!raf && !hiddenTimer && !document.hidden) raf = requestAnimationFrame(tick);
  }
  const resume = () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
      clearTimeout(hiddenTimer);
      hiddenTimer = 0;
    } else request();
  };
  document.addEventListener('visibilitychange', resume);
  return {
    request,
    dispose() {
      cancelAnimationFrame(raf);
      raf = 0;
      clearTimeout(hiddenTimer);
      hiddenTimer = 0;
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
