import { names as brandNames } from '../../shared/brand/names.ts';
import { createArcadeArtwork } from '../../shared/ui/arcade-artwork.ts';
import { button, el, segmentedOption } from '../../shared/ui/components.ts';
import { profileFigures, rhythmFigures, type InstrumentScope } from '../rhythm-walk/shared/figures.ts';
import {
  generationIssue,
  ingredients,
  selectedMeters,
  type GenerationSettings,
} from '../rhythm-walk/shared/generation.ts';
import { createRhythmGenerationControls } from '../rhythm-walk/shared/generation-controls.ts';
import { renderRhythmPattern, renderRhythmSymbol } from '../rhythm-walk/shared/notation.ts';
import { rhythmPresetPicker } from '../rhythm-walk/shared/preset-picker.ts';
import { customizeTeachingPreset } from '../rhythm-walk/shared/teaching-presets.ts';
import { renderItemArtwork } from './art/index.ts';
import {
  CRAFT_EXCLUDED_INGREDIENTS,
  craftConfigForPreset,
  craftConfigFromGeneration,
  craftConfigLabel,
  craftConfigMetersLabel,
  craftConfigToGeneration,
  effectiveConfigForBuildGoal,
  formatBuildGoalBoostNotice,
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
  upgradeReadiness,
  type CraftPathId,
  type CraftProgress,
} from './crafting.ts';
import type { CraftConfig, CraftPresetId } from './model.ts';
import { materialCatalog, renderMaterialIcon } from './rewards.ts';

const listenCopy = 'Build by ear first. Reveal clues whenever you need them.';
const excludedPreviewSet = new Set(CRAFT_EXCLUDED_INGREDIENTS);

export interface CraftPresetDialogOptions {
  readonly onApply: (config: CraftConfig) => void;
}

