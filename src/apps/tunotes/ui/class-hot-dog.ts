import { asWritten, reinforcement, type Reinforcement } from '../domain/enharmonic.ts';
import { reinforcementLine } from './answer-feedback.ts';
import { animatedUno } from '../../../official/shared/ui/expectant-uno.ts';
import { getBuddy } from '../../../shared/theme/buddy.ts';
import { showCelebration } from '../../../shared/ui/celebration.ts';
import { button, el } from '../../../shared/ui/components.ts';
import { clubs } from '../../../shared/classroom/teams.ts';
import { ranking } from '../../../shared/classroom/survival.ts';
import { spelling, type SpelledPitch } from '../domain/notation.ts';
import { resolveSharedPreset } from '../sharing.ts';
import { selectedPitches, clefForPitch } from '../domain/presets.ts';
import type { GameNotes } from '../arcade-sharing.ts';
import type { NoteAnswer } from '../domain/fingering.ts';
import type { Doghouse } from '../engine/doghouse.ts';
import { WaitingPractice, canPractice, turnMayCome } from '../engine/waiting-practice.ts';
import { noteEntry, type InputMode } from './note-entry.ts';
import { arcadeKeys } from './arcade-keys.ts';
import { renderStaff } from './staff.ts';
import {
  classHotDogProjector,
  badge,
  beatBar,
  syncPulse,
  result,
  type Room,
} from './class-hot-dog-projector.ts';
import '../../../shared/ui/celebration.css';
import './class-hot-dog.css';

/** How students answer everywhere in the relay: turns, the Doghouse and private practice. The controls never change
 * during a round, and a student's own choice in solo tuNotes is neither read nor changed. Turns are note names because
 * the class server takes only a written name for a point. */
const relayInput = 'names' satisfies InputMode;

/** What the footer says. A lesson such as “E♯ sounds like F” stays with the answer it is about. */
type Line = { text: string; lesson?: Reinforcement };

