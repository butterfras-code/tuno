// Fixed loopback target. Run with local Wrangler on 8894, never a hosted room.
import assert from 'node:assert/strict';
import { chromium } from '../scripts/test-browsers.mjs';
import { Activity, defaultPreferences } from '../src/apps/rhythm-walk/activity.ts';
import { generateExercise } from '../src/apps/rhythm-walk/shared/generation.ts';
import { captureRhythm } from '../src/apps/rhythm-walk/sharing.ts';
import { initializeAnswer } from '../src/music/counting/answer.ts';

const preferences = defaultPreferences();
const activity = new Activity(preferences, generateExercise(preferences.generation));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({serviceWorkers:'block'});
  await page.route('**/*', route => new URL(route.request().url()).origin === 'http://127.0.0.1:8894'
    ? route.continue() : route.abort());
  await page.goto('http://127.0.0.1:8894/');
  const results = await page.evaluate(async ({exercise, answer}) => {
    const bytes = text => new TextEncoder().encode(text).length;
    const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
    async function until(done) {
      const start = performance.now();
      while (!done()) {
        if (performance.now() - start > 15000) throw Error('Room failed to converge');
        await delay(10);
      }
    }
    let joined = 0;
    async function room() {
      const code = Array.from(crypto.getRandomValues(new Uint8Array(6)), n => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n % 32]).join('');
      const path = '/class-api/' + code + '/';
      const stats = {http:0, commands:0, inboundBytes:0, frames:0, outboundBytes:0, max:{}, bursts:[]};
      async function post(action, token, body = {}) {
        stats.http++;
        const response = await fetch(path + action, {method:'POST', redirect:'error',
          headers:{Authorization:'Bearer ' + token, 'Content-Type':'application/json'}, body:JSON.stringify(body)});
        if (!response.ok) throw Error(action + ' ' + response.status);
        return response.json();
      }
      async function connect(role, token = crypto.randomUUID()) {
        const student = role === 'student';
        await post(student ? 'join?connect=1' : 'resume', token);
        stats.http++;
        const ws = new WebSocket('ws://127.0.0.1:8894' + path + 'live' + (student ? '?student=1' : ''), ['room', token]);
        const client = {send(action, extra = {}) {
          const data = JSON.stringify({action, round:client.state.round, ...extra});
          stats.commands++;
          stats.inboundBytes += bytes(data);
          ws.send(data);
        }};
        ws.onclose = event => client.closed = event.code;
        ws.onmessage = event => {
          const data = JSON.parse(event.data);
          if (data.role !== role || (role === 'projector' && (data.roster || data.name))) stats.invalid = true;
          client.state = data;
          const size = bytes(event.data);
          stats.frames++;
          stats.outboundBytes += size;
          stats.max[role] = Math.max(stats.max[role] ?? 0, size);
        };
        await until(() => client.state);
        return client;
      }
      const token = crypto.randomUUID();
      await post('create', token, exercise);
      const teacher = await connect('teacher', token);
      const projector = await connect('projector', await post('projector', crypto.randomUUID()));
      const students = await Promise.all(Array.from({length:30}, () => connect('student')));
      await until(() => projector.state.connected === 30 && teacher.state.roster.length === 30);
      joined++;
      await until(() => joined === 5);
      for (let round = 0; round < 6; round++) {
        if (round) {
          const previous = teacher.state.round;
          teacher.send('next', {exercise, closeCurrent:true});
          await until(() => teacher.state.round !== previous && [projector,...students].every(c => c.state.round === teacher.state.round));
        }
        for (const c of students) c.send('studentStatus', {status:'working'});
        for (const revision of [0,1]) {
          const start = performance.now();
          for (const c of students) c.send('submit', {revision, answer});
          await until(() => students.every(c => c.state.revision === revision + 1) && teacher.state.roster.every(s => s.submitted));
          stats.bursts.push(Math.round(performance.now() - start));
        }
      }
      teacher.send('end');
      await until(() => [teacher,projector,...students].every(c => c.closed === 4001));
      return stats;
    }
    return Promise.all(Array.from({length:5}, room));
  }, {exercise:captureRhythm(activity), answer:initializeAnswer(activity.countingPlan)});
  assert.equal(results.length,5);
  for (const row of results) {
    assert(!row.invalid);
    assert.equal(row.http,66);
    assert.equal(row.commands,546);
  }
  console.log(JSON.stringify(results));
} finally { await browser.close(); }