/** Reuse Uno234's preset & custom rhythm configurator dialog for Rhythm Craft. */
export function createCraftPresetDialog(options: CraftPresetDialogOptions) {
  const dialog = el('dialog', 'custom-exercise-dialog rc-preset-dialog');
  dialog.id = 'rc-preset-dialog';
  dialog.setAttribute('aria-labelledby', 'rc-preset-dialog-title');

  const header = el('div', 'custom-exercise-header');
  const title = el('h2', '', 'Choose rhythms');
  title.id = 'rc-preset-dialog-title';
  const closeX = button('×', () => {
    cancelAndClose();
  });
  closeX.setAttribute('aria-label', 'Cancel rhythm selection');
  header.append(title, closeX);

  let draftGen: GenerationSettings = craftConfigToGeneration(craftConfigForPreset('uno-1'));
  let draftDyn = false;
  let draftArt = false;
  let confirmed = false;

  const exprField = el('fieldset', 'segmented-field rc-expression-field');
  exprField.append(el('legend', '', 'Expression'));
  const exprSegments = el('div', 'segmented-options');
  const dynOpt = segmentedOption({
    label: 'Dynamics (p–f)',
    content: el('span', '', 'Dynamics'),
    type: 'checkbox',
    value: 'dynamics',
    checked: draftDyn,
    changed: input => {
      draftDyn = input.checked;
      draftGen = customizeTeachingPreset(draftGen);
      picker.refresh();
      renderDetails();
      updateConfirmState();
    },
  });
  dynOpt.input.dataset.craftExpression = 'dynamics';
  const artOpt = segmentedOption({
    label: 'Articulations (accent, staccato)',
    content: el('span', '', 'Articulations'),
    type: 'checkbox',
    value: 'articulations',
    checked: draftArt,
    changed: input => {
      draftArt = input.checked;
      draftGen = customizeTeachingPreset(draftGen);
      picker.refresh();
      renderDetails();
      updateConfirmState();
    },
  });
  artOpt.input.dataset.craftExpression = 'articulations';
  exprSegments.append(dynOpt.label, artOpt.label);
  exprField.append(exprSegments);

  const controls = createRhythmGenerationControls({
    initial: draftGen,
    includeMeasures: false,
    excludeIngredients: CRAFT_EXCLUDED_INGREDIENTS,
    extraFieldset: exprField,
    onChange: (next, customize) => {
      draftGen = customize ? customizeTeachingPreset(next) : next;
      picker.refresh();
      renderDetails();
      updateConfirmState();
    },
  });

  const details = el('details', 'rc-preset-details');
  details.dataset.levelDetails = '';
  details.append(el('summary', '', 'Recipe summary'));
  const detailsBody = el('div', 'setting-hint');
  details.append(detailsBody);

  function renderDetails() {
    const cfg = craftConfigFromGeneration(draftGen, { dynamics: draftDyn, articulations: draftArt });
    const meters = selectedMeters(draftGen).join(', ');
    const extras = [
      draftGen.ties && 'Ties',
      draftGen.syncopation && 'Syncopation',
      draftDyn && 'Dynamics',
      draftArt && 'Articulations',
    ].filter(Boolean);
    detailsBody.replaceChildren(
      el('p', '', `Selected: ${craftConfigLabel(cfg)} · 2 measures · Meters: ${meters}.`),
      el('p', '', `Expression & modifiers: ${extras.length ? extras.join(', ') : 'none'}.`),
      el(
        'p',
        '',
        `If an active ${brandNames.character} build needs Detail, Connectors, or Decor that a preset omits, puzzles automatically add the needed elements.`,
      ),
    );
  }

  const cancelBtn = button('Cancel', () => {
    cancelAndClose();
  });
  const confirmBtn = button(
    'Use preset',
    () => {
      if (generationIssue(draftGen) !== null) return;
      confirmed = true;
      const applied = craftConfigFromGeneration(draftGen, {
        dynamics: draftDyn,
        articulations: draftArt,
      });
      dialog.close();
      options.onApply(applied);
    },
    true,
  );

  function updateConfirmState() {
    confirmBtn.disabled = generationIssue(draftGen) !== null;
  }

  const picker = rhythmPresetPicker({
    editor: controls.node,
    details,
    current: () => draftGen,
    excludeIngredients: CRAFT_EXCLUDED_INGREDIENTS,
    recommendedId: 'uno-1',
    presetExtras: presetId => {
      const p = getCraftPreset(presetId as CraftPresetId);
      return [
        p.elements.dynamics && 'Dynamics',
        p.elements.articulations && 'Articulations',
      ].filter((v): v is string => Boolean(v));
    },
    choose: (id, scope: InstrumentScope) => {
      const nextCfg = craftConfigForPreset(id as CraftPresetId, scope);
      draftDyn = nextCfg.elements.dynamics;
      draftArt = nextCfg.elements.articulations;
      dynOpt.input.checked = draftDyn;
      artOpt.input.checked = draftArt;
      draftGen = craftConfigToGeneration(nextCfg);
      controls.sync(draftGen);
      renderDetails();
      updateConfirmState();
    },
  });

  const footer = el('div', 'rhythm-preset-footer');
  footer.append(cancelBtn, confirmBtn);

  dialog.append(header, picker.node, footer);

  let opener: HTMLElement | null = null;
  function cancelAndClose() {
    confirmed = false;
    dialog.close();
  }
  dialog.addEventListener('cancel', () => {
    confirmed = false;
  });
  dialog.addEventListener('close', () => {
    if (!confirmed && opener && opener.isConnected) {
      opener.focus();
    }
    opener = null;
  });

  return {
    dialog,
    open(config: CraftConfig) {
      opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      confirmed = false;
      draftDyn = config.elements.dynamics;
      draftArt = config.elements.articulations;
      dynOpt.input.checked = draftDyn;
      artOpt.input.checked = draftArt;
      draftGen = craftConfigToGeneration(config);
      controls.sync(draftGen);
      picker.open();
      renderDetails();
      updateConfirmState();
      dialog.showModal();
    },
  };
}

function renderLevelPreviewSymbols(config: CraftConfig): HTMLElement {
  const gen = craftConfigToGeneration(config);
  const row = el('div', 'rhythm-preset-symbols rc-level-preview-symbols');
  row.setAttribute('aria-hidden', 'true');
  const previews = gen.figureProfile
    ? profileFigures(gen.figureProfile).map(id => ({ label: id, events: rhythmFigures[id].events }))
    : ingredients
        .filter(i => gen.ingredients.includes(i.id) && !excludedPreviewSet.has(i.id))
        .map(i => ({ label: i.label, events: [i.event] }));
  for (const preview of previews.slice(0, 12)) {
    const symbol = el('span', 'rhythm-preset-symbol');
    symbol.title = preview.label;
    symbol.append(
      preview.events.length === 1
        ? renderRhythmSymbol(preview.events[0]!)
        : renderRhythmPattern(preview.events),
    );
    row.append(symbol);
  }
  return row;
}

