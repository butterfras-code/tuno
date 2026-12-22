import { pitchLabel } from '../src/apps/tunotes/domain/notation.ts';
import { groups, styles } from './config.ts';
import type { Student } from './behavior.ts';
import type { Simulation } from './engine.ts';
import { distribution, results } from './metrics.ts';
export const el = (id: string) => document.getElementById(id)!;
export const seconds = (x?: number | null) => (x == null ? '—' : (x / 1000).toFixed(1) + 's');
export const percent = (x: number | null) => (x == null ? '—' : Math.round(100 * x) + '%');
export const clock = (x: number) =>
  Math.floor(x / 60000) + ':' + String(Math.floor(x / 1000) % 60).padStart(2, '0');
const pairs = (data: Record<string, unknown>) =>
  '<dl>' +
  Object.entries(data)
    .map(([k, v]) => '<dt>' + k + '</dt><dd>' + v + '</dd>')
    .join('') +
  '</dl>';
const card = (label: string, value: string | number) =>
  '<div><small>' + label + '</small><b>' + value + '</b></div>';
const labels = {
  active: ['▶', 'Playing'],
  next: ['»', 'Up next'],
  practice: ['♪', 'Private'],
  watch: ['◉', 'Watching'],
  away: ['…', 'Distracted'],
  recovering: ['+', 'Doghouse'],
  eligible: ['✓', 'Queued'],
  out: ['×', 'Out'],
};
const state = (s: Student) =>
  s.activity === 'away'
    ? 'away'
    : s.status !== 'ready'
      ? s.status
      : s.activity === 'practice'
        ? 'practice'
        : 'watch';
