import { createArcadeArtwork } from '../../shared/ui/arcade-artwork.ts';
import { button, el } from '../../shared/ui/components.ts';
import { renderItemArtwork } from './art/index.ts';
import {
  configSuppliedMaterials,
  craftPresets,
  formatPresetRestrictionNotice,
  getCraftPreset,
  hasReturningSoloSession,
  unsuppliedMissingMaterials,
  type CraftEntryState,
} from './config.ts';
import {
  canUpgradePath,
  craftPaths,
  getItemLevel,
  getNextItemLevel,
  MAX_ITEM_LEVEL,
  type CraftPathId,
  type CraftProgress,
} from './crafting.ts';
import type { CraftConfig, CraftPresetId } from './model.ts';
import { materialCatalog, renderMaterialIcon } from './rewards.ts';
import { pieceMetadata, renderPieceIcon } from './symbols.ts';

function formatUpgradeGoalSummary(progress: CraftProgress, pathId: CraftPathId): string {
  const level = progress.levels[pathId];
  const current = getItemLevel(pathId, level);
  const next = getNextItemLevel(pathId, level);
  if (!next) return `${current.name} · Max level`;
  const parts = materialCatalog
    .filter(({ id }) => next.cost[id] > 0)
    .map(({ id, label }) => `${progress.materials[id]}/${next.cost[id]} ${label}`);
  return `${next.name} · ${parts.join(' · ')}`;
}

function renderEntrySteps(
  active: 'level' | 'build',
  options?: { readonly assignedPresetName?: string },
): HTMLElement {
  const nav = el('nav', 'rc-entry-steps');
  nav.setAttribute('aria-label', 'Setup steps');
  const step1 = el(
    'span',
    'rc-step-pill',
    options?.assignedPresetName ? `1. ${options.assignedPresetName} (Assigned)` : '1. Rhythm level',
  );
  step1.dataset.state = active === 'level' ? 'current' : 'done';
  const arrow1 = el('span', 'rc-step-sep', '→');
  arrow1.setAttribute('aria-hidden', 'true');
  const step2 = el('span', 'rc-step-pill', '2. Build');
  step2.dataset.state = active === 'build' ? 'current' : 'upcoming';
  const arrow2 = el('span', 'rc-step-sep', '→');
  arrow2.setAttribute('aria-hidden', 'true');
  const step3 = el('span', 'rc-step-pill', '3. First puzzle');
  step3.dataset.state = 'upcoming';
  nav.append(step1, arrow1, step2, arrow2, step3);
  return nav;
}

export interface LevelPickerState {
  readonly progress: CraftProgress;
  readonly entry: CraftEntryState;
  readonly currentPresetId: CraftPresetId;
  readonly canReturnToPuzzle: boolean;
  readonly isTeacher: boolean;
}

export interface LevelPickerCallbacks {
  readonly onSelectPreset: (presetId: CraftPresetId) => void;
  readonly onContinueBuilding: () => void;
  readonly onChangeBuildFromReturn: () => void;
  readonly onBackToPuzzle: () => void;
}