export function classHotDog(home: HTMLElement, room: Room, selection?: GameNotes) {
  home.classList.add('ts-home');
  if (room.role === 'projector') return classHotDogProjector(home, room);
  const state = room.state!,
    round = state.round,
    signature = !!(state.classMode!.arcade as { showKeySignature: boolean }).showKeySignature;
  const panel = el('section', 'ts-yard'),
    identity = el('div', 'ts-identity'),
    name = el('strong'),
    score = el('div'),
    alias = el('small', '', state.name),
    time = el('span'),
    tempo = el('span'),
    pal = animatedUno('class-'),
    feature = el('div', 'ts-feature'),
    head = el('div'),
    title = el('h1'),
    hint = el('div'),
    bar = beatBar(),
    meter = el('div', 'ts-meter'),
    task = el('div', 'ts-task'),
    staff = el('div', 'ts-chart'),
    watch = el('div', 'ts-watch'),
    line = el('strong'),
    standings = el('div', 'ts-standings'),
    foot = el('div', 'ts-foot'),
    notice = el('span'),
    action = button(''),
    cheerOn = button('Go team!');
  const flags = el('div', 'ts-flags');
  for (let i = 0; i < 12; i++) {
    const f = el('i');
    f.dataset.team = String(i % 6);
    flags.append(f);
  }
  identity.append(alias, name, score, time, tempo);
  head.append(title, hint);
  feature.append(head, bar, meter);
  watch.append(line, standings);
  foot.append(notice, action, cheerOn);
  panel.append(flags, identity, pal.node, feature, task, watch, foot);
  home.replaceChildren(panel);
  title.setAttribute('aria-live', 'polite');
  title.setAttribute('aria-atomic', 'true');
  notice.setAttribute('role', 'status');
  const events = new AbortController();
  const base = selection && resolveSharedPreset(selection.source, true);
  const range = base && selection ? { ...base, pool: selectedPitches(base, selection.notes) } : undefined;
  // Both last as long as this mounted round. A rematch mounts a new page and asks again.
  const waiting = range && new WaitingPractice(range);
  let practice: Doghouse | undefined,
    pitch: SpelledPitch | undefined,
    mode = '',
    token = 0,
    locked = true,
    last = '',
    screen = '',
    sent = -1,
    submittedTurn = -1,
    cheer = 0,
    // What private practice last said. The class never sees it, and its lessons stay apart from the class's.
    remark: Line | undefined,
    // What an answer would teach, until the class says whether it was right. Then the lesson to show with “Correct!”.
    asking: { mode: string; prompt: number; praise?: Reinforcement } | undefined,
    lesson: Reinforcement | undefined,
    shown: Reinforcement | undefined,
    reward: (() => void) | undefined,
    claim = '',
    previous = '',
    team = -1;
  let available = false,
    greet = false;
  const entry = noteEntry(
    (answer, t) => {
      if (t.prompt === token) submit(answer);
    },
    {
      shared: true,
      fingering: true,
      allowMic: false,
      submitOnPress: true,
      guidance: () => false,
      disableGuidance() {},
      showKeySignature: () => signature,
      currentPitch: () => pitch,
    },
  );
  const enabled = () =>
    !!mode &&
    !locked &&
    room.connected &&
    !document.hidden &&
    !room.state?.classMode?.paused &&
    room.state?.round === round &&
    !document.querySelector('dialog[open]');
  const keys = arcadeKeys(entry, enabled, () => (mode === 'turn' ? 0 : Infinity), submit, events.signal);
  task.append(staff, entry.node);
  function submit(answer: NoteAnswer) {
    if (!enabled()) return;
    const r = room.state!.classMode!.relay!;
    const praise = pitch && !('kind' in answer) ? reinforcement(pitch, answer) : undefined;
    if (pitch && !('kind' in answer)) answer = asWritten(pitch, answer);
    if (mode === 'practice' && practice) {
      if (practice.answer(answer)) {
        entry.feedback.clear();
        remark = { text: 'Correct!', lesson: praise };
      } else {
        remark = { text: 'Try ' + entry.answerLabel(practice.pitch) + ' again' };
        entry.feedback.guide(remark.text);
      }
      screen = '';
      return;
    }
    if (
      mode === 'turn' &&
      'letter' in answer &&
      r.self?.status === 'playing' &&
      room.send('relayAnswer', { round, turn: r.turn, answer: spelling(answer) })
    )
      submittedTurn = r.turn;
    else if (
      mode === 'dog' &&
      r.self?.status === 'recovering' &&
      room.send('relayPractice', { round, prompt: r.self.prompt, answer })
    )
      sent = r.self.prompt;
    else return;
    asking = { mode, prompt: r.self!.prompt, praise };
    locked = true;
  }
  /** Shows a line, with the lesson that belongs to it. */
  function tell({ text, lesson }: Line) {
    if (!lesson) notice.textContent = text;
    else if (shown !== lesson) notice.replaceChildren(...reinforcementLine(lesson), text.replace('Correct!', ''));
    shown = lesson;
  }
  action.onclick = (event) => {
    if (room.state!.classMode!.relay!.phase === 'ready') {
      if (room.send('relayReady', { round, range: selection })) action.disabled = true;
    } else if (waiting && available && event.detail < 2) {
      // The second click of a double click would undo the choice just made.
      waiting.choose(!waiting.question);
      practice = waiting.question;
      greet = !!practice;
      remark = undefined;
    }
    screen = '';
  };
  cheerOn.onclick = () => {
    cheer = performance.now() + 2200;
    pal.pose('happy');
    screen = '';
  };
  const stop = syncPulse(room, bar, time, (r, now) => {
    const p = r.self,
      t = p && r.sides[p.team],
      over = r.phase === 'over',
      ready = r.phase === 'ready';
    const live = room.connected && !room.state!.classMode!.paused && !document.hidden;
    const dog = p?.status === 'recovering' && !over,
      out = p?.status === 'out' && !over;
    const own = p?.status === 'playing' && !!r.note && !over,
      active = own && now >= r.opens && now < r.opens + 240000 / r.bpm;
    const next =
        t?.next === state.name &&
        !own &&
        (p?.status !== 'earned' || r.opens + 240000 / r.bpm - now <= 60000 / r.bpm),
      near = p?.distance === 2;
    const fresh = !!p && now - p.last < 1400;
    const soon = turnMayCome(r);
    available = !!waiting && canPractice(r, state.name);
    waiting?.follow(available, !fresh && !reward, performance.now());
    if (!waiting?.question) {
      greet = false;
      remark = undefined;
    }
    practice = waiting?.question;
    const handoff = (dog || active) && !!waiting?.handingOff(performance.now());
    const current = dog ? 'dog' : active ? 'turn' : practice ? 'practice' : '';
    const key = [current, p?.prompt, practice?.prompt, live, submittedTurn, sent, handoff].join('/');
    if (key !== last) {
      last = key;
      keys.reset();
      entry.resetGestures();
      entry.feedback.clear();
      locked =
        !live || !current || handoff || (dog && sent === p?.prompt) || (active && submittedTurn === r.turn);
      mode = current;
      pitch = practice?.pitch ?? r.note;
      const focus = task.contains(document.activeElement);
      task.hidden = !current;
      watch.hidden = !!current;
      // Starting practice reads out the new heading and takes Space and Enter off the button that stops it.
      if ((focus && !current) || (greet && practice)) {
        title.tabIndex = -1;
        title.focus({ preventScroll: true });
      }
      greet = false;
      if (range && pitch && current) {
        const id = { session: 1, prompt: ++token };
        entry.update(range, id, true);
        entry.setSelectorDisabled(true);
        entry.applyInput(relayInput);
        entry.update(range, id, locked);
        const chart = renderStaff(
          pitch,
          clefForPitch(range, pitch),
          range.key,
          range.keyless,
          signature,
          undefined,
          undefined,
          active ? 'turn' : { reference: range },
        );
        staff.replaceChildren(chart);
        entry.feedback.mount(chart);
        if (dog && p?.feedback?.startsWith('Try '))
          entry.feedback.guide('Try ' + entry.answerLabel(pitch) + ' again');
      }
    }
    const earned = p?.status === 'earned' || p?.status === 'returning';
    const interrupt = !live || next || near || !earned || over;
    if (interrupt) {
      reward?.();
      reward = undefined;
    }
    if (p?.qualified && String(p.qualified) !== claim) {
      claim = String(p.qualified);
      // A transition must have happened on this mounted device. Refreshes
      // and already-qualified reconnects never replay a consumed reward.
      if (previous === 'recovering' && !interrupt && now - p.qualified < 1000)
        reward = showCelebration(getBuddy(), "You're back in!", button('Continue'), undefined, {
          secondary: soon
            ? 'Your turn could come at any moment.'
            : 'You earned your way out of the Doghouse.',
          duration: 3000,
          complete: () => {
            reward = undefined;
            // The fifth response removes the focused answer controls. Give
            // keyboard users the current cue without stealing focus on exit.
            if (
              !events.signal.aborted &&
              document.activeElement === document.body &&
              !document.hidden &&
              !document.querySelector('dialog[open]')
            ) {
              title.tabIndex = -1;
              title.focus({ preventScroll: true });
            }
          },
        });
    }
    previous = p?.status ?? '';
    if (asking && p && (asking.mode === 'turn' ? p.status !== 'playing' : p.prompt !== asking.prompt || p.status !== 'recovering')) {
      lesson = asking.praise;
      asking = undefined;
    }
    if (!p?.feedback?.startsWith('Correct')) lesson = undefined;
    const cheering = cheer > performance.now();
    const view = [
      key,
      r.turn,
      r.phase,
      !!r.range,
      p?.status,
      p?.feedback,
      t?.points,
      t?.eligible,
      t?.active,
      t?.next,
      r.leaders.join(','),
      r.sides.map((side) => side.points + '-' + side.eligible).join(','),
      waiting?.choice,
      available,
      cheering,
      fresh,
      near,
      next,
      soon,
    ].join('/');
    if (view === screen) return;
    screen = view;
    if (p && team !== p.team) {
      team = p.team;
      identity.prepend(badge(team));
      panel.dataset.team = String(team);
    }
    name.textContent = t ? clubs[t.id]! : 'Team Survival';
    score.textContent = t ? t.eligible + '/' + t.size + ' in · ' + t.points + ' pts' : '';
    tempo.textContent = ' · ' + r.bpm + ' BPM';
    panel.dataset.mode = current;
    panel.classList.toggle('ts-next', next || near);
    const ownTurn = next || own;
    const representative = t?.active && t.active !== state.name ? 'Now · ' + t.active : 'Follow the beat';
    const following = t?.next ? 'Next · ' + t.next : '';
    let heading = 'Watch your team',
      instruction = representative;
    if (over) {
      heading = r.leaders.includes(team)
        ? r.leaders.length === 1
          ? 'Your team wins!'
          : 'Shared victory!'
        : 'Round complete';
      instruction = r.reason ?? '';
    } else if (ready) {
      heading = r.range ? 'Ready!' : 'Ready to play?';
      instruction = 'Four beats · One point per note';
    } else if (!p) {
      heading = 'Watching';
      instruction = 'Join the next round';
    } else if (dog) {
      heading = 'Doghouse';
      instruction = 'Get 5 right · Return ' + (p.returns + 1) + ' of ' + r.cap;
    } else if (out) {
      heading = practice ? '✎ Private practice' : 'Sidelines';
      instruction = practice
        ? t?.active
          ? representative
          : 'Still on the team'
        : 'Still on the team · ' + (p.points ? 'You scored ' + p.points : t?.alive ? 'Cheer them on' : 'Watch the relay');
    } else if (active) {
      heading = '★ Your turn!';
      instruction = 'Name the note';
    } else if (ownTurn) {
      heading = 'You’re next!';
      instruction = 'Follow the beat';
    } else if (earned && !practice) {
      heading = p.status === 'earned' ? 'Return earned!' : 'Back in rotation';
      instruction = soon ? 'Your turn could come at any moment' : 'Your place is saved';
    } else if (practice) {
      heading = '✎ Private practice';
      instruction = near ? 'Almost your turn' : earned ? 'Your place is saved' : representative;
    } else if (fresh && p.feedback?.startsWith('Correct')) heading = 'Correct!';
    else if (near) heading = 'Almost your turn';
    if (title.textContent !== heading) title.textContent = heading;
    hint.textContent = instruction;
    line.textContent = over
      ? result(r)
      : ready
        ? 'Teams form when the teacher starts'
        : out
          ? t?.alive
            ? [representative, following].filter(Boolean).join(' / ')
            : 'Watch the other teams'
          : following || 'Follow the teams';
    bar.hidden = dog || over;
    meter.hidden = !dog;
    if (dog) {
      meter.replaceChildren(
        ...Array.from({ length: 5 }, (_, i) =>
          el('b', i < p!.progress ? 'done' : '', i < p!.progress ? '✓' : String(i + 1)),
        ),
      );
      meter.setAttribute('role', 'progressbar');
      meter.ariaLabel = 'Doghouse';
      meter.setAttribute('aria-valuemax', '5');
      meter.setAttribute('aria-valuenow', String(p!.progress));
    }
    // The class's own result comes with its lesson. A practice answer has its own, even when both say “Correct!”.
    const verdict = p?.feedback ? { text: p.feedback, lesson } : undefined;
    const said =
      over || ready ? undefined : dog ? verdict : cheering ? undefined : (remark ?? (fresh ? verdict : undefined));
    tell(
      said ?? {
        text:
          over && p
            ? p.points + ' team points · ' + p.returns + ' returns · Watch for the next round'
            : dog
              ? 'No timer'
              : ready
                ? 'Fewest missing wins · Points break ties'
                : cheering
                  ? 'Go team!'
                  : practice
                    ? 'Just for you'
                    : available && !waiting?.choice
                      ? out
                        ? 'Keep playing your notes, just for you'
                        : 'Play your notes while you wait'
                      : near || soon
                        ? 'Get ready'
                        : out
                          ? 'Cheer with your buddy'
                          : '',
      },
    );
    standings.replaceChildren(
      ...(over ? [...r.sides].sort(ranking) : r.sides).map((side) => {
        const card = el('div', team === side.id ? 'mine' : '');
        card.dataset.team = String(side.id);
        card.append(
          badge(side.id),
          el('b', '', clubs[side.id]!.split(' ').at(-1)),
          el(
            'span',
            '',
            (r.leaders.includes(side.id) ? '★ ' : '') +
              side.eligible +
              '/' +
              side.size +
              ' · ' +
              side.points +
              ' pts',
          ),
        );
        return card;
      }),
    );
    action.hidden = over || !(ready ? !r.range : available);
    action.disabled = !live;
    action.textContent = ready ? 'I’m ready' : practice ? 'Stop practicing' : 'Practice';
    cheerOn.hidden = !out;
    cheerOn.disabled = !live || cheering;
    pal.pose(
      cheering || (fresh && p?.feedback?.startsWith('Correct')) || earned
        ? 'happy'
        : active
          ? 'beg'
          : next || near || dog
            ? 'wag'
            : out || over
              ? 'rest'
              : 'sleep',
    );
  });
  return () => {
    stop();
    events.abort();
    keys.reset();
    reward?.();
    entry.dispose();
    pal.dispose();
  };
}
