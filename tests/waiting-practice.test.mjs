import test from 'node:test';
import assert from 'node:assert/strict';
import { newRelay, relayCommand, relayTimeout, relayView, leaveRelay } from '../classroom/hot-dog.js';
import { WaitingPractice, canPractice, turnMayCome, HANDOFF_MS } from '../src/apps/tunotes/engine/waiting-practice.ts';
import { gameNotes } from '../src/apps/tunotes/arcade-sharing.ts';
import { defaultPreset } from '../src/apps/tunotes/domain/presets.ts';
import { spelling } from '../src/apps/tunotes/domain/notation.ts';

// The real round engine decides every status here. The page's own rule only reads the view it sends.
function relay(count = 8, cap = 3) {
  const names = Array.from({ length: count }, (_, i) => 'Player ' + i),
    r = newRelay(),
    s = { relay: r, settings: { seats: [gameNotes(defaultPreset, 'names')] } };
  const send = (name, action, extra = {}, at = r.opens + 200) =>
    relayCommand(s, { role: 'student', name }, { action, ...extra }, null, at);
  for (const name of names) send(name, 'relayReady');
  relayCommand(s, { role: 'teacher' }, { action: 'relayStart', cap }, new Set(names), 0, () => 0.99999);
  const view = (name) => relayView(r, { role: 'student', name });
  const answer = (name, right = true) =>
    send(name, 'relayAnswer', {
      turn: r.turn,
      answer: right ? spelling(r.players[name].note) : r.players[name].note.letter === 'A' ? 'C' : 'A',
    });
  /** Everyone on now answers, rightly unless named. Then the next four beats open. */
  const lap = (wrong = []) => {
    for (const t of r.teams) if (r.players[t.active]?.status === 'playing') answer(t.active, !wrong.includes(t.active));
    relayTimeout(s, null, r.wake);
  };
  const recover = (name) => {
    for (let i = 0; i < 5; i++)
      send(name, 'relayPractice', { prompt: r.players[name].prompt, answer: r.players[name].note });
  };
  return { r, s, names, view, answer, lap, recover };
}
/** One student's page following the round, with the last result already seen. */
function page(game, name) {
  const waiting = new WaitingPractice(defaultPreset);
  let now = 0;
  const see = (settled = true) => {
    now += 1000;
    waiting.follow(canPractice(game.view(name), name), settled, now);
    return !!waiting.question;
  };
  return { waiting, see };
}
const statusOf = (game, name) => game.r.players[name].status;

test('practice chosen before a turn yields to the cue and the turn, then comes back by itself', () => {
  const game = relay(), me = 'Player 6', { waiting, see } = page(game, me);
  assert.equal(see(), false, 'nothing starts without a choice');
  waiting.choose(true);
  const kept = waiting.question;
  const seen = [];
  for (let i = 0; i < 9; i++) {
    const v = game.view(me);
    seen.push([statusOf(game, me) === 'playing' ? 'turn' : v.sides[v.self.team].next === me ? 'next' : 'wait', see()]);
    game.lap();
  }
  assert.ok(seen.filter(([at]) => at === 'turn').length >= 2);
  assert.ok(seen.filter(([at]) => at === 'next').length >= 2);
  for (const [at, running] of seen) assert.equal(running, at === 'wait', at);
  while (!see()) game.lap();
  assert.equal(waiting.question, kept, 'one session keeps its place for the round');
});

test('a deliberate stop outlasts turns, the Doghouse and elimination', () => {
  const game = relay(8, 1), me = 'Player 6', { waiting, see } = page(game, me);
  waiting.choose(true);
  waiting.choose(false);
  let turns = 0;
  for (let i = 0; i < 40 && statusOf(game, me) !== 'out'; i++) {
    assert.equal(see(), false);
    if (statusOf(game, me) === 'recovering') game.recover(me);
    if (statusOf(game, me) === 'playing') turns++;
    game.lap(turns > 1 ? [me] : []);
  }
  assert.equal(statusOf(game, me), 'out');
  assert.equal(see(), false);
  assert.equal(waiting.choice, 'off');
  waiting.choose(true);
  assert.equal(see(), true, 'the student can change their mind while out');
});

for (const [choice, expected] of [[undefined, false], ['on', true], ['off', false]])
  test(`elimination with no returns and practice ${choice ?? 'never chosen'}`, () => {
    const game = relay(8, 0), me = 'Player 0', { waiting, see } = page(game, me);
    assert.equal(statusOf(game, me), 'playing');
    if (choice) waiting.choose(choice === 'on');
    assert.equal(see(), false, 'never during a turn');
    game.answer(me, false);
    assert.equal(statusOf(game, me), 'out');
    assert.equal(canPractice(game.view(me), me), true, 'an eliminated student has free time at once');
    assert.equal(see(false), false, 'the result stays up first');
    assert.equal(see(), expected);
    for (let i = 0; i < 6; i++) { game.lap(); assert.equal(see(), expected, 'nothing in the round takes it away'); }
    assert.equal(waiting.choice, choice);
    game.r.phase = 'over';
    assert.equal(see(), false, 'the finish ends practice');
  });

