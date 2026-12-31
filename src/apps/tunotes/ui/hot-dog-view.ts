import { reinforcement } from '../domain/enharmonic.ts';
import { reinforcementLine } from './answer-feedback.ts';
import { names as brandNames } from '../../../shared/brand/names.ts';
import { activeRoom, reportStudentStatus } from '../../../shared/classroom/connection.ts';
import type { RelaySettings } from '../arcade-sharing.ts';
import { endRun } from './end-run.ts';
import { createMicrophoneCapture } from '../../../shared/audio/microphone.ts';
import { scheduleClick } from '../../../shared/audio/click.ts';
import { activityClickSettings } from '../../../shared/audio/click-preferences.ts';
import { button, el } from '../../../shared/ui/components.ts';
import { animatedUno } from './notes-uno.ts';
import { tempoBadge } from '../../../shared/ui/tempo-badge.ts';
import { acceptsFingering, type NoteAnswer } from '../domain/fingering.ts';
import { chromatic } from '../domain/notation.ts';
import { clefForPitch, instruments } from '../domain/presets.ts';
import { HotDog, type PendingAttack } from '../engine/hot-dog.ts';
import { MIC_HOLD_MS, malletRise, MicrophoneHold, soundsHigher } from '../engine/microphone.ts';
import { memoryTiming } from '../engine/memory.ts';
import { SLIDE_GAME_SETTLE_MS } from '../engine/slide.ts';
import type { NotesStore } from '../persistence/store.ts';
import { arcadeKeys } from './arcade-keys.ts';
import { hotDogSetup } from './hot-dog-setup.ts';
import { noteEntry } from './note-entry.ts';
import { gameStand } from './game-stand.ts';
import { renderStaff } from './staff.ts';

