import { arena } from './arena.ts';
import { identities, formats, rules, type Rules } from './formats.ts';
import { instruments } from '../src/apps/tunotes/domain/presets.ts';
import { inputInstruments, instrumentAvailability } from '../src/apps/tunotes/domain/input.ts';
import { buddies, type Buddy } from '../src/shared/theme/buddy.ts';
import { THEMES, type ThemeId } from '../src/shared/theme/registry.ts';
import { CLICK_SOUNDS, type ClickSound } from '../src/music/click-sounds.ts';
import { classroom } from './classroom.ts';
import { preset, sizes, speeds, sum, type Config } from './config.ts';
import { ranges } from './controller.ts';
import { Session } from './session.ts';
import { play } from './play.ts';

let saved:
  | {
      index: number;
      range: string;
      team: string;
      instrument: string;
      input: string;
      buddy: string;
      size: number;
    }
  | undefined;
export function join(config: Config, selected?: number, experiment?: Rules) {
  const d = document.createElement('dialog');
  document.body.append(d);
  d.setAttribute('aria-label', 'Join simulation');
  d.innerHTML = `<div class="heading"><h2>Join Hot Dog Relay</h2><button id="dismiss">Cancel</button></div>
  <form id="joinForm">
  <small>CLASSROOM · SEED ${config.seed}</small>
  <div class="inputs"><label>Class<select id="size"></select></label><label hidden id="customLabel">Total seats<input id="total" type="number" min="2" max="100" value="12"></label>
  <label>Replace seat<select id="chair"></select></label><label>Tempo<select id="pace"></select></label>
  <label>Doghouse<select id="dog"><option value="on">Ten correct</option><option value="off">Off</option></select></label></div>
  <div class="inputs"><label>Competition<select id="competition"></select></label><label id="prefer">Preferred group<select id="teamChoice"></select></label>
    <p id="paceNote">Use Formats to change group rules.</p></div>
  <small>YOUR MUSIC</small>
  <div class="inputs"><label>Instrument<select id="instrument"></select></label><label>Clef<select id="clef"></select></label><label>Written range<select id="range"></select></label>
  <label>Private input<select id="method"></select></label></div>
  <p>Competition and Doghouse use note names. Tap or type A–G with ↑ for sharp and ↓ for flat.</p>
  <div class="inputs"><label>Buddy<select id="buddy"></select></label><label>Theme<select id="theme"></select></label>
  <label>Projector click<select id="sound"></select></label><label>Volume<input type="range" min="0" max="100" value="48" id="volume"></label></div>
  <small>PLAYBACK</small>
  <div class="inputs"><label>Waiting<select id="waiting"><option value="live">Authentic · 1×</option><option value="rapid">Rapid rehearsal</option></select></label>
  <label>View<select id="view"><option>Student</option><option>Split</option></select></label>
  <label>Master audio<input id="audio" type="checkbox" checked></label></div>
  <p>Rapid skips optional waits and slows before your turn. Your responses stay on this device. No microphone or room connection.</p>
  <div class="actions"><button class="primary" id="begin">Take my seat</button><button id="quick" type="button">Quick rehearsal · 6</button></div>
  </form>`;
  const get = (id: string) => d.querySelector<HTMLSelectElement>('#' + id)!;
  const options = (id: string, items: string[][], value?: string) => {
    const node = get(id);
    node.replaceChildren(...items.map(([v, label]) => new Option(label ?? v, v)));
    if (value && items.some(([v]) => v === value)) node.value = value;
  };
  d.onclose = () => d.remove();
  get('dismiss').onclick = () => d.close();
  options('size', [
    ['current', sum(config.counts) + ' · Current class'],
    ...[6, ...sizes].map((n, i) => [
      String(n),
      n +
        ' · ' +
        [
          'Quick rehearsal',
          'Small group',
          'Beginner sectional',
          'Mixed ensemble',
          'Large ensemble',
          'Concert band',
          'Stress test',
        ][i],
    ]),
    ['custom', 'Custom'],
  ]);
  options(
    'competition',
    formats.map((f) => [f]),
    experiment?.format ?? 'Original',
  );
  if (experiment?.series) {
    get('competition').selectedOptions[0]!.textContent =
      experiment.series.kind === 'Survival'
        ? 'Team Survival'
        : experiment.series.kind === 'Relay'
          ? 'Team Relay'
          : 'Hybrid';
    get('competition').disabled = true;
    get('dog').closest('label')!.hidden = true;
    get('pace').closest('label')!.hidden = true;
  }
  const current = () => {
    const size = get('size').value;
    if (size === 'current') return config;
    const { counts, beginner } = preset(
      size === 'custom' ? Math.min(100, Math.max(2, Number(get('total').value))) : Number(size),
    );
    return { ...config, counts, beginner };
  };
  const groupCount = () =>
    Math.min(
      sum(current().counts),
      (experiment?.series ? undefined : experiment?.teams) ??
        Math.min(6, Math.max(2, Math.floor(sum(current().counts) / 3))),
    );
  function groupSettings() {
    const original = get('competition').value === 'Original';
    get('prefer').hidden = original;
    get('pace').disabled = !original;
    get('dog').disabled = get('competition').value === 'Team Relay';
    get('paceNote').textContent = original
      ? 'Original classroom rules'
      : (experiment ?? rules).start + ' BPM · ' + groupCount() + ' groups · Edit in Formats';
    options(
      'teamChoice',
      [['-1', 'As assigned'], ...identities.slice(0, groupCount()).map((n, i) => [String(i), n])],
      get('teamChoice').value,
    );
  }
  get('competition').onchange = groupSettings;
  function seats() {
    groupSettings();
    const custom = get('size').value === 'custom';
    get('customLabel').hidden = !custom;
    get('total').disabled = !custom;
    options(
      'chair',
      [
        ['random', 'Random seat'],
        ...classroom(current()).map((p, i) => [String(i), p.name + ' · ' + p.code]),
      ],
      get('size').value === 'current' ? selected?.toString() : undefined,
    );
  }
  get('size').onchange = get('total').onchange = seats;
  seats();
  options(
    'pace',
    speeds.map((v) => [v, v === 'Custom' ? v + ' · ' + config.start + ' BPM' : v + ' · 60 BPM']),
    config.speed,
  );
  get('dog').value = config.doghouse ? 'on' : 'off';
  options(
    'buddy',
    buddies.map((v) => [v]),
  );
  options(
    'theme',
    THEMES.map((t) => [t.id, t.label]),
  );
  options('sound', [...CLICK_SOUNDS.map((c) => [c.value, c.label]), ['off', 'Off']], 'wood');
  options(
    'instrument',
    instruments.map((i) => [i.id, i.name]),
    'tuba',
  );
  options(
    'clef',
    [...new Set(instruments.map((i) => i.clef))].map((c) => [c]),
  );
  function methods() {
    const r = ranges.find((r) => r.id === get('range').value)!;
    options(
      'method',
      [
        ['names', 'Note names'],
        ['fixed-do', 'Fixed do'],
        ['movable-do', 'Movable do'],
        ...inputInstruments
          .filter(
            (i) =>
              (!i.instrument || i.instrument === r.instrument) && !instrumentAvailability(i, r).disabled,
          )
          .map((i) => [i.value, i.label]),
      ],
      get('method').value,
    );
  }
  function music() {
    const id = get('instrument').value;
    get('clef').value = instruments.find((i) => i.id === id)!.clef;
    options(
      'range',
      ranges
        .filter((r) => r.instrument === id)
        .map((r) => [r.id, r.name.split(' — ').at(-1)! + ' · ' + r.range.join('–')]),
      id + '-one-and-half-octaves',
    );
    methods();
  }
  get('instrument').onchange = music;
  get('clef').onchange = () => {
    get('instrument').value = instruments.find((i) => i.clef === get('clef').value)!.id;
    music();
  };
  get('range').onchange = methods;
  music();
  if (experiment?.series && saved && saved.size === sum(config.counts)) {
    get('chair').value = String(selected ?? saved.index);
    get('instrument').value = saved.instrument;
    music();
    get('range').value = saved.range;
    methods();
    get('teamChoice').value = saved.team;
    get('buddy').value = saved.buddy;
    get('method').value = saved.input;
  }
  const form = d.querySelector('form')!;
  get('quick').onclick = () => {
    get('size').value = '6';
    seats();
    form.requestSubmit();
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const c = { ...current(), doghouse: get('dog').value === 'on', speed: get('pace').value };
    const index =
      get('chair').value === 'random'
        ? Math.floor(Math.random() * sum(c.counts))
        : Number(get('chair').value);
    const range = get('range').value;
    d.close();
    const options = {
      input: get('method').value,
      buddy: get('buddy').value as Buddy,
      theme: get('theme').value as ThemeId,
      sound: get('sound').value as ClickSound | 'off',
      volume: Number(get('volume').value),
      audio: d.querySelector<HTMLInputElement>('#audio')!.checked,
      rapid: get('waiting').value === 'rapid',
      split: get('view').value === 'Split',
    };
    if (experiment?.series)
      saved = {
        index,
        range,
        team: get('teamChoice').value,
        instrument: get('instrument').value,
        input: options.input,
        buddy: options.buddy,
        size: sum(c.counts),
      };
    const format = get('competition').value as Rules['format'];
    if (format === 'Original') play(new Session(c, index, range), options);
    else
      arena(
        c,
        { ...(experiment ?? rules), format, teams: groupCount() },
        { index, range, team: Number(get('teamChoice').value) },
        options,
      );
  };
  d.showModal();
}
