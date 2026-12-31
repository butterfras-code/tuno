import { sequenceProblem } from '../domain/playability.ts';
import { reinforcement } from '../domain/enharmonic.ts';
import { reinforcementLine } from './answer-feedback.ts';
import { rememberRange } from '../persistence/class-range.ts';
import { names as brandNames } from '../../../shared/brand/names.ts';
import { activeRoom, reportStudentStatus } from '../../../shared/classroom/connection.ts';
import { rangePreset } from '../sharing.ts';
import { choice } from '../../../shared/sharing/activity-link.ts';
import { encodeInput, nonMicInputs } from '../domain/input.ts';
import { captureYardRange, type YardSettings } from '../yard-sharing.ts';
import { movableReady } from '../domain/solfege.ts';
import { endRun } from './end-run.ts';
import { actionButton, el } from '../../../shared/ui/components.ts';
import { animatedUno } from './notes-uno.ts';
import { createArcadeArtwork } from '../../../shared/ui/arcade-artwork.ts';
import { noteFrequency, writtenToConcert } from '../../../music/pitch.ts';
import { acceptsFingering, type NoteAnswer } from '../domain/fingering.ts';
import { chromatic, pitchLabel } from '../domain/notation.ts';
import { playablePreset, defaultPreset, instruments, findPresetSource, normalizePreset, presets, type Preset, type PresetSource } from '../domain/presets.ts';
import { memoryTiming } from '../engine/memory.ts';
import {
  YARD_CONFIG,
  YardGuard,
  formatExpandedAnnouncement,
  poolMultiplier,
  type UpgradeId,
  type YardEvent,
  type YardPhase,
  type YardTimerMode,
} from '../engine/yard-guard.ts';
import type { NotesStore } from '../persistence/store.ts';
import { unreadMessages } from '../persistence/unread.ts';
import { arcadeKeys } from './arcade-keys.ts';
import { noteEntry } from './note-entry.ts';
import { gameStand } from './game-stand.ts';
import { segments } from './range-editor.ts';
import { rangePicker } from './range-picker.ts';
import { button, soloSetup } from './setup.ts';
import { renderStaffQueue } from './staff.ts';
import { startInputControl } from './start-input-control.ts';
import { yardGuardScene } from './yard-guard-scene.ts';

const SETTINGS_KEY = 'tunotes:yard-guard-settings';
const BEST_PREFIX = 'tunotes:yard-guard-best:';
const UPGRADE_ORDER: readonly UpgradeId[] = ['tempo', 'resonance', 'ensemble', 'dog-food', 'fermata', 'fortissimo'];

// Compact buttons keep the full upgrade name and current cost in their accessible label.
const compactUpgrades: Record<UpgradeId, { hint: string; path?: string }> = {
  tempo: { hint: 'Faster', path: 'M9 3h4l5 17H4L9 3Zm2 13 7-10M6 17h10' },
  resonance: { hint: 'Bounce', path: 'M7 2v8a4 4 0 0 0 8 0V2M11 14v7' },
  ensemble: { hint: '+Dog', path: 'M7 17V5l12-2v12M7 8l12-2M7 17a2.5 2 0 1 1-5 0 2.5 2 0 0 1 5 0Zm12-2a2.5 2 0 1 1-5 0 2.5 2 0 0 1 5 0Z' },
  'dog-food': { hint: 'Heal', path: 'M4 10h14l3 8H1l3-8Zm1 0c0-3 3-5 6-2 1-4 5-3 6 2' },
  fermata: { hint: 'Freeze', path: 'M2 14c1-10 17-12 19 0M13 14a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z' },
  fortissimo: { hint: 'Blast' },
};

function upgradeSymbol(id: UpgradeId) {
  const symbol = el('span', 'yard-upgrade-symbol');
  symbol.setAttribute('aria-hidden', 'true');
  const { path } = compactUpgrades[id];
  if (path) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 23 23');
    const shape = document.createElementNS(svg.namespaceURI, 'path');
    shape.setAttribute('d', path);
    svg.append(shape);
    symbol.append(svg);
  } else {
    symbol.textContent = 'ff';
  }
  return symbol;
}

interface SavedYardSettings {
  timerMode: YardTimerMode;
  adaptive: boolean;
  muted: boolean;
  presetId?: string;
  customSource?: PresetSource;
}

interface BestRecord {
  wins: number;
  bestTreats: number;
  bestWave: number;
  bestElapsedMs: number;
}

function formatClock(ms: number) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function formatElapsed(ms: number) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function loadSettings(): SavedYardSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { timerMode: '2m', adaptive: false, muted: false };
    const parsed = JSON.parse(raw) as Partial<SavedYardSettings>;
    return {
      timerMode: parsed.timerMode === '5m' || parsed.timerMode === 'endless' ? parsed.timerMode : '2m',
      adaptive: Boolean(parsed.adaptive),
      muted: Boolean(parsed.muted),
      presetId: typeof parsed.presetId === 'string' ? parsed.presetId : undefined,
      customSource: parsed.customSource,
    };
  } catch {
    return { timerMode: '2m', adaptive: false, muted: false };
  }
}

function saveSettings(settings: SavedYardSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* Memory-only settings when storage is blocked. */
  }
}

