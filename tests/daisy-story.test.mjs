// Storybook Daisy. She stays one size whatever she does, her bones keep their length, and her eyes and jaw keep the shape measured from her photographs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { asleep, FRAME, napping, perform, picture, seated, shown, state } from '../src/official/shared/ui/daisy/acting.js';
import { area, bodyAt, depth, farLeg, headPlace, nearLeg } from '../src/official/shared/ui/daisy/figure.js';
import { head } from '../src/official/shared/ui/daisy/head.js';
import { BODY, FORE, GAITS, HIND, PAW, SOLE, runner } from '../src/official/shared/ui/daisy/run.js';
import { HELD, LENGTH, place, zoomies } from '../src/official/shared/ui/daisy/zoomies.js';
import { busy, LENGTH as MINUTE, minutePose } from '../src/official/shared/ui/daisy/minute.js';
import { pet } from '../src/official/shared/ui/daisy/pet.js';
import { beat } from '../src/official/shared/ui/daisy/beat.js';
import { drummer } from '../src/official/shared/ui/daisy/drum.js';
import * as foreman from '../src/official/shared/ui/daisy/foreman.js';
import { guard, leaves } from '../src/official/shared/ui/daisy/guard.js';
import { picker, welcome } from '../src/official/shared/ui/daisy/stills.js';
import { sound } from './story-drawing.mjs';

const act = (value, from, more = {}) => perform({ duration: 460, contact: 333, lead: 0, raised: 1, quiet: false, value, from, ...more });
const far = ([a, b], [c, d]) => Math.hypot(a - c, b - d);

test('her body stays one size from sitting to asleep and back', () => {
  const sitting = state('rest'),
    size = area(bodyAt(0));
  for (const [value, from] of [['sleep', sitting], ['wag', asleep]]) {
    const story = act(value, from);
    for (let t = 0; t <= story.end; t += 40) {
      const { pose } = story.at(t),
        now = area(bodyAt(depth(pose), pose.breath)) / size;
      assert.ok(now > 0.85 && now < 1.12, `${value} at ${t}: ${now.toFixed(2)} of her sitting size`);
    }
  }
});

test('her elbows go forward as she lies down', () => {
  // The far one gives a little as she lifts that paw to step it out.
  for (const [side, leg, give, ahead] of [['near', nearLeg, 1.5, 8], ['far', farLeg, 16, 100]]) {
    const start = leg(0, 0).j[1][0];
    let most = start;
    for (let t = 0; t <= 1; t += 0.02) {
      const x = leg(t, 0).j[1][0];
      assert.ok(x > most - give, `${side} elbow goes back at ${t.toFixed(2)}`);
      most = Math.max(most, x);
    }
    assert.ok(most > start + ahead, `${side} elbow finishes ahead`);
  }
});

test('she takes her time lying down, and gets up sooner than that', () => {
  const nap = act('sleep', state('rest')),
    wake = act('wag', asleep);
  assert.ok(nap.end > 4000 && nap.end < 8000);
  assert.ok(wake.end < 2000);
  const last = nap.at(nap.end).pose;
  for (const joint of ['down', 'nap', 'blink']) assert.equal(last[joint], 1, joint);
  for (const joint of ['down', 'nap']) assert.equal(wake.at(wake.end).pose[joint], 0, joint);
});

test('her biscuit lands once, and she finishes it', () => {
  for (const [from, lead] of [[state('beg'), 0], [state('rest'), 460], [asleep, 460]]) {
    const story = act('catch', from, { lead });
    assert.equal(story.at(story.contact).flight, 1);
    assert.equal(story.at(story.contact).pose.down, 0, 'she is up before it lands');
    assert.equal(story.at(story.end).pose.treat[3], 0);
  }
});

// Measured from her photographs. Along the line through both eyes, each one climbs about 30 degrees from the corner by her nose
// to the corner by her cheekbone, and the eye on the far side of her face looks narrower.
test('her eyes slant up from her nose to her cheekbones, by the same amount on both sides', () => {
  const eyes = (k) =>
    Object.fromEntries(
      [...head({ k }).matchAll(/id="daisy-eyeset-(near|far)" transform="translate\((\S+) (\S+)\) rotate\((\S+)\) scale\((\S+) 1\) rotate\((\S+)\)"/g)].map(([, eye, ...v]) => {
        const [x, y, roll, away, tilt] = v.map(Number);
        // `far` is the eye on the left of the page, so its outer corner points left.
        const side = eye === 'far' ? -1 : 1,
          a = (tilt * Math.PI) / 180;
        return [eye, { x, y, roll, away, climb: (Math.atan2(-side * Math.sin(a), Math.cos(a) * away) * 180) / Math.PI }];
      }),
    );
  for (const k of [0, 0.25, 0.5, 0.75, 1]) {
    const { near, far } = eyes(k);
    for (const eye of [near, far]) assert.ok(eye.climb > 25 && eye.climb < 42, `${k}: climbs ${eye.climb.toFixed(0)}`);
    assert.ok(Math.abs((Math.atan2(near.y - far.y, near.x - far.x) * 180) / Math.PI - near.roll) < 3, 'the slant is measured from the line through her eyes');
  }
  assert.ok(eyes(1).far.away < 0.85 * eyes(1).near.away);
  assert.ok(eyes(0).near.away < 0.85 * eyes(0).far.away);
});

