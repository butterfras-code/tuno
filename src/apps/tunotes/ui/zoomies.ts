import { actionButton, el } from '../../../shared/ui/components.ts';
import { raceTrack } from '../../../shared/ui/race-track.ts';
import { buddies, chooseBuddy, getBuddy, resolveBuddy } from '../../../shared/theme/buddy.ts';
import { community, companionNames } from '../../../shared/brand/names.ts';
import { portrait } from '../../../official/shared/ui/buddies.ts';
import { entrants, performancePlan, racePace, type RaceResult, type Zoomies } from '../engine/zoomies.ts';
import { fingerprint } from '../domain/presets.ts';

export function raceSetup() {
  const guest: RaceResult[] = [];
  const node = el('div','race-setup');
  const select = el('select','control');
  select.setAttribute('aria-label','Race buddy');
  for (const id of buddies) select.add(new Option(companionNames[id],id));
  select.value = getBuddy();
  const keep = el('input'); keep.type = 'checkbox';
  const label = el('label'); label.append(keep,' Keep this buddy everywhere');
  label.hidden = community;
  const face = el('img'); face.alt = '';
  const refresh = () => { face.src = portrait(resolveBuddy(select.value),true); };
  select.onchange = refresh;
  refresh();
  node.append(face,select,label,el('span','','60 seconds · Correct notes × accuracy'));
  return {node, begin(session: Zoomies, history?: RaceResult[]) {
    const player = resolveBuddy(select.value);
    if (keep.checked) chooseBuddy(player);
    const buddy = el('img','race-buddy');
    buddy.src = portrait(player); buddy.alt = companionNames[player];
    const context = fingerprint(session.preset,session.adaptive,'challenge');
    const pace = racePace(history ?? guest,context,session.raceInput);
    // A student can choose the cat, but opponents are always dogs.
    const racers = entrants(player,buddies.filter(id => id !== 'Ollie')).map(id => ({
      name: companionNames[id], image: portrait(id,true), player: id === player,
      score: id === player ? () => session.score : performancePlan(pace),
    }));
    const track = raceTrack(racers);
    let last = -1;
    const update = () => {
      const elapsed = session.activeMs;
      const frame = Math.floor(elapsed / 250);
      if (last === frame) return;
      last = frame;
      track.update(racers.map(r => r.score(elapsed)),pace * (1 - elapsed / session.limitMs));
    };
    return {node:track.node,buddy,update, finish(host: HTMLElement, results: () => void) {
      if (!history && session.qualified) {
        const {correct,attempts,interrupted,rules,raceInput,bestStreak} = session;
        guest.push({context,correct,attempts,interrupted,challenge:{rules,raceInput,bestStreak,end:'completed'}});
        if (guest.length > 100) guest.shift();
      }
      update();
      const dialog = el('dialog','race-finish ui-controls');
      dialog.setAttribute('aria-labelledby','race-title');
      const title = el('h2','','Finish line'); title.id = 'race-title';
      const podium = el('div','race-podium');
      const ranked = racers.map(r => ({...r,points:r.score(session.limitMs)})).sort((a,b) => b.points-a.points);
      for (const racer of ranked) {
        const place = ranked.findIndex(r => r.points === racer.points) + 1;
        const step = el('div','race-step'), image = el('img');
        image.src = racer.image; image.alt = '';
        step.classList.toggle('is-player',racer.player);
        step.style.setProperty('--place',String(place));
        step.append(image,el('strong','',racer.player ? 'You' : racer.name),el('span','',racer.points.toFixed(2)),el('b','',String(place)));
        podium.append(step);
      }
      const next = actionButton('primary','See results',() => dialog.close());
      dialog.append(title,track.node,podium,next);
      dialog.onclose = () => { dialog.remove(); if (host.isConnected) results(); };
      host.append(dialog); dialog.showModal();
    }};
  }};
}
