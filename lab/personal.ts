import type { Session } from './session.ts';
import { clock, seconds } from './view.ts';

const pct = (x: number, n: number) => (n ? Math.round((100 * x) / n) + '%' : '—');
const latency = (a: number[], p = 0.5) =>
  a.length ? Math.round(a.toSorted((a, b) => a - b)[Math.ceil(a.length * p) - 1]!) + ' ms' : '—';
const delta = (a: number, b?: number) => (b === undefined ? '—' : seconds(b - a));
export function report(session: Session, real: number) {
  const { observed: o, classroom: c, recording: r } = session.export();
  const valid = o.turns.filter((t) => t.correct !== undefined && !t.invalid.length);
  function line(label: string, turns: typeof valid) {
    const submissions = turns.flatMap((t) => (t.latency === undefined ? [] : [t.latency]));
    const successes = turns.filter((t) => t.correct).length;
    return (
      '<tr>' +
      [
        label,
        turns.length,
        submissions.length,
        pct(successes, submissions.length),
        pct(successes, turns.length),
        latency(submissions),
        latency(submissions, 0.9),
      ]
        .map((v) => '<td>' + v + '</td>')
        .join('') +
      '</tr>'
    );
  }
  const practice = o.practice.filter((p) => p.mode === 'Private');
  const skipped = o.skips.reduce((n, s) => n + s.to - s.from, 0);
  const peers = c.simulatedPeers;
  return `<h2>Your relay · ${c.seat}</h2>
  <p>${seconds(real)} running · ${seconds(skipped)} skipped · ${seconds(r.until)} simulated</p>
  <h3>Competitive turns</h3>
  <p>${valid.length} valid of ${o.turns.length} openings. Accuracy is the share of submissions answered correctly. Success counts every opening, including timeouts. Latencies use submissions only.</p>
  <table><thead><tr><th>Condition</th><th>Turns</th><th>Sent</th><th>Accuracy</th><th>Success</th><th>Median</th><th>P90</th></tr></thead>
  <tbody>${line('All valid', valid)}${['Private input', 'No private input', 'Recovery input']
    .map((k) =>
      line(
        k,
        valid.filter((t) => !t.skippedBefore && t.previous === k),
      ),
    )
    .join('')}
  ${line(
    'After skip',
    valid.filter((t) => t.skippedBefore > 0),
  )}
  ${[...new Set(valid.map((t) => t.bpm))]
    .map((b) =>
      line(
        b + ' BPM',
        valid.filter((t) => t.bpm === b),
      ),
    )
    .join('')}</tbody></table>
  <p>Private practice · ${practice.length} answers · ${pct(practice.filter((p) => p.correct).length, practice.length)} correct. Private and passive comparisons exclude skipped waits. No input means no practice responses during the wait. It cannot establish attention.</p>
  <h3>Waiting and recovery</h3>
  <p>Time between consecutive openings · ${
    o.turns
      .filter((t) => t.betweenOpenings !== null)
      .map((t) => seconds(t.betweenOpenings))
      .join(' · ') || '—'
  }</p>
  <p>Start or last resolution to opening · simulated / skipped / real-time play</p>
  ${o.waits.map((w) => '<div>' + clock(w.from) + ' → ' + clock(w.to) + (w.complete ? '' : ' (unfinished)') + ' · ' + seconds(w.to - w.from) + ' / ' + seconds(w.skipped) + ' / ' + seconds(w.to - w.from - w.skipped) + '</div>').join('')}
  ${o.recovery.map((d) => '<p>Out at ' + clock(d.out) + ' · First recovery input after ' + delta(d.out, d.start) + ' · Time to ten from first input ' + seconds(d.toTenFromFirstInputMs) + ' · Extra answers ' + d.extra + ' · Admission ' + (d.admitted === undefined ? '—' : clock(d.admitted)) + ' · Next opening ' + (d.next === undefined ? '—' : clock(d.next)) + (d.closed === undefined ? '' : ' · Closed ' + clock(d.closed)) + '</p>').join('')}
  <h3>Simulated classroom</h3><p>${c.end ?? 'Stopped locally'} · ${c.completed} turns resolved · ${c.remaining.length} still in · Rotation ${c.rotation}</p>
  <details><summary>${peers.length} synthetic peers</summary>${peers.map((p) => '<div>' + p.name + ' · ' + p.status + ' · ' + p.scores.play.correct + ' successes in ' + p.turns + ' turns</div>').join('')}</details>
  <h3>Timeline · simulated time</h3>
  ${o.turns
    .filter((t) => t.invalid.length || t.correct === undefined)
    .map((t) => '<p>' + clock(t.opens) + ' excluded · ' + (t.invalid.join(', ') || 'incomplete') + '</p>')
    .join('')}
  ${o.timeline.map((e) => '<div>' + clock(e.at) + ' · ' + e.kind + ' ' + e.detail + '</div>').join('')}`;
}
export function csv(session: Session, annotation: string, runningMs: number) {
  const o = session.export().observed;
  const rows: Record<string, unknown>[] = Object.entries(o).flatMap(([type, items]) =>
    items.map((item) => ({ type, ...item })),
  );
  rows.push({ type: 'session', annotation: 'Note · ' + annotation, runningMs });
  const keys = [...new Set(rows.flatMap((o) => Object.keys(o)))];
  return [
    keys.join(','),
    ...rows.map((row) =>
      keys
        .map((k) => {
          const v = Reflect.get(row, k) ?? '';
          return '"' + String(v).replaceAll('"', '""') + '"';
        })
        .join(','),
    ),
  ].join('\r\n');
}
