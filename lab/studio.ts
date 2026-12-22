import { THEMES } from '../src/shared/theme/registry.ts';
import { buddies } from '../src/shared/theme/buddy.ts';
import { inputInstruments, instrumentAvailability } from '../src/apps/tunotes/domain/input.ts';
import { ranges } from './controller.ts';
import { Projector } from './pulse.ts';
import { identities } from './formats.ts';
import { groupData, saveLocal } from './group-report.ts';
import { setup, round, scenes, hybridScenes, survivalScenes, seek } from './scenes.ts';
import type { mountStudio, Role, Commands } from './studio-views.ts';
import type { Settings } from './student.ts';

const get = <T extends HTMLElement = HTMLSelectElement>(id: string) => document.getElementById(id) as T;
const box = (id: string) => get<HTMLInputElement>(id);
const prefs: Settings = { input: 'names', buddy: 'Daisy', theme: 'sunny' };
const o: typeof setup = { ...setup, format: 'Team Survival' };
const frame = document.querySelector('iframe')!,
  dialog = document.querySelector('dialog')!;
const displays = new Map<Window, { role: Role; view?: ReturnType<typeof mountStudio> }>();
let m = round(o),
  paused = true,
  ended = false,
  scene = 'Join',
  last = 0,
  role: Role = 'Student';
