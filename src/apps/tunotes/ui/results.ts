import { el } from '../../../shared/ui/components.ts';
import type { ChallengeRules } from '../engine/challenge.ts';

export function resultMetric(value: string, label: string, labelFirst = false) {
  const metric = el('p'), number = el('strong','',value), caption = el('span','',label);
  metric.append(...(labelFirst ? [caption,number] : [number,caption]));
  return metric;
}

export function scoreHint(rules?: ChallengeRules) {
  return rules?.goal === 'target' ? 'Time to goal' : rules?.scoring === 'correct' ? 'Correct notes' : 'Points × Accuracy';
}

/** Keep the portrait and recovery controls. Zero correct is still a measured score. */
export function resultOverview(stats: HTMLElement, reward: HTMLElement, metrics: HTMLElement) {
  const node = el('div','practice-result-overview');
  const empty = el('strong','result-empty','No notes attempted.');
  node.append(stats,empty,reward);
  return {
    node,
    update(attempts: number) {
      empty.hidden = attempts > 0;
      stats.hidden = metrics.hidden = !attempts;
      node.classList.toggle('no-attempts', !attempts);
    },
  };
}
