import { clefForPitch } from '../src/apps/tunotes/domain/presets.ts';
import { animatedUno } from '../src/official/shared/ui/expectant-uno.ts';
import { mountLandscape } from '../src/official/site/landscape.ts';
import { chooseBuddy } from '../src/shared/theme/buddy.ts';
import { setTheme } from '../src/shared/theme/state.ts';
import { renderStaff } from '../src/apps/tunotes/ui/staff.ts';
import { noteEntry } from '../src/apps/tunotes/ui/note-entry.ts';
import { arcadeKeys } from '../src/apps/tunotes/ui/arcade-keys.ts';
import { spelling } from '../src/apps/tunotes/domain/notation.ts';
import type { NoteAnswer } from '../src/apps/tunotes/domain/fingering.ts';
import type { Parallel } from './parallel.ts';
import type { Settings } from './student.ts';
import { identities } from './formats.ts';
import './group-student.css';

export function mountGroup(
  m: Parallel,
  prefs: Settings,
  sync: () => boolean,
  refresh: () => void,
  study?: { watch: boolean; still: boolean; near: boolean },
) {
  const s = m.human!,
    range = s.p.range,
    root = document.querySelector('main')!;
  setTheme(prefs.theme, false);
  chooseBuddy(prefs.buddy);
  if (!document.querySelector('.landscape')) mountLandscape(root);
  root.className = 'team-device';
  root.innerHTML = `<div class="device-heading"><div id="pal"></div><div><strong id="teamName"></strong><h1 id="message" role="status"></h1><div id="order"></div></div>
 <div id="pulse"></div></div>
 <div id="teamsLine"></div>
 <div class="device-task"><div id="chart"></div><div id="choices"></div></div>
 <div id="response" role="status"></div>
 <div id="options"><button id="optional">Practice</button><span id="cheers"><button>Bravo</button><button>Go team</button><button>Encore</button></span></div>`;
  const el = (id: string) => root.querySelector<HTMLElement>('#' + id)!;
  const announcement = document.createElement('div');
  announcement.setAttribute('role', 'status');
  announcement.style.cssText = 'position:absolute;clip-path:inset(50%)';
  root.append(announcement);
  const buddy = animatedUno('group-');
  el('pal').append(buddy.node);
  let frozen = false,
    mode = '',
    prompt = 0,
    token = '',
    feedback = '',
    until = 0,
    optional = false,
    previous = '',
    lastCheer = -Infinity;
  let game = s.game,
    turn = m.turn;
  const abort = new AbortController();
  const active = () => m.attempts.find((a) => a.seat === s);
  const live = () => !frozen && !m.end && !document.hidden && m.controller!.enabled;
  const submit = (answer: NoteAnswer) => {
    if (!live() || !sync()) return;
    if (mode === 'competition') {
      if (turn !== m.turn || !('letter' in answer)) return;
      const a = active();
      if (!a || !m.act({ kind: 'answer', turn, answer: spelling(answer) })) return;
      feedback = a.correct ? 'Correct!' : 'The note was ' + spelling(range.pool[a.index]!);
    } else if (mode === 'practice' && game && game === s.game) {
      const expected = entry.answerLabel(game.pitch);
      feedback = m.act({ kind: 'practice', answer }) ? 'Correct!' : 'Try ' + expected + ' again';
      if (m.rules.survival) {
        if (feedback === 'Correct!') entry.feedback.clear();
        else if (s.status === 'recovering') entry.feedback.guide(feedback);
      }
    } else return;
    until = m.now + 1000;
    queueMicrotask(refresh);
  };
  const entry = noteEntry(
    (a, t) => {
      if (t.prompt === prompt) submit(a);
    },
    {
      shared: true,
      fingering: true,
      allowMic: false,
      submitOnPress: true,
      guidance: () => false,
      disableGuidance() {},
      showKeySignature: () => false,
      currentPitch: () => (mode === 'practice' ? s.game?.pitch : range.pool[active()?.index ?? 0]),
    },
  );
  const keys = arcadeKeys(
    entry,
    () => live() && !!mode,
    () => (mode === 'competition' ? 0 : Infinity),
    submit,
    abort.signal,
  );
  el('choices').append(entry.node);
  el('optional').onclick = () => {
    optional = !optional;
    refresh();
  };
  for (const button of el('cheers').querySelectorAll('button'))
    button.onclick = () => {
      if (
        live() &&
        sync() &&
        m.act({ kind: 'cheer', value: button.textContent as 'Bravo' | 'Go team' | 'Encore' })
      ) {
        lastCheer = m.now;
        refresh();
      }
    };
  function text(id: string, value: string) {
    if (el(id).textContent !== value) el(id).textContent = value;
  }
  function update(paused: boolean) {
    frozen = paused;
    const l = m.bySeat.get(s)!,
      a = active(),
      now = m.now;
    if (m.rules.series && announcement.textContent !== m.stage + ' · ' + m.cue)
      announcement.textContent = m.stage + ' · ' + m.cue;
    const beat = Math.floor((now - m.opens) / m.beat);
    const won = l.finished !== undefined && l.live.includes(s),
      out = s.status === 'out',
      earned = s.status === 'eligible';
    if (previous !== s.status) {
      if (previous === 'active' && m.opportunities.findLast((x) => x.human)?.timeout) {
        feedback = 'Time expired';
        until = now + 1500;
      }
      if (s.status === 'active') until = 0;
      if (earned || out) optional = false;
      if (previous === 'eligible' && s.status !== 'out') {
        feedback = 'Readmitted · back in the rotation';
        until = now + 1800;
      }
      previous = s.status;
    }
    const recovery = s.status === 'recovering';
    const playing = !!a && !a.done;
    const show =
      !!s.game && !(study?.watch && s.status === 'ready') && (!(out || earned || won) || optional);
    const status = playing
      ? 'Your turn'
      : a?.done
        ? a.correct
          ? 'Correct!'
          : 'Next time!'
        : s.status === 'next'
          ? 'You’re next'
          : earned
            ? (m.target === 10 ? 'Ten' : 'Five') + ' correct! You earned re-entry'
            : recovery
              ? 'Doghouse · ' + (s.game?.correct ?? 0) + ' / ' + m.target
              : out
                ? m.rules.sidelines
                  ? 'On the Sidelines'
                  : 'Finished competing'
                : won
                  ? 'Heat won · waiting for finals'
                  : s.game
                    ? 'Private practice'
                    : 'Follow the relay';
    const hint = earned
      ? (m.rules.series?.promise
          ? 'Guaranteed turn · admitted at next handoff'
          : m.rules.placement === 'Priority'
            ? 'Priority queue · up to ' +
              (l.queue.length + l.pending.indexOf(s) + 1) +
              ' group turns to admission'
            : 'Next rotation · ' + l.queue.length + ' group turns to admission') +
        ' · Take a break or keep playing'
      : out
        ? m.rules.sidelines
          ? l.active && l.finished === undefined
            ? 'Cheer on this turn or take a break'
            : 'Follow the other groups or take a break'
          : 'Follow the competition'
        : recovery
          ? 'Earn ' + m.target + ' correct to rejoin'
          : playing
            ? 'Name the note before time runs out'
            : won
              ? 'Other heats are still playing'
              : m.timed && m.rules.bonus
                ? l.rewarded
                  ? 'Shared bonus earned'
                  : 'Shared bonus · ' +
                    l.contributors.size +
                    ' of ' +
                    Math.max(2, Math.ceil(l.members.length / 2)) +
                    ' different readers'
                : '';
    const following = m.finalAt !== undefined ? m.lanes[0]! : l;
    const who =
      following.finished === undefined
        ? (following !== l ? 'Final · ' : 'Now · ') +
          (following.active?.p.name ?? '—') +
          '  /  Next · ' +
          (m.upcoming(following)?.p.name ?? '—')
        : '';
    const left = Math.ceil((m.stop - now) / 1000);
    const timer = Number.isFinite(m.stop)
      ? '  /  ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') + ' left'
      : '';
    text(
      'teamName',
      (m.rules.series ? m.stage + ' · ' : '') +
        (identities[l.id] ?? 'Championship') +
        '  /  ' +
        s.p.name +
        timer,
    );
    text('message', status);
    const local =
      m.rules.series &&
      !m.timed &&
      ['Either', 'Final three'].includes(m.rules.closure) &&
      now < m.cutoff &&
      recovery &&
      l.live.length === 4
        ? 'Last chance · qualify before the next elimination'
        : m.cue;
    text('order', [local, hint, who].filter(Boolean).join('  ·  '));
    text(
      'pulse',
      m.grid.opens && beat >= 0 && beat < m.rules.beats ? String(m.rules.beats - beat) : 'Ready',
    );
    text(
      'teamsLine',
      (m.timed && m.rules.scoring === 'Cooperative'
        ? 'Class · ' + m.goalProgress + '% / ' + m.rules.goal + '%  ·  '
        : '') +
        m.lanes
          .map(
            (t) =>
              (identities[t.id]?.split(' ').at(-1) ?? 'Final') +
              ' ' +
              (m.rules.series
                ? m.display(t)
                : m.timed
                  ? t.points(m.rules) +
                    (m.rules.scoring === 'Lives'
                      ? ' + ' + t.lives + ' lives'
                      : m.rules.scoring === 'Accuracy'
                        ? '%'
                        : '')
                  : t.finished !== undefined
                    ? t.live.length
                      ? '✓'
                      : 'out'
                    : t.live.length + ' in'),
          )
          .join('   ·   '),
    );
    const celebrating =
      (earned && now - s.cycle!.qualified! < 2200) ||
      (feedback === 'Correct!' && until > now) ||
      (study && a?.done && a.correct && now - m.opportunities.findLast((t) => t.human)!.resolved! < 1000);
    buddy.pose(
      playing
        ? 'beg'
        : celebrating
          ? 'happy'
          : m.rules.survival && out
            ? now - lastCheer < 1200
              ? 'happy'
              : 'rest'
            : recovery || study?.near || s.status === 'next'
              ? 'wag'
              : 'sleep',
      study?.still,
    );
    text(
      'response',
      until > now
        ? feedback
        : out && now - lastCheer < 5000
          ? 'Cheer sent!'
          : earned
            ? m.rules.series?.promise
              ? 'Your next turn is guaranteed.'
              : 'Your place is saved while re-entry stays open.'
            : '',
    );
    el('optional').hidden = !s.game || !(out || earned || won);
    text('optional', optional ? 'Take a break' : 'Optional practice');
    el('cheers').hidden = !out || !m.rules.sidelines;
    for (const b of el('cheers').querySelectorAll('button')) b.disabled = now - lastCheer < 5000;
    const next = playing ? 'competition' : show ? 'practice' : '';
    const key = [next, playing ? m.turn : 0, s.game?.prompt, frozen].join('/');
    if (key === token && s.game === game) return;
    token = key;
    mode = next;
    game = s.game;
    turn = m.turn;
    keys.reset();
    entry.resetGestures();
    prompt++;
    el('chart').replaceChildren();
    el('choices').hidden = !mode;
    const t = { session: 1, prompt };
    entry.update(range, t, true);
    if (!mode) return;
    const pitch = playing ? range.pool[a.index]! : game!.pitch;
    entry.applyInput(playing || (!m.rules.survival && (recovery || earned)) ? 'names' : prefs.input);
    entry.update(range, t, paused);
    const scaffold = recovery && m.rules.survival;
    const chart = renderStaff(
      pitch,
      scaffold ? clefForPitch(range, pitch) : range.clef,
      range.key,
      range.keyless,
      false,
      undefined,
      undefined,
      scaffold ? { reference: range } : 'turn',
    );
    el('chart').append(chart);
    if (scaffold) entry.feedback.mount(chart);
  }
  return {
    update,
    dispose() {
      abort.abort();
      buddy.dispose();
      entry.dispose();
      root.replaceChildren();
    },
  };
}