const pulse = new Projector({ accent: true, clickSound: 'wood', clickVolume: 48 });
function say(t: string) {
  get('notice').textContent = t;
}
function sound() {
  if (!paused && box('click').checked)
    pulse.enable((state) => {
      if (state !== 'running') {
        m.flag('Audio ' + state);
        say('Audio ' + state);
      }
    });
  else pulse.cancel(m.now);
}
function sync() {
  if (paused || ended || m.end) return false;
  const t = performance.now(),
    delta = t - last;
  if (delta > 250) m.flag('Late refresh');
  last = t;
  m.advance(m.now + delta);
  if (m.end) {
    paused = true;
    pulse.cancel(m.now);
    paint();
    return false;
  }
  if (box('click').checked) pulse.tick(m.now, m.grid);
  return true;
}
function transport() {
  if (m.end || ended) return;
  if (!paused) {
    if (!sync()) return;
    m.flag('Pause');
  }
  paused = !paused;
  last = performance.now();
  sound();
  paint();
}
function paint() {
  get('play').textContent = m.end || ended ? 'Again' : paused ? (m.now ? 'Resume' : 'Start') : 'Pause';
  get('skip').disabled = !!m.skipReason || ended;
  get('skip').textContent = m.human!.status === 'recovering' ? 'Recovery first' : 'Skip wait';
  get('skip').title = m.skipReason || 'Jump to the lead-in';
  for (const [w, d] of displays) {
    if (w.closed) {
      d.view?.dispose();
      displays.delete(w);
      continue;
    }
    d.view?.update(paused, ended);
  }
}
function mount(w: Window, r: Role) {
  displays.get(w)?.view?.dispose();
  const render = (w as Window & { mountStudio?: typeof mountStudio }).mountStudio;
  if (!render) return;
  const design = get('design').value;
  const view = render(
    m,
    {
      ...prefs,
      design: design === 'mix' ? (r === 'Projector' ? 'C' : 'A') : design,
      role: r,
      still: box('reduce').checked,
      scene,
    },
    commands,
  );
  displays.set(w, { role: r, view });
  view.update(paused, ended);
  w.onblur = () => {
    if (!paused && r === 'Student' && !w.document.hasFocus()) m.flag('Student view lost focus');
  };
  w.onpagehide = () => {
    if (displays.get(w)?.view === view) {
      view.dispose();
      displays.delete(w);
    }
  };
}
function redraw() {
  for (const [w, d] of displays) if (!w.closed) mount(w, d.role);
  paint();
}
function reset(to = 'Join') {
  paused = true;
  ended = false;
  pulse.close(m.now);
  scene = to;
  m = round(o);
  if (to !== 'Join') {
    let found = seek(m, to);
    if (['Win', 'Loss', 'Last teammate', 'Time limit'].includes(to))
      for (let trial = 1; !found && trial <= (to === 'Last teammate' ? 50 : 10); trial++) {
        m = round({ ...o, trial: o.trial + trial });
        found = seek(m, to);
      }
    if (!found) {
      scene = 'Join';
      m = round(o);
      say('Scene unavailable in this round');
    } else say('Scripted preview · trial ' + m.config.trial);
  } else say('Live seat · ' + m.human!.p.name);
  get('format').value = o.format;
  get('scene').replaceChildren(
    ...[
      ...scenes.filter((s) => s !== 'Final minute' || o.format === 'Relay'),
      ...(o.format === 'Hybrid' ? hybridScenes : o.format === 'Team Survival' ? survivalScenes : []),
    ].map((s) => new Option(s)),
  );
  commands.watch = scene !== 'Practice';
  get('scene').value = scene;
  get('save').disabled = scene !== 'Join';
  redraw();
}
const commands: Commands = {
  sync,
  refresh: paint,
  transport,
  watch: true,
  finish() {
    if (!paused) transport();
    ended = true;
    paint();
  },
  change(patch) {
    Object.assign(o, patch);
    o.team = Math.min(o.teams - 1, o.team);
    reset();
  },
  again(shuffle) {
    o.trial++;
    if (shuffle) o.draw++;
    reset();
  },
  join(team) {
    o.team = team;
    reset();
  },
};
get('play').onclick = () => (m.end || ended ? commands.again(false) : transport());
get('reset').onclick = () => {
  o.trial = 0;
  reset();
};
get('click').onchange = sound;
get('skip').onclick = () => {
  if (!paused && !sync()) return;
  pulse.cancel(m.now);
  m.act({ kind: 'skip' });
  last = performance.now();
  paint();
};
get('save').onclick = () => {
  if (!paused) transport();
  saveLocal('studio-session', {
    ...groupData(m),
    studio: { ...prefs, design: get('design').value, still: box('reduce').checked, endedByTeacher: ended },
  });
};
get('design').onchange = redraw;
get('reduce').onchange = redraw;
get('theme').replaceChildren(...THEMES.map((t) => new Option(t.label, t.id)));
get('theme').onchange = () => {
  prefs.theme = get('theme').value as Settings['theme'];
  redraw();
};
get('scene').onchange = () => reset(get('scene').value);
get('format').onchange = () => commands.change({ format: get('format').value as typeof o.format });
for (const b of document.querySelectorAll<HTMLButtonElement>('nav button')) {
  b.setAttribute('aria-pressed', String(b.textContent === role));
  b.onclick = () => {
    role = b.textContent as Role;
    for (const c of document.querySelectorAll<HTMLButtonElement>('nav button'))
      c.setAttribute('aria-pressed', String(c === b));
    mount(frame.contentWindow!, role);
  };
}
get('popup').onclick = () => {
  const w = open('/stage', '_blank', 'popup,width=1280,height=720'),
    selected = role;
  if (!w) {
    say('Allow local popups');
    return;
  }
  let polls = 0;
  const handle = setInterval(() => {
    if (++polls > 200) {
      clearInterval(handle);
      say('View unavailable');
      return;
    }
    if (w.closed) {
      clearInterval(handle);
      return;
    }
    if ((w as Window & { mountStudio?: unknown }).mountStudio) {
      clearInterval(handle);
      mount(w, selected);
    }
  }, 50);
};
get('full').onclick = () =>
  void get('canvas')
    .requestFullscreen()
    .catch(() => say('Full screen unavailable'));
for (const s of [
  '1920×1080',
  '1366×768',
  '1366×650',
  '1280×720',
  '390×844',
  '844×390',
  '768×1024',
  '400×650',
  '768×800',
])
  get('viewport').add(new Option(s));
