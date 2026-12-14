import { companionNames } from '../../shared/brand/names.ts';
import { button, el } from '../../shared/ui/components.ts';
import {
  renderCrewBuildFrame,
  renderCrewCelebrateStrip,
  renderItemArtwork,
} from './art/index.ts';
import {
  craftConfigLabel,
  effectiveConfigForBuildGoal,
  formatBuildGoalBoostNotice,
  unsuppliedMissingMaterials,
} from './config.ts';
import {
  canUpgradePath,
  getCraftPath,
  getItemLevel,
  getNextItemLevel,
  MAX_ITEM_LEVEL,
  type CraftPathId,
  type CraftProgress,
} from './crafting.ts';
import type { CraftConfig, MaterialCounts } from './model.ts';
import { materialCatalog, renderMaterialIcon } from './rewards.ts';

export interface WorkshopUpgradeNotice {
  readonly pathId: CraftPathId;
  readonly level: number;
}

export interface BuildGoalBarState {
  readonly progress: CraftProgress;
  readonly pathId: CraftPathId;
  readonly config: CraftConfig;
  readonly synchronizedRound?: boolean;
  readonly lastAward: MaterialCounts | null;
  readonly justBuilt?: WorkshopUpgradeNotice;
}

export interface BuildGoalBarCallbacks {
  readonly onBuild: (pathId: CraftPathId, expectedLevel: number) => void;
  readonly onChangeBuild: () => void;
}

