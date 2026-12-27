import { names as brandNames } from '../../../shared/brand/names.ts';
import { el } from '../../../shared/ui/components.ts';
import { activeRoom, namespace, reportStudentStatus, type ChallengeResult } from '../../../shared/classroom/connection.ts';
import { classDoLetter } from '../class-prompt.ts';
import { degreeAnswer, movableReady, degreeOf } from '../domain/solfege.ts';
import type { NoteAnswer } from '../domain/fingering.ts';
import { Challenge, describeRules } from '../engine/challenge.ts';
import { clefForPitch, rangeSpan } from '../domain/presets.ts';
import { letters, parseSpelling, spelling, type Letter } from '../domain/notation.ts';
import { rangePreset, type RangeSelection } from '../sharing.ts';
import { answerControls } from './answers.ts';
import { asWritten, boardName, reinforcement, type Reinforcement } from '../domain/enharmonic.ts';
import { reinforcementLine } from './answer-feedback.ts';
import { classNoteReference } from './class-note-reference.ts';
import { renderStaff } from './staff.ts';

type Room = NonNullable<ReturnType<typeof activeRoom>>;
interface Attempt {
  start: number;
  seed: number;
  range: RangeSelection;
  answers: { at: number; answer: NoteAnswer }[];
  result?: ChallengeResult;
}

