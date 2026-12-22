import { finalists, finalist, type Finalist, type Options } from './finalists.ts';
import { sum, type Config } from './config.ts';
import { join } from './join.ts';
import { arena } from './arena.ts';

const labels = {
  Relay: ['Team Relay', 'Everyone plays', 'Five minutes · one point per note'],
  Survival: ['Team Survival', 'Last team standing', 'Ten to return · two returns'],
  Hybrid: ['Hybrid', 'Build, survive, showdown', 'Earn shields · five for a return'],
};
export function winterPanel(d: HTMLDialogElement, c: Config, seat?: number) {
  const panel = document.createElement('section');
  panel.className = 'winter';
  const select = (key: string, label: string, list: string[]) =>
    '<label>' +
    label +
    '<select data-key="' +
    key +
    '">' +
    list.map((x) => '<option>' + x + '</option>').join('') +
    '</select></label>';
  const cards = finalists.map((k) => {
    const [name, title, note] = labels[k];
    return (
      '<article><h3>' +
      name +
      '</h3><b>' +
      title +
      '</b><p>' +
      note +
      '</p><button class="primary" data-play="' +
      k +
      '">Play ' +
      k +
      '</button> <button data-watch="' +
      k +
      '">Watch ' +
      k +
      '</button></article>'
    );
  });
  panel.innerHTML =
    '<div class="picks">' +
    cards.join('') +
    '</div><details><summary>Finalist settings · 60 BPM, +5 per rotation</summary><div class="inputs">' +
    select('score', 'Relay scoring', ['Point', 'Streak', 'Double 30', 'Double 60', 'Practice']) +
    select('protection', 'Survival opening', ['None', 'One lap', 'Two laps', '60 seconds']) +
    select('carry', 'Hybrid advantage', ['Shields', 'Tie credit', 'None']) +
    select('finish', 'Hybrid finish', ['Standing', 'Two laps', 'Proportion']) +
    select('goal', 'Recovery notes', ['Preset', '5', '10']) +
    select('promise', 'Guaranteed return', ['Preset', 'Yes', 'No']) +
    select('small', 'Smaller teams', ['Standard', 'Extra shield']) +
    select('cap', 'Return limit', ['Preset', '0', '1', '2', '3']) +
    select('placement', 'Admission without guarantee', ['Priority', 'Tail', 'Front']) +
    select('closure', 'Survival closure', ['Either', 'Final three', 'Four minutes']) +
    select('limit', 'Elimination limit · s', ['360', '300']) +
    select('pace', 'Shared ceiling', ['180', '100']) +
    '</div><p>Practice gives one point per lap when half the team (minimum two) each get a note right. Streak adds one per five straight, capped at five. Guaranteed returns go behind the announced player. The Hybrid showdown begins at four minutes if multiple teams remain.</p></details><h3>Reference formats &amp; Phase 2 experiments</h3>';
  d.querySelector('form')!.before(panel);
  panel.onclick = (e) => {
    const b = (e.target as Element).closest('button');
    if (!b) return;
    const k = (b.dataset.play ?? b.dataset.watch) as Finalist;
    const get = (key: string) => panel.querySelector<HTMLSelectElement>('[data-key="' + key + '"]')!.value;
    const o = finalist(k, sum(c.counts), {
      score: k === 'Relay' ? (get('score') as Options['score']) : 'Point',
      protection: get('protection') as Options['protection'],
      carry: k === 'Hybrid' ? (get('carry') as Options['carry']) : 'Shields',
      finish: k === 'Hybrid' ? (get('finish') as Options['finish']) : 'Standing',
      small: k !== 'Relay' && get('small') === 'Extra shield',
    });
    if (get('goal') !== 'Preset') o.series!.goal = Number(get('goal'));
    if (get('promise') !== 'Preset') o.series!.promise = get('promise') === 'Yes';
    if (get('cap') !== 'Preset') o.cap = Number(get('cap'));
    if (k !== 'Relay') {
      if (!o.series!.promise) o.placement = get('placement') as typeof o.placement;
      if (k === 'Survival') o.closure = get('closure') as typeof o.closure;
      o.duration = Number(get('limit'));
    }
    o.maximum = Number(get('pace'));
    d.close();
    const setup = { ...c, doghouse: true, horizon: Math.max(c.horizon, o.duration) };
    if (b.dataset.play) join(setup, seat, o);
    else arena(setup, o);
  };
}
