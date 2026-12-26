// Petting Daisy. The student's finger is the hand. She holds out for a second, because she has a reputation, and then she leans in.
// Lying down she only folds her ears and sighs. She is not getting up for this.
import { bump, clamp, ease } from '../storybook/napper.js';
import { bodyAt, depth, headPlace } from './figure.js';
import { ASLEEP, busy, LENGTH, minutePose } from './minute.js';

const HOLD_OUT = 950;
const mix = (a, b, k) => a + (b - a) * k;
const inside = (outline, [x, y]) =>
  outline.reduce((odd, [ax, ay], i) => {
    const [bx, by] = outline[(i + 1) % outline.length];
    return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !odd : odd;
  }, false);

/** Her quiet minute, and a hand if there is one. `napping` starts her where she already is. */
export function pet(napping = false) {
  // `give`, `hold` and `miss` run evenly from 0 to 1 and are eased when drawn, so she can be interrupted anywhere.
  const s = { t: napping ? ASLEEP : 0, on: 0, off: 9e3, give: 0, hold: 0, miss: 0, since: 9e3, clock: 0 };
  // A dog who was already asleep has not pushed her flamingo yet.
  let pushed = !napping,
    over = false;
  const base = () => {
    const pose = minutePose(s.t);
    return pushed ? pose : { ...pose, toy: [0, 0, 0] };
  };
  const feels = (point) => {
    if (!point) return false;
    const pose = base(),
      [x, y] = headPlace(pose),
      reach = over ? 1.3 : 1;
    return (
      Math.hypot((point[0] - x) / (185 * reach), (point[1] - y) / (205 * reach)) < 1 ||
      inside(bodyAt(depth(pose), pose.breath), point)
    );
  };
  return {
    state: s,
    feels,
    step(ms, point) {
      const on = feels(point),
        toward = (now, up, rate) => clamp(now + (up ? ms : -ms) / rate);
      over = on;
      s.on = on ? s.on + ms : 0;
      s.off = on ? 0 : s.off + ms;
      const melting = on && (s.on > HOLD_OUT || s.give > 0);
      if (melting && !s.give) s.since = 0;
      s.since += ms;
      // She stays put for a moment after the hand has gone.
      s.give = melting ? toward(s.give, true, 750) : s.off > 350 || on ? toward(s.give, false, 850) : s.give;
      s.hold = on && !melting ? toward(s.hold, true, 180) : toward(s.hold, false, 400);
      // Then she looks round to see why it stopped.
      s.miss = !on && s.off > 60 && s.off < 1250 && s.give > 0.3 ? toward(s.miss, true, 220) : on || s.off >= 1250 ? toward(s.miss, false, 500) : s.miss;
      s.clock += ms;
      if (!s.give || busy(s.t)) s.t += ms;
      if (s.t >= LENGTH) {
        s.t %= LENGTH;
        pushed = true;
      }
    },
    pose() {
      const pose = base(),
        up = 1 - ease(pose.down),
        give = ease(s.give),
        hold = ease(s.hold) * (1 - pose.nap),
        miss = ease(s.miss) * (1 - pose.nap),
        rub = give * Math.sin(s.clock / 210),
        sit = give * up;
      if (!give && !hold && !miss) return pose;
      const face = pose.turn + ease(pose.nap * 1.1),
        [gx, gy] = pose.gaze,
        [x, y, tip] = pose.head;
      return {
        ...pose,
        lean: up * (-7 * give + 0.8 * rub - 1.5 * bump(s.since, 0, 1350)),
        fold: mix(mix(pose.fold, 0.16, hold), 0.55 + 0.3 * up, give),
        turn: pose.turn + up * (mix(face, 0.05, Math.max(give, hold)) + 0.22 * miss * (1 - give) - face),
        gaze: [mix(mix(gx, 9, hold), 7, miss), mix(mix(gy, -1, hold), -4, miss)],
        head: [mix(x, 10, sit) + 3 * rub * up, mix(y, 10, sit) + 3 * Math.abs(rub), mix(tip, 24, sit) + (1 + 2.2 * up) * rub],
        ears: pose.ears.map((v) => v * (1 - give)),
        blink: Math.max(pose.blink * (1 - miss), ease((give - 0.25) / 0.6) * (1 - miss), 0.28 * hold),
        mouth: mix(pose.mouth, 0.12 * up, give),
        yawn: pose.yawn * (1 - give),
        // Asleep or lying down, one long sigh.
        breath: mix(pose.breath, 0.5 - 0.5 * Math.cos(s.clock / 700), sit) + 1.2 * (1 - up) * bump(s.since, 300, 2700),
        squash: 0.8 * (1 - up) * bump(s.since, 900, 2700),
        wag: mix(pose.wag, 0.55 * Math.sin(s.clock / 88), sit),
        brow: pose.brow + 4 * miss,
      };
    },
  };
}
