import { winterPanel } from './winter-panel.ts';
import { formats, rules, checkRules } from './formats.ts';
import { type Config, sum } from './config.ts';
import { runCase } from './participation.ts';
import { seconds, percent } from './view.ts';
import { arena } from './arena.ts';
import { join } from './join.ts';
import { saveLocal } from './group-report.ts';

// Keep a chosen pulse when trying other formats on this roster. Page-local only.
let lastSetup: { size: number; options: typeof rules } | undefined;
export function formatPanel(c: Config, seat: number | undefined, original: () => void) {
  const d = document.createElement('dialog');
  d.className = 'format-panel';
  d.setAttribute('aria-label', 'Competition formats');
  const size = sum(c.counts);
  const o = structuredClone(lastSetup?.size === size ? lastSetup.options : rules);
  if (lastSetup?.size !== size) o.teams = Math.min(6, Math.max(2, Math.floor(size / 3)));
  const select = (id: string, label: string, items: readonly string[]) =>
    `<label>${label}<select name="${id}">${items.map((item) => '<option>' + item + '</option>').join('')}</select></label>`;
  const num = (id: string, label: string) =>
    `<label>${label}<input name="${id}" type="number" required step="any"></label>`;
  d.innerHTML = `<div class="heading"><div><small>SEED ${c.seed} · ${size} MUSICIANS</small><h2>Competition formats</h2></div><button id="closeFormats">Close</button></div>
 <form><div class="inputs">${select('format', 'Format', formats)}${num('teams', 'Groups · 2–6')}${select('assignment', 'Assignment', ['Random', 'Section', 'Proficiency', 'Preference'])}</div>
 <div id="brief"></div>
 <details open><summary>Shared pulse</summary><div class="inputs">
 ${select('tempo', 'Raise tempo by', ['Rotation', 'Time', 'Windows'])}${select('handoff', 'Handoff', ['Fixed', 'Transition', 'Responsive'])}
 ${num('beats', 'Beats per turn')}${num('start', 'Start BPM')}${num('increase', 'Increase BPM')}${num('maximum', 'Maximum BPM')}${num('seconds', 'Time interval · s')}${num('windows', 'Window interval')}</div>
 <p>Fixed opens on the next downbeat. Transition adds a beat. Responsive advances together after all answers.</p></details>
 <details><summary>Team Relay · scoring and practice</summary><div class="inputs">
 ${select('scoring', 'Scoring', ['Points', 'Streak', 'Lives', 'Accuracy', 'Cooperative'])}${num('duration', 'Duration · s')}${num('lives', 'Shared lives')}${num('goal', 'Class goal %')}<label>Practice bonus<input name="bonus" type="checkbox"></label></div>
 <p>One bonus point per shared rotation when at least half the team, minimum two different musicians, each complete a correct private note.</p></details>
 <details><summary>Heats and Teams · recovery</summary><div class="inputs"><label>Returns<select name="cap"><option value="-1">Unlimited</option><option value="0">Disabled</option><option>1</option><option>2</option><option>3</option></select></label>
 ${select('closure', 'Close recovery', ['Final three', 'Four minutes', 'Either', 'Open'])}${select('placement', 'Admission', ['Tail', 'Front', 'Priority'])}
 <label>Sidelines<input name="sidelines" type="checkbox"></label></div><p>Tail and Front admit at the next rotation. Priority preserves the announced player's place. The Model Doghouse switch must also be on.</p></details>
 <details><summary>Investment hypotheses · descriptive only</summary>
 <p>Each weight ranges from 0 to 1. Set it to zero to remove its effect. Team defaults to neutral. Try 0.08, 0.2 and 0.4. This estimate never changes answers.</p>
 <div class="inputs">${Object.keys(o.investment)
   .map((k) => num(k, k === 'recency' ? 'Recency · s' : k))
   .join('')}</div></details>
 <div class="format-actions"><button class="primary" id="watchFormat">Watch</button><button id="playFormat">Take a seat</button><button id="compareFormats">Compare this seed</button><button id="saveFormat">Save setup</button></div>
 <p id="formatError" role="alert"></p><div id="paired"></div></form>`;
  document.body.append(d);
  winterPanel(d, c, seat);
  const form = d.querySelector('form')!;
  const field = (key: string) => form.elements.namedItem(key) as HTMLInputElement;
  const description = () => {
    d.querySelector('#brief')!.textContent = (
      {
        Original:
          'Production control · One rotation, original timing and Doghouse. Experimental options below do not apply.',
        Heats: 'Local eliminations · One finalist from each heat. Winners meet in a championship.',
        Teams: 'One representative per team · Individuals can recover. Last team standing wins.',
        'Team Relay': 'Everyone keeps playing · Score together until time runs out.',
      } as Record<string, string>
    )[field('format').value]!;
  };
  for (const [k, v] of Object.entries({ ...o, ...o.investment })) {
    if (typeof v === 'object') continue;
    if (typeof v === 'boolean') field(k).checked = v;
    else field(k).value = String(v);
  }
  description();
  form.oninput = () => {
    description();
    d.querySelector('#paired')!.replaceChildren();
  };
  d.querySelector('#closeFormats')!.addEventListener('click', () => d.close());
  d.onclose = () => d.remove();
  form.onsubmit = (e) => {
    e.preventDefault();
    for (const target of [o, o.investment])
      for (const [k, v] of Object.entries(target)) {
        if (typeof v === 'object') continue;
        const node = field(k);
        Reflect.set(
          target,
          k,
          typeof v === 'number' ? Number(node.value) : typeof v === 'boolean' ? node.checked : node.value,
        );
      }
    const err = d.querySelector('#formatError')!;
    try {
      checkRules(o);
      err.textContent = '';
    } catch (e) {
      err.textContent = String(e);
      return;
    }
    lastSetup = { size, options: structuredClone(o) };
    switch (e.submitter?.id) {
      case 'saveFormat':
        saveLocal('competition-setup', { config: c, rules: o });
        return;
      case 'watchFormat':
        d.close();
        if (o.format === 'Original') original();
        else arena(c, o);
        return;
      case 'playFormat':
        d.close();
        join(c, seat, o);
        return;
    }
    const rows = formats.map((format) => runCase(c, { ...o, format }));
    const paired = d.querySelector<HTMLElement>('#paired')!;
    paired.innerHTML = `<h3>One matched class · through five minutes or finish</h3>
  <p>Same students and seed. Original uses ${c.speed}. A dash means no observations.</p>
  <table><thead><tr><th>Format</th><th>Wait</th><th>Turn 1m</th><th>Success 3m</th><th>Struggling¹</th><th>Back²</th><th>Expired</th><th>Notes/min</th><th>End</th></tr></thead><tbody>${rows
    .map(({ five: f, duration }, i) => {
      const b = f.byGroup[0]!,
        a = f.counts;
      const pct = (n: number, d: number) => percent(d ? n / d : null);
      return (
        '<tr>' +
        [
          formats[i],
          seconds(f.wait.median),
          pct(a.firstMinute, a.n),
          pct(a.successAt[1]!, a.n),
          pct(b.successAt[1]!, b.n),
          pct(a.back, a.early),
          pct(f.summary.slow + f.summary.missed, a.turns),
          f.summary.attemptRate.toFixed(1),
          seconds(duration),
        ]
          .map((v) => '<td>' + v + '</td>')
          .join('') +
        '</tr>'
      );
    })
    .join('')}</tbody></table>
  <p>Median completed waits. Success means a correct turn by minute three. ¹ Struggling readers with a correct turn. ² Eliminated by three minutes and played again by five. Notes include all attempts per student. End uses the full horizon.</p>
  <h3>Success by minute three</h3>${rows.map(({ five: f }, i) => '<div class="race"><b>' + formats[i] + '</b><div><span style="width:' + (100 * f.counts.successAt[1]!) / f.counts.n + '%"></span></div>' + f.counts.successAt[1] + ' / ' + f.counts.n + '</div>').join('')}
  <details><summary>Investment estimate and classroom activity</summary>${rows.map(({ five: f }, i) => '<p>' + formats[i] + ' · ' + percent(f.investment.mean) + ' modeled interest · ' + percent(f.summary.watching) + ' watching · ' + percent(f.summary.away) + ' away · ' + f.summary.triggers + ' teacher flags</p>').join('')}</details>
  <button type="button">Save comparison</button>`;
    paired.querySelector('button')!.onclick = () =>
      saveLocal('comparison', { config: c, rules: o, formats, rows });
    paired.scrollIntoView({ block: 'nearest' });
  };
  d.showModal();
}
