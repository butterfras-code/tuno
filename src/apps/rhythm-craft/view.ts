import { names as brandNames } from '../../shared/brand/names.ts';
import { activeRoom, namespace, type RhythmCraftResult, type View } from '../../shared/classroom/connection.ts';
import { buddyName, getBuddy, subscribeBuddy } from '../../shared/theme/buddy.ts';
import { getTheme, subscribeTheme } from '../../shared/theme/state.ts';
import { renderConstructionBuddy, type BuddyMood } from '../../official/apps/rhythm-craft/construction-buddy.ts';
import { craftPlaybackPlan, createCraftPlayer, playbackSeconds, TONE_SOUNDS } from './playback.ts';
import type { ToneSound } from '../../music/tone-sounds.ts';
import { add, compare, divide, fraction, toNumber } from '../../music/fraction.ts';
import type { Fraction } from '../../music/fraction.ts';
import { deriveScore } from '../../music/score.ts';
import type { WrittenType } from '../../music/written.ts';
import { button, el, field, select } from '../../shared/ui/components.ts';
import {
  BAR_GAP,
  BLUEPRINT_LEFT,
  MEASURE_SPAN,
  TOTAL_WIDTH,
  renderBlueprint,
  renderBlueprintKey,
  xForMeasureFraction,
} from './blueprint.ts';
import {
  STAFF_HEIGHT,
  noteheadX,
  eventSpanX,
  markGeometry,
  renderNotationStaff,
  tieGeometry,
  type MarkRect,
} from './staff.ts';
import {
  craftConfigForPreset,
  craftConfigLabel,
  effectiveConfigForBuildGoal,
  loadCraftConfig,
  loadCraftEntryState,
  markWalkthroughDismissed,
  sanitizeCraftConfig,
  sanitizeSoloCraftConfig,
  saveCraftConfig,
  saveCraftEntryState,
  type CraftEntryState,
} from './config.ts';
import {
  createCraftPresetDialog,
  createEntryConfigurator,
  createWalkthroughPanel,
} from './entry.ts';
import { generateCraftPuzzle } from './generator.ts';
import {
  createEmptyWorkspace,
  eventPieceKey,
  formatBeatPosition,
  placedEventDuration,
  remainingPieceCounts,
  snapPositionsForMeasure,
  totalRemainingPieces,
  type ArticulationMark,
  type CraftConfig,
  type CraftPuzzle,
  type DynamicMark,
  type MaterialCounts,
  type PieceKey,
  type WorkspaceState,
} from './model.ts';
import {
  addMaterials,
  materialCatalog,
  renderMaterialIcon,
  zeroMaterials,
} from './rewards.ts';
import {
  captureRhythmCraft,
  craftPuzzleTotal,
  hydrateCraftPuzzle,
  totalMaterialCount,
  type RhythmCraftActivity,
} from './sharing.ts';
import {
  canUpgradePath,
  craftPathIds,
  createProgressStore,
  getItemLevel,
  progressKey,
  upgradePath,
  type CraftPathId,
  type CraftProgress,
} from './crafting.ts';
import {
  createBuildGoalBar,
  createUpgradeModal,
  type WorkshopUpgradeNotice,
} from './workshop.ts';
import { pieceMetadata, renderPieceIcon } from './symbols.ts';
import { validatePuzzle, type ValidationResult } from './validator.ts';
import {
  adjacentTiePairs,
  attachArticulation,
  attachDotResolving,
  attachDynamic,
  attachTie,
  moveArticulation,
  moveDot,
  moveDynamic,
  moveOrSwapEvent,
  moveTie,
  placeOrReplaceEvent,
  removeArticulation,
  removeDot,
  removeDynamic,
  removeEvent,
  removeTie,
  type WorkspaceMutationResult,
} from './workspace-state.ts';

type EntryStep = 'setup' | 'workspace';

type DragSource =
  | { readonly kind: 'palette'; readonly key: PieceKey }
  | { readonly kind: 'placed-event'; readonly key: PieceKey; readonly eventId: string; readonly grabOffsetPx: number }
  | { readonly kind: 'placed-dot'; readonly key: 'mod:dot'; readonly eventId: string }
  | { readonly kind: 'placed-tie'; readonly key: 'mod:tie'; readonly tieId: string; readonly fromId: string; readonly toId: string }
  | { readonly kind: 'placed-dynamic'; readonly key: PieceKey; readonly eventId: string; readonly dynamic: DynamicMark }
  | { readonly kind: 'placed-articulation'; readonly key: PieceKey; readonly eventId: string; readonly articulation: ArticulationMark };

interface DragSession {
  readonly source: DragSource;
  readonly startX: number;
  readonly startY: number;
  active: boolean;
  ghost: HTMLElement | null;
}

interface ResolvedDrop {
  readonly result: WorkspaceMutationResult;
  readonly measure?: number;
  readonly start?: Fraction;
  readonly targetEventId?: string;
  readonly targetTieZone?: HTMLElement;
  readonly invalidFootprint?: {
    readonly measure: number;
    readonly start: Fraction;
    readonly duration: Fraction;
  };
}

export interface RhythmCraftClassroomOptions {
  readonly room: NonNullable<ReturnType<typeof activeRoom>>;
  readonly mode?: NonNullable<View['classMode']>;
  readonly onRoomEnded?: () => void;
}

interface CraftRoundDraft {
  readonly round: string;
  readonly workspace: WorkspaceState;
  readonly credited: MaterialCounts;
  readonly attempts: number;
  readonly buildGoal?: CraftPathId;
  readonly submittedDigest?: string;
  readonly pendingResult?: RhythmCraftResult;
}

const pct = (value: number) => `${(value / TOTAL_WIDTH) * 100}%`;

function workspaceDigest(ws: WorkspaceState): string {
  return JSON.stringify([ws.events, ws.ties]);
}

function sanitizeMaterials(raw: unknown): MaterialCounts {
  const base = zeroMaterials();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;
  return {
    structure: Number.isSafeInteger(obj.structure) && (obj.structure as number) >= 0 ? (obj.structure as number) : 0,
    detail: Number.isSafeInteger(obj.detail) && (obj.detail as number) >= 0 ? (obj.detail as number) : 0,
    connectors: Number.isSafeInteger(obj.connectors) && (obj.connectors as number) >= 0 ? (obj.connectors as number) : 0,
    decor: Number.isSafeInteger(obj.decor) && (obj.decor as number) >= 0 ? (obj.decor as number) : 0,
  };
}

function sanitizeWorkspace(raw: unknown): WorkspaceState {
  if (!raw || typeof raw !== 'object') return createEmptyWorkspace();
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.events) || !Array.isArray(obj.ties) || !Number.isSafeInteger(obj.nextId) || (obj.nextId as number) < 1) {
    return createEmptyWorkspace();
  }
  return {
    events: obj.events as WorkspaceState['events'],
    ties: obj.ties as WorkspaceState['ties'],
    nextId: obj.nextId as number,
  };
}

function readCraftDraft(key: string, roundId: string): CraftRoundDraft | null {
  try {
    const raw = JSON.parse(sessionStorage.getItem(key) ?? 'null') as Partial<CraftRoundDraft> | null;
    if (!raw || raw.round !== roundId) return null;
    const buildGoal = craftPathIds.includes(raw.buildGoal as CraftPathId) ? raw.buildGoal : undefined;
    return {
      round: roundId,
      workspace: sanitizeWorkspace(raw.workspace),
      credited: sanitizeMaterials(raw.credited),
      attempts: Number.isSafeInteger(raw.attempts) && (raw.attempts as number) >= 0 ? (raw.attempts as number) : 0,
      ...(buildGoal ? { buildGoal } : {}),
      ...(typeof raw.submittedDigest === 'string' ? { submittedDigest: raw.submittedDigest } : {}),
      ...(raw.pendingResult && typeof raw.pendingResult === 'object' ? { pendingResult: raw.pendingResult } : {}),
    };
  } catch {
    return null;
  }
}