function loadBest(mode: YardTimerMode): BestRecord {
  try {
    const raw = localStorage.getItem(BEST_PREFIX + mode);
    if (raw) return JSON.parse(raw) as BestRecord;
  } catch {
    /* Ignore unavailable storage. */
  }
  return { wins: 0, bestTreats: 0, bestWave: 1, bestElapsedMs: 0 };
}

function saveBest(mode: YardTimerMode, game: YardGuard) {
  const prev = loadBest(mode);
  const next: BestRecord = {
    wins: prev.wins + (game.phase === 'victory' ? 1 : 0),
    bestTreats: Math.max(prev.bestTreats, game.treatsEarned),
    bestWave: Math.max(prev.bestWave, game.wave),
    bestElapsedMs: Math.max(prev.bestElapsedMs, Math.floor(game.elapsedMs)),
  };
  try {
    localStorage.setItem(BEST_PREFIX + mode, JSON.stringify(next));
  } catch {
    /* Ignore unavailable storage. */
  }
  return next;
}

export function yardGuardView(store: NotesStore, assigned?: YardSettings) {
  const classRound = activeRoom()?.state?.round;
  const node = el('section', 'yard-guard-view');
  const saved = loadSettings();
  let timerMode: YardTimerMode = assigned?.timerMode ?? saved.timerMode;
  let adaptive = assigned?.range.adaptive ?? saved.adaptive;
  let muted = assigned?.muted ?? saved.muted;
  let audio: AudioContext | undefined;

  const persistSetup = (preset?: Preset) => {
    if (assigned) return;
    // Keep the legacy guest fallback independent of a profile’s game setup.
    if (store.profile()) preset = undefined;
    const source = preset
      ? (() => {
          const { pool: _pool, version: _version, ...rest } = preset;
          return rest;
        })()
      : saved.customSource;
    saveSettings({
      timerMode,
      adaptive,
      muted,
      presetId: preset?.id ?? saved.presetId,
      customSource: !preset || !presets.some(p => p.id === preset.id) ? source : undefined,
    });
  };

  // --- Setup screen ---
  const setup = el('section', 'yard-setup practice-layout');
  const picker = soloSetup(store, !assigned && !activeRoom(), 'yard-guard');
  picker.setupPresentation(true);
  picker.companion.append(createArcadeArtwork('yard-guard'));
  picker.rangeContext(brandNames.guard);

  if (assigned) {
    store.data.configuration.showKeySignature = assigned.range.showKeySignature;
    picker.loadRange(rangePreset(assigned.range,undefined,!!assigned.expansionModel || assigned.input!=='names'));
  } else if (!picker.savedRange && saved.customSource) {
    try {
      picker.loadRange(normalizePreset(saved.customSource, { legacySpellings: true }));
    } catch {
      /* Keep store default if saved custom range is invalid. */
    }
  } else if (!picker.savedRange && saved.presetId) {
    picker.selectPreset(saved.presetId);
  }

  let game: YardGuard | undefined;
  let session = 0;
  let prompt = 0;
  let frame = 0;
  let lastFrameAt = 0;
  let wrongFlashUntil = 0;
  let pausedByRange = false;
  let lastQueueSignature = '';
  let visibleQueueCount = 5;
  let currentRunPreset: Preset = picker.selected() ?? defaultPreset;

  const entry = noteEntry(
    (answer, token) => {
      if (token.session !== session || token.prompt !== prompt) return;
      keys.finishLetter();
      scoreAnswer(answer);
    },
    {
      shared: !!assigned,
      fingering: true,
      disableFingeringWhenLocked: true,
      allowMic: false,
      movableDoAllowed: movableReady,
      submitOnPress: true,
      currentPitch: () => game?.currentPitch,
      retainedQuestion: () => game?.correct,
      fingeringTiming: {
        settleMs: memoryTiming.fingeringSettle,
        matches(code) {
          const chart = entry.inputFingering;
          return Boolean(chart && game?.phase === 'playing' && acceptsFingering(chart, game.currentPitch, code));
        },
      },
      beforeFit() {
        if (game?.phase !== 'playing') return () => {};
        const own = session;
        pauseRun(); renderPlay();
        return () => { if (own === session && game?.phase === 'paused') { resumeRun(); renderPlay(); } };
      },
      guidance: () => false,
      disableGuidance() {},
      showKeySignature: () => store.data.configuration.showKeySignature,
    },
  );
  /** Slide positions are the number keys, so upgrades move to Shift with a number. */
  const slideKeys = () => entry.isFingering && entry.getInputState().selectedInstrument.value === 'trombone';
  const upgradeHint = () => `Press ${slideKeys() ? 'Shift + ' : ''}1–6 for upgrades & abilities.`;
  entry.hint('Answer the highlighted note in order. Spend Treats on upgrades.', upgradeHint());

  const startButton = actionButton('cta', 'Start game', start);
  const split = startInputControl(startButton, entry);
  const setupTools = el('div', 'activity-setup-toolbar ui-controls');
  const capture = (): YardSettings => {
    const preset = picker.selected();
    if (!preset) throw new Error('Choose a note range first.');
    const problem = sequenceProblem(preset.pool, { chart: entry.chosenFingering });
    if (problem) throw Error(problem);
    const state = entry.getInputState();
    const input = choice(encodeInput(state.mode,state.selectedInstrument.value,entry.solfege.system),nonMicInputs);
    return {timerMode, muted, input, expansionModel: 'yard-v1',
      range: captureYardRange(preset, input, adaptive, !!store.data.configuration.showKeySignature)};
  };
  setupTools.append(picker.rangeTrigger, split.node);
  picker.bindStart(startButton, !!assigned);

  const setupOptions = el('div', 'yard-setup-options mode-pill-selector');
  const timer = segments<YardTimerMode>('Game timer',
    [['2m', '2 min'], ['5m', '5 min'], ['endless', 'Endless']], mode => {
      timerMode = mode;
      syncSetupControls();
      persistSetup(picker.selected());
    });
  timer.node.className = 'practice-mode-choices';
  timer.buttons.forEach(control => control.classList.add('range-content-button'));

  const adaptiveBtn = button('', () => {
    adaptive = !adaptive;
    syncSetupControls();
    persistSetup(picker.selected());
  });
  adaptiveBtn.classList.add('auto-toggle', 'yard-adaptive-toggle');
  adaptiveBtn.setAttribute('aria-label', 'Adaptive range');
  adaptiveBtn.setAttribute('aria-describedby', 'yard-adaptive-description');
  const adaptiveTitle = el('strong', '', 'Adaptive range');
  const adaptiveDesc = el('span', 'yard-adaptive-sub');
  adaptiveDesc.id = 'yard-adaptive-description';
  adaptiveBtn.append(adaptiveTitle, adaptiveDesc);

  const multiplierPreview = el('p', 'yard-multiplier-preview');
  multiplierPreview.setAttribute('role', 'status');

  setupOptions.append(timer.node, adaptiveBtn, multiplierPreview);

  const instructions = el('p', 'arcade-instructions',
    `Those pesky squirrels are pelting ${brandNames.character} and his friends with acorns! Read notes to earn treats and power up their barks to chase the squirrels away.`);
  setup.append(instructions, setupTools, picker.node, setupOptions);

  function syncSetupControls() {
    timer.update([timerMode]);
    adaptiveBtn.setAttribute('aria-pressed', String(adaptive));
    adaptiveDesc.textContent = adaptive ? 'On · Expands automatically' : 'Off · Keep chosen range';
    const preset = picker.selected();
    startButton.disabled = !preset;
    picker.present();
    if (preset) {
      currentRunPreset = preset;
      if (!game) entry.update(preset, { session, prompt: 0 }, true);
      updateRewardPreview();
    }
  }
  function updateRewardPreview() {
    const preset = playablePreset(picker.selected(), entry.getInputState().mode);
    startButton.disabled = !preset;
    picker.present();
    if (!preset) { multiplierPreview.textContent = 'Choose a note range available for this input.'; return; }
    const problem = sequenceProblem(preset.pool, { chart: entry.chosenFingering });
    if (problem) { multiplierPreview.textContent = problem; startButton.disabled = true; return; }
    const mult = poolMultiplier(preset.pool.length);
    multiplierPreview.textContent = `${preset.pool.length} notes · ${mult}× Treats (${Math.round(YARD_CONFIG.baseReward * mult)} per note)`;
  }
  entry.onInputChange(() => {
    if (!game) updateRewardPreview();
    else entry.hint(entry.isSolfege ? entry.solfege.context : 'Answer the highlighted note in order.',
      entry.isSolfege ? entry.solfege.shortcut : upgradeHint());
  });

  picker.onAdaptiveChoice(enabled => {
    adaptive = enabled;
    syncSetupControls();
    persistSetup(picker.selected());
  });
  picker.onChange(() => {
    syncSetupControls();
    persistSetup(picker.selected());
  });

  // --- Play screen ---
  const play = el('section', 'yard-play');
  const hudStats = el('div', 'yard-hud-stats');
  const timerBadge = el('strong', 'yard-hud-timer', '2:00');
  const waveBadge = el('span', 'yard-hud-wave', 'Wave 1');
  const treatsBadge = el('strong', 'yard-hud-treats', '0 Treats');
  const multBadge = el('span', 'yard-hud-mult', '1×');
  hudStats.append(timerBadge, waveBadge, treatsBadge, multBadge);

  const hudActions = el('div', 'yard-hud-actions');
  const midPicker = rangePicker(
    'yard-guard-mid-',
    (id, _adaptive, showSignature) => {
      store.update(data => {
        data.configuration.showKeySignature = showSignature;
      });
      const source = findPresetSource(id, store.data.customPresets, 'custom');
      if (source) applyMidGameRange(normalizePreset(source, { legacySpellings: true }));
    },
    {
      current: () => {
        const { pool: _pool, version: _version, ...rest } = currentRunPreset;
        return rest;
      },
      saved: () => store.myRanges(),
      unread: () => unreadMessages(store.data, brandNames.tunotes),
      apply: (source, showSignature, save) => {
        const normalized = normalizePreset(source, { legacySpellings: true });
        store.update(data => {
          data.configuration.showKeySignature = showSignature;
          if (save) data.customPresets.push(source);
        });
        applyMidGameRange(normalized);
      },
      showKeySignature: () => store.data.configuration.showKeySignature ?? false,
    },
    undefined,
    false,
  );
  const rangeBtn = midPicker.trigger;
  rangeBtn.textContent = 'Range';
  rangeBtn.classList.add('yard-range-btn');
  rangeBtn.setAttribute('aria-label', 'Change note range');
  rangeBtn.addEventListener('click', () => {
    if (game?.phase === 'playing') {
      pausedByRange = true;
      pauseRun();
      renderPlay();
    }
  });
  midPicker.dialog.addEventListener('close', () => {
    if (pausedByRange && game?.phase === 'paused') {
      pausedByRange = false;
      resumeRun();
      renderPlay();
    }
  });

  const pauseBtn = button('Pause', togglePause);
  pauseBtn.classList.add('yard-pause-btn');
  const muteBtn = button('', () => {
    muted = !muted;
    syncMuteBtn();
    persistSetup(picker.selected());
  });
  muteBtn.classList.add('yard-mute-btn');
  let resumeOnCancel = false;
  const exit = endRun(showSetup, () => {
    resumeOnCancel = game?.phase === 'playing';
    if (resumeOnCancel) togglePause();
  }, () => { if (resumeOnCancel && game?.phase === 'paused') togglePause(); });
  exit.button.classList.add('yard-leave-btn');
  hudActions.append(rangeBtn, pauseBtn, muteBtn, exit.button);

  function syncMuteBtn() {
    muteBtn.textContent = muted ? 'Muted' : 'Sound';
    muteBtn.setAttribute('aria-pressed', String(!muted));
    muteBtn.setAttribute('aria-label', muted ? 'Sound muted, click to unmute' : 'Sound on, click to mute');
  }
  syncMuteBtn();

  const playGrid = el('div', 'yard-play-grid');
  const arenaCol = el('div', 'yard-arena');
  const stageWrap = el('div', 'yard-stage-wrap');
  const scene = yardGuardScene();

  const pauseOverlay = el('div', 'yard-pause-overlay');
  pauseOverlay.hidden = true;
  const pauseHeading = el('h2', '', 'Paused');
  pauseHeading.tabIndex = -1;
  const resumeBtn = button('Resume', togglePause);
  resumeBtn.classList.add('control--primary');
  pauseOverlay.append(pauseHeading, resumeBtn);
  stageWrap.append(scene.node, pauseOverlay);

  const upgradesBar = el('div', 'yard-upgrades');
  upgradesBar.setAttribute('role', 'group');
  upgradesBar.setAttribute('aria-label', 'Upgrades and abilities');
  const upgradeButtons = new Map<
    UpgradeId,
    {
      btn: HTMLButtonElement;
      keyEl: HTMLElement;
      nameEl: HTMLElement;
      detail: HTMLElement;
      cost: HTMLElement;
      lastDisabled?: boolean;
      lastAffordable?: boolean;
      lastKey?: string;
      lastLabel?: string;
      lastCost?: string;
      lastDetail?: string;
      lastAria?: string;
    }
  >();
  const pulseTimers = new Map<UpgradeId, number>();

  function clearUpgradePulses() {
    for (const [id, timer] of pulseTimers) {
      window.clearTimeout(timer);
      pulseTimers.delete(id);
      upgradeButtons.get(id)?.btn.classList.remove('is-activated');
    }
  }

  function pulseUpgradeButton(id: UpgradeId) {
    const refs = upgradeButtons.get(id);
    if (!refs) return;
    const prev = pulseTimers.get(id);
    if (prev !== undefined) window.clearTimeout(prev);
    refs.btn.classList.remove('is-activated');
    void refs.btn.offsetWidth;
    refs.btn.classList.add('is-activated');
    pulseTimers.set(
      id,
      window.setTimeout(() => {
        pulseTimers.delete(id);
        refs.btn.classList.remove('is-activated');
      }, 520),
    );
  }
  for (const id of UPGRADE_ORDER) {
    const btn = button('', () => buyUpgrade(id));
    btn.classList.add('yard-upgrade-btn');
    btn.dataset.upgrade = id;
    const topRow = el('span', 'yard-upgrade-top');
    const keycap = el('kbd', 'yard-upgrade-key');
    const nameEl = el('strong', 'yard-upgrade-name');
    const costEl = el('span', 'yard-upgrade-cost');
    topRow.append(keycap, nameEl, upgradeSymbol(id), costEl);
    const detailEl = el('span', 'yard-upgrade-detail');
    btn.append(topRow, detailEl, el('span', 'yard-upgrade-hint', compactUpgrades[id].hint));
    upgradesBar.append(btn);
    upgradeButtons.set(id, { btn, keyEl: keycap, nameEl, detail: detailEl, cost: costEl });
  }
  arenaCol.append(stageWrap, hudActions);

  const readingCol = el('div', 'yard-reading');
  const queuePanel = el('section', 'yard-queue-panel');
  queuePanel.setAttribute('aria-label', 'Upcoming note queue');
  const queueHead = el('div', 'yard-queue-head');
  const queueTitle = el('span', 'yard-queue-title', 'Read in order');
  const streakBadge = el('span', 'yard-streak-badge');
  streakBadge.hidden = true;
  queueHead.append(queueTitle, hudStats, streakBadge);
  const queueStaff = el('div', 'yard-queue-staff');
  queuePanel.append(queueHead, queueStaff);

  const notice = el('p', 'yard-notice');
  notice.setAttribute('role', 'status');
  notice.setAttribute('aria-live', 'polite');

  const fingeringLayout = el('div','arcade-fingering-layout');
  const stimulus = el('div','arcade-fingering-stimulus');
  stimulus.append(queuePanel, notice);
  fingeringLayout.append(stimulus, entry.node);
  readingCol.append(fingeringLayout, upgradesBar);
  playGrid.append(readingCol, arenaCol);
  play.append(playGrid, midPicker.dialog, exit.dialog);
  const stand = gameStand(play, entry);

  const queueObserver = new ResizeObserver(entries => {
    const width = entries[0]?.contentRect.width ?? 0;
    if (!width) return;
    const count = Math.max(YARD_CONFIG.minQueueVisible, Math.min(5, Math.floor((width - 80) / 52)));
    if (count !== visibleQueueCount) {
      visibleQueueCount = count;
      renderQueue(true);
    }
  });
  queueObserver.observe(queuePanel);

  // --- Result screen ---
  const result = el('dialog', 'arcade-dialog yard-result memory-result');
  result.setAttribute('aria-label', 'Yard results');
  result.addEventListener('cancel', event => { event.preventDefault(); showSetup(); });
  const resultTitle = el('h2', '', 'Yard Secured!');
  resultTitle.tabIndex = -1;
  const resultDog = animatedUno(false);
  const resultSummary = el('strong', 'memory-score');
  const resultStats = el('dl', 'yard-result-stats');
  const resultBest = el('p', 'yard-result-best');
  const resultActions = el('div', 'control-row');
  const playAgainBtn = button('Play again', start);
  playAgainBtn.classList.add('control--primary');
  resultActions.append(playAgainBtn, button('Back to setup', () => showSetup()));
  result.append(resultTitle, resultDog.node, resultSummary, resultStats, resultBest, resultActions);

  node.append(setup, play, result);

  // --- Web Audio SFX (best-effort, zero blocking) ---
  function toneBurst(notes: readonly number[], duration = 0.08, type: OscillatorType = 'sine', gainLevel = 0.09, step = 0.055) {
    if (muted || !audio || audio.state !== 'running') return;
    const t0 = audio.currentTime;
    notes.forEach((hz, idx) => {
      const at = t0 + idx * step;
      const osc = audio!.createOscillator();
      const g = audio!.createGain();
      osc.type = type;
      osc.frequency.value = hz;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(gainLevel, at + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, at + duration);
      osc.connect(g);
      g.connect(audio!.destination);
      osc.start(at);
      osc.stop(at + duration + 0.01);
      osc.onended = () => {
        osc.disconnect();
        g.disconnect();
      };
    });
  }

  function playSfx(events: readonly YardEvent[]) {
    if (muted || !audio || audio.state !== 'running') return;
    for (const event of events) {
      if (event.type === 'correct' && event.pitch) {
        const instOffset = instruments.find(i => i.id === currentRunPreset.instrument)?.transpose ?? 0;
        const hz = noteFrequency(writtenToConcert(chromatic(event.pitch), instOffset));
        toneBurst([hz], 0.11, 'triangle', 0.1);
      } else if (event.type === 'wrong') {
        toneBurst([196, 164], 0.08, 'sawtooth', 0.05, 0.045);
      } else if (event.type === 'shot') {
        toneBurst([520, 660], 0.045, 'sine', 0.035, 0.02);
      } else if (event.type === 'destroy') {
        toneBurst([330, 440], 0.06, 'triangle', 0.05, 0.025);
      } else if (event.type === 'bonk') {
        toneBurst([150, 105], 0.11, 'triangle', 0.09, 0.04);
      } else if (event.type === 'fermata') {
        toneBurst([523.25, 659.25, 783.99], 0.22, 'sine', 0.08, 0.06);
      } else if (event.type === 'fortissimo') {
        toneBurst([261.63, 392.0, 523.25, 783.99], 0.24, 'triangle', 0.11, 0.025);
      } else if (event.type === 'upgrade') {
        toneBurst([523.25, 659.25], 0.09, 'triangle', 0.07, 0.05);
      } else if (event.type === 'victory') {
        toneBurst([392, 493.88, 587.33, 783.99], 0.16, 'triangle', 0.1, 0.08);
      } else if (event.type === 'over') {
        toneBurst([349.23, 293.66, 220], 0.18, 'triangle', 0.08, 0.09);
      }
    }
  }

  function setHomePlaying(playing: boolean) {
    document.getElementById('home')?.classList.toggle('yard-guard-playing', playing);
  }

  function stopLoop() {
    cancelAnimationFrame(frame);
    frame = 0;
  }

  function closeAudio() {
    if (audio) {
      void audio.close().catch(() => {});
      audio = undefined;
    }
  }

  function showSetup() {
    result.close();
    exit.dismiss(); entry.closeHandScreen();
    session++;
    stopLoop();
    closeAudio();
    clearUpgradePulses();
    resetHudCache();
    keys.reset();
    entry.reset();
    game = undefined;
    pausedByRange = false;
    if (midPicker.dialog.open) midPicker.dialog.close();
    setHomePlaying(false);
    setup.hidden = false;
    play.hidden = true;
    result.hidden = true;
    notice.textContent = '';
    delete notice.dataset.tone;
    syncSetupControls();
  }

  function applyMidGameRange(nextPreset: Preset) {
    if (!game) return;
    const wasFingering = entry.isFingering;
    const chart = entry.inputFingering;
    const compatible = !wasFingering || Boolean(chart && nextPreset.pool.every(p => Boolean(chart.pitches[chromatic(p)]?.length)));

    const playable = playablePreset(nextPreset, compatible ? entry.getInputState().mode : 'names');
    if (!playable) { setNotice('Choose a range with notes available for this input.', 'warn'); return; }
    const problem = game.rangeProblem(playable, compatible ? chart : undefined);
    if (problem) { setNotice(problem, 'warn'); return; }
    currentRunPreset = nextPreset;
    persistSetup(nextPreset);
    if (!assigned && !activeRoom()) rememberRange(store, nextPreset, !!store.data.configuration.showKeySignature);
    const locked = game.phase === 'paused';
    if (wasFingering && !compatible) {
      entry.setMethod('names');
      entry.update(playable, { session, prompt: ++prompt }, locked);
      game.setRange(playable, undefined);
      setNotice("This range isn't compatible with fingering input — switched to Note Names.", 'warn');
    } else {
      entry.update(playable, { session, prompt: ++prompt }, locked);
      game.setRange(playable, entry.inputFingering, entry.getInputState().mode === 'names', entry.isSolfege && entry.solfege.system === 'movable');
      setNotice(`Range updated · ${playable.pool.length} notes · ${game.multiplier}× Treats`, 'info');
    }
    picker.establish();
    picker.loadRange(nextPreset);
    if (pausedByRange && game.phase === 'paused') {
      pausedByRange = false;
      resumeRun();
    }
    renderQueue(true);
    renderPlay();
  }

  function setNotice(message: string, tone: 'info' | 'warn' | 'good' = 'info') {
    notice.textContent = message;
    notice.dataset.tone = message ? tone : '';
  }

  function renderQueue(force = false) {
    if (!game) return;
    const slice = game.queueEntries.slice(0, visibleQueueCount);
    const wrongFlash = performance.now() < wrongFlashUntil;
    const sig = `${slice.map(e => `${e.clef}:${pitchLabel(e.pitch)}`).join(',')}|${store.data.configuration.showKeySignature}|${wrongFlash}`;
    if (!force && sig === lastQueueSignature) return;
    lastQueueSignature = sig;
    queueStaff.replaceChildren(
      renderStaffQueue(slice, game.preset.key, game.preset.keyless, store.data.configuration.showKeySignature, { wrongFlash }),
    );
  }

  let lastTimerText = '';
  let lastWaveText = '';
  let lastTreatsText = '';
  let lastMultText = '';
  let lastNudged: boolean | undefined;
  let lastStreakHidden: boolean | undefined;
  let lastStreakText = '';
  let lastPaused: boolean | undefined;
  let lastHideInput: boolean | undefined;

  function resetHudCache() {
    lastTimerText = lastWaveText = lastTreatsText = lastMultText = lastStreakText = '';
    lastNudged = lastStreakHidden = lastPaused = lastHideInput = undefined;
    for (const refs of upgradeButtons.values()) {
      refs.lastDisabled = refs.lastAffordable = undefined;
      refs.lastKey = refs.lastLabel = refs.lastCost = refs.lastDetail = refs.lastAria = undefined;
    }
  }

  function renderUpgrades() {
    if (!game) return;
    const playing = game.phase === 'playing';
    const statuses = game.upgradeStatuses();
    for (const status of statuses) {
      const refs = upgradeButtons.get(status.id)!;
      const disabled = !playing || !status.affordable;
      const costText = status.enabled ? `${status.cost}` : 'MAX';
      const aria = `${status.label} (Key ${status.key}), ${status.enabled ? `${status.cost} Treats` : 'Maxed'}, ${status.detail}`;
      if (refs.lastDisabled !== disabled) {
        refs.lastDisabled = disabled;
        refs.btn.disabled = disabled;
      }
      if (refs.lastAffordable !== status.affordable) {
        refs.lastAffordable = status.affordable;
        refs.btn.dataset.affordable = String(status.affordable);
      }
      const keyLabel = (slideKeys() ? '⇧' : '') + status.key;
      if (refs.lastKey !== keyLabel) {
        refs.lastKey = keyLabel;
        refs.keyEl.textContent = keyLabel;
      }
      if (refs.lastLabel !== status.label) {
        refs.lastLabel = status.label;
        refs.nameEl.textContent = status.label;
      }
      if (refs.lastCost !== costText) {
        refs.lastCost = costText;
        refs.cost.textContent = costText;
      }
      if (refs.lastDetail !== status.detail) {
        refs.lastDetail = status.detail;
        refs.detail.textContent = status.detail;
      }
      if (refs.lastAria !== aria) {
        refs.lastAria = aria;
        refs.btn.setAttribute('aria-label', aria);
      }
    }
  }

  function renderPlay() {
    if (!game) return;
    const remaining = game.remainingMs;
    const timerText = remaining !== null ? formatClock(remaining) : formatElapsed(game.elapsedMs);
    if (lastTimerText !== timerText) { lastTimerText = timerText; timerBadge.textContent = timerText; }
    const waveText = `Wave ${game.wave}`;
    if (lastWaveText !== waveText) { lastWaveText = waveText; waveBadge.textContent = waveText; }
    const treatsText = `${game.treats} Treats`;
    if (lastTreatsText !== treatsText) { lastTreatsText = treatsText; treatsBadge.textContent = treatsText; }
    const multText = `${game.multiplier}×`;
    if (lastMultText !== multText) { lastMultText = multText; multBadge.textContent = multText; }
    const nudged = game.needsRangeNudge;
    if (lastNudged !== nudged) { lastNudged = nudged; rangeBtn.classList.toggle('is-nudged', nudged); }
    const streakHidden = game.streak < 2;
    if (lastStreakHidden !== streakHidden) { lastStreakHidden = streakHidden; streakBadge.hidden = streakHidden; }
    const streakText = `${game.streak} streak`;
    if (!streakHidden && lastStreakText !== streakText) { lastStreakText = streakText; streakBadge.textContent = streakText; }

    const paused = game.phase === 'paused';
    if (lastPaused !== paused) {
      lastPaused = paused;
      play.toggleAttribute('data-paused', paused);
      pauseBtn.textContent = paused ? 'Resume' : 'Pause';
      pauseBtn.setAttribute('aria-pressed', String(paused));
      pauseOverlay.hidden = !paused;
      queueStaff.style.visibility = paused ? 'hidden' : '';
    }
    const hideInput = paused && !entry.isFingering;
    if (lastHideInput !== hideInput) {
      lastHideInput = hideInput;
      entry.node.inert = hideInput;
      entry.node.style.visibility = hideInput ? 'hidden' : '';
    }

    renderUpgrades();
  }

  function finishRun() {
    if (!game) return;
    stopLoop();
    keys.reset();
    entry.reset();
    entry.node.inert = true;
    result.hidden = false;
    result.showModal();

    const won = game.phase === 'victory';
    resultTitle.textContent = won ? 'Yard Secured!' : 'The Squirrels Took the Yard!';
    resultDog.pose(won ? 'wag' : 'rest');
    const pct = game.accuracy === null ? '—' : `${Math.round(game.accuracy * 100)}%`;
    resultSummary.textContent = `${game.treatsEarned} Treats earned`;

    resultStats.replaceChildren();
    const row = (label: string, val: string) => {
      const wrap = el('div');
      wrap.append(el('dt', '', label), el('dd', '', val));
      resultStats.append(wrap);
    };
    row('Mode', timerMode === 'endless' ? `Endless · Wave ${game.wave} (${formatElapsed(game.elapsedMs)})` : `${timerMode === '2m' ? '2 min' : '5 min'} · ${won ? 'Victory' : formatElapsed(game.elapsedMs)}`);
    row('Notes read', `${game.correct} / ${game.attempts} (${pct})`);
    row('Best streak', String(game.bestStreak));
    row('Threats cleared', String(game.threatsCleared));
    row('Pack size', `${game.activeDogs.length} / ${YARD_CONFIG.maxDogs}`);

    const best = saveBest(timerMode, game);
    resultBest.textContent = timerMode === 'endless'
      ? `Personal best · Wave ${best.bestWave} · ${best.bestTreats} Treats`
      : `Personal best · ${best.wins} win${best.wins === 1 ? '' : 's'} · ${best.bestTreats} Treats`;
    resultTitle.focus({ preventScroll: true });
  }

  function processEngineEvents(events: readonly YardEvent[]) {
    if (!game) return;
    playSfx(events);
    for (const event of events) {
      if (event.type === 'expanded' && event.addedNotes?.length) {
        setNotice(`${formatExpandedAnnouncement(event.addedNotes)} Now ${event.multiplier}× Treats.`, 'good');
      } else if (event.type === 'bonk') {
        setNotice('Bonk! Answer notes to restore Patience.', 'warn');
      }
    }
  }

  function scoreAnswer(answer: NoteAnswer) {
    if (!game || game.phase !== 'playing') return;
    const praise = 'kind' in answer ? undefined : reinforcement(game.currentPitch, answer);
    const ok = game.answer(answer);
    const events = game.consumeEvents();
    if (ok) {
      wrongFlashUntil = 0;
      if (praise) { notice.replaceChildren(...reinforcementLine(praise)); notice.dataset.tone = 'good'; }
      else if (notice.dataset.tone === 'warn') setNotice('', 'info');
    } else {
      wrongFlashUntil = performance.now() + 340;
      setNotice(`Try again — wrong note (-${YARD_CONFIG.wrongPenalty} Treats)`, 'warn');
    }
    prompt++;
    entry.update({ ...game.preset, pool: game.activePool }, { session, prompt }, false);
    processEngineEvents(events);
    scene.render(game, events, 0);
    renderQueue(true);
    renderPlay();
  }

  function buyUpgrade(id: UpgradeId) {
    if (!game || game.phase !== 'playing') return;
    if (!game.buy(id)) return;
    const events = game.consumeEvents();
    processEngineEvents(events);
    scene.render(game, events, 0);
    renderPlay();
    pulseUpgradeButton(id);
  }

  function pauseRun() {
    if (!game) return;
    game.pause();
    stopLoop();
    lastFrameAt = 0;
    keys.reset();
    entry.reset();
    entry.update({ ...game.preset, pool: game.activePool }, { session, prompt }, true);
    scene.setPaused(true);
    scene.render(game, [], 0);
  }

  function resumeRun() {
    if (!game) return;
    game.resume();
    lastFrameAt = performance.now();
    entry.update({ ...game.preset, pool: game.activePool }, { session, prompt }, false);
    scene.setPaused(false);
    scene.render(game, [], 0);
    if (!frame && !document.hidden && !play.hidden) frame = requestAnimationFrame(tick);
  }

  function togglePause() {
    if (!game || (game.phase !== 'playing' && game.phase !== 'paused')) return;
    pausedByRange = false;
    if (game.phase === 'playing') {
      pauseRun();
      setNotice('Paused.', 'info');
      renderPlay();
      pauseHeading.focus({ preventScroll: true });
    } else {
      resumeRun();
      if (notice.textContent === 'Paused.') setNotice('', 'info');
      renderPlay();
      entry.focus();
    }
  }

  function tick(now: number) {
    frame = 0;
    if (!game || game.phase !== 'playing' || document.hidden || play.hidden) return;
    const dt = lastFrameAt ? Math.min(100, now - lastFrameAt) : 16;
    lastFrameAt = now;
    game.step(dt);
    const events = game.consumeEvents();
    processEngineEvents(events);
    scene.render(game, events, dt);
    renderPlay();
    if (wrongFlashUntil && now >= wrongFlashUntil) {
      wrongFlashUntil = 0;
      renderQueue(true);
    }
    const done: YardPhase = game.phase as YardPhase;
    if (done === 'victory' || done === 'over') {
      finishRun();
      return;
    }
    if ((game.phase as YardPhase) === 'playing' && !document.hidden && !play.hidden) {
      frame = requestAnimationFrame(tick);
    }
  }

  function start() {
    const selected = picker.selected();
    const playable = playablePreset(selected, entry.getInputState().mode);
    if (!selected || !playable || sequenceProblem(playable.pool, { chart: entry.chosenFingering })) return;
    entry.hint('Answer the highlighted note in order. Spend Treats on upgrades.', upgradeHint());
    session++;
    prompt = 1;
    stopLoop();
    closeAudio();
    try {
      audio = new AudioContext();
      void audio.resume().catch(() => {});
    } catch {
      /* Audio optional. */
    }
    currentRunPreset = selected;
    persistSetup(selected);

    game = new YardGuard({
      preset: playable,
      namesOnly: entry.getInputState().mode === 'names',
      movable: entry.isSolfege && entry.solfege.system === 'movable',
      timerMode,
      adaptive,
      chart: entry.chosenFingering,
    });
    scene.resetVisuals();
    scene.setPaused(false);
    resetHudCache();
    if (assigned) reportStudentStatus('working', classRound);
    clearUpgradePulses();
    wrongFlashUntil = 0;
    lastQueueSignature = '';
    pausedByRange = false;

    result.close();
    setup.hidden = true;
    result.hidden = true;
    play.hidden = false;
    setHomePlaying(true);

    entry.node.inert = false;
    entry.update(playable, { session, prompt }, false);
    setNotice('', 'info');
    renderQueue(true);
    renderPlay();
    scene.render(game, [], 0);

    lastFrameAt = performance.now();
    frame = requestAnimationFrame(tick);
    entry.focus();
    // The yard is laid out first, so the hand screen shows the pads where they will play.
    stand.fit();
    if (entry.placeFirstHand(() => { resumeRun(); renderPlay(); entry.focus(); })) {
      pauseRun(); renderPlay();
    }
  }

  const events = new AbortController();
  const keys = arcadeKeys(
    entry,
    () => game?.phase === 'playing' && !exit.dialog.open && !midPicker.dialog.open,
    () => Infinity,
    answer => scoreAnswer(answer),
    events.signal,
  );

  document.addEventListener(
    'keydown',
    event => {
      if (!game || play.hidden || exit.dialog.open || midPicker.dialog.open || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === 'Escape') {
        if (event.repeat || game.phase === 'paused' && entry.heldKeydown(event)) return;
        event.preventDefault();
        togglePause();
        return;
      }
      if (game.phase !== 'playing') return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) return;
      const number = slideKeys() ? event.shiftKey ? /^Digit([1-6])$/.exec(event.code)?.[1] : undefined : /^[1-6]$/.exec(event.key)?.[0];
      if (number && !event.repeat) {
        const upgradeId = UPGRADE_ORDER[Number(number) - 1]!;
        event.preventDefault();
        buyUpgrade(upgradeId);
      }
    },
    { signal: events.signal },
  );

  const autoPause = () => {
    if (game?.phase === 'playing') {
      pauseRun();
      renderPlay();
    }
  };
  window.addEventListener('pagehide', autoPause, { signal: events.signal });
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) autoPause();
      else if (game?.phase === 'playing' && !play.hidden && !frame) {
        lastFrameAt = performance.now();
        frame = requestAnimationFrame(tick);
      }
    },
    { signal: events.signal },
  );

  let classPausedRun = false;
  window.addEventListener('class-pause',()=>{
    classPausedRun = game?.phase === 'playing';
    if (classPausedRun) pauseRun();
    stopLoop();
    void audio?.suspend().catch(()=>{});
  },{signal:events.signal});
  window.addEventListener('class-resume',()=>{
    if (classPausedRun) { resumeRun(); void audio?.resume().catch(()=>{}); }
    if (game?.phase === 'playing' && !play.hidden && !document.hidden && !frame) {
      lastFrameAt = performance.now();
      frame = requestAnimationFrame(tick);
    }
    classPausedRun=false;
  },{signal:events.signal});
  syncSetupControls();
  if (assigned) entry.applyInput(assigned.input);
  showSetup();

  return {
    node, capture,
    beforeLeave(leave: () => void) { if (game && !play.hidden) exit.ask(leave); else leave(); },
    dispose() {
      exit.dismiss();
      events.abort();
      stopLoop();
      closeAudio();
      clearUpgradePulses();
      queueObserver.disconnect();
      stand.dispose();
      setHomePlaying(false);
      split.dispose();
      entry.dispose();
      scene.dispose();
      resultDog.dispose();
    },
  };
}