export function createBuildGoalBar(callbacks: BuildGoalBarCallbacks) {
  const node = el('section', 'card rc-goal-bar');
  node.setAttribute('aria-label', 'Active build goal');

  const spriteWrap = el('div', 'rc-goal-sprite');
  const summary = el('div', 'rc-goal-summary');
  const headRow = el('div', 'rc-goal-head');
  const pathBadge = el('span', 'rc-path-category');
  const levelBadge = el('span', 'rc-path-level');
  const nextBadge = el('span', 'rc-goal-next-tag');
  nextBadge.hidden = true;
  headRow.append(pathBadge, levelBadge, nextBadge);

  const titleEl = el('strong', 'rc-goal-title');
  const reqsEl = el('div', 'rc-goal-reqs');
  reqsEl.setAttribute('aria-label', 'Required materials');

  const earnedEl = el('p', 'rc-goal-earned');
  earnedEl.setAttribute('role', 'status');
  earnedEl.hidden = true;

  const builtAnnouncement = el('p', 'rc-goal-built-note');
  builtAnnouncement.setAttribute('role', 'status');
  builtAnnouncement.hidden = true;

  const noteEl = el('p', 'rc-goal-boost');
  noteEl.hidden = true;

  summary.append(headRow, titleEl);

  const actions = el('div', 'rc-goal-actions');
  let activePathId: CraftPathId = 'house';
  let activeLevel = 0;

  const buildBtn = button('Build', () => callbacks.onBuild(activePathId, activeLevel), true);
  buildBtn.classList.add('rc-build-upgrade-btn');
  buildBtn.hidden = true;

  const changeBtn = button('Change build', callbacks.onChangeBuild);
  changeBtn.classList.add('rc-change-build-btn');

  headRow.append(changeBtn);
  const topStage = el('div', 'rc-goal-top');
  topStage.append(spriteWrap, summary);
  actions.append(buildBtn);
  node.append(topStage, reqsEl, earnedEl, builtAnnouncement, noteEl, actions);

  function update(state: BuildGoalBarState) {
    const { progress, pathId, config, lastAward, justBuilt } = state;
    const path = getCraftPath(pathId);
    const level = progress.levels[pathId];
    const current = getItemLevel(pathId, level);
    const next = getNextItemLevel(pathId, level);
    const affordable = Boolean(next && canUpgradePath(progress, pathId));
    const builtThis = Boolean(justBuilt && justBuilt.pathId === pathId && justBuilt.level === level);

    activePathId = pathId;
    activeLevel = level;
    node.dataset.path = pathId;
    node.dataset.ready = String(affordable);
    node.dataset.justBuilt = String(builtThis);

    // Larger current item illustration + subtle blueprint-tinted next-upgrade preview
    spriteWrap.dataset.level = String(level);
    const currentBox = el('div', 'rc-goal-art-current');
    currentBox.title = `Current: ${current.name} (Level ${level})`;
    currentBox.append(renderItemArtwork(pathId, level));
    if (affordable || builtThis) {
      const sparkle = el('span', 'rc-goal-sparkle', '✦');
      sparkle.setAttribute('aria-hidden', 'true');
      currentBox.append(sparkle);
    }
    const artChildren: HTMLElement[] = [currentBox];
    if (next) {
      const arrow = el('span', 'rc-goal-arrow', '→');
      arrow.setAttribute('aria-hidden', 'true');
      const nextBox = el('div', 'rc-goal-art-next');
      nextBox.title = `Next upgrade: ${next.name} (Level ${next.level})`;
      nextBox.append(renderItemArtwork(pathId, next.level));
      artChildren.push(arrow, nextBox);
    }
    artChildren.push(el('span', 'rc-goal-sprite-name', current.name));
    spriteWrap.replaceChildren(...artChildren);

    pathBadge.textContent = path.label;
    levelBadge.textContent = `Lv ${level}/${MAX_ITEM_LEVEL}`;

    if (next) {
      nextBadge.textContent = `Next · Lv ${next.level}`;
      nextBadge.hidden = true;
      titleEl.textContent = next.name;
      const reqNodes: HTMLElement[] = [];
      for (const meta of materialCatalog) {
        const need = next.cost[meta.id];
        if (need <= 0) continue;
        const owned = progress.materials[meta.id];
        const met = owned >= need;
        const gained = lastAward ? lastAward[meta.id] : 0;

        const meter = el('div', 'rc-req-meter');
        meter.dataset.material = meta.id;
        meter.dataset.met = String(met);
        meter.style.setProperty('--rc-req-accent', meta.accent);
        meter.title = `${meta.label}: ${owned} of ${need} (${meta.sourceLabel})`;
        meter.setAttribute('aria-label', `${meta.label}: ${owned} of ${need}`);

        const iconBox = el('span', 'rc-req-icon');
        iconBox.append(renderMaterialIcon(meta.id));

        const body = el('div', 'rc-req-body');
        const labelRow = el('div', 'rc-req-top');
        const nameEl = el('span', 'rc-req-name', meta.label);
        const valueEl = el('span', 'rc-req-count', `${owned}/${need}`);
        labelRow.append(iconBox, nameEl, valueEl);

        if (gained > 0) {
          labelRow.append(el('span', 'rc-req-delta', `+${gained}`));
        }
        if (met) {
          const check = el('span', 'rc-req-check', '✓');
          check.setAttribute('aria-label', 'Requirement met');
          labelRow.append(check);
        }

        const barTrack = el('div', 'rc-req-bar');
        barTrack.setAttribute('aria-hidden', 'true');
        const barFill = el('div', 'rc-req-bar-fill');
        barFill.style.width = `${Math.min(100, Math.round((owned / need) * 100))}%`;
        barTrack.append(barFill);

        body.append(labelRow, barTrack);
        meter.append(body);
        reqNodes.push(meter);
      }
      reqsEl.dataset.count = String(reqNodes.length);
      reqsEl.replaceChildren(...reqNodes);
      reqsEl.hidden = reqNodes.length === 0;

      buildBtn.textContent = `Build ${next.name}`;
      buildBtn.hidden = !affordable;
      buildBtn.disabled = !affordable;
    } else {
      nextBadge.textContent = '';
      nextBadge.hidden = true;
      titleEl.textContent = `${current.name} · Max level`;
      reqsEl.replaceChildren();
      reqsEl.hidden = true;
      buildBtn.hidden = true;
    }

    const gains = lastAward
      ? materialCatalog
          .filter(({ id }) => lastAward[id] > 0)
          .map(({ id, label }) => `+${lastAward[id]} ${label}`)
      : [];
    if (gains.length > 0) {
      earnedEl.textContent = `Earned: ${gains.join(', ')}`;
      earnedEl.hidden = false;
    } else {
      earnedEl.textContent = '';
      earnedEl.hidden = true;
    }

    if (builtThis) {
      builtAnnouncement.textContent = `${current.name} built — Level ${level} of ${MAX_ITEM_LEVEL}!`;
      builtAnnouncement.hidden = false;
    } else {
      builtAnnouncement.textContent = '';
      builtAnnouncement.hidden = true;
    }

    if (!next) {
      noteEl.textContent = '';
      noteEl.hidden = true;
    } else if (state.synchronizedRound) {
      const unsupplied = unsuppliedMissingMaterials(progress, pathId, config);
      const needNames = unsupplied.map(id => materialCatalog.find(m => m.id === id)!.label).join(' & ');
      noteEl.textContent = unsupplied.length
        ? `This teacher round (${craftConfigLabel(config)}) omits ${needNames} needed for ${next.name}.`
        : '';
      noteEl.dataset.kind = 'round-info';
      noteEl.hidden = unsupplied.length === 0;
    } else {
      const adaptation = effectiveConfigForBuildGoal(config, progress, pathId);
      const boostText = formatBuildGoalBoostNotice(next.name, adaptation);
      noteEl.textContent = boostText;
      noteEl.dataset.kind = 'boost';
      noteEl.hidden = !boostText;
    }
  }

  return { node, update };
}

