import assert from 'node:assert/strict';
import test from 'node:test';
import { createTunerFeedback } from '../src/practice/feedback.ts';
import { can, specials } from '../src/official/shared/ui/storybook/contract.ts';
import { companions } from '../src/official/shared/ui/storybook/companions.ts';
import { beats } from '../src/official/shared/ui/storybook/beats.ts';
import { pack } from '../src/official/shared/ui/classic-pack/index.ts';
import { chestBump, pulseOptions, squirrelPortrait } from '../src/official/shared/ui/squirrel-performer.ts';
import { anchors, durations, sample } from '../src/official/shared/ui/squirrels/index.js';
import { drawings, run } from './story-drawing.mjs';

test('Squirrels share one set of gestures and never join the Yard Guard pack', () => {
  assert.deepEqual(specials.Squirrels, ['highFive', 'chestBump']);
  for (const act of ['watch', 'bark', 'bonk', 'leave']) assert.equal(can('Squirrels', act), false);
  for (const act of ['minute', 'beat', 'drum', 'moods', 'catch']) assert.ok(can('Squirrels', act));
});

const families = { storybook: { companion: companions.Squirrels, beat: beats.Squirrels }, classic: pack.Squirrels };
for (const [family, { companion: buddy, beat }] of Object.entries(families)) {
  test(`${family}: compact control, picker and seated pair have separate compositions`, () => {
    const extents = [false, true, 'icon'].map((crop, i) => {
      const svg = decodeURIComponent(squirrelPortrait(family, crop));
      assert.ok(svg.includes(`squirrels/${family}/pair/${['full', 'portrait', 'icon'][i]}`));
      const [, box] = svg.match(/viewBox="([^"]+)"/);
      const [x, y, width, height] = box.split(' ').map(Number);
      const { steph, carl } = anchors({ family, crop: ['full', 'portrait', 'icon'][i], still: true });
      for (const { nose: [u, v] } of [steph, carl]) {
        assert.ok(Math.hypot(u - x - width / 2, v - y - height / 2) < width / 2);
      }
      return width;
    });
    assert.ok(extents[0] > extents[1] && extents[1] > extents[2]);
  });

  const call = { duration: 600, contact: 450, lead: 0, raised: 1, quiet: false, from: buddy.state('rest') };
  const draw = (pose) => buddy.picture(pose, buddy.FRAME.practice);

  test(`${family}: the tuner decides when to acknowledge, anticipate and celebrate`, () => {
    const feedback = createTunerFeedback();
    const lean = (pose, cents) => buddy.listen(buddy.state(pose), { cents: cents ?? 0, amount: 1, hearing: cents !== null });
    assert.equal(lean('rest', null).act, 'listen');
    for (const cents of [-32, -12, 0, 14, 36]) {
      const pose = lean('rest', cents);
      assert.equal(pose.act, 'pitch');
      assert.equal(pose.cents, cents);
    }
    const acts = new Set();
    for (let t = 0; t <= 4200; t += 50) {
      const sample = t === 650 ? null : { note: 69, cents: t % 100 ? 3 : -2 };
      const result = feedback.update(t, sample, false, { enterCents: 5, leaveCents: 8 });
      const { act } = lean(result.pose, sample?.cents ?? null);
      if (t === 650) assert.equal(act, 'agree', 'a brief dropout does not break the stabilized pose');
      if (t < 2500) assert.notEqual(act, 'highFive');
      assert.ok(result.reward <= 1);
      acts.add(act);
    }
    assert.deepEqual([...acts], ['pitch', 'agree', 'expectant', 'highFive', 'delight']);
  });

  test(`${family}: catches honor both tuNotes deadlines, preview ownership and interruptions`, () => {
    const score = buddy.perform({ ...call, value: 'catch', contact: 333, reward: { duration: 450, marker: {} } });
    const preview = buddy.perform({ ...call, value: 'catch', contact: 750, reward: { duration: 750 } });
    assert.equal(score.contact, 333);
    assert.equal(score.at(166.5).flight, .5);
    const caught = score.at(333);
    assert.equal(caught.flight, 1);
    assert.equal(caught.pose.act, 'highFive');
    assert.equal(caught.pose.time, preview.at(750).pose.time);
    const { steph, carl } = anchors({ family, act: 'highFive', time: caught.pose.time });
    const center = steph.far.map((v,i) => (v + carl.far[i]) / 2);
    assert.ok(draw(caught.pose).includes(`class="treat" display="inline" transform="translate(${center.join(' ')})`));
    assert.match(draw(preview.at(750).pose), /class="treat" display="none"/);
    assert.match(draw(score.at(score.end).pose), /class="treat" display="none"/);
    const interrupted = score.at(220).pose;
    const next = buddy.perform({ ...call, from: interrupted, value: 'beg' });
    assert.deepEqual(next.at(0).pose, interrupted);
    assert.equal(next.at(100).flight, -1);
    assert.equal(next.at(next.end).pose.act, 'expectant');
    const carry = buddy.perform({ ...call, value: 'happy', carry: { ...score, offset: 450 } });
    assert.deepEqual(carry.at(0), score.at(450));
    assert.equal(carry.at(carry.end).pose.act, 'delight');
  });

  test(`${family}: the next frame continues from both bodies, even across a second interruption`, () => {
    const play = (value, from = call.from) => buddy.perform({ ...call, value, from });
    const starts = [buddy.asleep, play('sleep').at(4980).pose, play('happy').at(287).pose,
      play('catch').at(560).pose, play('idle').at(5100).pose, play('beg', buddy.asleep).at(140).pose];
    for (const from of starts) for (const value of ['rest', 'sleep', 'beg', 'happy', 'catch', 'idle', 'wag']) {
      const act = play(value, from), first = anchors(from), next = anchors(act.at(16).pose);
      for (const who of ['steph', 'carl']) for (const key of Object.keys(first[who])) {
        const [x, y] = first[who][key], [u, v] = next[who][key];
        assert.ok(Math.hypot(x - u, y - v) < 14, `${from.act} to ${value}: ${who} ${key} moved too far in 16 ms`);
      }
    }
    const rest = play('sleep'), asleep = play('sleep', buddy.asleep);
    assert.deepEqual(anchors(rest.at(rest.end - 1).pose), anchors(rest.at(rest.end).pose));
    for (const who of ['steph', 'carl']) {
      assert.deepEqual(sample(asleep.at(400).pose)[who].face.lids, [1, 1]);
      const happy = play('happy');
      assert.ok(Math.abs(sample(happy.at(happy.end).pose)[who].y) < .001);
    }
    const score = play('catch'), carried = buddy.perform({ ...call, value: 'happy', carry: { ...score, offset: 560 } });
    assert.deepEqual(anchors(carried.at(carried.end).pose), anchors(buddy.state('happy')));
  });

  test(`${family}: pulse comes from the beat clock and edge mode stays quiet`, () => {
    const pulse = { playing: true, mode: 'bounce', index: 3, accent: 1, fraction: 0 };
    const down = beat(pulse);
    assert.deepEqual(pulseOptions(pulse), { act: 'beat', still: false, mode: 'bounce', index: 3, fraction: 0, accent: 1, tap: 0, look: 0 });
    assert.deepEqual(pulseOptions({ ...pulse, mode: 'sides', fraction: .5, tap: .75 }),
      { act: 'beat', still: false, mode: 'sides', index: 3, fraction: .5, accent: 1, tap: .75, look: 0 });
    assert.equal(down, beat(pulse));
    const quiet = pulseOptions({ ...pulse, still: true, tap: .8, look: .5 });
    assert.deepEqual(quiet, { act: 'beat', still: true, mode: 'bounce', index: 3, fraction: 0, accent: 1, tap: 0, look: 0 });
    const edges = { ...pulse, mode: 'edges', still: true };
    assert.equal(beat(edges), beat({ ...edges, tap: .7, fraction: .5, index: 5 }));
    const at = pulse => anchors({ family, ...pulseOptions(pulse) });
    const seated = at(edges);
    for (const mode of ['bounce', 'sides']) {
      const downbeat = { ...edges, mode };
      const midway = { ...downbeat, fraction: .5 };
      assert.ok(beat(downbeat) !== beat(midway), 'explicit pulse remains visible with reduced motion');
      for (const who of ['steph', 'carl']) {
        for (const pose of [at(downbeat), at(midway)]) {
          assert.deepEqual(pose[who].crown, seated[who].crown);
          assert.deepEqual(pose[who].nose, seated[who].nose);
        }
        assert.notDeepEqual(at(pulse)[who].crown, at({ ...pulse, fraction: .5 })[who].crown);
        assert.notDeepEqual(at({ tap: 1 })[who].crown, seated[who].crown);
      }
    }
    assert.notEqual(beat({ tap: .7 }), beat());
  });

  test(`${family}: the two celebrations have distinct performances and motion-free poses`, () => {
    const standard = buddy.perform({ ...call, value: 'catch' });
    assert.equal(standard.end, durations.highFive);
    assert.match(draw(standard.at(standard.contact).pose), /data-pair-act="highFive"/);
    assert.match(draw(buddy.shown('catch')), /class="treat" display="none"/);
    assert.match(draw(buddy.shown('catch')), /data-pair-act="highFive"/);
    const film = chestBump(family);
    const seen = drawings();
    run(seen, 'chest bump', film.LENGTH, film.draw);
    assert.equal(seen.names().length, 1, 'the six-second performance never remounts the drawing');
    assert.match(film.draw(950 + durations.chestBump / 2), /data-drawing="[^"]+\/bump"/);
    assert.match(film.draw(950 + durations.chestBump / 2), /data-pair-act="chestBump"/);
    assert.equal(film.draw(0, undefined, true), film.draw(2000, undefined, true));
    for (const who of ['steph', 'carl']) assert.match(film.draw(0, undefined, true), new RegExp(`data-squirrel="${who}"`));
  });
}
