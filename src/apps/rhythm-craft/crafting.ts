import { names as brandNames } from '../../shared/brand/names.ts';
import type { MaterialCounts } from './model.ts';
import { materialCatalog, zeroMaterials } from './rewards.ts';

export type CraftPathId = 'house' | 'toy' | 'food' | 'bed';

export const craftPathIds: readonly CraftPathId[] = ['house', 'toy', 'food', 'bed'];

export const MAX_ITEM_LEVEL = 5;

export interface CraftItemLevel {
  readonly level: number;
  readonly name: string;
  readonly description: string;
  readonly cost: MaterialCounts;
}

export interface CraftPathDefinition {
  readonly id: CraftPathId;
  readonly label: string;
  readonly levels: readonly CraftItemLevel[];
}

export type CraftPathLevels = Readonly<Record<CraftPathId, number>>;

export interface CraftProgress {
  readonly levels: CraftPathLevels;
  readonly materials: MaterialCounts;
}

export interface UpgradeReadiness {
  readonly have: number;
  readonly total: number;
  readonly ratio: number;
  readonly ready: boolean;
  readonly maxed: boolean;
}

function cost(structure: number, detail: number, connectors: number, decor: number): MaterialCounts {
  return { structure, detail, connectors, decor };
}

export const craftPaths: readonly CraftPathDefinition[] = [
  {
    id: 'house',
    label: 'House',
    levels: [
      {
        level: 0,
        name: 'Basic Doghouse',
        description: 'Small, sturdy wooden doghouse with a roof and comfortable entrance.',
        cost: zeroMaterials(),
      },
      {
        level: 1,
        name: 'Painted Doghouse',
        description: 'Fresh paint, contrasting roof, and bone-shaped nameplate.',
        cost: cost(4, 0, 0, 0),
      },
      {
        level: 2,
        name: 'Deluxe Doghouse',
        description: 'Larger structure with a small porch and decorative details.',
        cost: cost(7, 1, 0, 0),
      },
      {
        level: 3,
        name: 'Dog Cottage',
        description: 'Windows, chimney, flowerbeds, and landscaping.',
        cost: cost(10, 1, 3, 0),
      },
      {
        level: 4,
        name: 'Luxury Dog Villa',
        description: 'Substantial upscale home with a patio and elegant architectural details.',
        cost: cost(14, 2, 4, 4),
      },
      {
        level: 5,
        name: `${brandNames.character} Manor`,
        description: 'Extravagant dog mansion with columns, landscaping, and a bone-shaped swimming pool.',
        cost: cost(20, 3, 6, 8),
      },
    ],
  },
  {
    id: 'toy',
    label: 'Toy',
    levels: [
      {
        level: 0,
        name: 'Stick',
        description: 'A simple wooden stick with a few small branches.',
        cost: zeroMaterials(),
      },
      {
        level: 1,
        name: 'Chew Bone',
        description: 'A clean, recognizable dog chew bone.',
        cost: cost(4, 0, 0, 0),
      },
      {
        level: 2,
        name: 'Tennis Ball',
        description: 'Bright green tennis ball with recognizable curved seams.',
        cost: cost(6, 1, 0, 0),
      },
      {
        level: 3,
        name: 'Squirrel Plushie',
        description: 'Cute stuffed squirrel with a bushy tail.',
        cost: cost(9, 1, 2, 2),
      },
      {
        level: 4,
        name: 'Treat Puzzle Toy',
        description: 'Colorful interactive puzzle with compartments and visible treats.',
        cost: cost(13, 2, 4, 4),
      },
      {
        level: 5,
        name: 'Automatic Ball Launcher',
        description: 'Playful mechanical launcher with a basket of tennis balls.',
        cost: cost(18, 3, 6, 7),
      },
    ],
  },
  {
    id: 'food',
    label: 'Food & Dining',
    levels: [
      {
        level: 0,
        name: 'Plastic Bowls',
        description: 'Two plain white plastic bowls for food and water.',
        cost: zeroMaterials(),
      },
      {
        level: 1,
        name: 'Matching Bowls',
        description: 'A coordinated pair of colorful dog bowls with paw-print details.',
        cost: cost(4, 0, 0, 0),
      },
      {
        level: 2,
        name: 'Raised Feeder',
        description: 'Two bowls mounted in a sturdy wooden stand.',
        cost: cost(7, 1, 0, 0),
      },
      {
        level: 3,
        name: 'Automatic Feeder',
        description: 'A modern food dispenser with visible kibble storage.',
        cost: cost(10, 1, 3, 0),
      },
      {
        level: 4,
        name: 'Deluxe Feeding Station',
        description: 'An elaborate automatic feeding setup with food, water, and a polished finish.',
        cost: cost(14, 2, 4, 4),
      },
      {
        level: 5,
        name: 'Doggy Diner',
        description: `A miniature restaurant with a striped awning, menu, dining table, and a personal chef preparing ${brandNames.character}’s meals.`,
        cost: cost(20, 3, 6, 8),
      },
    ],
  },
  {
    id: 'bed',
    label: 'Bed & Comfort',
    levels: [
      {
        level: 0,
        name: 'Blanket',
        description: `A clean, soft, folded blanket for ${brandNames.character} to rest on.`,
        cost: zeroMaterials(),
      },
      {
        level: 1,
        name: 'Cushion',
        description: 'A thick, comfortable cushion.',
        cost: cost(4, 0, 0, 0),
      },
      {
        level: 2,
        name: 'Bolstered Dog Bed',
        description: 'A cozy dog bed with padded raised sides.',
        cost: cost(7, 1, 0, 0),
      },
      {
        level: 3,
        name: 'Orthopedic Bed',
        description: 'A large, supportive memory-foam bed with a premium look.',
        cost: cost(10, 1, 2, 2),
      },
      {
        level: 4,
        name: 'Luxury Four-Poster Bed',
        description: 'An elegant bed with posts, curtains, plush bedding, and a curious squirrel peeking in.',
        cost: cost(14, 2, 4, 5),
      },
      {
        level: 5,
        name: 'Royal Throne',
        description: 'An absurdly luxurious golden throne with a velvet cushion, oversized armrests, crown details, and jealous squirrels peeking in.',
        cost: cost(20, 3, 6, 8),
      },
    ],
  },
];