export function hotDogView(store: NotesStore, assigned?: RelaySettings) {
  const classRound = activeRoom()?.state?.round;
  const node = el('section','relay memory-view');
  const events = new AbortController();
  let game: HotDog | undefined, audio: AudioContext | undefined;
  let session = 0, timer = 0, preparing = false;
  let clockOrigin = 0;
  let click: ReturnType<typeof scheduleClick> | undefined;
  let scheduledRole: ReturnType<HotDog['nextClick']> | undefined;
  const hold = new MicrophoneHold();
  let mic: ReturnType<typeof createMicrophoneCapture> | undefined;
  const entry = noteEntry((answer, token) => {
    if (token.session !== session) return;
    const attack = entry.isFingering ? pending() : undefined;
    keys.finishLetter();
    submit(answer, token.prompt, attack);
  }, {fingering:true, shared:true, submitOnPress:true,
    beforeFit() {
      if (!game || held) return () => {};
      const own = session;
      pause();
      return () => { if (own === session) resume(); };
    },
    guidance:() => false, disableGuidance() {},
    currentPitch:() => game?.pitch, showKeySignature:() => store.data.configuration.showKeySignature,
    fingeringTiming:{settleMs:memoryTiming.fingeringSettle, boundFromFirstPress:true,
      matches(code): boolean { return !!game && !!entry.inputFingering && acceptsFingering(entry.inputFingering, game.pitch, code); }},
  });
  const now = () => audio!.currentTime * 1000;
  function attackTime(onset: number | undefined, limit: number): PendingAttack | undefined {
    if (onset !== undefined && audio) return {onset:Math.min(now(), onset - clockOrigin), limit};
  }
  function pending() {
    if (!game || !audio) return;
    if (game.player.input === 'mic') return attackTime(hold.attackStart, MIC_HOLD_MS + 200);
    if (entry.isFingering) return attackTime(entry.fingeringAttackStart, (entry.inputFingering?.instrument === 'trombone' ? SLIDE_GAME_SETTLE_MS : memoryTiming.fingeringSettle) + 40);
    return attackTime(keys.onset, memoryTiming.keyboardAccidental + 40);
  }
  const keys = arcadeKeys(entry, () => !held && game?.phase === 'playing' && game.player.input !== 'mic',
    () => clockOrigin + game!.deadline,
    (answer, onset) => submit(answer, game!.prompt, attackTime(onset, memoryTiming.keyboardAccidental + 40)), events.signal, () => clockOrigin + (game?.opened ?? 0));
  const setup = hotDogSetup(store, entry, start, assigned);
  const play = el('section','relay-play memory-play');
  const badge = tempoBadge();
  const status = el('p','relay-stats');
  const bar = el('div','relay-bar'); bar.append(badge.node,status);
  const title = el('h2'); title.tabIndex = -1; title.setAttribute('aria-live','polite');
  const next = el('span','relay-next');
  const players = el('div','relay-players'); players.append(title,next);
  const stage = el('div','relay-stage');
  const dog = animatedUno(false); const staff = el('div','relay-staff');
  const beats = el('strong','relay-beats');
  const popup = el('div','relay-elimination');
  popup.setAttribute('role','status');
  const eliminated = el('strong');
  const countdown = el('span');
  popup.append(eliminated,countdown);
  stage.append(dog.node,staff,beats,popup);
  const message = el('p','relay-feedback'); message.setAttribute('role','status');
  const micHint = el('p','relay-mic','🎙 Play and hold the note');
  let held = false;
  let classPaused = false;
  function pause() {
    held = true;
    keys.reset(); hold.clear(); entry.resetGestures();
    const context = audio;
    void context?.suspend().catch(() => { if (audio === context) showSetup('Audio interrupted. Start again when ready.'); });
  }
  function resume() {
    const context = audio;
    if (!context) return;
    void context.resume().then(() => {
      if (audio !== context || exit.dialog.open || classPaused) return;
      clockOrigin = performance.now() - now();
      held = false;
    }).catch(() => { if (audio === context) showSetup('Audio interrupted. Start again when ready.'); });
  }
  const exit = endRun(() => showSetup(), pause, resume);
  const board = el('div');
  const fingeringLayout = el('div','arcade-fingering-layout');
  const stimulus = el('div','arcade-fingering-stimulus');
  stimulus.append(stage,message);
  fingeringLayout.append(stimulus,entry.node);
  board.append(bar,players,fingeringLayout,micHint);
  const handoff = el('section','relay-handoff');
  const passTo = el('h2');
  passTo.tabIndex = -1;
  const choices = el('div','control-row');
  choices.append(button('Continue',() => continueTurn(false),true),
    button('Skip handoffs this game',() => continueTurn(true)));
  handoff.append(passTo,el('p','','Hand over the device. The next player presses Continue when ready.'),choices);
  const back = el('a', 'control', `← ${brandNames.arcade}`);
  back.href = '/arcade/';
  back.addEventListener('click', event => { event.preventDefault(); exit.ask(() => location.assign(back.href)); });
  const playActions = el('div', 'relay-actions'); playActions.append(back, exit.button);
  play.append(board,handoff,playActions,exit.dialog);
  const stand = gameStand(play, entry);

  function continueTurn(skipFuture: boolean) {
    if (!game || held || game.phase !== 'handoff') return;
    game.continueTurn(now()+100,skipFuture);
    scheduleBeat();
  }
  const result = el('dialog', 'arcade-dialog memory-result relay-result');
  result.setAttribute('aria-label', 'Relay results');
  result.addEventListener('cancel', event => { event.preventDefault(); showSetup(); });
  const winner = el('h2'); winner.tabIndex = -1;
  const finalStats = el('p');
  const list = el('ol');
  const again = button('Play Again',start,true);
  const actions = el('div','relay-actions'); actions.append(again,button('Change Settings',() => showSetup()));
  result.append(winner,finalStats,el('h3','','Elimination order'),list,actions);
  const notice = el('p','feedback'); notice.setAttribute('role','status');
  const cancel = button('Cancel start', () => showSetup());
  node.append(setup.node,play,result,notice,cancel);

  function stop() {
    held = false; exit.dismiss(); entry.closeHandScreen(); setup.closeInput();
    session++; preparing = false; cancel.hidden = true;
    clearInterval(timer); click?.stop(); click = undefined; scheduledRole = undefined;
    if (audio) { audio.onstatechange = null; void audio.close().catch(() => {}); audio = undefined; }
    mic?.dispose(); mic = undefined; hold.clear();
    keys.reset(); entry.reset(); game = undefined;
    setup.node.inert = false; again.disabled = false;
  }
  function showSetup(info = '') {
    result.close();
    stop(); setup.refresh(); setup.node.hidden = false; result.hidden = play.hidden = true; notice.textContent = info;
  }
  function cue(notes: readonly number[], delay = 0) {
    if (!audio) return;
    const start = audio.currentTime + delay;
    notes.forEach((frequency,i) => {
      const at = start + i * .1;
      const osc = audio!.createOscillator(), gain = audio!.createGain();
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0,at); gain.gain.linearRampToValueAtTime(.11,at+.008);
      gain.gain.exponentialRampToValueAtTime(.0001,at+.09);
      osc.connect(gain); gain.connect(audio!.destination); osc.start(at); osc.stop(at+.1);
      osc.onended = () => { osc.disconnect(); gain.disconnect(); };
    });
  }
  function victory(g: HotDog) {
    clearInterval(timer); click?.stop(); click = undefined; scheduledRole = undefined;
    mic?.dispose(); mic = undefined; keys.clear(); entry.reset();
    entry.node.inert = true;
    result.hidden = false; result.showModal(); again.disabled = false;
    winner.textContent = g.players[g.next]!.name + ' wins!';
    finalStats.textContent = 'Round ' + g.round + ' · ' + g.bpm + ' BPM · ' + badge.node.textContent;
    list.replaceChildren(...g.eliminated.map(e => el('li','',g.players[e.seat]!.name + ' · ' + e.reason +
      (e.entered ? ' · Entered ' + e.entered : '') + ' · Expected ' + e.expected)));
    result.prepend(dog.node); dog.pose('wag'); winner.focus(); cue([392,494,587,784]);
    const context = audio!;
    context.onstatechange = null;
    timer = window.setTimeout(() => { void context.close(); audio = undefined; }, 450);
  }
  function draw(previousPrompt: number, previousBpm: number, previousFeedback: string, beat: boolean) {
    const g = game!;
    if (g.feedback && g.feedback !== previousFeedback) {
      cue(g.lastOutcome === 'out' ? [262,175] : [659]); message.textContent = g.feedback;
    }
    popup.hidden = g.phase !== 'eliminated';
    beats.hidden = !popup.hidden;
    if (!popup.hidden) {
      eliminated.textContent = g.player.name + ' Eliminated';
      countdown.textContent = (g.remaining === 1 ? 'Results in ' : g.players[g.next]!.name + ' is up in ') + g.countdown;
    }
    if (g.phase === 'over') { victory(g); return; }
    if (g.phase === 'handoff') {
      board.hidden = true; handoff.hidden = false;
      passTo.textContent = 'Pass to ' + g.players[g.next]!.name;
      passTo.focus();
      return;
    }
    const token = {session, prompt:g.prompt};
    if (g.prompt !== previousPrompt) {
      keys.clear(); entry.resetGestures(); hold.beginWindow();
      const p = g.player;
      entry.update(p.preset,token,true);
      // Relay captures the microphone separately from its visible answer controls.
      entry.applyInput(p.input === 'mic' ? 'names' : p.input);
      entry.node.hidden = p.input === 'mic'; micHint.hidden = !entry.node.hidden;
      entry.update(p.preset,token,false); entry.node.inert = false;
      entry.hint(entry.isSolfege ? entry.solfege.context + ' · ' + entry.solfege.shortcut : undefined);
      title.textContent = p.name;
      staff.replaceChildren(renderStaff(g.pitch,clefForPitch(p.preset,g.pitch),p.preset.key,p.preset.keyless,store.data.configuration.showKeySignature));
      if (!handoff.hidden || g.prompt === 1) {
        handoff.hidden = true;
        board.hidden = false;
        title.focus({preventScroll:true});
      }
      if (g.prompt === 1) {
        if (play.getBoundingClientRect().bottom > innerHeight || play.getBoundingClientRect().top < 0)
          play.scrollIntoView({block:'start'});
        message.textContent = 'Play the note!';
      }
    }
    if (g.phase === 'waiting' || g.phase === 'eliminated') {
      keys.clear(); entry.update(g.player.preset,token,true); entry.node.inert = true;
    }
    next.textContent = 'Next · ' + g.players[g.next]!.name;
    status.textContent = 'Round ' + g.round + ' · ' + g.bpm + ' BPM · ' + g.remaining + ' left';
    beats.textContent = g.left ? String(g.left) : 'Checking…';
    if (g.phase === 'waiting') beats.textContent = g.lastOutcome === 'out' ? 'Out!' : 'Pass!';
    beats.dataset.label = g.phase === 'playing' && g.left ? (g.left === 1 ? 'beat left' : 'beats left') : '';
    beats.setAttribute('aria-label', beats.textContent + ' ' + beats.dataset.label);
    const changed = badge.update(g.bpm);
    if (g.bpm !== previousBpm) {
      // Let the new player's downbeat sound first, then signal the faster tempo.
      cue([523,784], .04);
      message.textContent = 'Speed up! ' + (changed ? badge.node.textContent : g.bpm + ' BPM');
    }
    dog.pose(g.phase === 'waiting' ? 'wag' : 'beg'); if (beat) dog.nod();
  }
  function scheduleBeat() {
    if (!game || !audio || game.phase === 'over') return;
    const role = game.nextClick();
    if (role === scheduledRole) return;
    click?.stop(); click = undefined;
    scheduledRole = role;
    if (role !== 'silent') click = scheduleClick(audio,{time:game.nextBeat/1000, beat:0, part:0, downbeat:role === 'accent'},
      activityClickSettings());
  }
  function tick(attack = pending()) {
    const g = game;
    if (held || !g || g.phase === 'over' || g.phase === 'handoff') return;
    const t = now();
    const prompt = g.prompt, bpm = g.bpm, feedback = g.feedback, phase = g.phase;
    const due = t >= g.nextBeat;
    if (due) {
      if (t - g.nextBeat > 60000 / g.bpm) { showSetup('Audio interrupted. Start again when ready.'); return; }
      click = undefined; scheduledRole = undefined;
      g.beat(attack);
    }
    g.expire(t,attack);
    scheduleBeat();
    if (due || g.phase !== phase) draw(prompt,bpm,feedback,due);
  }
  function submit(answer: NoteAnswer, prompt: number, attack?: PendingAttack) {
    const g = game;
    if (held || !g || g.phase !== 'playing') return;
    tick(attack);
    if (game !== g || g.phase !== 'playing' || g.prompt !== prompt) return;
    const feedback = g.feedback;
    const praise = 'kind' in answer ? undefined : reinforcement(g.pitch, answer);
    g.answer(answer,prompt,now(),attack);
    if (g.phase !== 'playing') { scheduleBeat(); draw(prompt,g.bpm,feedback,false); }
    if (praise && g.lastOutcome === 'pass') message.replaceChildren(...reinforcementLine(praise));
  }
  async function start() {
    result.close();
    if (preparing) return;
    stop(); const own = session; preparing = true; again.disabled = true;
    try {
      const {players,rules} = setup.configuration();
      setup.node.inert = true; cancel.hidden = false; notice.textContent = 'Preparing audio…';
      audio = new AudioContext();
      const resume = audio.resume();
      let micError = '';
      if (players.some(p => p.input === 'mic')) {
        notice.textContent = 'Allow microphone access to start.';
        mic = createMicrophoneCapture(state => {
          if (state.audioError) { micError = state.audioError; if (game) showSetup(micError); return; }
          const g = game;
          const listening = !held && g?.phase === 'playing' && g.player.input === 'mic';
          // Track concert pitch across every handoff, including changes of instrument.
          const reading = hold.update(state.pitchUpdatedAt,state.liveHz,0,listening,state.micStatus === 'no-signal',state.rms);
          if (g && listening && reading.answer !== undefined) {
            const instrument = g.player.preset.instrument;
            const note = reading.answer + (instruments.find(i => i.id === instrument)?.transpose ?? 0);
            submit({kind:'keyboard',note:soundsHigher(instrument) ? note - malletRise(note,chromatic(g.pitch)) : note,matchOctave:true},g.prompt,pending());
          }
        });
      }
      await Promise.all([resume,mic?.start()]);
      if (session !== own) return;
      if (micError || audio.state !== 'running') throw Error(micError || 'Enable browser audio and start again.');
      audio.onstatechange = () => { if (!held && audio && audio.state !== 'running') showSetup('Audio interrupted. Start again when ready.'); };
      cancel.hidden = true;
      board.hidden = false; handoff.hidden = true;
      setup.node.hidden = result.hidden = true; play.hidden = false; setup.node.inert = false;
      popup.hidden = true; stage.prepend(dog.node); message.textContent = 'Get ready!'; notice.textContent = '';
      title.textContent = players[0]!.name; entry.node.inert = false; staff.replaceChildren();
      const begin = () => {
        if (assigned) reportStudentStatus('working', classRound);
        entry.node.inert = true;
        clockOrigin = performance.now() - now();
        game = new HotDog(players,rules,now()+100); game.turnHandoffs = true;
        preparing = false;
        scheduleBeat(); timer = window.setInterval(() => tick(),10);
      };
      // Every instrument in this game gets its hand before the first beat.
      const fingerSeats = players.filter((p,i) => p.input !== 'names' && p.input !== 'mic' && p.input !== 'piano' && !p.input.endsWith('-do')
        && players.findIndex(other => other.input === p.input) === i);
      const placeNext = () => {
        if (session !== own) return;
        const seat = fingerSeats.shift();
        if (!seat) { begin(); return; }
        entry.update(seat.preset,{session,prompt:0},true);
        entry.selectInstrument(seat.input);
        entry.node.hidden = false; micHint.hidden = true;
        title.textContent = seat.name;
        stand.fit();
        if (!entry.placeFirstHand(placeNext)) placeNext();
      };
      placeNext();
    } catch (error) { if (session === own) showSetup(error instanceof Error ? error.message : 'Audio unavailable. Try again.'); }
  }
  const leave = () => { if (game || preparing) showSetup(); };
  window.addEventListener('class-pause', () => {
    if (preparing) { showSetup(); return; }
    if (!game || play.hidden || exit.dialog.open) return;
    classPaused = true;
    pause();
  }, {signal:events.signal});
  window.addEventListener('class-resume', () => {
    if (!classPaused) return;
    classPaused = false;
    resume();
  }, {signal:events.signal});
  window.addEventListener('pagehide',leave,{signal:events.signal});
  document.addEventListener('visibilitychange',() => { if (document.hidden) leave(); },{signal:events.signal});
  showSetup();
  return {node, capture:setup.capture, endDemo: () => showSetup(), beforeLeave(leave: () => void) { if (game && !play.hidden) exit.ask(leave); else leave(); }, dispose() { events.abort(); stop(); setup.dispose(); stand.dispose(); entry.dispose(); dog.dispose(); }};
}
