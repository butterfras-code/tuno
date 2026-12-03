import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';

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
  await page.getByRole('link',{name:'Play Hot Dog'}).click();
  const go = page.getByRole('button',{name:'Start Relay'});
  const play = page.locator('.relay-play');
  const tempo = page.getByRole('dialog',{name:'Relay settings'});
  const openTempo = () => page.getByRole('button',{name:'Relay settings',exact:true}).click();
  const speed = tempo.getByRole('combobox',{name:'Speed up by'});
  const startingTempo = tempo.getByRole('spinbutton',{name:'Start at (BPM)'});
  const doneTempo = () => tempo.getByRole('button',{name:'Done',exact:true}).click();
  const chooseAll = page.getByRole('button',{name:'Choose Notes for all',exact:true});
  const choosePlayers = page.getByRole('button',{name:'Choose Notes per player',exact:true});
  const allNotes = page.getByRole('dialog',{name:'Choose Notes for All'});
  const playerNotes = page.getByRole('dialog',{name:'Choose Notes per Player'});
  const useNotes = dialog => dialog.getByRole('button',{name:'Use notes',exact:true}).click();
  await openTempo();
  assert.equal(await startingTempo.inputValue(),'60');
  assert.equal(await speed.inputValue(),'Classic');
  await doneTempo();
  assert.match(await page.locator('.relay-selection').textContent(),/^Shared notes/);
  async function capture(profile, state) {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),profile.id+' '+state);
    await page.screenshot({path:out+'/'+profile.id+'-'+state+'.png'});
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
    await page.evaluate(() => scrollTo(0,0));
    const chooseBox = await chooseAll.boundingBox(), perPlayerBox = await choosePlayers.boundingBox(), goBox = await go.boundingBox();
    assert.ok(chooseBox && perPlayerBox && goBox && Math.abs(chooseBox.y - perPlayerBox.y) <= 1,profile.id+' note buttons share a row');
    assert.ok(profile.viewport.width <= 540 ? goBox.y > chooseBox.y : Math.abs(chooseBox.y - goBox.y) <= 1,profile.id+' Start placement');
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
    await openTempo();
    const startBox = await startingTempo.boundingBox(), speedBox = await speed.boundingBox();
    assert.ok(startBox && speedBox && (profile.viewport.width <= 430
      ? startBox.x === speedBox.x && speedBox.y > startBox.y
      : Math.abs(startBox.y - speedBox.y) <= 1 && startBox.x + startBox.width < speedBox.x),
    profile.id + ' starting tempo and speed increase reflow');
    await capture(profile,'tempo');
    const presets = ['Classic','Steady','Gentle','Zoomies'];
    await speed.selectOption(presets[viewportProfiles.indexOf(profile) % presets.length]);
    await startingTempo.fill('88');
    await doneTempo();
    await go.click();
    await play.locator('.notehead').waitFor();
    assert.match(await play.locator('.relay-stats').textContent(),/Round 1 · 88 BPM/);
    await capture(profile,'play');
    // Default treble range contains natural notes only.
    await (await wrongNatural(play)).click();
    await play.getByText('Player 1 Eliminated',{exact:true}).waitFor();
    await capture(profile,'elimination');
    await page.getByRole('heading',{name:'Player 2 wins!'}).waitFor();
    await capture(profile,'results');
    await page.getByRole('button',{name:'Play Again'}).click();
    await play.locator('.notehead').waitFor();
    await play.getByRole('button',{name:'End run'}).click();
    await page.locator('dialog[open]').getByRole('button', {name:'End run', exact:true}).click();
    await openTempo();
    assert.equal(await startingTempo.inputValue(),'88');
    await startingTempo.fill('60');
    await speed.selectOption('Classic');
    await doneTempo();
  }
  await choosePlayers.click();
  await playerNotes.getByLabel('Player name',{exact:true}).fill('Discarded');
  async function onlyNote(label) {
    const pool = page.locator('.relay-setup .memory-pool');
    if (!await pool.evaluate(details => details.open)) await pool.locator('summary').click();
    for (const b of await pool.getByRole('button').all())
      if ((await b.textContent() === label) !== (await b.getAttribute('aria-pressed') === 'true')) await b.click();
    assert.match(await pool.locator('summary').textContent(), /1 of/);
  }
  await onlyNote('F5');
  await playerNotes.getByRole('button',{name:'Cancel'}).click();
  assert.match(await page.locator('.relay-selection').textContent(),/^Shared notes/);
  await choosePlayers.click();
  assert.equal(await playerNotes.getByLabel('Player name',{exact:true}).inputValue(),'Player 1');
  assert.match(await playerNotes.locator('.memory-pool summary').textContent(),/(\d+) of \1/);
  await playerNotes.getByLabel('Player name',{exact:true}).fill('Jordan');
  await onlyNote('E4');
  await playerNotes.getByRole('button',{name:'Copy to all'}).click();
  await playerNotes.getByLabel('Choose player').selectOption('2');
  assert.match(await playerNotes.locator('.memory-pool summary').textContent(),/1 of/);
  await playerNotes.getByLabel('Player name',{exact:true}).fill('Riley');
  await playerNotes.getByRole('combobox',{name:'Instrument',exact:true}).selectOption('trumpet-bb');
  await onlyNote('C4');
  await playerNotes.getByLabel('Input method').selectOption('mic');
  await useNotes(playerNotes);
  await openTempo();
  await speed.selectOption('Custom');
  await startingTempo.fill('74');
  await tempo.getByLabel('Minimum turns').fill('2');
  await doneTempo();
  await page.emulateMedia({reducedMotion:'reduce'});
  for (const profile of viewportProfiles) {
    await page.setViewportSize(profile.viewport);
    await page.evaluate(() => scrollTo(0,0));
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
      if (this.type === 'triangle') window.clicks.push({voice:this,time:at,hz:this.frequency.value});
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
  assert.deepEqual(await clicks(),[1500,1000], 'no metronome clicks are scheduled during the handoff');
  await page.keyboard.press('Tab');
  assert.ok(await continueTurn.evaluate(button => button === document.activeElement));
  await page.keyboard.press('Enter');
  await page.getByRole('heading',{name:'Riley',exact:true}).waitFor();
  assert.match(await play.locator('.relay-stats').textContent(),/Round 1 · 74 BPM/);
  assert.deepEqual((await clicks()).slice(0,3),[1500,1000,1500], 'the next player starts on a new downbeat');
  await page.evaluate(() => { window.hz = 233.08188; }); // Sounding B-flat 3, written trumpet C4.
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
  await page.getByRole('heading',{name:'Jordan wins!'}).waitFor(); // Carrying the same note cannot pass again.
  assert.match(await page.locator('.relay-result li').textContent(),/Riley · Time ran out/);
  assert.ok(await page.evaluate(() => window.capture.getTracks().every(t => t.readyState === 'ended')));
  await page.getByText('Offline ready',{exact:true}).waitFor();
  await page.context().setOffline(true);
  await page.reload();
  await openTempo();
  assert.equal(await startingTempo.inputValue(),'74');
  assert.equal(await speed.inputValue(),'Custom');
  await doneTempo();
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
  await onlyNote('E4');
  await useNotes(allNotes);
  await page.getByRole('button',{name:'Input method: Note Names',exact:true}).click();
  const input = page.getByRole('dialog',{name:'Answer with'});
  await input.getByRole('button',{name:'Mic',exact:true}).click();
  await input.getByText(/The microphone starts with the relay/).waitFor();
  await input.getByRole('button',{name:'Fingering',exact:true}).click();
  await input.getByRole('button',{name:'B♭ Trumpet',exact:true}).click();
  await input.getByRole('button',{name:'Close input options'}).click();
  assert.deepEqual(await page.locator('.relay-range output').allTextContents(),['E4','E4']);
  await page.getByRole('button',{name:'Edit player names'}).click();
  const namesDialog = page.getByRole('dialog',{name:'Player names'});
  await namesDialog.getByLabel('Player 1').fill('Casey');
  await namesDialog.getByLabel('Player 2').fill('Robin');
  await namesDialog.getByRole('button',{name:'Done'}).click();
  await go.click();
  const tip = page.getByRole('dialog',{name:'Make it feel like your instrument'});
  await tip.waitFor();
  assert.equal(await play.locator('.notehead').count(),0,'no turn starts under the fingering splash');
  await tip.getByRole('button',{name:'Adjust input'}).click();
  const adjusting = page.getByRole('dialog',{name:'Adjust input',exact:true});
  await adjusting.getByRole('group',{name:'Finger arrangement position'}).press('ArrowRight');
  assert.equal(await play.locator('.notehead').count(),0);
  await adjusting.getByRole('button',{name:'Done & play'}).click();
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
    await touch.getByRole('link', {name:'← Play Time'}).tap();
    await touch.getByRole('button', {name:'Keep playing'}).tap();
    await touch.locator('.relay-play .notehead').waitFor();
    await touch.getByRole('link', {name:'← Play Time'}).tap();
    await touch.locator('dialog[open]').getByRole('button', {name:'End run'}).tap();
    await touch.waitForURL('**/arcade/');
    await touch.close();
  }
  assert.deepEqual(errors,[]);
  console.log('Hot Dog passed across '+viewportProfiles.length+' profiles in '+engine);
} finally { await browser.close(); await host.close(); }
