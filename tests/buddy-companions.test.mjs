// Each companion is one drawing through every act, from every start, so the host can patch it in place.
// The cast comes from the contract, so a buddy added there is tested here without being named.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { companions } from '../src/official/shared/ui/storybook/companions.ts';
import { drawings, run } from './story-drawing.mjs';

for (const [id, buddy] of Object.entries(companions))
  test(`${id} keeps one drawing through every companion act and interruption`, () => {
    const seen = drawings(),
      frame = buddy.FRAME.practice;
    const call = { duration: 600, contact: 333, raised: 1, quiet: false };
    // Halfway through a catch is where most interruptions land.
    const catching = buddy.perform({ ...call, lead: 0, value: 'catch', from: buddy.state('rest'), long: false }).at(500).pose;
    const starts = { sleep: buddy.asleep, rest: buddy.state('rest'), beg: buddy.state('beg'), happy: buddy.state('happy'), catch: catching };
    for (const [was, from] of Object.entries(starts))
      for (const value of ['sleep', 'rest', 'wag', 'beg', 'catch', 'happy', 'idle'])
        for (const long of value === 'catch' ? [false, true] : [false]) {
          const story = buddy.perform({ ...call, value, long, from, lead: value === 'catch' && was !== 'beg' ? 460 : 0 });
          // A quiet minute has no end. One full minute shows all of it, and only one start needs that.
          const end = value === 'idle' ? (was === 'rest' ? 62000 : 3000) : story.end;
          run(seen, `${was} to ${long ? 'long ' : ''}${value}`, end, (t) =>
            buddy.picture(story.at(t).pose, frame));
        }
    for (const value of ['sleep', 'rest', 'wag', 'beg', 'catch', 'happy', 'idle'])
      seen.see(buddy.picture(buddy.shown(value), frame), `still ${value}`);
    assert.deepEqual(seen.names(), [`${id.toLowerCase()}/companion`]);
    // The bed is handed in by the page and stays for as long as he does. In Tune it fades.
    const bed = buddy.cushion ?? ((opacity) => `<g id="uno-bed" opacity="${opacity}"></g>`),
      onBed = drawings(),
      settling = buddy.perform({ ...call, lead: 0, value: 'sleep', from: buddy.state('beg') });
    run(onBed, 'lying down on the bed', settling.end, (t) => buddy.picture(settling.at(t).pose, buddy.FRAME.bed, bed((t / settling.end).toFixed(3))));
  });