test('the Doghouse keeps its own questions, then practice returns with the saved place', () => {
  const game = relay(8, 1), me = 'Player 0', { waiting, see } = page(game, me);
  waiting.choose(true);
  game.answer(me, false);
  assert.equal(statusOf(game, me), 'recovering');
  assert.equal(see(), false);
  game.lap();
  assert.equal(see(), false, 'still the Doghouse after a handoff');
  game.recover(me);
  assert.equal(statusOf(game, me), 'earned');
  assert.equal(see(false), false, 'the return is celebrated first');
  assert.equal(see(), true);
  let returned = false;
  for (let i = 0; i < 12 && !returned; i++) {
    game.lap();
    const v = game.view(me), free = v.sides[v.self.team].next !== me && v.self.status !== 'playing' && v.sides[v.self.team].active !== me;
    assert.equal(see(), free, v.self.status);
    returned = v.self.returns === 1;
  }
  assert.ok(returned);
});

/** Player 0 has just earned a return and one teammate is left in, with that teammate's turn running. */
function lastTeammate() {
  const game = relay(6), me = 'Player 0', { r } = game, team = r.teams[0];
  const others = team.members.filter((n) => n !== me), last = others[1];
  game.lap([me, others[0]]);
  while (statusOf(game, others[0]) !== 'recovering') game.lap([others[0]]);
  while (team.active !== last || statusOf(game, last) !== 'playing') game.lap();
  assert.deepEqual(team.live, [last]);
  const { waiting, see } = page(game, me);
  waiting.choose(true);
  game.recover(me);
  return { game, me, last, team, waiting, see };
}

test('an earned return holds practice while the last teammate could still miss, so no turn lands on it', () => {
  const { game, me, team, waiting, see } = lastTeammate(), { r } = game;
  assert.equal(statusOf(game, me), 'earned');
  assert.equal(game.view(me).sides[0].next, undefined, 'the server cannot name anyone yet');
  assert.equal(turnMayCome(game.view(me)), true);
  assert.equal(see(), false);
  relayTimeout(game.s, null, r.wake); // The teammate lets the time run out.
  assert.equal(statusOf(game, me), 'playing', 'on without ever being named next');
  assert.equal(turnMayCome(game.view(me)), false);
  assert.equal(see(), false);
  assert.equal(waiting.handingOff(4000), false, 'answers open with the turn');
  assert.equal(waiting.choice, 'on');
  // Teammates come back, so there is waiting time again and practice returns without being asked for.
  for (const n of team.members) if (statusOf(game, n) === 'recovering') game.recover(n);
  let back = false;
  for (let i = 0; i < 6 && !back; i++) { game.lap(); back = see(); }
  assert.ok(back);
});

test('the hold ends at the next handoff when the last teammate answers', () => {
  const { game, me, see } = lastTeammate();
  assert.equal(see(), false);
  game.lap();
  assert.equal(game.view(me).sides[0].next, me, 'the ordinary cue takes over');
  assert.equal(turnMayCome(game.view(me)), false);
});

test('nobody else loses practice to the hold, and nothing is promised when the bell leaves no more turns', () => {
  const { game, me, see } = lastTeammate(), { r } = game;
  for (const n of game.names) if (n !== me) assert.equal(turnMayCome(game.view(n)), false, n);
  r.stop = r.wake + 1000;
  assert.equal(game.view(me).sides[0].next, undefined);
  assert.equal(turnMayCome(game.view(me)), false);
  assert.equal(see(), true);
});

test('a student alone on the team is always next or on, so practice never competes with them', () => {
  const game = relay(2), me = 'Player 0', { waiting, see } = page(game, me);
  waiting.choose(true);
  for (let i = 0; i < 6; i++) { assert.equal(see(), false); game.lap(); }
});

test('a teammate leaving can make a turn arrive early, and the cue still ends practice', () => {
  const game = relay(), me = 'Player 4', { waiting, see } = page(game, me);
  waiting.choose(true);
  assert.equal(see(), true);
  leaveRelay(game.s, 'Player 2', null, game.r.opens + 100);
  assert.equal(game.view(me).sides[0].next, me);
  assert.equal(see(), false);
});

test('scored answers stay closed for a moment only when a turn lands on open practice', () => {
  const waiting = new WaitingPractice(defaultPreset);
  assert.equal(waiting.handingOff(0), false, 'no practice, no delay');
  waiting.choose(true);
  waiting.follow(true, true, 1000);
  assert.equal(waiting.handingOff(1000), false);
  waiting.follow(false, true, 1040);
  assert.equal(waiting.handingOff(1041), true);
  assert.equal(waiting.handingOff(1040 + HANDOFF_MS), false);
  waiting.follow(false, true, 5000);
  assert.equal(waiting.handingOff(5001), false, 'an announced turn opens on time');
});

test('practice reads the round without touching it', () => {
  const game = relay(8, 0), me = 'Player 0', { waiting, see } = page(game, me);
  game.answer(me, false);
  waiting.choose(true);
  const before = JSON.stringify(game.r);
  for (let i = 0; i < 50; i++) { see(); waiting.question.answer(waiting.question.pitch); }
  assert.equal(waiting.question.correct, 50);
  assert.equal(JSON.stringify(game.r), before);
});

test('someone who joins mid-round is not on a team and is not offered relay practice', () => {
  const game = relay();
  assert.equal(canPractice(game.view('Late'), 'Late'), false);
});
