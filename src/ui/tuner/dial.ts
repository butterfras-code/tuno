import { home, print } from '../../official/ui/tuner-art.ts';
import type { BuddySeat } from '../../shared/ui/uno-pose.ts';
import { clamp, label, marker, n, place, plate, textWidth, type Grip, type Room, type Setting, type Sound } from './room.ts';

// Degrees of the arc for each cent.
const SPREAD = 1.14, EDGE = 51;
const polar = (cx: number, cy: number, r: number, degrees: number): [number, number] => {
  const a = (degrees - 90) * Math.PI / 180;
  return [n(cx + r * Math.cos(a)), n(cy + r * Math.sin(a))];
};

/** A curved scale with a needle. `back` goes behind the buddy and `front` in front. */
export function createDial(back: SVGGElement, front: SVGGElement) {
  let needle: SVGElement, coin: SVGElement, cx = 0, cy = 0, r = 0;
  let grip: Grip = { x: 0, y: 0, at: () => 0 };
  let seat = { x: 0, y: 0, r: 0, floor: 0, clearance: 0 };
  return {
    get grip() { return grip; },
    /** Where the buddy sits: the line of his eyes, the floor, and the dial's radius to size him by. */
    get seat() { return seat; },
    draw(room: Room, setting: Setting, buddy: BuddySeat | null) {
      const { wide, roomy, short } = room, { target, enter, leave } = setting;
      const thick = wide ? short ? 24 : 34 : roomy ? 27 : 23, size = wide ? short ? 13 : 17 : 13;
      const house = wide ? short ? 44 : 60 : roomy ? 46 : 42;
      const y0 = (wide ? short ? 33 : 44 : room.top + (roomy ? 30 : 27)) + thick / 2;
      const floor = wide ? room.h : room.holdTop + 4;
      cx = room.x + room.width / 2;
      r = Math.max(40, Math.min((room.width / 2 - thick / 2 - (wide ? 34 : 13)) / Math.sin(50 * SPREAD * Math.PI / 180), (floor - y0) * (wide ? .86 : .95)));
      cy = y0 + r;
      const at = (cents: number) => clamp(cents, -EDGE, EDGE) * SPREAD;
      const arc = (a: number, b: number) => `M${polar(cx, cy, r, at(a))}A${n(r)} ${n(r)} 0 0 1 ${polar(cx, cy, r, at(b))}`;
      const wedge = (a: number, b: number) => `${arc(a, b)}L${n(cx)} ${n(cy)}Z`;
      let o = `<path class="tuner-face" d="${wedge(-50, 50)}"/><path class="tuner-beam" d="${wedge(target - enter, target + enter)}"/>`;
      o += `<path class="tuner-rim" d="${arc(-EDGE, EDGE)}" stroke-width="${thick + 7}"/><path class="tuner-track" d="${arc(-EDGE, EDGE)}" stroke-width="${thick}"/>`;
      o += `<path class="tuner-stay" d="${arc(target - leave, target + leave)}" stroke-width="${thick}"/><path class="tuner-enter" d="${arc(target - enter, target + enter)}" stroke-width="${thick}"/>`;
      for (let i = -50; i <= 50; i += 5) {
        const reach = thick * (i ? i % 25 ? .18 : .36 : .5);
        o += `<path class="tuner-tick" data-cents="${i}"${Math.abs(i - target) < enter ? ' data-inside' : ''} d="M${polar(cx, cy, r - reach, i * SPREAD)}L${polar(cx, cy, r + reach, i * SPREAD)}" stroke-width="${i ? i % 25 ? 2.5 : 4 : 5}"/>`;
      }
      for (const i of wide ? [-50, -25, 0, 25, 50] : [-25, 0, 25]) {
        if (Math.abs(i - target) < (wide ? 9 : 14)) continue;
        const [x, y] = polar(cx, cy, r + thick / 2 + 5 + size * .62, i * SPREAD);
        o += label(x, y + size * .35, i ? size : size + 2, String(Math.abs(i)), { weight: i ? 800 : 1000 });
      }
      let clearance = room.width / 2;
      for (const side of [-1, 1]) {
        const [x, y] = polar(cx, cy, r, side * EDGE * SPREAD), below = y + thick / 2 + size;
        if (wide) {
          o += label(x, below + 12, size - 1, side < 0 ? 'FLAT' : 'SHARP', { weight: 900, name: 'tuner-side' });
        } else {
          // A wide pair of tails shares this line with the two end labels.
          const words = side < 0 ? '50 flat' : '50 sharp', width = textWidth(words, size, 800);
          const edge = clamp(x + side * Math.max(thick * .6, width - 2), 12, room.w - 12);
          clearance = Math.min(clearance, Math.abs(edge - cx) - width);
          o += label(edge, below + 9, size, words, { anchor: side < 0 ? 'start' : 'end' });
        }
      }
      const half = wide ? 6 : 5, base = n(cy - r * (buddy?.needleInset ?? 0));
      o += `<path class="tuner-needle" d="M${n(cx - half)} ${base}L${n(cx - 1.5)} ${n(cy - r + thick / 2)}H${n(cx + 1.5)}L${n(cx + half)} ${base}Z"/>`;
      if (!buddy) o += `<circle class="tuner-pivot" cx="${n(cx)}" cy="${n(Math.min(cy, floor - 18))}" r="${wide ? 17 : 13}"/>`;
      back.innerHTML = o;
      const [hx, hy] = polar(cx, cy, r + thick / 2 + (wide ? short ? 15 : 20 : 15), target * SPREAD);
      front.innerHTML = place(hx, hy + house * .33, house / 150, home(), ' class="tuner-home"') +
        marker('tuner-coin-group', wide ? short ? 18 : 24 : roomy ? 20 : 18, print()) + plate(hx, hy, wide && !short ? 14 : 12, setting);
      needle = back.querySelector('.tuner-needle')!;
      coin = front.querySelector('.tuner-coin-group')!;
      grip = { x: hx, y: hy, at: (x, y) => Math.atan2(x - cx, cy - y) * 180 / Math.PI / SPREAD };
      seat = { x: cx, y: y0 + r * .64, r, floor, clearance };
    },
    move({ cents }: Sound) {
      const shown = cents === null ? 'none' : '';
      needle.style.display = coin.style.display = shown;
      if (cents === null) return;
      const angle = clamp(cents) * SPREAD, [x, y] = polar(cx, cy, r, angle);
      needle.setAttribute('transform', `rotate(${angle.toFixed(2)} ${n(cx)} ${n(cy)})`);
      coin.setAttribute('transform', `translate(${x} ${y})`);
    },
  };
}
