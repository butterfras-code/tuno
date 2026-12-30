// Official buddies. The live host that keeps a drawing in place, and what each buddy does in the real screens'
// own hosts, compared with src/official/shared/ui/storybook/contract.ts. No server or build is needed.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium, firefox } from './test-browsers.mjs';

const U = './src/official/shared/ui/';
const bundle = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
    import {actor, faults} from '${U}uno/story/actor.js';
    import {body} from '${U}trooper/walk.js';
    import {companions} from '${U}storybook/companions.ts';
    import {guards} from '${U}storybook/guards.ts';
    import {can, stockActs} from '${U}storybook/contract.ts';
    import {animatedUno, restPortrait} from '${U}expectant-uno.ts';
    import {portrait} from '${U}buddies.ts';
    import {createDrummer} from '${U}drummer.ts';
    import {beatDog} from './src/official/ui/beat-dog.ts';
    import {renderConstructionBuddy} from './src/official/apps/rhythm-craft/construction-buddy.ts';
    import {animatedUno as notesUno} from './src/apps/tunotes/ui/notes-uno.ts';
    import {yardPack} from './src/apps/tunotes/engine/yard-guard.ts';
    import {buddies, chooseBuddy} from './src/shared/theme/buddy.ts';
    import {setTheme} from './src/shared/theme/state.ts';
    Object.assign(window, {actor, faults, body, companions, guards, can, stockActs, animatedUno, restPortrait, portrait,
      createDrummer, beatDog, renderConstructionBuddy, notesUno, yardPack, buddies, chooseBuddy, setTheme});
  `,
  },
  bundle: true,
  write: false,
  loader: { '.svg': 'dataurl' },
  define: { COMMUNITY_BUILD: 'false' },
});
const browser = await { chromium, firefox }[process.env.TUNO_BROWSER || 'chromium'].launch();
const errors = [];
const warnings = [];
async function open({ strict = true, reducedMotion = 'no-preference' } = {}) {
  const page = await browser.newPage({ reducedMotion });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'warning' && warnings.push(m.text()));
  await page.clock.install({ time: 1e6 });
  await page.clock.pauseAt(1001000);
  await page.route('http://tuno.test/', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html><style>svg{width:300px;height:300px}</style><body></body>' }));
  await page.goto('http://tuno.test/');
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  await page.evaluate((strict) => {
    if (strict) faults.report = (message) => { throw Error(message); };
    window.same = (a, b) => {
      const [x, y] = [a, b].map((root) => root.outerHTML.replace(/uno\d+-/g, 'ID-'));
      return x === y;
    };
  }, strict);
  return page;
}

const checks = {
  async 'a faulty drawing fails loudly in tests'() {
    const page = await open();
    const thrown = await page.evaluate(() => {
      const say = (change) => {
        const host = actor('<svg data-drawing="a"><g id="uno-x"><path d="M0"/></g><g id="uno-y"></g></svg>');
        try { change(host); return ''; } catch (e) { return e.message; }
      };
      return {
        moved: say((h) => h.draw('<svg data-drawing="a"><g id="uno-x"><path d="M9"/></g><g id="uno-y"></g></svg>')),
        renamed: say((h) => h.draw('<svg data-drawing="b"><circle r="1"/></svg>')),
        nested: say((h) => h.draw('<svg data-drawing="a"><g id="uno-x"><path d="M0"/><g id="uno-y"></g></g></svg>')),
        missing: say((h) => h.draw('<svg data-drawing="a"><g id="uno-x"></g><g id="uno-y"></g></svg>')),
        attribute: say((h) => h.draw('<svg data-drawing="a"><g id="uno-x"><path d="M0" fill="red"/></g><g id="uno-y"></g></svg>')),
        unnamed: say((h) => h.draw('<svg><g></g></svg>')),
        unnamedAtFirst: say(() => actor('<svg><g></g></svg>')),
      };
    });
    assert.equal(thrown.moved, '');
    assert.equal(thrown.renamed, '');
    for (const what of ['nested', 'missing', 'attribute']) assert.match(thrown[what], /"a" changed shape at element \d/, what);
    for (const what of ['unnamed', 'unnamedAtFirst']) assert.match(thrown[what], /no data-drawing name/, what);
    await page.close();
  },

  async 'the live app draws a faulty drawing correctly and mentions it once'() {
    const page = await open({ strict: false });
    const before = warnings.length;
    const result = await page.evaluate(() => {
      const [good, bad] = ['<path d="M0" fill="red"/><circle r="1"/>', '<circle r="2" opacity="1"/>']
        .map((inside) => `<svg data-drawing="faulty"><g id="uno-head">${inside}</g></svg>`);
      const host = actor(good), neighbor = actor(good), next = neighbor.root.outerHTML;
      host.root.classList.add('from-the-page');
      let right = 0;
      for (let i = 0; i < 6; i++) {
        const now = i % 2 ? good : bad, fresh = actor(now);
        host.draw(now);
        fresh.root.classList.add('from-the-page');
        right += same(host.root, fresh.root);
      }
      return { right, neighbor: neighbor.root.outerHTML === next };
    });
    assert.deepEqual(result, { right: 6, neighbor: true });
    assert.equal(warnings.length - before, 1, 'one warning: ' + warnings.slice(before));
    assert.match(warnings.at(-1), /"faulty" changed shape/);
    warnings.length = before;
    await page.close();
  },

  // Two different faces once had 118 tags each, so the host patched one into the other.
  async 'Trooper keeps his face when his mouth and his eyes change together'() {
    const page = await open();
    const wrong = await page.evaluate(() => {
      const face = (look) => '<svg data-drawing="trooper/walk"><g>' +
        body({ run: 0, neck: 34, look: { gaze: [-4, 0], ear: -4, worry: 0.3, ...look }, uid: 'trooper-w' }).svg + '</g></svg>';
      const wrong = [], looks = [];
      for (const mouth of [0, 0.02, 0.5, 1]) for (const blink of [0, 0.3, 0.6, 1]) for (const press of [0, 0.5]) looks.push({ mouth, blink, press });
      for (const a of looks) for (const b of looks) {
        const host = actor(face(a));
        host.draw(face(b));
        if (!same(host.root, actor(face(b)).root)) wrong.push([a, b]);
      }
      // The same on his real way home, in an order no one would choose.
      const { leaves, GONE } = guards.Trooper, home = actor(leaves(500).moving);
      for (let i = 0; i < 80; i++) {
        const frame = leaves(500 + ((i * 977) % (GONE - 500)), i * 40).moving;
        home.draw(frame);
        if (!same(home.root, actor(frame).root)) wrong.push(i);
      }
      return wrong;
    });
    assert.deepEqual(wrong, []);
    await page.close();
  },

  async 'the foreman keeps his hat and tool through a celebration'() {
    const page = await open();
    const labels = () => page.evaluate(() => {
      const root = stage.querySelector('svg');
      return ['head', 'eyes', 'hat-mount', 'tool-mount'].map((name) => root.querySelectorAll('.rcb-' + name).length).join(' ');
    });
    for (const id of ['Uno', 'Trooper', 'Daisy']) {
      await page.evaluate((id) => {
        window.stage = renderConstructionBuddy(id, 'house', 'storybook');
        window.mood = (value) => renderConstructionBuddy(id, 'house', 'storybook', value, stage);
        document.body.replaceChildren(stage);
      }, id);
      const seen = [await labels()], drawings = new Set();
      await page.evaluate(() => mood('celebrate'));
      for (const wait of [200, 500, 600, 1500, 2500, 3000]) {
        await page.clock.runFor(wait);
        seen.push(await labels());
        drawings.add(await page.evaluate(() => stage.querySelector('svg').dataset.drawing));
      }
      await page.evaluate(() => mood('idle'));
      await page.clock.runFor(600);
      seen.push(await labels());
      assert.match(seen[0], /^1 [1-9] 1 1$/, id);
      assert.deepEqual([...new Set(seen)], [seen[0]], `${id} keeps every label`);
      if (id === 'Trooper') assert.equal(drawings.size, 2, 'he stands up, which is another drawing');
    }
    await page.close();
  },

  // No companion changes drawing today. A buddy who stands up to catch a treat would.
  async 'a gesture follows the head when a companion changes drawing'() {
    const page = await open();
    const result = await page.evaluate(() => {
      const { Uno } = companions, out = {};
      let name = 'uno/companion';
      companions.Uno = { ...Uno, picture: (...args) => Uno.picture(...args).replace('uno/companion', name) };
      const dog = notesUno(false);
      document.body.append(dog.node);
      dog.pose('rest');
      dog.look(true, 5);
      const svg = dog.node.querySelector('svg'), was = dog.gesture.parentNode;
      const inside = dog.gesture.childElementCount;
      name = 'test/another';
      dog.pose('beg');
      out.changed = svg.dataset.drawing === name && was !== dog.gesture.parentNode;
      out.inPlace = svg === dog.node.querySelector('svg') && svg.contains(dog.gesture) && dog.gesture.parentNode.id.endsWith('-head');
      out.whole = dog.gesture.childElementCount === inside && dog.gesture.parentNode.childElementCount === 1;
      out.once = dog.node.querySelectorAll('.notes-gesture').length === 1;
      out.turned = dog.gesture.style.rotate === '5deg';
      const own = animatedUno('', false, 'Uno');
      document.body.append(own.node);
      own.pose('rest', true);
      const held = own.head;
      name = 'uno/companion';
      own.pose('beg', true);
      out.partsAreCurrent = held !== own.head && own.head.isConnected && own.tail.isConnected && own.node.contains(own.node.querySelector('.treat'));
      dog.dispose();
      own.dispose();
      companions.Uno = Uno;
      return out;
    });
    for (const [what, ok] of Object.entries(result)) assert.ok(ok, what);
    await page.close();
  },

  // Trooper stands up on watch, so his parts change during a round.
  async 'Trooper on watch hands out parts that are on the page'() {
    const page = await open();
    await page.evaluate(() => {
      window.dog = animatedUno('', false, 'Trooper', 'guard');
      window.redraws = 0;
      dog.onRedraw(() => redraws++);
      document.body.append(dog.node);
      dog.pose('happy');
      dog.pose('wag');
    });
    const drawings = new Set();
    for (let i = 0; i < 12; i++) {
      await page.clock.runFor(250);
      const now = await page.evaluate(() => ({ name: dog.svg.dataset.drawing, // From behind, his tail is part of what he wiggles and has no name of its own.
        live: dog.head.isConnected && (dog.tail?.isConnected ?? true) }));
      drawings.add(now.name);
      assert.ok(now.live, 'held parts at ' + i);
    }
    assert.deepEqual([...drawings].sort(), ['trooper/guard', 'trooper/guard/standing']);
    assert.ok(await page.evaluate(() => redraws > 0), 'whoever holds a part is told');
    await page.close();
  },

  // Every screen's own host, for every buddy. A gap that is not listed, or is listed after it is filled, fails here.
  async 'every buddy does what the contract says, and nothing it says is missing'() {
    const page = await open();
    await page.evaluate(() => setTheme('storybook', false));
    const ids = await page.evaluate(() => buddies);
    for (const id of ids) {
      const does = {};
      await page.evaluate((id) => {
        chooseBuddy(id);
        window.dog = animatedUno('', false, id);
        document.body.replaceChildren(dog.node);
        // Everything a student could see: the drawing, and any animation the browser is running on it.
        window.look = (node) => node.outerHTML + node.getAnimations({ subtree: true }).map((a) => a.currentTime).join();
      }, id);
      const moves = async (node, act, times = [60, 120, 200, 300, 400]) => {
        const still = await page.evaluate(`look(${node})`);
        await page.evaluate(act);
        for (const time of times) {
          await page.clock.runFor(time);
          if ((await page.evaluate(`look(${node})`)) !== still) return true;
        }
        return false;
      };
      does.rest = await page.evaluate(() => { dog.pose('rest', true); return dog.svg.checkVisibility() && !!dog.head; });
      await page.clock.runFor(2000);
      for (const act of ['wag', 'beg', 'catch', 'happy']) {
        await page.evaluate(() => dog.pose('rest', true));
        await page.clock.runFor(100);
        does[act] = await moves('dog.svg', `dog.pose('${act}')`);
        if (act === 'catch') does.catch &&= await page.evaluate(() => !!dog.node.querySelector('.treat'));
        await page.clock.runFor(4000);
      }
      // tuNotes turns a group inside his head.
      does.nod = await page.evaluate(() => {
        const notes = notesUno();
        document.body.append(notes.node);
        notes.pose('rest');
        notes.nod();
        const ok = notes.gesture.childElementCount > 0 && notes.gesture.getAnimations().length === 1;
        notes.dispose();
        notes.node.remove();
        return ok;
      });
      // An awake portrait in place of a nap is not a nap.
      does.sleep = await page.evaluate((id) => restPortrait(id) !== portrait(id), id);
      does.minute = await page.evaluate(() => { dog.pose('rest', true); dog.settle(); return dog.node.dataset.pose === 'idle' && dog.performs('minute'); });
      await page.evaluate(() => { dog.dispose(); window.beat = beatDog(); document.body.replaceChildren(beat.node); });
      // Ollie rests until an observer says he is on screen. Wait for a real one, not for the test clock.
      await page.evaluate(() => new Promise((seen) => new IntersectionObserver((entries) => entries[0].isIntersecting && seen()).observe(beat.node)));
      // The audio clock asks for each frame. He is somewhere else each time.
      const frames = new Set();
      for (const fraction of [0.05, 0.3, 0.55, 0.8]) {
        await page.evaluate((fraction) => beat.tail(20, true, 0, 'sides', fraction), fraction);
        await page.clock.runFor(40);
        frames.add(await page.evaluate(() => look(beat.node)));
      }
      does.beat = frames.size === 4;
      await page.evaluate(() => { beat.dispose(); window.drum = createDrummer(); document.body.replaceChildren(drum); });
      does.drum = await moves('drum', 'drum.strike()', [30, 30, 30]);
      does.moods = await page.evaluate((id) => ['idle', 'focused', 'anticipate', 'encourage', 'happy', 'excited', 'celebrate'].every((mood) => {
        const wrap = renderConstructionBuddy(id, 'house', 'storybook', mood);
        return wrap.dataset.mood === mood && ['.rcb-head', '.rcb-hat-mount', '.rcb-tool-mount'].every((part) => wrap.querySelector('svg ' + part));
      }), id);
      const watch = await page.evaluate((id) => {
        if (!guards[id]) return false;
        window.dog = animatedUno('', false, id, 'guard');
        document.body.replaceChildren(dog.node);
        dog.pose('happy');
        return true;
      }, id);
      does.watch = watch;
      await page.clock.runFor(1000);
      const guarding = async (act) => watch && (await page.evaluate(act), await page.clock.runFor(120), page.evaluate(() => dog.guard.root.checkVisibility()));
      does.bark = Boolean(await guarding(() => dog.guard.bark()));
      does.bonk = Boolean(await guarding(() => dog.pose('rest')));
      does.leave = Boolean(watch && (await page.evaluate(() => dog.guard.leave())) > 0);
      const says = await page.evaluate((id) => Object.fromEntries(stockActs.map((act) => [act, can(id, act)])), id);
      assert.deepEqual(does, Object.fromEntries(Object.keys(does).map((act) => [act, says[act]])), `${id} and the contract disagree`);
      assert.equal(Object.keys(does).length, Object.keys(says).length, 'every stock act was tried');
    }
    const pack = await page.evaluate(() => buddies.filter((id) => !yardPack.includes(id)));
    assert.deepEqual(pack, ['Ollie', 'Squirrels'], 'the Yard Guard cast stays fixed');
    // Specials belong to Storybook, so a screen is told no in Classic. Settling there is breathing on the floor.
    const classic = await page.evaluate(() => {
      const dog = animatedUno('', false, 'Trooper', 'board');
      const story = dog.performs('minute');
      setTheme('classic', false);
      const flat = dog.performs('minute');
      dog.settle();
      const pose = dog.node.dataset.pose;
      dog.dispose();
      return { story, flat, pose, specials: dog.specials };
    });
    assert.deepEqual(classic, { story: true, flat: false, pose: 'idle', specials: ['wiggle', 'petting'] });
    await page.close();
  },
};

try {
  const results = await Promise.allSettled(Object.entries(checks).map(async ([name, check]) => {
    try { await check(); } catch (error) { error.message = `${name}: ${error.message}`; throw error; }
  }));
  for (const { reason } of results) if (reason) console.error(reason);
  assert.ok(results.every(({ status }) => status === 'fulfilled'), 'buddy contract');
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings, []);
} finally {
  await browser.close();
}
console.log('Buddy contract: host, parts and every stock act.');
