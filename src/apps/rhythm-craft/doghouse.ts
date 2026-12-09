import type { MaterialCounts } from './model.ts';
import { materialCatalog, zeroMaterials } from './rewards.ts';

interface Recipe {
  readonly name: string;
  readonly addition: string;
  readonly action: string;
  readonly cost: MaterialCounts;
}

export const houseRecipes: readonly Recipe[] = [
  { name: 'Starter Shelter', addition: 'Give Uno a wooden shelter with a sloped roof.', action: 'Build the shelter',
    cost: { structure: 4, detail: 0, connectors: 0, decor: 0 } },
  { name: 'Cozy Doghouse', addition: 'Raise the floor and fit a round window.', action: 'Build the cozy doghouse',
    cost: { structure: 7, detail: 1, connectors: 0, decor: 0 } },
  { name: 'Porch House', addition: 'Add a covered porch with gold brackets.', action: 'Build the porch',
    cost: { structure: 10, detail: 1, connectors: 3, decor: 0 } },
  { name: 'Painted Cottage', addition: 'Paint the trim, hang shutters, and put up Uno’s nameplate.', action: 'Paint the cottage',
    cost: { structure: 14, detail: 2, connectors: 4, decor: 4 } },
  { name: 'Clubhouse', addition: 'Build a side room, widen the porch, and fly a rooftop pennant.', action: 'Build the clubhouse',
    cost: { structure: 20, detail: 3, connectors: 6, decor: 8 } },
];

export interface HouseProgress {
  readonly tier: number;
  readonly materials: MaterialCounts;
}

export function canBuild(progress: HouseProgress): boolean {
  const recipe = houseRecipes[progress.tier];
  return !!recipe && materialCatalog.every(({ id }) => progress.materials[id] >= recipe.cost[id]);
}

export function buildHouse(progress: HouseProgress, expectedTier: number): HouseProgress {
  if (progress.tier !== expectedTier || !canBuild(progress)) return progress;
  const cost = houseRecipes[progress.tier]!.cost;
  const materials = { ...progress.materials };
  for (const { id } of materialCatalog) materials[id] -= cost[id];
  return { tier: progress.tier + 1, materials };
}

// Keep the original wallet key and flat balances so earlier students start with their earnings.
export const progressKey = 'tuno:rhythm-craft:materials';

export function createProgressStore() {
  let current: HouseProgress = { tier: 0, materials: zeroMaterials() };
  let memoryOnly = false;
  function read() {
    if (memoryOnly) return current;
    try {
      const saved = JSON.parse(localStorage.getItem(progressKey) ?? '{}');
      const materials = { ...zeroMaterials() };
      for (const { id } of materialCatalog) {
        const n = saved?.[id];
        if (Number.isSafeInteger(n) && n >= 0) materials[id] = n;
      }
      const tier = saved?.tier;
      current = { materials, tier: Number.isInteger(tier) && tier >= 0 && tier <= houseRecipes.length ? tier : 0 };
    } catch { /* Keep session progress when storage is unavailable. */ }
    return current;
  }

  async function update(change: (previous: HouseProgress) => HouseProgress) {
    const commit = () => {
      const previous = read();
      current = change(previous);
      if (current !== previous && !memoryOnly) {
        try {
          localStorage.setItem(progressKey, JSON.stringify({ ...current.materials, tier: current.tier }));
        } catch { memoryOnly = true; }
      }
      return current;
    };
    try {
      return navigator.locks ? await navigator.locks.request(progressKey, commit) : commit();
    } catch (error) {
      if (!(error instanceof DOMException) || error.name !== 'SecurityError') throw error;
      return commit();
    }
  }
  return { read, update };
}
