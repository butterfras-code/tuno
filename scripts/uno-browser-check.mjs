// Official Uno. Render the two previously failing poses, including occlusion,
// in the browser's SVG painter. Test tap geometry on the local official build.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';

const bundle = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
    import {rig} from './src/official/shared/ui/uno/index.js';
    import {floorPose, catchPose} from './src/official/shared/ui/uno/motion.js';
    import {picture, state, asleep, FRAME} from './src/official/shared/ui/uno/story/acting.js';
    import {animatedUno} from './src/official/shared/ui/expectant-uno.ts';
    import {setTheme} from './src/shared/theme/state.ts';
    Object.assign(window,{rig,floorPose,catchPose,picture,state,asleep,FRAME,animatedUno,setTheme});
  `,
  },
  bundle: true,
  write: false,
  loader: { '.svg': 'dataurl' },
  define: { COMMUNITY_BUILD: 'false' },
});
const browser = await { chromium, firefox }[process.env.TUNO_BROWSER || 'chromium'].launch();
try {
  await checkTempoTargets(browser);
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setContent('<style>svg{width:360px;height:360px}</style>');
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const result = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 400;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    // Paint one part of a Storybook pose in a color nothing else uses, then count what shows.
    async function visible(pose, part) {
      const image = new Image();
      const svg = picture(pose, FRAME.bed)
        .replace('<svg ', '<svg width="400" height="400" ')
        .replace('</svg>', `<style>[id="uno-${part}"] *{fill:lime;stroke:none}</style></svg>`);
      image.src = 'data:image/svg+xml,' + encodeURIComponent(svg);
      await image.decode();
      ctx.clearRect(0, 0, 400, 400);
      ctx.drawImage(image, 0, 0);
      const data = ctx.getImageData(0, 0, 400, 400).data;
      let shown = 0;
      for (let i = 0; i < data.length; i += 4)
        if (data[i + 3] > 200 && data[i] < 30 && data[i + 1] > 220 && data[i + 2] < 30) shown++;
      return shown;
    }
    const audit = {};
    for (const [name, pose] of Object.entries({
      seated: state('rest'), facing: state('happy'), begging: state('beg'), asleep,
    })) {
      audit[name] = {};
      for (const part of ['collar', 'tag', 'blaze', 'skull', 'nose', 'near-wrist', 'haunch-left', 'haunch-right'])
        audit[name][part] = await visible(pose, part);
    }
    {
      const actor = rig(true);
      document.body.append(actor.root);
      const root = actor.part('torso'),
        paw = actor.part('near-wrist');
      for (let i = 0; i <= 90; i++) {
        const t = i / 90;
        for (const pose of [floorPose(t, true), floorPose(t, false), catchPose(t, 0, 0)]) {
          actor.draw(pose);
          if (
            root !== actor.part('torso') ||
            paw !== actor.part('near-wrist') ||
            /NaN|Infinity|undefined/.test(actor.root.outerHTML)
          )
            throw Error('Unstable topology');
          const silhouette = actor.part('ribcage').firstElementChild.getAttribute('d');
          if (silhouette !== root.firstElementChild.getAttribute('d')) throw Error('Chest clip diverged');
        }
      }
      actor.root.remove();
    }
    return audit;
  });
  for (const name of ['seated', 'facing', 'begging']) {
    const parts = result[name];
    assert.ok(parts.collar > 1000 && parts.tag > 60 && parts.blaze > 250, name + ' ' + JSON.stringify(parts));
    // Both hind legs are always there when he is upright.
    assert.ok(parts['haunch-left'] > 300 && parts['haunch-right'] > 300, name + ' ' + JSON.stringify(parts));
  }
  // Curled up, his chin covers the collar, tag and blaze, and his body hides the far haunch.
  assert.deepEqual([result.asleep.collar, result.asleep.tag, result.asleep.blaze, result.asleep['haunch-left']], [0, 0, 0, 0]);
  assert.ok(result.asleep['haunch-right'] > 800 && result.asleep.skull > 3000, JSON.stringify(result.asleep));
  console.log('Painted parts', JSON.stringify(result));
  // Each transition uses the same bed and camera, including an interrupted rise.
  await page.clock.install({ time: 100000 });
  await page.clock.pauseAt(101000);
  for (const theme of ['classic', 'sunny']) {
    await page.evaluate((theme) => {
      setTheme(theme, false);
      window.nap = animatedUno('', false, 'Uno', 'tuner');
      document.body.append(nap.node);
      window.bolster = nap.svg.querySelector('[id$="-bolster"]');
      window.position = bolster.getScreenCTM().toString();
    }, theme);
    for (const [pose, ms, expected] of [
      ['sleep', 0, 1],
      ['rest', 470, null],
      ['sleep', 900, 1],
      ['beg', 820, 0],
    ]) {
      await page.evaluate((pose) => nap.pose(pose), pose);
      await page.clock.runFor(ms);
      const opacity = await page.evaluate(() => {
        if (!nap.svg.contains(bolster) || bolster.getScreenCTM().toString() !== window.position)
          throw Error('Bed moved');
        return +getComputedStyle(bolster.parentNode).opacity;
      });
      if (expected !== null) assert.equal(opacity, expected);
      else assert.ok(opacity > 0 && opacity < 1, 'Cushion fades during the rise');
    }
    await page.evaluate(() => {
      nap.dispose();
      nap.node.remove();
    });
  }
  await page.evaluate(() => {
    // Blinks come at random moments. Put them off so that "nothing moved" can be tested exactly.
    Math.random = () => 1000;
    window.dogs = Array.from({ length: 4 }, (_, i) =>
      animatedUno('', false, 'Uno', i % 2 ? 'board' : 'practice'),
    );
    document.body.append(...dogs.map((d) => d.node));
    dogs[0].pose('rest', true);
    dogs[1].pose('catch');
    dogs[2].pose('wag');
  });
  await page.clock.runFor(585);
  for (const theme of ['classic', 'sunny', 'wonderland', 'under']) {
    await page.evaluate((theme) => {
      setTheme(theme, false);
      const ids = Array.from(document.querySelectorAll('[id]'), (n) => n.id);
      if (new Set(ids).size !== ids.length) throw Error('Aliased SVG identifiers');
      for (const dog of dogs) {
        if (dog.node.querySelectorAll('svg').length !== 1) throw Error('Stale actor');
        for (const [, id] of dog.svg.outerHTML.matchAll(/url\(#([^)]+)\)/g)) {
          if (!dog.svg.getElementById(id)) throw Error('Dangling paint server ' + id);
        }
      }
      if (
        getComputedStyle(dogs[1].svg.querySelector('.treat')).display === 'none' ||
        getComputedStyle(dogs[0].svg.querySelector('.treat')).display !== 'none'
      )
        throw Error('Wrong reward state');
    }, theme);
  }
  // Simulate a visibility change while four independent actors are active.
  // Hidden frames must not tick. On return the wall clock wins over a stale reward.
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    window.hiddenMarkup = document.body.innerHTML;
  });
  // Longer than the whole board catch, from the biscuit's flight to the last crumb.
  await page.clock.runFor(12000);
  await page.evaluate(() => {
    if (hiddenMarkup !== document.body.innerHTML) throw Error('Hidden drawing kept ticking');
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
    if (hiddenMarkup === document.body.innerHTML) throw Error('Actor failed to resume');
    window.caughtUp = document.body.innerHTML;
  });
  await page.clock.runFor(300);
  assert.ok(await page.evaluate(() => caughtUp === document.body.innerHTML));
  await page.evaluate(() => {
    dogs.forEach((d) => {
      d.pose('sleep');
      d.dispose();
    });
    window.disposed = document.body.innerHTML;
  });
  await page.clock.runFor(1800);
  assert.ok(await page.evaluate(() => disposed === document.body.innerHTML));
  assert.deepEqual(errors, []);
  console.log(
    'Both families, face sweep, limb topology, local paints, switching, visibility and disposal passed',
  );
} finally {
  await browser.close();
}

// Paint just the mounted head at display size. Check the first and last
// painted pixel of every scanline against the actual pointer targets.
async function checkTempoTargets(browser) {
  const host = await hostBuild();
  const page = await browser.newPage({ hasTouch: true });
  // The tall 320px layout leaves only 8px between the head and view control.
  const profiles = [...viewportProfiles, { id: 'narrow-tall', viewport: { width: 320, height: 900 } }];
  try {
    for (const theme of ['sunny', 'classic']) {
      await page.goto(new URL('/tempo/?theme=' + theme, host.url).href);
      const pet = page.locator('.pet-tempo');
      await pet.locator('svg[data-uno]').waitFor();
      for (const { id, viewport } of profiles) {
        await page.setViewportSize(viewport);
        await pet.scrollIntoViewIfNeeded();
        const result = await pet.evaluate(async (panel) => {
          const svg = panel.querySelector('svg[data-uno]');
          const node = panel.querySelector('.uno-head');
          const hit = panel.querySelector('.pet-head');
          const button = hit.getBoundingClientRect();
          const view = document.querySelector('.beat-mode').getBoundingClientRect();
          if (view.right > button.left && button.right > view.left && view.bottom > button.top)
            return { miss: 'Tap area crosses view control' };
          const copy = svg.cloneNode(false);
          copy.append(
            ...Array.from(svg.querySelectorAll(':scope > defs'), (d) => d.cloneNode(true)),
            node.cloneNode(true),
          );
          const bounds = svg.getBoundingClientRect();
          const canvas = document.createElement('canvas');
          canvas.width = Math.ceil(bounds.width);
          canvas.height = Math.ceil(bounds.height);
          const ctx = canvas.getContext('2d');
          const im = new Image();
          im.src = 'data:image/svg+xml,' + encodeURIComponent(copy.outerHTML);
          await im.decode();
          ctx.drawImage(im, 0, 0, canvas.width, canvas.height);
          const rgba = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
          let rows = 0;
          for (let y = 0; y < canvas.height; y++) {
            let start = -1,
              end = -1;
            for (let x = 0; x < canvas.width; x++) {
              if (rgba[(y * canvas.width + x) * 4 + 3] < 100) continue;
              if (start < 0) start = x;
              end = x;
            }
            if (start < 0) continue;
            rows++;
            for (const x of [start, (start + end) / 2, end]) {
              const px = bounds.left + ((x + 0.5) * bounds.width) / canvas.width;
              const py = bounds.top + ((y + 0.5) * bounds.height) / canvas.height;
              const target = document.elementFromPoint(px, py);
              if (target !== hit) return { miss: [px, py, target?.className?.toString()], rows };
            }
          }
          return { rows };
        });
        assert.ok(!result.miss && result.rows > 25, theme + ' ' + id + ' ' + JSON.stringify(result));
      }
    }
    console.log(
      'Painted crown, muzzle and ear taps passed at ' + profiles.length + ' viewports per family',
    );
  } finally {
    await page.close();
    await host.close();
  }
}
