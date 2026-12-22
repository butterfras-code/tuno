import { distribution } from './distribution.ts';
import type { Result } from './metrics.ts';
import { aggregate, results as simResults } from './metrics.ts';
import { outcomes } from './observation.ts';
import { conditions, comparisons, prepared, tempos } from './experiments.ts';
import { Simulation } from './engine.ts';
import type { Config } from './config.ts';
import { el, seconds, clock, report } from './view.ts';

export function table(headers: string, rows: unknown[][]) {
  return (
    '<div class="scroll"><table><thead><tr>' +
    headers
      .split('|')
      .map((h) => '<th>' + h + '</th>')
      .join('') +
    '</tr></thead><tbody>' +
    rows.map((row) => '<tr>' + row.map((x) => '<td>' + x + '</td>').join('') + '</tr>').join('') +
    '</tbody></table></div>'
  );
}
const pct = (n: number | null | undefined) => (n == null ? '—' : (100 * n).toFixed(1) + '%');
const tally = (n: number, total: number) => n + ' · ' + pct(total ? n / total : null);
export function equity(groups: Result['competitive']) {
  const legend = outcomes
    .map((v, i) => '<span><b class="pop' + i + '">' + (i + 1) + '</b> ' + v + '</span>')
    .join('');
  return (
    '<h3>Competitive participation</h3><p>Each musician appears once per class. Percentages use everyone in that row, including seats without a turn.</p><div class="legend">' +
    legend +
    '</div>' +
    groups
      .map(
        (g) =>
          '<div class="band"><strong>' +
          g.group +
          '</strong><div class="stack">' +
          g.counts
            .map(
              (x, i) =>
                '<div class="pop' +
                i +
                '" style="width:' +
                (100 * x) / (g.n || 1) +
                '%" title="' +
                outcomes[i] +
                ' · ' +
                tally(x, g.n) +
                '">' +
                (x / (g.n || 1) > 0.09 ? x : '') +
                '</div>',
            )
            .join('') +
          '</div><b>' +
          pct(g.shares[3]) +
          ' success</b></div>',
      )
      .join('') +
    table(
      'Group|Seats|1 · No turn|2 · No answer¹|3 · No correct²|4 · Succeeded|Zero success',
      groups.map((g) => [g.group, g.n, ...g.counts.map((x) => tally(x, g.n)), tally(g.zero, g.n)]),
    ) +
    '<p>¹ Had a turn but never submitted. ² Submitted without a correct answer. Zero success combines 1–3.</p>' +
    table(
      'Group|Turns|Sent|Correct|Correct / sent|Correct / turn|Late|Missed|Admitted|Played again',
      groups.map((g) => [
        g.group,
        g.turns,
        g.submitted,
        g.correct,
        pct(g.accuracy),
        pct(g.successRate),
        g.late,
        g.missed,
        g.admissions,
        g.returns,
      ]),
    ) +
    '<h3>First success and first elimination</h3><p>Median time since start for successes and elapsed observation for those still without success. Last columns show median correct turns and seat counts by first elimination status.</p>' +
    table(
      'Group|First success|No success by end|Before first loss|Never out so far',
      groups.map((g) => [
        g.group,
        ...[g.first, g.unreached].map((x) => seconds(x.median) + ' · n=' + x.n),
        ...[g.beforeOut, g.stillInFirstLife].map((x) => (x.median ?? '—') + ' · n=' + x.n),
      ]),
    )
  );
}
function minutes(x: Result) {
  const points = x.observation.flatMap((t) => t.data ?? []);
  const last = x.observation[4]!.data;
  return (
    '<h3>Five-minute observation</h3><div class="note">' +
    (last
      ? tally(last.successful, last.size) +
        ' with a competitive success · ' +
        last.active +
        ' in competition · ' +
        last.practicing +
        ' practicing · ' +
        last.away +
        ' away'
      : x.end === 'natural'
        ? 'Game finished at ' + clock(x.summary.elapsed) + '. No activity imputed after victory.'
        : x.end
          ? 'Observation ended before five minutes.'
          : 'Five minutes not reached yet.') +
    '</div>' +
    table(
      'Minute|In|Eligible¹|Doghouse|Earning|Queued|Readmitted²|Out|Practice|Watch|Away|Playing',
      x.observation.map(({ minute, data: d, status }) =>
        d
          ? [
              minute,
              d.active,
              d.eligible,
              d.doghouse,
              d.recovering,
              d.queued,
              d.admitted,
              d.out,
              d.practicing,
              d.watching,
              d.away,
              d.playing,
            ]
          : [minute, status],
      ),
    ) +
    '<p>¹ In the rotation excluding the current player. ² Back on the roster awaiting a first opening. Doghouse counts recovery and queue before closure. Roles and activities overlap.</p>' +
    table(
      'Minute|Relay right / sent|Private|Recovery|Seats successful|Turns p50 / max|Successes p50 / max',
      points.map((d) => [
        d.at / 60000,
        ...[d.play, d.practice, d.recovery].map((x) => x.correct + ' / ' + x.attempts),
        tally(d.successful, d.size),
        ...[d.opportunities, d.successes].map((x) => x.median + ' / ' + x.max),
      ]),
    ) +
    table(
      'Minute|Musical idle p50 / max|Since opening p50 / max|Flags|Flag gap p50 / max',
      points.map((d) => [
        d.at / 60000,
        ...[d.musicalIdle, d.competitiveIdle, d.gaps].flatMap((x, i) => [
          ...(i === 2 ? [d.flags] : []),
          seconds(x.median) + ' / ' + seconds(x.max),
        ]),
      ]),
    ) +
    '<p>Flags count inferred misses and upward crossings of 10% away. Intervals include the observation edges.</p>'
  );
}

