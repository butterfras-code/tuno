// Two real releases in the same class: pages and class servers of the previous release next to the candidate's.
// Starts its own local servers. Never contacts a hosted room.
//
//   npm run build:official
//   node classroom/mixed-version-rehearsal.mjs --previous <SHA> [--candidate <ref>] [--case <text>]
//   node classroom/mixed-version-rehearsal.mjs --releases   Lists the releases it knows.
//
// The named previous release is cached outside the checkout.
// The candidate is this checkout's dist/ and class server unless you name a ref. TUNO_BROWSER=firefox selects Firefox.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { openReleaseCache, releaseParts } from './release-cache.mjs';
import http from 'node:http';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { printedNote, answerName, startPractice } from '../scripts/notes-setup-helpers.mjs';
import { chromium, firefox } from '../scripts/test-browsers.mjs';
import { gameNotes } from '../src/apps/tunotes/arcade-sharing.ts';
import { keySignature, pitchLabel } from '../src/apps/tunotes/domain/notation.ts';
import { defaultPreset, normalizePreset } from '../src/apps/tunotes/domain/presets.ts';
import { defaultTimed } from '../src/apps/tunotes/engine/challenge.ts';
import { emptySnapshot } from '../src/apps/tunotes/persistence/store.ts';
import { captureRange, notesAdapter } from '../src/apps/tunotes/sharing.ts';
import { activityUrl } from '../src/shared/sharing/activity-link.ts';
import { Activity, defaultPreferences } from '../src/apps/rhythm-walk/activity.ts';
import { generateExercise, defaultGeneration } from '../src/apps/rhythm-walk/shared/generation.ts';
import { applyTeachingPreset, teachingPresets } from '../src/apps/rhythm-walk/shared/teaching-presets.ts';
import { captureRhythm } from '../src/apps/rhythm-walk/sharing.ts';

const root = path.resolve(import.meta.dirname, '..');
const baseline = JSON.parse(readFileSync(path.join(root, 'tests/fixtures/classroom/baseline-82e9a5a.json'), 'utf8'));
const { values: options } = parseArgs({ options: { previous: { type: 'string' }, candidate: { type: 'string' }, case: { type: 'string', default: '' }, releases: { type: 'boolean' } } });
const run = (command, args, cwd = root) => execFileSync(command, args, { cwd, stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 28 });

// Pin expectations independently of what the pages or server actually send during the test.
const releases = new Map([
  // The recorded baseline predates format declarations and uses the original relay.
  [baseline.commit, []],
  // src/shared/classroom/formats.ts in this release declares these for both pages and the Worker.
  ['81ce5cad2840a948a6f3b630c97d7d0d03f322d0', ['range-collection-1', 'team-survival-1', 'uncommon-names-1', 'level-meter-1']],
  // The same file there. This class server still took E♯, B♯, C♭ and F♭ out of tuNotes launches and refused note choices.
  ['5da12f43c13c26e350f92e6ba7bd716269339823', ['range-collection-1', 'uncommon-names-1', 'team-survival-1', 'level-meter-1', 'chromatic-solfege-1']],
  // The same file there. It also reads version 2 ranges, and is the first with sending.ts.
  ['5fbe8726e868d3005f652fa246ed944ad99997ab', ['range-collection-1', 'range-collection-2', 'uncommon-names-1', 'team-survival-1', 'level-meter-1', 'chromatic-solfege-1']],
  // The same file there. It adds trombone slide positions and Mutt Merge's beats goal.
  ['1f0f8a19c7005f70031825f6dc51f2498aa65ebb', ['range-collection-1', 'range-collection-2', 'uncommon-names-1', 'team-survival-1', 'level-meter-1', 'chromatic-solfege-1', 'slide-positions-1', 'merge-beats-1']],
  // The same file and the same class server as 1f0f8a19.
  ['fa07cba401528a47cc1640795fa7e934fa063951', ['range-collection-1', 'range-collection-2', 'uncommon-names-1', 'team-survival-1', 'level-meter-1', 'chromatic-solfege-1', 'slide-positions-1', 'merge-beats-1']],
  // The same file and the same class server as fa07cba4.
  ['1e840b8e5acec3bdd3db552488aff93db561224c', ['range-collection-1', 'range-collection-2', 'uncommon-names-1', 'team-survival-1', 'level-meter-1', 'chromatic-solfege-1', 'slide-positions-1', 'merge-beats-1']],
  // The same file and the same class server as 1e840b8e.
  ['e2ee4e483170874638ca3be8a69ffba9f70fdc76', ['range-collection-1', 'range-collection-2', 'uncommon-names-1', 'team-survival-1', 'level-meter-1', 'chromatic-solfege-1', 'slide-positions-1', 'merge-beats-1']],
]);
if (options.releases) { console.log(JSON.stringify([...releases.keys()])); process.exit(); }
// These have sending.ts: their pages and class servers pass a whole key on. All the ones before shortened F♯ major.
const sendWhole = new Set(['5fbe8726e868d3005f652fa246ed944ad99997ab', '1f0f8a19c7005f70031825f6dc51f2498aa65ebb', 'fa07cba401528a47cc1640795fa7e934fa063951', '1e840b8e5acec3bdd3db552488aff93db561224c', 'e2ee4e483170874638ca3be8a69ffba9f70fdc76']);
if (!/^[0-9a-f]{8,40}$/i.test(options.previous ?? '')) throw Error('Pass --previous <release SHA> (8–40 hex digits), never a branch name.');
const matches = [...releases.keys()].filter(sha => sha.startsWith(options.previous.toLowerCase()));
if (matches.length !== 1) throw Error('Unknown or ambiguous previous release ' + options.previous + '. Check its class formats and add evidence to the releases table.');
const [previous] = matches;
const reads = format => releases.get(previous).includes(format);
const teamSurvival = reads('team-survival-1');
const sentWhole = sendWhole.has(previous);

