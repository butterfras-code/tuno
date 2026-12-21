import { contest } from './dynamics.ts';
import type { Parallel } from './parallel.ts';
import { distribution } from './distribution.ts';
import { clock, percent, seconds } from './view.ts';
import { identities } from './formats.ts';
import { participation } from './participation.ts';

export function saveLocal(name: string, data: unknown, csv = false) {
  const a = document.createElement('a');
  a.download = name + (csv ? '.csv' : '.json');
  a.href = URL.createObjectURL(
    new Blob([csv ? String(data) : JSON.stringify(data, null, 2)], {
      type: csv ? 'text/csv' : 'application/json',
    }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function groupData(m: Parallel) {
  const personal = m.opportunities.filter((op) => op.human);
  const actions = m.inputs.filter((a) => a.kind === 'practice' || a.kind === 'answer');
  const records = personal.map((t, i) => {
    const prior = personal[i - 1];
    const from = Math.max(
      prior?.resolved ?? 0,
      m.inputs.findLast((x) => x.kind === 'control' && x.at <= t.at)?.at ?? 0,
    );
    const last = actions.findLast((x) => x.at < t.at);
    const skipped = m.skips
      .filter((x) => x.from >= from && x.to <= t.at)
      .reduce((n, x) => n + x.to - x.from, 0);
    const previous = m.events.findLast(
      (e) => e.name === t.name && e.at <= t.at && e.at >= from && /^(Practice|Recovery)/.test(e.text),
    );
    return {
      ...t,
      latency: t.timeout || !t.resolved ? null : t.resolved - t.at,
      simulatedWait: t.at - from,
      skipped,
      realWait: t.at - from - skipped,
      previous: previous?.text.split(' ')[0] ?? 'No input',
      lastPrivate: previous?.at ?? null,
      sinceInput: last ? t.at - last.at : null,
    };
  });
  const recoveries =
    m.human?.cycles.filter((c) => {
      const action = m.inputs.findLast((x) => x.kind === 'control' && x.at < c.out);
      return action?.kind !== 'control' || action.enabled;
    }) ?? [];
  const humanLog = m.events.filter((e) => {
    const last = m.inputs.findLast((x) => x.kind === 'control' && x.at <= e.at);
    return e.name === m.human?.p.name && (last?.kind !== 'control' || last.enabled);
  });
  const standings = m.teams.map((l) => ({
    id: l.id,
    name: identities[l.id],
    score: l.points(m.rules),
    lives: l.lives,
    ...(m.rules.survival
      ? { eligible: l.live.length + l.pending.length, idleWindows: m.idleWindows.get(l) ?? 0 }
      : {}),
    correct: l.correct,
    opportunities: l.opportunities,
    bonus: l.bonus,
  }));
  return {
    recording: m.recording(),
    // Unplayed windows cannot be used to infer a clinch from a partial session.
    dynamics: !m.rules.survival && m.rules.series && m.end === 'natural' ? contest(m) : undefined,
    frames: m.rules.series && !m.end ? m.standings : undefined,
    skips: m.skips,
    integrity: m.integrity,
    personal: records,
    humanLog,
    recoveries,
    outcome: m.outcome,
    winners: m.winners,
    standings,
    openings: m.opportunities,
    results: participation(m, m.rules),
  };
}
export function groupReport(data: ReturnType<typeof groupData>, running: number) {
  const { results: f, recording: r, personal: p } = data;
  const valid = p.filter((t) => !t.invalid.length && t.resolved !== undefined);
  const fraction = (n: number, d: number) => percent(d ? n / d : null);
  const winner = data.winners
    .map((w) => (r.rules.format === 'Heats' ? w : identities[Number(w)]))
    .join(' + ');
  function stat(label: string, rows: typeof p) {
    const times = distribution(rows.flatMap((t) => t.latency ?? [])),
      correct = rows.filter((t) => t.correct).length;
    return (
      '<tr>' +
      [
        label,
        rows.length,
        fraction(correct, times.n),
        fraction(correct, rows.length),
        seconds(times.median),
        seconds(times.p90),
      ]
        .map((v) => '<td>' + v + '</td>')
        .join('') +
      '</tr>'
    );
  }
  const practice = data.humanLog.filter((e) => e.text.startsWith('Practice'));
  return `<h2>${data.outcome || 'Observation ended'} ${winner}</h2><p>${r.rules.series?.kind ?? r.rules.format} · ${clock(r.until)} simulated · ${seconds(running)} running · ${seconds(data.skips.reduce((n, x) => n + x.to - x.from, 0))} skipped</p>
 ${
   r.device
     ? `<h3>Your turns · ${valid.length} valid of ${p.length}</h3>
 <table><tr><th>Condition</th><th>Turns</th><th>Right / sent</th><th>Right / turn</th><th>Median</th><th>P90</th></tr>
 ${stat('All valid', valid)}${[...new Set(valid.map((t) => t.bpm))]
   .map((b) =>
     stat(
       b + ' BPM',
       valid.filter((t) => t.bpm === b),
     ),
   )
   .join('')}
 ${['Practice', 'Recovery', 'No input']
   .map((k) =>
     stat(
       k,
       valid.filter((t) => !t.skipped && t.previous === k),
     ),
   )
   .join('')}${stat(
   'After skip',
   valid.filter((t) => t.skipped),
 )}</table>
 <p>Private inputs · ${practice.length} · ${fraction(practice.filter((e) => e.text.endsWith('✓')).length, practice.length)} correct</p>
 <p>${valid.filter((t) => t.correct).length} correct · ${valid.filter((t) => t.timeout).length} expired · ${valid.filter((t) => !t.timeout && !t.correct).length} wrong</p>
 ${data.recoveries.map((c) => '<p>Out at ' + clock(c.out) + ' · ' + (c.qualified === undefined ? 'Did not qualify' : 'Qualified in ' + seconds(c.qualified - c.out) + ' · ' + c.extra + ' extra attempts') + ' · ' + (c.opened !== undefined ? 'Played again at ' + clock(c.opened) : c.closed !== undefined ? 'Closed' : c.returned !== undefined ? 'Admitted, awaiting opening' : 'No return') + '</p>').join('')}
 <details><summary>Personal timeline and integrity</summary>${p.map((t) => '<p>' + clock(t.at) + ' · ' + t.pitch + ' · ' + seconds(t.realWait) + ' real wait · ' + seconds(t.skipped) + ' skipped · ' + (t.invalid.join(', ') || (t.timeout ? 'Timeout' : t.resolved === undefined ? 'Incomplete' : (t.correct ? 'Right · ' : 'Wrong · ') + seconds(t.latency))) + '</p>').join('')}
 ${[...data.humanLog, ...data.integrity.map((e) => ({ at: e.at, text: e.reason }))]
   .sort((a, b) => a.at - b.at)
   .map((e) => '<div>' + clock(e.at) + ' · ' + e.text + '</div>')
   .join('')}</details>`
     : ''
 }
 <h3>Classroom · ${f.counts.n} seats</h3>
 <p>${f.counts.firstMinute} played by one minute · ${f.counts.successAt[1]} succeeded by three · ${seconds(f.wait.median)} median completed wait</p>
 <p>${f.counts.earned} earned re-entry · ${f.counts.returned} had a new opening · ${f.summary.attemptRate.toFixed(1)} attempts per student per minute</p>
 <p>${r.device ? 'Device inputs are included in classroom totals. Your waiting activity is unclassified.' : percent(f.summary.watching) + ' watching · ' + percent(f.summary.away) + ' away ·'} ${percent(f.investment.mean)} modeled interest (synthetic seats only) · ${f.summary.triggers} teacher flags</p>
 <table><tr><th>Group</th><th>Chances</th><th>Right</th><th>Bonus</th><th>Points</th></tr>${data.standings.map((l) => '<tr>' + [l.name, l.opportunities, l.correct, l.bonus, l.score].map((x) => '<td>' + x + '</td>').join('') + '</tr>').join('')}</table>`;
}
