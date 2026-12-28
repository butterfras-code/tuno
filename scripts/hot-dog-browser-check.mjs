import { printedNote } from './notes-setup-helpers.mjs';
import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import { names as brand } from './built-brand.mjs';
import assert from 'node:assert/strict';
import { adjustHand } from './hand-stage-helpers.mjs';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { viewportProfiles as standardProfiles } from './viewport-profiles.mjs';
const viewportProfiles = [...standardProfiles, ...[[1366,768],[1024,600]].map(([width,height])=>({id:`classroom-${width}x${height}`,viewport:{width,height}}))];

const engine = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({chromium,firefox})[engine].launch();
const host = await hostBuild();
const out = 'dist/validation/hot-dog-' + engine;
await mkdir(out,{recursive:true});
try {
  const page = await browser.newPage({viewport:viewportProfiles[0].viewport});
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(new URL('/arcade/',host.url).href);
  await page.getByRole('link',{name:'Play ' + brand.relay}).click();
  const go = page.getByRole('button',{name:'Start Relay'});
  const play = page.locator('.relay-play');
  const tempo = page.getByRole('region',{name:'Relay settings'});
  const speed = name => tempo.getByRole('radio',{name,exact:true});
  const startingTempo = tempo.getByRole('spinbutton',{name:'Starting BPM'});
  const afterRounds = tempo.getByRole('spinbutton',{name:'After rounds'});
  const increase = tempo.getByRole('spinbutton',{name:'BPM increase'});
  const maximum = tempo.getByRole('spinbutton',{name:'Max BPM'});
  const chooseAll = page.getByRole('button',{name:'Choose Notes for all',exact:true});
  const choosePlayers = page.getByRole('button',{name:'Choose Notes per player',exact:true});
  const allNotes = page.getByRole('dialog',{name:'Choose Notes for All'});
  const playerNotes = page.getByRole('dialog',{name:'Choose Notes per Player'});
  const useNotes = dialog => dialog.getByRole('button',{name:'Use notes',exact:true}).click();
  assert.ok(await speed('Classic').isChecked());
  assert.equal(await startingTempo.isVisible(),false);
  assert.equal(await tempo.getByRole('status').textContent(),'Round 5 starts at 70 BPM.');
  await page.getByLabel('Players',{exact:true}).selectOption('6');
  assert.equal(await tempo.getByRole('status').textContent(),'Round 3 starts at 70 BPM.');
  await speed('Classic').focus();
  await page.keyboard.press('ArrowRight');
  assert.ok(await speed('Zoomies').isChecked());
  assert.equal(await tempo.getByRole('status').textContent(),'Round 2 starts at 80 BPM.');
  await page.getByLabel('Players',{exact:true}).selectOption('2');
  await speed('Classic').check();
  assert.match(await page.locator('.relay-selection').textContent(),/^Shared notes/);
  async function capture(profile, state) {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),profile.id+' '+state);
    await reviewScreenshot(page, {path:out+'/'+profile.id+'-'+state+'.png'});
  }
  async function wrongNatural(board) {
    const transform = await board.locator('.notehead').first().getAttribute('transform');
    const y = Number(transform.match(/translate\(\S+ (\S+)\)/)[1]);
    const letter = 'CDEFGAB'[(30 + Math.round((140-y)/10)) % 7];
    return board.getByRole('button', { name: letter === 'A' ? 'B' : 'A', exact:true }).first();
  }
  for (const profile of viewportProfiles) {
    await go.waitFor();
    if (profile !== viewportProfiles[0]) await page.setViewportSize(profile.viewport);
    // Settle the resized viewport and compare all three controls in one frame.
    await page.evaluate(() => {
      scrollTo(0, 0);
      return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    const [chooseBox, perPlayerBox, goBox] = await chooseAll.or(choosePlayers).or(go).evaluateAll(buttons =>
      buttons.map(button => {
        const { y, height } = button.getBoundingClientRect();
        return { y, height };
      }));
    assert.ok(chooseBox && perPlayerBox && goBox && Math.abs(chooseBox.y - perPlayerBox.y) <= 1,profile.id+' note buttons share a row');
    assert.ok(profile.viewport.width <= 540 ? goBox.y > chooseBox.y : Math.abs(chooseBox.y - goBox.y) <= 1,profile.id+' Start placement '+JSON.stringify({chooseBox, perPlayerBox, goBox}));
    assert.ok([chooseBox,perPlayerBox,goBox].every(box => box.height >= 48),profile.id+' touch heights');
    assert.deepEqual(await page.locator('.relay-range output').allTextContents(),['E4','F5']);
    await capture(profile,'setup');
    await page.getByRole('button',{name:'Input method: Note Names',exact:true}).click();
    const input = page.getByRole('dialog',{name:'Answer with'});
    await input.getByRole('button',{name:'Names',exact:true}).waitFor();
    await capture(profile,'input');
    await input.getByRole('button',{name:'Close input options'}).click();
    await page.getByRole('button',{name:'Edit player names'}).click();
    await page.getByRole('dialog',{name:'Player names'}).waitFor();
    await capture(profile,'names');
    await page.keyboard.press('Escape');
    await chooseAll.click();
    await allNotes.getByRole('button',{name:'Choose range',exact:true}).click();
    const dialog = page.locator('.range-picker-dialog[open]');
    await dialog.waitFor();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const bounds = await dialog.boundingBox();
    assert.ok(bounds && bounds.x >= -1 && bounds.y >= -1 &&
      bounds.x+bounds.width <= profile.viewport.width+1 && bounds.y+bounds.height <= profile.viewport.height+1, profile.id+' dialog bounds '+JSON.stringify(bounds));
    await capture(profile,'picker');
    await page.keyboard.press('Escape');
    await allNotes.getByRole('button',{name:'Cancel'}).click();
    const presets = ['Classic','Steady','Gentle','Zoomies'];
    await speed(presets[viewportProfiles.indexOf(profile) % presets.length]).check();
    await tempo.scrollIntoViewIfNeeded();
    const pillBoxes = await Promise.all(presets.concat('Custom').map(preset => speed(preset).locator('..').boundingBox()));
    assert.ok(pillBoxes.every(box => box && box.height >= 47.9 && box.x >= 0 &&
      box.x + box.width <= profile.viewport.width),profile.id+' accessible preset pills '+JSON.stringify(pillBoxes));
    assert.ok(pillBoxes.every(box => Math.abs(box.y - pillBoxes[0].y) <= 1 &&
      Math.abs(box.width - pillBoxes[0].width) <= 1), profile.id+' equal segments on one track');
    const labelHeights = await tempo.locator('.relay-presets label > span').evaluateAll(
      labels => labels.map(label => label.getBoundingClientRect().height));
    assert.ok(labelHeights.every(height => Math.abs(height - labelHeights[0]) <= 1),
      profile.id+' preset labels stay on one line');
    await capture(profile,'tempo');
    await go.click();
    await play.locator('.notehead').waitFor();
    assert.match(await play.locator('.relay-stats').textContent(),/Round 1 · 60 BPM/);
    const fit = await play.evaluate(el => ({bottom:el.getBoundingClientRect().bottom, height:document.documentElement.scrollHeight, viewport:innerHeight,
      scroll:[...el.querySelectorAll('.answer-scroll')].some(e=>e.scrollWidth > e.clientWidth + 1)}));
    assert.ok(fit.bottom <= fit.viewport + 1 && fit.height <= fit.viewport + 1 && !fit.scroll, profile.id+' zero-scroll '+JSON.stringify(fit));
    await capture(profile,'play');
    // Default treble range contains natural notes only.
    await (await wrongNatural(play)).click();
    await play.getByText('Player 1 Eliminated',{exact:true}).waitFor();
    await capture(profile,'elimination');
    await page.getByRole('heading',{name:'Player 2 wins!'}).waitFor();
    await capture(profile,'results');
    await page.getByRole('button',{name:'Play Again'}).click();
    await play.locator('.notehead').waitFor();
    await play.getByRole('button',{name:'Return to setup'}).click();
    await page.locator('dialog[open]').getByRole('button', {name:'Return to setup', exact:true}).click();
    assert.ok(await speed(presets[viewportProfiles.indexOf(profile) % presets.length]).isChecked());
    await speed('Classic').check();
  }
  await choosePlayers.click();
  await playerNotes.getByLabel('Player name',{exact:true}).fill('Discarded');
  async function onlyNotes(...labels) {
    const pool = page.locator('.relay-setup .memory-pool');
    if (!await pool.evaluate(details => details.open)) await pool.locator('summary').click();
    for (const b of await pool.getByRole('button').all())
      if (labels.includes(await b.textContent()) !== (await b.getAttribute('aria-pressed') === 'true')) await b.click();
    assert.ok((await pool.locator('summary').textContent()).includes(labels.length + ' of'));
  }
  await onlyNotes('F5');
  await playerNotes.getByRole('button',{name:'Cancel'}).click();
  assert.match(await page.locator('.relay-selection').textContent(),/^Shared notes/);
  await choosePlayers.click();
  assert.equal(await playerNotes.getByLabel('Player name',{exact:true}).inputValue(),'Player 1');
  assert.match(await playerNotes.locator('.memory-pool summary').textContent(),/(\d+) of \1/);
  await playerNotes.getByLabel('Player name',{exact:true}).fill('Jordan');
  await onlyNotes('E4');
  await playerNotes.getByRole('button',{name:'Copy to all'}).click();
  await playerNotes.getByLabel('Choose player').selectOption('2');
  assert.match(await playerNotes.locator('.memory-pool summary').textContent(),/1 of/);
  await playerNotes.getByLabel('Player name',{exact:true}).fill('Riley');
  await playerNotes.getByRole('combobox',{name:'Instrument',exact:true}).selectOption('trumpet-bb');
  await onlyNotes('C4');
  await playerNotes.getByLabel('Input method').selectOption('mic');
  await useNotes(playerNotes);
  await go.click();
  await page.getByText(/Riley · Choose at least two different pitches/).waitFor();
  await choosePlayers.click();
  await playerNotes.getByLabel('Choose player').selectOption('2');
  await onlyNotes('C4','D4');
  await useNotes(playerNotes);
  await speed('Custom').check();
  await startingTempo.fill('74');
  await increase.fill('5');
  await afterRounds.fill('1');
  await maximum.fill('70');
  assert.equal(await tempo.getByRole('status').textContent(),'Max BPM must be at least the starting BPM.');
  await go.click();
  assert.ok(await maximum.evaluate(input => document.activeElement === input && !input.validity.valid));
  await maximum.fill('79');
  assert.equal(await tempo.getByRole('status').textContent(),'Round 2 starts at 79 BPM.');
  assert.equal(await page.getByText('Check the highlighted tempo setting.',{exact:true}).isVisible(),false);
  await speed('Classic').check();
  assert.equal(await startingTempo.isVisible(),false);
  await speed('Custom').check();
  assert.equal(await startingTempo.inputValue(),'74');
  await page.emulateMedia({reducedMotion:'reduce'});
  for (const profile of viewportProfiles) {
    await page.setViewportSize(profile.viewport);
    await tempo.scrollIntoViewIfNeeded();
    const startBox = await startingTempo.boundingBox(), roundsBox = await afterRounds.boundingBox();
    assert.ok(startBox && roundsBox && (profile.viewport.width <= 430
      ? Math.abs(startBox.x - roundsBox.x) <= 1 && roundsBox.y > startBox.y
      : Math.abs(startBox.y - roundsBox.y) <= 1 && startBox.x + startBox.width < roundsBox.x),
    profile.id+' custom pace fields reflow');
    await capture(profile,'custom');
    await page.getByRole('button',{name:'Input method: Per player',exact:true}).click();
    assert.equal(await playerNotes.getByLabel('Input method').inputValue(),'mic');
    await capture(profile,'editor');
    await useNotes(playerNotes);
  }
  await page.evaluate(() => {
    window.clicks = [];
    window.cues = [];
    const start = OscillatorNode.prototype.start;
    const stop = OscillatorNode.prototype.stop;
    OscillatorNode.prototype.start = function(at) {
      if (this.type === 'square') window.clicks.push({voice:this,time:at,hz:this.frequency.value});
      if (this.type === 'sine') window.cues.push({time:at,hz:this.frequency.value});
      return start.call(this,at);
    };
    OscillatorNode.prototype.stop = function(at) {
      const click = window.clicks.find(c => c.voice === this);
      if (click && this.context.currentTime < click.time && (at ?? 0) <= click.time) click.cancelled = true;
      return stop.call(this,at);
    };
    window.hz = 0;
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new AudioContext();
      window.capture = ctx.createMediaStreamDestination().stream;
      return window.capture;
    };
    AnalyserNode.prototype.getFloatTimeDomainData = function(buffer) {
      for (let i=0; i<buffer.length; i++) buffer[i] = .2*Math.sin(2*Math.PI*window.hz*i/this.context.sampleRate);
    };
  });
  await go.click();
  await play.locator('.notehead').waitFor();
  await play.locator('.relay-beats').filter({hasText:'3'}).waitFor();
  await page.keyboard.press('e');
  const handoff = play.locator('.relay-handoff');
  const continueTurn = handoff.getByRole('button',{name:'Continue',exact:true});
  await handoff.getByRole('heading',{name:'Pass to Riley',exact:true}).waitFor();
  await play.locator('.notehead').waitFor({state:'hidden'});
  await page.keyboard.press('e');
  for (const profile of viewportProfiles) {
    await page.setViewportSize(profile.viewport);
    const buttonBox = await continueTurn.boundingBox();
    assert.ok(buttonBox && buttonBox.height >= 48,profile.id + ' Continue touch height');
    await capture(profile,'turn-handoff');
  }
  const clicks = () => page.evaluate(() => window.clicks.filter(c => !c.cancelled).map(c => c.hz));
  assert.deepEqual(await clicks(),[2880,2160], 'no metronome clicks are scheduled during the handoff');
  await page.keyboard.press('Tab');
  assert.ok(await continueTurn.evaluate(button => button === document.activeElement));
  await page.keyboard.press('Enter');
  await page.getByRole('heading',{name:'Riley',exact:true}).waitFor();
  assert.match(await play.locator('.relay-stats').textContent(),/Round 1 · 74 BPM/);
  assert.deepEqual((await clicks()).slice(0,3),[2880,2160,2880], 'the next player starts on a new downbeat');
  const firstMic = await printedNote(page, '.relay-staff .staff');
  assert.ok(['C4','D4'].includes(firstMic));
  await page.evaluate(note => { window.hz = note === 'C4' ? 233.08188 : 261.62557; }, firstMic);
  await page.getByRole('heading',{name:'Pass to Jordan',exact:true}).waitFor();
  await continueTurn.click();
  await page.getByRole('heading',{name:'Jordan',exact:true}).waitFor();
  await page.getByText('Andante Airedale',{exact:true}).waitFor();
  assert.match(await play.locator('.relay-stats').textContent(),/Round 2 · 79 BPM/);
  const cues = await page.evaluate(() => window.cues);
  assert.deepEqual(cues.map(c => c.hz),[659,659,523,784], 'one chime per pass, then two rising tones on speed-up');
  assert.ok(cues[3].time - cues[2].time >= .09, 'speed-up tones are distinct');
  await page.keyboard.press('e');
  await handoff.getByRole('heading',{name:'Pass to Riley',exact:true}).waitFor();
  await handoff.getByRole('button',{name:'Skip handoffs this game',exact:true}).click();
  await page.getByRole('heading',{name:'Riley',exact:true}).waitFor();
  assert.notEqual(await printedNote(page, '.relay-staff .staff'), firstMic, 'the microphone gets a different sound after handoff');
  await page.getByRole('heading',{name:'Jordan wins!'}).waitFor(); // Carrying the same note cannot pass again.
  assert.match(await page.locator('.relay-result li').textContent(),/Riley · Time ran out/);
  assert.ok(await page.evaluate(() => window.capture.getTracks().every(t => t.readyState === 'ended')));
  await page.getByText('Offline ready',{exact:true}).waitFor({state:'attached'});
  await page.context().setOffline(true);
  await page.reload();
  assert.ok(await speed('Custom').isChecked());
  assert.equal(await startingTempo.inputValue(),'74');
  assert.equal(await afterRounds.inputValue(),'1');
  assert.equal(await maximum.inputValue(),'79');
  assert.match(await page.locator('.relay-selection').textContent(),/^Notes per player/);
  await choosePlayers.click();
  await playerNotes.getByLabel('Choose player').selectOption('2');
  assert.equal(await playerNotes.getByLabel('Input method').inputValue(),'mic');
  assert.equal(await playerNotes.getByRole('combobox',{name:'Instrument',exact:true}).inputValue(),'trumpet-bb');
  await useNotes(playerNotes);
  await page.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Denied','NotAllowedError'); }; });
  await go.click();
  await page.getByText(/Microphone permission denied/).waitFor();
  await chooseAll.click();
  await allNotes.getByRole('combobox',{name:'Instrument',exact:true}).selectOption('trumpet-bb');
  await onlyNotes('C4','E4'); // Both players must start on E4, the only fingered note.
  await useNotes(allNotes);
  await page.getByRole('button',{name:'Input method: Note Names',exact:true}).click();
  const input = page.getByRole('dialog',{name:'Answer with'});
  await input.getByRole('button',{name:'Mic',exact:true}).click();
  await input.getByText(/The microphone starts with the relay/).waitFor();
  await input.getByRole('button',{name:'Fingering',exact:true}).click();
  await input.getByRole('button',{name:'B♭ Trumpet',exact:true}).click();
  await input.getByRole('button',{name:'Close input options'}).click();
  assert.deepEqual(await page.locator('.relay-range output').allTextContents(),['C4','E4']);
  await page.getByRole('button',{name:'Edit player names'}).click();
  const namesDialog = page.getByRole('dialog',{name:'Player names'});
  await namesDialog.getByLabel('Player 1').fill('Casey');
  await namesDialog.getByLabel('Player 2').fill('Robin');
  await namesDialog.getByRole('button',{name:'Done'}).click();
  await go.click();
  await page.getByRole('dialog',{name:'Rest your hand',exact:true}).waitFor();
  assert.equal(await play.locator('.notehead').count(),0,'no turn starts under the hand screen');
  await adjustHand(page,{leave:'Play',sliders:[['Along edge','ArrowRight']],during: async () => assert.equal(await play.locator('.notehead').count(),0)});
  await play.locator('.notehead').waitFor();
  await page.getByRole('heading',{name:'Casey',exact:true}).waitFor();
  await page.keyboard.down('j'); await page.keyboard.down('k');
  await handoff.getByRole('heading',{name:'Pass to Robin',exact:true}).waitFor();
  await page.keyboard.up('j'); await page.keyboard.up('k');
  await continueTurn.click();
  await page.getByRole('heading',{name:'Robin',exact:true}).waitFor();
  await page.keyboard.down('j'); // Let the unfinished chord settle as a wrong answer.
  await page.getByRole('heading',{name:'Casey wins!'}).waitFor(); await page.keyboard.up('j');
  assert.match(await page.locator('.relay-result li').textContent(),/Robin · Wrong note/);
  await page.locator('.relay-result').getByRole('button',{name:'Change Settings'}).click();
  await choosePlayers.click();
  const add = playerNotes.getByRole('button',{name:'Add player',exact:true});
  const choosePlayer = playerNotes.getByLabel('Choose player');
  await choosePlayer.selectOption('1');
  assert.ok(await playerNotes.getByRole('button',{name:'Remove Player 1'}).isDisabled());
  await add.click();
  await playerNotes.getByRole('button',{name:'Remove Player 3'}).click();
  assert.equal(await choosePlayer.locator('option').count(),2);
  await add.click();
  await choosePlayer.selectOption('1');
  await playerNotes.getByLabel('Player name',{exact:true}).fill('W'.repeat(40));
  await choosePlayer.selectOption('2');
  await playerNotes.getByLabel('Input method').selectOption('names');
  await useNotes(playerNotes);
  await page.setViewportSize(viewportProfiles.find(p => p.id === 'narrow').viewport);
  await go.click(); await play.locator('.notehead').waitFor();
  await play.getByText('Robin is up in 4',{exact:true}).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),'long player name in elimination feedback');
  await handoff.getByRole('heading',{name:'Pass to Robin',exact:true}).waitFor();
  await continueTurn.click();
  await page.getByRole('heading',{name:'Robin',exact:true}).waitFor();
  await page.locator('.relay-result').waitFor();
  // A wrong note scored on touch-down must not click a newly revealed result action.
  if (engine === 'chromium') {
    const touch = await browser.newPage({viewport: viewportProfiles.find(p => p.id === 'phone').viewport, hasTouch:true, isMobile:true});
    await touch.goto(new URL('/notes/?game=hot-dog', host.url).href);
    await touch.getByRole('button', {name:'Start relay'}).tap();
    await touch.locator('.relay-play .notehead').waitFor();
    await touch.evaluate(() => {
      window.resultClicks = 0;
      document.querySelector('.relay-result').addEventListener('click', () => window.resultClicks++);
    });
    await (await wrongNatural(touch.locator('.relay-play'))).tap();
    await touch.getByRole('heading', {name:'Player 2 wins!'}).waitFor();
    assert.equal(await touch.evaluate(() => window.resultClicks), 0);
    assert.match(await touch.locator('.relay-result li').innerText(), /Entered [AB] · Expected/);
    await touch.getByRole('button', {name:'Play Again'}).tap();
    await touch.locator('.relay-play .notehead').waitFor();
    await touch.getByRole('link', {name:'← ' + brand.arcade}).tap();
    await touch.getByRole('dialog', {name:'Leave this game?'}).getByRole('button', {name:'Cancel'}).tap();
    await touch.locator('.relay-play .notehead').waitFor();
    await touch.getByRole('link', {name:'← ' + brand.arcade}).tap();
    await touch.getByRole('dialog', {name:'Leave this game?'}).getByRole('button', {name:'Leave game'}).tap();
    await touch.waitForURL('**/arcade/');
    await touch.close();
  }
  const legacy = await browser.newPage();
  await legacy.addInitScript(() => localStorage.setItem('tuno:hot-dog-setup',JSON.stringify({
    count:'6', speed:'Custom', fields:{start:'75', beats:'4', minimum:'8', increase:'12', maximum:'90'},
  })));
  await legacy.goto(new URL('/notes/?game=hot-dog',host.url).href);
  assert.ok(await legacy.getByRole('radio',{name:'Custom',exact:true}).isChecked());
  assert.equal(await legacy.getByRole('spinbutton',{name:'After rounds'}).inputValue(),'2');
  assert.equal(await legacy.getByRole('region',{name:'Relay settings'}).getByRole('status').textContent(),'Round 3 starts at 87 BPM.');
  await legacy.close();
  assert.deepEqual(errors,[]);
  console.log('Hot Dog passed across '+viewportProfiles.length+' profiles in '+engine);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