const cache = process.env.TUNO_RELEASE_CACHE || path.join(tmpdir(), 'tuno-releases');
const resolveCommit = ref => run('git', ['rev-parse', '--verify', ref + '^{commit}']).toString().trim();
function release(session, sha) {
  const locks = new Map(releaseParts.map(part => [part, run('git', ['show', sha + ':' + path.posix.join(part, 'package-lock.json')])]));
  return session.release(sha, locks, work => {
    console.log('Building', sha.slice(0, 7));
    execFileSync('tar', ['x', '-C', work], { input: run('git', ['archive', sha]) });
  }, (source, dir) => {
    for (const name of ['package.json', 'package-lock.json']) writeFileSync(path.join(dir, name), readFileSync(path.join(source, name)));
    run('npm', ['ci', '--prefer-offline', '--no-audit', '--no-fund'], dir);
  }, work => run('npm', ['run', 'build:official'], work));
}
/** The candidate with everything in sending.ts turned off, as the release that stops sending would have it. */
function stoppedRelease(source) {
  const work = path.join(scratch, 'stopped'); mkdirSync(work);
  execFileSync('tar', ['x', '-C', work], { input: run('tar', ['c', ...['node_modules', 'dist', '.git', '.wrangler'].map(name => '--exclude=' + name), '.'], source) });
  for (const part of releaseParts) symlinkSync(path.join(source, part, 'node_modules'), path.join(work, part, 'node_modules'));
  const file = path.join(work, 'src/shared/sharing/sending.ts'), text = readFileSync(file, 'utf8'), off = text.replace(/^(  (?:completeKeys|noteChoices|doubles)): true,$/gm, '$1: false,');
  assert.equal(off.match(/: false,$/gm).length, 4); writeFileSync(file, off);
  run('npm', ['run', 'build:official'], work); return work;
}
const freePort = () => new Promise(resolve => { const server = net.createServer().listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close(() => resolve(port)); }); });
async function classServer(folder, state, readerFd) {
  const port = await freePort();
  const child = spawn('./node_modules/.bin/wrangler', ['dev', '--assets', '../dist/hosted', '--port', String(port), '--inspector-port', '0', '--persist-to', state],
    // A detached server can outlive its parent. Keep its cache lease until it exits.
    { cwd: path.join(folder, 'classroom'), detached: true, stdio: ['ignore', 'pipe', 'pipe', readerFd],
      env: { ...process.env, CI: '1', MINIFLARE_CACHE_DIR: path.join(state, 'miniflare-cache'), WRANGLER_SEND_METRICS: 'false' } });
  let log = ''; for (const stream of [child.stdout, child.stderr]) stream.on('data', data => { log += data; });
  for (const start = Date.now(); ; await delay(150)) {
    if (await fetch(`http://localhost:${port}/class-api/none`).then(response => response.status === 404, () => false)) break;
    if (Date.now() - start > 40_000) throw Error('Class server did not start\n' + log);
  }
  return { port, stop: () => new Promise(resolve => { child.on('exit', resolve); try { process.kill(-child.pid, 'SIGTERM'); } catch { resolve(); } setTimeout(resolve, 4000).unref(); }) };
}
/** One address, like tuno.cc. A cookie decides which release of the site this browser gets, so an update can reach one student at a time. */
async function site(folders, server) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
  const state = { server };
  const forward = request => { const host = 'localhost:' + state.server.port; return { ...request.headers, host, ...(request.headers.origin ? { origin: 'http://' + host } : {}) }; };
  const listener = http.createServer((request, response) => {
    const url = new URL(request.url, 'http://localhost');
    if (url.pathname.startsWith('/class-api/')) {
      const upstream = http.request({ host: '127.0.0.1', port: state.server?.port ?? 1, method: request.method, path: request.url, headers: state.server ? forward(request) : {} }, reply => { response.writeHead(reply.statusCode, reply.headers); reply.pipe(response); });
      upstream.on('error', () => { response.statusCode = 503; response.end(); }); request.pipe(upstream); return;
    }
    const folder = folders[/site=(previous|stopped)/.exec(request.headers.cookie ?? '')?.[1] ?? 'candidate'];
    const file = path.join(folder, 'dist/hosted', path.normalize(decodeURIComponent(url.pathname)), url.pathname.endsWith('/') ? 'index.html' : '');
    try { response.setHeader('Content-Type', types[path.extname(file)] ?? 'application/octet-stream'); response.setHeader('Cache-Control', 'no-cache'); response.end(readFileSync(file)); }
    catch { response.statusCode = 404; response.end('Not found'); }
  });
  listener.on('upgrade', (request, socket, head) => {
    if (!state.server) return socket.destroy();
    const upstream = net.connect(state.server.port, '127.0.0.1', () => {
      upstream.write(`${request.method} ${request.url} HTTP/1.1\r\n` + Object.entries(forward(request)).map(([name, value]) => `${name}: ${value}\r\n`).join('') + '\r\n');
      upstream.write(head); upstream.pipe(socket); socket.pipe(upstream);
    });
    for (const [end, other] of [[upstream, socket], [socket, upstream]]) { end.on('error', () => other.destroy()); end.on('close', () => other.destroy()); }
  });
  await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
  return { url: 'http://localhost:' + listener.address().port, state, close: () => { listener.closeAllConnections(); listener.close(); } };
}