export function createLevelPicker(callbacks: LevelPickerCallbacks) {
  const node = el('section', 'rc-entry-screen rc-level-picker');
  node.setAttribute('aria-label', 'Choose your rhythm level');

  function renderPresetCard(presetId: CraftPresetId, selectedId: CraftPresetId): HTMLButtonElement {
    const preset = getCraftPreset(presetId);
    const supplied = configSuppliedMaterials({
      presetId: preset.id,
      meter: 'auto',
      elements: preset.elements,
    });
    const suppliedMeta = materialCatalog.filter(m => supplied[m.id]);

    const card = el('button', 'rc-level-card');
    card.type = 'button';
    card.dataset.preset = preset.id;
    card.dataset.group = preset.group;
    card.dataset.selected = String(preset.id === selectedId);
    if (preset.recommendedFirst) card.dataset.recommended = 'true';

    const ariaParts = [
      preset.name,
      ...(preset.recommendedFirst ? ['Good first choice'] : []),
      preset.metersLabel,
      preset.shortDescription,
      `Earns ${suppliedMeta.map(m => m.label).join(', ')}`,
    ];
    card.setAttribute('aria-label', ariaParts.join('. '));

    const head = el('div', 'rc-level-card-head');
    const titleGroup = el('div', 'rc-level-title-group');
    titleGroup.append(el('strong', 'rc-level-name', preset.name));
    if (preset.recommendedFirst) {
      titleGroup.append(el('span', 'rc-level-badge', 'Good first choice'));
    }
    const meterBadge = el('span', 'rc-level-meter', preset.metersLabel);
    head.append(titleGroup, meterBadge);

    const symbolsRow = el('div', 'rc-level-symbols');
    symbolsRow.setAttribute('aria-hidden', 'true');
    for (const key of preset.previewPieces) {
      const chip = el('span', 'rc-level-symbol-chip');
      chip.title = pieceMetadata(key).label;
      chip.append(renderPieceIcon(key));
      symbolsRow.append(chip);
    }

    const desc = el('p', 'rc-level-desc', preset.shortDescription);

    const materialsRow = el('div', 'rc-level-materials');
    for (const meta of suppliedMeta) {
      const pill = el('span', 'rc-level-material-pill');
      pill.append(renderMaterialIcon(meta.id), meta.label);
      materialsRow.append(pill);
    }

    card.append(head, symbolsRow, desc, materialsRow);
    card.addEventListener('click', () => callbacks.onSelectPreset(preset.id));
    return card;
  }

  function update(state: LevelPickerState) {
    const children: HTMLElement[] = [];

    if (!state.isTeacher && !state.canReturnToPuzzle) {
      children.push(renderEntrySteps('level'));
    }

    if (!state.isTeacher && !state.canReturnToPuzzle && hasReturningSoloSession(state.entry)) {
      const savedPreset = getCraftPreset(state.entry.presetId);
      const goalPath = state.entry.buildGoal;
      const pathDef = craftPaths.find(p => p.id === goalPath)!;
      const currentLevel = state.progress.levels[goalPath];
      const next = getNextItemLevel(goalPath, currentLevel);
      const spriteLevel = next ? next.level : currentLevel;
      const readyToBuild = Boolean(next && canUpgradePath(state.progress, goalPath));

      const continueCard = el('section', 'card rc-continue-card');
      continueCard.setAttribute('aria-label', 'Continue building');

      const artWrap = el('div', 'rc-continue-art');
      artWrap.append(renderItemArtwork(goalPath, spriteLevel));

      const info = el('div', 'rc-continue-info');
      const kicker = el('span', 'rc-continue-kicker', 'Welcome back');
      const title = el('h2', 'rc-continue-title', `${pathDef.label}: ${formatUpgradeGoalSummary(state.progress, goalPath)}`);
      const meta = el(
        'p',
        'rc-continue-meta',
        `Rhythm level: ${savedPreset.name} (${savedPreset.metersLabel})${readyToBuild ? ' · Upgrade ready to build!' : ''}`,
      );
      info.append(kicker, title, meta);

      const actions = el('div', 'rc-continue-actions');
      const continueBtn = button('Continue building', callbacks.onContinueBuilding, true);
      continueBtn.classList.add('rc-continue-btn');
      const changeBuildBtn = button('Change build', callbacks.onChangeBuildFromReturn);
      const changeLevelBtn = button('Change rhythm level', () => {
        const target =
          node.querySelector<HTMLButtonElement>(`.rc-level-card[data-preset="${savedPreset.id}"]`) ??
          node.querySelector<HTMLButtonElement>('.rc-level-card');
        target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target?.focus();
      });
      actions.append(continueBtn, changeBuildBtn, changeLevelBtn);

      continueCard.append(artWrap, info, actions);
      children.push(continueCard);
    }

    const panel = el('section', 'card rc-entry-card');
    const header = el('div', 'rc-entry-header');
    const titleWrap = el('div', 'rc-entry-title-wrap');
    titleWrap.append(
      el('h2', 'rc-entry-title', 'Choose your rhythm level'),
      el('p', 'rc-entry-subtitle', 'Each level sets the notes, rests, meters, and musical markings in your puzzles.'),
    );
    header.append(titleWrap);
    if (state.canReturnToPuzzle) {
      const backBtn = button('← Back to puzzle', callbacks.onBackToPuzzle);
      backBtn.classList.add('rc-entry-back-btn');
      header.append(backBtn);
    }

    const unoGrid = el('div', 'rc-level-grid');
    for (const preset of craftPresets.filter(p => p.group === 'uno')) {
      unoGrid.append(renderPresetCard(preset.id, state.currentPresetId));
    }

    const uilGroup = el('section', 'rc-uil-group');
    uilGroup.setAttribute('aria-label', 'UIL practice');
    const uilHead = el('div', 'rc-uil-head');
    uilHead.append(
      el('h3', 'rc-uil-title', 'UIL practice'),
      el('p', 'rc-uil-subtitle', 'Texas UIL sight-reading rhythm figures (no ties).'),
    );
    const uilGrid = el('div', 'rc-uil-grid');
    for (const preset of craftPresets.filter(p => p.group === 'uil')) {
      uilGrid.append(renderPresetCard(preset.id, state.currentPresetId));
    }
    uilGroup.append(uilHead, uilGrid);

    panel.append(header, unoGrid, uilGroup);
    children.push(panel);
    node.replaceChildren(...children);
  }

  return { node, update };
}