test('her lower jaw is much narrower than her muzzle, and turns with it', () => {
  const xs = (d) => d.match(/-?[\d.]+/g).map(Number).filter((_, i) => i % 2 === 0);
  const span = (v) => [Math.min(...v), Math.max(...v)];
  for (const k of [0, 0.25, 0.5, 0.75, 1])
    for (const mouth of [0, 0.4, 1]) {
      const svg = head({ k, mouth });
      const jaw = span(xs(svg.match(/id="daisy-jaw"><path d="([^"]+)"/)[1]));
      // Her muzzle is the skull below her nose.
      const skull = svg.match(/id="daisy-in-skull"><path d="([^"]+)"/)[1].match(/-?[\d.]+/g).map(Number);
      const muzzle = span(skull.filter((_, i) => i % 2 === 0 && skull[i + 1] > 980));
      const wide = (jaw[1] - jaw[0]) / (muzzle[1] - muzzle[0]);
      assert.ok(wide < 0.72, `${k}/${mouth}: ${wide.toFixed(2)} of her muzzle`);
      assert.ok(jaw[0] > muzzle[0] && jaw[1] < muzzle[1], `${k}/${mouth}: under her muzzle`);
    }
});

test('she is as big on her feet as she is sitting down', () => {
  const path = (d) => { const n = d.match(/-?[\d.]+/g).map(Number); return n.flatMap((v, i) => (i % 2 ? [] : [[v, n[i + 1]]])); };
  const trunk = path(runner({ rest: 1 }).svg.match(/id="daisy-in-runtrunk"><path d="([^"]+)"/)[1]);
  const ratio = (area(trunk) * BODY ** 2) / area(bodyAt(0));
  // Her neck and thigh are separate pieces when she runs, and part of her body when she sits.
  assert.ok(ratio > 0.85 && ratio < 1.15, ratio.toFixed(2));
});

test('running, her leg bones never stretch and no paw goes through the floor', () => {
  for (const gait of Object.keys(GAITS))
    for (let phase = 0; phase < 1; phase += 0.02) {
      const { legs } = runner({ gait, phase });
      legs.forEach(([top, joint, low, paw], i) => {
        const [a, b] = i < 2 ? FORE : HIND;
        assert.ok(Math.abs(far(top, joint) - a) < 1.5, `${gait} ${phase.toFixed(2)} leg ${i}: upper bone ${far(top, joint).toFixed(0)}`);
        assert.ok(Math.abs(far(joint, low) - b) < 1.5, `${gait} ${phase.toFixed(2)} leg ${i}: lower bone ${far(joint, low).toFixed(0)}`);
        assert.ok(paw[1] <= 2, `${gait} ${phase.toFixed(2)} leg ${i} is under the floor`);
      });
    }
});

test('the planted toe stays on one spot as the body passes and the heel rolls up', () => {
  for (const [gait, g] of Object.entries(GAITS)) {
    for (const [leg, offset] of g.legs.entries()) {
      const paw = PAW[leg < 2 ? 0 : 1];
      let contact;
      for (let j = 0; j < 32; j++) {
        const p = g.down * j / 32;
        const pose = runner({ gait, phase: 1 - offset + p });
        const angle = pose.toes[leg] * Math.PI / 180;
        const [x, y] = pose.legs[leg][3];
        const toe = x - paw * Math.cos(angle) - p * g.length;
        contact ??= toe;
        assert.ok(Math.abs(toe - contact) < 1, `${gait} leg ${leg} skates`);
        assert.ok(Math.abs(y + paw * Math.sin(angle) + SOLE) < 1, `${gait} leg ${leg} floats`);
      }
    }
  }
});