export interface UpgradeRevealState {
  readonly pathId: CraftPathId;
  readonly builtLevel: number;
}

export interface UpgradeModalCallbacks {
  readonly onSwitchBuild: () => void;
  readonly onReveal?: () => void;
  readonly onClose?: () => void;
}

const BUILD_ANIMATION_MS = 1250;
const BUILD_FRAME_MS = 180;

export function createUpgradeModal(callbacks: UpgradeModalCallbacks) {
  const dialog = document.createElement('dialog');
  dialog.id = 'rc-upgrade-dialog';
  dialog.className = 'card rc-dialog rc-upgrade-dialog';
  dialog.setAttribute('aria-labelledby', 'rc-upgrade-title');

  const eyebrow = el('p', 'rc-upgrade-eyebrow');
  const title = el('h2', 'rc-upgrade-title');
  title.id = 'rc-upgrade-title';

  // Phase 1: Uno + Yard Guard dogs hammering in a dust cloud (silent)
  const buildingPanel = el('div', 'rc-upgrade-building');
  const crewStage = el('div', 'rc-crew-stage');
  crewStage.setAttribute('aria-hidden', 'true');
  const buildCaption = el(
    'p',
    'rc-upgrade-caption',
    `Foreman ${companionNames.Uno}, ${companionNames.Daisy}, ${companionNames.Trooper} & ${companionNames.Percy} are hard at work…`,
  );
  const skipBtn = button('Reveal now', () => revealNow());
  skipBtn.classList.add('rc-upgrade-skip-btn');
  buildingPanel.append(crewStage, buildCaption, skipBtn);

  // Phase 2: Newly built item reveal at crisp 4x scale
  const revealedPanel = el('div', 'rc-upgrade-revealed');
  revealedPanel.hidden = true;
  const showcase = el('div', 'rc-upgrade-showcase');
  const artFrame = el('div', 'rc-upgrade-art');
  showcase.append(artFrame);
  const flavorCopy = el('p', 'rc-upgrade-copy');
  const crewCelebrate = el('div', 'rc-crew-celebrate');
  crewCelebrate.setAttribute('aria-hidden', 'true');
  crewCelebrate.append(renderCrewCelebrateStrip());
  const nextNote = el('p', 'rc-upgrade-next');

  const actions = el('div', 'rc-dialog-actions rc-upgrade-actions');
  const keepBtn = button('Keep building', () => close(), true);
  keepBtn.classList.add('rc-upgrade-keep-btn');
  const switchBtn = button('Switch build', () => {
    close();
    callbacks.onSwitchBuild();
  });
  switchBtn.classList.add('rc-upgrade-switch-btn');
  actions.append(keepBtn, switchBtn);

  revealedPanel.append(showcase, flavorCopy, crewCelebrate, nextNote, actions);
  dialog.append(eyebrow, title, buildingPanel, revealedPanel);

  let frameTimer: number | null = null;
  let revealTimer: number | null = null;
  let frameIndex = 0;
  let currentPathId: CraftPathId = 'house';
  let currentLevel = 1;

  function clearTimers() {
    if (frameTimer !== null) {
      window.clearInterval(frameTimer);
      frameTimer = null;
    }
    if (revealTimer !== null) {
      window.clearTimeout(revealTimer);
      revealTimer = null;
    }
  }

  function revealNow() {
    clearTimers();
    const path = getCraftPath(currentPathId);
    const builtItem = getItemLevel(currentPathId, currentLevel);
    const nextItem = getNextItemLevel(currentPathId, currentLevel);

    dialog.dataset.phase = 'revealed';
    eyebrow.textContent = `${path.label} · Level ${currentLevel} of ${MAX_ITEM_LEVEL}`;
    title.textContent = `${builtItem.name}!`;
    buildingPanel.hidden = true;
    revealedPanel.hidden = false;

    artFrame.replaceChildren(renderItemArtwork(currentPathId, currentLevel));
    flavorCopy.textContent = builtItem.description;

    if (nextItem) {
      const needText = materialCatalog
        .filter(({ id }) => nextItem.cost[id] > 0)
        .map(({ id, label }) => `${nextItem.cost[id]} ${label}`)
        .join(' · ');
      nextNote.textContent = `Up next: ${nextItem.name} (${needText})`;
    } else {
      nextNote.textContent = `${path.label} workshop complete!`;
    }

    callbacks.onReveal?.();

    if (dialog.open) {
      keepBtn.focus();
    }
  }

  function open(state: UpgradeRevealState) {
    clearTimers();
    currentPathId = state.pathId;
    currentLevel = state.builtLevel;

    const path = getCraftPath(currentPathId);
    const builtItem = getItemLevel(currentPathId, currentLevel);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    dialog.dataset.path = currentPathId;
    if (!dialog.open) {
      dialog.showModal();
    }

    if (reducedMotion) {
      revealNow();
      return;
    }

    frameIndex = 0;
    dialog.dataset.phase = 'building';
    eyebrow.textContent = `${path.label} upgrade`;
    title.textContent = `Building ${builtItem.name}…`;
    buildingPanel.hidden = false;
    revealedPanel.hidden = true;
    crewStage.replaceChildren(renderCrewBuildFrame(frameIndex));

    frameTimer = window.setInterval(() => {
      frameIndex = (frameIndex + 1) % 4;
      crewStage.replaceChildren(renderCrewBuildFrame(frameIndex));
    }, BUILD_FRAME_MS);

    revealTimer = window.setTimeout(() => {
      revealNow();
    }, BUILD_ANIMATION_MS);
  }

  function close() {
    clearTimers();
    if (dialog.open) {
      dialog.close();
    }
    callbacks.onClose?.();
  }

  dialog.addEventListener('click', event => {
    if (event.target === dialog) {
      close();
    }
  });
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    close();
  });

  function dispose() {
    clearTimers();
    if (dialog.open) {
      dialog.close();
    }
  }

  return { dialog, open, revealNow, close, dispose };
}