function queue(x: Result) {
  const labels = [
    'Start → first turn',
    'Resolution → next turn',
    'Out → earned',
    'Earned → roster',
    'Roster → opening',
    'Out → next opening',
  ];
  const stages = Object.values(x.transitions);
  return (
    '<h3>Who is still waiting?</h3><div class="pipeline">' +
    stages
      .slice(2, 5)
      .map(
        (v, i) =>
          '<div><strong>' +
          v.outstanding.length +
          '</strong> ' +
          ['earning', 'queued', 'back, waiting'][i] +
          '</div>',
      )
      .join(' → ') +
    '</div>' +
    table(
      'Interval|Completed|Median / p90|Still waiting|Elapsed median|Longest outstanding|Closed',
      stages.map((s, i) => {
        const t = distribution(s.completed),
          w = s.outstanding.toSorted((a, b) => b.elapsed - a.elapsed);
        return [
          labels[i],
          t.n,
          seconds(t.median) + ' / ' + seconds(t.p90),
          w.length,
          seconds(distribution(w.map((x) => x.elapsed)).median),
          w.length ? w[0]!.name + ' · ' + seconds(w[0]!.elapsed) : '—',
          s.closed.length,
        ];
      }),
    ) +
    '<p>Unfinished waits show time so far. Closure or victory ends a wait without completing the transition. These intervals stay out of completed medians.</p>'
  );
}
export function runReport(sim: Simulation) {
  const x = simResults(sim);
  const views = [
    () =>
      equity(x.competitive) +
      '<h3>Individual results · fewest relay successes first</h3>' +
      table(
        'Musician|Turns|Submitted|Relay correct|Private correct|Recovery correct|First success',
        x.students
          .toSorted((a, b) => a.scores.play.correct - b.scores.play.correct)
          .map((s) => [
            s.name,
            s.turns,
            s.scores.play.attempts,
            s.scores.play.correct,
            s.scores.practice.correct,
            s.scores.doghouse.correct,
            seconds(s.firstSuccess),
          ]),
      ),
    () => minutes(x),
    () => queue(x),
    () => report(sim),
  ];
  el('report').innerHTML =
    '<div class="tabs">' +
    ['Participation', 'Five minutes', 'Waits', 'Full results']
      .map((v) => '<button>' + v + '</button>')
      .join('') +
    '</div><div id="panel"></div>';
  const buttons = el('report').querySelectorAll('button');
  buttons.forEach(
    (b, i) =>
      (b.onclick = () => {
        buttons.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        el('panel').innerHTML = views[i]!();
        el('report').scrollTop = 0;
      }),
  );
  buttons[0]!.click();
}