// ---- People in the class ----
const browser = await ({ chromium, firefox })[process.env.TUNO_BROWSER || 'chromium'].launch();
const range = captureRange(defaultPreset, false, false);
const cFlat = normalizePreset({ id: 'custom-flat', name: 'C♭ major', clef: 'treble', range: ['C4', 'C5'], content: 'lines-and-spaces', key: keySignature('Cb'), accidentals: 'key-only' });
/** F♯ major whole, with E♯, and one added note: both formats that a class can get since sending.ts. */
const choices = normalizePreset({ id: 'custom-choices', name: 'My F♯', clef: 'treble', range: ['F#4', 'F#5'], content: 'lines-and-spaces', key: keySignature('F#'), accidentals: 'key-only', collection: { version: 1, linked: true, include: ['G'], exclude: [] } });
const whole = 'F♯4 G4 G♯4 A♯4 B4 C♯5 D♯5 E♯5 F♯5 G5';
const teaching = preset => ({ 'tunotes:data:v1': JSON.stringify({ ...emptySnapshot(), customPresets: [choices, fSharp].map(({ pool, version, ...source }) => source), configuration: { ...emptySnapshot().configuration, presetId: preset.id } }) });
const fSharp = normalizePreset({ id: 'custom-sharp', name: 'F♯ major', clef: 'treble', range: ['F4', 'F5'], content: 'lines-and-spaces', key: keySignature('F#'), accidentals: 'key-only' });
const settings = mode => ({ mode, ranges: [range], pace: 'instant', intro: false, rules: defaultTimed, format: 'turns' });
const chosen = mode => ({ ...settings(mode), ranges: [captureRange(choices, false, true)] });
const practice = { activity: 'practice', rangePolicy: 'assigned', settings: settings('practice') };
const survival = { activity: 'hot-dog', rangePolicy: 'personal', collective: true, settings: { players: 2, seats: [{ ...gameNotes(defaultPreset, 'names'), instrument: '' }], showKeySignature: false, speed: 'Steady' } };
const saysCFlat = { activity: 'memory', rangePolicy: 'assigned', settings: { range: gameNotes(cFlat, 'names'), showKeySignature: false, micOffset: '0' } };
const uil3 = { ...applyTeachingPreset(defaultGeneration(), teachingPresets[2]).settings, meters: ['3/4'] };
const threeFour = () => captureRhythm(new Activity({ ...defaultPreferences(), generation: uil3 }, generateExercise(uil3)));
const btn = (page, name) => page.getByRole('button', { name, exact: true });