export function arrange(sim: Pick<Simulation, 'seats'>, select: (s: Student) => void, element = el) {
  const n = sim.seats.length;
  const narrow = element !== el || innerWidth < 600;
  const rows = Math.ceil(n / (narrow ? 10 : 16));
  const seats = element('seats');
  seats.replaceChildren();
  let start = 0;
  element('rows').innerHTML = '';
  for (let i = 0; i < rows; i++) {
    const count = Math.round((n - start) / (rows - i) - (rows - i - 1) * 0.45);
    const y = 85 - ((i + 0.5) * 74) / rows;
    const lift = Math.min(16, 52 / rows);
    const width = Math.min(94, (94 * count) / Math.ceil(n / rows));
    const pos = (t: number) => [50 + (t * width) / 2, y - lift * (t * t - 0.36)];
    const line = Array.from({ length: 81 }, (_, j) => {
      const [x, y] = pos(j / 40 - 1);
      return x! * 10 + ',' + y! * 4.2;
    }).join(' ');
    element('rows').innerHTML +=
      '<polyline points="' + line + '" fill="none" stroke="#dae7e4" stroke-width="4"/>';
    for (let j = 0; j < count; j++) {
      const s = sim.seats[start++]!;
      const [x, y] = pos((2 * (j + 0.5)) / count - 1);
      const b = document.createElement('button');
      b.style.cssText =
        'left:' +
        x +
        '%;top:' +
        y +
        '%;--w:min(62px,' +
        (0.81 * width) / count +
        '%);--h:min(44px,' +
        Math.min(15, 52 / rows) +
        '%)';
      b.onclick = () => select(s);
      seats.append(b);
    }
  }
  element('key').innerHTML = Object.entries(labels)
    .map(([k, [icon, name]]) => '<span><b class="' + k + '">' + icon + '</b> ' + name + '</span>')
    .join('');
}
function line(values: number[], color: string) {
  return (
    '<polyline vector-effect="non-scaling-stroke" stroke-width="2" fill="none" stroke="' +
    color +
    '" points="' +
    values.map((v, i) => (i * 300) / Math.max(1, values.length - 1) + ',' + (48 - v * 45)).join(' ') +
    '"/>'
  );
}
function inspector(sim: Simulation, s: Student) {
  const p = s.p,
    g = s.scores,
    cycle = s.cycle;
  const activity = state(s);
  const activityText = {
    away: 'Away',
    doghouse: 'Practicing',
    practice: 'Independent',
    watch: 'Watching',
    play: 'Answering',
  }[s.activity];
  const score = (m: keyof typeof g) => g[m].correct + ' / ' + g[m].attempts;
  return (
    '<h2>' +
    p.name +
    '</h2><p>' +
    p.instrument +
    ' · ' +
    p.range.clef +
    ' · ' +
    p.range.range.join(' – ') +
    '</p>' +
    '<span class="badge ' +
    activity +
    '">' +
    (activity === 'active' && s.activity === 'watch' ? '▶ On cue' : labels[activity]!.join(' ')) +
    '</span> ' +
    (s.status === 'active' || s.status === 'next' || s.status === 'ready' ? '' : activityText) +
    '<div class="note">' +
    s.reason +
    '</div>' +
    pairs({
      Reading: p.npm.toFixed(1) + ' / min · ' + groups[p.group],
      'Prepared median': sim.config.legacy ? 'Phase 1' : Math.round(p.median) + ' ms',
      'Relay successes': g.play.correct + ' / ' + s.turns + ' turns',
      'First success': seconds(s.firstSuccess),
      'Base accuracy': percent(p.accuracy),
      Patience: seconds(p.patience * 1000),
      Waiting: styles[p.style],
      'Since music': seconds(sim.now - s.lastMusic),
      'Since turn': seconds(s.lastTurn === undefined ? null : sim.now - s.lastTurn),
    }) +
    '<h3>Attention ' +
    percent(s.attention) +
    '</h3><div class="bar"><i style="width:' +
    percent(s.attention) +
    '"></i></div>' +
    '<p>Game focus ' +
    percent(s.engagement) +
    ' · confidence ' +
    percent(s.confidence) +
    ' · frustration ' +
    percent(s.frustration) +
    '</p>' +
    '<svg viewBox="0 0 300 52">' +
    line(
      s.history.map((h) => h.attention),
      '#008576',
    ) +
    line(
      s.history.map((h) => h.game),
      '#815bae',
    ) +
    '</svg><small>TEAL ATTENTION · PURPLE GAME FOCUS · 5s</small>' +
    '<h3>Correct / submitted</h3>' +
    pairs({
      Relay: score('play'),
      Private: score('practice'),
      Doghouse: score('doghouse'),
      'Turns / missed / late': [s.turns, s.missed, s.slow].join(' / '),
      'Recovery progress': cycle && s.status === 'recovering' ? (s.game?.correct ?? 0) + '/10' : '—',
    }) +
    s.cycles
      .map(
        (x, i) =>
          '<p>Recovery ' +
          (i + 1) +
          ' · out ' +
          clock(x.out) +
          (x.qualified ? ' · earned ' + clock(x.qualified) : '') +
          (x.returned
            ? ' · admitted ' + clock(x.returned)
            : x.closed
              ? ' · closed ' + clock(x.closed)
              : '') +
          (x.opened ? ' · played ' + clock(x.opened) : '') +
          ' · ' +
          x.extra +
          ' extra attempts</p>',
      )
      .join('') +
    '<h3>Recent events</h3>' +
    s.log
      .toReversed()
      .map((x) => '<p>' + clock(x.at) + ' · ' + x.text + '</p>')
      .join('') +
    '<h3>Written pitches · relative time</h3><p>' +
    p.range.pool.map((x, i) => pitchLabel(x) + ' ' + p.difficulty[i]!.toFixed(2) + '×').join(' · ') +
    '</p>' +
    '<h3>Individual assumptions</h3>' +
    pairs({
      Motivation: percent(p.motivation),
      Awareness: percent(p.awareness),
      Resilience: percent(p.resilience),
      Competitiveness: percent(p.competitiveness),
      Distractibility: percent(p.distractibility),
      Refocus: seconds(p.recovery * 1000),
    })
  );
}
export function paint(sim: Simulation, selected: Student, following: boolean) {
  const { now, config: c, r, seats } = sim;
  el('clock').innerHTML =
    card('ELAPSED', clock(now) + ' / ' + clock(c.horizon * 1000)) +
    card('TEMPO', r.bpm + ' bpm') +
    card('ROTATION', r.cycle);
  el('reference').textContent =
    seats.length + ' MUSICIANS · ' + c.speed.toUpperCase() + ' · SEED ' + c.seed;
  el('phase').textContent = sim.paused
    ? 'Eyes up · teacher pause'
    : sim.end === 'natural'
      ? r.remaining[0] + ' wins'
      : sim.end
        ? 'Horizon reached · no winner'
        : sim.active.p.name +
          (now < r.opens
            ? ' · cue'
            : ' · ' +
              pitchLabel(r.note.pitch) +
              ' · beat ' +
              Math.min(4, 1 + Math.floor(((now - r.opens) * r.bpm) / 60000))) +
          ' → ' +
          sim.next.p.name;
  let practicing = 0,
    away = 0,
    correct = 0;
  seats.forEach((s, i) => {
    paintSeat(el('seats').children[i] as HTMLButtonElement, s, selected);
    if (['practice', 'doghouse'].includes(s.activity)) practicing++;
    if (s.activity === 'away') away++;
    correct += s.scores.play.correct + s.scores.practice.correct + s.scores.doghouse.correct;
  });
  el('follow').setAttribute('aria-pressed', String(following));
  document.querySelector('article')!.innerHTML = inspector(sim, selected);
  el('metrics').innerHTML =
    card('STILL IN', r.remaining.length + ' / ' + seats.length) +
    card('PRACTICING', percent(practicing / seats.length)) +
    card('WATCHING', percent(seats.filter((s) => s.activity === 'watch').length / seats.length)) +
    card('DISTRACTED', percent(away / seats.length)) +
    card('CORRECT / SEAT / MIN', ((correct * 60000) / Math.max(1, now) / seats.length).toFixed(1)) +
    card('MEDIAN WAIT', seconds(distribution(seats.flatMap((s) => s.waits)).median));
}
export function report(sim: Simulation) {
  const x = results(sim),
    m = x.summary;
  const table = (headers: string, rows: unknown[][]) =>
    '<table><tr>' +
    headers
      .split('|')
      .map((t) => '<th>' + t + '</th>')
      .join('') +
    '</tr>' +
    rows.map((row) => '<tr>' + row.map((v) => '<td>' + v + '</td>').join('') + '</tr>').join('') +
    '</table>';
  const elapsed = (key: keyof (typeof x.students)[number]['time']) =>
    clock(x.students.reduce((sum, s) => sum + s.time[key], 0));
  const timeline = x.population
    .map(
      ({ at, count }, i) =>
        'H' +
        (300 * at) / (sim.now || 1) +
        ' V' +
        (48 - (46 * count) / m.size) +
        (i === x.population.length - 1 ? ' H300' : ''),
    )
    .join(' ');
  return (
    '<p>' +
    clock(sim.now) +
    ' · ' +
    (sim.end === 'natural'
      ? 'Winner · ' + sim.r.remaining[0]
      : sim.end
        ? 'Stopped at horizon · unfinished'
        : 'Snapshot · in progress') +
    ' · seed ' +
    sim.config.seed +
    '</p>' +
    '<h3>Active competitors · ' +
    m.size +
    ' to ' +
    m.active +
    '</h3><svg viewBox="0 0 300 52"><path d="M0 2 ' +
    timeline +
    '" fill="none" stroke="#007363" stroke-width="1.5"/></svg>' +
    pairs({
      'Finished by five minutes': m.withinFive ? 'Yes' : sim.now < 300000 ? 'Unknown' : 'No',
      'Wrong / expired': [m.wrong, m.slow + m.missed].join(' / '),
      'Inferred late / missed': [m.slow, m.missed].join(' / '),
      'Recovery cycles / qualified / returned': [m.cycles, m.qualified, m.returns].join(' / '),
      'Returned twice or more': m.repeaters,
      'Still queued': m.pending,
      'Extra attempts while queued': m.extra,
      'Median to qualify': seconds(x.earning.median),
      'Qualified to next turn': seconds(x.afterQualification.median),
      'Qualified to admission': seconds(x.queued.median),
      'Elimination to next turn': seconds(x.toTurn.median),
    }) +
    '<h3>Musical work</h3>' +
    table('Activity|Attempts|Correct', [
      ['Relay', x.play.attempts, x.play.correct],
      ['Private', x.practice.attempts, x.practice.correct],
      ['Doghouse', x.doghouse.attempts, x.doghouse.correct],
      ['Total', m.attempts, m.correct],
      ['Per seat / min', m.attemptRate.toFixed(2), m.correctRate.toFixed(2)],
    ]) +
    '<h3>Participation</h3>' +
    pairs({
      'Wait · median / p90 / max': [x.waits.median, x.waits.p90, x.waits.max].map(seconds).join(' / '),
      'Seats without a turn': m.zero,
      'Group mean turn gap': m.gap.toFixed(2),
    }) +
    table(
      'Profile|Seats|Accuracy|Mean turns|No turn',
      x.byAbility.map((g) => [g.group, g.n, percent(g.accuracy), g.turns.mean?.toFixed(2) ?? '—', g.zero]),
    ) +
    '<h3>Engagement · share of student time</h3>' +
    pairs({
      'Playing / practicing': [m.playing, m.practicing].map(percent).join(' / '),
      'Watching / away': [m.watching, m.away].map(percent).join(' / '),
      'Engaged at five minutes': percent(m.five),
      'Longest musical inactivity': seconds(m.longest),
    }) +
    '<p>Total student time (min:sec) · Relay ' +
    elapsed('play') +
    ' · Private ' +
    elapsed('practice') +
    ' · Doghouse ' +
    elapsed('doghouse') +
    ' · Watching ' +
    elapsed('watch') +
    ' · Away ' +
    elapsed('away') +
    '</p>' +
    '<h3>Possible teacher interruptions</h3><p>One flag per missed cue or crossing into 10% distracted at a five-second check. Intervals include the edges of the run. These are hypotheses.</p>' +
    pairs({
      Flags: m.triggers,
      'Median / longest gap': [x.circulation.median, x.circulation.max].map(seconds).join(' / '),
    }) +
    '<p>' +
    x.triggers
      .slice(-6)
      .map((t) => clock(t.at) + ' ' + t.reason)
      .join(' · ') +
    '</p>' +
    '<h3>Individual distribution</h3>' +
    table(
      'Seat|Turns|Correct|Longest idle|Returns',
      x.students.map((s) => [s.name, s.turns, s.correct, seconds(s.longest), s.returns]),
    )
  );
}

export function paintSeat(b: HTMLButtonElement, s: Student, selected: Student) {
  const k = state(s),
    [icon, label] = labels[k];
  b.className = 'seat ' + k;
  b.title = s.p.name + ' · ' + s.p.instrument + ' · ' + label + ' · ' + s.activity + ' · ' + s.status;
  b.setAttribute('aria-label', b.title);
  b.setAttribute('aria-pressed', String(s === selected));
  const extra =
    k === 'away' && s.status !== 'ready'
      ? labels[s.status][0]
      : ['eligible', 'out', 'recovering'].includes(k)
        ? s.activity === 'doghouse'
          ? '♪'
          : '◉'
        : '';
  const html = '<span>' + icon + '</span>' + s.p.code + (extra ? '<em>' + extra + '</em>' : '');
  if (b.innerHTML !== html) b.innerHTML = html;
}
