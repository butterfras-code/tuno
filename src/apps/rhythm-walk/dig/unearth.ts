import type { Fraction } from '../../../music/fraction.ts';
import type { CountingAnswer } from '../../../music/counting/answer.ts';
import type { CountId, CountingPlan } from '../../../music/counting/plan.ts';
import { el } from '../../../shared/ui/components.ts';
import { createPlanEditor } from '../../count-writing/plan-editor.ts';
import type { AttemptRecord } from '../capture.ts';
import type { Spot } from '../clues.ts';
import { markTake } from '../take-marks.ts';
import { renderPassageTies } from '../shared/notation.ts';
import type { cast } from './cast.ts';
import { drawGrass, drawHole, drawTunnel, scatter, trunkOf } from './ground.ts';
import type { Ground, Point } from './ground.ts';
import { bpm, onsetsOf, runUp, secondsAt } from './knocks.ts';
import type { Knocks } from './knocks.ts';

export const soil = ['#7c5338', '#6b4532', '#573a30'] as const;
const pale = '#f0d9ae', ns = 'http://www.w3.org/2000/svg';
export const phone = matchMedia('(max-width:700px)');
/** The grass, a low hill and dotted earth, without the yard's plywood. `rise` lifts the hill, to hold the scores. */
export function drawField(ground: Ground, rise = 0): string {
  const { width, height, sky } = ground;
  const hill = sky - rise;
  let art = `<rect y="${hill - 30}" width="${width}" height="${60 + rise}" fill="#cfe3c4"/><path d="M0 ${hill - 24}Q${width * .25} ${hill - 42} ${width * .5} ${hill - 18}T${width} ${hill - 24}V${sky + 14}H0Z" fill="#9dbf83"/>`, y = sky;
  ground.layers.forEach((tall, i) => {
    let edge = `M0 ${y}`;
    for (let x = 60; x <= width + 60; x += 60) edge += ` Q${x - 30} ${y + (scatter(x + i * 31) - .5) * 11} ${x} ${y}`;
    art += `<path d="${edge}V${height}H0Z" fill="${soil[Math.min(i, 2)]}"/>`; y += tall;
  });
  for (let i = 0; i < width * (height - sky) / 2600; i++) art += `<ellipse cx="${scatter(i + 9) * width}" cy="${sky + 10 + scatter(i + 77) * (height - sky - 14)}" rx="${2 + scatter(i) * 4}" ry="${1.6 + scatter(i) * 3}" fill="${scatter(i) > .5 ? '#fff' : '#1f120c'}" opacity=".08"/>`;
  return art;
}
const svg = (name: string) => { const node = document.createElementNS(ns, 'svg'); node.setAttribute('class', name); node.setAttribute('aria-hidden', 'true'); return node; };
const size = (node: SVGElement, width: number, height: number) => { node.setAttribute('width', String(width)); node.setAttribute('height', String(height)); node.setAttribute('viewBox', `0 0 ${width} ${height}`); };
const frame = () => new Promise<void>(done => requestAnimationFrame(() => done()));

/** Pixels a second past the parts that are right. A long rhythm goes faster, so no run takes long. */
const hurry = (distance: number) => Math.max(460, distance / 3.4);
/** Seconds at each wrong spot. Many spots share about three seconds. */
const sniff = (spots: number) => Math.max(.16, Math.min(.5, 3 / spots));

/** A note, a count, a rest mark or a connection. Each comes up on its own. */
interface Part { nodes: { node: HTMLElement | SVGElement; scale: number }[]; key: string; time: number; right: boolean; dips: boolean; spot?: CountId; up: number; tie?: number; struck?: boolean }
/** Counts that were never checked stay off the page. A take adds its timing lines under the notes. */
export interface Checked { plan: CountingPlan; answer: CountingAnswer; spots: readonly Spot[]; counted?: boolean; take?: AttemptRecord | undefined }
type Cast = ReturnType<typeof cast>;

