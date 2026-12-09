import { button, el } from '../../shared/ui/components.ts';
import { renderItemArtwork } from './art/index.ts';
import {
  canUpgradePath,
  craftPaths,
  getCraftPath,
  getItemLevel,
  getNextItemLevel,
  MAX_ITEM_LEVEL,
  missingMaterialsForUpgrade,
  upgradeReadiness,
  type CraftPathId,
  type CraftProgress,
} from './crafting.ts';
import type { CraftElementsConfig } from './model.ts';
import { materialCatalog, renderMaterialIcon } from './rewards.ts';

export interface WorkshopUpgradeNotice {
  readonly pathId: CraftPathId;
  readonly level: number;
}

export function createWorkshop(onUpgrade: (pathId: CraftPathId, expectedLevel: number) => void) {
  const node = el('section', 'card rc-workshop');
  node.setAttribute('aria-label', 'Uno’s Workshop');
  node.dataset.view = 'overview';

  let selectedPath: CraftPathId | null = null;
  let lastProgress: CraftProgress | null = null;
  let lastElements: CraftElementsConfig | null = null;
  let renderedViewKey = '';

  function selectPath(pathId: CraftPathId) {
    selectedPath = pathId;
    if (lastProgress && lastElements) {
      render(lastProgress, lastElements);
      node.querySelector<HTMLButtonElement>('.rc-workshop-back')?.focus();
    }
  }

  function returnToOverview(focusPathId?: CraftPathId) {
    const previous = focusPathId ?? selectedPath ?? undefined;
    selectedPath = null;
    if (lastProgress && lastElements) {
      render(lastProgress, lastElements);
      if (previous) {
        node.querySelector<HTMLButtonElement>(`.rc-path-card[data-path="${previous}"]`)?.focus();
      }
    }
  }

  function renderOverview(progress: CraftProgress) {
    const focusedCard =
      document.activeElement instanceof HTMLElement && node.contains(document.activeElement)
        ? document.activeElement.closest<HTMLElement>('.rc-path-card')?.dataset.path
        : undefined;

    node.dataset.view = 'overview';
    delete node.dataset.path;

    const header = el('div', 'rc-workshop-top');
    const heading = el('h2', 'rc-stage-title', 'Uno’s Workshop');
    const subtitle = el('p', 'rc-workshop-subtitle', 'Choose an item to build and upgrade');
    header.append(heading, subtitle);

    const grid = el('div', 'rc-path-grid');
    for (const path of craftPaths) {
      const level = progress.levels[path.id];
      const current = getItemLevel(path.id, level);
      const next = getNextItemLevel(path.id, level);
      const readiness = upgradeReadiness(progress, path.id);

      const card = el('button', 'rc-path-card');
      card.type = 'button';
      card.dataset.path = path.id;
      card.dataset.level = String(level);
      card.dataset.ready = String(readiness.ready);
      card.dataset.maxed = String(readiness.maxed);

      const statusText = readiness.maxed
        ? 'Max level · Complete'
        : readiness.ready
          ? `Ready · ${next!.name}`
          : `Next: ${next!.name} (${readiness.have}/${readiness.total})`;
      const ctaText = readiness.maxed
        ? 'View item →'
        : readiness.ready
          ? 'Upgrade ready →'
          : 'Select to upgrade →';

      card.setAttribute(
        'aria-label',
        `${path.label}: ${current.name}, Level ${level} of ${MAX_ITEM_LEVEL}. ${statusText}. ${ctaText}`,
      );

      const top = el('div', 'rc-path-card-head');
      const category = el('span', 'rc-path-category', path.label);
      const levelBadge = el('span', 'rc-path-level', `Level ${level}`);
      top.append(category, levelBadge);

      const artBox = el('div', 'rc-path-art');
      artBox.append(renderItemArtwork(path.id, level));

      const name = el('strong', 'rc-path-name', current.name);

      const progressWrap = el('div', 'rc-path-progress-wrap');
      if (!readiness.maxed) {
        const track = el('div', 'rc-path-progress');
        track.setAttribute('aria-hidden', 'true');
        const fill = el('div', 'rc-path-progress-fill');
        fill.style.width = `${Math.round(readiness.ratio * 100)}%`;
        track.append(fill);
        progressWrap.append(track);
      }
      const status = el('span', 'rc-path-status', statusText);
      progressWrap.append(status);

      const cta = el('span', 'rc-path-cta', ctaText);

      card.append(top, artBox, name, progressWrap, cta);
      card.addEventListener('click', () => selectPath(path.id));
      grid.append(card);
    }

    node.replaceChildren(header, grid);
    if (focusedCard) {
      node.querySelector<HTMLButtonElement>(`.rc-path-card[data-path="${focusedCard}"]`)?.focus();
    }
    renderedViewKey = `overview:${craftPaths.map(p => progress.levels[p.id]).join(',')}`;
  }

  function renderDetail(
    pathId: CraftPathId,
    progress: CraftProgress,
    elements: CraftElementsConfig,
    justBuilt?: WorkshopUpgradeNotice,
  ) {
    const path = getCraftPath(pathId);
    const level = progress.levels[pathId];
    const current = getItemLevel(pathId, level);
    const next = getNextItemLevel(pathId, level);

    node.dataset.view = 'detail';
    node.dataset.path = pathId;

    const structureKey = `detail:${pathId}:${level}`;
    if (renderedViewKey !== structureKey) {
      const header = el('div', 'rc-workshop-header');
      const backBtn = button('← All items', () => returnToOverview(pathId));
      backBtn.classList.add('rc-workshop-back');
      const heading = el('h2', 'rc-stage-title', path.label);
      const levelPill = el('span', 'rc-detail-level', `Level ${level} of ${MAX_ITEM_LEVEL}`);
      header.append(backBtn, heading, levelPill);

      const body = el('div', 'rc-detail-body');

      // Left column: current crafted item
      const currentCol = el('div', 'rc-item-current');
      const stage = el('div', 'rc-item-stage');
      stage.append(renderItemArtwork(pathId, level));
      const caption = el('p', 'rc-item-caption', `${current.name} · Level ${level} of ${MAX_ITEM_LEVEL}`);
      const desc = el('p', 'rc-item-desc', current.description);
      const pips = el('div', 'rc-level-pips');
      pips.setAttribute('aria-label', `Progress: Level ${level} of ${MAX_ITEM_LEVEL}`);
      for (let i = 0; i <= MAX_ITEM_LEVEL; i++) {
        const pipInfo = getItemLevel(pathId, i);
        const pip = el('span', 'rc-level-pip');
        pip.dataset.level = String(i);
        pip.dataset.filled = String(i <= level);
        pip.dataset.current = String(i === level);
        pip.title = `Level ${i}: ${pipInfo.name}`;
        pips.append(pip);
      }
      currentCol.append(stage, caption, desc, pips);

      // Right column: next upgrade details & action
      const recipeCol = el('div', 'rc-item-recipe');
      if (next) {
        const recipeHeader = el('div', 'rc-item-recipe-header');
        const nextPreview = el('div', 'rc-item-preview');
        nextPreview.append(renderItemArtwork(pathId, next.level));
        const copy = el('div', 'rc-item-recipe-copy');
        copy.append(
          el('h3', '', `Next · Level ${next.level}: ${next.name}`),
          el('p', '', next.description),
        );
        recipeHeader.append(nextPreview, copy);

        const prices = el('div', 'rc-item-prices');
        const missing = el('p', 'rc-item-missing');
        const hints = el('p', 'rc-item-hints');
        const upgradeBtn = button(`Upgrade to ${next.name}`, () => onUpgrade(pathId, level), true);
        upgradeBtn.classList.add('rc-upgrade-btn');
        const announcement = el('p', 'rc-item-announcement');
        announcement.setAttribute('role', 'status');

        recipeCol.append(recipeHeader, prices, missing, hints, upgradeBtn, announcement);
      } else {
        const completeCopy = el('div', 'rc-item-complete');
        completeCopy.append(
          el('h3', '', `${current.name} complete!`),
          el('p', '', `You built all ${MAX_ITEM_LEVEL} upgrades for ${path.label}.`),
        );
        const chooseAnother = button('Choose another item', () => returnToOverview(pathId));
        chooseAnother.classList.add('rc-choose-another-btn');
        const announcement = el('p', 'rc-item-announcement');
        announcement.setAttribute('role', 'status');
        recipeCol.append(completeCopy, chooseAnother, announcement);
      }

      body.append(currentCol, recipeCol);
      node.replaceChildren(header, body);
      renderedViewKey = structureKey;
    }

    // Update dynamic affordability, missing materials, hints, and upgrade announcement in place
    const prices = node.querySelector<HTMLElement>('.rc-item-prices');
    const missingEl = node.querySelector<HTMLElement>('.rc-item-missing');
    const hintsEl = node.querySelector<HTMLElement>('.rc-item-hints');
    const upgradeBtn = node.querySelector<HTMLButtonElement>('.rc-upgrade-btn');
    const announcement = node.querySelector<HTMLElement>('.rc-item-announcement');

    const builtThis = Boolean(justBuilt && justBuilt.pathId === pathId && justBuilt.level === level);
    if (announcement && builtThis) {
      announcement.textContent = `${current.name} built — Level ${level} of ${MAX_ITEM_LEVEL}!`;
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        node.querySelector('.rc-item-stage svg')?.animate(
          [
            { transform: 'scale(0.9)' },
            { transform: 'scale(1.06)', offset: 0.55 },
            { transform: 'scale(1)' },
          ],
          { duration: 360, easing: 'ease-out' },
        );
      }
    } else if (announcement && !builtThis) {
      announcement.textContent = '';
    }

    if (next && prices && missingEl && hintsEl && upgradeBtn) {
      const { materials } = progress;
      const missingCounts = missingMaterialsForUpgrade(progress, pathId);
      const missingParts: string[] = [];
      const tips: string[] = [];
      prices.replaceChildren();

      for (const { id, label, sourceLabel } of materialCatalog) {
        const cost = next.cost[id];
        if (!cost) continue;
        const item = el('span', 'rc-item-price');
        const ready = materials[id] >= cost;
        item.dataset.ready = String(ready);
        item.title = `${materials[id]} ${label} available, ${cost} needed. Earn from ${sourceLabel.toLowerCase()}.`;
        item.append(renderMaterialIcon(id), `${label} ${materials[id]}/${cost}`);
        prices.append(item);

        if (!ready) {
          missingParts.push(`${missingCounts[id]} ${label}`);
          if (id === 'detail' && !elements.rests) tips.push('Turn on Rests to earn Detail.');
          if (id === 'connectors' && !elements.ties && !elements.dots) tips.push('Turn on Ties or Dots to earn Connectors.');
          if (id === 'decor' && !elements.dynamics && !elements.articulations) {
            tips.push('Turn on Dynamics or Articulations to earn Decor.');
          }
        }
      }

      const affordable = canUpgradePath(progress, pathId);
      upgradeBtn.disabled = !affordable;
      missingEl.dataset.ready = String(affordable);
      missingEl.textContent = affordable
        ? 'All materials ready to craft!'
        : `Missing: ${missingParts.join(', ')}`;
      hintsEl.textContent = tips.join(' ');
      hintsEl.hidden = tips.length === 0;
    }
  }

  function render(
    progress: CraftProgress,
    elements: CraftElementsConfig,
    justBuilt?: WorkshopUpgradeNotice,
  ) {
    lastProgress = progress;
    lastElements = elements;
    if (selectedPath === null) {
      renderOverview(progress);
      return;
    }
    const wasOnUpgradeBtn = document.activeElement?.classList.contains('rc-upgrade-btn') ?? false;
    const prevKey = renderedViewKey;
    renderDetail(selectedPath, progress, elements, justBuilt);
    // If an upgrade changed the detail level (e.g. Level 4 -> Level 5 where Upgrade button becomes Choose another item),
    // restore focus gracefully to a sensible control inside the workshop rather than dropping to document.body.
    if (wasOnUpgradeBtn && renderedViewKey !== prevKey) {
      const target =
        node.querySelector<HTMLButtonElement>('.rc-upgrade-btn') ??
        node.querySelector<HTMLButtonElement>('.rc-choose-another-btn') ??
        node.querySelector<HTMLButtonElement>('.rc-workshop-back');
      target?.focus();
    }
  }

  return {
    node,
    update: render,
  };
}
