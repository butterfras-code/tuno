import { el } from './components.ts';

export interface Racer { name: string; image: string; player: boolean }

export function positions(scores: number[], remaining: number) {
  const finish = Math.max(...scores) + remaining;
  return scores.map(score => finish ? score / finish : 0);
}

/** Stable lanes. The caller supplies snapshots and the projected distance left. */
export function raceTrack(racers: Racer[]) {
  const node = el('div','race-track');
  const lanes = racers.map(racer => {
    const lane = el('div','race-lane');
    lane.classList.toggle('is-player',racer.player);
    const course = el('div','race-course'), token = el('img'), points = el('b');
    token.alt = ''; token.src = racer.image;
    course.append(token);
    lane.append(el('strong','',racer.player ? 'You' : racer.name),course,points);
    node.append(lane);
    return {course,points};
  });
  return { node, update(scores: number[], remaining: number) {
    positions(scores,remaining).forEach((position,i) => {
      const {course,points} = lanes[i]!;
      course.style.setProperty('--distance',position * 100 + '%');
      points.textContent = scores[i]!.toFixed(1);
    });
  }};
}
