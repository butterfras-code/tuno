import { Zoomies } from '../engine/zoomies.ts';
import { resultReward } from './result-reward.ts';
import { resultOverview, scoreHint } from './results.ts';
import { actionButton, el } from '../../../shared/ui/components.ts';
import { Challenge, describeRules } from '../engine/challenge.ts';
import { clefForPitch } from '../domain/presets.ts';
import { renderStaff } from './staff.ts';

function button(label: string, action: () => void, primary = false) {
  const node = el('button', `control${primary ? ' control--primary' : ''}`, label);
  node.type = 'button'; node.addEventListener('click', action); return node;
}
/** One persistent note area for the entire round, including its scoreboard. */
export function challengeScene(actions: { ready: () => void; resume: () => void; retry: () => void; edit: () => void }) {
  const node = el('section','challenge-scene'); node.hidden = true; node.setAttribute('aria-label','Challenge note area');
  const backdrop = el('div','challenge-backdrop'); backdrop.setAttribute('aria-hidden','true');
  const notation = el('div','challenge-notation');
  notation.tabIndex = -1;
  const hud = el('div','challenge-hud');
  const status = el('p'); status.id = 'challenge-status'; status.setAttribute('role','timer');
  const stats = el('p'); stats.id = 'challenge-stats';
  const progress = el('strong','challenge-goal'), elapsed = el('span','challenge-elapsed');
  const bar = el('div','challenge-time-bar');
  bar.setAttribute('aria-hidden','true');
  hud.append(bar,progress,status,elapsed);
  const interlude = el('div','challenge-interlude');
  const announcement = el('p','challenge-announcement'); announcement.setAttribute('role','status'); announcement.setAttribute('aria-live','polite'); announcement.setAttribute('aria-atomic','true');
  const cue = el('h2','challenge-cue'); cue.tabIndex = -1;
  const instruction = el('p','muted');
  const ready = button('Ready',actions.ready,true), resume = actionButton('primary','Resume',actions.resume);
  interlude.classList.add('ui-controls');
  interlude.append(cue,instruction,ready,resume);
  const dogSlot = el('div','challenge-dog');
  const treat = el('p','treat-progress'); treat.id = 'challenge-treat-progress';
  dogSlot.append(stats,treat);
  const board = el('section','challenge-scoreboard session-results'); board.id = 'challenge-result'; board.hidden = true;
  const title = el('h2','scoreboard-title','Challenge complete'); title.tabIndex = -1;
  const value = el('p','scoreboard-value');
  const number = el('strong'), unit = el('span'); value.append(number,unit);
  const hint = el('p','practice-result-score-hint');
  const statsOverview = el('div','practice-result-stats'); statsOverview.append(value,hint);
  const metrics = el('dl','scoreboard-metrics practice-result-metrics');
  const metric = (label: string, id: string) => {
    const group = el('div'), term = el('dt','',label), amount = el('dd'); amount.id = id;
    group.append(term,amount); metrics.append(group); return amount;
  };
  const correct = metric('Correct','challenge-correct'), accuracy = metric('Accuracy','challenge-accuracy'), streak = metric('Best streak','challenge-streak');
  const message = el('p','scoreboard-message result-message');
  const reward = resultReward();
  const controls = el('div','control-row result-controls'); const retry = button('Play again',actions.retry,true); controls.append(retry,button('Change setup',actions.edit));
  const details = el('details','round-details practice-result-details');
  const detailList = el('dl'); details.append(el('summary','','Round details'),detailList);
  const overview = resultOverview(statsOverview,reward.node,metrics);
  board.append(title,overview.node,metrics,message,controls,details);
  node.append(backdrop,hud,notation,interlude,dogSlot,board,announcement);
  let round = -1, lastPhase = '';
  const phase = (s: Challenge) => s.state === 'finished' ? 'finished' : s.state === 'paused' ? 'paused' : s.phase;
  return {
    node, notation, dogSlot, treat, hud,
    update(s: Challenge, remaining: number, showKeySignature = false, classHold = false) {
      const state = phase(s);
      if (round !== s.session) {
        round = s.session; lastPhase = ''; details.open = false;
        const background = renderStaff(s.pitch,clefForPitch(s.preset,s.pitch),s.preset.key,s.preset.keyless,showKeySignature);
        background.querySelectorAll('.notehead,.note-accidental,.ledger').forEach(n=>n.remove());
        background.removeAttribute('aria-label'); backdrop.replaceChildren(background);
      }
      node.dataset.phase = state;
      board.hidden = state !== 'finished'; interlude.hidden = state === 'playing' || state === 'finished';
      hud.hidden = state === 'finished'; notation.hidden = state !== 'playing';
      backdrop.hidden = state === 'playing';
      ready.hidden = state !== 'ready'; resume.hidden = state !== 'paused' || classHold;
      treat.hidden = state !== 'playing';
      const playing = state === 'playing', left = s.remainingMs;
      const target = s.rules.goal === 'target' ? s.rules.target : 0;
      const seconds = left <= 10000 ? (Math.ceil(left/100)/10).toFixed(1) : String(Math.ceil(left/1000));
      const time = playing ? seconds + ' s' : state === 'countdown' ? 'Get ready' : state === 'paused' ? 'Paused' : 'Ready';
      if (status.textContent !== time) {
        status.textContent = time;
        status.setAttribute('aria-label', playing ? time + ' remaining' : time);
      }
      bar.hidden = !playing;
      if (playing) bar.style.transform = `scaleX(${left/s.limitMs})`;
      hud.classList.toggle('last-seconds',playing && left <= 10000);
      progress.hidden = elapsed.hidden = !playing || !target;
      if (playing && target) {
        const goal = `${s.correct} / ${target}`, played = Math.floor((s.limitMs-left)/1000)+' s elapsed';
        if (progress.textContent !== goal) progress.textContent = goal;
        if (elapsed.textContent !== played) elapsed.textContent = played;
      }
      stats.hidden = !playing;
      const record = `${s.correct}${target ? ` / ${target}` : ''} correct · ${s.streak} in a row`;
      if (stats.textContent !== record) stats.textContent = record;
      cue.textContent = state === 'countdown' ? String(s.countdown) : state === 'paused' ? 'Paused' : 'Ready?';
      instruction.textContent = state === 'ready' ? describeRules(s.rules) : state === 'paused' ? 'Clock stopped. This round is unranked.' : '';
      const speech = state === 'countdown' ? `Starting in ${s.countdown}` : state !== lastPhase ? state === 'playing' ? 'Go!' : state === 'paused' ? 'Paused' : state === 'ready' ? 'Ready when you are.' : '' : announcement.textContent;
      if (announcement.textContent !== speech) announcement.textContent = speech;
      if (state !== lastPhase && state === 'playing') notation.focus({preventScroll:true});
      if (lastPhase === 'paused' && state === 'ready') ready.focus({preventScroll:true});
      if (lastPhase === 'paused' && state === 'countdown') cue.focus({preventScroll:true});
      lastPhase = state;
      treat.textContent = `${remaining} more for a treat`;
    },
    finish(s: Challenge, treats = 0, name?: string, reminders: [string,string][] = []) {
      this.update(s,0);
      retry.textContent = s instanceof Zoomies ? 'Race Again' : 'Play again';
      overview.update(s.attempts);
      reward.update(treats,s.qualified ? 'treat' : 'rest');
      title.textContent = s.end === 'timeout' ? 'Time’s up!' : s.end === 'partial' ? 'Round ended early' : 'Challenge complete';
      const timed = s.rules.goal === 'timed';
      number.textContent = timed ? s.score.toFixed(2) : (Math.floor(s.activeMs)/1000).toFixed(2);
      unit.textContent = timed ? 'points' : 'seconds';
      hint.textContent = !timed && s.end !== 'completed' ? 'Time played' : scoreHint(s.rules);
      correct.textContent = String(s.correct); accuracy.textContent = s.accuracy === null ? '—' : `${Math.round(s.accuracy*100)}%`; streak.textContent = String(s.bestStreak);
      message.textContent = !s.attempts ? 'This round is unranked. Ready to try again?'
        : s.end === 'timeout' && s.rules.goal === 'target' ? `${s.correct} of ${s.rules.target} notes correct. Goal not reached.`
        : s.end === 'partial' ? 'These are your results so far. This round is unranked.'
        : s.interrupted ? 'This round included a pause and is unranked.'
        : !s.qualified && s.rules.goal === 'target' ? `Aim for ${s.rules.accuracyFloor}% accuracy to qualify.`
        : !s.correct ? 'Try reading these notes in Practice.'
        : 'Ready for another round?';
      detailList.replaceChildren();
      const row = (label: string, content: string) => { detailList.append(el('dt','',label),el('dd','',content)); };
      if (name) row('Player',name);
      for (const [label,summary] of reminders) row(label,summary);
      row('Preset',s.preset.name); row('Rules',describeRules(s.rules));
      row('Attempts',String(s.attempts)); row('Active time',`${(Math.floor(s.activeMs)/1000).toFixed(2)} seconds`);
      row('Result',s.qualified ? 'Qualified' : `Unranked${s.interrupted ? ' · Interrupted' : s.end !== 'completed' ? ' · Incomplete' : !s.attempts ? ' · No attempts' : ' · Below the accuracy goal'}`);
      title.focus({preventScroll:true});
    },
    focus() { cue.focus({preventScroll:true}); },
  };
}
