import { reachDeadline } from './notes-setup-helpers.mjs';
import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import { names as brand } from './built-brand.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { C_MAJOR } from '../src/apps/tunotes/domain/notation.ts';
import { emptySnapshot, STORAGE_KEY } from '../src/apps/tunotes/persistence/store.ts';
import { viewportProfiles } from './viewport-profiles.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({chromium, firefox})[engine].launch();
const host = await hostBuild();
const out = 'dist/validation/note-memory-' + engine;
await mkdir(out, {recursive: true});
try {
  const saved = emptySnapshot();
  const source = {id:'two-octaves',name:'Two octaves',range:['C4','C6'],clef:'treble',
    content:'lines-and-spaces',key:C_MAJOR,accidentals:'both',exactRange:true};
  saved.customPresets.push(source);
  saved.configuration.presetId = source.id;
  const restored = await browser.newPage();
  await restored.addInitScript(([key,snapshot]) => localStorage.setItem(key, JSON.stringify(snapshot)), [STORAGE_KEY,saved]);
  await restored.goto(new URL('/notes/?game=memory', host.url).href);
  const pool = restored.locator('.memory-pool');
  await pool.locator('summary').click();
  assert.match(await pool.innerText(), /35 of 35/);
  await restored.getByRole('button', {name:/Input method:/}).click();
  const options = restored.getByRole('dialog', {name:'Answer with'});
  await options.locator('[data-input-tile="mic"]').click();
  assert.match(await pool.innerText(), /43 of 43/);
  assert.ok(await pool.getByRole('button', {name:'F flat 4', exact:true}).isVisible());
  await options.locator('[data-input-tile="instrument"]').click();
  await options.locator('[data-instrument="trumpet-bb"]').click();
  assert.match(await pool.innerText(), /43 of 43/);
  assert.ok(await pool.getByRole('button', {name:'F flat 4', exact:true}).isVisible());
  await options.locator('[data-input-tile="names"]').click();
  assert.match(await pool.innerText(), /35 of 35/);
  assert.ok(await pool.getByRole('button', {name:'F flat 4', exact:true}).isHidden());
  await restored.close();
  const page = await browser.newPage({viewport: viewportProfiles[0].viewport});
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.clock.install();
  await page.goto(new URL('/arcade/', host.url).href);
  await page.getByRole('link', {name:'Play ' + brand.memory}).click();
  await page.getByRole('button', {name:'Start game', exact:true}).waitFor();
  const capture = async (profile, screen) => {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), profile.id + ' ' + screen);
    await reviewScreenshot(page, {path: out + '/' + profile.id + '-' + screen + '.png'});
  };
  await holdClock(page);
  for (const profile of viewportProfiles) {
    await page.setViewportSize(profile.viewport);
    await capture(profile, 'setup');
    await page.getByRole('button', {name:'Choose notes', exact:true}).click();
    await page.clock.runFor(50); // The shared picker positions itself on the next frame.
    const dialog = await page.locator('dialog[open]').boundingBox();
    assert.ok(dialog && dialog.x >= -1 && dialog.y >= -1 &&
      dialog.x + dialog.width <= profile.viewport.width + 1 &&
      dialog.y + dialog.height <= profile.viewport.height + 1, profile.id + ' picker bounds');
    await capture(profile, 'picker');
    await page.keyboard.press('Escape');
    await page.getByRole('button', {name:'Start game', exact:true}).click();
    const board = page.locator('.memory-view');
    await page.locator('.memory-view[data-phase="watch"] .memory-staff .notehead').waitFor();
    const letter = await page.locator('.memory-staff .notehead').evaluate(head => {
      const y = Number(head.getAttribute('transform').match(/translate\(\S+ (\S+)\)/)[1]);
      return 'CDEFGAB'[(30 + Math.round((140-y)/10)) % 7];
    });
    await page.keyboard.press(letter);
    await capture(profile, 'watch');
    await reachDeadline(page, 1550);
    assert.equal(await board.getAttribute('data-phase'), 'response');
    assert.equal(await page.locator('.memory-staff .notehead').count(), 0);
    await capture(profile, 'response');
    await page.keyboard.press(letter);
    await page.clock.runFor(100);
    assert.equal(await board.getAttribute('data-phase'), 'complete');
    // A late frame must never swallow a cue. Cross each boundary in turn,
    // keeping the same total time. The six-round performance below runs every frame.
    for (const [ms, phase] of [[950, 'watch'], [900, 'gap'], [350, 'watch'], [1350, 'response']]) {
      await reachDeadline(page, ms);
      assert.equal(await board.getAttribute('data-phase'), phase, profile.id);
    }
    await page.keyboard.press(letter);
    await page.clock.runFor(100);
    assert.match(await page.locator('.memory-feedback').textContent(), /1 \/ 2/);
    assert.equal(await page.locator('.memory-staff .queue-note').count(), 1);
    await capture(profile, 'partial-response');
    await reachDeadline(page, 5050);
    assert.match(await page.locator('.memory-result').textContent(), /Score 1.*Time ran out/);
    await capture(profile, 'result');
    await page.getByRole('button', {name:'Play again'}).click();
    await page.locator('.memory-view[data-phase="watch"] .memory-staff .notehead').waitFor();
    assert.equal(await page.locator('.memory-heading strong').textContent(), 'Sequence · 1');
    await page.locator('.memory-play').getByRole('button', {name:'Return to setup'}).click();
    await page.locator('dialog[open]').getByRole('button', {name:'Return to setup', exact:true}).click();
    // The game ended. Check for stale callbacks after the response deadline.
    await reachDeadline(page, 6000);
    assert.ok(await page.locator('.memory-setup').isVisible());
  }
  await page.clock.resume();
  // Six rounds in a fresh profile. Draw ABDFGG and roll across the controls
  // without releasing earlier keys or lifting earlier fingers.
  const burst = await browser.newPage({ hasTouch: true });
  burst.setDefaultTimeout(15000);
  burst.on('pageerror', error => errors.push(error.message));
  await burst.clock.install();
  await burst.addInitScript(() => {
    window.tones = [];
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function(...args) {
      window.tones.push(this.frequency.value);
      return start.apply(this, args);
    };
  });
  await burst.goto(new URL('/notes/?game=memory', host.url).href);
  await burst.getByRole('button', {name:'Start game',exact:true}).waitFor();
  await holdClock(burst);
  const pitches = await burst.locator('.memory-pool button').allTextContents();
  const pattern = ['A4','B4','D5','F5','G4','G4'];
  const samples = pattern.map(pitch => {
    const index = pitches.indexOf(pitch);
    assert.ok(index >= 0);
    return (index + 0.5) / pitches.length;
  });
  await burst.evaluate(first => { window.nextDraw = first; Math.random = () => window.nextDraw; }, samples[0]);
  await burst.getByRole('button', {name:'Start game', exact:true}).click();
  await burst.locator('.memory-view[data-phase="watch"] .memory-staff .notehead').waitFor();
  const touch = engine === 'chromium' ? await burst.context().newCDPSession(burst) : undefined;
  for (let n = 1; n <= pattern.length; n++) {
    const notes = pattern.slice(0,n).map(pitch => pitch[0].toLowerCase());
    const playback = n <= 5 ? 800*n + 250*(n-1) : 650*n + 200*(n-1);
    await burst.clock.runFor((n === 1 ? 0 : 850) + playback + 220);
    assert.equal(await burst.locator('.memory-view').getAttribute('data-phase'), 'response');
    if (n < pattern.length) await burst.evaluate(value => { window.nextDraw = value; }, samples[n]);
    const heard = await burst.evaluate(n => window.tones.slice(-n), n);
    const tonesBefore = await burst.evaluate(() => window.tones.length);
    if (n < 6) {
      for (const key of notes) {
        await burst.keyboard.down(key);
        await burst.keyboard.down(key); // OS key repeat must not submit twice.
      }
      for (const key of notes.reverse()) await burst.keyboard.up(key);
      assert.match(await burst.locator('.memory-feedback').textContent(), new RegExp((n-1) + ' / ' + n));
      await burst.clock.runFor(100); // Only the last natural needs to settle.
    } else if (touch) {
      const points = [];
      for (const [index, key] of notes.entries()) {
        const box = await burst.getByRole('button', {name:key.toUpperCase(),exact:true}).first().boundingBox();
        points.push({id:index+1, x:box.x+box.width/2, y:box.y+box.height/2});
        await touch.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:points});
      }
      await touch.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]});
    } else {
      await burst.evaluate(keys => {
        const buttons = keys.map(key => document.querySelector('.memory-play .answer-natural[data-letter="' + key.toUpperCase() + '"]'));
        const event = (type, i) => new PointerEvent(type, {bubbles:true, pointerId:i+1, pointerType:'touch', isPrimary:i===0});
        buttons.forEach((button,i) => button.dispatchEvent(event('pointerdown',i)));
        buttons.forEach((button,i) => button.dispatchEvent(event('pointerup',i)));
      }, notes);
    }
    assert.equal(await burst.locator('.memory-view').getAttribute('data-phase'), 'complete', 'burst of ' + n);
    assert.deepEqual(await burst.evaluate(index => window.tones.slice(index), tonesBefore), heard);
    assert.deepEqual(await burst.locator('.memory-staff .queue-note').evaluateAll(notes => notes.map(note => note.dataset.pitch)), pattern.slice(0, n));
  }
  await burst.locator('.memory-play').getByRole('button', {name:'Return to setup'}).click();
  await burst.locator('dialog[open]').getByRole('button', {name:'Return to setup', exact:true}).click();
  await checkKeyboardAccidentals(burst);
  await burst.close();
  // Exercise an arbitrary subset and keep its record separate from the full range.
  await page.locator('.memory-pool summary').click();
  for (const choice of await page.locator('.memory-pool button').all()) {
    if (await choice.textContent() !== 'E4') await choice.click();
  }
  await page.getByRole('button', {name:'Start game', exact:true}).click();
  await page.locator('.memory-view[data-phase="watch"] .memory-staff .notehead').waitFor();
  await page.clock.runFor(1600);
  await page.keyboard.press('D');
  await page.clock.runFor(100);
  assert.equal(await page.locator('.memory-view').getAttribute('data-phase'), 'response');
  await reachDeadline(page, 5100);
  assert.match(await page.locator('.memory-result').textContent(), /Score 0.*Personal best · 0.*Time ran out.*Expected E4/);
  await page.locator('.memory-result').getByRole('button', {name:'Back to setup'}).click();
  await page.getByText('Offline ready', {exact:true}).waitFor({state:'attached'});
  await page.context().setOffline(true);
  await page.reload();
  await page.locator('.memory-pool summary').waitFor();
  assert.match(await page.locator('.memory-pool summary').textContent(), /1 of/);
  await holdClock(page);

  const openInput = async () => page.locator('.start-split-toggle').click();
  const finishInput = async () => page.getByRole('button', {name:'Close input options'}).click();
  await openInput();
  await page.locator('[data-input-tile="instrument"]').click();
  await page.locator('.input-inst-option[data-instrument="piano"]').click();
  await finishInput();
  await page.getByRole('button', {name:/Start game/}).click();
  await page.locator('.memory-view[data-phase="watch"] .memory-staff .notehead').waitFor();
  await page.clock.runFor(1600);
  const pianoE = page.getByRole('button', {name:'Answer E 4', exact:true});
  assert.ok(await page.getByRole('button', { name:'Answer F 4', exact:true }).isDisabled());
  await pianoE.click();
  assert.equal(await page.locator('.memory-view').getAttribute('data-phase'), 'complete');
  await page.clock.runFor(2850);
  const keyBox = await pianoE.boundingBox();
  await page.mouse.move(keyBox.x + keyBox.width / 2, keyBox.y + keyBox.height * .85);
  await page.mouse.down();
  assert.match(await page.locator('.memory-feedback').textContent(), /1 \/ 2/, 'piano scores on press');
  await page.mouse.up();
  await pianoE.dispatchEvent('click', {detail:1});
  assert.equal(await page.locator('.memory-view').getAttribute('data-phase'), 'response', 'follow-up pointer clicks do not resubmit');
  await pianoE.click();
  assert.equal(await page.locator('.memory-view').getAttribute('data-phase'), 'complete');
  await page.locator('.memory-play').getByRole('button', {name:'Return to setup'}).click();
  await page.locator('dialog[open]').getByRole('button', {name:'Return to setup', exact:true}).click();
  await openInput();
  await page.locator('.input-inst-option[data-instrument="trumpet-bb"]').click();
  await finishInput();
  await page.getByRole('button', {name:/Start game/}).click();
  await page.getByText(/Choose two notes with no fingering in common/).waitFor();
  await page.locator('.memory-pool summary').click();
  await page.locator('.memory-pool button').filter({hasText:/^G4$/}).click();
  await page.evaluate(() => { Math.random = () => 0; });
  await page.getByRole('button', {name:/Start game/}).click();
  const handStep = page.getByRole('dialog',{name:'Rest your hand',exact:true});
  await handStep.waitFor();
  await reachDeadline(page, 5000);
  assert.equal(await page.locator('.memory-view').getAttribute('data-phase'),'setup');
  await handStep.getByRole('button',{name:'Play',exact:true}).click();
  await page.locator('.memory-view[data-phase="watch"] .memory-staff .notehead').waitFor();
  await page.clock.runFor(1600);
  for (const order of ['jl', 'lj']) {
    for (const key of 'jl') {
      await page.keyboard.down(key);
      await page.clock.runFor(15);
    }
    for (const key of order) {
      await page.keyboard.up(key);
      await page.clock.runFor(15);
    }
    assert.equal(await page.locator('.memory-view').getAttribute('data-phase'), 'over', 'wrong valves released ' + order);
    assert.match(await page.locator('.memory-result').textContent(), /fingering 1 \+ 3.*Expected E4/);
    await page.getByRole('button', {name:'Play again'}).click();
    await page.locator('.memory-view[data-phase="watch"] .memory-staff .notehead').waitFor();
    assert.equal(await handStep.count(),0,'the hand step comes once');
    await page.clock.runFor(1600);
  }
  await page.keyboard.down('j');
  await page.clock.runFor(45);
  await page.keyboard.up('j');
  await page.clock.runFor(150);
  assert.equal(await page.locator('.memory-view').getAttribute('data-phase'), 'response', 'lifting a partial E4 leaves time to retry');
  await page.keyboard.down('j'); await page.keyboard.down('k'); // Written E4 uses valves 1 and 2.
  assert.equal(await page.locator('.memory-view').getAttribute('data-phase'), 'complete', 'matching valves score on keydown');
  await page.keyboard.up('k'); await page.keyboard.up('j');
  assert.equal(await page.locator('.memory-view').getAttribute('data-phase'), 'complete');
  await page.locator('.memory-play').getByRole('button', {name:'Return to setup'}).click();
  await page.locator('dialog[open]').getByRole('button', {name:'Return to setup', exact:true}).click();

  // Feed controlled audio frames through the real detector and hold policy.
  await page.evaluate(() => {
    window.signalHz = 0;
    window.roomNoise = 0;
    window.strongThird = false;
    window.captures = [];
    navigator.mediaDevices.getUserMedia = async () => {
      const stream = new AudioContext().createMediaStreamDestination().stream;
      window.captures.push(stream);
      return stream;
    };
    AnalyserNode.prototype.getFloatTimeDomainData = function(buffer) {
      let seed = 1337;
      const fundamental = window.strongThird ? (Math.floor(performance.now() / 75) % 2 ? .06 : .16) : 1;
      for (let i = 0; i < buffer.length; i++) {
        seed = (seed * 16807) % 2147483647;
        const noise = window.roomNoise ? window.roomNoise * (2 * seed / 2147483647 - 1) : 0;
        const phase = 2 * Math.PI * window.signalHz * i / this.context.sampleRate;
        buffer[i] = noise + .2 * (fundamental * Math.sin(phase) + (window.strongThird ? Math.sin(3 * phase) : 0));
      }
    };
  });
  await openInput();
  await page.locator('[data-input-tile="mic"]').click();
  await page.getByRole('button', {name:'Close input options'}).click();
  await page.evaluate(() => { window.signalHz = 329.6276; }); // E4
  await page.getByRole('button', {name:/Start game/}).click();
  await page.locator('.memory-view[data-phase="watch"] .memory-staff .notehead').waitFor();
  const micPitch = page.locator('.memory-play .notes-mic-pitch');
  await page.clock.runFor(450);
  assert.equal(await micPitch.textContent(), '—', 'demo pitch stays private');
  await page.clock.runFor(1850);
  assert.equal(await micPitch.textContent(), '—', 'sustained demo tone stays private after the cue');
  assert.equal(await page.locator('.memory-view').getAttribute('data-phase'), 'response', 'presentation audio crossing the transition is ignored');
  const articulate = async (hz = 329.6276) => {
    await page.evaluate(() => { window.signalHz = 0; });
    await page.clock.runFor(400);
    await page.evaluate(value => { window.signalHz = value; }, hz);
    await page.clock.runFor(500);
  };
  await articulate();
  assert.equal(await page.locator('.memory-view').getAttribute('data-phase'), 'complete');
  // Simulate steady room noise (> 0.005 RMS) between rounds: Round 2's repeating opener must still register,
  // and a brief transition pitch between Note 1 and Note 2 must not falsely fail the run.
  await page.evaluate(() => { window.signalHz = 0; window.roomNoise = 0.015; });
  await page.clock.runFor(3600);
  await page.evaluate(() => { window.signalHz = 329.6276; }); // E4
  await page.clock.runFor(320);
  assert.match(await page.locator('.memory-feedback').textContent(), /1 \/ 2/);
  assert.match(await micPitch.textContent(), /^E4/);
  await page.evaluate(() => { window.signalHz = 987.766; }); // Brief third harmonic of E4
  await page.clock.runFor(100);
  assert.match(await micPitch.textContent(), /^E4/, 'brief harmonic leaves the displayed note steady');
  assert.equal(await page.locator('.memory-view').getAttribute('data-phase'), 'response', 'brief transition pitch does not end run');
  await page.evaluate(() => { window.signalHz = 391.9954; }); // G4 follows E4.
  await page.clock.runFor(320);
  assert.equal(await page.locator('.memory-view').getAttribute('data-phase'), 'complete');
  for (let length = 3; length <= 5; length++) {
    await page.evaluate(() => { window.signalHz = 0; window.strongThird = true; });
    await page.clock.runFor(850 + length * 1050 + 700);
    for (let i = 0; i < length; i++) {
      await page.evaluate(hz => { window.signalHz = hz; }, i % 2 ? 391.9954 : 329.6276);
      await page.clock.runFor(350);
      if (i + 1 < length) assert.ok((await page.locator('.memory-feedback').innerText()).includes((i + 1) + ' / ' + length));
    }
    assert.equal(await page.locator('.memory-view').getAttribute('data-phase'), 'complete');
  }
  await page.locator('.memory-play').getByRole('button', {name:'Return to setup'}).click();
  await page.locator('dialog[open]').getByRole('button', {name:'Return to setup', exact:true}).click();
  assert.ok(await page.evaluate(() => window.captures.every(stream => stream.getTracks().every(track => track.readyState === 'ended'))));
  await page.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Denied', 'NotAllowedError'); }; });
  await page.getByRole('button', {name:/Start game/}).click();
  await page.getByText(/Microphone permission denied/).filter({visible:true}).first().waitFor();
  assert.deepEqual(errors, []);
  console.log(engine + ' Uno Says passed across ' + viewportProfiles.length + ' viewport profiles.');
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }

