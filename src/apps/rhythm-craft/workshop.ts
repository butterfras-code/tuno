import { button, el } from '../../shared/ui/components.ts';
import { renderItemArtwork } from './art/index.ts';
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
  upgradeReadiness,
  type CraftPathId,
  type CraftProgress,
} from './crafting.ts';
import type { CraftConfig, MaterialCounts } from './model.ts';
import { materialCatalog } from './rewards.ts';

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
  headRow.append(pathBadge, levelBadge);

  const titleEl = el('strong', 'rc-goal-title');
  const progressTrack = el('div', 'rc-path-progress');
  progressTrack.setAttribute('aria-hidden', 'true');
  const progressFill = el('div', 'rc-path-progress-fill');
  progressTrack.append(progressFill);

  const earnedEl = el('p', 'rc-goal-earned');
  earnedEl.setAttribute('role', 'status');
  earnedEl.hidden = true;

  const builtAnnouncement = el('p', 'rc-goal-built-note');
  builtAnnouncement.setAttribute('role', 'status');
  builtAnnouncement.hidden = true;

  const noteEl = el('p', 'rc-goal-boost');
  noteEl.hidden = true;

  summary.append(headRow, titleEl, progressTrack, earnedEl, builtAnnouncement, noteEl);

  const actions = el('div', 'rc-goal-actions');
  let activePathId: CraftPathId = 'house';
  let activeLevel = 0;

  const buildBtn = button('Build', () => callbacks.onBuild(activePathId, activeLevel), true);
  buildBtn.classList.add('rc-build-upgrade-btn');
  buildBtn.hidden = true;

  const changeBtn = button('Change build', callbacks.onChangeBuild);
  changeBtn.classList.add('rc-change-build-btn');

  actions.append(buildBtn, changeBtn);
  node.append(spriteWrap, summary, actions);

  function update(state: BuildGoalBarState) {
    const { progress, pathId, config, lastAward, justBuilt } = state;
    const path = getCraftPath(pathId);
    const level = progress.levels[pathId];
    const current = getItemLevel(pathId, level);
    const next = getNextItemLevel(pathId, level);
    const readiness = upgradeReadiness(progress, pathId);
    const affordable = Boolean(next && canUpgradePath(progress, pathId));
    const builtThis = Boolean(justBuilt && justBuilt.pathId === pathId && justBuilt.level === level);

    activePathId = pathId;
    activeLevel = level;
    node.dataset.path = pathId;
    node.dataset.ready = String(affordable);
    node.dataset.justBuilt = String(builtThis);

    const spriteLevel = builtThis ? level : (next ? next.level : level);
    spriteWrap.replaceChildren(renderItemArtwork(pathId, spriteLevel));

    pathBadge.textContent = path.label;
    levelBadge.textContent = `Level ${level}/${MAX_ITEM_LEVEL}`;

    if (next) {
      const parts = materialCatalog
        .filter(({ id }) => next.cost[id] > 0)
        .map(({ id, label }) => `${progress.materials[id]}/${next.cost[id]} ${label}`);
      titleEl.textContent = `${next.name} · ${parts.join(' · ')}`;
      progressTrack.hidden = false;
      progressFill.style.width = `${Math.round(readiness.ratio * 100)}%`;
      buildBtn.textContent = `Build ${next.name}`;
      buildBtn.hidden = !affordable;
      buildBtn.disabled = !affordable;
    } else {
      titleEl.textContent = `${current.name} · Max level`;
      progressTrack.hidden = true;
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
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        spriteWrap.querySelector('svg')?.animate(
          [
            { transform: 'scale(0.88)' },
            { transform: 'scale(1.08)', offset: 0.55 },
            { transform: 'scale(1)' },
          ],
          { duration: 360, easing: 'ease-out' },
        );
      }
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