export function createRhythmCraftView(classroom?: RhythmCraftClassroomOptions, draft?: RhythmCraftActivity) {
  const room = classroom?.room;
  const classRole = room?.role;
  const initialMode = classroom?.mode ?? room?.state?.classMode;
  const initialCraft = initialMode?.mode === 'rhythm-craft' ? initialMode.rhythmCraft : draft;
  const persistConfig = !draft && (!room || classRole === 'teacher');
  const hideRewards = classRole === 'teacher' || classRole === 'projector';
  const craftStorageKey = room ? namespace(room.code) + 'craft' : null;
  const roundId = room?.state?.round ?? '';
  let synchronizedRound = Boolean(
    room && (classRole === 'student' || classRole === 'projector') && initialMode?.collective && initialCraft?.puzzle,
  );
  let roomEnded = false;

  const isClassroomPresetLocked = () => Boolean(room && classRole === 'student' && initialCraft && !roomEnded);

  const prevScrollRestoration =
    typeof history !== 'undefined' && 'scrollRestoration' in history
      ? history.scrollRestoration
      : null;
  if (prevScrollRestoration !== null) {
    history.scrollRestoration = 'manual';
  }

  let entryState: CraftEntryState = loadCraftEntryState();
  const savedConfig = loadCraftConfig();
  let config: CraftConfig = initialCraft && classRole !== 'teacher'
    ? sanitizeCraftConfig(initialCraft.config)
    : classRole === 'teacher'
      ? savedConfig
      : !savedConfig.generation && !savedConfig.scope && entryState.presetId && entryState.presetId !== savedConfig.presetId
        ? craftConfigForPreset(entryState.presetId)
        : sanitizeSoloCraftConfig(savedConfig);

  const progressStore = createProgressStore();
  let progress = progressStore.read();

  const restoredDraft =
    synchronizedRound && classRole === 'student' && craftStorageKey
      ? readCraftDraft(craftStorageKey, roundId)
      : null;
  const serverResponse =
    synchronizedRound && classRole === 'student'
      ? (room?.state?.response as RhythmCraftResult | undefined)
      : undefined;

  let activeGoalPath: CraftPathId = restoredDraft?.buildGoal ?? entryState.buildGoal ?? 'house';
  let step: EntryStep =
    classRole === 'teacher' || classRole === 'projector'
      ? 'workspace'
      : classRole === 'student' && initialCraft
        ? restoredDraft?.buildGoal
          ? 'workspace'
          : 'setup'
        : 'setup';
  let hasEnteredWorkspace = step === 'workspace';
  let lastRenderedStep: EntryStep | null = null;
  let walkthroughOpen = false;
  let justBuilt: WorkshopUpgradeNotice | undefined;
  let pendingReveal: {
    pathId: CraftPathId;
    builtLevel: number;
    previousProgress: CraftProgress;
  } | null = null;

  function visibleProgress(): CraftProgress {
    return pendingReveal ? pendingReveal.previousProgress : progress;
  }

  function commitPendingReveal() {
    if (!pendingReveal) return;
    const { pathId, builtLevel } = pendingReveal;
    pendingReveal = null;
    justBuilt = { pathId, level: builtLevel };
    lastAward = null;
    const builtItem = getItemLevel(pathId, builtLevel);
    setStatus(`Built ${builtItem.name}! (Level ${builtItem.level} of 5)`, 'success');
    renderAll();
  }

  function getEffectiveConfig() {
    if (draft || hideRewards || synchronizedRound) {
      return { config, addedMaterials: [] as const, addedFeatures: [] as const };
    }
    return effectiveConfigForBuildGoal(config, progress, activeGoalPath);
  }

  let puzzle: CraftPuzzle =
    (draft || synchronizedRound) && initialCraft?.puzzle
      ? hydrateCraftPuzzle('rc-round-' + roundId, config, initialCraft.puzzle)
      : generateCraftPuzzle(getEffectiveConfig().config);
  let puzzleConfigDigest = JSON.stringify(puzzle.config);

  let workspace: WorkspaceState = restoredDraft ? restoredDraft.workspace : createEmptyWorkspace();
  const MAX_HISTORY = 50;
  let undoStack: WorkspaceState[] = [];
  let redoStack: WorkspaceState[] = [];
  let validation: ValidationResult | null =
    restoredDraft && restoredDraft.submittedDigest === workspaceDigest(workspace)
      ? validatePuzzle(puzzle, workspace, 'exact')
      : null;
  let selectedPiece: PieceKey | null = null;
  let credited = restoredDraft ? restoredDraft.credited : zeroMaterials();
  let lastAward: MaterialCounts | null = null;
  let attempts = Math.max(restoredDraft?.attempts ?? 0, serverResponse?.attempts ?? 0);
  let submittedDigest: string | undefined = restoredDraft?.submittedDigest;
  let pendingResult: RhythmCraftResult | undefined =
    restoredDraft?.pendingResult && (!serverResponse || serverResponse.attempts < restoredDraft.pendingResult.attempts)
      ? restoredDraft.pendingResult
      : undefined;
  let lastSentAttempt = 0;
  let lastSentAt = 0;
  let drag: DragSession | null = null;
  let suppressDragClick = false;

  let playing: 'blueprint' | 'response' | null = null;
  let playRafId = 0;
  let playStartedAt = 0;
  let playDurationSec = 0;
  let bpm = initialCraft && classRole !== 'teacher' ? initialCraft.bpm : 80;
  let sound: ToneSound = initialCraft && classRole !== 'teacher' ? initialCraft.sound : 'triangle';

  function updatePlayheadPosition(progressRatio: number | null) {
    if (progressRatio === null) {
      playheadLine.hidden = true;
      return;
    }
    const clamped = Math.max(0, Math.min(1, progressRatio));
    const svgX = clamped < 0.5
      ? BLUEPRINT_LEFT + clamped * 2 * MEASURE_SPAN
      : BLUEPRINT_LEFT + MEASURE_SPAN + BAR_GAP + (clamped - 0.5) * 2 * MEASURE_SPAN;
    playheadLine.hidden = false;
    playheadLine.style.left = pct(svgX);
  }

  const player = createCraftPlayer(() => {
    playing = null;
    cancelAnimationFrame(playRafId);
    updatePlayheadPosition(null);
    syncPlayback();
  });
  const blueprintPlay = button('▶', () => { void togglePlayback('blueprint'); });
  const responsePlay = button('▶', () => { void togglePlayback('response'); });
  for (const control of [blueprintPlay, responsePlay]) control.classList.add('rc-play');

  function syncPlayback() {
    for (const [target, control] of [['blueprint', blueprintPlay], ['response', responsePlay]] as const) {
      const active = playing === target;
      control.textContent = active ? '■' : '▶';
      control.setAttribute('aria-label', `${active ? 'Stop' : 'Play'} ${target}`);
      control.title = `${active ? 'Stop' : 'Play'} ${target}`;
      control.setAttribute('aria-pressed', String(active));
    }
    responsePlay.disabled = !workspace.events.some(event => event.kind === 'note');
  }

  async function togglePlayback(target: 'blueprint' | 'response') {
    if (playing === target) { player.stop(); return; }
    const plan = craftPlaybackPlan(puzzle, target === 'response' ? workspace : undefined);
    playDurationSec = playbackSeconds(plan.length, puzzle.meter, bpm);
    const pending = player.play(plan, puzzle.meter, bpm, sound);
    playing = target;
    syncPlayback();
    playStartedAt = performance.now();
    const reducedMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reducedMotion && playDurationSec > 0) {
      const tick = () => {
        if (!playing) return;
        const elapsed = (performance.now() - playStartedAt) / 1000;
        if (elapsed >= playDurationSec) {
          updatePlayheadPosition(null);
          return;
        }
        updatePlayheadPosition(elapsed / playDurationSec);
        playRafId = requestAnimationFrame(tick);
      };
      cancelAnimationFrame(playRafId);
      playRafId = requestAnimationFrame(tick);
    }
    try { await pending; } catch (error) { setStatus(error instanceof Error ? error.message : 'Unable to play audio.', 'error'); }
  }

  function stopWhenHidden() { if (document.hidden) player.stop(); }
  document.addEventListener('visibilitychange', stopWhenHidden);
  window.addEventListener('pagehide', player.stop);

  const node = el('section', 'rc-app');
  node.setAttribute('aria-label', brandNames.craft);

  // --- HUD: Expressive Construction Buddy + Contextual Guidance ---
  const hud = el('section', 'card rc-hud');
  const foremanWrap = el('div', 'rc-foreman');
  const buddyHost = el('div', 'rc-foreman-art');
  const foremanCopy = el('div', 'rc-foreman-copy');
  const foremanName = el('span', 'rc-foreman-name', `Foreman ${buddyName()}`);
  const foremanStatus = el('p', 'rc-foreman-speech');
  foremanStatus.setAttribute('role', 'status');
  const classReceipt = el('p', 'rc-class-receipt');
  classReceipt.setAttribute('role', 'status');
  classReceipt.hidden = true;
  foremanCopy.append(foremanName, foremanStatus, classReceipt);
  foremanWrap.append(buddyHost, foremanCopy);

  let lastBuddyRenderKey = '';
  function computeBuddyMood(): BuddyMood {
    if (justBuilt) return 'celebrate';
    if (!hideRewards && canUpgradePath(visibleProgress(), activeGoalPath)) return 'excited';
    if (validation?.ok) return 'happy';
    if (validation && !validation.ok) return 'encourage';
    if (playing !== null) return 'anticipate';
    if (selectedPiece !== null) return 'focused';
    return 'idle';
  }
  function renderBuddyArt(force = false) {
    const buddy = getBuddy();
    const theme = getTheme();
    const mood = computeBuddyMood();
    const key = `${buddy}:${activeGoalPath}:${theme}:${mood}`;
    foremanName.textContent = `Foreman ${buddyName()}`;
    if (!force && key === lastBuddyRenderKey) return;
    lastBuddyRenderKey = key;
    const present = buddyHost.firstElementChild;
    const foreman = renderConstructionBuddy(buddy, activeGoalPath, theme, mood, present);
    if (foreman !== present) buddyHost.replaceChildren(foreman);
  }
  const unsubscribeBuddy = subscribeBuddy(() => renderBuddyArt(true));
  const unsubscribeTheme = subscribeTheme(() => renderBuddyArt(true));

  const materialsGrid = el('div', 'rc-materials');
  materialsGrid.setAttribute('aria-label', 'Construction materials');
  const materialValueEls = new Map<keyof MaterialCounts, { count: HTMLElement; delta: HTMLElement }>();
  for (const meta of materialCatalog) {
    const item = el('div', 'rc-material-pill');
    item.dataset.material = meta.id;
    item.title = `${meta.label} (${meta.sourceLabel})`;
    const icon = renderMaterialIcon(meta.id);
    const label = el('span', 'rc-material-label', meta.label);
    const count = el('strong', 'rc-material-count', String(progress.materials[meta.id]));
    const delta = el('span', 'rc-material-delta');
    delta.hidden = true;
    item.append(icon, label, count, delta);
    materialsGrid.append(item);
    materialValueEls.set(meta.id, { count, delta });
  }
  hud.append(foremanWrap, materialsGrid);

  // --- Active Build Goal Bar (near Blueprint) ---
  const goalBar = createBuildGoalBar({
    onBuild: async (pathId, expectedLevel) => {
      const previousProgress = progress;
      let built = false;
      progress = await progressStore.update(previous => {
        const next = upgradePath(previous, pathId, expectedLevel);
        built = next !== previous;
        return next;
      });
      if (built) {
        const builtLevel = progress.levels[pathId];
        pendingReveal = { pathId, builtLevel, previousProgress };
        justBuilt = undefined;
        lastAward = null;
        upgradeModal.open({ pathId, builtLevel });
        return;
      }
      renderAll();
    },
    onChangeBuild: () => {
      player.stop();
      step = 'setup';
      renderAll();
      entryConfigurator.node.querySelector<HTMLButtonElement>(`.rc-build-card[data-path="${activeGoalPath}"]`)?.focus();
    },
  });

  // --- Stage: Aligned Target Blueprint + Student Notation Workspace ---
  const stage = el('section', 'card rc-stage');
  const stageHeader = el('div', 'rc-stage-header');
  const stageTitleWrap = el('div', 'rc-stage-title-wrap');
  const stageTitle = el('h2', 'rc-stage-title', 'Rhythm Blueprint & Workspace');
  const stageMeta = el('p', 'rc-stage-meta');
  stageTitleWrap.append(stageTitle, stageMeta);

  const stageTools = el('div', 'rc-stage-tools');
  const jumpM1 = button('M1', () => { boardScroll.scrollTo({ left: 0, behavior: 'smooth' }); });
  jumpM1.classList.add('rc-jump-btn');
  jumpM1.setAttribute('aria-label', 'Scroll to Measure 1');
  const jumpM2 = button('M2', () => {
    boardScroll.scrollTo({ left: Math.max(0, boardScroll.scrollWidth - boardScroll.clientWidth), behavior: 'smooth' });
  });
  jumpM2.classList.add('rc-jump-btn');
  jumpM2.setAttribute('aria-label', 'Scroll to Measure 2');

  const changeLevelBtn = button('Change level', () => {
    if (isClassroomPresetLocked()) return;
    player.stop();
    presetDialog.open(config);
  });
  changeLevelBtn.classList.add('rc-change-level-btn');

  const howToPlayBtn = button('How to play', () => {
    walkthroughOpen = !walkthroughOpen;
    renderAll();
    if (walkthroughOpen) {
      walkthroughPanel.startBtn.focus();
    }
  });
  howToPlayBtn.classList.add('rc-howto-btn');

  const keyTrigger = button('Blueprint Key', () => keyDialog.showModal());
  keyTrigger.classList.add('rc-key-trigger');
  stageTools.append(jumpM1, jumpM2, changeLevelBtn, howToPlayBtn, keyTrigger);
  stageHeader.append(stageTitleWrap, stageTools);

  // Listening controls near playback (Tempo + Playback tone)
  const toneSelect = select([...TONE_SOUNDS], value => { player.stop(); sound = value as ToneSound; });
  toneSelect.value = sound;
  const tempoInput = el('input', 'control');
  tempoInput.type = 'number';
  tempoInput.min = '40';
  tempoInput.max = '200';
  tempoInput.value = String(bpm);
  tempoInput.addEventListener('change', () => {
    player.stop();
    bpm = Math.min(200, Math.max(40, Number(tempoInput.value) || 80));
    tempoInput.value = String(bpm);
  });
  const listeningBar = el('div', 'rc-listening-bar');
  listeningBar.append(field('Tempo (BPM)', tempoInput), field('Playback tone', toneSelect));

  const boardScroll = el('div', 'rc-board-scroll');
  const board = el('div', 'rc-board');
  board.style.setProperty('--rc-gutter-w', pct(BLUEPRINT_LEFT));
  board.style.setProperty('--rc-measure-w', pct(MEASURE_SPAN));
  board.style.setProperty('--rc-gap-w', pct(BAR_GAP));

  const blueprintSection = el('section', 'rc-blueprint-section');
  blueprintSection.setAttribute('aria-label', 'Target rhythm blueprint');
  const blueprintPlayCol = el('div', 'rc-play-col');
  blueprintPlayCol.append(blueprintPlay, el('span', 'rc-play-caption', 'Target'));
  const blueprintHost = el('div', 'rc-blueprint-host');
  blueprintSection.append(blueprintPlayCol, blueprintHost);

  const rulerRow = el('div', 'rc-ruler-row');
  rulerRow.setAttribute('aria-hidden', 'true');
  const beatRuler = el('div', 'rc-beat-ruler');
  rulerRow.append(el('span', 'rc-ruler-spacer'), beatRuler);

  const workspaceSection = el('section', 'rc-workspace-section');
  workspaceSection.setAttribute('aria-label', 'Student notation workspace');
  const workspacePlayCol = el('div', 'rc-play-col');
  workspacePlayCol.append(responsePlay, el('span', 'rc-play-caption', 'Yours'));
  const workspaceTrack = el('div', 'rc-workspace-track');
  workspaceSection.append(workspacePlayCol, workspaceTrack);

  const playheadHost = el('div', 'rc-playhead-host');
  playheadHost.setAttribute('aria-hidden', 'true');
  const playheadLine = el('div', 'rc-playhead');
  playheadLine.hidden = true;
  playheadLine.append(el('span', 'rc-playhead-cap'));
  playheadHost.append(playheadLine);

  board.append(blueprintSection, rulerRow, workspaceSection, playheadHost);
  boardScroll.append(board);

  const blueprintValue = el('div', 'rc-blueprint-value');
  blueprintValue.title = 'Materials earned for completing this blueprint';
  const rewardValues = materialCatalog.map(meta => {
    const item = el('span', 'rc-blueprint-material');
    const count = el('strong');
    item.title = `${meta.label} (${meta.sourceLabel})`;
    item.append(renderMaterialIcon(meta.id), count);
    blueprintValue.append(item);
    return { id: meta.id, item, count };
  });

  const remainingStatus = el('p', 'rc-selection-banner rc-remaining-inline');
  remainingStatus.setAttribute('role', 'status');
  stageTitleWrap.append(remainingStatus, blueprintValue);

  // --- Workspace actions and notation palette ---
  const dock = el('section', 'card rc-dock');
  const dockTop = el('div', 'rc-dock-top');
  const selectionBanner = el('p', 'rc-selection-banner', '');
  selectionBanner.setAttribute('aria-live', 'polite');
  const cancelSelectBtn = button('Clear', () => {
    selectedPiece = null;
    renderAll();
  });
  cancelSelectBtn.classList.add('rc-cancel-select');
  cancelSelectBtn.hidden = true;
  const paletteHeading = el('h2', 'rc-stage-title', 'Notation Tools');
  dockTop.append(paletteHeading, cancelSelectBtn);

  const paletteHost = el('div', 'rc-palette');
  paletteHost.setAttribute('role', 'group');
  paletteHost.setAttribute('aria-label', 'Required notation pieces');

  const actionsBar = el('div', 'rc-actions');
  const submitBtn = button('Submit', handleSubmit, true);
  submitBtn.classList.add('rc-submit-btn');
  const undoBtn = button('Undo', handleUndo);
  undoBtn.classList.add('rc-undo-btn');
  undoBtn.title = 'Undo (Ctrl+Z)';
  undoBtn.setAttribute('aria-label', 'Undo');
  const resetBtn = button('Reset', handleReset);
  const newPuzzleBtn = button('Next puzzle', handleNewPuzzle);
  newPuzzleBtn.classList.add('rc-next-btn');
  actionsBar.append(undoBtn, resetBtn, newPuzzleBtn, submitBtn);
  const workspaceFooter = el('div', 'rc-workspace-footer');
  workspaceFooter.append(listeningBar, actionsBar);

  stage.append(stageHeader, boardScroll, workspaceFooter);
  dock.append(dockTop, paletteHost, selectionBanner);

  // --- Blueprint Key Modal Dialog ---
  const keyDialog = el('dialog', 'rc-key-dialog');
  keyDialog.setAttribute('aria-labelledby', 'rc-key-dialog-title');
  const keyHeader = el('div', 'rc-key-dialog-header');
  const keyTitle = el('h2', '', 'Blueprint Key');
  keyTitle.id = 'rc-key-dialog-title';
  const closeKeyBtn = button('Close', () => keyDialog.close());
  keyHeader.append(keyTitle, closeKeyBtn);
  const keyBody = el('div', 'rc-key-dialog-body');
  keyBody.append(renderBlueprintKey());
  keyDialog.append(keyHeader, keyBody);
  keyDialog.addEventListener('click', e => {
    if (e.target === keyDialog) keyDialog.close();
  });
  keyDialog.addEventListener('close', () => {
    if (node.isConnected) keyTrigger.focus();
  });

  // --- Single-Screen Configurator, Preset Dialog & Walkthrough Panel ---
  const dismissWalkthrough = () => {
    walkthroughOpen = false;
    entryState = markWalkthroughDismissed();
    renderAll();
    blueprintPlay.focus();
  };

  const walkthroughPanel = createWalkthroughPanel({
    onStart: dismissWalkthrough,
    onSkip: dismissWalkthrough,
  });

  function commitSetupAndEnter(withTutorial: boolean) {
    player.stop();
    if (!room) {
      entryState = {
        ...entryState,
        presetId: config.presetId,
        buildGoal: activeGoalPath,
        walkthroughDismissed: entryState.walkthroughDismissed || !withTutorial,
      };
      saveCraftEntryState(entryState);
      saveCraftConfig(config);
    }
    saveRoundDraft();
    const effective = getEffectiveConfig().config;
    if (!synchronizedRound && JSON.stringify(effective) !== puzzleConfigDigest) {
      regeneratePuzzle();
    }
    hasEnteredWorkspace = true;
    step = 'workspace';
    walkthroughOpen = !hideRewards && withTutorial;
    renderAll();
    if (walkthroughOpen) walkthroughPanel.startBtn.focus();
    else blueprintPlay.focus();
  }

  const presetDialog = createCraftPresetDialog({
    onApply: nextConfig => {
      player.stop();
      config = nextConfig;
      if (persistConfig) {
        saveCraftConfig(config);
        if (!room) {
          entryState = { ...entryState, presetId: config.presetId };
          saveCraftEntryState(entryState);
        }
      }
      if (step === 'workspace' && !synchronizedRound) {
        const effective = getEffectiveConfig().config;
        if (JSON.stringify(effective) !== puzzleConfigDigest) {
          regeneratePuzzle();
        }
      }
      renderAll();
      if (step === 'setup') {
        entryConfigurator.node.querySelector<HTMLElement>('.rc-level-preview-card')?.focus();
      } else {
        blueprintPlay.focus();
      }
    },
  });

  const entryConfigurator = createEntryConfigurator({
    onSelectBuild: pathId => {
      if (activeGoalPath === pathId) return;
      activeGoalPath = pathId;
      justBuilt = undefined;
      if (!room) {
        entryState = { ...entryState, presetId: config.presetId, buildGoal: pathId };
        saveCraftEntryState(entryState);
      }
      renderAll();
      entryConfigurator.node.querySelector<HTMLButtonElement>(`.rc-build-card[data-path="${pathId}"]`)?.focus();
    },
    onOpenLevelChooser: () => {
      if (isClassroomPresetLocked()) return;
      player.stop();
      presetDialog.open(config);
    },
    onStartBuilding: () => {
      commitSetupAndEnter(false);
    },
    onStartTutorial: () => {
      commitSetupAndEnter(true);
    },
    onBackToPuzzle: () => {
      step = 'workspace';
      renderAll();
      blueprintPlay.focus();
    },
  });

  const upgradeModal = createUpgradeModal({
    onReveal: commitPendingReveal,
    onClose: commitPendingReveal,
    onSwitchBuild: () => {
      commitPendingReveal();
      player.stop();
      step = 'setup';
      renderAll();
      entryConfigurator.node.querySelector<HTMLButtonElement>(`.rc-build-card[data-path="${activeGoalPath}"]`)?.focus();
    },
  });

  const leftRail = el('div', 'rc-c2-left');
  const leftTop = el('div', 'rc-top-band');
  leftTop.append(hud, goalBar.node);
  leftRail.append(leftTop, dock);

  const workspaceMain = el('div', 'rc-workspace-main');
  workspaceMain.append(leftRail, stage);

  const workspaceShell = el('div', 'rc-workspace-shell');
  workspaceShell.append(workspaceMain, walkthroughPanel.node);

  if (hideRewards) {
    materialsGrid.hidden = true;
    blueprintValue.hidden = true;
    goalBar.node.hidden = true;
    howToPlayBtn.hidden = true;
    walkthroughPanel.node.hidden = true;
  }

  node.append(entryConfigurator.node, workspaceShell, keyDialog, presetDialog.dialog, upgradeModal.dialog);

  function saveRoundDraft() {
    if (!synchronizedRound || classRole !== 'student' || !craftStorageKey) return;
    try {
      const draft: CraftRoundDraft = {
        round: roundId,
        workspace,
        credited,
        attempts,
        buildGoal: activeGoalPath,
        ...(submittedDigest !== undefined ? { submittedDigest } : {}),
        ...(pendingResult ? { pendingResult } : {}),
      };
      sessionStorage.setItem(craftStorageKey, JSON.stringify(draft));
    } catch { /* Solo / memory fallback when storage is unavailable. */ }
  }

  function clearRoundDraft() {
    if (!craftStorageKey) return;
    try { sessionStorage.removeItem(craftStorageKey); } catch { /* Ignore storage errors. */ }
  }

  function computeActiveMs(): number {
    const state = room?.state;
    const cm = state?.classMode;
    if (!room || !cm) return 0;
    const raw = cm.activeMs + (cm.paused ? 0 : Math.max(0, Date.now() - room.receivedAt));
    return Math.min(8 * 3600_000, Math.max(0, Math.round(raw)));
  }

  function syncClassReceipt() {
    if (!synchronizedRound || classRole !== 'student' || roomEnded) {
      classReceipt.hidden = true;
      classReceipt.textContent = '';
      return;
    }
    classReceipt.hidden = false;
    const state = room?.state;
    const serverRes = state?.response as RhythmCraftResult | undefined;
    if (pendingResult) {
      if (!room?.connected) {
        classReceipt.textContent = 'Draft saved locally. Reconnecting to submit score…';
      } else if (state?.classMode?.paused) {
        classReceipt.textContent = 'Paused for Eyes up. Your score will submit when class resumes.';
      } else {
        classReceipt.textContent = 'Submitting score…';
      }
      return;
    }
    if (serverRes && typeof serverRes === 'object') {
      const pctScore = serverRes.total > 0 ? Math.round((serverRes.correct / serverRes.total) * 100) : 0;
      classReceipt.textContent = serverRes.solved
        ? `Score submitted · 100% (${serverRes.correct}/${serverRes.total})`
        : `Score submitted · ${pctScore}% (${serverRes.correct}/${serverRes.total}) — keep refining or wait for the next round.`;
      return;
    }
    classReceipt.textContent = 'Round open · Build the rhythm and press Submit to send your score.';
  }

  function flushPendingResult() {
    if (!synchronizedRound || classRole !== 'student' || !room || !pendingResult || roomEnded) return;
    const state = room.state;
    if (!room.connected || !state || state.round !== roundId || state.classMode?.paused) return;
    if (lastSentAttempt === pendingResult.attempts && Date.now() - lastSentAt < 1500) return;
    if (room.send('craftResult', { round: roundId, result: pendingResult })) {
      lastSentAttempt = pendingResult.attempts;
      lastSentAt = Date.now();
    }
  }

  function syncClassControls() {
    const locked = synchronizedRound && !roomEnded;
    const presetLocked = isClassroomPresetLocked();
    newPuzzleBtn.hidden = locked;
    changeLevelBtn.hidden = presetLocked || classRole === 'projector';
    if (classRole === 'projector') {
      listeningBar.hidden = locked;
      workspaceSection.hidden = locked;
      paletteHost.inert = locked;
    }
    syncClassReceipt();
  }

  function syncProgress(event: StorageEvent) {
    if (hideRewards || (event.key !== progressKey && event.key !== null)) return;
    progress = progressStore.read();
    lastAward = null;
    justBuilt = undefined;
    renderAll();
  }
  window.addEventListener('storage', syncProgress);

  function setStatus(message: string, tone: 'neutral' | 'error' | 'success' = 'neutral') {
    foremanStatus.textContent = message;
    hud.dataset.tone = tone;
  }

  function clearHistory() {
    undoStack = [];
    redoStack = [];
  }

  function pushHistory(previous: WorkspaceState) {
    undoStack = [...undoStack.slice(-(MAX_HISTORY - 1)), previous];
    redoStack = [];
  }

  function applyHistorySnapshot(next: WorkspaceState, statusText: string) {
    player.stop();
    workspace = next;
    validation = null;
    lastAward = null;
    justBuilt = undefined;
    if (selectedPiece) {
      const rem = remainingPieceCounts(puzzle, workspace)[selectedPiece] ?? 0;
      if (rem <= 0) selectedPiece = null;
    }
    saveRoundDraft();
    setStatus(statusText);
    renderAll();
  }

  function handleUndo() {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1]!;
    undoStack = undoStack.slice(0, -1);
    redoStack = [...redoStack.slice(-(MAX_HISTORY - 1)), workspace];
    applyHistorySnapshot(previous, 'Undid last change.');
  }

  function handleRedo() {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1]!;
    redoStack = redoStack.slice(0, -1);
    undoStack = [...undoStack.slice(-(MAX_HISTORY - 1)), workspace];
    applyHistorySnapshot(next, 'Redid change.');
  }

  function regeneratePuzzle() {
    player.stop();
    const effective = getEffectiveConfig().config;
    puzzle = generateCraftPuzzle(effective);
    puzzleConfigDigest = JSON.stringify(puzzle.config);
    workspace = createEmptyWorkspace();
    clearHistory();
    validation = null;
    selectedPiece = null;
    credited = zeroMaterials();
    lastAward = null;
    justBuilt = undefined;
    setStatus('Match the blueprint. Submit anytime to earn materials for correct pieces.');
  }

  function handleNewPuzzle() {
    if (synchronizedRound) return;
    regeneratePuzzle();
    renderAll();
  }

  function handleReset() {
    player.stop();
    if (workspace.events.length === 0 && workspace.ties.length === 0) return;
    pushHistory(workspace);
    workspace = createEmptyWorkspace();
    validation = null;
    selectedPiece = null;
    lastAward = null;
    justBuilt = undefined;
    saveRoundDraft();
    setStatus('Workspace cleared — all pieces returned to the palette.');
    renderAll();
  }

  function handleSubmit() {
    const result = validatePuzzle(puzzle, workspace, 'exact');
    validation = result;
    selectedPiece = null;
    justBuilt = undefined;

    if (hideRewards) {
      lastAward = null;
      setStatus(result.summary, result.ok ? 'success' : 'error');
      renderAll();
      return;
    }

    const gained = { ...zeroMaterials() };
    const gains: string[] = [];
    for (const { id, label } of materialCatalog) {
      gained[id] = Math.max(0, result.earned[id] - credited[id]);
      if (gained[id]) gains.push(`+${gained[id]} ${label}`);
    }
    lastAward = gained;
    if (gains.length) {
      credited = addMaterials(credited, gained);
      void progressStore.update(previous => ({
        ...previous, materials: addMaterials(previous.materials, gained),
      })).then(updated => {
        progress = updated;
        renderMaterials();
        goalBar.update({
          progress: visibleProgress(),
          pathId: activeGoalPath,
          config,
          synchronizedRound,
          lastAward,
          justBuilt,
        });
      });
    }
    if (synchronizedRound && classRole === 'student' && !roomEnded) {
      const digest = workspaceDigest(workspace);
      if (attempts === 0 || digest !== submittedDigest) {
        attempts += 1;
        submittedDigest = digest;
        const total = craftPuzzleTotal(puzzle);
        const correct = Math.min(total, totalMaterialCount(result.earned));
        pendingResult = {
          correct,
          total,
          solved: result.ok,
          attempts,
          activeMs: computeActiveMs(),
        };
      }
      saveRoundDraft();
      flushPendingResult();
      syncClassReceipt();
    }
    const feedback = gains.length ? gains.join(', ') + '. ' : '';
    setStatus(feedback + result.summary, result.ok ? 'success' : gains.length ? 'neutral' : 'error');
    renderAll();
  }

  function applyMutation(result: WorkspaceMutationResult, successNote?: string) {
    if (!result.ok) {
      setStatus(result.reason, 'error');
      return false;
    }
    if (result.changed === false) {
      return false;
    }
    player.stop();
    pushHistory(workspace);
    workspace = result.state;
    validation = null;
    lastAward = null;
    justBuilt = undefined;
    saveRoundDraft();
    const message =
      result.summary ??
      successNote ??
      `Placed! ${totalRemainingPieces(puzzle, workspace)} pieces remaining.`;
    setStatus(message);

    if (selectedPiece) {
      const rem = remainingPieceCounts(puzzle, workspace)[selectedPiece] ?? 0;
      if (rem <= 0) selectedPiece = null;
    }
    renderAll();
    return true;
  }

  function applyPieceToSlot(key: PieceKey, measure: number, start: Fraction) {
    if (!key.startsWith('note:') && !key.startsWith('rest:')) return false;
    const [kind, type] = key.split(':') as ['note' | 'rest', WrittenType];
    return applyMutation(placeOrReplaceEvent(workspace, puzzle, kind, type, measure, start));
  }

  function applyPieceToEvent(key: PieceKey, eventId: string) {
    if (key === 'mod:dot') return applyMutation(attachDotResolving(workspace, puzzle, eventId));
    if (key.startsWith('art:')) {
      return applyMutation(
        attachArticulation(workspace, puzzle, eventId, key.slice(4) as ArticulationMark),
      );
    }
    if (key.startsWith('dyn:')) {
      return applyMutation(
        attachDynamic(workspace, puzzle, eventId, key.slice(4) as DynamicMark),
      );
    }
    return false;
  }

  function computeDemoTarget() {
    if (!walkthroughOpen || hideRewards || step !== 'workspace') return null;
    const derived = deriveScore(puzzle.score);
    const openSymbol = derived.symbols.find(sym => {
      const symEnd = add(sym.localStart, sym.duration);
      return !workspace.events.some(
        ev =>
          ev.measure === sym.measure &&
          compare(ev.start, symEnd) < 0 &&
          compare(sym.localStart, add(ev.start, placedEventDuration(ev))) < 0,
      );
    }) ?? derived.symbols[0];
    if (!openSymbol) return null;
    return {
      symbol: openSymbol,
      key: eventPieceKey(openSymbol.source.kind, openSymbol.source.type),
    };
  }

  function renderMaterials() {
    const shown = visibleProgress();
    for (const meta of materialCatalog) {
      const entry = materialValueEls.get(meta.id)!;
      entry.count.textContent = String(shown.materials[meta.id]);
      const gained = lastAward ? lastAward[meta.id] : 0;
      entry.delta.hidden = !gained;
      if (gained) entry.delta.textContent = `+${gained}`;
    }
  }

  function renderBlueprintArea() {
    const presetName = craftConfigLabel(config);
    stageMeta.textContent = `${puzzle.meter} · ${presetName}`;
    for (const { id, item, count } of rewardValues) {
      const val = puzzle.reward[id];
      item.hidden = val <= 0;
      count.textContent = `+${val}`;
    }
    blueprintHost.replaceChildren(renderBlueprint(puzzle, validation));

    // Shared Beat Ruler aligned to blueprint & notation coordinates
    beatRuler.replaceChildren();
    const gutter = el('span', 'rc-ruler-gutter', 'BEAT');
    gutter.style.width = pct(BLUEPRINT_LEFT);
    beatRuler.append(gutter);
    const beatsPerBar = puzzle.meter === '6/8' ? 6 : Number(puzzle.meter.split('/')[0]);
    for (let m = 0; m < 2; m++) {
      const barLen = fraction(puzzle.score.measures[m]!.meter[0], puzzle.score.measures[m]!.meter[1]);
      const step = puzzle.meter === '6/8' ? fraction(1, 8) : fraction(1, 4);
      for (let b = 0; b < beatsPerBar; b++) {
        const pos = fraction(b * step[0], step[1]);
        const tick = el('span', 'rc-ruler-tick', String(b + 1));
        tick.style.left = pct(xForMeasureFraction(m, pos, barLen));
        if (b === 0) tick.classList.add('is-downbeat');
        beatRuler.append(tick);
      }
    }
    const barSplit = el('span', 'rc-ruler-barline');
    barSplit.style.left = pct(BLUEPRINT_LEFT + MEASURE_SPAN + BAR_GAP / 2);
    beatRuler.append(barSplit);
  }

  function renderWorkspaceArea(demo: ReturnType<typeof computeDemoTarget>) {
    workspaceTrack.replaceChildren();
    workspaceTrack.dataset.selectedCategory = selectedPiece ? pieceMetadata(selectedPiece).category : '';
    workspaceTrack.dataset.selectedPiece = selectedPiece ?? '';

    workspaceTrack.append(renderNotationStaff(puzzle, workspace));
    const overlay = el('div', 'rc-ws-overlay');

    for (let m = 0; m < 2; m++) {
      const bar = puzzle.score.measures[m]!;
      const barLen = fraction(bar.meter[0], bar.meter[1]);
      const mBox = el('div', 'rc-ws-measure');
      mBox.dataset.measure = String(m);
      mBox.style.left = pct(BLUEPRINT_LEFT + m * (MEASURE_SPAN + BAR_GAP));
      mBox.style.width = pct(MEASURE_SPAN);

      // Mismatch highlight overlays for this measure
      if (validation && !validation.ok) {
        for (const mis of validation.mismatches.filter(item => item.measure === m)) {
          const highlight = el('div', 'rc-ws-mismatch');
          highlight.dataset.mismatch = 'true';
          highlight.dataset.mismatchKind = mis.kind;
          const leftFrac = toNumber(divide(mis.start, barLen));
          const spanFrac = toNumber(divide(add(mis.end, [-mis.start[0], mis.start[1]]), barLen));
          highlight.style.left = `${leftFrac * 100}%`;
          highlight.style.width = `${spanFrac * 100}%`;
          highlight.title = mis.message;
          mBox.append(highlight);
        }
      }

      // Snap drop slots
      const positions = snapPositionsForMeasure(puzzle.meter, puzzle.snapStep);
      const stepRatio = toNumber(divide(puzzle.snapStep, barLen));
      for (const pos of positions) {
        const covered = workspace.events.some(
          e =>
            e.measure === m &&
            compare(e.start, pos) <= 0 &&
            compare(pos, add(e.start, placedEventDuration(e))) < 0,
        );
        const slot = el('button', 'rc-slot');
        slot.type = 'button';
        slot.dataset.dropSlot = 'true';
        slot.dataset.measure = String(m);
        slot.dataset.startNum = String(pos[0]);
        slot.dataset.startDen = String(pos[1]);
        slot.style.left = `${toNumber(divide(pos, barLen)) * 100}%`;
        slot.style.width = `${stepRatio * 100}%`;
        const isBeat = puzzle.meter === '6/8'
          ? divide(pos, fraction(1, 8))[1] === 1
          : divide(pos, fraction(1, 4))[1] === 1;
        if (isBeat) slot.classList.add('is-beat');
        if (covered) {
          slot.classList.add('is-covered');
          slot.tabIndex = -1;
          slot.setAttribute('aria-hidden', 'true');
        } else {
          const posLabel = formatBeatPosition(m, pos, puzzle.meter);
          slot.setAttribute('aria-label', `${posLabel} empty slot`);
          slot.addEventListener('click', () => {
            if (suppressDragClick) return;
            if (!selectedPiece) {
              setStatus(`Choose a note or rest from the palette to place at ${posLabel}.`);
              return;
            }
            if (selectedPiece.startsWith('note:') || selectedPiece.startsWith('rest:')) {
              applyPieceToSlot(selectedPiece, m, pos);
            } else {
              setStatus(pieceMetadata(selectedPiece).hint, 'error');
            }
          });
        }
        mBox.append(slot);
      }

      // Non-destructive walkthrough demo ghost (kept completely outside workspace.events)
      if (demo && demo.symbol.measure === m) {
        const sym = demo.symbol;
        const symEnd = add(sym.localStart, sym.duration);
        const slotFree = !workspace.events.some(
          ev =>
            ev.measure === m &&
            compare(ev.start, symEnd) < 0 &&
            compare(sym.localStart, add(ev.start, placedEventDuration(ev))) < 0,
        );
        if (slotFree) {
          const demoGhost = el('div', 'rc-demo-ghost');
          demoGhost.setAttribute('aria-hidden', 'true');
          demoGhost.dataset.demoKey = demo.key;
          demoGhost.style.left = `${toNumber(divide(sym.localStart, barLen)) * 100}%`;
          demoGhost.style.width = `${toNumber(divide(sym.duration, barLen)) * 100}%`;
          const badge = el('span', 'rc-demo-tag', 'Example');
          demoGhost.append(renderPieceIcon(demo.key), badge);
          mBox.append(demoGhost);
        }
      }

      // Placed events in this measure
      const placed = workspace.events
        .filter(e => e.measure === m)
        .sort((a, b) => compare(a.start, b.start));

      for (const ev of placed) {
        const evDur = placedEventDuration(ev);
        const leftPct = toNumber(divide(ev.start, barLen)) * 100;
        const widthPct = toNumber(divide(evDur, barLen)) * 100;
        const posLabel = formatBeatPosition(m, ev.start, puzzle.meter);

        const card = el('div', 'rc-placed');
        card.dataset.placedEventId = ev.id;
        card.dataset.kind = ev.kind;
        card.dataset.dropEvent = ev.id;
        card.style.left = `${leftPct}%`;
        card.style.width = `${widthPct}%`;

        const bodyBtn = el('button', 'rc-placed-body');
        bodyBtn.type = 'button';
        if (selectedPiece === 'mod:tie') bodyBtn.tabIndex = -1;
        bodyBtn.dataset.placedDrag = ev.id;
        bodyBtn.setAttribute(
          'aria-label',
          `${ev.dots ? 'Dotted ' : ''}${ev.type} ${ev.kind} at ${posLabel}${ev.dynamic ? `, ${ev.dynamic}` : ''}${ev.articulation ? `, ${ev.articulation}` : ''} — activate to remove or apply selected piece`,
        );

        bodyBtn.addEventListener('click', () => {
          if (suppressDragClick) return;
          if (selectedPiece) {
            if (selectedPiece.startsWith('note:') || selectedPiece.startsWith('rest:')) {
              applyPieceToSlot(selectedPiece, ev.measure, ev.start);
              return;
            }
            if (selectedPiece === 'mod:dot') {
              if (ev.dots === 1) {
                applyMutation(removeDot(workspace, puzzle, ev.id), 'Dot returned to palette.');
              } else {
                applyPieceToEvent(selectedPiece, ev.id);
              }
              return;
            }
            if (selectedPiece.startsWith('art:')) {
              const art = selectedPiece.slice(4) as ArticulationMark;
              if (ev.articulation === art) {
                applyMutation(removeArticulation(workspace, ev.id), 'Articulation returned to palette.');
              } else {
                applyPieceToEvent(selectedPiece, ev.id);
              }
              return;
            }
            if (selectedPiece.startsWith('dyn:')) {
              const dyn = selectedPiece.slice(4) as DynamicMark;
              if (ev.dynamic === dyn) {
                applyMutation(removeDynamic(workspace, ev.id), 'Dynamic returned to palette.');
              } else {
                applyPieceToEvent(selectedPiece, ev.id);
              }
              return;
            }
            if (selectedPiece === 'mod:tie') {
              setStatus('Choose two adjacent notes to tie.', 'error');
              return;
            }
          }
          applyMutation(removeEvent(workspace, ev.id), 'Piece returned to palette.');
        });

        bodyBtn.addEventListener('keydown', e => {
          if (e.key === 'Backspace' || e.key === 'Delete') {
            e.preventDefault();
            applyMutation(removeEvent(workspace, ev.id), 'Piece returned to palette.');
          }
        });

        card.append(bodyBtn);

        const { rawX, rawW } = eventSpanX(puzzle, ev);
        const marks = markGeometry(puzzle, workspace, ev);
        const appendMarkHit = (
          className: string,
          rect: MarkRect,
          label: string,
          titleText: string,
          markKind: 'dot' | 'articulation' | 'dynamic',
          markValue: string | undefined,
          onRemove: () => void,
        ) => {
          const hit = el('button', `rc-mark-hit ${className}`);
          hit.type = 'button';
          hit.style.left = `${((rect.x - rawX) / rawW) * 100}%`;
          hit.style.top = `${(rect.y / STAFF_HEIGHT) * 100}%`;
          hit.style.width = `${(rect.w / rawW) * 100}%`;
          hit.style.height = `${(rect.h / STAFF_HEIGHT) * 100}%`;
          hit.dataset.placedMarkDrag = markKind;
          hit.dataset.eventId = ev.id;
          hit.dataset.markKind = markKind;
          if (markValue) hit.dataset.markValue = markValue;
          hit.setAttribute('aria-label', label);
          hit.title = titleText;
          hit.addEventListener('click', e => {
            e.stopPropagation();
            if (suppressDragClick) return;
            onRemove();
          });
          card.append(hit);
        };

        if (marks.dot) {
          appendMarkHit(
            'rc-chip-dot',
            marks.dot,
            `Remove dot from ${posLabel}`,
            'Drag to move dot, click to remove',
            'dot',
            undefined,
            () => {
              applyMutation(removeDot(workspace, puzzle, ev.id), 'Dot returned to palette.');
            },
          );
        }

        if (marks.articulation && ev.articulation) {
          const artKind = ev.articulation;
          appendMarkHit(
            'rc-chip-art',
            marks.articulation,
            `Remove ${artKind} from ${posLabel}`,
            `Drag to move ${artKind}, click to remove`,
            'articulation',
            artKind,
            () => {
              applyMutation(removeArticulation(workspace, ev.id), 'Articulation returned to palette.');
            },
          );
        }

        if (marks.dynamic && ev.dynamic) {
          const dynMark = ev.dynamic;
          appendMarkHit(
            'rc-chip-dyn',
            marks.dynamic,
            `Remove dynamic ${dynMark} from ${posLabel}`,
            `Drag to move ${dynMark}, click to remove`,
            'dynamic',
            dynMark,
            () => {
              applyMutation(removeDynamic(workspace, ev.id), 'Dynamic returned to palette.');
            },
          );
        }

        mBox.append(card);
      }

      overlay.append(mBox);
    }

    const pairs = adjacentTiePairs(workspace, puzzle);
    const hasPrevPair = new Set(pairs.map(pair => pair.to.id));
    const hasNextPair = new Set(pairs.map(pair => pair.from.id));
    for (const pair of pairs) {
      if (pair.alreadyTied && pair.existingTieId) {
        const tg = tieGeometry(puzzle, pair.from, pair.to);
        const tieBtn = el('button', 'rc-mark-hit rc-chip-tie');
        tieBtn.type = 'button';
        tieBtn.style.left = pct(tg.midX);
        tieBtn.style.top = `${(tg.bellyY / STAFF_HEIGHT) * 100}%`;
        tieBtn.style.width = pct(tg.hitW);
        tieBtn.style.height = `${(tg.hitH / STAFF_HEIGHT) * 100}%`;
        tieBtn.dataset.placedMarkDrag = 'tie';
        tieBtn.dataset.tieId = pair.existingTieId;
        tieBtn.dataset.fromId = pair.from.id;
        tieBtn.dataset.toId = pair.to.id;
        tieBtn.setAttribute(
          'aria-label',
          `Remove tie from ${formatBeatPosition(pair.from.measure, pair.from.start, puzzle.meter)}`,
        );
        tieBtn.title = 'Drag to move tie, click to remove';
        const tieId = pair.existingTieId;
        tieBtn.addEventListener('click', () => {
          if (suppressDragClick) return;
          applyMutation(removeTie(workspace, tieId), 'Tie returned to palette.');
        });
        overlay.append(tieBtn);
      } else {
        const from = eventSpanX(puzzle, pair.from);
        const to = eventSpanX(puzzle, pair.to);
        const left = hasPrevPair.has(pair.from.id) ? noteheadX(puzzle, pair.from) : from.rawX;
        const right = hasNextPair.has(pair.to.id) ? noteheadX(puzzle, pair.to) : to.rawX + to.rawW;
        const tieZone = el('button', 'rc-tie-zone');
        tieZone.type = 'button';
        tieZone.dataset.dropTie = `${pair.from.id}:${pair.to.id}`;
        tieZone.dataset.fromId = pair.from.id;
        tieZone.dataset.toId = pair.to.id;
        tieZone.style.left = pct(left);
        tieZone.style.width = pct(right - left);
        tieZone.addEventListener('pointerenter', () => {
          if (!drag?.active) showDropHover(tieZone);
        });
        tieZone.addEventListener('pointerleave', () => {
          if (!drag?.active) clearDropHover();
        });
        tieZone.addEventListener('focus', () => {
          if (!drag?.active) showDropHover(tieZone);
        });
        tieZone.addEventListener('blur', () => {
          if (!drag?.active) clearDropHover();
        });
        tieZone.setAttribute(
          'aria-label',
          `Tie ${formatBeatPosition(pair.from.measure, pair.from.start, puzzle.meter)} to ${formatBeatPosition(pair.to.measure, pair.to.start, puzzle.meter)}`,
        );
        tieZone.addEventListener('click', () => {
          if (suppressDragClick) return;
          applyMutation(attachTie(workspace, puzzle, pair.from.id, pair.to.id), 'Notes tied!');
        });
        overlay.append(tieZone);
      }
    }

    workspaceTrack.append(overlay);
  }

  function positionOpenHelp() {
    const popup = paletteHost.querySelector<HTMLElement>('.rc-piece-definition:popover-open');
    if (!popup) return;
    const anchor = popup.previousElementSibling!.getBoundingClientRect();
    if (anchor.bottom <= 0 || anchor.top >= innerHeight) {
      popup.hidePopover();
      return;
    }
    const margin = 8;
    const below = anchor.bottom + 4;
    const above = anchor.top - 4 - popup.offsetHeight;
    popup.style.left = `${Math.max(margin, Math.min(anchor.right - popup.offsetWidth, document.documentElement.clientWidth - popup.offsetWidth - margin))}px`;
    const top = below + popup.offsetHeight <= innerHeight - margin ? below : above;
    popup.style.top = `${Math.max(margin, Math.min(top, innerHeight - popup.offsetHeight - margin))}px`;
  }

  function renderPaletteArea(demo: ReturnType<typeof computeDemoTarget>) {
    const remaining = remainingPieceCounts(puzzle, workspace);
    const totalLeft = totalRemainingPieces(puzzle, workspace);

    remainingStatus.textContent = totalLeft > 0
      ? `${totalLeft} ${totalLeft === 1 ? 'piece' : 'pieces'} remaining`
      : validation?.ok ? 'Puzzle solved!' : 'All pieces placed — ready to submit.';
    selectionBanner.hidden = !selectedPiece;
    cancelSelectBtn.hidden = !selectedPiece;
    if (selectedPiece) {
      const meta = pieceMetadata(selectedPiece);
      selectionBanner.textContent = `Selected: ${meta.label} — ${meta.hint}`;
    }

    paletteHost.replaceChildren();
    for (const spec of puzzle.pieces) {
      const left = Math.max(0, remaining[spec.key] ?? 0);
      const meta = pieceMetadata(spec.key);
      const card = el('div', 'rc-piece-card');
      const btn = el('button', 'rc-piece');
      btn.type = 'button';
      btn.dataset.pieceKey = spec.key;
      btn.dataset.category = spec.category;
      btn.disabled = left === 0;
      if (demo && demo.key === spec.key) {
        btn.classList.add('is-walkthrough-demo-source');
      }
      btn.setAttribute('aria-pressed', String(selectedPiece === spec.key));
      btn.setAttribute('aria-label', `${meta.label}, ${left} of ${spec.count} remaining`);
      btn.title = `${meta.label} — ${meta.hint}`;

      const iconWrap = el('span', 'rc-piece-icon');
      iconWrap.append(renderPieceIcon(spec.key));
      const labelEl = el('span', 'rc-piece-label', meta.label);
      const row = el('span', 'rc-piece-row');
      const countEl = el('span', 'rc-piece-count', `×${left}`);
      row.append(iconWrap, countEl);
      btn.append(labelEl, row);

      const help = el('button', 'rc-piece-help', '?');
      help.type = 'button';
      help.setAttribute('aria-label', `About ${meta.label}`);
      const popup = el('div', 'rc-piece-definition');
      popup.popover = 'auto';
      popup.id = `rc-help-${spec.key.replace(':', '-')}`;
      popup.append(el('strong', '', meta.label), el('p', '', meta.definition));
      help.popoverTargetElement = popup;
      help.setAttribute('aria-describedby', popup.id);
      popup.addEventListener('beforetoggle', event => {
        if (event.newState === 'open') requestAnimationFrame(positionOpenHelp);
      });

      btn.addEventListener('click', e => {
        if (suppressDragClick && e.detail > 0) return;
        const wasFocused = document.activeElement === btn;
        selectedPiece = selectedPiece === spec.key ? null : spec.key;
        const activeDemo = computeDemoTarget();
        renderWorkspaceArea(activeDemo);
        renderPaletteArea(activeDemo);
        if (wasFocused) {
          paletteHost.querySelector<HTMLButtonElement>(`[data-piece-key="${spec.key}"]`)?.focus();
        }
      });

      btn.addEventListener('pointerdown', e => {
        if (e.button !== 0 || btn.disabled) return;
        startDragSession({
          source: { kind: 'palette', key: spec.key },
          startX: e.clientX,
          startY: e.clientY,
          active: false,
          ghost: null,
        });
      });

      card.append(btn, help, popup);
      paletteHost.append(card);
    }

    const solved = Boolean(validation?.ok);
    paletteHost.dataset.density = puzzle.pieces.length > 5 ? 'dense' : 'simple';
    if (solved) {
      remainingStatus.textContent = 'Complete!';
    }
    submitBtn.textContent = solved ? 'Solved ✓' : 'Submit';
    submitBtn.classList.toggle('control--primary', !solved);
    submitBtn.classList.toggle('is-solved', solved);
    newPuzzleBtn.classList.toggle('control--primary', solved && !synchronizedRound);
    undoBtn.disabled = undoStack.length === 0;
    resetBtn.disabled = workspace.events.length === 0 && workspace.ties.length === 0;
  }

  function renderWalkthroughUI(demo: ReturnType<typeof computeDemoTarget>) {
    const active = walkthroughOpen && !hideRewards && step === 'workspace';
    workspaceShell.dataset.walkthrough = active ? 'open' : 'closed';
    walkthroughPanel.node.hidden = !active;
    howToPlayBtn.setAttribute('aria-pressed', String(active));
    blueprintPlay.classList.toggle('is-walkthrough-highlight', active);
    if (active && demo) {
      const meta = pieceMetadata(demo.key);
      const posLabel = formatBeatPosition(demo.symbol.measure, demo.symbol.localStart, puzzle.meter);
      walkthroughPanel.updateDemo(
        `Demo: showing a ${meta.label.toLowerCase()} at ${posLabel} — your answer stays empty until you place pieces.`,
      );
    } else if (active) {
      walkthroughPanel.updateDemo('Tap or drag pieces from the palette onto the beats above.');
    }
  }

  function renderAll() {
    const stepChanged = lastRenderedStep !== step;
    lastRenderedStep = step;
    node.dataset.step = step;
    entryConfigurator.node.hidden = step !== 'setup';
    workspaceShell.hidden = step !== 'workspace';
    if (stepChanged) {
      window.scrollTo?.({ top: 0, behavior: 'auto' });
      requestAnimationFrame(() => window.scrollTo?.({ top: 0, behavior: 'auto' }));
    }

    if (step === 'setup') {
      entryConfigurator.update({
        progress,
        entry: entryState,
        config,
        activeGoalPath,
        assignedByTeacher: isClassroomPresetLocked(),
        synchronizedRound,
        canReturnToPuzzle: hasEnteredWorkspace,
      });
      return;
    }

    syncClassControls();
    syncPlayback();
    renderBuddyArt();
    renderMaterials();
    if (!hideRewards) {
      goalBar.update({
        progress: visibleProgress(),
        pathId: activeGoalPath,
        config,
        synchronizedRound,
        lastAward,
        justBuilt,
      });
    }
    const demo = computeDemoTarget();
    renderWalkthroughUI(demo);
    renderBlueprintArea();
    renderWorkspaceArea(demo);
    renderPaletteArea(demo);
  }

  // --- Pointer Drag & Drop Support ---
  function clearDropHover() {
    board.querySelectorAll('.rc-drop-footprint').forEach(node => node.remove());
    board
      .querySelectorAll('.is-drop-hover, .is-drop-swap, .is-drop-invalid, .is-conflict-remove, .is-drag-source')
      .forEach(node =>
        node.classList.remove(
          'is-drop-hover',
          'is-drop-swap',
          'is-drop-invalid',
          'is-conflict-remove',
          'is-drag-source',
        ),
      );
  }

  function showDropHover(target: HTMLElement | null) {
    clearDropHover();
    if (!target) return;
    if (target.dataset.dropTie) {
      for (const id of [target.dataset.fromId, target.dataset.toId]) {
        workspaceTrack.querySelector(`[data-placed-event-id="${id}"]`)?.classList.add('is-drop-hover');
      }
      target.classList.add('is-drop-hover');
    } else {
      target.classList.add('is-drop-hover');
    }
  }

  function isOverWorkspaceTrack(x: number, y: number): boolean {
    return document
      .elementsFromPoint(x, y)
      .some(elUnder => elUnder.closest('.rc-workspace-track'));
  }

  function resolveDropAt(x: number, y: number, source: DragSource): ResolvedDrop | null {
    if (source.key.startsWith('note:') || source.key.startsWith('rest:')) {
      if (source.kind !== 'palette' && source.kind !== 'placed-event') return null;
      const trackRect = workspaceTrack.getBoundingClientRect();
      if (y < trackRect.top - 10 || y > trackRect.bottom + 10) return null;
      const measureBoxes = [...workspaceTrack.querySelectorAll<HTMLElement>('.rc-ws-measure')];
      let m = -1;
      let mRect: DOMRect | null = null;
      for (const box of measureBoxes) {
        const rect = box.getBoundingClientRect();
        if (x >= rect.left - 4 && x <= rect.right + 4) {
          m = Number(box.dataset.measure);
          mRect = rect;
          break;
        }
      }
      if (m < 0 || !mRect || mRect.width <= 0) return null;
      const positions = snapPositionsForMeasure(puzzle.meter, puzzle.snapStep);
      if (positions.length === 0) return null;
      const [kind, type] = source.key.split(':') as ['note' | 'rest', WrittenType];
      const idx =
        source.kind === 'palette'
          ? Math.max(0, Math.min(positions.length - 1, Math.floor(((x - mRect.left) / mRect.width) * positions.length)))
          : Math.max(
              0,
              Math.min(
                positions.length - 1,
                Math.round(((x - source.grabOffsetPx - mRect.left) / mRect.width) * positions.length),
              ),
            );
      const start = positions[idx]!;
      let hoveredEventId: string | undefined;
      if (source.kind === 'placed-event') {
        for (const elUnder of document.elementsFromPoint(x, y)) {
          const card = elUnder.closest<HTMLElement>('[data-placed-event-id]');
          const id = card?.dataset.placedEventId;
          if (id && id !== source.eventId) {
            hoveredEventId = id;
            break;
          }
        }
      }
      const result =
        source.kind === 'palette'
          ? placeOrReplaceEvent(workspace, puzzle, kind, type, m, start)
          : moveOrSwapEvent(workspace, puzzle, source.eventId, m, start, hoveredEventId);
      if (!result.ok) {
        const movingEvent =
          source.kind === 'placed-event'
            ? workspace.events.find(e => e.id === source.eventId)
            : undefined;
        const duration = movingEvent ? placedEventDuration(movingEvent) : placedEventDuration({ type, dots: 0 });
        return { result, measure: m, start, invalidFootprint: { measure: m, start, duration } };
      }
      return { result, measure: m, start };
    }

    if (source.key === 'mod:tie') {
      for (const elUnder of document.elementsFromPoint(x, y)) {
        const tieZone = elUnder.closest<HTMLElement>('[data-drop-tie]');
        if (tieZone) {
          const fromId = tieZone.dataset.fromId!;
          const toId = tieZone.dataset.toId!;
          const result =
            source.kind === 'palette'
              ? attachTie(workspace, puzzle, fromId, toId)
              : moveTie(
                  workspace,
                  puzzle,
                  (source as Extract<DragSource, { kind: 'placed-tie' }>).tieId,
                  fromId,
                  toId,
                );
          return { result, targetTieZone: tieZone };
        }
      }
      return null;
    }

    for (const elUnder of document.elementsFromPoint(x, y)) {
      const evEl = elUnder.closest<HTMLElement>('[data-drop-event]');
      if (!evEl) continue;
      const targetEventId = evEl.dataset.dropEvent!;
      let result: WorkspaceMutationResult;
      if (source.kind === 'palette') {
        if (source.key === 'mod:dot') {
          result = attachDotResolving(workspace, puzzle, targetEventId);
        } else if (source.key.startsWith('dyn:')) {
          result = attachDynamic(workspace, puzzle, targetEventId, source.key.slice(4) as DynamicMark);
        } else if (source.key.startsWith('art:')) {
          result = attachArticulation(workspace, puzzle, targetEventId, source.key.slice(4) as ArticulationMark);
        } else {
          return null;
        }
      } else if (source.kind === 'placed-dot') {
        result = moveDot(workspace, puzzle, source.eventId, targetEventId);
      } else if (source.kind === 'placed-dynamic') {
        result = moveDynamic(workspace, puzzle, source.eventId, targetEventId);
      } else if (source.kind === 'placed-articulation') {
        result = moveArticulation(workspace, puzzle, source.eventId, targetEventId);
      } else {
        return null;
      }
      return { result, targetEventId };
    }
    return null;
  }

  function markDragSource(source: DragSource) {
    if (source.kind === 'placed-event') {
      workspaceTrack
        .querySelector(`[data-placed-event-id="${source.eventId}"]`)
        ?.classList.add('is-drag-source');
    } else if (source.kind === 'placed-dot') {
      workspaceTrack
        .querySelector(`[data-placed-event-id="${source.eventId}"] [data-mark-kind="dot"]`)
        ?.classList.add('is-drag-source');
    } else if (source.kind === 'placed-dynamic') {
      workspaceTrack
        .querySelector(`[data-placed-event-id="${source.eventId}"] [data-mark-kind="dynamic"]`)
        ?.classList.add('is-drag-source');
    } else if (source.kind === 'placed-articulation') {
      workspaceTrack
        .querySelector(`[data-placed-event-id="${source.eventId}"] [data-mark-kind="articulation"]`)
        ?.classList.add('is-drag-source');
    } else if (source.kind === 'placed-tie') {
      workspaceTrack
        .querySelector(`[data-tie-id="${source.tieId}"]`)
        ?.classList.add('is-drag-source');
    }
  }

  function appendFootprintPreview(
    measure: number,
    start: Fraction,
    duration: Fraction,
    kindClass: string,
  ) {
    const mBox = workspaceTrack.querySelector<HTMLElement>(`.rc-ws-measure[data-measure="${measure}"]`);
    const bar = puzzle.score.measures[measure];
    if (!mBox || !bar) return;
    const barLen = fraction(bar.meter[0], bar.meter[1]);
    const rawLeft = toNumber(divide(start, barLen)) * 100;
    const rawWidth = toNumber(divide(duration, barLen)) * 100;
    const leftPct = Math.max(0, Math.min(94, rawLeft));
    const widthPct = Math.max(4, Math.min(rawWidth, 100 - leftPct));
    const fp = el('div', `rc-drop-footprint ${kindClass}`);
    fp.setAttribute('aria-hidden', 'true');
    fp.style.left = `${leftPct}%`;
    fp.style.width = `${widthPct}%`;
    mBox.append(fp);
  }

  function renderDragPreview(x: number, y: number, session: DragSession) {
    clearDropHover();
    markDragSource(session.source);

    const overWorkspace = isOverWorkspaceTrack(x, y);
    if (session.ghost && session.source.kind !== 'palette') {
      const showReturn = !overWorkspace;
      session.ghost.classList.toggle('is-drag-remove', showReturn);
      let tag = session.ghost.querySelector<HTMLElement>('.rc-drag-remove-tag');
      if (showReturn && !tag) {
        tag = el('span', 'rc-drag-remove-tag', 'Return');
        session.ghost.append(tag);
      } else if (!showReturn && tag) {
        tag.remove();
      }
    }

    const resolved = resolveDropAt(x, y, session.source);
    if (!resolved) return;

    const { result } = resolved;
    if (resolved.targetTieZone) {
      if (result.ok && result.changed !== false) {
        for (const id of [resolved.targetTieZone.dataset.fromId, resolved.targetTieZone.dataset.toId]) {
          workspaceTrack.querySelector(`[data-placed-event-id="${id}"]`)?.classList.add('is-drop-hover');
        }
        resolved.targetTieZone.classList.add('is-drop-hover');
      }
      return;
    }

    if (resolved.targetEventId) {
      const card = workspaceTrack.querySelector<HTMLElement>(
        `[data-placed-event-id="${resolved.targetEventId}"]`,
      );
      if (!result.ok) {
        card?.classList.add('is-drop-invalid');
        return;
      }
      if (result.changed === false) return;
      if (result.mode === 'swap' && result.detail?.swappedEventIds) {
        for (const id of result.detail.swappedEventIds) {
          workspaceTrack.querySelector(`[data-placed-event-id="${id}"]`)?.classList.add('is-drop-swap');
        }
      } else {
        card?.classList.add('is-drop-hover');
      }
      for (const id of result.detail?.removedEventIds ?? []) {
        workspaceTrack.querySelector(`[data-placed-event-id="${id}"]`)?.classList.add('is-conflict-remove');
      }
      for (const rm of result.detail?.removedMarks ?? []) {
        workspaceTrack
          .querySelector(`[data-placed-event-id="${rm.eventId}"] [data-mark-kind="${rm.mark}"]`)
          ?.classList.add('is-conflict-remove');
      }
      return;
    }

    if (!result.ok) {
      if (resolved.invalidFootprint) {
        const fp = resolved.invalidFootprint;
        appendFootprintPreview(fp.measure, fp.start, fp.duration, 'is-invalid');
      }
      return;
    }

    if (result.changed === false) return;

    const fp = result.detail?.footprint;
    if (fp) {
      const modeClass =
        result.mode === 'swap' ? 'is-swap' : result.mode === 'replace' ? 'is-replace' : 'is-valid';
      appendFootprintPreview(fp.measure, fp.start, fp.duration, modeClass);
    }
    if (result.mode === 'swap' && result.detail?.swappedEventIds) {
      for (const id of result.detail.swappedEventIds) {
        workspaceTrack.querySelector(`[data-placed-event-id="${id}"]`)?.classList.add('is-drop-swap');
      }
    }
    for (const id of result.detail?.removedEventIds ?? []) {
      workspaceTrack.querySelector(`[data-placed-event-id="${id}"]`)?.classList.add('is-conflict-remove');
    }
  }

  function endDragSession() {
    if (!drag) return;
    drag.ghost?.remove();
    drag = null;
    clearDropHover();
    delete board.dataset.dragCategory;
    delete board.dataset.dragPiece;
    document.body.classList.remove('rc-dragging');
  }

  function onWindowPointerMove(e: PointerEvent) {
    if (!drag) return;
    if (!drag.active) {
      if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 6) return;
      drag.active = true;
      const ghost = el('div', 'rc-drag-ghost');
      ghost.append(
        renderPieceIcon(drag.source.key),
        el('span', '', pieceMetadata(drag.source.key).shortLabel),
      );
      document.body.append(ghost);
      drag.ghost = ghost;
      document.body.classList.add('rc-dragging');
      board.dataset.dragCategory = pieceMetadata(drag.source.key).category;
      board.dataset.dragPiece = drag.source.key;
    }

    if (drag.ghost) {
      drag.ghost.style.left = `${e.clientX}px`;
      drag.ghost.style.top = `${e.clientY}px`;
    }
    renderDragPreview(e.clientX, e.clientY, drag);
  }

  function onWindowPointerUp(e: PointerEvent) {
    if (!drag) return;
    const current = drag;
    const wasActive = current.active;
    const resolved = wasActive ? resolveDropAt(e.clientX, e.clientY, current.source) : null;
    const overWorkspace = wasActive ? isOverWorkspaceTrack(e.clientX, e.clientY) : true;
    endDragSession();
    if (!wasActive) return;

    suppressDragClick = true;
    setTimeout(() => {
      suppressDragClick = false;
    }, 0);

    if (resolved) {
      if (!resolved.result.ok) {
        setStatus(resolved.result.reason, 'error');
        return;
      }
      const tieAttachNote =
        resolved.targetTieZone && current.source.kind === 'palette' ? 'Notes tied!' : undefined;
      applyMutation(resolved.result, tieAttachNote);
      return;
    }

    if (current.source.kind !== 'palette' && !overWorkspace) {
      if (current.source.kind === 'placed-event') {
        applyMutation(removeEvent(workspace, current.source.eventId), 'Piece returned to palette.');
      } else if (current.source.kind === 'placed-dot') {
        applyMutation(removeDot(workspace, puzzle, current.source.eventId), 'Dot returned to palette.');
      } else if (current.source.kind === 'placed-tie') {
        applyMutation(removeTie(workspace, current.source.tieId), 'Tie returned to palette.');
      } else if (current.source.kind === 'placed-dynamic') {
        applyMutation(removeDynamic(workspace, current.source.eventId), 'Dynamic returned to palette.');
      } else if (current.source.kind === 'placed-articulation') {
        applyMutation(removeArticulation(workspace, current.source.eventId), 'Articulation returned to palette.');
      }
    }
  }

  function startDragSession(session: DragSession) {
    endDragSession();
    drag = session;
  }

  workspaceTrack.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const elTarget = e.target as Element | null;
    const markTarget = elTarget?.closest<HTMLElement>('[data-placed-mark-drag]');
    if (markTarget) {
      const kind = markTarget.dataset.placedMarkDrag;
      if (kind === 'dot') {
        const eventId = markTarget.dataset.eventId;
        if (!eventId) return;
        startDragSession({
          source: { kind: 'placed-dot', key: 'mod:dot', eventId },
          startX: e.clientX,
          startY: e.clientY,
          active: false,
          ghost: null,
        });
        return;
      }
      if (kind === 'tie') {
        const tieId = markTarget.dataset.tieId;
        const fromId = markTarget.dataset.fromId;
        const toId = markTarget.dataset.toId;
        if (!tieId || !fromId || !toId) return;
        startDragSession({
          source: { kind: 'placed-tie', key: 'mod:tie', tieId, fromId, toId },
          startX: e.clientX,
          startY: e.clientY,
          active: false,
          ghost: null,
        });
        return;
      }
      if (kind === 'dynamic') {
        const eventId = markTarget.dataset.eventId;
        const dynamic = markTarget.dataset.markValue as DynamicMark | undefined;
        if (!eventId || !dynamic) return;
        startDragSession({
          source: {
            kind: 'placed-dynamic',
            key: `dyn:${dynamic}` as PieceKey,
            eventId,
            dynamic,
          },
          startX: e.clientX,
          startY: e.clientY,
          active: false,
          ghost: null,
        });
        return;
      }
      if (kind === 'articulation') {
        const eventId = markTarget.dataset.eventId;
        const articulation = markTarget.dataset.markValue as ArticulationMark | undefined;
        if (!eventId || !articulation) return;
        startDragSession({
          source: {
            kind: 'placed-articulation',
            key: `art:${articulation}` as PieceKey,
            eventId,
            articulation,
          },
          startX: e.clientX,
          startY: e.clientY,
          active: false,
          ghost: null,
        });
        return;
      }
    }

    const target = elTarget?.closest<HTMLElement>('[data-placed-drag]');
    if (!target) return;
    const eventId = target.dataset.placedDrag!;
    const placed = workspace.events.find(ev => ev.id === eventId);
    if (!placed) return;
    const card = target.closest<HTMLElement>('[data-placed-event-id]') ?? target;
    const rect = card.getBoundingClientRect();
    const grabOffsetPx = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    startDragSession({
      source: {
        kind: 'placed-event',
        key: `${placed.kind}:${placed.type}` as PieceKey,
        eventId,
        grabOffsetPx,
      },
      startX: e.clientX,
      startY: e.clientY,
      active: false,
      ghost: null,
    });
  });

  function onWindowKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') player.stop();
    if (e.key === 'Escape' && !keyDialog.open && !paletteHost.querySelector(':popover-open')) {
      if (drag) {
        endDragSession();
      } else if (selectedPiece) {
        selectedPiece = null;
        const demo = computeDemoTarget();
        renderWorkspaceArea(demo);
        renderPaletteArea(demo);
      }
      return;
    }

    if (
      step !== 'workspace' ||
      (synchronizedRound && classRole === 'projector') ||
      keyDialog.open ||
      presetDialog.dialog.open ||
      upgradeModal.dialog.open
    ) {
      return;
    }
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const lower = e.key.toLowerCase();
      if (lower === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((lower === 'z' && e.shiftKey) || (lower === 'y' && !e.shiftKey)) {
        e.preventDefault();
        handleRedo();
      }
    }
  }

  function onClassPause() {
    player.stop();
    upgradeModal.close();
  }

  function onClassLiveChange(event: Event) {
    const detail = (event as CustomEvent<{ live: boolean }>).detail;
    if (detail?.live) player.stop();
  }

  window.addEventListener('resize', positionOpenHelp);
  window.addEventListener('scroll', positionOpenHelp, true);
  window.addEventListener('pointermove', onWindowPointerMove);
  window.addEventListener('pointerup', onWindowPointerUp);
  window.addEventListener('pointercancel', endDragSession);
  window.addEventListener('keydown', onWindowKeyDown);
  window.addEventListener('class-pause', onClassPause);
  window.addEventListener('class-live-change', onClassLiveChange);

  const unsubscribeRoom = room?.subscribe(event => {
    if (event.kind === 'ended') {
      roomEnded = true;
      synchronizedRound = false;
      pendingResult = undefined;
      lastSentAttempt = 0;
      clearRoundDraft();
      renderAll();
      classroom?.onRoomEnded?.();
      return;
    }
    if (event.kind === 'notice') {
      lastSentAttempt = 0;
      syncClassReceipt();
      return;
    }
    const serverRes = event.state.response as RhythmCraftResult | undefined;
    if (pendingResult && serverRes && serverRes.attempts >= pendingResult.attempts) {
      pendingResult = undefined;
      lastSentAttempt = 0;
      saveRoundDraft();
    }
    flushPendingResult();
    syncClassReceipt();
  });

  if (classRole === 'teacher') {
    setStatus('Choose rhythm level or listening settings, then Send to class or Start round with class.');
  } else if (classRole === 'projector') {
    setStatus(
      synchronizedRound
        ? 'Match the blueprint on your device.'
        : 'Independent practice with the teacher’s settings.',
    );
  } else if (synchronizedRound && validation) {
    setStatus(validation.summary, validation.ok ? 'success' : 'error');
  } else {
    setStatus('Match the blueprint. Submit anytime to earn materials for correct pieces.');
  }
  renderAll();

  return {
    node,
    capture(collective = false): RhythmCraftActivity {
      return captureRhythmCraft(config, bpm, sound, collective ? puzzle : undefined);
    },
    dispose() {
      unsubscribeRoom?.();
      unsubscribeBuddy();
      unsubscribeTheme();
      cancelAnimationFrame(playRafId);
      player.stop();
      entryConfigurator.dispose();
      upgradeModal.dispose();
      if (prevScrollRestoration !== null) {
        history.scrollRestoration = prevScrollRestoration;
      }
      document.removeEventListener('visibilitychange', stopWhenHidden);
      window.removeEventListener('pagehide', player.stop);
      endDragSession();
      window.removeEventListener('storage', syncProgress);
      window.removeEventListener('resize', positionOpenHelp);
      window.removeEventListener('scroll', positionOpenHelp, true);
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', endDragSession);
      window.removeEventListener('keydown', onWindowKeyDown);
      window.removeEventListener('class-pause', onClassPause);
      window.removeEventListener('class-live-change', onClassLiveChange);
      if (keyDialog.open) keyDialog.close();
      if (presetDialog.dialog.open) presetDialog.dialog.close();
    },
  };
}