// Letters settle in 100 ms and chords in less. Only the steps in this check may spend that time.
async function holdClock(page) {
  await page.clock.pauseAt(await page.evaluate(() => Date.now()) + 5000);
}

async function checkKeyboardAccidentals(page) {
  const board = page.locator('.memory-view');
  async function selectInstrument(group, name, preset, action) {
    await page.getByRole('button', {name:action, exact:true}).click();
    const dialog = page.locator('.range-picker-dialog[open]');
    await dialog.getByRole('button', {name:group + ' instruments', exact:true}).click();
    await dialog.getByRole('button', {name, exact:true}).click();
    await dialog.locator('[data-preset-id="' + preset + '"]').click();
  }
  async function begin(label) {
    const pool = await page.locator('.memory-pool button').allTextContents();
    assert.ok(pool.includes(label));
    await page.evaluate(value => { window.nextDraw = value; }, (pool.indexOf(label) + .5) / pool.length);
    await page.getByRole('button', {name:'Start game', exact:true}).click();
    await page.locator('.memory-view[data-phase="watch"] .memory-staff .notehead').waitFor();
    await page.clock.runFor(860);
    assert.equal(await page.locator('.memory-play .keyboard-tip').isVisible(), !await page.evaluate(() => matchMedia('(pointer: coarse), (max-width: 600px)').matches));
  }
  async function returnToSetup() {
    if (await page.locator('.memory-result').isVisible()) {
      await page.locator('.memory-result').getByRole('button', {name:'Back to setup'}).click();
    } else {
      await page.locator('.memory-play').getByRole('button', {name:'Return to setup'}).click();
      await page.locator('dialog[open]').getByRole('button', {name:'Return to setup'}).click();
    }
  }
  await begin('B4');
  await page.keyboard.press('b');
  await page.keyboard.press('ArrowDown');
  assert.equal(await board.getAttribute('data-phase'), 'response');
  await returnToSetup();

  await begin('B4');
  const remaining = await page.locator('.memory-clock progress').evaluate(meter => meter.value);
  await page.clock.runFor(Math.floor(remaining) - 50);
  await page.keyboard.press('b');
  await page.clock.runFor(110);
  assert.equal(await board.getAttribute('data-phase'), 'complete', 'an on-time natural may settle after the deadline');
  const notes = await page.locator('.memory-pool button').allTextContents();
  await page.evaluate(draw => { window.nextDraw = draw; }, (notes.indexOf('C5') + .5) / notes.length);
  await page.clock.runFor(2850);
  await page.keyboard.press('b');
  await page.getByRole('button', {name:'C', exact:true}).first().evaluate(button => button.click());
  assert.equal(await board.getAttribute('data-phase'), 'complete', 'keyboard and explicit button answers retain their order');
  await returnToSetup();

  await selectInstrument('Band', 'Flute', 'flute-starter', 'Choose notes');
  for (const order of ['letter-first','arrow-first','natural','next-letter','blur']) {
    await begin('B♭4');
    if (order === 'arrow-first') {
      await page.keyboard.down('ArrowDown'); await page.keyboard.press('b'); await page.keyboard.up('ArrowDown');
    } else {
      await page.keyboard.press('b'); // Includes keyup before the arrow.
      if (order === 'letter-first') { await page.clock.runFor(30); await page.keyboard.press('ArrowDown'); }
      if (order === 'natural') await page.clock.runFor(100);
      if (order === 'next-letter') await page.keyboard.press('a');
      if (order === 'blur') {
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        await page.clock.runFor(110);
        assert.match(await page.locator('.memory-feedback').textContent(), /0 \/ 1/);
      }
    }
    if (order === 'natural' || order === 'next-letter') {
      assert.equal(await board.getAttribute('data-phase'), 'response');
      if (order === 'next-letter') {
        await page.clock.runFor(100);
        assert.match(await page.locator('.memory-result').textContent(), /entered A.*Expected B♭4/);
      }
    } else if (order !== 'blur') assert.equal(await board.getAttribute('data-phase'), 'complete');
    await returnToSetup();
  }
  await selectInstrument('Orchestra', 'Violin', 'violin-starter', 'Change notes');
  await begin('F♯4');
  await page.keyboard.press('f'); await page.keyboard.press('ArrowUp');
  assert.equal(await board.getAttribute('data-phase'), 'complete');
}