export function latencyCharts(c: Config, classes = 100) {
  const rows = prepared(c, classes);
  return (
    '<h3>Prepared response times · ' +
    (c.legacy ? 'legacy' : 'revised') +
    '</h3><p>' +
    classes +
    ' seeded classes · representative pitch, no switching. Each bar covers 150 ms through 6 seconds, with overflow at right. Vertical mark at 4 seconds. Each row scales to its peak.</p>' +
    rows
      .map(
        (x) =>
          '<div class="band"><strong>' +
          x.group +
          '</strong><div class="hist">' +
          x.hist
            .map((v) => '<span style="height:' + (v * 100) / Math.max(1, ...x.hist) + '%"></span>')
            .join('') +
          '</div>' +
          seconds(x.timing.median) +
          ' median</div>',
      )
      .join('') +
    '<p>Timely / correct as percentages of all prepared trials, by BPM.</p>' +
    table(
      'Group|n|' + tempos.join('|'),
      rows.map((x) => [
        x.group,
        x.timing.n,
        ...x.windows.map((w) =>
          x.timing.n ? pct(w.timely / x.timing.n) + ' / ' + pct(w.correct / x.timing.n) : '—',
        ),
      ]),
    )
  );
}
export function experiments(c: Config) {
  const host = el('comparison');
  host.innerHTML =
    '<p>Use the current roster settings. Each condition gets the same sequence of class seeds. A uses Phase 1. B–E share revised cue recognition and vary switching time.</p><button id="compare" class="primary">Compare 10 classes per condition</button><div id="summary"></div>' +
    latencyCharts(c);
  const button = el('compare') as HTMLButtonElement;
  button.onclick = async () => {
    button.disabled = true;
    const sets: ReturnType<typeof aggregate>[] = [];
    for (const { config, id } of comparisons(c)) {
      const runs: Result[] = [];
      for (let i = 0; i < 10; i++) {
        if (!button.isConnected || !host.closest('dialog')!.open) return;
        button.textContent = id + ' · class ' + (i + 1) + ' / 10';
        await new Promise((resolve) => setTimeout(resolve, 0));
        const sim = new Simulation({ ...config, seed: (config.seed + i) >>> 0 });
        sim.advance();
        runs.push(simResults(sim));
      }
      sets.push(aggregate(runs));
    }
    if (!button.isConnected) return;
    button.textContent = 'Completed 50 runs';
    el('summary').innerHTML =
      table(
        'Condition|Finished|Wait p50|Correct / min / seat|Away|Struggling success',
        sets.map((s, i) => [
          ['A · Legacy', 'B · Off', 'C · Default', 'D · Half', 'E · Double'][i],
          pct(s.statistics.finished!.mean),
          seconds(s.waits.median),
          s.statistics.correctRate!.mean!.toFixed(1),
          pct(s.statistics.away!.mean),
          pct(s.competitive[0]!.shares[3]),
        ]),
      ) +
      '<label>Explore pooled outcomes <select id="case">' +
      conditions.map((x) => '<option>' + x + '</option>').join('') +
      '</select></label><div id="pooled"></div>';
    const input = el('case') as HTMLSelectElement;
    const show = () => {
      el('pooled').innerHTML = equity(sets[input.selectedIndex]!.competitive);
    };
    input.selectedIndex = 2;
    input.onchange = show;
    show();
  };
}