function resize() {
  const { clientWidth: w, clientHeight: h } = get('canvas'),
    [x, y] = get('viewport').value.split('×').map(Number);
  const width = x || w,
    height = y || h;
  Object.assign(frame.style, {
    width: width + 'px',
    height: height + 'px',
    transform: 'translate(-50%,-50%) scale(' + Math.min(w / width, h / height, 1) + ')',
  });
}
new ResizeObserver(resize).observe(get('canvas'));
get('viewport').onchange = resize;
function methods() {
  const r = ranges.find((r) => r.id === get('range').value)!;
  get('input').replaceChildren(
    new Option('Note names', 'names'),
    new Option('Fixed do', 'fixed-do'),
    new Option('Movable do', 'movable-do'),
    ...inputInstruments
      .filter(
        (i) => (!i.instrument || i.instrument === r.instrument) && !instrumentAvailability(i, r).disabled,
      )
      .map((i) => new Option(i.label, i.value)),
  );
}
get('range').replaceChildren(...ranges.map((r) => new Option(r.name, r.id)));
get('range').onchange = methods;
get('buddy').replaceChildren(...buddies.map((b) => new Option(b)));
get('size').replaceChildren(...[6, 9, 15, 24, 35, 50, 64].map((n) => new Option(String(n))));
get('size').onchange = () => {
  box('seat').max = get('size').value;
  box('seat').value = '1';
  const n = +get('size').value === o.size ? o.teams : Math.min(6, Math.floor(+get('size').value / 3));
  const choice = +get('team').value;
  get('team').replaceChildren(
    new Option('Automatic', '-1'),
    ...identities.slice(0, n).map((name, i) => new Option(name, String(i))),
  );
  get('team').value = String(choice < n ? choice : -1);
};
get('setup').onclick = () => {
  if (!paused) transport();
  get('team').replaceChildren(
    new Option('Automatic', '-1'),
    ...identities.slice(0, o.teams).map((n, i) => new Option(n, String(i))),
  );
  for (const [key, v] of Object.entries({
    ...o,
    ...prefs,
    team: o.assignment === 'Preference' ? o.team : -1,
    seat: o.seat + 1,
  }))
    if (get(key) && !['double', 'input'].includes(key)) get(key).value = String(v);
  box('seat').max = String(o.size);
  get('double').selectedIndex = Number(o.double);
  get('research').hidden = o.format !== 'Team Survival';
  get('bonus').hidden = o.format !== 'Relay';
  methods();
  get('input').value = prefs.input;
  dialog.showModal();
};
get('cancel').onclick = () => dialog.close();
document.querySelector('form')!.onsubmit = () => {
  prefs.buddy = get('buddy').value as Settings['buddy'];
  prefs.input = get('input').value;
  const size = +get('size').value,
    team = +get('team').value;
  if (size !== o.size) o.teams = Math.max(2, Math.min(6, Math.floor(size / 3), size));
  commands.change({
    size,
    returns: +get('returns').value,
    placement: get('placement').value as typeof o.placement,
    winner: get('winner').value as typeof o.winner,
    seed: +get('seed').value,
    seat: +get('seat').value - 1,
    team,
    assignment: team < 0 ? (o.assignment === 'Proficiency' ? 'Proficiency' : 'Random') : 'Preference',
    range: get('range').value,
    double: !!get('double').selectedIndex,
    trial: 0,
    draw: 0,
  });
};
frame.onload = () => mount(frame.contentWindow!, role);
reset();
mount(frame.contentWindow!, role);
setInterval(() => {
  if (!paused && sync()) paint();
}, 20);
document.onvisibilitychange = () => {
  if (!paused && document.hidden) {
    m.flag('Hidden workbench');
    transport();
    say('Paused · keep the studio visible');
  }
};
window.onpagehide = () => {
  paused = true;
  pulse.close(m.now);
  for (const w of displays.keys()) if (w !== frame.contentWindow) w.close();
};
