// Sample the official components with a controlled browser clock. No Studio or microphone.
import { chromium, firefox } from './test-browsers.mjs';
import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { reviewScreenshot } from './verification-screenshots.mjs';
const dir = process.env.TUNO_EVIDENCE_DIR || 'dist/validation/ollie';
await mkdir(dir, { recursive: true });
const bundle = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
import {animatedUno} from './src/official/shared/ui/expectant-uno.ts';
import {beatDog} from './src/official/ui/beat-dog.ts';
import {setTheme} from './src/shared/theme/state.ts';
import {chooseBuddy} from './src/shared/theme/buddy.ts';
import {renderConstructionBuddy} from './src/official/apps/rhythm-craft/construction-buddy.ts';
import {ollie} from './src/official/shared/ui/ollie/index.js';
Object.assign(window,{animatedUno,beatDog,setTheme,chooseBuddy,renderConstructionBuddy,ollie});
`,
  },
  bundle: true,
  write: false,
  loader: { '.svg': 'dataurl' },
  define: { COMMUNITY_BUILD: 'false' },
});
const browser = await { chromium, firefox }[
  process.env.TUNO_BROWSER || 'chromium'
].launch();
const errors = [];
try {
  // Classic Ollie is a live drawing with his own tests in tests/classic-pack.test.mjs.
  for (const theme of ['sunny']) {
    const p = await browser.newPage({ viewport: { width: 500, height: 540 } });
    p.on('pageerror', (e) => errors.push(e.message));
    const now = Date.now();
    await p.clock.install({ time: now });
    await p.clock.pauseAt(now + 500);
    await p.setContent(
      '<style>body{background:#fff5e3;margin:0;font:600 16px system-ui;color:#58341f;text-align:center}svg{width:100%;height:100%}.uno{width:500px;height:500px}.grin,.pitch-dog>img,.pulse-dog>svg:not(.buddy-beat){display:none}</style><main></main><footer></footer>',
    );
    await p.addScriptTag({ content: bundle.outputFiles[0].text });
    await p.evaluate((theme) => {
      setTheme(theme, false);
      chooseBuddy('Ollie');
      window.cat = animatedUno('', true);
      document.querySelector('main').append(cat.node);
      cat.pose('rest', true);
    }, theme);
    const frames = process.env.OLLIE_FRAMES;
    let seq = 0;
    const snap = async (name) => {
      await p.evaluate(
        ([theme, name]) =>
          (document.querySelector('footer').textContent =
            (theme === 'classic' ? 'Classic' : 'Storybook') + '   /   ' + name),
        [theme, name],
      );
      await reviewScreenshot(p, { path: dir + '/' + theme + '-' + name + '.png' });
    };
    async function run(ms, name, bpm, offset = 0) {
      await p.evaluate(
        (n) => (document.querySelector('footer').textContent = n),
        name,
      );
      for (let i = 0; i < ms; i += 40) {
        await p.clock.runFor(Math.min(40, ms - i));
        if (bpm)
          await p.evaluate(
            ([i, bpm]) => {
              const t = (i * bpm) / 60000;
              dog.tail(0, true, Math.floor(t), 'bounce', t % 1);
            },
            [i + offset, bpm],
          );
        if (frames)
          await p.screenshot({
            path:
              dir + '/' + theme + '-' + String(seq++).padStart(4, '0') + '.png',
          });
      }
      await snap(name);
    }
    if (theme === 'sunny')
      await p.evaluate(() => {
        const art = ollie(false);
        document.body.append(art.root);
        const skull = art.id('Head-Skull-Face'),
          shell = art.id('Head-Near-ear-Shell'),
          ear = art.id('Head-Near-ear');
        const base = [];
        for (let j = 0; j < shell.getTotalLength(); j++) {
          const q = shell.getPointAtLength(j);
          if (q.y >= 124) base.push(q);
        }
        const [x, y] = ear.dataset.pivot.split(' ').map(Number);
        for (let angle = -22; angle <= 22; angle++) {
          const m = new DOMMatrix()
            .translate(x, y)
            .rotate(angle)
            .translate(-x, -y);
          if (
            !base.length ||
            !base.every((pt) => skull.isPointInFill(m.transformPoint(pt)))
          )
            throw Error('Exposed ear at ' + angle);
        }
        art.root.remove();
      });
    await snap('Neutral');
    await run(3900, 'Idle');
    await p.evaluate(() => cat.pose('wag'));
    await run(320, 'Listen');
    await p.evaluate(() => cat.pose('beg'));
    await run(80, 'Interested');
    await run(510, 'Anticipation');
    const planted = () =>
      p.evaluate(() =>
        [...document.querySelectorAll('.buddy-body [id$="-Paw"]')].map((n) =>
          n.getAttribute('d'),
        ),
      );
    const feet = await planted();
    assert.equal(feet.length, 2);
    await p.evaluate(() => cat.pose('catch'));
    await run(190, 'Acquisition');
    await run(276, 'Interception');
    assert(
      await p.evaluate(() => {
        const jaw = document.querySelector('[id$="-Muzzle-and-jaw-Mouth"]'),
          grip = document.querySelector('.treat>g');
        if (!grip.querySelector('[data-sardine]')) throw Error('Missing sardine');
        return jaw.isPointInFill(
          new DOMPoint()
            .matrixTransform(grip.getScreenCTM())
            .matrixTransform(jaw.getScreenCTM().inverse()),
        );
      }),
      'Mouth and sardine must coincide',
    );
    await run(300, 'Bite');
    await p.evaluate(() => cat.pose('happy'));
    await run(450, 'Recovery');
    await p.evaluate(() => cat.pose('rest'));
    await run(800, 'Settle');
    assert.deepEqual(await planted(), feet);
    await p.evaluate(() => {
      cat.pose('beg',true);
      cat.pose('catch',false,{duration:750});
      window.destination=cat.mouth().matrixTransform(cat.head.getScreenCTM());
    });
    await p.clock.runFor(780);
    await p.evaluate(()=>{
      const jaw=document.querySelector('[id$="-Muzzle-and-jaw-Mouth"]');
      if(!jaw.isPointInFill(destination.matrixTransform(jaw.getScreenCTM().inverse())))throw Error('Preview missed mouth');
      cat.dispose();
      window.dog = beatDog();
      document.querySelector('main').replaceChildren(dog.node);
      dog.nod();
    });
    await run(150, 'Tap');
    await run(410, 'Release');
    for (const bpm of [30, 120, 240]) {
      const half = 30000 / bpm;
      await run(half, bpm + ' bpm', bpm);
      await run(half, bpm + ' pulse', bpm, half);
      if (bpm !== 30) await run(2000, bpm + ' steady', bpm);
    }
    await p.evaluate(() => {
      for (let bpm = 30; bpm <= 240; bpm++)
        for (let j = 0; j < 4; j++) {
          dog.tail(0, true, bpm, 'bounce', j / 4);
          const tip = dog.node.querySelector('.buddy-tail [id$="-Tip"]');
          const bounds = tip.getBBox();
          if (
            bounds.y < 260 ||
            bounds.y + bounds.height > 475 ||
            bounds.width < 20
          )
            throw Error('Tail out of range at ' + bpm);
        }
      const part = name => dog.node.querySelector('[id$="Storybook-' + name + '"]');
      const bottom = side => part(side + '-foreleg-Paw').getBoundingClientRect().bottom;
      const head = () => part('Head-Muzzle-and-jaw-Nose-Leather').getBoundingClientRect();
      dog.tail(0, true, 0, 'sides', 0);
      if (bottom('Far') <= bottom('Near')) throw Error('Screen left must land first');
      dog.tail(0, true, 1, 'sides', 0);
      if (bottom('Near') <= bottom('Far')) throw Error('Screen right must land second');
      const before = head();
      dog.accent(1);
      dog.tail(0, true, 1, 'sides', 0);
      if (head().bottom <= before.bottom || head().left >= before.left) throw Error('Missing headbutt');
      dog.accent(0);
      dog.tail(0, false, null, 'bounce', 0);
      if (Math.abs(bottom('Far') - bottom('Near')) > 10) throw Error('Paw stayed lifted');
      dog.tail(0, true, 0, 'bounce', 0);
      dog.dispose();
    });
    await p.evaluate(
      (theme) =>
        document
          .querySelector('main')
          .replaceChildren(renderConstructionBuddy('Ollie', 'house', theme)),
      theme,
    );
    await snap('Craft');
    await p.setViewportSize({ width: 650, height: 530 });
    await p.evaluate((theme) => {
      const main = document.querySelector('main');
      main.replaceChildren();
      for (const bg of ['#fff5e3', '#332924']) {
        const row = document.createElement('div');
        row.style.background = bg;
        for (const n of [48, 64, 96, 128, 256]) {
          const { root } = ollie(theme === 'classic');
          root.style.cssText = 'width:' + n + 'px;height:' + n + 'px';
          row.append(root);
        }
        main.append(row);
      }
      document.querySelector('footer').remove();
    }, theme);
    await reviewScreenshot(p, { path: dir + '/' + theme + '-sizes.png' });
    await p.close();
  }
  assert.deepEqual(errors, []);
  const perf = await browser.newPage();
  await perf.addScriptTag({ content: bundle.outputFiles[0].text });
  const results = await perf.evaluate(async () => {
    const rows = [];
    for (const n of [1, 4]) {
      const all = Array.from({ length: n }, (_, j) => {
        const el = document.createElement('div');
        el.style.cssText = 'display:inline-block;width:238px;height:238px';
        document.body.append(el);
        const a = ollie(j % 2 === 1);
        a.root.setAttribute('width', '238');
        el.append(a.root);
        return a.animate(el, matchMedia('(prefers-reduced-motion: reduce)'));
      });
      const costs = [],
        frames = [];
      await new Promise((r) => setTimeout(r, 100));
      let last = performance.now();
      for (let j = 0; j < 125; j++) {
        await new Promise(requestAnimationFrame);
        const start = performance.now();
        for (const a of all)
          a.pulse(true, 'bounce', Math.floor(j / 30), (j % 30) / 30);
        if (j >= 5) {
          costs.push(performance.now() - start);
          frames.push(start - last);
        }
        last = start;
      }
      const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
      rows.push({
        instances: n,
        ms: avg(costs),
        p95: costs.sort((a, b) => a - b)[113],
        fps: 1000 / avg(frames),
      });
      all.forEach((a) => a.stop());
      document.body.replaceChildren();
    }
    return rows;
  });
  console.log(results);
  await writeFile(dir + '/profile.json', JSON.stringify(results, null, 2));
} finally {
  await browser.close();
}
