import { hand, home, nose, plot, PLOT, PLOTS, print, tuft, walker } from '../../official/ui/tuner-art.ts';
import type { Buddy } from '../../shared/theme/buddy.ts';
import { clamp, label, marker, n, place, plate, type Grip, type Room, type Setting, type Sound } from './room.ts';

/** Lengths along the pitch history, in milliseconds of playing: how much is in view, and a step and a pitch this often. */
export const SPAN = 8000, STEP = 500, SAMPLE = 100;
/** A gap this short is a breath or a tongued note, so the walk goes on. A longer one stops it, with the last notes still up. */
const GAP = 250;
/** Held in tune this long, a buddy goes this many times the ordinary pace. Drifting out lets it go again sooner. */
const BUILD = 4000, LET_GO = 900, HURRY = 4.5;
/** At speed a buddy takes longer steps as well as quicker ones, so the feet never blur. */
const CADENCE = .7;
/** Every change of pace is eased over about this long. */
const EASE = 160;
/** After a rest, most of the way over to a new note takes about this long. */
const CATCH_UP = 110;
type Past = { t: number; cents: number | null; note: string; step: number | null };

/**
 * The pitch history behind the buddy, and how far they have come. `t` runs at one rate while there is sound, so the history
 * always shows the same number of seconds. Only the `ground` they cover and their `feet` go faster.
 */
export function createWalk() {
  let past: Past[] = [], ground = 0, feet = 0, t = SPAN, sampled = 0, count = 0, rest = 0, pace = 0, keen = 0, held = '';
  const clear = () => { past = []; t = SPAN; ground = feet = 0; sampled = SPAN - SAMPLE; count = pace = keen = 0; rest = GAP; held = ''; };
  clear();
  return {
    get past() { return past; },
    get t() { return t; },
    get ground() { return ground; },
    get feet() { return feet; },
    /** 0 stands still, 1 walks and more hurries home. */
    get pace() { return pace; },
    clear,
    /** True when there is a new sample to draw. With `calm`, the pace never builds. */
    hear(elapsed: number, cents: number | null, note: string, tuned: boolean, calm = false) {
      rest = cents === null ? rest + elapsed : 0;
      const stopped = rest >= GAP;
      if (stopped || cents !== null && note !== held) { keen = 0; held = stopped ? '' : note; }
      else if (cents !== null) keen = clamp(keen + (tuned ? elapsed / BUILD : -elapsed / LET_GO), 0, 1);
      const goal = stopped ? 0 : calm ? 1 : 1 + (HURRY - 1) * keen * keen * (3 - 2 * keen);
      pace += (goal - pace) * (1 - Math.exp(-elapsed / EASE));
      if (stopped && pace < .02) pace = 0;
      ground += elapsed * pace;
      feet += elapsed * Math.min(pace, pace ** CADENCE);
      // A rest brings the history to a stop together with the buddy.
      t += elapsed * (stopped ? Math.min(1, pace) : 1);
      const before = count;
      for (; t - sampled >= SAMPLE; count++) {
        sampled += SAMPLE;
        past.push({ t: sampled, cents, note, step: count % (STEP / SAMPLE) ? null : count / (STEP / SAMPLE) });
      }
      while (past.length && past[0]!.t < t - SPAN - 1500) past.shift();
      return count > before;
    },
    /** Cents climbed over the last few samples of this note. */
    slope(cents: number | null, note: string) {
      const before = past[past.length - 4];
      return cents !== null && before?.cents != null && before.note === note ? cents - before.cents : 0;
    },
  };
}
export type Walk = ReturnType<typeof createWalk>;

/**
 * How sharp or flat the buddy stands, in cents. It hears every frame in either view, so the Trail always opens on the last
 * note. In silence they stay there. After a rest they walk over to the next note, and from then on they are the reading.
 * A note in tune is never kept waiting, so they never look sharp or flat while the words say otherwise.
 */