export interface BuildPickerState {
  readonly progress: CraftProgress;
  readonly config: CraftConfig;
  readonly activeGoalPath: CraftPathId;
  readonly assignedByTeacher: boolean;
  readonly canReturnToPuzzle: boolean;
}

export interface BuildPickerCallbacks {
  readonly onSelectBuild: (pathId: CraftPathId) => void;
  readonly onBackToLevel: () => void;
  readonly onBackToPuzzle: () => void;
}

export function createBuildPicker(callbacks: BuildPickerCallbacks) {
  const node = el('section', 'rc-entry-screen rc-build-picker');
  node.setAttribute('aria-label', 'Pick an upgrade for Uno');

  function update(state: BuildPickerState) {
    const preset = getCraftPreset(state.config.presetId);
    const children: HTMLElement[] = [
      renderEntrySteps(
        'build',
        state.assignedByTeacher ? { assignedPresetName: preset.name } : undefined,
      ),
    ];

    const panel = el('section', 'card rc-entry-card');
    const header = el('div', 'rc-entry-header');
    const navRow = el('div', 'rc-entry-nav');
    if (state.assignedByTeacher) {
      navRow.append(el('span', 'rc-assigned-pill', `Assigned level: ${preset.name} (${preset.metersLabel})`));
    } else {
      const changeLevelBtn = button('← Change rhythm level', callbacks.onBackToLevel);
      changeLevelBtn.classList.add('rc-entry-back-btn');
      navRow.append(changeLevelBtn);
    }
    if (state.canReturnToPuzzle) {
      const backToPuzzleBtn = button('← Back to puzzle', callbacks.onBackToPuzzle);
      backToPuzzleBtn.classList.add('rc-entry-back-btn');
      navRow.append(backToPuzzleBtn);
    }

    const titleWrap = el('div', 'rc-entry-title-wrap');
    titleWrap.append(
      el('h2', 'rc-entry-title', 'Pick an upgrade for Uno'),
      el('p', 'rc-entry-subtitle', `Level: ${preset.name} (${preset.metersLabel}) · Choose what you want to build next.`),
    );

    const walletStrip = el('div', 'rc-build-wallet');
    walletStrip.setAttribute('aria-label', 'Your materials');
    for (const meta of materialCatalog) {
      const chip = el('span', 'rc-wallet-chip');
      chip.append(renderMaterialIcon(meta.id), `${meta.label} ${state.progress.materials[meta.id]}`);
      walletStrip.append(chip);
    }

    header.append(navRow, titleWrap, walletStrip);

    const grid = el('div', 'rc-build-grid');
    for (const path of craftPaths) {
      const level = state.progress.levels[path.id];
      const current = getItemLevel(path.id, level);
      const next = getNextItemLevel(path.id, level);
      const readyToBuild = Boolean(next && canUpgradePath(state.progress, path.id));
      const unsupplied = unsuppliedMissingMaterials(state.progress, path.id, state.config);
      const warningText = formatPresetRestrictionNotice(state.config.presetId, unsupplied);

      const card = el('button', 'rc-build-card');
      card.type = 'button';
      card.dataset.path = path.id;
      card.dataset.level = String(level);
      card.dataset.selected = String(path.id === state.activeGoalPath);
      card.dataset.ready = String(readyToBuild);
      card.dataset.maxed = String(!next);
      card.dataset.restricted = String(unsupplied.length > 0);

      const top = el('div', 'rc-build-card-head');
      top.append(el('span', 'rc-path-category', path.label));
      const badges = el('div', 'rc-build-badges');
      if (readyToBuild) {
        badges.append(el('span', 'rc-build-ready-pill', 'Ready to build!'));
      }
      badges.append(el('span', 'rc-path-level', `Level ${level}/${MAX_ITEM_LEVEL}`));
      top.append(badges);

      const compare = el('div', 'rc-build-compare');
      const currFigure = el('div', 'rc-build-stage-box');
      currFigure.append(
        el('span', 'rc-build-stage-label', 'Current'),
        renderItemArtwork(path.id, level),
        el('strong', 'rc-build-item-name', current.name),
      );
      compare.append(currFigure);

      if (next) {
        const arrow = el('span', 'rc-build-arrow', '→');
        arrow.setAttribute('aria-hidden', 'true');
        const nextFigure = el('div', 'rc-build-stage-box is-next');
        nextFigure.append(
          el('span', 'rc-build-stage-label', 'Next upgrade'),
          renderItemArtwork(path.id, next.level),
          el('strong', 'rc-build-item-name', next.name),
        );
        compare.append(arrow, nextFigure);
      } else {
        const completeBox = el('div', 'rc-build-max-box');
        completeBox.append(
          el('strong', '', 'Max level complete'),
          el('span', '', `All ${MAX_ITEM_LEVEL} upgrades built!`),
        );
        compare.append(completeBox);
      }

      const costRow = el('div', 'rc-build-cost');
      if (next) {
        for (const meta of materialCatalog) {
          const cost = next.cost[meta.id];
          if (!cost) continue;
          const owned = state.progress.materials[meta.id];
          const chip = el('span', 'rc-item-price');
          chip.dataset.ready = String(owned >= cost);
          chip.append(renderMaterialIcon(meta.id), `${meta.label} ${owned}/${cost}`);
          costRow.append(chip);
        }
      }

      const costSummaryText = next
        ? materialCatalog
            .filter(m => next.cost[m.id] > 0)
            .map(m => `${m.label} ${state.progress.materials[m.id]}/${next.cost[m.id]}`)
            .join(', ')
        : 'Max level complete';
      card.setAttribute(
        'aria-label',
        `${path.label}: ${current.name}${next ? ` to ${next.name}. Cost: ${costSummaryText}` : '. Max level complete'}${warningText ? `. ${warningText}` : ''}`,
      );

      card.append(top, compare, costRow);

      if (warningText) {
        const warn = el('p', 'rc-build-warning', warningText);
        card.append(warn);
      }

      card.addEventListener('click', () => callbacks.onSelectBuild(path.id));
      grid.append(card);
    }

    panel.append(header, grid);
    children.push(panel);
    node.replaceChildren(...children);
  }

  return { node, update };
}

