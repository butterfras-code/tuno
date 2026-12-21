import { celebrate } from './celebration.ts';
import { compare, contending, owed } from './survival.ts';
import { mountLandscape } from '../src/official/site/landscape.ts';
import { setTheme } from '../src/shared/theme/state.ts';
import { artwork } from './emblems.ts';
import { identities, type Lane } from './formats.ts';
import { double } from './finalists.ts';
import { mountGroup } from './group-student.ts';
import type { Parallel } from './parallel.ts';
import type { Settings } from './student.ts';
import { distance, leaders, rotationProgress, score, type setup } from './scenes.ts';

export type Role = 'Student' | 'Projector' | 'Teacher';
export interface Commands {
  sync(): boolean;
  refresh(): void;
  transport(): void;
  finish(): void;
  watch: boolean;
  change(p: Partial<typeof setup>): void;
  again(shuffle: boolean): void;
  join(team: number): void;
}
type Look = Settings & { design: string; role: Role; still: boolean; scene: string };
const colors = ['#007563', '#b34519', '#2358aa', '#b02058', '#7040a6', '#956000'];
const lights = ['#95ebcd', '#ffbd76', '#9ad7ff', '#ffacc4', '#d3beff', '#ffdc68'];
const tone = (i: number) => '--team:' + colors[i] + ';--light:' + lights[i];
const short = (i: number) => identities[i]!.split(' ')[1]!;
const name = (i: number) =>
  '<span class="club"><small>' + identities[i]!.split(' ')[0] + '</small>' + short(i) + '</span>';