export function createStance() {
  let at: number | null = null, goal: number | null = null, behind = 0, rest = GAP, was = false;
  const fresh = () => { at = goal = null; rest = GAP; };
  return {
    /** The microphone is off. It can be on again before the next frame. */
    fresh,
    /** `aim` is the target, where a buddy stands before the first note. With `calm` they are always at the note already. */
    hear(elapsed: number, cents: number | null, aim: number, live: boolean, tuned = false, calm = false) {
      // Every start of the microphone is a fresh one, also after a typed note.
      if (!live || !was) fresh();
      was = live;
      const from = at ?? aim, begins = cents !== null && rest >= GAP;
      rest = cents === null ? rest + elapsed : 0;
      if (cents !== null) goal = clamp(cents);
      if (goal === null) return from;
      if (begins) behind = from - goal;
      behind *= calm || tuned || !live ? 0 : Math.exp(-elapsed / CATCH_UP);
      // The reading can move while they catch up. They only ever get closer to it, and never stand on the other side of the target.
      let next = clamp(goal + behind, Math.min(from, goal), Math.max(from, goal));
      if ((next - aim) * (goal - aim) < 0) next = aim;
      behind = next - goal;
      return at = next;
    },
  };
}

/**
 * A buddy on a leash, walking a street whose middle is in tune. Up is sharp. With the buddy hidden, a marker with a point
 * is on the leash instead, and everything else stays the same.
 */