/** The student's own rhythm and counts over the dirt. Built from the same parts as the counting workspace, so every
 * rhythm and counting style looks the same in both. */
export function createUnearth(dogs: Cast, options: { knocks: Knocks; choose: (id: CountId) => void }) {
  const scroll = el('div', 'unearth-scroll'), land = el('div', 'unearth-land');
  const ground = svg('unearth-soil'), mounds = svg('unearth-mounds'), way = svg('unearth-tunnel'), clods = svg('unearth-clods');
  const workspace = el('div', 'practice-workspace'), passage = el('div', 'passage writing-workspace'), inner = el('div', 'passage-scroll'), strip = el('div', 'passage-strip');
  workspace.append(passage); passage.append(inner); inner.append(strip); workspace.inert = true;
  const lumps = el('div', 'unearth-lumps'), clue = el('p', 'unearth-clue');
  land.append(ground, workspace, mounds, way, dogs.pair.image, dogs.friends[0]!.image, dogs.solo.image, clods, lumps, clue);
  scroll.append(land);
  const map = el('div', 'unearth-map'); map.setAttribute('aria-hidden', 'true');
  const window_ = el('span', 'unearth-window');

  let editors: ReturnType<typeof createPlanEditor>[] = [], ties: ReturnType<typeof renderPassageTies> | null = null;
  let parts: Part[] = [], points: { time: number; x: number }[] = [], checked: Checked | null = null;
  let place = { width: 0, sky: 0, deep: 0, lane: 0, tunnel: 0, from: 0, height: 0 }, generation = 0, chosen: CountId | null = null;
  /** What the last Check left in the dirt. */
  let buriedBefore = new Set<string>();

  function clear() {
    editors.forEach(editor => editor.destroy()); editors = []; ties?.destroy(); ties = null; parts = [];
    strip.replaceChildren(); lumps.replaceChildren(); clue.textContent = ''; clods.replaceChildren(); mounds.replaceChildren();
  }
  const seconds = (position: Fraction) => secondsAt(checked!.plan, position);
  async function build(next: Checked) {
    cancel(); const turn = generation; clear(); checked = next; chosen = null;
    const { plan, answer } = next, measures = plan.source.measures;
    land.append(dogs.pair.image, dogs.friends[0]!.image, dogs.solo.image);
    strip.style.setProperty('--measure-count', String(measures.length));
    measures.forEach((measure, index) => {
      const editor = createPlanEditor(measure, index, { plan, answer: () => answer, result: () => null, palette: el('div'), activated() {}, hidden: () => true, check() {}, navigate() {}, reveal() {}, change() {} });
      editors.push(editor); strip.append(editor.card);
    });
    strip.classList.toggle('is-uncounted', next.counted === false);
    if (next.take) markTake(next.take, editors.map(editor => editor.card));
    const least = Math.max(280, ...editors.map(editor => Number.parseFloat(editor.card.style.getPropertyValue('--count-measure-width'))));
    strip.style.setProperty('--passage-measure-width', `${least}px`);
    const small = phone.matches, view = scroll.clientWidth, yard = small ? 84 : 200;
    place.width = Math.max(view, yard + least * measures.length + 24);
    land.style.width = `${place.width}px`; workspace.style.marginLeft = `${yard}px`; workspace.style.width = `${place.width - yard}px`;
    ties = renderPassageTies(measures, strip);
    // The notation settles its width on the next frames.
    await frame(); await frame(); await frame();
    // A popup that is closing has no layout, and its close event comes a little later.
    if (turn !== generation || !scroll.clientWidth) return false;
    ties.refresh(); collect(small); return true;
  }
  const within = (node: Element) => { const a = node.getBoundingClientRect(), b = land.getBoundingClientRect(); return { x: a.left - b.left, y: a.top - b.top, width: a.width, height: a.height }; };
  function collect(small: boolean) {
    const { plan, answer, spots } = checked!;
    const wrong = (id: string, problem: string) => spots.some(s => s.problems.some(p => p === problem) && (problem === 'tokens' ? s.count.id === id : s.count.unitId === id));
    const spotOf = (id: string) => spots.find(s => s.count.id === id || s.count.unitId === id)?.count.id;
    points = []; const ghosts: [Element, Element][] = [];
    let tie = 0;
    for (const symbol of plan.symbols) {
      const card = editors[symbol.measure]!.card, glyph = card.querySelector<SVGGElement>(`g[data-event="${symbol.event}"]`)!;
      const scale = glyph.ownerSVGElement!.getScreenCTM()!.a, box = (glyph.querySelector('ellipse') ?? glyph).getBoundingClientRect(), left = land.getBoundingClientRect().left;
      points.push({ time: seconds(symbol.start), x: box.left + box.width / 2 - left });
      const triplet = glyph.parentElement!.querySelector<SVGElement>(`text[data-tuplet="${symbol.event}"]`);
      const nodes = [glyph, ...triplet ? [triplet] : []].map(node => ({ node: node as SVGElement, scale }));
      for (const { node } of nodes) { const ghost = node.cloneNode(true) as SVGElement; ghost.setAttribute('class', 'unearth-ghost'); ghost.removeAttribute('data-event'); ghosts.push([node, ghost]); }
      parts.push({ nodes, key: `note:${symbol.source.id}`, time: seconds(symbol.start), right: true, dips: true, up: 1, struck: symbol.source.kind === 'note' && !symbol.tiedToPrevious });
      if (symbol.source.tieNext) parts.push({ nodes: [], key: `tie:${symbol.source.id}`, time: seconds(symbol.end), right: true, dips: true, up: 1, tie: tie++ });
    }
    for (const [node, ghost] of ghosts) node.before(ghost);
    if (checked!.counted !== false) { for (const count of plan.counts) {
      const slot = strip.querySelector<HTMLElement>(`.count-slot[data-count-id="${count.id}"]`)!, right = !wrong(count.id, 'tokens'), box = within(slot);
      const gap = el('span', 'unearth-gap'); gap.style.left = slot.style.left; gap.style.top = getComputedStyle(slot).top; slot.before(gap);
      slot.classList.toggle('is-blank', !answer.counts[count.id]);
      points.push({ time: seconds(count.position), x: box.x + box.width / 2 });
      parts.push({ nodes: [{ node: slot, scale: 1 }], key: `count:${count.id}`, time: seconds(count.position), right, dips: true, up: 1, ...right ? {} : { spot: count.id } });
    }
    for (const unit of plan.units) for (const [kind, problem, name] of [['restMarked', 'rests', 'inferred-rest'], ['durationIndicated', 'duration', 'inferred-duration']] as const) {
      const bad = wrong(unit.id, problem), nodes = [...strip.querySelectorAll<HTMLElement>(`.${name}[data-unit-id="${unit.id}"]`)].map(node => ({ node, scale: 1 }));
      if (!nodes.length && !bad) continue;
      // A slash is part of the count box, so a wrong one waits in the dirt like a missing mark.
      const spot = bad ? spotOf(unit.id) : undefined;
      parts.push({ nodes, key: `${kind}:${unit.id}`, time: seconds((kind === 'restMarked' ? unit.counts[0]! : unit.counts.at(-1)!).position), right: !bad, dips: true, up: 1, ...spot ? { spot } : {} });
    } }
    const last = plan.symbols.at(-1)!, edge = within(strip);
    points.push({ time: seconds(last.end), x: edge.x + edge.width - 14 });
    points = points.sort((a, b) => a.time - b.time).filter((p, i, all) => !i || p.time > all[i - 1]!.time + 1e-6);
    // The hole starts where the counts end.
    const slots = [...strip.querySelectorAll(checked!.take ? '.timing-timeline' : '.count-slot')].map(within), bottom = Math.max(...slots.map(s => s.y + s.height), edge.y + 130), top = Math.min(...[...strip.querySelectorAll('g[data-event]')].map(g => within(g).y));
    const lane = small ? 15 : 18, sky = Math.round(bottom + (small ? 24 : 30)), deep = sky + 22 - top, tunnel = bottom + deep + lane / 2 + 5;
    place = { ...place, sky, deep, lane, tunnel, height: Math.round(tunnel + lane + 20) };
    land.style.height = `${place.height}px`; workspace.style.height = '0';
    const hole: Ground = { width: place.width, height: place.height, roof: 0, sky, layers: [place.height - sky], middle: small ? 40 : 142, half: small ? 32 : 56, small };
    const art = drawHole(hole, 1); size(ground, place.width, place.height);
    ground.innerHTML = drawField(hole) + drawGrass(hole) + art.shaft + art.pile;
    dogs.pair.place(hole.half * 1.9, hole.middle, place.height - 5); dogs.pair.show(null);
    const daisy = dogs.friends[0]!; daisy.image.hidden = small; if (!small) { daisy.place(92, 44, sky + 5); daisy.show(null); }
    dogs.solo.image.hidden = true;
    const from = trunkOf(hole) - 8, points_: Point[] = []; place.from = from;
    for (let x = from; x < points.at(-1)!.x + 12; x += 4) points_.push({ x, y: tunnel });
    const dug = drawTunnel(points_, lane + 4, undefined); size(way, place.width, place.height); size(mounds, place.width, place.height); size(clods, place.width, place.height);
    way.innerHTML = `<clipPath id="unearth-dug"><rect x="0" y="0" width="0" height="${place.height}"/></clipPath><g clip-path="url(#unearth-dug)">${dug.wall}${dug.floor}</g>`;
    drawMap(small);
  }
  function dig(x: number) { way.querySelector('rect')!.setAttribute('width', String(Math.max(0, x))); }
  function paint(part: Part) {
    const low = part.up < .5;
    for (const { node, scale } of part.nodes) {
      node.style.translate = part.up === 1 ? '' : `0 ${(1 - part.up) * place.deep / scale}px`;
      if (part.key.startsWith('note')) { node.style.color = low ? pale : ''; node.style.setProperty('--music-paper', low ? soil[0] : ''); }
      else node.classList.toggle('is-low', low);
      if (part.key.startsWith('count')) node.classList.toggle('is-stuck', low && !part.right && part.up === 0);
    }
    if (part.tie !== undefined) { const path = strip.querySelectorAll<SVGPathElement>('.passage-ties path')[part.tie]; if (path) path.style.opacity = String(Math.max(0, part.up)); }
  }
  const centre = (id: CountId) => { const slot = strip.querySelector<HTMLElement>(`.count-slot[data-count-id="${id}"]`)!, width = slot.offsetWidth, box = within(slot.parentElement!); return { x: box.x + slot.offsetLeft, width, y: box.y + slot.offsetTop + slot.offsetHeight + place.deep }; };
  /** A lump marks the place and does not say what is in it. */
  function mound(id: CountId, seed: number) {
    const { x } = centre(id), y = place.tunnel - place.lane / 2 + 6, half = 22;
    const count = strip.querySelector<HTMLElement>(`.count-slot[data-count-id="${id}"]`)!, high = count.classList.contains('is-stuck') && !count.classList.contains('is-blank') ? 14 : 32;
    let art = `<path d="M${x - half - 12} ${y}Q${x - half + 2} ${y - high} ${x - 3} ${y - high + 3}T${x + half + 12} ${y}Z" fill="#a77a52"/>`;
    for (let i = 0; i < 8; i++) art += `<circle cx="${x - half + i * half / 3.5}" cy="${y - 3 - scatter(i + seed * 9) * (high - 9)}" r="${2 + scatter(i + seed) * 2.2}" fill="${i % 2 ? '#bd8f64' : '#8b6140'}"/>`;
    return art;
  }
  function settle() {
    const { spots } = checked!;
    for (const part of parts) { part.up = part.right ? 1 : 0; paint(part); }
    dig(place.width); dogs.solo.image.hidden = true; dogs.pair.show(null); clods.replaceChildren();
    mounds.innerHTML = spots.map((s, i) => mound(s.count.id, i)).join('');
    lumps.replaceChildren(...spots.map(({ count }) => {
      const at = centre(count.id), button = el('button', 'unearth-lump'); button.type = 'button'; button.dataset.countId = count.id;
      button.dataset.place = count.label.split(', offset')[0];
      button.style.left = `${at.x}px`; button.style.top = `${place.tunnel - place.lane / 2 - 34}px`;
      // A wrong count stands on its lump, so both belong to the button.
      button.classList.toggle('has-count', !!strip.querySelector(`.count-slot[data-count-id="${count.id}"].is-stuck:not(.is-blank)`));
      button.onclick = () => options.choose(count.id); return button;
    }));
    buriedBefore = new Set(parts.filter(p => !p.right).map(p => p.key)); drawMap(phone.matches);
  }
  function say(id: CountId | null, text: string, smooth = true) {
    chosen = id; clue.textContent = text;
    lumps.querySelectorAll<HTMLElement>('button').forEach(b => {
      const on = b.dataset.countId === id; b.classList.toggle('is-chosen', on);
      b.setAttribute('aria-label', `${b.dataset.place}: something is still buried${on ? '. Edit this count' : ''}`);
    });
    if (!id) return;
    const { x } = centre(id), wide = Math.min(330, scroll.clientWidth - 20), least = phone.matches ? 82 : 210;
    clue.style.width = `${wide}px`; clue.style.left = `${Math.max(least + wide / 2 - (phone.matches ? 74 : 0), Math.min(place.width - wide / 2 - 6, x))}px`; clue.style.top = `${place.sky + 20}px`;
    scroll.scrollTo({ left: x - scroll.clientWidth / 2, behavior: smooth ? 'smooth' : 'instant' });
  }
  // ---- the run
  let skip = false, flying: { x: number; y: number; vx: number; vy: number; r: number; at: number }[] = [];
  function burst(x: number, many: number, now: number) { for (let i = 0; i < many; i++) flying.push({ x: x + (Math.random() - .5) * 34, y: place.sky + 28, vx: (Math.random() - .5) * 150, vy: -90 - Math.random() * 170, r: 2 + Math.random() * 3.4, at: now }); }
  /** Draw each frame until `progress` reaches 1. False when the popup closed or another Check took over. */
  function tween(progress: () => number, step: (t: number, now: number) => void) {
    const turn = generation;
    return new Promise<boolean>(done => {
      const next = () => {
        if (turn !== generation) { done(false); return; }
        const now = performance.now(), t = skip ? 1 : Math.min(1, progress()); step(t, now);
        flying = flying.filter(c => now - c.at < 850);
        clods.innerHTML = flying.map(c => { const a = (now - c.at) / 1000; return `<circle cx="${c.x + c.vx * a}" cy="${c.y + c.vy * a + 480 * a * a}" r="${c.r}" fill="#a77a52"/>`; }).join('');
        if (t < 1) requestAnimationFrame(next); else done(true);
      };
      next();
    });
  }
  const spring = (t: number) => t >= 1 ? 1 : 1 + 1.9 * (t - 1) ** 3 + .9 * (t - 1) ** 2;
  function xAt(time: number) {
    const i = points.findIndex(p => p.time >= time); if (i < 0) return points.at(-1)!.x; if (!i) return points[0]!.x;
    const a = points[i - 1]!, b = points[i]!; return a.x + (b.x - a.x) * (time - a.time) / (b.time - a.time);
  }
  /** Everything sinks the first time. After that, only what was wrong goes back down. Uno hurries past what is right at
   * one speed and stops to sniff at each wrong spot, so the run shows where to look and never how the rhythm goes. */
  async function run(first: boolean) {
    skip = false; flying = []; mounds.replaceChildren(); lumps.replaceChildren(); say(null, '');
    const down = parts.filter(part => first || !part.right || buriedBefore.has(part.key)), up = parts.filter(part => !down.includes(part));
    dig(first ? 0 : place.width); scroll.scrollLeft = 0;
    const start = performance.now(), last = points.at(-1)!.time;
    const sunk = await tween(() => (performance.now() - start) / 600, (t, now) => down.forEach(part => { const p = t === 1 ? 1 : Math.max(0, Math.min(1, (now - start - part.time / last * 240) / 360)); part.up = 1 - p * p; paint(part); }));
    if (!sunk) return false;
    dogs.pair.show(null, true); dogs.solo.image.hidden = false;
    const wide = phone.matches ? 44 : 56, from = place.from, end = points.at(-1)!.x, pace = hurry(end - from);
    // His nose, not his middle, stops over the spot.
    const stops = checked!.spots.map(({ count }, i) => ({ x: centre(count.id).x - wide * .36, lump: mound(count.id, i), found: false })).sort((a, b) => a.x - b.x);
    const pause = sniff(stops.length), after = .26, whole = (end - from) / pace + stops.length * pause + after;
    /** Where he is after this many seconds, and how long he has been sniffing there. */
    const at = (seconds: number) => {
      let x = from, left = seconds;
      for (const stop of stops) {
        const way = Math.max(0, stop.x - x) / pace; if (left < way) return { x: x + left * pace, sniffing: null };
        left -= way; x = Math.max(x, stop.x); if (left < pause) return { x, sniffing: left }; left -= pause;
      }
      return { x: Math.min(end, x + left * pace), sniffing: null };
    };
    const begun = performance.now(), passed = new Map<Part, number>();
    const finished = await tween(() => (performance.now() - begun) / 1000 / whole, (t, now) => {
      const gone = (now - begun) / 1000, { x, sniffing } = t === 1 ? { x: end, sniffing: null } : at(gone);
      dogs.solo.place(wide, x, place.tunnel + place.lane / 2 + 1);
      // Nose down, he rocks between two frames of the same film.
      dogs.solo.show(sniffing === null ? gone : Math.floor(sniffing * 9) % 2 * .06);
      if (first) dig(x + wide * .14);
      for (const stop of stops) if (!stop.found && x >= stop.x) { stop.found = true; mounds.insertAdjacentHTML('beforeend', stop.lump); burst(stop.x + wide * .36, 4, now); }
      for (const part of parts) {
        if (xAt(part.time) > x + wide * .36 && t < 1) continue;
        if (!passed.has(part)) { passed.set(part, now); if (part.right && part.key.startsWith('count:') && down.includes(part)) burst(xAt(part.time), 6, now); }
        if (!part.right) continue;
        const since = t === 1 ? 1 : Math.min(1, (now - passed.get(part)!) / 240);
        part.up = up.includes(part) ? 1 + .09 * Math.sin(Math.PI * since) : spring(since); paint(part);
      }
      if (place.width > scroll.clientWidth) { scroll.scrollLeft = x - scroll.clientWidth * .55; }
    });
    if (!finished) return false;
    skip = false; settle(); return true;
  }
  /** Play the whole rhythm as written, at the student's tempo. Each note hops as it sounds. True when it reached the end. */
  async function hear(tempo: number) {
    cancel(); skip = false; flying = [];
    const slower = bpm / tempo, last = points.at(-1)!.time, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const clock = options.knocks.start(onsetsOf(checked!.plan).map(onset => ({ ...onset, time: onset.time * slower })));
    const struck = parts.filter(part => part.struck);
    // The run-up keeps its length, so the first note comes soon at any tempo.
    let at = -runUp;
    return tween(() => { at = clock() / slower; return (at + runUp) / (last + runUp); }, t => {
      if (!still) for (const part of struck) { const since = (at - part.time) * slower / .22; part.up = t < 1 && since > 0 && since < 1 ? 1 + .09 * Math.sin(Math.PI * since) : 1; paint(part); }
      if (place.width > scroll.clientWidth) scroll.scrollLeft = xAt(Math.max(0, at)) - scroll.clientWidth * .4;
    });
  }
  /** Stop Hear It where it is. */
  function hushed() { cancel(); for (const part of parts) if (part.struck) { part.up = 1; paint(part); } }
  /** Leave the run without showing its result. Knocks not yet heard never sound. */
  function cancel() { generation++; options.knocks.stop(); }
  // ---- the whole rhythm in small, when it does not fit
  function drawMap(small: boolean) {
    const overflow = place.width > scroll.clientWidth + 1; map.hidden = !overflow; if (!overflow) return;
    const wide = map.clientWidth || scroll.clientWidth, first = points[0]!.x, length = points.at(-1)!.x - first, at = (x: number) => 14 + (x - first) / length * (wide - 28);
    const picture = svg('unearth-small'); size(picture, wide, small ? 34 : 30);
    const spots = new Set(checked!.spots.map(s => s.count.id)), { plan } = checked!;
    picture.innerHTML = `<path d="M4 13H${wide - 4}" stroke="currentColor" opacity=".5"/>` + plan.symbols.map(s => {
      const x = at(points.find(p => p.time >= seconds(s.start) - 1e-6)!.x), rest = s.source.kind === 'rest', open = ['half', 'whole'].includes(s.source.type);
      return (!s.event && s.measure ? `<path d="M${x - 8} 4v18" stroke="currentColor" opacity=".5"/>` : '') + (rest ? `<rect x="${x - 3}" y="8" width="6" height="10" rx="1" fill="currentColor" opacity=".55"/>` : `<ellipse cx="${x}" cy="13" rx="4.6" ry="3.4" fill="${open ? 'var(--music-paper)' : 'currentColor'}" stroke="currentColor" stroke-width="1.4"/>`);
    }).join('') + plan.counts.filter(c => spots.has(c.id)).map(c => `<path d="M${at(points.find(p => p.time >= seconds(c.position) - 1e-6)!.x) - 7} 29q7 -11 14 0Z" fill="#8b6140"/>`).join('');
    map.replaceChildren(picture, window_); follow();
  }
  function follow() {
    if (map.hidden || !points.length) return;
    const wide = map.clientWidth, first = points[0]!.x, length = points.at(-1)!.x - first, at = (x: number) => Math.max(0, Math.min(wide, 14 + (x - first) / length * (wide - 28)));
    const a = at(scroll.scrollLeft), b = at(scroll.scrollLeft + scroll.clientWidth); window_.style.left = `${a}px`; window_.style.width = `${Math.max(12, b - a)}px`;
  }
  scroll.addEventListener('scroll', follow, { passive: true });
  map.addEventListener('click', event => {
    const box = map.getBoundingClientRect(), first = points[0]!.x, length = points.at(-1)!.x - first;
    scroll.scrollTo({ left: first + (event.clientX - box.left - 14) / (box.width - 28) * length - scroll.clientWidth / 2, behavior: 'smooth' });
  });
  return {
    scroll, map, build, run, settle, say, hear, hushed,
    skip() { skip = true; }, cancel, chosen: () => chosen,
    /** Only the music, for the top of the ending. */
    surface() { say(null, ''); scroll.classList.add('is-done'); const top = strip.getBoundingClientRect().top - land.getBoundingClientRect().top; land.style.height = `${Math.round(place.sky - 18 - Math.min(0, top))}px`; scroll.scrollLeft = 0; follow(); },
    bury() { scroll.classList.remove('is-done'); },
    forget() { buriedBefore.clear(); cancel(); clear(); checked = null; },
  };
}
