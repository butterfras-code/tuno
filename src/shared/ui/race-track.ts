import { el } from './components.ts';

export interface Racer { name: string; image: string; player: boolean }

/**
 * The clock advances the front of the pack. Resolve equal scores together, from
 * back to front. When a falling score leaves someone ahead of their ideal spot,
 * let them coast there and give each passing group a share of the open track.
 * Only the deadline releases the final sliver of track for a last-tick pass.
 */
export function positions(scores: readonly number[], elapsed: number, previous: readonly number[]) {
  const groups = [...new Set(scores)].sort((a,b) => a-b);
  const high = groups[groups.length-1]!;
  const front = elapsed === 1 ? 1 : elapsed * .99;
  const next = [...previous];
  let behind = 0;
  for (const [index,score] of groups.entries()) {
    const ideal = high ? front * score / high : 0;
    const gap = index ? Math.min(.012,(front-behind)/(groups.length-index)) : 0;
    let distance = Math.max(ideal,behind+gap);
    for (const [i,value] of scores.entries()) if (value === score) distance = Math.max(distance,previous[i]!);
    for (const [i,value] of scores.entries()) if (value === score) next[i] = distance;
    behind = distance;
  }
  return next;
}

/** Stable lanes. Feed increasing fractions of active time, independent of wall time. */
export function raceTrack(racers: Racer[]) {
  const node = el('div','race-track');
  let distances = racers.map(() => 0);
  const lanes = racers.map(racer => {
    const lane = el('div','race-lane');
    lane.classList.toggle('is-player',racer.player);
    const course = el('div','race-course'), trail = el('span','race-trail'), token = el('img'), points = el('b');
    token.alt = ''; token.src = racer.image;
    trail.append(token); course.append(trail);
    lane.append(el('strong','',racer.player ? 'You' : racer.name),course,points);
    node.append(lane);
    return {trail,points};
  });
  return { node, update(scores: number[], elapsed: number) {
    const next = positions(scores,elapsed,distances);
    node.classList.toggle('last-stretch',elapsed >= 5/6);
    node.classList.toggle('finished',elapsed === 1);
    next.forEach((position,i) => {
      const {trail,points} = lanes[i]!;
      trail.classList.toggle('moving',position > distances[i]!);
      trail.style.width = position * 100 + '%';
      const score = scores[i]!.toFixed(1);
      if (points.textContent !== score) points.textContent = score;
    });
    distances = next;
  }};
}
