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
import {
  craftPathIds,
  missingMaterialsForUpgrade,
  type CraftPathId,
  type CraftProgress,
} from './crafting.ts';
import type {
  CraftConfig,
  CraftElementsConfig,
  CraftMeterChoice,
  CraftPresetId,
  PieceKey,
} from './model.ts';
import { materialCatalog, type MaterialId } from './rewards.ts';

export interface CraftPresetOption {
  readonly id: CraftPresetId;
  readonly group: 'uno' | 'uil';
  readonly name: string;
  readonly label: string;
  readonly summary: string;
  readonly metersLabel: string;
  readonly shortDescription: string;
  readonly recommendedFirst?: boolean;
  readonly previewPieces: readonly PieceKey[];
  readonly elements: CraftElementsConfig;
  readonly definition: TeachingPresetDefinition;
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

interface PresetMetadata {
  readonly group: 'uno' | 'uil';
  readonly name: string;
  readonly label: string;
  readonly summary: string;
  readonly shortDescription: string;
  readonly recommendedFirst?: boolean;
  readonly previewPieces: readonly PieceKey[];
  readonly expressions: { readonly dynamics: boolean; readonly articulations: boolean };
}

const presetDetails: Record<CraftPresetId, PresetMetadata> = {
  'uno-1': {
    group: 'uno',
    name: 'Uno1',
    label: 'Uno1 — Quarters & Halves',
    summary: '4/4 · quarter & half notes, quarter rests',
    shortDescription: 'Quarter & half notes and quarter rests in 4/4.',
    recommendedFirst: true,
    previewPieces: ['note:quarter', 'note:half', 'rest:quarter'],
    expressions: { dynamics: false, articulations: false },
  },
  'uno-2': {
    group: 'uno',
    name: 'Uno2',
    label: 'Uno2 — + Whole & Eighths',
    summary: '4/4 · whole, half, quarter, eighths & dynamics',
    shortDescription: 'Adds whole & eighth notes, half rests, and dynamics (p–f) in 4/4.',
    previewPieces: ['note:whole', 'note:eighth', 'rest:half', 'dyn:mf'],
    expressions: { dynamics: true, articulations: false },
  },
  'uno-3': {
    group: 'uno',
    name: 'Uno3',
    label: 'Uno3 — + Dotted, Ties & 2/4, 3/4',
    summary: '2/4, 3/4, 4/4 · adds dotted notes, ties & articulations',
    shortDescription: 'Adds 2/4 & 3/4, dotted half & dotted quarter notes, ties, and articulations.',
    previewPieces: ['mod:dot', 'mod:tie', 'art:accent', 'art:staccato'],
    expressions: { dynamics: true, articulations: true },
  },
  'uno-4': {
    group: 'uno',
    name: 'Uno4',
    label: 'Uno4 — + Sixteenths & 6/8',
    summary: '2/4, 3/4, 4/4, 6/8 · adds sixteenths, eighth rests & syncopation',
    shortDescription: 'Adds 6/8, sixteenth notes, eighth rests, dotted eighths & syncopation.',
    previewPieces: ['note:16th', 'rest:eighth', 'mod:dot', 'mod:tie'],
    expressions: { dynamics: true, articulations: true },
  },
  'uil-1': {
    group: 'uil',
    name: 'UIL I',
    label: 'UIL I — General',
    summary: '4/4 · UIL Level I figures',
    shortDescription: 'Whole, dotted half, half, quarter, eighths, quarter rests & dynamics (no ties).',
    previewPieces: ['note:whole', 'note:half', 'mod:dot', 'dyn:mf'],
    expressions: { dynamics: true, articulations: false },
  },
  'uil-2': {
    group: 'uil',
    name: 'UIL II',
    label: 'UIL II — General',
    summary: '4/4 · UIL Level II figures',
    shortDescription: 'UIL I–II figures plus accents & staccato (no ties).',
    previewPieces: ['note:half', 'mod:dot', 'dyn:f', 'art:accent'],
    expressions: { dynamics: true, articulations: true },
  },
  'uil-3': {
    group: 'uil',
    name: 'UIL III',
    label: 'UIL III — General',
    summary: '2/4, 3/4, 4/4 · UIL Level III figures',
    shortDescription: 'Adds dotted quarter–eighth, eighth rests & expression (no ties).',
    previewPieces: ['note:quarter', 'mod:dot', 'rest:eighth', 'art:staccato'],
    expressions: { dynamics: true, articulations: true },
  },
  'uil-4': {
    group: 'uil',
    name: 'UIL IV',
    label: 'UIL IV — General',
    summary: '2/4, 3/4, 4/4 · UIL Level IV figures',
    shortDescription: 'Adds sixteenths, dotted eighth–16th & syncopation (no ties).',
    previewPieces: ['note:16th', 'mod:dot', 'rest:eighth', 'art:accent'],
    expressions: { dynamics: true, articulations: true },
  },
};

const allSourcePresets: readonly TeachingPresetDefinition[] = [
  ...unoPresets.filter(p => ['uno-1', 'uno-2', 'uno-3', 'uno-4'].includes(p.id)),
  ...teachingPresets.filter(p => ['uil-1', 'uil-2', 'uil-3', 'uil-4'].includes(p.id)),
];

export const craftPresets: readonly CraftPresetOption[] = allSourcePresets.map(definition => {
  const id = definition.id as CraftPresetId;
  const info = presetDetails[id];
  const recommended = definition.recommended;
  const elements: CraftElementsConfig = {
    notes: true,
    rests: recommended.ingredients.some(ing => restIngredients.has(ing)),
    dots: recommended.ingredients.some(ing => dotIngredients.has(ing) && !restIngredients.has(ing)),
    ties: Boolean(recommended.ties),
    dynamics: info.expressions.dynamics,
    articulations: info.expressions.articulations,
  };
  const meters = recommended.meters ?? ['4/4'];
  return {
    id,
    group: info.group,
    name: info.name,
    label: info.label,
    summary: info.summary,
    metersLabel: meters.join(', '),
    shortDescription: info.shortDescription,
    ...(info.recommendedFirst ? { recommendedFirst: true } : {}),
    previewPieces: info.previewPieces,
    elements,
    definition,
  };
});

export function getCraftPreset(presetId: CraftPresetId): CraftPresetOption {
  return craftPresets.find(p => p.id === presetId) ?? craftPresets[0]!;
}

export function compatibleMeters(presetId: CraftPresetId): readonly CountMeter[] {
  return getCraftPreset(presetId).definition.recommended.meters ?? ['4/4'];
}

export function craftConfigForPreset(presetId: CraftPresetId): CraftConfig {
  const preset = getCraftPreset(presetId);
  return {
    presetId: preset.id,
    meter: 'auto',
    elements: { ...preset.elements },
  };
}

export function defaultCraftConfig(): CraftConfig {
  return craftConfigForPreset('uno-1');
}

/** Adapt Uno234 / UIL preset definitions to Rhythm Craft's puzzle generator configuration. */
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
      // dotted note values when an explicit classroom config turns Dots on.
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

export function configSuppliedMaterials(config: CraftConfig): Readonly<Record<MaterialId, boolean>> {
  const adapted = adaptGenerationSettings(config);
  const hasRest = config.elements.rests && adapted.ingredients.some(id => restIngredients.has(id));
  const hasDot = config.elements.dots && adapted.ingredients.some(id => dotIngredients.has(id) && !restIngredients.has(id));
  return {
    structure: true,
    detail: hasRest,
    connectors: hasDot || config.elements.ties,
    decor: config.elements.dynamics || config.elements.articulations,
  };
}

export function unsuppliedMissingMaterials(
  progress: CraftProgress,
  pathId: CraftPathId,
  config: CraftConfig,
): MaterialId[] {
  const missing = missingMaterialsForUpgrade(progress, pathId);
  const supplied = configSuppliedMaterials(config);
  return materialCatalog
    .map(m => m.id)
    .filter(id => missing[id] > 0 && !supplied[id]);
}

export function formatPresetRestrictionNotice(
  presetId: CraftPresetId,
  unsupplied: readonly MaterialId[],
): string {
  if (unsupplied.length === 0) return '';
  const presetName = getCraftPreset(presetId).name;
  const needNames = unsupplied.map(id => materialCatalog.find(m => m.id === id)!.label).join(' & ');
  const reasons: string[] = [];
  if (unsupplied.includes('detail')) reasons.push('rests');
  if (unsupplied.includes('connectors')) reasons.push('dots/ties');
  if (unsupplied.includes('decor')) reasons.push('dynamics/articulations');
  const reasonText = reasons.length > 1
    ? `${reasons.slice(0, -1).join(', ')} or ${reasons.at(-1)}`
    : (reasons[0] ?? 'required elements');
  const suggestion = unsupplied.includes('connectors')
    ? 'Try Uno3, Uno4, or UIL.'
    : 'Try Uno2–Uno4 or UIL.';
  return `Needs ${needNames} — ${presetName} doesn’t include ${reasonText}. ${suggestion}`;
}

const configStorageKey = 'tuno:rhythm-craft:config';

export function sanitizeCraftConfig(raw: unknown): CraftConfig {
  const defaults = defaultCraftConfig();
  if (!raw || typeof raw !== 'object') return defaults;
  const candidate = raw as Partial<CraftConfig>;
  const presetId: CraftPresetId = craftPresets.some(p => p.id === candidate.presetId)
    ? candidate.presetId!
    : defaults.presetId;
  const presetDefaults = craftConfigForPreset(presetId);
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
      rests: typeof el?.rests === 'boolean' ? el.rests : presetDefaults.elements.rests,
      dots: typeof el?.dots === 'boolean' ? el.dots : presetDefaults.elements.dots,
      ties: typeof el?.ties === 'boolean' ? el.ties : presetDefaults.elements.ties,
      dynamics: typeof el?.dynamics === 'boolean' ? el.dynamics : presetDefaults.elements.dynamics,
      articulations: typeof el?.articulations === 'boolean' ? el.articulations : presetDefaults.elements.articulations,
    },
  };
}

