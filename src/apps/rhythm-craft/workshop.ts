import uno from '../../assets/uno-happy.svg';
import { button, el } from '../../shared/ui/components.ts';
import { canBuild, houseRecipes, type HouseProgress } from './doghouse.ts';
import type { CraftElementsConfig } from './model.ts';
import { materialCatalog, renderMaterialIcon } from './rewards.ts';

// The house grows in place. Each layer is one addition to the same footprint.
function houseScene(tier: number, preview = false) {
  const scene = el('div', 'rc-house-scene');
  scene.setAttribute('aria-hidden', 'true');
  const floor = tier >= 2 ? -4 : 0;
  scene.innerHTML = `<svg viewBox="0 0 160 86" aria-hidden="true">
    <path d="M4 74 Q76 68 156 74 Q109 82 4 76Z" fill="#b7c3a2"/>
    ${tier === 0 ? `<g stroke="#8c603f" fill="#dfae76">
      <path d="M49 64l50-3 6 4-52 4z M55 70l52-4 7 4-56 4z"/>
      <path d="M51 61l45-3 5 3-47 4z"/></g>` : ''}
    ${tier >= 5 ? `<path d="M97 42l13-13 29 10v31H97z" fill="#cc935d"/>
      <path d="M92 43l17-18 34 11-2 6-31-10-13 15z" fill="#286a62"/>
      <rect x="118" y="46" width="13" height="12" rx="1" fill="#f4d481"/>` : ''}
    ${tier >= 1 ? `<g transform="translate(0 ${floor})">
      <path d="M36 44l27-23 29 20v31H36z" fill="#e5b67b" stroke="#815d43" stroke-width="2"/>
      <path d="M92 41l22-4v31l-22 4z" fill="#c9915b" stroke="#815d43" stroke-width="2"/>
      <path d="M38 51h51m-52 9h52m-52 8h52" stroke="#c99665"/>
      <path d="M51 72V56a11 11 0 0122 0v16z" fill="#57473b"/>
      <path d="M31 43l31-27 33 22-4 6-29-20-27 24z" fill="${tier >= 4 ? '#34776a' : '#915442'}"/>
      <path d="M62 16l23-3 34 21-24 4z" fill="${tier >= 4 ? '#599782' : '#ba7553'}"/>
      ${tier >= 2 ? '<circle cx="100" cy="49" r="6" fill="#7b563e"/><circle cx="100" cy="49" r="4" fill="#fee39c"/>' : ''}
      ${tier >= 4 ? '<path d="M91 43l3 1v11l-3 1zm16-1l4-1v12l-4 1z" fill="#276658"/><rect x="52" y="32" width="21" height="9" rx="2" fill="#fff1cb"/><text x="62.5" y="39" text-anchor="middle" font-size="7" font-weight="bold" fill="#674838">UNO</text>' : ''}
    </g>` : ''}
    ${tier >= 2 ? '<path d="M33 68h63l19-4v5l-20 5H33z" fill="#927051"/>' : ''}
    ${tier >= 3 ? `<g transform="translate(${tier === 5 ? -6 : 0} 0)">
      <path d="M19 70h57v4H19z M24 48h3v22h-3z M70 48h3v22h-3z" fill="#875e42"/>
      <path d="M19 48l9-8h49l-6 8z" fill="#528475"/>
      <path d="M19 48h54v3H19z" fill="#32685d"/>
      <path d="M23 50h6v4h-6zm45 0h6v4h-6z" fill="#e7b94f"/></g>` : ''}
    ${tier >= 5 ? '<path d="M82 12V1" stroke="#795a43" stroke-width="2"/><path d="M83 1l15 3-15 5z" fill="#ad4d4e"/><path d="M11 73h70v4H11z" fill="#bd9467"/>' : ''}
  </svg>`;
  if (!preview) {
    const dog = el('img', 'rc-house-uno');
    dog.alt = '';
    dog.src = uno;
    scene.append(dog);
    scene.dataset.porch = String(tier >= 3);
  }
  return scene;
}

export function createWorkshop(onBuild: (tier: number) => void) {
  const node = el('section', 'card rc-workshop');
  const heading = el('h2', 'rc-stage-title', 'Doghouse Workshop');
  node.setAttribute('aria-label', heading.textContent!);
  const yard = el('div', 'rc-house-yard');
  const caption = el('p', 'rc-house-caption');
  const current = el('div', 'rc-house-current');
  current.append(yard, caption);
  const details = el('div', 'rc-house-recipe');
  const nextArt = el('div', 'rc-house-preview');
  const nextTitle = el('h3');
  const description = el('p');
  const recipeHeader = el('div', 'rc-house-recipe-header');
  const copy = el('div');
  copy.append(nextTitle, description);
  recipeHeader.append(nextArt, copy);
  const prices = el('div', 'rc-house-prices');
  const hints = el('p', 'rc-house-hints');
  let shownTier = -1;
  const build = button('', () => onBuild(shownTier), true);
  const announcement = el('p', 'rc-house-announcement');
  announcement.setAttribute('role', 'status');
  details.append(recipeHeader, prices, hints, build, announcement);
  node.append(heading, current, details);

  function update(progress: HouseProgress, elements: CraftElementsConfig, justBuilt = false) {
    const { tier, materials } = progress;
    const recipe = houseRecipes[tier];
    if (tier !== shownTier) {
      yard.replaceChildren(houseScene(tier));
      caption.textContent = tier ? `${houseRecipes[tier - 1]!.name} · Tier ${tier} of 5` : 'Uno’s building site';
      nextArt.replaceChildren(...(recipe ? [houseScene(tier + 1, true)] : []));
      nextArt.hidden = !recipe;
      nextTitle.textContent = recipe ? `Next build · ${recipe.name}` : 'Uno’s clubhouse is complete!';
      description.textContent = recipe?.addition ?? 'You built all five upgrades.';
      if (recipe) build.textContent = recipe.action;
      announcement.textContent = justBuilt ? `${houseRecipes[tier - 1]!.name} built!` : '';
      if (justBuilt && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        yard.querySelector('.rc-house-uno')?.animate([
          { transform: 'translateX(45%)' }, { transform: 'translate(20%, -8%)' }, { transform: 'none' },
        ], { duration: 460, easing: 'ease-out' });
      }
      shownTier = tier;
    }
    build.hidden = !recipe;
    build.disabled = !canBuild(progress);
    prices.replaceChildren();
    const tips: string[] = [];
    for (const { id, label, sourceLabel } of materialCatalog) {
      const cost = recipe?.cost[id] ?? 0;
      if (!cost) continue;
      const item = el('span', 'rc-house-price');
      const ready = materials[id] >= cost;
      item.dataset.ready = String(ready);
      item.title = `${materials[id]} ${label} available, ${cost} needed. Earn from ${sourceLabel.toLowerCase()}.`;
      item.append(renderMaterialIcon(id), `${label} ${materials[id]}/${cost}`);
      prices.append(item);
      if (ready) continue;
      if (id === 'detail' && !elements.rests) tips.push('Turn on Rests to earn Detail.');
      if (id === 'connectors' && !elements.ties && !elements.dots) tips.push('Turn on Ties or Dots to earn Connectors.');
      if (id === 'decor' && !elements.dynamics && !elements.articulations) tips.push('Turn on Dynamics or Articulations to earn Decor.');
    }
    hints.textContent = tips.join(' ');
    hints.hidden = tips.length === 0;
  }
  return { node, update };
}
