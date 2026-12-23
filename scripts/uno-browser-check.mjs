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
    import {present, floorPose, catchPose} from './src/official/shared/ui/uno/motion.js';
    import {animatedUno} from './src/official/shared/ui/expectant-uno.ts';
    import {setTheme} from './src/shared/theme/state.ts';
    Object.assign(window,{rig,present,floorPose,catchPose,animatedUno,setTheme});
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
    async function visible(actor, view, css) {
      const image = new Image();
      const copy = actor.root.cloneNode(true);
      copy.setAttribute('viewBox', view);
      copy.setAttribute('width', '400');
      copy.setAttribute('height', '400');
      copy.insertAdjacentHTML('beforeend', '<style>' + css + '</style>');
      image.src = 'data:image/svg+xml,' + encodeURIComponent(copy.outerHTML);
      await image.decode();
      ctx.clearRect(0, 0, 400, 400);
      ctx.drawImage(image, 0, 0);
      let strap = 0,
        tag = 0,
        xMax = -1;
      const data = ctx.getImageData(0, 0, 400, 400).data;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 200 || data[i] > 30 || data[i + 1] < 220) continue;
        if (data[i + 2] > 220) tag++;
        else if (data[i + 2] < 30) {
          strap++;
          xMax = Math.max(xMax, (i / 4) % 400);
        }
      }
      return { strap, tag, xMax };
    }
    const audit = [];
    for (const bed of [false, true]) {
      const actor = rig(false, bed);
      document.body.append(actor.root);
      // U7.2 deep flexion at 33.48 s. Hide nothing. Change only ink colors
      // so the shoulder and cranium must occlude the rear strap and tag.
      actor.draw({
        ...present,
        prone: 1,
        chin: 0.7855026964848792,
        nearStep: 1,
        farStep: 1,
        gy: 1.162544,
        tag: 0.013256,
        dy: -0.03547,
        breath: 0.063061,
      });
      const collar = await visible(
        actor,
        '490 492 400 400',
        '[id$="-collar"]>path{fill:lime;stroke:none}[id$="-pendant"] *{fill:cyan;stroke:cyan}',
      );
      const blaze = async () =>
        visible(actor, '480 560 400 400', '[id$="-blaze"] path{fill:lime;stroke:none}');
      const prone = await blaze();
      // Check-in at 18.64 s. A shared rim must terminate at the skull
      // silhouette for all intermediate views, even on an open mouth.
      const face = {
        ...present,
        front: 0.17998181764,
        joy: 0.34996465,
        gaze: 0.829916,
        gy: -1.15988,
        angle: 0.979901,
        earL: -3.18968,
        earR: 1.74,
        tag: 2.8434,
        wag: 0.096697,
        dy: -4.954,
        smile: 0.539945,
        breath: 0.81706,
      };
      actor.draw(face);
      const seated = await blaze();
      for (const front of [face.front, ...Array.from({ length: 31 }, (_, i) => i / 30)]) {
        actor.draw({ ...face, front, jaw: front });
        const fold = actor.part('near-ear-rim').firstElementChild;
        const flap = actor.part('ear').firstElementChild;
        if (fold.getAttribute('d') !== flap.getAttribute('d') || !actor.part('facial-depth')) {
          throw Error('Ear or facial planes lost during the turn');
        }
        const rim = actor.part('continuous-profile').firstElementChild.getAttribute('d');
        const skull = actor.part('cranium').firstElementChild.getAttribute('d');
        if (!skull.includes(rim.slice(rim.indexOf('Q')))) throw Error('Independent facial contour ' + front);
      }
      audit.push({ bed, collar, prone, seated });
      actor.root.remove();
    }
    for (const flat of [true, false]) {
      const actor = rig(flat, true);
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
  for (const { collar, prone, seated } of result) {
    assert.ok(collar.strap > 20 && collar.xMax < 185 && collar.tag === 0, JSON.stringify(result));
    assert.ok(seated.strap > 350 && prone.strap < seated.strap * 0.18, JSON.stringify(result));
  }
  console.log('Occlusion in floor and bed poses', JSON.stringify(result));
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
        dogs[1].svg.querySelector('.treat').style.display === 'none' ||
        dogs[0].svg.querySelector('.treat').style.display !== 'none'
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
  await page.clock.runFor(1600);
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
