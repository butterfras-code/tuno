import type {
  GenerationSettings,
  IngredientId,
  SixteenthPatternId,
} from '../rhythm-walk/shared/generation.ts';
import {
  generationIssue,
  selectedSixteenthPatterns,
} from '../rhythm-walk/shared/generation.ts';
import type { CountMeter } from '../rhythm-walk/shared/meter.ts';
import {
  teachingPresets,
  unoPresets,
  type TeachingPresetDefinition,
} from '../rhythm-walk/shared/teaching-presets.ts';
import type { CraftConfig, CraftMeterChoice, CraftPresetId } from './model.ts';

export interface CraftPresetOption {
  readonly id: CraftPresetId;
  readonly label: string;
  readonly summary: string;
  readonly definition: TeachingPresetDefinition;
}

const presetDetails: Record<CraftPresetId, { label: string; summary: string }> = {
  'uno-1': { label: 'Uno1 — Quarters & Halves', summary: '4/4 · quarter & half values' },
  'uno-2': { label: 'Uno2 — + Whole & Eighths', summary: '4/4 · whole, half, quarter & eighth values' },
  'uno-3': { label: 'Uno3 — + Dotted & 2/4, 3/4', summary: '2/4, 3/4, 4/4 · adds dotted half & dotted quarter' },
  'uno-4': { label: 'Uno4 — + Sixteenths & 6/8', summary: '2/4, 3/4, 4/4, 6/8 · adds sixteenths & dotted eighths' },
  'uil-1': { label: 'UIL I — General', summary: '4/4 · UIL Level I figures' },
  'uil-2': { label: 'UIL II — General', summary: '4/4 · UIL Level II figures' },
  'uil-3': { label: 'UIL III — General', summary: '2/4, 3/4, 4/4 · UIL Level III figures' },
  'uil-4': { label: 'UIL IV — General', summary: '2/4, 3/4, 4/4 · UIL Level IV figures' },
};

const allSourcePresets: readonly TeachingPresetDefinition[] = [
  ...unoPresets.filter(p => ['uno-1', 'uno-2', 'uno-3', 'uno-4'].includes(p.id)),
  ...teachingPresets.filter(p => ['uil-1', 'uil-2', 'uil-3', 'uil-4'].includes(p.id)),
];

export const craftPresets: readonly CraftPresetOption[] = allSourcePresets.map(definition => {
  const id = definition.id as CraftPresetId;
  const info = presetDetails[id];
  return {
    id,
    label: info.label,
    summary: info.summary,
    definition,
  };
});

export function getCraftPreset(presetId: CraftPresetId): CraftPresetOption {
  return craftPresets.find(p => p.id === presetId) ?? craftPresets[2]!;
}

export function compatibleMeters(presetId: CraftPresetId): readonly CountMeter[] {
  return getCraftPreset(presetId).definition.recommended.meters ?? ['4/4'];
}

export function defaultCraftConfig(): CraftConfig {
  return {
    presetId: 'uno-3',
    meter: '4/4',
    elements: {
      notes: true,
      rests: true,
      dots: true,
      ties: true,
      dynamics: true,
      articulations: true,
    },
  };
}

const restIngredients = new Set<IngredientId>([
  'quarter-rest',
  'eighth-rest',
  'half-rest',
  'dotted-quarter-rest',
  'sixteenth-rest',
  'whole-rest',
]);

const dotIngredients = new Set<IngredientId>([
  'dotted-half',
  'dotted-quarter',
  'dotted-eighth',
  'dotted-quarter-rest',
]);