const badge = (i: number) => '<span class="crest"><img alt="" src="' + artwork()[i] + '"></span>';
const button = (id: string) => document.getElementById(id) as HTMLButtonElement;
const el = (id: string) => document.getElementById(id)!;
function text(id: string, value: string) {
  const e = el(id);
  if (e.textContent !== value) e.textContent = value;
}
function clock(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
function time(m: Parallel) {
  const next = m.stage === 'Build' ? 120000 : m.stage === 'Survive' ? 240000 : m.stop;
  return next <= m.now && !m.end ? '→' : clock(next - m.now);
}
function stage(m: Parallel) {
  return m.stage === 'Double points' ? '2× points' : m.stage;
}
function pulse() {
  return (
    '<div class="beatstrip" aria-hidden="true">' +
    [1, 2, 3, 4].map((i) => '<b>' + i + '</b>').join('') +
    '</div>'
  );
}
function tick(m: Parallel) {
  const beat = m.grid.opens ? Math.floor((m.now - m.opens) / m.beat) : -1;
  document
    .querySelectorAll('.beatstrip b')
    .forEach((b, i) => b.classList.toggle('hit', i % 4 === beat && !m.end));
}
function shield(n: number) {
  return (
    '<span class="shields" aria-label="' +
    n +
    ' shields">' +
    [1, 2].map((i) => '<i class="' + (i <= n ? 'charged' : '') + '"></i>').join('') +
    '</span>'
  );
}
function banner() {
  return (
    '<div class="flags" aria-hidden="true">' +
    colors
      .concat(colors)
      .map(
        (c, i) =>
          '<i style="background:' +
          c +
          ';rotate:' +
          (i - 5.5) * -3 +
          'deg;translate:0 ' +
          (2 - Math.pow(i - 5.5, 2) * 0.14) +
          'vh"></i>',
      )
      .join('') +
    '</div>'
  );
}
function indicator(m: Parallel, l: Lane) {
  return m.timed
    ? l.score === 1
      ? 'pt'
      : 'pts'
    : m.stage === 'Build'
      ? l.build === 1
        ? 'note'
        : 'notes'
      : 'in';
}
function board(root: HTMLElement, m: Parallel) {
  const n = m.teams.length;
  root.classList.add('wall');
  root.style.setProperty('--count', String(n));
  root.innerHTML =
    banner() +
    '<div class="festival"><div class="dial"><strong id="phase" role="status"></strong><div id="stopwatch"></div>' +
    pulse() +
    '<div class="tempo"><span id="bpm"></span><div class="rail" role="progressbar" aria-label="Next tempo increase" aria-valuemin="0" aria-valuemax="100"><i></i></div></div></div>' +
    m.teams
      .map(
        (l) =>
          '<div class="lane" id="lane' +
          l.id +
          '" style="' +
          tone(l.id) +
          '"><div class="mark">' +
          badge(l.id) +
          name(l.id) +
          '</div><div class="digits"><strong></strong><small></small></div><div class="cast"><b></b><span></span></div><div class="reserve"></div><div class="crown">★</div></div>',
      )
      .join('') +
    '</div><div id="callout"></div>';
  const rail = root.querySelector<HTMLElement>('.rail i')!;
  let key = '';
  return () => {
    tick(m);
    const live = m.teams.filter((l) => (m.rules.survival ? contending(l) : l.live.length)).length;
    const id = [
      m.turn,
      m.now === 0,
      Math.ceil(m.now / 1000),
      m.end,
      ...m.teams.map((l) => score(m, l)),
      ...m.teams.map((l) => l.score),
      ...m.teams.map((l) => l.cheerUntil > m.now),
    ].join();
    if (key === id) return;
    key = id;
    root.classList.toggle('finale', m.stage === 'Showdown' || m.stage === 'Double points');
    const won = leaders(m);
    text('phase', m.end ? (won.length > 1 ? 'Shared win' : 'Winner') : stage(m));
    text('stopwatch', m.end ? '★' : time(m));
    text('bpm', m.end ? 'Final' : m.bpm + ' BPM');
    rail.style.width = rotationProgress(m) * 100 + '%';
    rail.parentElement!.setAttribute('aria-valuenow', String(Math.round(rotationProgress(m) * 100)));
    rail.parentElement!.title = 'Shared rotation toward ' + Math.min(m.bpm + 5, m.rules.maximum) + ' BPM';
    const spread = m.teams.map((l) => score(m, l)).sort((a, b) => b - a);
    const gap = spread[0]! - spread[1]!;
    const lead =
      won.length === 1
        ? short(won[0]!) +
          ' ' +
          (m.end
            ? 'wins'
            : m.rules.survival
              ? m.rules.survival.winner === 'Share'
                ? 'leads by share / points'
                : gap
                  ? 'leads by ' + gap
                  : 'leads on points'
              : gap
                ? 'leads by ' + gap
                : 'leads on shields')
        : m.end
          ? won.map(short).join(' + ')
          : 'Tied for first';
    text(
      'callout',
      m.end
        ? lead
        : lead +
            '   •   ' +
            (m.timed
              ? m.stage === 'Double points'
                ? 'Double points'
                : m.rules.series!.score === 'Double 30'
                  ? '2× in the final 30s'
                  : 'One point per note'
              : m.stage === 'Build'
                ? '15 notes per shield'
                : live + ' teams left') +
            (!m.timed && m.stage !== 'Showdown' ? '   •   ' + clock(m.stop - m.now) + ' max' : ''),
    );
    for (const l of m.teams) {
      const lane = el('lane' + l.id);
      lane.classList.toggle('top', won.includes(l.id));
      lane.classList.toggle(
        'gone',
        ((m.rules.survival ? !contending(l) : !l.live.length) && !m.end) ||
          (!!m.end && !won.includes(l.id)),
      );
      const num = lane.querySelector('strong')!,
        v = String(score(m, l));
      if (num.textContent !== v) {
        num.textContent = v;
        if (!root.classList.contains('still') && !matchMedia('(prefers-reduced-motion:reduce)').matches)
          num.animate([{ transform: 'scale(1.11)' }, { transform: 'scale(1)' }], { duration: 230 });
      }
      lane.querySelector('.digits small')!.textContent = indicator(m, l);
      const show = !!l.live.length && !m.end;
      lane.querySelector('.cast b')!.textContent = m.end
        ? won.includes(l.id)
          ? 'Winner'
          : ''
        : show
          ? (l.active?.p.name ?? '')
          : m.rules.survival && contending(l)
            ? 'Still in'
            : 'Sidelines';
      lane.querySelector('.cast span')!.textContent =
        show && m.upcoming(l) ? 'Next · ' + m.upcoming(l)!.p.name : '';
      lane.querySelector('.reserve')!.innerHTML = m.rules.survival
        ? '<b>' +
          l.score +
          ' pts</b><div class="chairs" aria-hidden="true">' +
          l.members.map((_, i) => '<i class="' + (i < score(m, l) ? 'filled' : '') + '"></i>').join('') +
          '</div>'
        : (m.timed ? '' : shield(l.shields)) + (l.cheerUntil > m.now ? ' Bravo!' : '');
    }
  };
}
function desk(root: HTMLElement, m: Parallel, c: Commands) {
  root.classList.add('desk');
  let previous = '';
  root.innerHTML =
    '<section><header><div><small>DIRECTOR  /  PRIVATE</small><h1 id="deskPhase"></h1></div><button id="go"></button><button id="finish">End round</button></header><div id="configure"><label>Game <select id="game"><option>Team Survival</option><option value="Relay">Team Relay</option><option>Hybrid</option></select></label><label>Teams <select id="count">' +
    [2, 3, 4, 5, 6].map((n) => '<option>' + n + '</option>').join('') +
    '</select></label><label>Assignment <select id="method"><option value="Random">Automatic</option><option value="Preference">Student choice</option><option value="Proficiency">Balanced by fluency</option></select></label><button id="shuffle">Shuffle</button><button id="balance">Rebalance</button></div><div id="overview"></div><div id="rosters">' +
    m.teams
      .map(
        (l) =>
          '<article style="' +
          tone(l.id) +
          '"><div>' +
          badge(l.id) +
          identities[l.id] +
          '<b id="count' +
          l.id +
          '"></b></div>' +
          l.members
            .map(
              (s) =>
                '<p>' +
                s.p.name +
                (s === m.human ? ' • You' : '') +
                '<span id="person' +
                m.seats.indexOf(s) +
                '"></span></p>',
            )
            .join('') +
          '</article>',
      )
      .join('') +
    '</div></section>';
  const select = (id: string, v: string, change: (v: string) => void) => {
    const node = el(id) as HTMLSelectElement;
    node.value = v;
    node.onchange = () => change(node.value);
  };
  select('game', m.rules.survival ? 'Team Survival' : m.timed ? 'Relay' : 'Hybrid', (v) =>
    c.change({ format: v as typeof setup.format }),
  );
  select('count', String(m.teams.length), (v) => c.change({ teams: Number(v) }));
  select('method', m.rules.assignment, (v) => c.change({ assignment: v as typeof setup.assignment }));
  button('shuffle').onclick = () => c.change({ draw: m.rules.series!.draw + 1 });
  button('balance').onclick = () => c.change({ assignment: 'Proficiency' });
  button('go').onclick = c.transport;
  button('finish').onclick = () => {
    const wasPlaying = button('go').textContent === 'Pause';
    if (wasPlaying) c.transport();
    if (confirm('End this round without naming a winner?')) c.finish();
    else if (wasPlaying) c.transport();
  };
  return (paused: boolean) => {
    const key = [
      paused,
      m.turn,
      Math.floor(m.now / 500),
      m.inputs.length,
      m.attempts.filter((t) => t.done).length,
    ].join();
    if (previous === key) return;
    previous = key;
    const ready = !m.now && paused;
    el('configure').hidden = !ready;
    text('go', ready ? 'Start round' : paused ? 'Resume' : 'Pause');
    text('deskPhase', stage(m) + '   ·   ' + time(m));
    const total = m.seats.length;
    let recovering = 0,
      check = 0,
      turns = 0;
    m.seats.forEach((s, i) => {
      const missed = m.opportunities.findLast(
        (t) => t.name === s.p.name && t.resolved !== undefined,
      )?.timeout;
      const wait = Math.floor((m.now - (s.lastEnd ?? 0)) / 1000);
      const misses =
        m.rules.survival && s.status === 'recovering'
          ? m.events.filter((e) => e.name === s.p.name && e.at >= s.cycle!.out && e.text === 'Recovery ×')
              .length
          : 0;
      const quiet = m.now - Math.max(s.lastMusic, s.lastEnd ?? 0) >= 45000;
      const help = m.rules.survival
        ? ['ready', 'recovering'].includes(s.status) && (quiet || misses >= 3)
        : s.status === 'ready' && (wait >= 45 || missed);
      if (help) check++;
      if (s.turns) turns++;
      if (s.status === 'recovering') recovering++;
      const node = el('person' + i);
      node.dataset.status = help ? 'check' : s.status;
      text(
        node.id,
        ready
          ? s.p.instrument
          : m.rules.survival && help
            ? misses >= 3
              ? 'Check · ' + misses + ' retries'
              : 'Check · 45s quiet'
            : m.rules.survival && s.status === 'ready' && owed(s)
              ? 'Back in line'
              : s.status === 'out'
                ? 'Sidelines'
                : s.status === 'eligible'
                  ? 'Earned return'
                  : s.status === 'recovering'
                    ? 'Recovery ' + (s.game?.correct ?? 0) + ' / 5'
                    : s.status === 'next'
                      ? 'Next'
                      : s.status === 'active'
                        ? 'Playing'
                        : (help ? 'Check · ' : 'Wait ') + wait + 's',
      );
    });
    for (const l of m.teams)
      text('count' + l.id, (m.rules.survival ? score(m, l) : l.live.length) + ' / ' + l.members.length);
    text(
      'overview',
      ready
        ? total +
            ' musicians   ·   60 BPM   ·   +5 each rotation   ·   ' +
            (m.rules.survival
              ? '5 minutes · ' +
                m.rules.cap +
                (m.rules.cap === 1 ? ' return · ' : ' returns · ') +
                (m.rules.survival.winner === 'Count' ? 'Most left' : 'Largest share') +
                ', then points'
              : m.timed
                ? '5 minutes'
                : 'Build → Survive → Showdown')
        : m.rules.survival
          ? [
              m.seats.filter((s) => s.status === 'active').length + ' playing',
              recovering + ' recovering',
              m.seats.filter(owed).length + ' earned, waiting',
              m.seats.filter((s) => s.status === 'out').length + ' sidelines',
              check + ' to check',
              turns + '/' + total + ' had a turn',
            ].join('   •   ')
          : turns +
            ' / ' +
            total +
            ' had a turn   •   ' +
            recovering +
            ' recovering   •   ' +
            check +
            ' to check (45s wait or last turn expired)',
    );
  };
}
function results(root: HTMLElement, m: Parallel, c: Commands, role: Role) {
  root.classList.add('recap');
  root.classList.remove('team-device', 'desk');
  const s = m.human!,
    l = m.bySeat.get(s)!,
    wins = m.winners.map(Number),
    won = wins.includes(l.id);
  const personal = m.opportunities.filter((t) => t.human && t.correct);
  const points = personal.reduce((n, t) => n + (double(m.rules.series!, t.at, m.stop) ? 2 : 1), 0);
  const build = personal.filter((t) => t.at < 120000).length;
  const tally = [
    personal.length
      ? m.timed || m.rules.survival
        ? points + (points === 1 ? ' team point' : ' team points')
        : personal.length + (personal.length === 1 ? ' correct turn' : ' correct turns')
      : s.turns
        ? s.turns + (s.turns === 1 ? ' turn' : ' turns')
        : '',
    !m.timed && !m.rules.survival && build ? build + ' in Build' : '',
    s.cycles.some((x) => x.opened !== undefined) ? 'Returned to play' : '',
    s.scores.practice.correct ? s.scores.practice.correct + ' practice notes' : '',
  ]
    .filter(Boolean)
    .join(' · ');
  root.innerHTML =
    banner() +
    '<section><small>' +
    (m.end
      ? wins.length > 1
        ? 'Shared victory'
        : role === 'Student' && won
          ? 'Your team wins!'
          : 'Winner'
      : 'Round stopped') +
    '</small><h1>' +
    wins.map((i) => identities[i]).join(' + ') +
    '</h1><div class="podium">' +
    [...m.teams]
      .sort(
        (a, b) =>
          Number(wins.includes(b.id)) - Number(wins.includes(a.id)) ||
          (m.rules.survival ? compare(b, a, m.rules.survival.winner) : score(m, b) - score(m, a)) ||
          (b.finished ?? Infinity) - (a.finished ?? Infinity),
      )
      .map(
        (t) =>
          '<div class="' +
          (wins.includes(t.id) ? 'victor' : '') +
          '" style="' +
          tone(t.id) +
          '">' +
          badge(t.id) +
          short(t.id) +
          '<b>' +
          score(m, t) +
          (m.rules.survival
            ? ' / ' + t.members.length + ' in · ' + t.score + ' pts'
            : ' ' + indicator(m, t)) +
          '</b></div>',
      )
      .join('') +
    '</div>' +
    (role === 'Student' && tally ? '<p>' + short(l.id) + '  •  ' + tally + '</p>' : '') +
    '<button id="again">Play again</button>' +
    (role === 'Teacher' ? ' <button id="mix">Reshuffle</button>' : '') +
    '</section>';
  button('again').onclick = () => c.again(false);
  if (role === 'Teacher') button('mix').onclick = () => c.again(true);
}
function player(root: HTMLElement, m: Parallel, p: Look, c: Commands) {
  const state = { watch: c.watch, near: false, still: p.still };
  const group = mountGroup(m, p, c.sync, c.refresh, state);
  const s = m.human!,
    l = m.bySeat.get(s)!;
  const task = root.querySelector('.device-task')!,
    extras = el('options'),
    pal = el('pal'),
    response = el('response');
  root.style.cssText = tone(l.id);
  root.style.setProperty('--count', String(m.teams.length));
  pal.dataset.label = p.buddy + ' · Buddy';
  const header = document.createElement('div');
  header.className = 'identity';
  header.innerHTML =
    badge(l.id) +
    name(l.id) +
    '<strong id="mine"></strong><div id="resources"></div><div id="gameTime"></div>';
  const main = document.createElement('div');
  main.className = 'feature';
  main.innerHTML =
    '<div class="headline"><div id="prompt" role="status"></div><div id="hint"></div></div>' + pulse();
  if (m.rules.survival)
    main.insertAdjacentHTML(
      'beforeend',
      '<div id="journey" hidden><div id="steps" role="img">' +
        '<b></b>'.repeat(5) +
        '</div><span id="chances"></span></div>',
    );
  let reward: ReturnType<typeof celebrate> | undefined,
    seen = -1;
  const watch = document.createElement('div');
  watch.className = 'watch';
  watch.innerHTML =
    '<div id="rally"></div><div class="pack">' +
    m.teams
      .map(
        (t) =>
          '<button type="button" style="' +
          tone(t.id) +
          '" id="pick' +
          t.id +
          '">' +
          badge(t.id) +
          '<span>' +
          short(t.id) +
          '</span><b></b></button>',
      )
      .join('') +
    '</div>';
  const foot = document.createElement('div');
  foot.className = 'foot';
  foot.innerHTML = '<div id="notify" role="status"></div><button id="toggle"></button>';
  root.insertAdjacentHTML('afterbegin', banner());
  root.append(header, main, pal, task, watch, foot);
  foot.append(extras);
  for (const t of m.teams) button('pick' + t.id).onclick = () => c.join(t.id);
  button('toggle').onclick = () => {
    if (!m.now) c.transport();
    else {
      c.watch = !c.watch;
      c.refresh();
    }
  };
  let last = l.shields,
    until = 0,
    flash = '',
    token = '';
  function update(paused: boolean) {
    const gap = distance(m);
    state.watch = c.watch;
    state.near = gap === 2;
    group.update(paused);
    const a = m.attempts.find((t) => t.human && (!m.rules.survival || s.status === 'active')),
      playing = a && !a.done;
    const start = !m.now,
      practice = !el('choices').hidden;
    const returning = s.cycle?.returned !== undefined && s.cycle.opened === undefined;
    const ready = s.status === 'ready',
      out = s.status === 'out',
      earned = s.status === 'eligible',
      dog = s.status === 'recovering',
      next = s.status === 'next';
    if (last !== l.shields || (!token && ['Shield earned', 'Shield used'].includes(p.scene))) {
      flash =
        l.shields > last || (p.scene === 'Shield earned' && !token) ? 'Shield earned!' : 'Shield used';
      until = m.now + 1900;
      last = l.shields;
    }
    const spec = m.rules.survival;
    const claim = s.cycle?.qualified;
    const cue = earned && !l.live.length && m.upcoming(l) === s && m.deadline - m.now <= m.beat;
    if (spec && claim !== undefined && owed(s) && !m.end) {
      const interrupt = next || cue || state.near;
      if (seen !== claim && m.now - claim < 3000 && !interrupt) {
        seen = claim;
        reward = celebrate({
          buddy: p.buddy,
          message: "You're back in!",
          secondary: 'You earned your way out of the Doghouse.',
          duration: 3000,
          still: p.still,
          complete() {
            reward = undefined;
          },
        });
      }
      reward?.update(m.now - claim, interrupt);
    } else {
      reward?.dispose();
      reward = undefined;
    }
    const title = start
      ? m.rules.assignment === 'Preference'
        ? 'Choose your team'
        : 'Ready to play?'
      : playing
        ? 'Your turn!'
        : a?.done
          ? a.correct
            ? 'Correct!'
            : 'Wrong note'
          : earned
            ? 'Return earned!'
            : dog
              ? 'Doghouse  ' + s.game!.correct + ' / 5'
              : out
                ? 'Sidelines'
                : next
                  ? 'You’re next!'
                  : state.near
                    ? 'Almost your turn'
                    : returning
                      ? 'You’re back!'
                      : practice
                        ? 'Private practice'
                        : (l.active?.p.name ?? 'Watch the teams');
    const tip = start
      ? s.p.name + '  ·  ' + s.p.instrument
      : playing
        ? 'Name the note'
        : a?.done
          ? a.correct
            ? m.timed
              ? m.stage === 'Double points'
                ? '+2 points'
                : '+1 point'
              : m.stage === 'Build'
                ? '+1 Build note'
                : 'Still in!'
            : 'It was ' + m.opportunities.findLast((t) => t.human)!.pitch
          : earned
            ? 'Your next turn is guaranteed'
            : dog
              ? m.now >= 220000
                ? m.cue
                : 'Five correct to return'
              : out
                ? l.active
                  ? l.active.p.name + ' is playing'
                  : 'Follow the finish'
                : next
                  ? returning
                    ? 'Guaranteed return'
                    : 'Get ready'
                  : ready && !practice
                    ? 'Playing for ' + short(l.id)
                    : 'Now · ' + (l.active?.p.name ?? '—');
    const status = start
      ? 'Ready when you are'
      : (spec ? 'Survival' : stage(m)) + '  ·  ' + time(m) + '   /   ' + m.bpm + ' BPM';
    tick(m);
    const k = [
      title,
      tip,
      status,
      practice,
      s.status,
      l.shields,
      response.textContent,
      Math.floor(m.now / 100),
      paused,
    ].join();
    if (k === token) return;
    token = k;
    root.dataset.task = practice ? 'music' : 'watch';
    root.classList.toggle('onair', !!playing);
    root.classList.toggle('soon', next || state.near);
    root.classList.toggle('lobby', start);
    text('gameTime', status);
    text('mine', score(m, l) + ' ' + indicator(m, l));
    if (!spec) el('resources').innerHTML = m.timed ? '' : shield(l.shields);
    else text('resources', l.score + (l.score === 1 ? ' pt' : ' pts'));
    text(
      'rally',
      start
        ? m.timed
          ? 'Team Relay'
          : 'Build  ·  Survive  ·  Showdown'
        : out
          ? l.active && m.upcoming(l)
            ? 'Next · ' + m.upcoming(l)!.p.name
            : 'Follow the beat'
          : next
            ? 'Follow the beat'
            : m.upcoming(l)
              ? 'Next  ·  ' + m.upcoming(l)!.p.name
              : '',
    );
    if (spec && start)
      text(
        'rally',
        'Stay in · Earn points · ' + (spec.winner === 'Count' ? 'Most left wins' : 'Largest share wins'),
      );
    const top = leaders(m);
    for (const t of m.teams) {
      const b = button('pick' + t.id);
      b.disabled = !start || m.rules.assignment !== 'Preference';
      b.classList.toggle('picked', t === l);
      b.setAttribute('aria-pressed', String(t === l));
      b.querySelector('b')!.textContent = start
        ? t === l
          ? '✓ You'
          : ''
        : (top.includes(t.id) ? '★ ' : '') + score(m, t);
    }
    button('toggle').hidden = !start && (!ready || (!!spec && returning));
    text('toggle', start ? 'Start round' : practice ? 'Watch' : 'Practice');
    const timeout = m.opportunities.findLast((t) => t.human && t.resolved !== undefined);
    const expired = timeout?.timeout && m.now - timeout.resolved! < 1600;
    const event = expired
      ? 'Time expired'
      : m.now < until
        ? flash
        : a || (earned && response.textContent?.startsWith('Your next'))
          ? ''
          : response.textContent;
    const stageChange = m.turn && m.now - m.opens < 2200 && m.standings.at(-1)?.stage !== m.stage;
    root.classList.toggle('transitioning', !!stageChange);
    root.classList.toggle('finale', m.stage === 'Showdown' || m.stage === 'Double points');
    let note =
      event ||
      (stageChange && !playing
        ? m.stage + ' begins'
        : !m.timed && m.stage === 'Build' && !playing
          ? l.shields < 2
            ? 15 - (l.build % 15) + ' more for a shield'
            : 'Both shields ready'
          : state.near
            ? 'Get ready'
            : !start && ready
              ? gap + ' turns away'
              : '');
    let heading = title,
      detail = tip;
    if (spec) {
      root.classList.toggle('kennel', dog);
      root.classList.toggle('solo', practice && !playing && !dog);
      el('journey').hidden = !dog;
      if (dog) {
        const n = s.game!.correct;
        heading = 'Doghouse';
        detail = (timeout?.timeout ? 'Time expired' : 'Wrong note') + ' · Get 5 right';
        el('steps').setAttribute('aria-label', n + ' of 5 correct');
        el('steps')
          .querySelectorAll('b')
          .forEach((b, i) => {
            b.textContent = i < n ? '✓' : String(i + 1);
            b.classList.toggle('done', i < n);
          });
        text(
          'chances',
          s.cycles.length === spec.returns
            ? 'Last return'
            : 'Return ' + s.cycles.length + ' of ' + spec.returns,
        );
        note =
          (response.textContent && !expired ? response.textContent : 'No timer') +
          ' · ' +
          (5 - n) +
          ' to go';
      } else if (earned || returning) {
        heading = next || cue ? 'You’re next!' : earned ? 'Return earned!' : 'Back in line';
        if (next || cue) text('rally', (earned ? 'Return earned · ' : 'Back in rotation · ') + short(l.id));
        detail =
          next || cue ? 'Get ready to play' : earned ? '5 correct · Take a breath' : 'Your place is saved';
        note =
          m.deadline >= m.stop
            ? 'Final window'
            : next || cue
              ? 'Follow the beat'
              : earned
                ? 'Joining at the handoff'
                : gap + ' turns away';
      } else if (out) {
        const points = s.scores.play.correct;
        detail =
          'Turns finished · ' +
          (points
            ? points + (points === 1 ? ' point' : ' points')
            : s.cycles.some((x) => x.opened !== undefined)
              ? 'Earned a return'
              : 'Watch the finish');
        text(
          'rally',
          (contending(l) ? short(l.id) + ' still in!' : 'Watch the finish') +
            (l.active && l.active !== s ? '   •   Now · ' + l.active.p.name : '') +
            (m.upcoming(l) ? '   •   Next · ' + m.upcoming(l)!.p.name : ''),
        );
        note = response.textContent === 'Cheer sent!' ? 'Bravo!' : 'Cheer for your team';
      } else if (a?.correct && a.done) detail = '+1 team point';
      else if (!start && practice && !playing) heading = '✎ Practice';
      else if (playing) heading = '★ Your turn!';
    }
    text('prompt', heading);
    text('hint', detail);
    text('notify', note);
  }
  return {
    update,
    dispose() {
      reward?.dispose();
      group.dispose();
    },
  };
}
export function mountStudio(m: Parallel, p: Look, c: Commands) {
  const root = document.querySelector('main')!;
  document.title = 'tUno · ' + p.role;
  setTheme(p.theme, false);
  root.className = '';
  root.removeAttribute('style');
  root.replaceChildren();
  if (!document.querySelector('.landscape')) mountLandscape(root);
  const seat = p.role === 'Student' ? player(root, m, p, c) : null;
  root.classList.add('studio-stage', p.design);
  root.style.setProperty('--count', String(m.teams.length));
  root.classList.toggle('still', p.still);
  root.classList.toggle('survival', !!m.rules.survival);
  const draw =
    p.role === 'Teacher' ? desk(root, m, c) : p.role === 'Projector' ? board(root, m) : seat!.update;
  let done = false;
  return {
    update(paused: boolean, ended: boolean) {
      if (done) return;
      if (ended || (m.end && p.role !== 'Projector')) {
        done = true;
        seat?.dispose();
        results(root, m, c, p.role);
        return;
      }
      draw(paused);
    },
    dispose() {
      if (!done) seat?.dispose();
      root.replaceChildren();
    },
  };
}