/** Solo entry derives the full recipe directly from the saved preset ID. */
export function sanitizeSoloCraftConfig(raw: unknown): CraftConfig {
  if (!raw || typeof raw !== 'object') return defaultCraftConfig();
  const candidate = raw as Partial<CraftConfig>;
  const presetId: CraftPresetId = craftPresets.some(p => p.id === candidate.presetId)
    ? candidate.presetId!
    : 'uno-1';
  return craftConfigForPreset(presetId);
}

export function loadCraftConfig(): CraftConfig {
  try {
    const raw = localStorage.getItem(configStorageKey);
    if (!raw) return defaultCraftConfig();
    return sanitizeSoloCraftConfig(JSON.parse(raw));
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

export const entryStateKey = 'tuno:rhythm-craft:entry';

export interface CraftEntryState {
  readonly presetId?: CraftPresetId;
  readonly buildGoal?: CraftPathId;
  readonly walkthroughDismissed: boolean;
}

export function parseCraftEntryState(raw: unknown): CraftEntryState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { walkthroughDismissed: false };
  }
  const obj = raw as Record<string, unknown>;
  const presetId = craftPresets.some(p => p.id === obj.presetId)
    ? (obj.presetId as CraftPresetId)
    : undefined;
  const buildGoal = craftPathIds.includes(obj.buildGoal as CraftPathId)
    ? (obj.buildGoal as CraftPathId)
    : undefined;
  return {
    ...(presetId ? { presetId } : {}),
    ...(buildGoal ? { buildGoal } : {}),
    walkthroughDismissed: obj.walkthroughDismissed === true,
  };
}

export function hasReturningSoloSession(
  entry: CraftEntryState,
): entry is CraftEntryState & { readonly presetId: CraftPresetId; readonly buildGoal: CraftPathId } {
  return Boolean(entry.presetId && entry.buildGoal);
}

export function loadCraftEntryState(): CraftEntryState {
  try {
    const raw = localStorage.getItem(entryStateKey);
    if (!raw) return { walkthroughDismissed: false };
    return parseCraftEntryState(JSON.parse(raw));
  } catch {
    return { walkthroughDismissed: false };
  }
}

export function saveCraftEntryState(state: CraftEntryState): void {
  try {
    localStorage.setItem(entryStateKey, JSON.stringify(state));
  } catch {
    /* Memory-only session when storage is blocked. */
  }
}

/** Persist walkthrough dismissal without overwriting saved solo preset or build goal. */
export function markWalkthroughDismissed(): CraftEntryState {
  const next: CraftEntryState = {
    ...loadCraftEntryState(),
    walkthroughDismissed: true,
  };
  saveCraftEntryState(next);
  return next;
}
