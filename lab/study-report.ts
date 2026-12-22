// Build an offline reader for trusted --matrix output, without a local server.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { grid } from './experiments.ts';
import { equity, latencyCharts, table } from './reports.ts';
import { preset } from './config.ts';
import type { aggregate } from './metrics.ts';
import { seconds } from './view.ts';

const dir = process.argv[2] ?? 'lab/results';
const cases = Object.keys(grid());
const primary = 'C-50-10-Classic-on';
const stats = (name: string): ReturnType<typeof aggregate> =>
  JSON.parse(readFileSync(join(dir, name + '.stats.json'), 'utf8'));
const css = readFileSync(new URL('./lab.css', import.meta.url), 'utf8');
function render(name: string) {
  const s = stats(name);
  const metric = (key: string) => s.statistics[key]!.mean!;
  const g = s.competitive;
  const waits = Object.entries(s.transitions);
  return (
    '<p>' +
    s.runs +
    ' classes · ' +
    Math.round(s.runs * metric('finished')) +
    ' finished · ' +
    seconds(s.waits.median) +
    ' median completed wait · ' +
    metric('correctRate').toFixed(2) +
    ' correct per seat/min · ' +
    (100 * metric('away')).toFixed(1) +
    '% away</p>' +
    equity(g) +
    '<h3>Waits in progress at cutoff</h3>' +
    table(
      'Interval|Completed|Median|Outstanding|Elapsed median|Stopped without return',
      waits.map(([label, w]) => [
        label,
        w.completed.n,
        seconds(w.completed.median),
        w.outstanding.n,
        seconds(w.outstanding.median),
        w.closed.n,
      ]),
    ) +
    '<p>Initial is the wait until first opening. Competitive runs from resolution to next opening. Earn, queue and admitted are consecutive recovery stages. Total runs from loss to next opening.</p>'
  );
}
const first = stats(primary);
const base = JSON.parse(readFileSync(join(dir, primary + '.config.json'), 'utf8'));
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Classroom Lab · Phase 1.5 findings</title><style>${css}
main{max-width:1120px}section{padding:22px}header{display:block}section[hidden]{display:none}select{max-width:100%}
</style><header><strong><i>tUno</i> Classroom Lab · Synthetic results</strong></header><main>
<section><h2>Hot Dog Relay · Phase 1.5</h2>
<p>${first.runs} matched classes per setting starting at seed ${base.seed}. The code gives condition, class size, minutes, tempo and Doghouse setting. A uses Phase 1. B–E use revised latency with no added delay, full, half and double switching costs respectively.</p>
${table(
  '50 seats · Classic|No success among struggling readers|Wait p50|Correct / seat / min|Late / class|Missed / class',
  Array.from('ABCDE').map((id) => {
    const s = stats(id + '-50-10-Classic-on'),
      g = s.competitive[0]!;
    return [
      id,
      g.zero + ' / ' + g.n,
      seconds(s.waits.median),
      ...[s.statistics.correctRate, s.statistics.slow, s.statistics.missed].map((x) => x!.mean!.toFixed(2)),
    ];
  }),
)}
<label>Show results for <select id="picker">${cases.map((x) => '<option ' + (x === primary ? 'selected' : '') + '>' + x + '</option>').join('')}</select></label>
${cases.map((x) => '<div class="case" ' + (x === primary ? '' : 'hidden') + '>' + render(x) + '</div>').join('')}</section>
<section>${latencyCharts({ ...preset(), seed: base.seed }, 1000)}<p>One attentive trial per simulated musician. Timely includes wrong submissions. Correct counts only answers inside the deadline. The last row overlaps the first two.</p></section>
</main><script>const picker=document.querySelector('#picker');picker.onchange=()=>document.querySelectorAll('.case').forEach((x,i)=>x.hidden=i!==picker.selectedIndex);</script></html>`;
writeFileSync(join(dir, 'Study.html'), html);