export interface WalkthroughCallbacks {
  readonly onStart: () => void;
  readonly onSkip: () => void;
}

export function createWalkthroughPanel(callbacks: WalkthroughCallbacks) {
  const node = el('aside', 'card rc-walkthrough-panel');
  node.setAttribute('aria-label', 'How to play');

  const header = el('div', 'rc-walkthrough-head');
  const art = createArcadeArtwork('rhythm-craft');
  art.classList.add('rc-foreman-art');
  const copy = el('div', 'rc-walkthrough-copy');
  copy.append(
    el('span', 'rc-foreman-name', 'Foreman Uno'),
    el('h2', 'rc-walkthrough-title', 'How to play'),
  );
  header.append(art, copy);

  const steps = el('ol', 'rc-walkthrough-steps');
  for (const text of [
    'Listen to the blueprint.',
    'Place pieces to match it.',
    'Submit to earn materials.',
  ]) {
    steps.append(el('li', '', text));
  }

  const demoNote = el('p', 'rc-walkthrough-demo-note');

  const actions = el('div', 'rc-walkthrough-actions');
  const startBtn = button('Start puzzle', callbacks.onStart, true);
  startBtn.classList.add('rc-walkthrough-start');
  const skipBtn = button('Skip', callbacks.onSkip);
  skipBtn.classList.add('rc-walkthrough-skip');
  actions.append(startBtn, skipBtn);

  node.append(header, steps, demoNote, actions);

  return {
    node,
    startBtn,
    updateDemo(text: string) {
      demoNote.textContent = text;
    },
  };
}