export function classRound(home: HTMLElement, room: Room, selection?: RangeSelection) {
  const initial = room.state!;
  const round = initial.round;
  const key = namespace(room.code) + 'attempt';
  const mode = initial.classMode!;
  const timed = mode.mode === 'challenge';
  // The room clock advances only outside Eyes up, including across a page reload.
  const elapsed = () => {
    const state = room.state!;
    return (
      state.classMode!.activeMs + (state.classMode!.paused ? 0 : Math.max(0, Date.now() - room.receivedAt))
    );
  };
  const saved = timed && JSON.parse(sessionStorage.getItem(key) ?? 'null');
  const attempt: Attempt | undefined =
    timed && selection
      ? saved?.round === round
        ? saved.attempt
        : {
            start: elapsed(),
            seed: crypto.getRandomValues(new Uint32Array(1))[0]!,
            range: selection,
            answers: [],
          }
      : undefined;
  const persist = () => sessionStorage.setItem(key, JSON.stringify({ round, attempt }));
  const range = attempt?.range ?? selection;
  const preset = range && rangePreset(range);
  const heading = el('h1', '', timed ? `${brandNames.tunotes} Challenge` : `${brandNames.tunotes} Practice`);
  const source = range
    ? (mode.rangePolicy === 'assigned' ? 'Teacher’s range' : 'Your range') +
      ' · ' +
      range.source.name +
      ' · ' +
      rangeSpan(range.source, range.pool)
    : '';
  const caption = el('p', '', source);
  const staff = el('div', 'class-staff'),
    status = el('p'),
    clock = el('strong');
  if (!timed) status.setAttribute('role', 'status');
  const panel = el('section', 'card class-note-round');
  panel.dataset.role = room.role;
  panel.append(heading, caption);
  if (timed) panel.append(el('p', '', describeRules(mode.notes!.rules)));
  panel.append(clock, staff, status);
  home.replaceChildren(panel);
  let challenge: Challenge | undefined;
  let simulatedTime = 0;
  if (attempt && preset) {
    reportStudentStatus('working', round);
    // Replay local inputs with the same shuffle and timestamps to restore the exact prompt and score.
    let seed = attempt.seed;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    challenge = new Challenge(preset, mode.notes!.rules, () => simulatedTime, random, {
      adaptive: range!.adaptive,
      canAnswer: mode.notes!.solfege === 'movable' && movableReady(preset)
        ? pitch => !!degreeOf(pitch,preset.key) : undefined,
    });
    challenge.startPlaying();
    for (const input of attempt.answers) {
      simulatedTime = input.at;
      challenge.advance(challenge.token);
      challenge.answer(challenge.token, input.answer);
    }
    persist();
  }
  // A personal Challenge range can differ from the teacher's assigned key.
  const personalFixed = preset && mode.rangePolicy === 'personal' && mode.notes?.solfege === 'movable' && !movableReady(preset);
  if (personalFixed) caption.append(' · Fixed Do (your range has no key or includes unsupported alterations)');
  const tonic = preset && classDoLetter(personalFixed ? 'fixed' : mode.notes?.solfege, preset);
  const movableKey = !personalFixed && mode.notes?.solfege === 'movable' ? preset?.key : undefined;
  let lesson: { prompt: number; taught?: Reinforcement } | undefined;
  const controls = answerControls(
    (value, token) => {
      const answer = tonic
        ? degreeAnswer(value,movableKey)
        : value;
      if (!room.connected || room.state?.round !== round || room.state.classMode?.paused) return;
      if (challenge && attempt) {
        simulatedTime = elapsed() - attempt.start;
        if (challenge.answer(token, answer)) {
          attempt.answers.push({ at: simulatedTime, answer });
          persist();
        }
        render();
      } else {
        const asked = room.state.classMode!.prompt?.pitch ?? value;
        // Kept until the teacher reveals the answer.
        lesson = { prompt: token.prompt, taught: tonic ? undefined : reinforcement(asked, value) };
        room.send('noteAnswer', {
          round,
          prompt: token.prompt,
          // The class compares written names, so an everyday partner travels as the written name.
          answer: 'kind' in answer ? answer.syllable : spelling(asWritten(asked, value)),
        });
      }
    },
    {
      doLetter: () => tonic, movable: () => !!movableKey,
      question: () => {
        const pitch = challenge?.pitch ?? room.state?.classMode?.prompt?.pitch;
        return pitch ? [pitch] : [];
      },
    },
  );
  if (preset) {
    panel.append(controls.node);
    panel.append(classNoteReference(() => range!));
  }
  const badge = el('strong', 'class-answer');
  badge.setAttribute('role', 'status');
  let drawn = -1,
    lastSend = -Infinity, lastProgress = -Infinity, reportedAttempts = -1;
  function render() {
    const state = room.state!;
    if (state.round !== round || !room.connected) return;
    const current = state.classMode!;
    if (challenge && attempt && range) {
      simulatedTime = Math.max(0, elapsed() - attempt.start);
      challenge.tick();
      challenge.advance(challenge.token);
      if (challenge.end || attempt.result || state.response) {
        if (!attempt.result && !state.response) {
          attempt.result = {
            range: range.source.name + ' · ' + rangeSpan(range.source, range.pool),
            correct: challenge.correct,
            attempts: challenge.attempts,
            score: challenge.score,
            qualified: challenge.qualified,
            end: challenge.end!,
            activeMs: challenge.activeMs,
          };
          persist();
        }
        if (!state.response && !current.paused && performance.now() - lastSend > 2000) {
          room.send('challengeResult', { round, result: attempt.result });
          lastSend = performance.now();
        }
        if (state.response) sessionStorage.removeItem(key);
        const result =
          state.response && typeof state.response === 'object' ? state.response : attempt.result!;
        status.textContent =
          result.correct +
          ' of ' +
          result.attempts +
          ' correct · ' +
          (state.response ? 'Received by teacher' : 'Sending result…');
        controls.node.hidden = staff.hidden = clock.hidden = true;
        return;
      }
      // Each progress report persists a snapshot and sends the whole roster.
      // Timed rounds display counts only. Target rounds also display elapsed time.
      const changed = challenge.attempts !== reportedAttempts || mode.notes!.rules.goal === 'target';
      if (!current.paused && changed && performance.now() - lastProgress >= 5000) {
        if (room.send('challengeProgress', { round, result: {
          range: range.source.name + ' · ' + rangeSpan(range.source, range.pool),
          correct: challenge.correct, attempts: challenge.attempts, score: challenge.score,
          qualified: false, end: 'working', activeMs: challenge.activeMs,
        } })) {
          lastProgress = performance.now();
          reportedAttempts = challenge.attempts;
        }
      }
      status.textContent = challenge.last
        ? (reinforcement(challenge.last.pitch, challenge.lastEquivalent)?.text ??
            (challenge.last.correct ? 'Correct' : 'Missed')) +
          ' · ' +
          challenge.correct +
          ' of ' +
          challenge.attempts +
          ' correct'
        : '';
      clock.textContent = Math.ceil(challenge.remainingMs / 1000) + 's remaining';
      if (drawn !== challenge.prompt) {
        staff.replaceChildren(
          renderStaff(
            challenge.pitch,
            clefForPitch(challenge.preset, challenge.pitch),
            challenge.preset.key,
            challenge.preset.keyless,
            range.showKeySignature,
          ),
        );
        drawn = challenge.prompt;
      }
      controls.update(
        challenge.activePreset,
        challenge.token,
        current.paused || challenge.state !== 'running',
      );
    } else if (current.prompt) {
      const p = current.prompt;
      if (drawn !== p.id) staff.replaceChildren(renderStaff(p.pitch, p.clef, p.key, p.keyless, p.signature), badge);
      drawn = p.id;
      badge.hidden = !current.revealed;
      const revealed = current.revealed ? 'Answer · ' + p.answer : '';
      // The class kept this student's answer, and it is the right one.
      const taught = current.revealed && lesson?.prompt === p.id && state.response === p.answer ? lesson.taught : undefined;
      const line = revealed + (taught?.text ?? '');
      if (badge.dataset.line !== line) {
        badge.dataset.line = line;
        badge.replaceChildren(revealed);
        if (taught) {
          const why = el('small');
          why.append(...reinforcementLine(taught));
          badge.append(why);
        }
      }
      // Only the server snapshot acknowledges receipt; local taps are not acceptance. The receipt names the button. The written
      // name alone would tell a student who pressed F for E♯ that the answer was right.
      const response = typeof state.response === 'string' ? tonic ? state.response : boardName([p.pitch], parseSpelling(state.response)) : '';
      const receipt = response ? 'Answer received · ' + response : '';
      if (status.textContent !== receipt) status.textContent = receipt;
      const hint = state.response ? 'Wait for the teacher’s next note.'
        : current.paused ? 'Wait for the teacher to resume.' : 'Tap a note to answer.';
      if (controls.node.querySelector('.answer-preview')?.textContent !== hint) controls.hint(hint);
      if (preset) controls.update(preset, { session: 1, prompt: p.id }, !!state.response || current.paused);
    }
  }
  const held = new Set<string>();
  function keydown(event: KeyboardEvent) {
    if (!preset || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]'))
      return;
    if (['ArrowUp','ArrowDown','ArrowRight'].includes(event.key)) {
      event.preventDefault(); held.add(event.key);
      controls.modifier(held.size === 1 ? held.has('ArrowUp') ? 1 : held.has('ArrowDown') ? -1 : 0 : undefined);
    }
    if (held.size > 1) return;
    const letter = event.key.toUpperCase() as Letter;
    if (tonic && !event.repeat && /^[1-7]$/.test(event.key)) {
      event.preventDefault();
      controls.letter(letters[(letters.indexOf(tonic) + Number(event.key) - 1) % 7]!, held.has('ArrowUp') ? 1 : held.has('ArrowDown') ? -1 : 0);
    } else if (!tonic && !event.repeat && /^[A-G]$/.test(letter)) {
      event.preventDefault();
      controls.letter(letter, held.has('ArrowUp') ? 1 : held.has('ArrowDown') ? -1 : 0);
    }
  }
  const clearModifiers = () => { held.clear(); controls.modifier(); };
  window.addEventListener('blur', clearModifiers);
  window.addEventListener('class-pause', clearModifiers);
  const keyup = (event: KeyboardEvent) => { if (held.delete(event.key)) controls.modifier(); };
  window.addEventListener('keydown', keydown);
  window.addEventListener('keyup', keyup);
  const off = room.subscribe((event) => {
    if (event.kind === 'state') render();
  });
  const timer = timed ? setInterval(render, 150) : undefined;
  return () => {
    off();
    clearInterval(timer);
    window.removeEventListener('blur', clearModifiers);
    window.removeEventListener('class-pause', clearModifiers);
    window.removeEventListener('keydown', keydown);
    window.removeEventListener('keyup', keyup);
  };
}