// She is a dog, not a horse: paws lie flat with the toes forward, and fold back when they lift.
test('her paws land flat, peel off heel first and fold back in the air', () => {
  for (const [gait, g] of Object.entries(GAITS))
    for (let i = 0; i < 4; i++)
      for (let p = 0; p < 1; p += 0.02) {
        const run = runner({ gait, phase: p - g.legs[i] + 1 }),
          toe = run.toes[i],
          [, joint, low, paw] = run.legs[i],
          name = `${gait} leg ${i} at ${p.toFixed(2)}`;
        if (p < g.down * 0.6) assert.ok(Math.abs(toe) < 1, `${name}: flat on the ground, not on tiptoe`);
        const air = (p - g.down) / (1 - g.down);
        if (air > 0.3 && air < 0.4) {
          assert.ok(toe > 80, `${name}: toes folded back`);
          assert.ok(paw[0] > low[0], `${name}: the paw trails behind the ${i < 2 ? 'wrist' : 'hock'}`);
        }
        // The leg comes down into her heel and the foot is all in front of it, so the paw never bends back past a right angle and a bit.
        const leg = Math.atan2(paw[1] - low[1], paw[0] - low[0]),
          foot = Math.atan2(Math.sin((toe * Math.PI) / 180), -Math.cos((toe * Math.PI) / 180));
        assert.ok(Math.cos(leg - foot) > -0.35, `${name}: the foot sticks out behind the leg`);
        // Elbows point back, knees forward and hocks back.
        const [top] = run.legs[i],
          side = (joint[0] - top[0]) * (low[1] - top[1]) - (joint[1] - top[1]) * (low[0] - top[0]);
        assert.ok(i < 2 ? side > 0 : side < 0, `${name}: bends the right way`);
      }
});

test('her gallop goes round her body, and she is off the ground twice in every stride', () => {
  const { legs: at, down } = GAITS.gallop;
  const order = ['far fore', 'near fore', 'far hind', 'near hind'].map((name, i) => [at[i], name]).sort(([a], [b]) => a - b).map(([, name]) => name);
  assert.deepEqual(order, ['far hind', 'near hind', 'near fore', 'far fore']);
  const lands = (i) => (1 - at[i]) % 1;
  let flights = 0,
    was = true;
  for (let p = 0; p <= 1; p += 0.005) {
    const grounded = at.some((_, i) => (((p + at[i]) % 1) + 1) % 1 < down);
    if (was && !grounded) flights++;
    was = grounded;
  }
  assert.equal(flights, 2, String(at.map((_, i) => lands(i))));
});

test('the zoomies go out of sight on both sides and finish sitting in the middle', () => {
  // A phone, a laptop and a very wide board.
  for (const half of [900, 2222, 2950]) {
    let last = place(0, half),
      crossings = 0;
    for (let t = 0; t <= LENGTH; t += 16) {
      const at = place(t, half),
        gone = Math.abs(at.x - 1600) > half + 1050;
      // She turns round and changes size only where nobody can see her.
      if (at.right !== last.right || at.y !== last.y) {
        assert.ok(gone, `${half}: turns in sight at ${t}`);
        crossings++;
      } else if (!gone) assert.ok(Math.abs(at.x - last.x) < 100, `${half}: jumps at ${t}`);
      last = at;
    }
    assert.equal(crossings, 3);
  }
  assert.equal(place(LENGTH).act, 'sit');
  assert.ok(Math.abs(place(LENGTH).x - 1600) < 100);
  assert.equal(place(HELD).act, 'sit', 'the still picture shows her sitting');
});

test('every picture of her is whole, with her harness and her daisy tag', () => {
  const art = { tool: '<path d="M0 0"/>', helmet: '<path d="M0 0"/>' };
  const pictures = {
    nap: napping(), welcome: welcome(), picker: picker(), beat: beat({ playing: true }), drum: drummer(), guard: guard(), home: leaves(2200, 9000).moving,
    foreman: foreman.foreman(art), zoomies: zoomies(700), 'zoomies still': zoomies(HELD),
  };
  for (const value of ['rest', 'wag', 'beg', 'catch', 'happy', 'sleep']) {
    pictures[value] = picture(shown(value), FRAME.practice);
    pictures[value + ' seated'] = seated.picture(shown(value), seated.FRAME.practice);
  }
  for (const [name, svg] of Object.entries(pictures)) {
    sound(svg, name);
    assert.match(svg, /#6a4f8c/, `${name}: her purple harness`);
    assert.match(svg, /M-8 -12H-1C16 -12 16 12 -1 12H-8Z/, `${name}: the D on her tag`);
  }
});

test('she sits on all four legs to keep the beat', () => {
  for (const mode of ['bounce', 'sides', 'edges'])
    for (const leg of ['leg-near', 'leg-far', 'hind-near', 'hind-far']) assert.ok(beat({ playing: true, mode }).includes(`id="daisy-${leg}"`), `${mode} is missing ${leg}`);
});

test('her side wag sweeps the floor from one side of her to the other', () => {
  const tail = (index, fraction) => {
    const svg = beat({ playing: true, mode: 'sides', index, fraction });
    const d = svg.slice(svg.indexOf('<g id="daisy-beat-tail"')).match(/ d="([^"]+)"/)[1].match(/-?[\d.]+/g).map(Number);
    return { x: d.filter((_, i) => i % 2 === 0), y: d.filter((_, i) => i % 2) };
  };
  assert.ok(Math.max(...tail(0, 0).x) > 800, 'on one beat it reaches out past her haunch');
  assert.ok(Math.min(...tail(1, 0).x) < 100, 'on the next it shows past her far front leg');
  for (let i = 0; i < 40; i++) assert.ok(Math.min(...tail(Math.floor(i / 20), (i % 20) / 20).y) > 960, `it stays down on the floor (${i})`);
});