const craftPathById = new Map<CraftPathId, CraftPathDefinition>(craftPaths.map(p => [p.id, p]));

export function zeroPathLevels(): CraftPathLevels {
  return { house: 0, toy: 0, food: 0, bed: 0 };
}

export function getCraftPath(pathId: CraftPathId): CraftPathDefinition {
  return craftPathById.get(pathId)!;
}

export function getItemLevel(pathId: CraftPathId, level: number): CraftItemLevel {
  const path = getCraftPath(pathId);
  const clamped = Math.max(0, Math.min(MAX_ITEM_LEVEL, Math.trunc(level)));
  return path.levels[clamped]!;
}

export function getNextItemLevel(pathId: CraftPathId, currentLevel: number): CraftItemLevel | null {
  const path = getCraftPath(pathId);
  const nextIdx = Math.trunc(currentLevel) + 1;
  if (nextIdx < 1 || nextIdx > MAX_ITEM_LEVEL) return null;
  return path.levels[nextIdx] ?? null;
}

export function missingMaterialsForUpgrade(progress: CraftProgress, pathId: CraftPathId): MaterialCounts {
  const next = getNextItemLevel(pathId, progress.levels[pathId]);
  if (!next) return zeroMaterials();
  return {
    structure: Math.max(0, next.cost.structure - progress.materials.structure),
    detail: Math.max(0, next.cost.detail - progress.materials.detail),
    connectors: Math.max(0, next.cost.connectors - progress.materials.connectors),
    decor: Math.max(0, next.cost.decor - progress.materials.decor),
  };
}

