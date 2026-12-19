// Direct, real-time companion to checkAutoEvery. Run after build:official.
import assert from 'node:assert/strict';
import { chromium, firefox, webkit } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { notesMode, startPractice } from './notes-setup-helpers.mjs';

function instrument({ activation, unavailable }) {
  // Mute at the destination, including on WebKit. Keep native scheduling intact.
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function(destination,...args) {
    if (destination === this.context.destination) {
      const mute = this.context.createGain();
      mute.gain.value = 0;
      connect.call(mute,destination);
      connect.call(this,mute,...args);
      return destination;
    }
    return connect.call(this,destination,...args);
  };
  const Native = window.AudioContext;
  if (unavailable) window.AudioContext = class { constructor() { throw Error('Audio unavailable'); } };
  else window.AudioContext = class extends Native {
    constructor(...args) {
      super(...args);
      window.audio = this;
      if (activation) this.suspended = this.suspend();
    }
    async resume() {
      if (this.suspended) {
        await this.suspended;
        await new Promise(resolve => setTimeout(resolve, activation));
        this.suspended = undefined;
      }
      return super.resume();
    }
  };
  const start = OscillatorNode.prototype.start;
  const stop = OscillatorNode.prototype.stop;
  const events = new WeakMap();
  OscillatorNode.prototype.start = function(time) {
    const event = { hz:this.frequency.value, time, scheduled:this.context.currentTime, wall:performance.now() };
    events.set(this,event);
    window.trace.clicks.push(event);
    return start.call(this,time);
  };
  OscillatorNode.prototype.stop = function(time) {
    if (!time && events.has(this)) events.get(this).cancelled = this.context.currentTime;
    return stop.call(this,time);
  };
  window.arm = delay => {
    const trace = window.trace = { delay, clicks:[], marks:[] };
    const stamp = () => ({ wall:performance.now(), audio:window.audio?.currentTime });
    const observer = new MutationObserver(() => {
      const play = document.querySelector('.practice-play:not([hidden])');
      if (!play || play.querySelector('.notes-pause:not([hidden])')) return;
      if (!trace.visible) {
        trace.visible = stamp();
        while (performance.now() - trace.visible.wall < delay) { /* synchronous first render */ }
        trace.released = stamp();
      }
      const counter = play.querySelector('.practice-beats');
      const beat = Number(counter.querySelector('[aria-current=true]')?.textContent);
      const counting = counter.dataset.countingIn === 'true';
      const last = trace.marks.at(-1);
      if (beat && (last?.beat !== beat || last?.counting !== counting))
        trace.marks.push({beat,counting,...stamp()});
      if (!trace.open && play.querySelector('.answer[aria-disabled=false]')) trace.open = stamp();
    });
    observer.observe(document,{subtree:true,attributes:true,childList:true});
    window.disarm = () => { observer.disconnect(); return trace; };
  };
}

function verify(trace, { beats, bpm, silent, unavailable, length = beats + 2 }) {
  const { clicks, marks, open, released } = trace;
  const pulse = 60 / bpm;
  const muted = silent || unavailable;
  assert.ok(open && marks.length >= beats + 1, 'input and entry');
  assert.equal(marks[0].wall >= released.wall,true);
  const zero = muted ? marks[0].wall / 1000 : clicks[0].time;
  const phase = point => (muted ? point.wall / 1000 : point.audio) - zero;
  for (let i = 0; i <= beats; i++) {
    assert.equal(marks[i].beat,i % beats + 1);
    assert.equal(marks[i].counting,i < beats);
    assert.ok(Math.abs(phase(marks[i]) - i * pulse) < .12, 'visual beat ' + i);
  }
  assert.ok(Math.abs(phase(open) - (beats - .5) * pulse) < .12,'early input');
  if (muted) return assert.equal(clicks.length,0);
  assert.ok(clicks.length >= length);
  if (length > 10) {
    assert.ok(marks.length >= length - 1,'visual pulses throughout long session');
    for (const [i,mark] of marks.entries()) {
      assert.equal(mark.beat,i % beats + 1);
      assert.ok(Math.abs(phase(mark) - i * pulse) < .12,'visual drift at ' + i);
    }
  }
  assert.ok(clicks[0].wall >= released.wall && clicks[0].time > clicks[0].scheduled,'prepared downbeat');
  for (const [i,click] of clicks.entries()) {
    assert.equal(click.hz,i % beats ? 2160 : 2880);
    assert.ok(Math.abs(click.time - zero - i * pulse) < .001,'pulse grid ' + i);
    assert.ok(click.time >= click.scheduled, 'late pulse ' + i);
  }
}