export interface EntryConfiguratorState {
  readonly progress: CraftProgress;
  readonly entry: CraftEntryState;
  readonly config: CraftConfig;
  readonly activeGoalPath: CraftPathId;
  readonly assignedByTeacher: boolean;
  readonly synchronizedRound: boolean;
  readonly canReturnToPuzzle: boolean;
  /** Solo play only. Without it, setup has no melodic choice. */
  readonly melody?: { readonly enabled: boolean; readonly summary: string; readonly ready: boolean };
  /** Solo play only. Whether the next puzzle starts with its blueprint rolled up. */
  readonly listenFirst?: boolean;
}

export interface EntryConfiguratorCallbacks {
  readonly onSelectBuild: (pathId: CraftPathId) => void;
  readonly onOpenLevelChooser: () => void;
  readonly onStartBuilding: () => void;
  readonly onStartTutorial: () => void;
  readonly onBackToPuzzle: () => void;
  readonly onToggleMelody?: () => void;
  readonly onChangeNotes?: () => void;
  readonly onToggleListen?: () => void;
}

export function createEntryConfigurator(callbacks: EntryConfiguratorCallbacks) {
  const node = el('section', 'rc-entry-screen rc-configurator');
  node.setAttribute('aria-label', `Configure ${brandNames.craft} session`);

  let galleryEl: HTMLElement | null = null;
  let prevNavBtn: HTMLButtonElement | null = null;
  let nextNavBtn: HTMLButtonElement | null = null;

  function syncGalleryNav() {
    if (!galleryEl || !prevNavBtn || !nextNavBtn) return;
    const overflow = galleryEl.scrollWidth - galleryEl.clientWidth > 2;
    prevNavBtn.hidden = !overflow;
    nextNavBtn.hidden = !overflow;
    if (!overflow) return;
    prevNavBtn.disabled = galleryEl.scrollLeft <= 2;
    nextNavBtn.disabled = galleryEl.scrollLeft + galleryEl.clientWidth >= galleryEl.scrollWidth - 2;
  }

  window.addEventListener('resize', syncGalleryNav);

  function update(state: EntryConfiguratorState) {
    const returning = hasReturningSoloSession(state.entry) && !state.assignedByTeacher;
    const anyProgress =
      returning ||
      Object.values(state.progress.levels).some(lvl => lvl > 0) ||
      materialCatalog.some(m => state.progress.materials[m.id] > 0);
    const activeNext = getNextItemLevel(state.activeGoalPath, state.progress.levels[state.activeGoalPath]);
    const activeCurrent = getItemLevel(state.activeGoalPath, state.progress.levels[state.activeGoalPath]);
    const activeGoalLabel = activeNext ? activeNext.name : `${activeCurrent.name} (Max)`;

    // --- 1. Compact Welcome & Wallet Banner ---
    const welcome = el('section', 'card rc-entry-welcome');
    const foremanBox = el('div', 'rc-welcome-foreman');
    const art = createArcadeArtwork('rhythm-craft');
    art.classList.add('rc-foreman-art');
    const welcomeCopy = el('div', 'rc-welcome-copy');
    if (state.assignedByTeacher) {
      welcomeCopy.append(
        el('span', 'rc-continue-kicker', 'Classroom session'),
        el('h2', 'rc-welcome-title', 'Welcome back'),
        el('p', 'rc-welcome-sub', `Your teacher set the rhythm level. Pick what to build for ${brandNames.character}, then start.`),
      );
    } else if (anyProgress) {
      welcomeCopy.append(
        el('span', 'rc-continue-kicker', `Foreman ${brandNames.character}`),
        el('h2', 'rc-welcome-title', 'Welcome back'),
        el('p', 'rc-welcome-sub', 'Your saved build and rhythm level are ready below — adjust either or press Start building.'),
      );
    } else {
      welcomeCopy.append(
        el('span', 'rc-continue-kicker', `Foreman ${brandNames.character}`),
        el('h2', 'rc-welcome-title', `Build for ${brandNames.character}`),
        el('p', 'rc-welcome-sub', 'Pick a build below, choose your rhythm level, then start building.'),
      );
    }
    foremanBox.append(art, welcomeCopy);

    const welcomeRight = el('div', 'rc-welcome-side');
    const wallet = el('div', 'rc-build-wallet');
    wallet.setAttribute('aria-label', 'Your materials');
    for (const meta of materialCatalog) {
      const chip = el('span', 'rc-wallet-chip');
      chip.append(renderMaterialIcon(meta.id), `${meta.label} ${state.progress.materials[meta.id]}`);
      wallet.append(chip);
    }
    welcomeRight.append(wallet);
    if (state.canReturnToPuzzle) {
      const backBtn = button('← Back to puzzle', callbacks.onBackToPuzzle);
      backBtn.classList.add('rc-entry-back-btn');
      welcomeRight.append(backBtn);
    }
    welcome.append(foremanBox, welcomeRight);

    // --- 2. Adaptive Horizontal Build Gallery ---
    const gallerySection = el('section', 'card rc-gallery-section');
    gallerySection.setAttribute('aria-label', `Pick a build for ${brandNames.character}`);

    const galleryHead = el('div', 'rc-section-head');
    galleryHead.append(el('h3', 'rc-section-title', `Pick a build for ${brandNames.character}`));
    const navGroup = el('div', 'rc-gallery-nav');
    const prevBtn = button('‹', () => {
      gallery.scrollBy({ left: -Math.max(240, gallery.clientWidth * 0.72), behavior: 'smooth' });
    });
    prevBtn.classList.add('rc-gallery-arrow');
    prevBtn.setAttribute('aria-label', 'Scroll builds left');
    const nextBtn = button('›', () => {
      gallery.scrollBy({ left: Math.max(240, gallery.clientWidth * 0.72), behavior: 'smooth' });
    });
    nextBtn.classList.add('rc-gallery-arrow');
    nextBtn.setAttribute('aria-label', 'Scroll builds right');
    navGroup.append(prevBtn, nextBtn);
    galleryHead.append(navGroup);

    const gallery = el('div', 'rc-build-gallery');
    gallery.setAttribute('role', 'group');
    gallery.setAttribute('aria-label', 'Build options');
    galleryEl = gallery;
    prevNavBtn = prevBtn;
    nextNavBtn = nextBtn;
    gallery.addEventListener('scroll', syncGalleryNav, { passive: true });

    for (const path of craftPaths) {
      const level = state.progress.levels[path.id];
      const current = getItemLevel(path.id, level);
      const next = getNextItemLevel(path.id, level);
      const readiness = upgradeReadiness(state.progress, path.id);
      const readyToBuild = Boolean(next && canUpgradePath(state.progress, path.id));
      const inProgress = Boolean(next && (level > 0 || readiness.have > 0));
      const selected = path.id === state.activeGoalPath;

      const card = el('button', 'rc-build-card');
      card.type = 'button';
      card.dataset.path = path.id;
      card.dataset.level = String(level);
      card.dataset.selected = String(selected);
      card.dataset.inProgress = String(inProgress);
      card.dataset.ready = String(readyToBuild);
      card.dataset.maxed = String(!next);
      card.setAttribute('aria-pressed', String(selected));

      const top = el('div', 'rc-build-card-head');
      top.append(el('span', 'rc-path-category', path.label));
      if (readyToBuild) {
        top.append(el('span', 'rc-build-ready-pill', 'Ready to build!'));
      } else if (inProgress && next) {
        top.append(el('span', 'rc-build-progress-pill', `In progress · Lv ${level} → ${next.level}`));
      } else if (next) {
        top.append(el('span', 'rc-path-level', `Lv ${level} → ${next.level}`));
      } else {
        top.append(el('span', 'rc-path-level', `Max Lv ${MAX_ITEM_LEVEL}`));
      }

      const currStage = el('div', 'rc-build-stage-box');
      currStage.dataset.level = String(level);
      currStage.append(
        el('span', 'rc-build-stage-label', `Lv ${level}`),
        renderItemArtwork(path.id, level),
        el('strong', 'rc-build-item-name', current.name),
      );
      card.append(top, currStage);

      if (next) {
        const nextGoal = el('div', 'rc-build-next-goal');
        nextGoal.append(
          el('span', 'rc-build-next-label', `Next · Lv ${next.level}`),
          el('strong', 'rc-build-next-name', next.name),
        );
        card.append(nextGoal);
      } else {
        const completeBox = el('div', 'rc-build-max-box');
        completeBox.append(
          el('strong', '', 'Complete'),
          el('span', '', `All ${MAX_ITEM_LEVEL} built`),
        );
        card.append(completeBox);
      }

      if (next && inProgress) {
        const progressTrack = el('div', 'rc-path-progress');
        progressTrack.setAttribute('aria-hidden', 'true');
        const fill = el('div', 'rc-path-progress-fill');
        fill.style.width = `${Math.round(readiness.ratio * 100)}%`;
        progressTrack.append(fill);
        card.append(progressTrack);
      }

      if (next) {
        const costRow = el('div', 'rc-build-cost');
        for (const meta of materialCatalog) {
          const cost = next.cost[meta.id];
          if (!cost) continue;
          const owned = state.progress.materials[meta.id];
          const chip = el('span', 'rc-item-price');
          chip.dataset.ready = String(owned >= cost);
          chip.append(renderMaterialIcon(meta.id), `${meta.label} ${owned}/${cost}`);
          costRow.append(chip);
        }
        card.append(costRow);
      }

      const costText = next
        ? materialCatalog
            .filter(m => next.cost[m.id] > 0)
            .map(m => `${m.label} ${state.progress.materials[m.id]} of ${next.cost[m.id]}`)
            .join(', ')
        : 'Max level complete';
      card.setAttribute(
        'aria-label',
        `${path.label}: ${current.name}${next ? ` (Level ${level}) to ${next.name} (Level ${next.level}). Need ${costText}` : '. Max level complete'}`,
      );

      card.addEventListener('click', () => callbacks.onSelectBuild(path.id));
      gallery.append(card);
    }

    gallerySection.append(galleryHead, gallery);

    // --- 3. Rhythm Level Preview + Action Trigger (Reusing Uno234 Picker) ---
    const levelSection = el('section', 'card rc-level-section');
    levelSection.setAttribute('aria-label', 'Choose your rhythm level');
    const levelHead = el('div', 'rc-section-head');
    levelHead.append(
      el('h3', 'rc-section-title', state.assignedByTeacher ? 'Assigned rhythm level' : 'Choose your rhythm level'),
    );

    const melody = state.melody;
    const modes = el('div', 'rc-mode-toggles ui-controls');
    const mode = (label: string, on: boolean, title: string, change: (() => void) | undefined) => {
      const toggle = button(label, change);
      toggle.classList.replace('control', 'ui-control');
      toggle.classList.add('rc-mode-toggle');
      toggle.setAttribute('aria-pressed', String(on));
      toggle.title = title;
      modes.append(toggle);
      return toggle;
    };
    if (state.listenFirst !== undefined) {
      mode('Listen First', state.listenFirst, `Optional. ${listenCopy}`, callbacks.onToggleListen).classList.add('rc-listen-toggle');
    }
    if (melody) mode('Melodic mode', melody.enabled, 'Optional: place each note at its pitch, too', callbacks.onToggleMelody).classList.add('rc-melody-toggle');
    if (modes.childElementCount) levelHead.append(modes);

    const levelLabel = craftConfigLabel(state.config);
    const metersLabel = craftConfigMetersLabel(state.config);
    const showRecommendedBadge = state.config.presetId === 'uno-1' && !state.config.generation;

    const previewEl = state.assignedByTeacher
      ? el('div', 'rc-level-preview-card is-locked')
      : el('button', 'rc-level-preview-card');
    if (previewEl instanceof HTMLButtonElement) {
      previewEl.type = 'button';
      previewEl.setAttribute(
        'aria-label',
        `Choose your rhythm level: ${levelLabel}, ${metersLabel}. Click to change rhythm level.`,
      );
      previewEl.addEventListener('click', callbacks.onOpenLevelChooser);
    }

    const previewTop = el('div', 'rc-level-preview-top');
    const titleGroup = el('div', 'rc-level-title-group');
    titleGroup.append(el('strong', 'rc-level-name', levelLabel));
    if (showRecommendedBadge) {
      titleGroup.append(el('span', 'rc-level-badge', 'Good first choice'));
    }
    titleGroup.append(el('span', 'rc-level-meter', metersLabel));
    const rightCue = state.assignedByTeacher
      ? el('span', 'rc-assigned-pill', 'Assigned by teacher')
      : el('span', 'rc-level-change-cue', 'Change level');
    previewTop.append(titleGroup, rightCue);

    const symbolsPreview = renderLevelPreviewSymbols(state.config);
    const gen = craftConfigToGeneration(state.config);
    const featurePills = [
      gen.ties && 'Ties',
      gen.syncopation && 'Syncopation',
      gen.allowUnintuitiveNotation && 'Unusual notation',
      state.config.elements.dynamics && 'Dynamics (p–f)',
      state.config.elements.articulations && 'Articulations',
    ].filter((v): v is string => Boolean(v));

    previewEl.append(previewTop, symbolsPreview);
    if (featurePills.length > 0) {
      const featuresRow = el('div', 'rc-level-features');
      for (const label of featurePills) {
        featuresRow.append(el('span', 'rc-feature-pill', label));
      }
      previewEl.append(featuresRow);
    }

    levelSection.append(levelHead, previewEl);
    if (state.listenFirst) levelSection.append(el('p', 'rc-listen-copy', listenCopy));

    if (melody?.enabled) {
      const notesRow = el('div', 'rc-melody-notes ui-controls');
      const copy = el('p', 'rc-melody-notes-copy');
      copy.append(el('strong', '', 'Your notes'), el('span', '', melody.summary));
      const change = button('Change notes', callbacks.onChangeNotes);
      change.classList.replace('control', 'ui-control');
      change.classList.add('rc-melody-change');
      change.disabled = !melody.ready;
      notesRow.append(copy, change);
      levelSection.append(notesRow);
    }

    if (!state.synchronizedRound && activeNext) {
      const adaptation = effectiveConfigForBuildGoal(state.config, state.progress, state.activeGoalPath);
      const boostText = formatBuildGoalBoostNotice(activeNext.name, adaptation);
      if (boostText) {
        const boostNote = el('p', 'rc-boost-note', boostText);
        boostNote.setAttribute('role', 'status');
        levelSection.append(boostNote);
      }
    } else if (state.synchronizedRound && activeNext) {
      const unsupplied = unsuppliedMissingMaterials(state.progress, state.activeGoalPath, state.config);
      if (unsupplied.length > 0) {
        const needNames = unsupplied.map(id => materialCatalog.find(m => m.id === id)!.label).join(' & ');
        levelSection.append(
          el(
            'p',
            'rc-boost-note is-round-info',
            `This teacher round uses ${levelLabel} without ${needNames} needed for ${activeNext.name}.`,
          ),
        );
      }
    }

    // --- 4. Bottom Action Bar: Tutorial or Start Building ---
    const actionBar = el('section', 'card rc-entry-actions');
    const summary = el('p', 'rc-entry-summary', `Ready: ${activeGoalLabel} · ${levelLabel} (${metersLabel})${melody?.enabled ? ' · Melodic' : ''}${state.listenFirst ? ' · Listen First' : ''}`);
    const ctaGroup = el('div', 'rc-entry-cta-group');
    const tutorialBtn = button('Tutorial', callbacks.onStartTutorial);
    tutorialBtn.classList.add('rc-tutorial-btn');
    if (!anyProgress && !state.entry.walkthroughDismissed) {
      tutorialBtn.dataset.recommended = 'true';
    }
    const startBtn = button('Start building', callbacks.onStartBuilding, true);
    startBtn.classList.add('rc-start-btn');
    ctaGroup.append(tutorialBtn, startBtn);
    actionBar.append(summary, ctaGroup);

    node.replaceChildren(welcome, gallerySection, levelSection, actionBar);

    requestAnimationFrame(() => {
      syncGalleryNav();
      const selectedCard = gallery.querySelector<HTMLElement>(`.rc-build-card[data-path="${state.activeGoalPath}"]`);
      if (selectedCard && gallery.scrollWidth > gallery.clientWidth + 2) {
        selectedCard.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    });
  }

  return {
    node,
    update,
    dispose() {
      window.removeEventListener('resize', syncGalleryNav);
    },
  };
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
    el('span', 'rc-foreman-name', `Foreman ${brandNames.character}`),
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