export function upgradeReadiness(progress: CraftProgress, pathId: CraftPathId): UpgradeReadiness {
  const next = getNextItemLevel(pathId, progress.levels[pathId]);
  if (!next) {
    return { have: 0, total: 0, ratio: 1, ready: false, maxed: true };
  }
  let have = 0;
  let total = 0;
  let ready = true;
  for (const { id } of materialCatalog) {
    const needed = next.cost[id];
    const owned = progress.materials[id];
    total += needed;
    have += Math.min(owned, needed);
    if (owned < needed) ready = false;
  }
  return {
    have,
    total,
    ratio: total > 0 ? have / total : 1,
    ready,
    maxed: false,
  };
}

export function canUpgradePath(progress: CraftProgress, pathId: CraftPathId): boolean {
  const next = getNextItemLevel(pathId, progress.levels[pathId]);
  return !!next && materialCatalog.every(({ id }) => progress.materials[id] >= next.cost[id]);
}

export function upgradePath(
  progress: CraftProgress,
  pathId: CraftPathId,
  expectedLevel: number,
): CraftProgress {
  if (progress.levels[pathId] !== expectedLevel || !canUpgradePath(progress, pathId)) {
    return progress;
  }
  const next = getNextItemLevel(pathId, expectedLevel)!;
  const materials = { ...progress.materials };
  for (const { id } of materialCatalog) {
    materials[id] -= next.cost[id];
  }
  return {
    levels: {
      ...progress.levels,
      [pathId]: expectedLevel + 1,
    },
    materials,
  };
}

function sanitizeLevel(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_ITEM_LEVEL
    ? value
    : null;
}

export function parseSavedProgress(raw: unknown): CraftProgress {
  const materials = { ...zeroMaterials() };
  const levels = { ...zeroPathLevels() };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { levels, materials };
  }
  const record = raw as Record<string, unknown>;
  for (const { id } of materialCatalog) {
    const n = record[id];
    if (typeof n === 'number' && Number.isSafeInteger(n) && n >= 0) {
      materials[id] = n;
    }
  }
  const savedLevels =
    record.levels && typeof record.levels === 'object' && !Array.isArray(record.levels)
      ? (record.levels as Record<string, unknown>)
      : null;

  levels.house = sanitizeLevel(savedLevels?.house) ?? sanitizeLevel(record.tier) ?? 0;
  levels.toy = sanitizeLevel(savedLevels?.toy) ?? 0;
  levels.food = sanitizeLevel(savedLevels?.food) ?? 0;
  levels.bed = sanitizeLevel(savedLevels?.bed) ?? 0;
  return { levels, materials };
}

export function serializeProgress(progress: CraftProgress): string {
  return JSON.stringify({
    ...progress.materials,
    tier: progress.levels.house,
    levels: { ...progress.levels },
  });
}

// Keep the original wallet key and flat balances so earlier students migrate without data loss.
export const progressKey = 'tuno:rhythm-craft:materials';

export function createProgressStore() {
  let current: CraftProgress = { levels: zeroPathLevels(), materials: zeroMaterials() };
  let memoryOnly = false;

  function read(): CraftProgress {
    if (memoryOnly) return current;
    try {
      const saved = JSON.parse(localStorage.getItem(progressKey) ?? '{}');
      current = parseSavedProgress(saved);
    } catch {
      /* Keep session progress when storage is unavailable. */
    }
    return current;
  }

  async function update(change: (previous: CraftProgress) => CraftProgress): Promise<CraftProgress> {
    const commit = () => {
      const previous = read();
      current = change(previous);
      if (current !== previous && !memoryOnly) {
        try {
          localStorage.setItem(progressKey, serializeProgress(current));
        } catch {
          memoryOnly = true;
        }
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