async function run(browser, url, options) {
  const { beats, bpm, delay, silent, unavailable, cpu, length = beats + 2, lifecycle } = options;
  const page = await browser.newPage({reducedMotion:'reduce'});
  const errors = [];
  page.on('pageerror',error => errors.push(error.message));
  const button = name => page.getByRole('button',{name,exact:true});
  async function retry() {
    await button('Retry').click();
    await page.locator('.practice-results').waitFor({state:'hidden'});
    const intro = page.locator('.note-preview');
    if (await intro.isVisible()) await intro.getByRole('button',{name:'Start Practice',exact:true}).click();
  }
  const report = (action, trace) => console.log(JSON.stringify({engine:browser.browserType().name(),action,...options,trace}));
  const arm = ms => page.evaluate(ms => window.arm(ms),ms);
  async function measure(action) {
    await page.waitForFunction(({beats,length,muted}) => trace.marks.length > beats && (muted || trace.clicks.length >= length),
      {beats,length,muted:silent || unavailable},{timeout:15000 + length * 60000 / bpm});
    const trace = await page.evaluate(() => disarm());
    report(action,trace);
    verify(trace,options);
  }
  try {
    await page.addInitScript(instrument,options);
    await page.goto(new URL('/notes/',url).href);
    await button('Auto Every').click();
    await page.getByLabel('Note duration').selectOption(String(beats-1));
    await page.getByLabel('Tempo in BPM').fill(String(bpm));
    await page.getByLabel('Tempo in BPM').blur();
    if (silent) await page.getByLabel('Metronome',{exact:true}).uncheck();
    if (cpu) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate',{rate:cpu});
    await arm(delay);
    await startPractice(page);
    await measure('start');
    if (length > 10) {
      // Block well beyond two live beats. Recovery must skip stale pulses.
      const recovery = await page.evaluate(async () => {
        const count = trace.clicks.length;
        const until = performance.now() + 1050;
        while (performance.now() < until) {}
        const returned = audio.currentTime;
        const end = performance.now() + 4000;
        while (trace.clicks.length < count + 3 && performance.now() < end) await new Promise(resolve => setTimeout(resolve,25));
        return {returned, clicks:trace.clicks.slice(count-1)};
      });
      report('live-stall',recovery);
      assert.ok(recovery.clicks.length >= 4);
      assert.ok(recovery.clicks[1].time - recovery.clicks[0].time > .7,'stale beat skipped');
      for (const [i,event] of recovery.clicks.entries()) {
        if (i) assert.ok(event.time - recovery.clicks[i-1].time >= .299,'no catch-up burst');
      }
      return;
    }
    await button('Pause').click();
    await arm(delay);
    await button('Resume').click();
    await measure('resume');
    if (!lifecycle) return;

    for (const action of ['finish','switch','background','suspend']) {
      await button('Finish').click();
      await arm(0);
      await retry();
      await page.waitForFunction(() => trace.marks.length >= 1);
      if (action === 'finish') await button('Finish').click();
      if (action === 'switch') { await notesMode(page,'Options'); await notesMode(page,'Practice'); }
      if (action === 'background') await page.evaluate(() => {
        for (const hidden of [true,false]) {
          Object.defineProperty(document,'hidden',{configurable:true,value:hidden});
          document.dispatchEvent(new Event('visibilitychange'));
        }
        delete document.hidden;
      });
      if (action === 'suspend') await page.evaluate(() => audio.suspend());
      if (action !== 'finish') await button('Resume').waitFor();
      const trace = await page.evaluate(() => disarm());
      report(action,trace);
      assert.equal(trace.clicks.length,beats+1);
      assert.ok(trace.clicks.slice(1).every(c => c.cancelled < c.time),'cancel queued clicks');
      await arm(0);
      if (action === 'finish') await retry(); else await button('Resume').click();
      await measure(action + '-restart');
    }
  } catch (error) {
    report('failure',await page.evaluate(() => window.trace));
    throw error;
  } finally {
    await page.close();
    assert.deepEqual(errors,[]);
  }
}

if (import.meta.main) {
  const engine = process.env.TUNO_BROWSER || 'chromium';
  const browser = await ({chromium,firefox,webkit})[engine].launch();
  const host = await hostBuild();
  try {
    const cases = [
      {beats:3,bpm:80,delay:170},
      {beats:1,bpm:30,delay:0},
      {beats:2,bpm:60,delay:50},
      {beats:4,bpm:120,delay:100,lifecycle:true},
      {beats:2,bpm:150,delay:250,activation:500},
      {beats:1,bpm:150,delay:500},
      {beats:2,bpm:120,delay:500,silent:true},
      {beats:1,bpm:150,delay:170,unavailable:true},
      ...(engine === 'chromium' ? [{beats:3,bpm:120,delay:170,cpu:4}] : []),
      {beats:3,bpm:150,delay:0,length:151},
    ];
    for (const options of cases) await run(browser,host.url,options);
  } finally { await browser.close(); await host.close(); }
}
