import { toFeedback } from './dig-ending.mjs';
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';
import { reviewScreenshot } from './verification-screenshots.mjs';

const host = await hostBuild();
const out = 'dist/validation/mic';
await mkdir(out, { recursive: true });
try {
  for (const engine of [firefox, chromium]) {
    if (process.env.TUNO_BROWSER && engine.name() !== process.env.TUNO_BROWSER) continue;
    const browser = await engine.launch();
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      // Synthetic stream and a fixed digital return path. Real scheduling,
      // AudioWorklet, detector, exports and track teardown, no hardware.
      await page.addInitScript(() => {
        window.tracks = [];
        window.tones = [];
        // Tap each voice before the shared output limiter without changing playback.
        const connect = AudioNode.prototype.connect;
        AudioNode.prototype.connect = function (target, ...args) {
          if (this instanceof GainNode && target instanceof GainNode) {
            const tap = this.context.createAnalyser();
            tap.fftSize = 8192;
            connect.call(this, tap);
            window.tones.push(tap);
          }
          return connect.call(this, target, ...args);
        };
        const proto = AudioContext.prototype;
        const resume = proto.resume;
        proto.resume = function () { window.ac = this; return resume.call(this); };
        navigator.mediaDevices.getUserMedia = async () => {
          if (window.deny) throw new DOMException('Denied', 'NotAllowedError');
          const stream = window.ac.createMediaStreamDestination().stream;
          const [track] = stream.getTracks();
          const settings = track.getSettings.bind(track);
          track.getSettings = () => ({ ...settings(), deviceId: 'fixed-test-input' });
          window.tracks.push(track);
          return stream;
        };
        proto.createMediaStreamSource = function () {
          this.loop = this.createDelay();
          this.loop.delayTime.value = .08;
          const quiet = this.createConstantSource();
          // Firefox can elide all-zero input channels before the first pulse.
          quiet.offset.value = .00001;
          quiet.connect(this.loop);
          quiet.start();
          return this.loop;
        };
        const create = proto.createBufferSource;
        proto.createBufferSource = function () {
          const source = create.call(this);
          // Listen plays stored sounds too, before any microphone is open.
          if (this.loop) {
            const volume = this.createGain();
            volume.gain.value = window.clickVolume ?? 1;
            source.connect(volume).connect(this.loop);
          }
          const away = this.loop && window.claps?.shift();
          if (away !== undefined) {
            const start = source.start;
            source.start = time => {
              start.call(source, time);
              const clap = create.call(this);
              const sound = this.createBuffer(1, this.sampleRate * .02, this.sampleRate);
              sound.getChannelData(0).forEach((_, i, data) => { data[i] = Math.sin(i * i) * Math.exp(-250 * i / this.sampleRate); });
              clap.buffer = sound;
              clap.connect(this.loop);
              clap.start(time + away);
            };
          }
          return source;
        };
      });
      await page.goto(new URL('/labs/mic/', host.url).href);
      page.setDefaultTimeout(15000);
      assert.equal(await page.evaluate(() => window.tracks.length), 0);
      await page.fill('#bpm', '200');
      await page.selectOption('#pattern', 'example');
      await page.click('#listen');
      await page.waitForFunction(() => window.tones.length === 23);
      await page.waitForFunction(() => window.tones.slice(4).some(tap => {
        const samples = new Float32Array(tap.fftSize);
        tap.getFloatTimeDomainData(samples);
        return samples.some(v => Math.abs(v) > .05);
      }));
      await page.getByText(/Your turn/).waitFor();
      assert.equal(await page.evaluate(() => window.tracks.length), 0);
      await page.selectOption('#pattern', 'quarters');
      await page.fill('#measures', '1');
      for (const [id, n] of [['calibrate', 1], ['silence', 2], ['start', 3]]) {
        await page.click('#' + id);
        await page.waitForFunction(count => document.querySelector('#history').length === count, n)
          .catch(async e => { console.error(errors, await page.innerText('#status')); throw e; });
        assert.ok(await page.evaluate(() => window.tracks.every(t => t.readyState === 'ended')));
        console.log(engine.name(), await page.innerText('#status'));
      }
      await page.fill('#notes', 'synthetic');
      const pending = page.waitForEvent('download');
      await page.click('#download');
      const json = await readFile(await (await pending).path(), 'utf8');
      assert.doesNotMatch(json, /deviceId|groupId|label|userAgent/);
      const { trials } = JSON.parse(json);
      assert.equal(trials[0].calibration.detected, 8);
      assert.equal(trials[1].interference.falsePositives, 4);
      assert.equal(trials[2].notes, 'synthetic');
      assert.ok(trials[2].adjusted.ms.absoluteMean < 4);
      await page.fill('#measures', '4');
      await page.selectOption('#pattern', 'example');
      await page.selectOption('#sound', 'Count-in only');
      await page.click('#start');
      await page.waitForFunction(() => document.querySelector('#history').length === 4);
      assert.match(await page.innerText('#review'), /19 expected/);
      assert.match(await page.innerText('#review'), /1\.2&/);
      for (const { id, viewport } of viewportProfiles) {
        await page.setViewportSize(viewport);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id);
        await reviewScreenshot(page, { path: `${out}/${engine.name()}-${id}.png`, fullPage: true });
      }
      await page.locator('#results details').first().locator('summary').click();
      assert.equal(await page.locator('#comparison tr').count(), 5);
      await page.check('#processing');
      assert.match(await page.innerText('#calibration'), /changed/);
      await page.click('#repeat');
      await page.waitForFunction(() => window.tracks.length === 5);
      await page.click('#stop');
      assert.ok(await page.evaluate(() => window.tracks.every(t => t.readyState === 'ended')));
      await page.fill('#measures', '1');
      await page.click('#silence');
      await page.waitForFunction(() => document.querySelector('#history').length === 5);
      assert.match(await page.innerText('#review'), /0 false positives/);
      await page.click('#reset');
      assert.equal(await page.locator('#history option').count(), 0);
      await page.evaluate(() => { window.deny = true; });
      await page.click('#start');
      await page.getByText(/permission denied/).waitFor();
      // Exercise the same synthetic return path inside solo Uno234.
      await page.goto(new URL('/rhythm/?fixture=quarters', host.url).href);
      const control = name => page.getByRole('button', { name, exact: true });
      await control('Perform').click();
      await control('Microphone Beta').click();
      const start = control('Start microphone');
      assert.equal(await page.evaluate(() => window.tracks.length), 0);
      for (const { id, viewport } of viewportProfiles) {
        await page.setViewportSize(viewport);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
          [...document.querySelectorAll('.play-style-option')].every(b => b.scrollWidth <= b.clientWidth + 1)), id);
        await reviewScreenshot(page, { path: `${out}/uno-${engine.name()}-${id}.png`, fullPage: true });
      }
      await page.locator('.score-tempo input').fill('180');
      await page.getByRole('checkbox', { name: 'Metronome during exercise' }).check();
      // The mic hears all twelve clicks. Clap the eight notes, each about 50 ms before its click is heard.
      await page.evaluate(() => { window.claps = [, , , , -.05, -.042, -.053, -.06, -.047, -.051, -.039, -.056]; });
      await start.click();
      await toFeedback(page);
      assert.ok(await page.evaluate(() => window.tracks.every(t => t.readyState === 'ended')));
      assert.doesNotMatch(await page.innerText('#feedback-panel'), /Possible metronome bleed/);
      assert.match(await page.innerText('.rhythm-grade'), /Rhythm accuracy/);
      assert.equal(await page.locator('.timing-timeline').count(), 2);
      for (const { id, viewport } of viewportProfiles) {
        await page.setViewportSize(viewport);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id);
        await reviewScreenshot(page, { path: `${out}/feedback-${engine.name()}-${id}.png`, fullPage: true });
      }
      await control('Perform').click();
      await page.locator('.timing-evidence summary').click();
      const saved = page.waitForEvent('download');
      await control('Download mic evidence').click();
      const evidence = JSON.parse(await readFile(await (await saved).path(), 'utf8'));
      assert.equal(evidence.detected.length, 8);
      // The 80 ms the clicks needed comes off the claps, which were about 50 ms ahead of them.
      assert.ok(Math.abs(evidence.clicks.delay - .08) < .004);
      assert.ok(evidence.raw.ms.min > -70 && evidence.raw.ms.max < -30);
      assert.match(await page.locator('.treat-assessment').first().textContent(), /Mic: heard \d+ of 12 clicks, \d+ ms late/);
      assert.equal(evidence.raw.matched, 8);
      assert.ok(evidence.candidates.filter(x => x.click).length >= 8);
      assert.ok(!JSON.stringify(evidence).includes('samples'));
      assert.equal(evidence.clickLike, 0);
      assert.equal(evidence.assessment.matchedNotes, 8);
      assert.equal(evidence.assessment.hold, null);
      assert.equal(evidence.playStyle, 'tap');
      assert.equal(evidence.timingOffset, undefined);
      assert.ok(!JSON.stringify(evidence).includes('fixed-test-input'));
      // Clicks too quiet to notice one by one still show how late this device is.
      await page.evaluate(() => { window.clickVolume = .004; window.claps = [, , , , -.05, -.042, -.053, -.06, -.047, -.051, -.039, -.056]; });
      await control('Feedback').click();
      await control('Try again').click();
      await toFeedback(page);
      const quiet = await page.locator('.treat-assessment').first().textContent();
      assert.match(quiet, /the clicks are very quiet, (7[6-9]|8[0-4]) ms late/);
      await page.evaluate(() => { window.clickVolume = 1; });
      await control('Feedback').click();
      await control('Try again').click();
      await page.waitForFunction(() => window.tracks.length === 3);
      await control('Stop').click();
      assert.ok(await page.evaluate(() => window.tracks.every(t => t.readyState === 'ended')));
      await page.evaluate(() => { window.deny = true; });
      await start.click();
      await page.getByText(/permission denied/).waitFor();
      await page.evaluate(() => { window.deny = false; });
      await start.click();
      await page.getByText(/Mic on ·/).waitFor();
      await control('Counts').click();
      assert.ok(await page.evaluate(() => window.tracks.every(t => t.readyState === 'ended')));
      await control('Perform').click();
      await control('Tap').click();
      assert.ok(await control('Performance pad').isVisible());
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  }
} finally { await host.close(); }
