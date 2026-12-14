// Local Wrangler rehearsal. Independent socket seats follow the teacher-ux fixture.
// Use relay-waits.mjs for repeatable multi-lap timing, independent of machine load.
import assert from 'node:assert/strict';
import { chromium } from '../scripts/test-browsers.mjs';

const base = 'http://localhost:8787';
const browser = await chromium.launch();
try {
  for (const size of [9, 15, 24, 35]) {
    const teacher = await browser.newPage({viewport:{width:1366,height:650}});
    const button = name => teacher.getByRole('button',{name, exact:true});
    await teacher.goto(base);
    await button('Start class').click();
    const join = await teacher.locator('.suite-menu-body a').getAttribute('href');
    await teacher.goto(base + '/notes/?game=hot-dog');
    await teacher.getByLabel('Note range on student devices').selectOption('assigned');
    await button('Open class relay').click();
    await button('Start round').click();
    const fixture = await browser.newPage();
    await fixture.goto(base);
    await fixture.evaluate(async ({code,size}) => {
      window.turns = [];
      window.seats = [];
      for (let i = 0; i < size; i++) {
        const token = crypto.randomUUID();
        const path = '/class-api/' + code;
        await fetch(path + '/join?connect=1',{method:'POST', headers:{Authorization:'Bearer ' + token}});
        const url = new URL(path + '/live?student=1', location.href);
        url.protocol = 'ws:';
        const ws = new WebSocket(url, ['room', token]);
        window.seats.push(ws);
        let ready = false, cue = 0, seen = 0, answered = 0;
        ws.onmessage = event => {
          const state = JSON.parse(event.data);
          const r = state.classMode?.relay;
          if (!r) return;
          const send = (action, data) => ws.send(JSON.stringify({action, round:state.round, turn:r.turn, ...data}));
          if (!ready) { ready = true; send('relayReady'); }
          if (state.name !== r.active) return;
          if (r.phase === 'cue' && cue !== r.turn) {
            cue = r.turn;
            send('relayCue');
          }
          if (r.phase !== 'playing') return;
          if (!r.confirmed && seen !== r.turn) {
            seen = r.turn;
            send('relaySeen');
          }
          if (!r.confirmed || answered === r.turn) return;
          answered = r.turn;
          window.turns.push({active:r.active, next:r.next, cycle:r.cycle, bpm:r.bpm, count:r.remaining.length});
          if (r.cycle !== 1) return;
          const n = r.note.pitch;
          const answer = n.letter + (n.accidental === 1 ? '♯' : n.accidental === -1 ? '♭' : '');
          setTimeout(() => send('relayAnswer', {answer, elapsed:Date.now()-r.opens}), r.opens + 200 - Date.now());
        };
        await new Promise(resolve => ws.addEventListener('open', resolve, {once:true}));
      }
    }, {code:new URL(join).searchParams.get('room'), size});
    await teacher.getByText(size + ' ready · ' + size + ' joined').waitFor();
    await button('Start relay').click();
    await fixture.waitForFunction(n => window.turns.length > n, size, {timeout:90000});
    const turns = await fixture.evaluate(() => window.turns);
    assert.equal(new Set(turns.map(t => t.active)).size, size);
    assert.equal(turns.at(-1).count, size);
    assert.equal(turns.at(-1).cycle, 2);
    for (let i=0; i<size; i++) assert.equal(turns[i].next, turns[i+1].active);
    console.log(size, 'seats passed one lap and wraparound;', turns[0].bpm, 'to', turns.at(-1).bpm, 'BPM');
    await fixture.close();
    await teacher.close();
  }
} finally { await browser.close(); }