function people(host) {
  const contexts = [];
  async function person(version, { of } = {}) {
    const context = of ? of.context() : await browser.newContext({ viewport: { width: 1366, height: 650 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    if (!of) {
      contexts.push(context);
      await context.addInitScript(range => {
        if (!localStorage.getItem('tunotes:class-personal-range')) localStorage.setItem('tunotes:class-personal-range', range);
        window.WebSocket = class extends WebSocket { constructor(...args) { super(...args); window.socket = this; this.addEventListener('message', event => { const data = JSON.parse(event.data); if (data.role) { window.view = data; (window.views ??= []).push(data); } if (data.error) window.told = data.error; }); } };
      }, JSON.stringify(range));
    }
    const page = await context.newPage(); page.setDefaultTimeout(12_000); page.errors = [];
    page.on('pageerror', error => page.errors.push(error.message));
    page.gets = version => context.addCookies([{ name: 'site', value: version, url: host.url }]);
    if (version) await page.gets(version);
    return page;
  }
  return {
    person, contexts,
    async room(version) {
      const teacher = await person(version); await teacher.goto(host.url); await btn(teacher, 'Start class').click();
      await teacher.waitForFunction(() => window.view?.projector);
      const code = await teacher.evaluate(() => JSON.parse(sessionStorage.getItem('tuno.class.seat')).code), key = await teacher.evaluate(() => view.projector);
      // A late arrival can leave /join/ as soon as the first view arrives. Read the name only in a stable lobby.
      const enter = page => page.goto(`${host.url}/join/?room=${code}`);
      const join = async page => {
        await enter(page);
        await page.waitForFunction(() => window.view?.name);
        return page.evaluate(() => view.name);
      };
      const wall = page => page.goto(`${host.url}/class/?room=${code}&display#${key}`);
      return { teacher, enter, join, wall };
    },
    done: () => Promise.all(contexts.map(context => context.close().catch(() => {}))),
  };
}
const send = (page, action, extra = {}) => page.evaluate(([action, extra]) => socket.send(JSON.stringify({ action, round: view.round, ...extra })), [action, extra]);
async function launch(teacher, message) {
  const round = await teacher.evaluate(() => { window.told = undefined; return view.round; });
  await send(teacher, 'launch', { closeCurrent: !!await teacher.evaluate(() => view.open), ...message });
  // An old page can still be receiving a refresh notice about the round before. That is no answer to this launch.
  await teacher.waitForFunction(round => window.view?.round !== round || window.told && !/to show the class activity/.test(window.told), round);
  return teacher.evaluate(round => view.round === round || view.classMode?.held ? window.told : undefined, round);
}
const host = page => new URL(page.url()).origin;
/** Reads the printed note and answers it, the way a student would. */
async function plays(page, notes = 3, allowed) {
  await btn(page, 'Begin').click();
  for (let i = 0; i < notes; i++) {
    const note = await printedNote(page); if (allowed) assert.ok(allowed.split(' ').includes(note), note);
    await page.locator('.answers:visible').getByRole('button', { name: answerName(note), exact: true }).first().click();
  }
  await page.locator('#practice-counts').filter({ hasText: `${notes} correct / ${notes} attempts` }).waitFor();
}
/** What nobody may see: a relay without a note, a blank page, music in a message this page cannot read. */
// One check on the settled page, because old pages move between addresses first.
const waitsKindly = page => page.waitForFunction(() => {
  const text = document.body?.innerText ?? '';
  return /^.(?:class|join)/.test(location.pathname) && /Refresh this page to join in|Join my class|Try again/.test(text) && /Your place is saved/.test(text) &&
    /Practice while you wait/.test(text) && window.view && !/"(?:relay|arcade|notes|prompt)":/.test(JSON.stringify(view));
});
/** The activity's own page, opened by the same student. */
const rejoined = (page, name) => page.waitForFunction(name => location.pathname === '/notes/' && window.view?.classMode?.relay && view.name === name, name);
const inRelay = page => btn(page, 'I’m ready').waitFor();
const connected = (teacher, count) => teacher.waitForFunction(count => view.roster.filter(seat => seat.connected !== false).length === count && view.roster.length === count, count);

// With two players each gets a first turn. Check the point on both sides of the socket.
async function scoreTurn(teacher, player, partner) {
  await Promise.all([player, partner].map(page => btn(page, 'I’m ready').click()));
  await teacher.waitForFunction(() => view.classMode.relay.ready.length === 2);
  await send(teacher, 'relayStart', { cap: 3 });
  const turn = player.locator('[data-mode="turn"]');
  await turn.waitFor();
  const note = await printedNote(player, '[data-mode="turn"] .staff');
  await btn(turn, answerName(note)).first().click();
  await player.waitForFunction(() => window.view?.classMode?.relay?.self?.points === 1);
  const name = await player.evaluate(() => view.name);
  await teacher.waitForFunction(name => view.classMode.relay.roster[name]?.points === 1, name);
}

async function playCFlat(page) {
  await page.waitForFunction(() => location.search.includes('game=memory') && window.view?.classMode?.arcade?.range.notes.includes('C♭4') && document.querySelector('.memory-view'));
  assert.deepEqual(await page.evaluate(() => view.classMode.arcade.range.notes), saysCFlat.settings.range.notes);
  // Draw the first pitch so a game that silently drops uncommon names cannot pass by chance.
  await page.evaluate(() => { Math.random = () => 0; });
  await btn(page, 'Start game').click();
  await page.locator('.memory-staff .notehead').waitFor();
  assert.equal(await printedNote(page, '.memory-staff .staff'), 'C♭4');
  await page.locator('.memory-view[data-phase="response"]').waitFor();
  // A finished round shows for less than a second and then the next note comes. On a busy computer that can pass between
  // the press and the next look from outside, so the page itself keeps what came after the press.
  await page.evaluate(() => {
    const game = document.querySelector('.memory-view');
    window.afterwards = [];
    new MutationObserver(() => window.afterwards.push(game.dataset.phase)).observe(game, { attributeFilter: ['data-phase'] });
  });
  await btn(page.locator('.memory-play'), answerName('C♭4')).and(page.locator('[data-repeat="false"]')).click();
  assert.equal(await page.waitForFunction(() => window.afterwards.find(phase => phase !== 'response')).then(handle => handle.jsonValue()), 'complete', 'C♭ is the right answer');
}

async function submitCount(page, round) {
  await page.waitForFunction(round => location.pathname === '/rhythm/' && window.view?.round === round && document.querySelector('.count-slot'), round);
  const exercise = await page.evaluate(() => view.exercise);
  assert.deepEqual(exercise.preferences.generation.meters, ['3/4']);
  assert.ok(exercise.preferences.generation.figureProfile);
  assert.ok(exercise.score.measures.length && exercise.score.measures.every(bar => bar.meter.join('/') === '3/4'));
  await page.locator('.count-slot').first().click();
  await page.keyboard.press('1');
  await btn(page, 'Submit').click();
  await page.waitForFunction(round => window.view?.round === round && view.revision === 1 && Object.values(view.accepted.counts).includes('1'), round);
}

// ---- Cases ----
const cases = {
  async 'ordinary activities: nobody notices the release'({ room, person }) {
    const { teacher, join, wall } = await room('candidate'), [old, current, display] = await Promise.all([person('previous'), person('candidate'), person('previous')]);
    await Promise.all([join(old), join(current), wall(display)]);
    assert.equal(await launch(teacher, practice), undefined); await Promise.all([old, current].map(page => plays(page)));
    await launch(teacher, { ...practice, activity: 'challenge', settings: settings('challenge'), collective: true });
    await Promise.all([old, current].map(page => page.locator('.class-staff .staff').waitFor()));
    await launch(teacher, { activity: 'metronome', settings: baseline.activities.metronome.examples[0] });
    await Promise.all([old, current, display].map(page => page.waitForFunction(() => location.pathname.startsWith('/tempo') || location.pathname.startsWith('/tune'))));
    await launch(teacher, { activity: 'rhythm', exercise: baseline.activities.rhythm.examples[0] });
    await Promise.all([old, current].map(page => btn(page, 'Submit').or(page.getByRole('button', { name: /^(Submit|Send)/ })).first().waitFor()));
    for (const page of [old, current, display]) assert.equal(await page.evaluate(() => window.told), undefined);
    return [teacher, old, current, display];
  },
  async 'Team Survival: reconnect on the same seat'({ room, person }) {
    const { teacher, join, wall } = await room('candidate'), [old, a, b, display] = await Promise.all([person('previous'), person('candidate'), person('candidate'), person('previous')]);
    const [name] = await Promise.all([join(old), join(a), join(b), wall(display)]);
    if (teamSurvival) {
      assert.equal(await launch(teacher, survival), undefined);
      await Promise.all([inRelay(old), inRelay(a), inRelay(b), display.waitForFunction(() => window.view?.classMode?.relay)]);
      await old.reload(); await rejoined(old, name); await connected(teacher, 3);
      await scoreTurn(teacher, old, a);
      await display.waitForFunction(() => window.view?.classMode?.relay?.sides.some(side => side.points === 1));
      return [teacher, old, a, b, display];
    }
    await launch(teacher, survival); await Promise.all([inRelay(a), inRelay(b), waitsKindly(old)]);
    await display.waitForFunction(() => /Refresh this page to show the class activity/.test(document.body.innerText));
    await btn(a, 'I’m ready').click(); await btn(b, 'I’m ready').click(); await teacher.waitForFunction(() => view.classMode.relay.ready.length === 2);
    await send(teacher, 'relayStart', { cap: 3 }); await teacher.waitForFunction(() => view.classMode.relay.phase === 'playing');
    // Reconnects keep the seat and the explanation. The relay goes on for the others.
    await old.evaluate(() => socket.close()); await delay(900); await waitsKindly(old);
    assert.equal(Object.keys(await teacher.evaluate(() => view.classMode.relay.roster)).includes(name), false);
    // The student refreshes, as asked, once the release has reached this device.
    await old.gets('candidate'); await old.reload(); await rejoined(old, name); await connected(teacher, 3);
    await display.gets('candidate'); await display.reload(); await display.waitForFunction(() => window.view?.classMode?.relay);
    await launch(teacher, survival); await inRelay(old);
    return [teacher, old, a, b, display];
  },
  async 'Team Survival: the launch itself updates a page left open since before the release'({ room, person }) {
    const { teacher, join, wall } = await room('candidate'), [asleep, current, display] = await Promise.all([person('previous'), person('candidate'), person('previous')]);
    const [name] = await Promise.all([join(asleep), join(current), wall(display)]);
    await Promise.all([asleep.gets('candidate'), display.gets('candidate')]); // Released while the class waits.
    await launch(teacher, survival); await Promise.all([inRelay(asleep), inRelay(current)]); await display.waitForFunction(() => window.view?.classMode?.relay);
    await rejoined(asleep, name); await connected(teacher, 2);
    await scoreTurn(teacher, asleep, current);
    return [teacher, asleep, current, display];
  },
  async 'Team Survival: late arrival on an old page, then the next activity takes everyone along'({ room, person }) {
    const { teacher, enter, join } = await room('candidate'), [a, b, late] = await Promise.all([person('candidate'), person('candidate'), person('previous')]);
    await Promise.all([join(a), join(b)]); await launch(teacher, survival); await Promise.all([a, b].map(async page => { await inRelay(page); await btn(page, 'I’m ready').click(); }));
    await teacher.waitForFunction(() => view.classMode.relay.ready.length === 2); await send(teacher, 'relayStart', { cap: 0 });
    await enter(late);
    if (teamSurvival) await late.getByText('Join the next round', { exact: true }).waitFor();
    else await waitsKindly(late);
    await connected(teacher, 3);
    if (teamSurvival) {
      assert.equal(await launch(teacher, survival), undefined);
      await scoreTurn(teacher, late, a);
    }
    await launch(teacher, practice); await Promise.all([a, b, late].map(page => plays(page)));
    return [teacher, a, b, late];
  },
  async 'C♭ major by note names: an old page never plays a shortened game'({ room, person }) {
    const { teacher, join } = await room('candidate'), [old, current] = await Promise.all([person('previous'), person('candidate')]);
    await Promise.all([join(old), join(current)]); await launch(teacher, saysCFlat);
    await Promise.all([playCFlat(current), reads('uncommon-names-1') ? playCFlat(old) : waitsKindly(old)]);
    return [teacher, old, current];
  },
  async 'UIL III in 3/4: every round stays in 3/4'({ room, person }) {
    const { teacher, join, wall } = await room('candidate'), [old, current, display] = await Promise.all([person('previous'), person('candidate'), person('previous')]);
    const [name] = await Promise.all([join(old), join(current), wall(display)]);
    const supported = reads('level-meter-1');
    for (let i = 0; i < 2; i++) {
      assert.equal(await launch(teacher, { activity: 'rhythm', exercise: threeFour() }), undefined);
      const round = await teacher.evaluate(() => view.round);
      await Promise.all([submitCount(current, round), supported ? submitCount(old, round) : waitsKindly(old)]);
      await teacher.waitForFunction(count => view.roster.filter(seat => seat.submitted).length === count, supported ? 2 : 1);
      if (supported) await display.waitForFunction(round => window.view?.round === round && view.exercise?.score.measures.every(bar => bar.meter.join('/') === '3/4'), round);
      else {
        assert.equal(await old.evaluate(() => JSON.stringify(view).includes('figureProfile')), false);
        await display.waitForFunction(() => /Refresh this page to show the class activity/.test(document.body.innerText));
      }
    }
    if (!supported) {
      await old.gets('candidate'); await old.reload(); await submitCount(old, await teacher.evaluate(() => view.round));
      assert.equal(await old.evaluate(() => view.name), name);
    }
    assert.equal(await launch(teacher, { activity: 'rhythm', exercise: baseline.activities.rhythm.examples[0] }), undefined);
    await display.waitForFunction(round => window.view?.round === round && view.exercise, await teacher.evaluate(() => view.round));
    return [teacher, old, current, display];
  },
  async 'a previous teacher page keeps its class through a relay and rollback'({ room, person }) {
    const { teacher, enter, join } = await room('previous'), student = await person('candidate'); await join(student);
    await launch(teacher, practice); await plays(student);
    const response = await launch(teacher, survival);
    if (teamSurvival) assert.equal(response, undefined);
    else {
      assert.match(response ?? '', /Refresh this page, then start the activity again/);
      assert.equal(await student.evaluate(() => view.classMode.mode), 'practice');
      await teacher.gets('candidate'); await teacher.reload(); await teacher.waitForFunction(() => window.view?.roster?.length === 1);
      assert.equal(await launch(teacher, survival), undefined);
    }
    await inRelay(student);
    const partner = await person('candidate'); await enter(partner); await inRelay(partner);
    await scoreTurn(teacher, student, partner);
    // Back on the previous site with the relay open: the supported rollback. The class and its controls stay.
    await teacher.gets('previous'); await teacher.reload(); await teacher.waitForFunction(() => window.view?.roster?.length === 2);
    assert.equal(await launch(teacher, practice), undefined); await btn(student, 'Begin').waitFor();
    return [teacher, student, partner];
  },
  async 'a whole range with note choices: everyone who can read it gets all of it'({ room, person }) {
    const { teacher, enter, join, wall } = await room('candidate'), [old, current, late, display] = await Promise.all([person('previous'), person('candidate'), person('previous'), person('previous')]);
    const [name] = await Promise.all([join(old), join(current), wall(display)]), able = reads('range-collection-1') && reads('uncommon-names-1');
    const pool = page => page.waitForFunction(() => window.view?.classMode?.notes?.ranges[0].pool.join(' ')).then(handle => handle.jsonValue());
    for (const mode of ['practice', 'challenge']) {
      assert.equal(await launch(teacher, { activity: mode, rangePolicy: 'assigned', collective: mode === 'challenge', settings: chosen(mode) }), undefined);
      assert.equal(await pool(current), whole);
      if (able) assert.equal(await pool(old), whole); else { await waitsKindly(old); await display.waitForFunction(() => /Refresh this page to show the class activity/.test(document.body.innerText)); }
      if (mode === 'practice') await Promise.all([plays(current, 8, whole), able && plays(old, 8, whole)]);
    }
    await enter(late); if (able) assert.equal(await pool(late), whole); else await waitsKindly(late);
    // A second tab of the teacher that is still the previous release keeps the class.
    const tab = await person(undefined, { of: teacher }); await tab.gets('previous'); await tab.goto(host(teacher) + '/notes/'); await teacher.gets('candidate');
    await connected(teacher, 3);
    if (!able) {
      await old.gets('candidate'); await old.reload(); assert.equal(await pool(old), whole); await old.waitForFunction(name => window.view?.name === name, name); await connected(teacher, 3);
    }
    assert.equal(await launch(teacher, practice), undefined); await plays(current);
    return [teacher, old, current, late, display, tab];
  },
  async 'each student’s own range: a teacher’s range that a page cannot read holds no student'({ room, person }) {
    const { teacher, join, wall } = await room('candidate'), [old, current, display] = await Promise.all([person('previous'), person('candidate'), person('previous')]);
    await Promise.all([join(old), join(current), wall(display)]);
    assert.equal(await launch(teacher, { activity: 'practice', rangePolicy: 'personal', settings: chosen('practice') }), undefined);
    await Promise.all([old, current].map(async page => {
      await page.waitForFunction(() => location.pathname === '/notes/' && window.view?.classMode?.notes);
      await page.locator('.notes-workspace-header').filter({ hasText: 'Your range · ' + defaultPreset.name }).waitFor(); await plays(page, 3, defaultPreset.pool.map(pitchLabel).join(' '));
    }));
    assert.equal(await teacher.evaluate(() => view.roster.some(seat => seat.held)), false);
    return [teacher, old, current, display];
  },
  async 'a link with note choices: opened whole, or refused in words'({ room, person }) {
    const { teacher } = await room('candidate'), [old, current] = await Promise.all([person('previous'), person('candidate')]);
    const link = await activityUrl(host(teacher), notesAdapter, chosen('practice'));
    await Promise.all([old, current].map(page => page.goto(link)));
    const opens = async page => { await startPractice(page); const note = await printedNote(page); assert.ok(whole.split(' ').includes(note), note); };
    await opens(current);
    if (reads('range-collection-1')) await opens(old);
    else { await old.getByText(/Shared activity could not be loaded/).first().waitFor(); assert.equal(await old.locator('.staff:visible').count(), 0); }
    return [teacher, old, current];
  },
  async 'a previous teacher page still sends what it says, on the new class server'({ room, person }) {
    const { teacher, join } = await room('previous'), student = await person('candidate'); await join(student);
    await teacher.evaluate(local => { for (const [key, value] of Object.entries(local)) localStorage.setItem(key, value); }, teaching(fSharp)); await teacher.goto(host(teacher) + '/notes/');
    if (reads('uncommon-names-1')) { await btn(teacher, 'Live together').click(); await btn(teacher, 'Start with class').click(); await btn(teacher, 'Start round').click(); }
    // The baseline has no E♯ in Practice, so this is the whole range as that page builds it.
    else { await teacher.waitForFunction(() => window.view?.roster); const own = captureRange(fSharp, false, true); assert.equal(await launch(teacher, { ...practice, collective: true, settings: { ...settings('practice'), ranges: [{ ...own, pool: own.pool.filter(note => note !== 'E♯5') }] } }), undefined); }
    const pool = await student.waitForFunction(() => window.view?.classMode?.notes?.ranges[0].pool.join(' ')).then(handle => handle.jsonValue());
    assert.equal(pool, sentWhole ? 'F♯4 G♯4 A♯4 B4 C♯5 D♯5 E♯5 F♯5' : 'F♯4 G♯4 A♯4 B4 C♯5 D♯5 F♯5', 'the range as that release sends it');
    await student.locator('.class-staff .staff').waitFor();
    // The candidate's page replaces it and sends the key whole.
    await teacher.gets('candidate'); await teacher.reload(); await teacher.waitForFunction(() => window.view?.roster);
    assert.equal(await launch(teacher, { ...practice, settings: chosen('practice') }), undefined); await plays(student, 5, whole);
    return [teacher, student];
  },
  async 'new teacher page, old class server: a range it would shorten is refused until the server is updated'({ room, person, swap }) {
    const { teacher, join } = await room('candidate'), student = await person('candidate'); await join(student);
    await teacher.evaluate(local => { for (const [key, value] of Object.entries(local)) localStorage.setItem(key, value); }, teaching(fSharp)); await teacher.goto(host(teacher) + '/notes/');
    await btn(teacher, 'Live together').click();
    // Only a server that would shorten the range has to be waited for.
    if (sentWhole) {
      await btn(teacher, 'Start with class').click(); await btn(teacher, 'Start round').click();
      await student.waitForFunction(() => window.view?.classMode?.notes?.ranges[0].pool.includes('E♯5'));
    } else {
      await teacher.locator('.teacher-launch-summary').filter({ hasText: 'Class Mode is updating, so this range can’t be sent right now.' }).waitFor();
      assert.equal(await btn(teacher, 'Start with class').isDisabled(), true);
    }
    assert.equal(await launch(teacher, practice), undefined); await plays(student); // Ordinary ranges go on.
    await swap('candidate'); await teacher.waitForFunction(() => socket.readyState === 1 && view.classMode?.sends, undefined, { timeout: 25_000 });
    assert.equal(await launch(teacher, { ...practice, settings: { ...settings('practice'), ranges: [captureRange(fSharp, false, true)] } }), undefined);
    await student.waitForFunction(() => window.view?.classMode?.notes?.ranges[0].pool.includes('E♯5'), undefined, { timeout: 25_000 });
    return [teacher, student];
  },
  async 'sending turned off while a room is open: the round goes on, new ones are refused'({ room, person, swap }) {
    await swap('candidate');
    const { teacher, enter, join } = await room('candidate'), [current, old, late] = await Promise.all([person('candidate'), person('previous'), person('candidate')]), able = reads('range-collection-1') && reads('uncommon-names-1');
    const names = await Promise.all([join(current), join(old)]);
    assert.equal(await launch(teacher, { ...practice, collective: true, settings: chosen('practice') }), undefined);
    await current.locator('.class-staff .staff').waitFor(); if (!able) await waitsKindly(old);
    await swap('stopped'); await Promise.all([teacher, current, late].map(page => page.gets('stopped')));
    for (const page of [teacher, current]) await page.waitForFunction(() => socket.readyState === 1 && view.classMode?.prompt, undefined, { timeout: 25_000 });
    await teacher.waitForFunction(() => view.classMode.sends?.length === 0);
    await enter(late); await connected(teacher, 3);
    const before = await teacher.evaluate(() => view.classMode.prompt.id); await send(teacher, 'nextNote', { prompt: before });
    for (const page of [current, late, ...(able ? [old] : [])]) {
      await page.waitForFunction(id => window.view?.classMode?.prompt?.id > id, before, { timeout: 25_000 }); await page.locator('.class-staff .staff').waitFor();
      assert.equal(await page.evaluate(() => view.classMode.notes.ranges[0].pool.join(' ')), whole);
    }
    if (!able) await waitsKindly(old); // The gate stays.
    assert.deepEqual(await Promise.all([current, old].map(page => page.evaluate(() => view.name))), names);
    const round = await teacher.evaluate(() => view.round);
    assert.match(await launch(teacher, { ...practice, settings: chosen('practice') }) ?? '', /can’t be sent right now\. Choose another range\./); assert.equal(await teacher.evaluate(() => view.round), round);
    assert.equal(await launch(teacher, practice), undefined); await Promise.all([current, old, late].map(page => plays(page)));
    return [teacher, current, old, late];
  },
  async 'new site, old class server: ordinary activities keep working'({ room, person }) {
    const { teacher, join } = await room('candidate'), [current, old] = await Promise.all([person('candidate'), person('previous')]);
    await Promise.all([join(current), join(old)]); await launch(teacher, practice); await Promise.all([plays(current), plays(old)]);
    assert.equal(await launch(teacher, survival), undefined);
    if (teamSurvival) await scoreTurn(teacher, old, current);
    else await btn(current, 'Join my class').waitFor();
    await launch(teacher, practice); await btn(current, 'Begin').waitFor();
    return [teacher, current, old];
  },
  async 'class server updated and rolled back during an ordinary round'({ room, person, swap }) {
    const { teacher, join } = await room('candidate'), [current, old] = await Promise.all([person('candidate'), person('previous')]);
    const names = await Promise.all([join(current), join(old)]); await launch(teacher, { ...practice, collective: true });
    await Promise.all([current, old].map(page => page.locator('.class-staff .staff').waitFor()));
    for (const version of ['candidate', 'previous']) {
      await swap(version);
      for (const page of [teacher, current, old]) await page.waitForFunction(() => socket.readyState === 1 && view.classMode?.prompt, undefined, { timeout: 25_000 });
      await connected(teacher, 2);
      assert.deepEqual(await Promise.all([current, old].map(page => page.evaluate(() => view.name))), names, version);
      const before = await teacher.evaluate(() => view.classMode.prompt.id); await send(teacher, 'nextNote', { prompt: before });
      const { answer, id } = await teacher.waitForFunction(before => view.classMode.prompt.id !== before && view.classMode.prompt, before).then(handle => handle.jsonValue());
      await Promise.all([current, old].map(async page => { await page.waitForFunction(id => view.classMode.prompt.id === id, id); await page.locator('.answers:visible').getByRole('button', { name: answer, exact: true }).first().click(); }));
      await teacher.waitForFunction(() => view.roster.every(seat => seat.submitted));
    }
    return [teacher, current, old];
  },
};
const stopping = 'sending turned off while a room is open: the round goes on, new ones are refused';
const needsOldServer = new Set([stopping, 'new teacher page, old class server: a range it would shorten is refused until the server is updated', 'new site, old class server: ordinary activities keep working', 'class server updated and rolled back during an ordinary round']);

const scratch = mkdtempSync(path.join(tmpdir(), 'tuno-mixed-')), results = [], cleanup = [];
try {
  const candidate = options.candidate && resolveCommit(options.candidate);
  const session = openReleaseCache(cache, new Set([...releases.keys(), candidate]));
  cleanup.push(() => session.close());
  const folders = { previous: release(session, previous), candidate: candidate ? release(session, candidate) : root };
  session.start();
  const selected = Object.entries(cases).filter(([name]) => name.includes(options.case));
  if (selected.some(([name]) => name === stopping)) folders.stopped = stoppedRelease(folders.candidate);
  let shared;
  const servers = selected.some(([name]) => !needsOldServer.has(name)) ? (shared = await classServer(folders.candidate, path.join(scratch, 'shared'), session.readerFd)) : undefined;
  if (servers) cleanup.push(() => shared.stop());
  // More classes at once than this make Firefox miss its timeouts.
  const waiting = [...selected], next = async () => { for (let item; (item = waiting.shift());) await rehearse(item); };
  const rehearse = async ([name, check]) => {
    const started = Date.now(), own = needsOldServer.has(name), state = path.join(scratch, String(selected.findIndex(([other]) => other === name)));
    let host, group, server;
    try {
      server = own ? await classServer(folders.previous, state, session.readerFd) : shared;
      host = await site(folders, server); group = people(host);
      const swap = async version => { host.state.server = undefined; await server.stop(); server = await classServer(folders[version], state, session.readerFd); host.state.server = server; };
      const pages = await check({ ...group, swap });
      const broken = [...new Set(pages.flatMap(page => page.errors))]; assert.equal(broken.length, 0, 'script errors: ' + broken.join(' | '));
      results.push({ name, result: 'passed', seconds: (Date.now() - started) / 1000 });
    } catch (error) { results.push({ name, result: 'failed', reason: String(error.message ?? error).split('\n').slice(0, 4).join(' ').slice(0, 400) }); }
    finally { await group?.done(); host?.close(); if (own) await server?.stop(); }
  };
  await Promise.all(Array.from({ length: 6 }, next));
  const output = path.join(root, 'dist/validation/mixed-version'); mkdirSync(output, { recursive: true });
  const report = { previous, candidate: options.candidate ?? run('git', ['describe', '--always', '--dirty']).toString().trim(), browser: browser.browserType().name(), results };
  writeFileSync(path.join(output, `${report.browser}-${previous.slice(0, 8)}${options.candidate ? '-' + report.candidate.replace(/\W/g, '-') : ''}.json`), JSON.stringify(report, null, 2) + '\n');
  for (const { name, result, reason, seconds } of results) console.log(result === 'passed' ? '✔' : '✖', name, reason ?? `(${seconds.toFixed(0)} s)`);
  console.log(`Previous ${report.previous}, candidate ${report.candidate}: ${results.filter(item => item.result === 'passed').length} of ${results.length} cases passed.`);
  if (results.some(item => item.result !== 'passed')) process.exitCode = 1;
} finally { await browser.close(); for (const stop of cleanup.reverse()) await stop(); rmSync(scratch, { recursive: true, force: true }); }