/** Adapt Uno234 / UIL preset definitions to Rhythm Craft's 2-axis configuration. */
export function adaptGenerationSettings(config: CraftConfig): GenerationSettings {
  const preset = getCraftPreset(config.presetId);
  const base = structuredClone(preset.definition.recommended);
  const allowedMeters = compatibleMeters(config.presetId);
  const meters: CountMeter[] =
    config.meter !== 'auto' && allowedMeters.includes(config.meter)
      ? [config.meter]
      : [...allowedMeters];

  let ingredients: IngredientId[] = base.ingredients.filter(id => id !== 'triplet-eighth');
  let figureProfile = base.figureProfile ? { ...base.figureProfile } : undefined;
  let patterns: SixteenthPatternId[] | undefined = base.sixteenthPatterns
    ? [...base.sixteenthPatterns]
    : figureProfile
      ? [...selectedSixteenthPatterns(base)]
      : undefined;

  if (!config.elements.rests) {
    ingredients = ingredients.filter(id => !restIngredients.has(id));
    figureProfile = undefined;
  }

  if (!config.elements.dots) {
    ingredients = ingredients.filter(id => !dotIngredients.has(id));
    if (patterns) patterns = patterns.filter(p => p !== 'dotted-8-16');
    figureProfile = undefined;
  } else {
    const hasDottedNote = ingredients.some(id => dotIngredients.has(id) && !restIngredients.has(id));
    if (!hasDottedNote) {
      // Lower presets like Uno1/Uno2 do not include dots natively; unlock compatible
      // dotted note values when the user explicitly turns the Dots element on.
      const added: IngredientId[] = [];
      if (ingredients.includes('half') && meters.some(m => m === '3/4' || m === '4/4')) {
        added.push('dotted-half');
      }
      if (ingredients.includes('eighth')) {
        added.push('dotted-quarter');
      }
      if (added.length) {
        ingredients = [...new Set([...ingredients, ...added])];
        figureProfile = undefined;
      }
    }
  }

  // Ties are applied in Rhythm Craft's post-pass when enabled so UIL figure
  // profiles remain intact without tripping generationIssue's UIL-tie guard.
  const adapted: GenerationSettings = {
    meters,
    measures: 2,
    ingredients,
    allowUnintuitiveNotation: false,
    ties: false,
    syncopation: Boolean(base.syncopation),
    ...(figureProfile ? { figureProfile } : {}),
    ...(!figureProfile && patterns && patterns.length ? { sixteenthPatterns: patterns } : {}),
  };

  if (generationIssue(adapted) !== null) {
    // Fallback ensures every valid preset + element setting generates cleanly.
    delete adapted.figureProfile;
    if (!adapted.ingredients.includes('quarter')) {
      adapted.ingredients = [...adapted.ingredients, 'quarter'];
    }
  }
  return adapted;
}

const configStorageKey = 'tuno:rhythm-craft:config';

export function sanitizeCraftConfig(raw: unknown): CraftConfig {
  const defaults = defaultCraftConfig();
  if (!raw || typeof raw !== 'object') return defaults;
  const candidate = raw as Partial<CraftConfig>;
  const presetId: CraftPresetId = craftPresets.some(p => p.id === candidate.presetId)
    ? candidate.presetId!
    : defaults.presetId;
  const allowed = compatibleMeters(presetId);
  const meter: CraftMeterChoice =
    candidate.meter === 'auto' || (candidate.meter && allowed.includes(candidate.meter))
      ? candidate.meter
      : 'auto';
  const el = candidate.elements;
  return {
    presetId,
    meter,
    elements: {
      notes: true,
      rests: typeof el?.rests === 'boolean' ? el.rests : defaults.elements.rests,
      dots: typeof el?.dots === 'boolean' ? el.dots : defaults.elements.dots,
      ties: typeof el?.ties === 'boolean' ? el.ties : defaults.elements.ties,
      dynamics: typeof el?.dynamics === 'boolean' ? el.dynamics : defaults.elements.dynamics,
      articulations: typeof el?.articulations === 'boolean' ? el.articulations : defaults.elements.articulations,
    },
  };
}

export function loadCraftConfig(): CraftConfig {
  try {
    const raw = localStorage.getItem(configStorageKey);
    if (!raw) return defaultCraftConfig();
    return sanitizeCraftConfig(JSON.parse(raw));
  } catch {
    return defaultCraftConfig();
  }
}

export function saveCraftConfig(config: CraftConfig): void {
  try {
    localStorage.setItem(configStorageKey, JSON.stringify(config));
  } catch {
    /* Memory-only session when storage is blocked. */
  }
}