export function createTrail(back: SVGGElement, front: SVGGElement, walk: Walk) {
  let part = (_name: string): SVGGElement => back;
  let grip: Grip = { x: 0, y: 0, at: () => 0 };
  let seat = { x: 0, y: 0, width: 0 };
  let speed = 0, length = 0, lead = 0, at = (_cents: number) => 0, slab = 1, lap = 1, hold = { x: 0, y: 0 }, printScale = 1, collar = 0, tip = 0, scale = 1, coin = 0, near = 0;
  let walks = true;
  const steps = () => {
    // Positions are on the walk's own line. The whole group slides, so prints never slip on the pavement.
    const x = (t: number) => t * speed, seen = walk.past.filter(p => p.t >= walk.t - length / speed);
    let d = '', open = false, last: Past | undefined, prints = '';
    const stride = Math.max(1, Math.ceil(printScale * 46 / (STEP * speed)));
    seen.forEach((p, i) => {
      if (p.cents === null) { open = false; last = undefined; return; }
      if (last && last.note !== p.note) open = false;
      const y = at(p.cents);
      d += `${open ? 'L' : 'M'}${n(x(p.t))} ${n(y)}`;
      open = true; last = p;
      if (p.step === null || p.step % stride) return;
      const next = seen[Math.min(seen.length - 1, i + 3)]!;
      const turn = next.cents === null || next.note !== p.note ? 0 : Math.atan2(at(next.cents) - y, x(next.t) - x(p.t) || 1) * 180 / Math.PI;
      const side = p.step / stride % 2 ? 1 : -1, age = clamp((walk.t - p.t) / SPAN, 0, 1);
      prints += `<g transform="translate(${n(x(p.t))} ${n(y + side * 5 * printScale)}) rotate(${n(90 + clamp(turn, -60, 60))}) scale(${printScale}) translate(0 -4)" opacity="${(.72 - age * .42).toFixed(2)}">${print()}</g>`;
    });
    part('tuner-steps').innerHTML = `<path class="tuner-trace" d="${d}"/><g class="tuner-prints">${prints}</g>`;
  };
  return {
    get grip() { return grip; },
    /** Where the buddy naps while the microphone is off. */
    get seat() { return seat; },
    steps,
    draw(room: Room, setting: Setting, buddy: Buddy | null) {
      const { w, h, wide, roomy, short } = room, { target, enter, leave } = setting;
      const k = wide ? short ? .62 : 1 : roomy ? .74 : .56, size = wide && !short ? 14 : 12;
      const house = wide ? short ? 58 : 84 : w > 620 ? 74 : roomy ? 52 : 46;
      const left = wide ? room.x : 12, right = w - (wide ? short ? 34 : 50 : house * .42 + 5);
      const top = wide ? short ? 8 : 16 : room.top + (roomy ? 10 : 4), bottom = wide ? h - (short ? 10 : 18) : room.holdTop - 9;
      const wideness = right - left, tall = bottom - top;
      // The houses stand outside the scale, so the full 50 cents each way stays clear.
      const yard = 45 * k, per = (tall - 2 * yard) / 100, middle = (top + bottom) / 2;
      at = cents => middle - clamp(cents) * per;
      const gutter = size * 2.2, start = left + 8, end = right - gutter, numbers = right - gutter / 2, homeX = numbers + house * .1, porch = homeX - house / 2;
      scale = wide ? short ? .68 : .92 : roomy ? .74 : .62; collar = porch - 43 * scale - (wide ? 9 : 5);
      const y0 = at(target), from = left + 32 * k, art = buddy && walker(buddy);
      walks = Boolean(art); tip = buddy ? nose(buddy) * scale : 0;
      lead = collar - (walks ? 60 : 24) * scale; length = lead - start; speed = length / SPAN; slab = 58 * k; lap = PLOT * k * .8 * PLOTS; near = house * .36;
      printScale = wide ? short ? .32 : .38 : roomy ? .31 : .27; coin = walks ? wide ? short ? 11 : 15 : roomy ? 12 : 10 : wide ? short ? 20 : 27 : roomy ? 22 : 18;
      const leash = wide && !short ? 3.6 : 2.6;
      const band = (name: string, x: number, width: number, cents: number) =>
        `<rect class="${name}" x="${n(x)}" y="${n(at(target + cents))}" width="${n(width)}" height="${n(at(target - cents) - at(target + cents))}"/>`;
      const across = (name: string, cents: number, extra = '') => `<path class="${name}" d="M${n(left)} ${n(at(cents))}H${n(end)}"${extra}/>`;
      const box = `x="${n(left)}" y="${n(top)}" width="${n(wideness)}" height="${n(tall)}"`;
      let o = `<rect class="tuner-shade" x="${n(left)}" y="${n(top + 4)}" width="${n(wideness)}" height="${n(tall)}" rx="18"/><clipPath id="tuner-street"><rect ${box} rx="18"/></clipPath><g clip-path="url(#tuner-street)"><rect class="tuner-grass" ${box}/>`;
      o += across('tuner-limit', 50) + across('tuner-limit', -50);
      // The sidewalk ends where you stop being in tune. Its light middle is where you start.
      o += band('tuner-walk-edge', left, end - left, leave) + band('tuner-walk', left, end - left, enter);
      // Slabs differ a little in color and their joints are not quite ruled. The long edges are.
      const yTop = at(target + leave), yLow = at(target - leave), slabs = Math.ceil(wideness / slab) + 6;
      let pavement = '';
      for (let i = 0; i < slabs; i++) {
        const x = left + i * slab, s = i % 6, bow = [1.6, -1.2, .8, -1.8, 1.1, -.6][s]! * k;
        if (s % 3 === 1) pavement += `<rect class="tuner-slab-tint" x="${n(x)}" y="${n(yTop)}" width="${n(slab)}" height="${n(yLow - yTop)}"/>`;
        pavement += `<path d="M${n(x)} ${n(yTop)}Q${n(x + bow)} ${n((yTop + yLow) / 2)} ${n(x)} ${n(yLow)}"/>`;
        if (s === 2 || s === 5) pavement += `<path class="tuner-crack" d="M${n(x + slab * .3)} ${n(yLow)}l${n(3 * k)} ${n(-6 * k)}l${n(-2 * k)} ${n(-5 * k)}l${n(4 * k)} ${n(-5 * k)}"/>`;
      }
      o += `<g class="tuner-slab">${pavement}</g>`;
      for (const cents of [target + leave, target - leave]) o += across('tuner-curb', cents, ` stroke-width="${wide ? 4 : 3}"`);
      for (const cents of [target + enter, target - enter]) o += across('tuner-curb-inner', cents);
      o += `<path class="tuner-line" d="M${n(start)} ${n(y0)}H${n(end)}" stroke-width="${wide ? 3.5 : 2.8}"/>`;
      const street = (y: number, shift: number) => {
        let row = '';
        for (let i = -1; (i - 1) * PLOT * k * .8 < wideness + lap; i++) row += place(left + i * PLOT * k * .8 - shift, y, k * .8, plot((i + PLOTS + (shift ? 1 : 0)) % PLOTS));
        return row;
      };
      // Light on the lawn and a few tufts, kept off the sidewalk and away from the 50-cent lines. They repeat with the street.
      let lawn = '';
      const spots = 3 * Math.round(lap / (111 * k)), apart = lap / spots;
      for (let i = 0; (i - 1) * apart < wideness + lap; i++) {
        const s = i % spots, x = left + i * apart;
        [[at(50) + 13 * k, yTop - 5 * k], [yLow + 14 * k, at(-50) - 7 * k]].forEach(([from, to], low) => {
          const deep = to! - from!, y = from! + deep * ((s * 7 + low * 3) % 10) / 10;
          if (deep < 4 * k || s % 3 === 2) return;
          if (s % 3 === 1) { lawn += place(x, y, k * .8, tuft((s - 1) / 3)); return; }
          const r = (20 + s % 5 * 5) * k, b = Math.min(3.4 * k, deep / 4);
          lawn += `<path class="tuner-mown" d="M${n(x - r)} ${n(y)}Q${n(x - r * .3)} ${n(y - b * 2)} ${n(x + r)} ${n(y - b)}Q${n(x + r * .5)} ${n(y + b * .6)} ${n(x - r * .1)} ${n(y + b * .4)}T${n(x - r)} ${n(y)}Z"/>`;
        });
      }
      o += `<g class="tuner-houses">${lawn}${street(top + yard * .98, 0)}${street(bottom - 5 * k, 40 * k)}</g>`;
      o += `<g class="tuner-steps" style="--trace:${wide ? 2.4 : 1.9}px"></g>`;
      // The scale stands at the end of the street, where he is heading.
      o += `<rect class="tuner-track-fill" x="${n(end)}" y="${n(top)}" width="${n(gutter)}" height="${n(tall)}"/>` + band('tuner-stay-fill', end, gutter, leave) + band('tuner-enter-fill', end, gutter, enter);
      o += `<path class="tuner-post" d="M${n(end)} ${n(top)}V${n(bottom)}"/>`;
      for (let i = -50; i <= 50; i += 5) o += `<path class="tuner-tick" data-cents="${i}" d="M${n(end)} ${n(at(i))}h${i % 25 ? 4 : 7}" stroke-width="${i % 25 ? 1.6 : 3}"/>`;
      o += `<g class="tuner-leash"><path class="tuner-leash-edge" stroke-width="${leash + 2.8}"/><path class="tuner-leash-cord" stroke-width="${leash}"/>${place(from, y0, k * .9, hand())}</g></g>`;
      o += `<rect class="tuner-frame" ${box} rx="18"/>`;
      if (target) o += `<path class="tuner-limit" d="M${n(start)} ${n(middle)}H${n(end)}"/>`;
      for (const i of [50, 25, 0, -25, -50]) if (Math.abs(i - target) * per > near + 4) o += label(numbers + 3, at(i) + size * .35, size, String(Math.abs(i)), { name: 'tuner-on-face' });
      for (const [cents, text] of [[37, 'SHARP'], [-37, 'FLAT']] as const) {
        // Step aside for the hand, which holds the leash at the target.
        const beside = Math.abs(cents - target) * per < 26 * k + size, paved = Math.abs(cents - target) < leave + 5;
        o += label(start + (beside ? 78 * k + 14 : 7), at(cents) + size * .35, size - 1, text, { anchor: 'start', weight: 900, name: `tuner-side ${paved ? 'tuner-on-walk' : 'tuner-on-grass'}` });
      }
      back.innerHTML = o;
      const q = wide ? short ? 8 : 10 : 7;
      front.innerHTML = place(homeX, y0 + house * .33, house / 150, home(), ' class="tuner-home"') + plate(numbers, y0, size, setting) +
        `<path class="tuner-arrow" d="M${n(end + q * .9)} 0L${n(end - q * .7)} ${-q}V${q}Z"/>` +
        (art ? `<g class="tuner-walker">${place(0, 0, scale, art)}</g>` : '') +
        `<g class="tuner-pointer">${art ? '' : `<path class="tuner-point" d="M${n(porch - 5 - collar)} 0L${n(coin * .5)} ${n(-coin * .72)}V${n(coin * .72)}Z"/>`}${marker('tuner-coin-group', coin, print(), art ? 0 : 90)}</g>`;
      const parts = new Map([...back.querySelectorAll<SVGGElement>('[class]'), ...front.querySelectorAll<SVGGElement>('[class]')].map(node => [node.classList[0]!, node]));
      part = name => parts.get(name)!;
      hold = { x: from + 33 * k * .9, y: y0 };
      grip = { x: homeX, y: y0, at: (_x, y) => (middle - y) / per };
      const wait = wide ? short ? 84 : 128 : w > 620 ? 120 : roomy ? 88 : 62;
      seat = { x: porch - wait * .5, y: Math.min(bottom - 6, at(-44)), width: wait };
      steps();
    },
    /** `stride` runs from -1 to 1 and back as the feet swing. 0 stands still. `stance` is where the buddy is, in cents. */
    move({ cents, tuned, mode }: Sound, stance: number, slope: number, now: number, ground: number, stride: number) {
      // The slabs keep to the history, so prints never slip on the pavement. The yards beside it go by at the buddy's own pace.
      const slide = now * speed;
      part('tuner-steps').setAttribute('transform', `translate(${n(lead - slide)} 0)`);
      part('tuner-slab').setAttribute('transform', `translate(${n(-(slide % (slab * 6)))} 0)`);
      part('tuner-houses').setAttribute('transform', `translate(${n(-(ground * speed % lap))} 0)`);
      // The arrow is always the pitch itself.
      const hidden = cents === null, waits = hidden && mode === 'quiet', exact = at(cents ?? 0), y = at(stance);
      const show = (name: string, on: boolean) => { const node = part(name) as SVGGElement | undefined; if (node) node.style.display = on ? '' : 'none'; };
      show('tuner-leash', !hidden || waits);
      show('tuner-walker', !hidden || waits);
      show('tuner-pointer', walks ? !hidden && tuned : !hidden || waits);
      show('tuner-arrow', !hidden && Math.abs(exact - hold.y) > near);
      if (hidden && !waits) return;
      part('tuner-arrow').setAttribute('transform', `translate(0 ${n(exact)})`);
      const leash = (x: number, y: number) => {
        for (const name of ['tuner-leash-edge', 'tuner-leash-cord']) part(name).setAttribute('d', `M${n(hold.x)} ${n(hold.y)}L${n(x)} ${n(y)}`);
      };
      if (!walks) { leash(collar, y); part('tuner-pointer').setAttribute('transform', `translate(${n(collar)} ${n(y)})`); return; }
      // The nose is the tip of the needle. Everything else about the buddy turns and bobs around it.
      const turn = clamp(-slope * .25, -9, 9), bob = 1 + (part('tuner-haunches') ? .012 : .03) * stride * stride, lean = turn * Math.PI / 180, x = collar + tip - tip * bob * Math.cos(lean), neck = y - tip * bob * Math.sin(lean);
      leash(x, neck);
      part('tuner-walker').setAttribute('transform', `translate(${x.toFixed(2)} ${neck.toFixed(2)}) rotate(${n(turn)}) scale(${bob.toFixed(3)})`);
      part('tuner-haunches')?.setAttribute('transform', `rotate(${n(3.5 * stride)} -5 0)`);
      part('tuner-paws--a')?.setAttribute('transform', `translate(${n(3.6 * stride)} 0)`);
      part('tuner-paws--b')?.setAttribute('transform', `translate(${n(-3.6 * stride)} 0)`);
      part('tuner-pointer').setAttribute('transform', `translate(${n(collar - 20 * scale)} ${n(y - 17 * scale - coin)})`);
    },
  };
}
