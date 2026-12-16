import { format, summary } from './report.ts';
import type { Trial } from './report.ts';

function table(headers: string[], rows: string[][]) {
  const wrapper = document.createElement('div');
  wrapper.className = 'scroll';
  const grid = document.createElement('table');
  [headers, ...rows].forEach((values, i) => {
    const row = grid.insertRow();
    for (const value of values) {
      const cell = document.createElement(i ? 'td' : 'th');
      cell.textContent = value;
      row.append(cell);
    }
  });
  wrapper.append(grid);
  return wrapper;
}

export function comparison(trials: Trial[]) {
  return table(['Trial', 'Output', 'Click', 'Processing¹', 'Hits', 'False positives', 'Click-like', 'Raw MAE', 'Adjusted MAE'],
    trials.map((t, i) => [`#${i + 1} · ${t.mode}`, t.settings.output, t.settings.sound,
      t.settings.processing ? 'On' : 'Off', String(t.detected.length),
      String(t.interference.falsePositives ?? '—'), String(t.interference.clickLike),
      format(t.raw.ms?.absoluteMean), format(t.adjusted?.ms?.absoluteMean)]));
}

export function review(host: HTMLElement, t: Trial) {
  host.replaceChildren();
  for (const line of summary(t).split('\n')) {
    const p = document.createElement('p');
    p.textContent = line;
    host.append(p);
  }
  if (t.mode === 'Calibration') {
    host.append(table(['Click', 'Scheduled (s)', 'Delay (ms)'], t.plan.clicks.map((time, i) =>
      [String(i + 1), time.toFixed(4), format(t.calibration!.delaysMs[i])])));
    return;
  }
  const { plan, raw, adjusted, detected } = t;
  const beat = (i: number) => {
    const eighth = Math.round((plan.expected[i]!.time - plan.start) * t.settings.bpm / 30);
    return `${1 + Math.floor(eighth / 8)}.${1 + Math.floor(eighth % 8 / 2)}${eighth % 2 ? '&' : ''}`;
  };
  const scroll = document.createElement('div');
  scroll.className = 'scroll';
  const chart = document.createElement('div');
  chart.style.minWidth = (t.settings.measures * 4 + 2) * (t.settings.figures?.includes('pair') ? 100 : 46) + 'px';
  scroll.append(chart);
  const shift = (adjusted?.offsetMs ?? 0) / 1000;
  const left = Math.min(plan.start, (detected[0]?.time ?? plan.start) - Math.max(0, shift)) - .25;
  const right = Math.max(plan.end, (detected.at(-1)?.time ?? plan.end) - Math.min(0, shift)) + .25;
  function lane(label: string) {
    const row = document.createElement('div');
    row.className = 'track';
    chart.append(label, row);
    return (time: number, symbol: string, style: string, title: string) => {
      const marker = document.createElement('span');
      marker.style.left = 100 * (time - left) / (right - left) + '%';
      marker.className = style;
      marker.textContent = symbol;
      marker.title = title;
      row.append(marker);
    };
  }
  const target = lane('Expected · bar.beat');
  plan.expected.forEach((e, i) => target(e.time, beat(i), '', e.time.toFixed(4) + ' s'));
  for (const result of [raw, adjusted]) {
    if (!result) continue;
    const mark = lane(result === raw ? 'Raw' : 'Adjusted');
    result.beats.forEach((b, i) => {
      const e = plan.expected[i]!;
      if (!b) mark(e.time, '×', 'miss', 'Missing');
      else mark(e.time + b.errorMs / 1000, '●', b.errorMs < 0 ? 'early' : 'late', format(b.errorMs) + ' ms');
    });
    for (const j of result.extras) mark(detected[j]!.time - result.offsetMs / 1000, '+', 'extra', 'Extra');
  }
  host.append('Blue ● early · brown ● on time or late · × missed · + extra. Times relative to the first beat.', scroll);
  const cell = (b: typeof raw.beats[number]) => b ? format(b.errorMs) : 'Missed';
  host.append(table(['Beat', 'Expected (s)', 'Raw Δ ms', 'Adjusted Δ ms'], plan.expected.map((e, i) =>
    [beat(i), (e.time - plan.start).toFixed(3), cell(raw.beats[i]!), adjusted ? cell(adjusted.beats[i]!) : '—'])));
  const details = document.createElement('details');
  const title = document.createElement('summary');
  title.textContent = 'Attack evidence · including extras';
  details.append(title, table(['Hit', 'Time (s)', 'Confidence', 'Click similarity'], detected.map((x, i) =>
    [String(i + 1), (x.time - plan.start).toFixed(4), x.confidence?.toFixed(2) ?? '—', x.correlation?.toFixed(2) ?? '—'])));
  host.append(details);
}

export function draw(canvas: HTMLCanvasElement, history: { peak: number; floor: number; attack: boolean }[]) {
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const y = (x: number) => Math.min(156, -34 * Math.log10(Math.max(.00001, x)));
  history.forEach((m, i) => {
    const x = 960 - (history.length - i) * 8;
    ctx.fillStyle = '#dae7ed';
    ctx.fillRect(x, y(m.peak), 5, 160 - y(m.peak));
    ctx.fillStyle = '#45deba';
    ctx.fillRect(x, y(m.floor), 8, 5);
    if (m.attack) { ctx.fillStyle = '#ffad60'; ctx.fillRect(x, 0, 5, 160); }
  });
}