test('the page cannot move her head off her neck on the beat', () => {
  // The host puts `uno-head` on this group, and the stylesheet changes where that class turns from. It must place nothing itself.
  for (const pose of [{}, { look: 1, dial: 40 }, { playing: true, tap: 1 }]) assert.match(beat(pose), /<g id="daisy-head"><g transform="translate/);
});

// How far her head moves, turns and faces, and her ears fold, between two moments.
const apart = (a, b) => {
  const [p, q] = [headPlace(a), headPlace(b)];
  return { head: far(p, q), turn: Math.abs(p[2] - q[2]), face: Math.abs(p[3] - q[3]), fold: Math.abs(a.fold - b.fold) };
};
const smooth = (a, b, when) => {
  for (const [part, most] of Object.entries({ head: 14, turn: 2.5, face: 0.04, fold: 0.1 }))
    assert.ok(apart(a, b)[part] < most, `${part} jumps ${when}: ${apart(a, b)[part].toFixed(2)}`);
};

test('her quiet minute joins itself, never jumps and keeps her one size', () => {
  smooth(minutePose(MINUTE - 1), minutePose(0), 'at the join');
  assert.deepEqual(minutePose(MINUTE), minutePose(0));
  const size = area(bodyAt(0));
  let down = false,
    asleep = false,
    yawned = false;
  for (let t = 0; t < MINUTE; t += 16) {
    const pose = minutePose(t),
      now = area(bodyAt(depth(pose), pose.breath)) / size;
    smooth(pose, minutePose(t + 16), `at ${t}`);
    assert.ok(now > 0.85 && now < 1.12, `${now.toFixed(2)} of her size at ${t}`);
    down ||= pose.down === 1;
    asleep ||= pose.nap === 1 && pose.blink === 1;
    yawned ||= pose.yawn > 0.95;
  }
  assert.ok(down && asleep && yawned);
});

test('she holds out for a second under a hand, then leans in, and lying down she stays down', () => {
  const press = (dog, ms) => {
    let was = dog.pose();
    for (let t = 0; t < ms; t += 16) {
      const [x, y] = headPlace(was);
      dog.step(16, [x, y]);
      const now = dog.pose();
      smooth(was, now, `under a hand at ${t}`);
      was = now;
    }
    return was;
  };
  const leave = (dog, ms) => {
    for (let t = 0; t < ms; t += 16) {
      const was = dog.pose();
      dog.step(16, null);
      smooth(was, dog.pose(), `after a hand at ${t}`);
    }
    return dog.pose();
  };
  const dog = pet();
  const wary = press(dog, 800);
  assert.ok(wary.lean === 0 && wary.fold < 0.2 && wary.blink < 0.5, 'not yet');
  const melted = press(dog, 1500);
  assert.ok(melted.lean < -5 && melted.fold > 0.8 && melted.blink > 0.95, 'there it is');
  leave(dog, 500);
  // A second stroke before she has straightened up needs no more persuading.
  assert.ok(press(dog, 700).fold > 0.8);
  const after = leave(dog, 4000);
  assert.ok(after.lean === 0 && after.fold < 0.1);
  for (const t of [31500, 46000]) {
    const lying = pet();
    lying.state.t = t;
    const petted = press(lying, 2400);
    assert.equal(petted.down, 1, `${t}: she does not get up`);
    assert.ok(petted.fold > 0.5 && petted.blink === 1 && Math.abs(petted.lean) < 1e-9, `${t}: ears and a sigh`);
  }
  // A hand never leaves her halfway through something.
  const yawning = pet();
  yawning.state.t = 23600;
  press(yawning, 6000);
  assert.ok(!busy(yawning.state.t));
});

test('a hand on the board reaches her through the act, and she starts asleep if she was asleep', () => {
  const idle = act('idle', asleep);
  assert.equal(idle.end, Infinity);
  assert.equal(idle.at(2000).pose.nap, 1);
  const [x, y] = headPlace(idle.at(2000).pose);
  assert.equal(idle.touch({ x, y }), true);
  assert.equal(idle.touch({ x: x - 200, y: y + 400 }), true, 'a hand does not have to find her head');
  assert.equal(idle.touch(null), false);
  assert.equal(act('idle', state('rest')).at(1000).pose.down, 0);
});
