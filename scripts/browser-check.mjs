import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { runHostedModes, chromium, firefox, webkit } from './test-browsers.mjs';
import { prepareOfflineContext } from './test-host.mjs';
const engineName = process.env.TUNO_BROWSER || 'chromium';

const measurements = [];
let browser;
try {
  browser = await ({ chromium, firefox, webkit })[engineName].launch();
  await runHostedModes(async (host, url, mode) => {
    const context = await browser.newContext({ viewport: { width: 1120, height: 1000 } });
    let page = await context.newPage();
    const stopAllAudio = () => page.locator('button', { hasText: 'Stop all audio' }).evaluate((button) => button.click());
    const errors = [];
    const requests = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('request', (request) => requests.push(request.url()));
    await context.addInitScript(() => {
      const NativeAudioContext = window.AudioContext;
      window.audioContexts = [];
      window.AudioContext = class extends NativeAudioContext {
        constructor(...args) { super(...args); window.audioContexts.push(this); }
        createOscillator() { return this.lastOscillator = super.createOscillator(); }
        createGain() { const node = super.createGain(); this.lastCreatedGain = node; return node; }
      };
    });
    if (mode === 'hosted-offline') { await prepareOfflineContext(context, url); host.setAvailable(false); }
    await page.goto(url);
    // Cache preparation opens another tab. Visual pulse observations require
    // this tab to be foregrounded; hidden pages intentionally stop polling.
    await page.bringToFront();
    await page.waitForFunction(() => !document.hidden);
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.locator('.pitch-note').innerText(), '—');
    assert.equal(await page.locator('.tuner-coin-group').isVisible(), false);
    assert.equal(await page.getByRole('button', { name: 'Start listening' }).first().isEnabled(), true);
    assert.equal(await page.getByRole('button', { name: 'Stop all audio', exact: true }).isVisible(), false);
    assert.equal(await page.getByRole('button', { name: 'Wake Uno!', exact: true }).isVisible(), true);
    const accuracyTrigger = page.getByRole('button', { name: 'Tuner accuracy', exact: true });
    assert.match(await accuracyTrigger.textContent(), /BEG/);
    for (const label of ['INT', 'BEG', 'ADV']) {
      await accuracyTrigger.click();
      await page.getByRole('menuitemradio', { name: label, exact: true }).click();
      assert.match(await accuracyTrigger.textContent(), new RegExp(label));
    }
    if (mode === 'hosted') {
      await page.getByText('Offline ready', { exact: true }).waitFor({state:'attached'});
      host.setAvailable(false);
      await context.setOffline(true);
      await page.close();
      page = await context.newPage();
      page.on('pageerror', (error) => errors.push(error.message));
      await page.goto(url);
      await page.bringToFront();
      await page.waitForFunction(() => !document.hidden);
      await page.getByText('Offline ready', { exact: true }).waitFor({state:'attached'});
    }
    assert.equal(await page.getByRole('button', { name: 'Settings', exact: true }).count(), 0);
    const setTransposition = async name => {
      const keys = page.getByLabel('Transposition', { exact: true });
      await keys.selectOption({ index: ['Concert pitch', 'B-flat instrument', 'E-flat instrument', 'F instrument'].indexOf(name) });
    };
    const setReference = async value => {
      await page.getByRole('button', { name: /^A4 = / }).click();
      const reference = page.getByRole('slider', { name: 'A4 reference (Hz)', exact: true });
      await reference.focus();
      await reference.press('Home');
      for (let i = 432; i < value; i++) await reference.press('ArrowRight');
      await page.keyboard.press('Escape');
    };
    await setTransposition('B-flat instrument');
    await page.getByRole('button', { name: 'A4 = 440 Hz', exact: true }).click();
    await page.keyboard.press('Escape');
    assert.equal(await page.getByRole('button', { name: 'A4 = 440 Hz', exact: true }).evaluate(node => node === document.activeElement), true);

    const nav = page.getByRole('navigation', { name: 'tUno tools' });
    const selectTool = async name => {
      const tab = page.getByRole('tab', { name: ({ Tuner: 'Tune', 'Reference tone': 'Tone', Metronome: 'UnoMet' })[name], exact: true });
      await nav.getByRole('link', { name, exact: true }).click();
      if (await tab.isVisible()) await tab.click();
    };
    // Change only the bottom octave control, starting with the default B-flat.
    const quickTone = page.locator('#tool-panel-tone');
    const quickOctave = quickTone.getByRole('button', { name: 'Octave', exact: true });
    await quickTone.getByRole('button', { name: 'Play tone' }).click();
    const expectPitch = hz => page.waitForFunction(expected =>
      window.audioContexts.some(context => Math.abs(context.lastOscillator?.frequency.value - expected) < 0.1), hz);
    await expectPitch(233.08);
    for (const [octave, hz] of [[4, 466.16], [5, 932.33], [3, 233.08]]) {
      await quickOctave.click();
      await page.getByRole('menuitemradio', { name: String(octave), exact: true }).click();
      await expectPitch(hz);
    }
    await quickTone.getByRole('button', { name: 'Stop tone' }).click();
    await selectTool('Reference tone');
    await page.getByRole('button', { name: 'Select F♯3', exact: true }).click();
    const soundingKey = page.getByRole('button', { name: 'Select F♯3', exact: true });
    await page.getByRole('button', { name: 'Stop tone', exact: true }).first().waitFor();
    await soundingKey.click();
    await page.getByRole('button', { name: 'Play tone', exact: true }).first().waitFor();
    await soundingKey.click();
    await page.getByRole('button', { name: 'Stop tone', exact: true }).first().waitFor();
    await page.getByRole('button', { name: 'Select G3', exact: true }).click();
    assert.equal(await page.getByRole('button', { name: 'Stop tone', exact: true }).first().isVisible(), true);
    const selectedFrequency = await page.locator('.note-picker-trigger').innerText();
    await page.getByRole('button', { name: '+ Octave', exact: true }).click();
    assert.equal(await page.locator('.note-picker-trigger').innerText(), selectedFrequency);
    assert.match(await quickOctave.textContent(), /^3 /, 'Quick octave follows G3 while the keyboard browses octave 4');
    assert.equal(await page.getByRole('button', { name: 'Select C4', exact: true }).isVisible(), true);
    await page.getByRole('button', { name: 'Sustain on', exact: true }).click();
    assert.equal(await page.getByRole('button', { name: 'Stop tone', exact: true }).count(), 0, 'Turning sustain off immediately stops the sounding tone');
    assert.equal(await page.getByRole('button', { name: 'Sustain off', exact: true }).evaluate((node) => node === document.activeElement), true);
    await selectTool('Metronome');
    await page.getByLabel('Tempo (BPM)', { exact: true }).fill('108');
    await page.getByLabel('Tempo (BPM)', { exact: true }).press('Tab');
    await page.getByLabel('Accent', { exact: true }).selectOption('6/8');
    assert.equal(await page.locator('.beat:visible').count(), 2);
    assert.equal(await page.getByLabel('Tempo (BPM)', { exact: true }).inputValue(), '108');
    await selectTool('Reference tone');
    assert.equal(await page.locator('.note-picker-trigger').innerText(), selectedFrequency);
    assert.equal(await page.getByRole('button', { name: 'Select C4', exact: true }).isVisible(), true);
    await selectTool('Tuner');
    assert.equal(await page.locator('.pitch-note').innerText(), '—');
    assert.equal(await page.locator('.tuner-coin-group').isVisible(), false);

    await stopAllAudio();
    // Inject a browser permission rejection, then recover through the same UI.
    await page.evaluate(() => Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      configurable: true, writable: true, value: async () => { throw new DOMException('Denied', 'NotAllowedError'); },
    }));
    await page.getByRole('button', { name: 'Start listening', exact: true }).first().click();
    await page.getByText('Microphone permission denied. Allow access in your browser and try again.', { exact: true }).waitFor();
    // Permission remains pending while the shared context is interrupted.
    await page.evaluate(() => {
      navigator.mediaDevices.getUserMedia = () => new Promise(resolve => { window.resolvePermission = resolve; });
    });
    await page.getByRole('button', { name: 'Start listening', exact: true }).first().click();
    await page.waitForFunction(() => !!window.resolvePermission);
    await page.evaluate(() => window.audioContexts[0].suspend());
    await page.getByText('Audio interrupted. Start listening, play a tone, or start the metronome to resume.', { exact: true }).waitFor();
    await page.evaluate(() => {
      const destination = window.audioContexts[0].createMediaStreamDestination();
      window.lateStream = destination.stream;
      window.resolvePermission(destination.stream);
    });
    await page.waitForFunction(() => window.lateStream.getTracks().every(track => track.readyState === 'ended'));
    // Real Web Audio graph with synthetic input; this does not test permission or hardware.
    await page.evaluate(() => {
      window.scheduledClicks = [];
      const NativeWorkletNode = window.AudioWorkletNode;
      window.AudioWorkletNode = class extends NativeWorkletNode {
        constructor(...args) {
          super(...args);
          window.lastMetronomeNode = this;
          const seen = new Set();
          this.port.addEventListener('message', ({ data }) => {
            for (const pulse of data) if (!seen.has(pulse.time)) {
              seen.add(pulse.time);
              window.scheduledClicks.push(pulse);
            }
          });
          this.port.start();
        }
      };
      const ac = new AudioContext();
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      const destination = ac.createMediaStreamDestination();
      osc.frequency.value = 440;
      gain.gain.value = 0.2;
      osc.connect(gain).connect(destination);
      osc.start();
      window.testInput = { ac, gain, destination };
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { configurable: true, writable: true, value: async constraints => {
        window.inputConstraints = constraints;
        await ac.resume(); window.inputStarted = performance.now(); return destination.stream;
      } });
    });
    await page.getByRole('button', { name: 'Start listening', exact: true }).first().click();
    await page.waitForFunction(() => document.querySelector('.pitch-note').textContent === 'B4');
    const settlingMs = await page.evaluate(() => performance.now() - window.inputStarted);
    assert.deepEqual(await page.evaluate(() => window.inputConstraints), { audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false });
    assert.ok(settlingMs <= 500, `${mode}: settling ${settlingMs} ms`);
    await setReference(442);
    await page.waitForFunction(() => document.querySelector('.pitch-detail').textContent === '−8 cents · in tune');
    assert.equal(await page.locator('.pitch-note').innerText(), 'B4', 'Calibration and written transposition apply to live input in both formats');
    await setReference(440);
    await selectTool('Reference tone');
    if (await page.getByRole('button', { name: 'Sustain off', exact: true }).isVisible()) await page.getByRole('button', { name: 'Sustain off', exact: true }).click();
    await page.getByRole('button', { name: 'Play tone', exact: true }).first().click();
    await page.getByRole('button', { name: 'Stop tone', exact: true }).first().waitFor();
    await selectTool('Tuner');
    assert.equal(await page.locator('.pitch-note').innerText(), 'B4');
    await selectTool('Metronome');
    await page.getByLabel('Tempo (BPM)', { exact: true }).fill('120');
    await page.waitForTimeout(200);
    assert.equal(await page.getByLabel('Tempo (BPM)', { exact: true }).inputValue(), '120', 'Live pitch updates must not overwrite an edit');
    await page.getByLabel('Tempo (BPM)', { exact: true }).press('Tab');
    await page.getByLabel('Subdivision', { exact: true }).selectOption('3');
    await page.getByRole('button', { name: 'Start metronome', exact: true }).first().click();
    for (const focus of ['Tuner', 'Reference tone', 'Metronome', 'Tuner', 'Metronome']) {
      await selectTool(focus);
      await page.evaluate(() => { const until = performance.now() + 20; while (performance.now() < until) { /* Controlled foreground load. */ } });
    }
    try { await page.waitForFunction(() => window.scheduledClicks.length >= 13); }
    catch (error) {
      const state = await page.evaluate(() => ({ hidden: document.hidden, visibility: document.visibilityState,
        clicks: window.scheduledClicks.length, nodeCreated: Boolean(window.lastMetronomeNode),
        contexts: window.audioContexts.map(ac => ({state: ac.state, time: ac.currentTime})),
        errors: [...document.querySelectorAll('[role="alert"]')].map(node => node.textContent) }));
      throw new Error(`${mode}: metronome pulse history unavailable: ${JSON.stringify(state)}`, {cause:error});
    }
    const clicks = await page.evaluate(() => window.scheduledClicks);
    for (let i = 1; i < clicks.length; i++) assert.ok(Math.abs(clicks[i].time - clicks[i - 1].time - 1 / 6) < 0.00001);
    assert.deepEqual(clicks.slice(0, 7).map((click) => [click.accented, click.part]), [[true, 0], [false, 1], [false, 2], [false, 0], [false, 1], [false, 2], [true, 0]]);
    await page.waitForFunction(() => document.querySelector('.beat[aria-current="true"]'));
    // Change focus and settings while input analysis and clicks continue.
    await selectTool('Tuner');
    assert.equal(await page.getByRole('button', { name: 'Stop metronome', exact: true }).isVisible(), true);
    await page.evaluate(() => { window.silenceStarted = performance.now(); window.testInput.gain.gain.value = 0; });
    await page.waitForFunction(() => !document.querySelector('.pitch-cents').textContent, { }, { timeout: 500 });
    const silenceClearMs = await page.evaluate(() => performance.now() - window.silenceStarted);
    assert.ok(silenceClearMs <= 500);
    const stopAll = page.getByRole('button', { name: 'Stop all audio', exact: true });
    assert.equal(await stopAll.isVisible(), true);
    await stopAll.click();
    assert.equal(await stopAll.isVisible(), false);
    assert.equal(await page.evaluate(() => window.testInput.destination.stream.getTracks().every((track) => track.readyState === 'ended')), true);
    await page.evaluate(() => {
      const input = window.testInput;
      input.destination = input.ac.createMediaStreamDestination();
      input.gain.connect(input.destination);
      input.gain.gain.value = 0.2;
      navigator.mediaDevices.getUserMedia = async () => input.destination.stream;
    });
    await selectTool('Reference tone');
    await page.getByRole('button', { name: 'Activate Mic', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('.mini-note').textContent === 'B4');
    assert.equal(await stopAll.isVisible(), true);
    await selectTool('Tuner');
    assert.equal(await page.locator('.pitch-note').innerText(), 'B4');
    await page.evaluate(() => window.testInput.destination.stream.getAudioTracks()[0].dispatchEvent(new Event('ended')));
    await page.getByText('Microphone disconnected. Reconnect it and start listening again.', { exact: true }).waitFor();
    // The words change at once. The picture follows on the next animation frame.
    await page.locator('.tuner-coin-group').waitFor({ state: 'hidden', timeout: 2000 });
    await stopAllAudio();
    // Keep the synthetic input source alive for the visibility fixture below.
    const stoppedClicks = await page.evaluate(() => window.scheduledClicks.length);
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => window.scheduledClicks.length), stoppedClicks);
    assert.equal(await page.locator('#current-beat').textContent(), 'Stopped');
    await page.getByRole('button', { name: 'Start metronome', exact: true }).click();
    await page.getByRole('button', { name: 'Stop metronome', exact: true }).waitFor();
    await page.evaluate(() => { const until = performance.now() + 500; while (performance.now() < until) { /* Deliberate main-thread stall. */ } });
    assert.equal(await page.getByRole('button', { name: 'Stop metronome', exact: true }).count(), 1, 'UI stalls do not stop the audio thread');
    await page.waitForFunction(() => document.querySelector('.beat[aria-current="true"]'));
    await stopAllAudio();
    measurements.push({ mode, settlingMs, silenceClearMs, clicks: clicks.length, engine: 'AudioWorklet' });
    console.log(`${mode}: settling ${settlingMs.toFixed(0)} ms, silence clearing ${silenceClearMs.toFixed(0)} ms; ${clicks.length} audio-thread pulses at 1/6-second spacing during pitch analysis, tone playback and UI activity; playback survives a 500 ms UI stall.`);

    // Sustained tones and audio-thread beats both continue while microphone capture pauses.
    await page.getByRole('button', { name: 'Start metronome', exact: true }).click();
    await page.getByRole('button', { name: 'Stop metronome', exact: true }).waitFor();
    await page.waitForFunction(() => document.querySelector('.beat[aria-current="true"]'));
    await page.getByRole('button', { name: 'Play tone', exact: true }).click();
    await page.getByRole('button', { name: 'Stop tone', exact: true }).waitFor();
    // Probe the reference voice after its volume gain, without feeding it back to output.
    await page.evaluate(() => {
      const ac = window.audioContexts[0];
      window.backgroundToneAnalyser = ac.createAnalyser();
      ac.lastCreatedGain.connect(window.backgroundToneAnalyser);
    });
    await page.evaluate(() => {
      const input = window.testInput;
      input.destination = input.ac.createMediaStreamDestination(); input.gain.connect(input.destination);
      navigator.mediaDevices.getUserMedia = async () => input.destination.stream;
    });
    await page.getByRole('button', { name: 'Start listening', exact: true }).first().click();
    await page.waitForFunction(() => document.querySelector('.pitch-note').textContent === 'B4');
    const beforeHidden = await page.evaluate(() => window.scheduledClicks.at(-1));
    // Synthetic visibility fixture; physical tab/app switching remains device acceptance.
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.getByText('Microphone paused while tUno was hidden. Start listening to resume.', { exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Stop tone', exact: true }).count(), 1);
    assert.equal(await page.evaluate(() => window.testInput.destination.stream.getTracks().every(track => track.readyState === 'ended')), true);
    assert.equal(await page.getByRole('button', { name: 'Stop metronome', exact: true }).count(), 1);
    const hiddenMessages = await page.evaluate(() => window.scheduledClicks.length);
    await page.waitForTimeout(1200);
    const tonePeak = await page.evaluate(() => {
      const samples = new Float32Array(window.backgroundToneAnalyser.fftSize);
      window.backgroundToneAnalyser.getFloatTimeDomainData(samples);
      return Math.max(...samples.map(Math.abs));
    });
    assert.ok(tonePeak > 0.02, 'the sustained reference tone remains audible after visibility loss');
    assert.equal(await page.evaluate(() => window.scheduledClicks.length), hiddenMessages, 'hidden visuals do not poll the audio thread');
    await page.evaluate(() => {
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForFunction(time => window.scheduledClicks.at(-1).time > time + 1, beforeHidden.time);
    // Read a current snapshot after return, never restart or replay old clicks.
    const restored = await page.evaluate(() => new Promise(resolve => {
      const node = window.lastMetronomeNode;
      node.port.addEventListener('message', event => resolve(event.data), { once: true });
      node.port.postMessage({ type: 'position' });
    }));
    const hiddenPulses = restored.filter(pulse => pulse.time >= beforeHidden.time);
    assert.ok(hiddenPulses.length >= 7);
    for (let i = 1; i < hiddenPulses.length; i++) assert.ok(Math.abs(hiddenPulses[i].time - hiddenPulses[i - 1].time - 1 / 6) < 0.00001);
    assert.equal(await page.getByRole('button', { name: 'Stop metronome', exact: true }).count(), 1);
    await page.waitForFunction(() => document.querySelector('.beat[aria-current="true"]'));
    assert.equal(await page.getByRole('button', { name: 'Stop tone', exact: true }).count(), 1, 'returning does not replace or stop the sustained tone');
    await stopAllAudio();
    await page.waitForTimeout(80);
    assert.equal(await page.evaluate(() => {
      const data = new Float32Array(window.backgroundToneAnalyser.fftSize);
      window.backgroundToneAnalyser.getFloatTimeDomainData(data);
      return Math.max(...data.map(Math.abs));
    }), 0, 'Stop all silences the background reference voice');
    await page.evaluate(() => { window.backgroundToneAnalyser.disconnect(); });

    await page.evaluate(() => window.testInput.ac.close());

    // Lost keyup on focus/visibility loss must release a held note and allow a fresh press.
    await selectTool('Reference tone');
    await page.getByRole('button', { name: 'Sustain on', exact: true }).click();
    const pianoKey = page.locator('.piano-key:visible').first();
    for (const loss of ['blur', 'visibility']) {
      await pianoKey.dispatchEvent('keydown', { key: 'Enter', code: 'Enter' });
      await page.getByRole('button', { name: 'Stop tone', exact: true }).first().waitFor();
      await page.evaluate(loss => {
        if (loss === 'blur') window.dispatchEvent(new Event('blur'));
        else {
          Object.defineProperty(document, 'hidden', { configurable: true, value: true });
          document.dispatchEvent(new Event('visibilitychange'));
        }
      }, loss);
      assert.equal(await page.getByRole('button', { name: 'Stop tone', exact: true }).count(), 0, 'held notes release even without keyup');
      if (loss === 'visibility') await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
      await pianoKey.dispatchEvent('keydown', { key: 'Enter', code: 'Enter' });
      await page.getByRole('button', { name: 'Stop tone', exact: true }).first().waitFor();
      await pianoKey.dispatchEvent('keyup', { key: 'Enter', code: 'Enter' });
      assert.equal(await page.getByRole('button', { name: 'Stop tone', exact: true }).count(), 0);
    }
    // Unsustained Play-button tones still stop after their normal duration while hidden.
    await page.getByRole('button', { name: 'Play tone', exact: true }).first().click();
    await page.getByRole('button', { name: 'Stop tone', exact: true }).first().waitFor();
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
    assert.ok(await page.getByRole('button', { name: 'Stop tone', exact: true }).count() > 0);
    await page.waitForFunction(() => !document.querySelector('[aria-label="Stop tone"]') && document.querySelector('.tone-controls button').textContent === 'Play tone');
    await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
    await page.getByRole('button', { name: 'Sustain off', exact: true }).click();

    // Fonts and exact Figma vectors must decode inside both distributions.
    const assets = await page.evaluate(async () => {
      await document.fonts.ready;
      // Sharing creates its QR source only when the dialog opens. The hidden,
      // source-less placeholder is not an asset; all other images must decode.
      const images = [...document.images].filter(image => !(image.matches('.activity-share-qr') && image.hidden && !image.hasAttribute('src')));
      await Promise.all(images.map((image) => image.decode()));
      return {
        fonts: [...document.fonts].map((font) => [font.family, font.status]),
        images: images.every((image) => image.naturalWidth > 0 && image.src.startsWith('data:')),
      };
    });
    assert.equal(assets.images, true);
    assert.ok(assets.fonts.some(([name, status]) => name === 'Nunito' && status === 'loaded'));
    assert.ok(assets.fonts.some(([name, status]) => name === 'Nunito Sans' && status === 'loaded'));

    for (const width of [1120, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      for (const focus of ['Tuner', 'Reference tone', 'Metronome']) {
        await selectTool(focus);
        if (focus === 'Reference tone' || focus === 'Metronome') {
          const sound = page.getByLabel(focus === 'Reference tone' ? 'Tone sound' : 'Click sound', { exact: true });
          for (const value of focus === 'Reference tone' ? ['sine', 'triangle', 'rich', 'sweet', 'clear'] : ['click', 'wood', 'beep', 'drum']) {
            await sound.selectOption(value);
            assert.equal(await sound.inputValue(), value);
          }
        }
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${mode}: ${focus} overflow at ${width}px`);
      }
    }
    // Mobile pickers share the sounding note, retain focus, and leave tools accessible.
    await page.setViewportSize({ width: 390, height: 844 });
    await selectTool('Reference tone');
    const tone = page.locator('#view-tone');
    const noteTrigger = tone.locator('.note-picker-trigger');
    const selectedBeforeBrowsing = await noteTrigger.textContent();
    await tone.getByRole('button', { name: 'Browse octave', exact: true }).click();
    await page.getByRole('menuitemradio', { name: '5', exact: true }).click();
    assert.equal(await noteTrigger.textContent(), selectedBeforeBrowsing, 'Browsing must preserve the selected tone');
    assert.equal(await tone.getByRole('button', { name: 'Browse octave', exact: true }).evaluate(node => node === document.activeElement), true);
    await noteTrigger.click();
    await page.getByRole('menuitemradio', { name: 'A5', exact: true }).click();
    assert.match(await noteTrigger.textContent(), /A5/);
    await page.locator('.tool-card').nth(1).getByRole('button', { name: 'Stop tone', exact: true }).waitFor();
    await tone.getByRole('button', { name: 'Browse octave', exact: true }).click();
    await page.getByRole('menuitemradio', { name: '4', exact: true }).click();
    assert.match(await noteTrigger.textContent(), /A5/);
    await noteTrigger.click();
    await page.keyboard.press('Escape');
    assert.equal(await noteTrigger.evaluate(node => node === document.activeElement), true);
    await tone.locator('.tone-controls').getByRole('button', { name: 'Volume 40%', exact: true }).click();
    const toneVolume = page.getByLabel('Tone volume', { exact: true });
    await toneVolume.fill('63');
    await page.keyboard.press('Escape');
    assert.equal(await tone.locator('.tone-controls').getByRole('button', { name: 'Volume 63%', exact: true }).isVisible(), true);
    await selectTool('Metronome');
    await page.getByLabel('Accent', { exact: true }).selectOption('free');
    assert.equal(await page.locator('.beat-grid').isVisible(), false);
    await page.getByLabel('Accent', { exact: true }).selectOption('4/4');
    assert.equal(await page.locator('.beat:visible').count(), 4);
    const showBeats = page.getByRole('button', { name: 'Show beats', exact: true });
    await showBeats.click();
    assert.equal(await page.locator('.beat-grid').isVisible(), false);
    // Hiding the buddy leaves the beats alone, and a steady pulse has no beats to show.
    await page.locator('#view-metronome .buddy-toggle').click();
    assert.deepEqual([await page.locator('.pulse-friend').isVisible(), await showBeats.getAttribute('aria-pressed')], [false, 'false']);
    await page.locator('#view-metronome .buddy-toggle').click();
    assert.equal(await page.locator('.pulse-friend').isVisible(), true);
    await page.getByLabel('Accent', { exact: true }).selectOption('free');
    assert.equal(await showBeats.isVisible(), false);
    await page.getByLabel('Accent', { exact: true }).selectOption('4/4');
    assert.deepEqual([await page.locator('.beat:visible').count(), await showBeats.getAttribute('aria-pressed')], [4, 'true'], 'choosing an accent shows its beats');
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      for (const focus of ['Tuner', 'Reference tone', 'Metronome']) {
        await selectTool(focus);
        const bounds = await page.locator('.practice-view:visible').boundingBox();
        // The Tuner's stage is taller, and still leaves the quick tools on screen.
        if (focus === 'Tuner') {
          const strip = await page.locator('.tool-strip').boundingBox();
          assert.ok(strip.y + strip.height <= 844, `${mode}: the Tuner leaves room for the quick tools at ${width}px`);
        } else assert.ok(bounds.height <= 485, `${mode}: ${focus} mobile practice view must fit the design at ${width}px`);
        const navigation = await page.locator('.practice-navigation').boundingBox();
        assert.ok(navigation.height <= 64, `${mode}: integrated navigation must stay compact at ${width}px`);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        if (focus === 'Metronome') {
          const volumeBox = await page.locator('#view-metronome .beat-volume > .ui-control').boundingBox();
          assert.ok(volumeBox && volumeBox.height >= 44, `${mode}: mobile beat volume button must keep a 44px touch target at ${width}px`);
        }
      }
      await selectTool('Reference tone');
      for (const trigger of [tone.locator('.note-picker-trigger'), tone.getByRole('button', { name: 'Browse octave', exact: true })]) {
        await trigger.click();
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        assert.equal(await page.locator('.tool-strip').getByRole('button', { name: 'Stop tone', exact: true }).isVisible(), true);
        await page.keyboard.press('Escape');
      }
    }
    await page.locator('.tool-strip').getByRole('button', { name: 'Stop tone', exact: true }).click();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), true);
    await selectTool('Tuner');
    // Mobile idle tuner shows "Ready when you are." whether or not Uno is visible.
    assert.equal(await page.locator('#view-tuner .pitch-feedback').innerText(), 'Ready when you are.');
    await page.getByRole('button', { name: 'Show Uno', exact: true }).click();
    assert.equal(await page.locator('.tuner-friend').isVisible(), false);
    assert.equal(await page.locator('#view-tuner .pitch-feedback').isVisible(), true);
    assert.equal(await page.locator('.tuner-rim').isVisible(), true);
    assert.equal(await page.getByRole('button', { name: 'Wake Uno!', exact: true }).isVisible(), false);
    // Mobile direct /tone/ load must reveal the default selected key (B♭3) inside the keyboard viewport.
    await page.evaluate(() => localStorage.clear());
    const directTone = await context.newPage();
    await directTone.setViewportSize({ width: 390, height: 844 });
    await directTone.goto(new URL('/tone/', url).href);
    await directTone.locator('#view-tone .piano-key[aria-pressed="true"]').waitFor();
    await directTone.waitForFunction(() => {
      const scroller = document.querySelector('#view-tone .piano-scroll');
      const active = document.querySelector('#view-tone .piano-key[aria-pressed="true"]');
      if (!scroller || !active) return false;
      const sr = scroller.getBoundingClientRect();
      const kr = active.getBoundingClientRect();
      return scroller.scrollLeft > 0 && kr.left >= sr.left && kr.right <= sr.right;
    });
    await directTone.close();
    assert.deepEqual(errors, []);

    if (process.env.TUNO_SCREENSHOT_DIR && mode === 'hosted') {
      const directory = process.env.TUNO_SCREENSHOT_DIR;
      await mkdir(directory, { recursive: true });
      await page.getByRole('button', { name: 'Show Uno', exact: true }).click();
      await setTransposition('Concert pitch');
      for (const width of [1120, 390]) {
        await page.setViewportSize({ width, height: 900 });
        for (const focus of ['Tuner', 'Reference tone', 'Metronome']) {
          await selectTool(focus);
          await reviewScreenshot(page, { path: join(directory, `${focus.replaceAll(' ', '-')}-${width}.png`), fullPage: true });
        }
      }
    }
    console.log(`${mode}: shared state, controls, font/image decoding, responsive layouts, and keyboard checks passed in ${engineName} ${browser.version()}.`);
    await context.close();
  });
  measurements.sort((a, b) => a.mode.localeCompare(b.mode));
  const release = JSON.parse(await readFile(new URL('../dist/release.json', import.meta.url), 'utf8'));
  await mkdir(new URL('../dist/validation/', import.meta.url), { recursive: true });
  await writeFile(new URL(`../dist/validation/${engineName}-integrated.json`, import.meta.url), JSON.stringify({ build: release.build, revision: release.revision, dirty: release.dirty, browser: `${engineName} ${browser.version()}`, measuredAt: new Date().toISOString(), route: 'Synthetic microphone and virtual audio output', measurements }, null, 2));
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {
  await browser?.close();
}
