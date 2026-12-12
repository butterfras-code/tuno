import { names as brandNames } from '../../shared/brand/names.ts';
import { type InstrumentScope } from '../rhythm-walk/shared/figures.ts';
import {
  figureIngredients,
  generationIssue,
  selectedMeters,
  selectedSixteenthPatterns,
  type GenerationSettings,
  type IngredientId,
  type SixteenthPatternId,
} from '../rhythm-walk/shared/generation.ts';
import { meters as allMeters, type CountMeter } from '../rhythm-walk/shared/meter.ts';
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

export const CRAFT_EXCLUDED_INGREDIENTS: readonly IngredientId[] = [
  'triplet-eighth',
  'dotted-quarter-rest',
];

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

const excludedSet = new Set<IngredientId>(CRAFT_EXCLUDED_INGREDIENTS);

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
    name: `${brandNames.character}1`,
    label: `${brandNames.character}1 — Quarters & Halves`,
    summary: '4/4 · quarter & half notes, quarter rests',
    shortDescription: 'Quarter & half notes and quarter rests in 4/4.',
    recommendedFirst: true,
    previewPieces: ['note:quarter', 'note:half', 'rest:quarter'],
    expressions: { dynamics: false, articulations: false },
  },
  'uno-2': {
    group: 'uno',
    name: `${brandNames.character}2`,
    label: `${brandNames.character}2 — + Whole & Eighths`,
    summary: '4/4 · whole, half, quarter, eighths & dynamics',
    shortDescription: 'Adds whole & eighth notes, half rests, and dynamics (p–f) in 4/4.',
    previewPieces: ['note:whole', 'note:eighth', 'rest:half', 'dyn:mf'],
    expressions: { dynamics: true, articulations: false },
  },
  'uno-3': {
    group: 'uno',
    name: `${brandNames.character}3`,
    label: `${brandNames.character}3 — + Dotted, Ties & 2/4, 3/4`,
    summary: '2/4, 3/4, 4/4 · adds dotted notes, ties & articulations',
    shortDescription: 'Adds 2/4 & 3/4, dotted half & dotted quarter notes, ties, and articulations.',
    previewPieces: ['mod:dot', 'mod:tie', 'art:accent', 'art:staccato'],
    expressions: { dynamics: true, articulations: true },
  },
  'uno-4': {
    group: 'uno',
    name: `${brandNames.character}4`,
    label: `${brandNames.character}4 — + Sixteenths & 6/8`,
    summary: '2/4, 3/4, 4/4, 6/8 · adds sixteenths, eighth rests & syncopation',
    shortDescription: 'Adds 6/8, sixteenth notes, eighth rests, dotted eighths & syncopation.',
    previewPieces: ['note:16th', 'rest:eighth', 'mod:dot', 'mod:tie'],
    expressions: { dynamics: true, articulations: true },
  },
  'uno-5': {
    group: 'uno',
    name: `${brandNames.character}5`,
    label: `${brandNames.character}5 — Full Vocabulary`,
    summary: '2/4, 3/4, 4/4, 6/8 · full note, rest, tie & expression set',
    shortDescription: 'Adds sixteenth rests, whole rests & unusual rest placement.',
    previewPieces: ['note:16th', 'rest:16th', 'rest:whole', 'mod:tie'],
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
  ...unoPresets.filter(p => ['uno-1', 'uno-2', 'uno-3', 'uno-4', 'uno-5'].includes(p.id)),
  ...teachingPresets.filter(p => ['uil-1', 'uil-2', 'uil-3', 'uil-4'].includes(p.id)),
];

export const craftPresets: readonly CraftPresetOption[] = allSourcePresets.map(definition => {
  const id = definition.id as CraftPresetId;
  const info = presetDetails[id];
  const recommended = definition.recommended;
  const ingredients = recommended.ingredients.filter(ing => !excludedSet.has(ing));
  const elements: CraftElementsConfig = {
    notes: true,
    rests: ingredients.some(ing => restIngredients.has(ing)),
    dots: ingredients.some(ing => dotIngredients.has(ing) && !restIngredients.has(ing)),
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

export function craftConfigForPreset(presetId: CraftPresetId, scope?: InstrumentScope): CraftConfig {
  const preset = getCraftPreset(presetId);
  const useScope = preset.group === 'uil' && scope === 'percussion' ? 'percussion' : undefined;
  return {
    presetId: preset.id,
    meter: 'auto',
    elements: { ...preset.elements },
    ...(useScope ? { scope: useScope } : {}),
  };
}

export function defaultCraftConfig(): CraftConfig {
  return craftConfigForPreset('uno-1');
}

function cleanGeneration(gen: GenerationSettings): GenerationSettings {
  const meters = (gen.meters ?? (gen.meter ? [gen.meter] : ['4/4'])).filter(m => allMeters.includes(m));
  const ingredients = gen.ingredients.filter(id => !excludedSet.has(id));
  const next: GenerationSettings = {
    ...(gen.figureProfile ? { figureProfile: { ...gen.figureProfile } } : {}),
    ...(gen.teachingPreset ? { teachingPreset: { ...gen.teachingPreset } } : {}),
    ...(gen.restrictions ? { restrictions: { ...gen.restrictions } } : {}),
    meters: meters.length ? [...new Set(meters)] : ['4/4'],
    measures: 2,
    ingredients: ingredients.length ? ingredients : ['quarter'],
    allowUnintuitiveNotation: Boolean(gen.allowUnintuitiveNotation),
    ties: Boolean(gen.ties),
    syncopation: Boolean(gen.syncopation),
  };
  if (gen.sixteenthPatterns || next.figureProfile) {
    next.sixteenthPatterns = selectedSixteenthPatterns({ ...next, ...(gen.sixteenthPatterns ? { sixteenthPatterns: gen.sixteenthPatterns } : {}) });
  }
  return next;
}

/** Convert a CraftConfig into Uno234's GenerationSettings for editing in the shared preset/custom chooser. */
export function craftConfigToGeneration(config: CraftConfig): GenerationSettings {
  const preset = getCraftPreset(config.presetId);
  const scope: InstrumentScope = preset.group === 'uil' && config.scope === 'percussion' ? 'percussion' : 'general';
  if (config.generation) {
    const cleaned = cleanGeneration(config.generation);
    return {
      ...cleaned,
      teachingPreset: cleaned.teachingPreset ?? {
        id: preset.id,
        version: preset.definition.version,
        customized: true,
        ...(preset.group === 'uil' ? { scope } : {}),
      },
    };
  }
  const base = structuredClone(preset.definition.recommended);
  if (base.figureProfile && scope === 'percussion') {
    base.figureProfile.scope = 'percussion';
    base.ingredients = figureIngredients(base.figureProfile);
  }
  const cleaned = cleanGeneration(base);
  return {
    ...cleaned,
    sixteenthPatterns: selectedSixteenthPatterns(cleaned),
    teachingPreset: {
      id: preset.id,
      version: preset.definition.version,
      customized: false,
      ...(preset.group === 'uil' ? { scope } : {}),
    },
  };
}

/** Build a CraftConfig from Uno234 preset-chooser output and Rhythm Craft expression toggles. */
export function craftConfigFromGeneration(
  generation: GenerationSettings,
  expressions?: { readonly dynamics?: boolean; readonly articulations?: boolean },
): CraftConfig {
  const cleaned = cleanGeneration(generation);
  const presetId = (craftPresets.find(p => p.id === cleaned.teachingPreset?.id)?.id ?? 'uno-1') as CraftPresetId;
  const preset = getCraftPreset(presetId);
  const scope: InstrumentScope | undefined =
    preset.group === 'uil' && cleaned.teachingPreset?.scope === 'percussion' ? 'percussion' : undefined;
  const defaults = craftConfigForPreset(presetId, scope);
  const dynamics = expressions?.dynamics ?? defaults.elements.dynamics;
  const articulations = expressions?.articulations ?? defaults.elements.articulations;

  const isPurePreset =
    cleaned.teachingPreset?.id === presetId &&
    !cleaned.teachingPreset.customized &&
    dynamics === defaults.elements.dynamics &&
    articulations === defaults.elements.articulations;
  if (isPurePreset) return defaults;

  const { restrictions: _restrictions, figureProfile: _profile, ...customBase } = cleaned;
  const customGeneration: GenerationSettings = {
    ...customBase,
    measures: 2,
    teachingPreset: {
      id: presetId,
      version: preset.definition.version,
      customized: true,
      ...(preset.group === 'uil' ? { scope: scope ?? 'general' } : {}),
    },
  };

  return {
    presetId,
    meter: 'auto',
    elements: {
      notes: true,
      rests: customGeneration.ingredients.some(id => restIngredients.has(id)),
      dots:
        customGeneration.ingredients.some(id => dotIngredients.has(id) && !restIngredients.has(id)) ||
        selectedSixteenthPatterns(customGeneration).includes('dotted-8-16'),
      ties: Boolean(customGeneration.ties),
      dynamics,
      articulations,
    },
    ...(scope ? { scope } : {}),
    generation: customGeneration,
  };
}

export function craftConfigLabel(config: CraftConfig): string {
  const preset = getCraftPreset(config.presetId);
  if (config.generation?.teachingPreset?.customized) {
    return `${preset.name} · customized`;
  }
  if (preset.group === 'uil') {
    return `${preset.name} (${config.scope === 'percussion' ? 'Percussion' : 'General'})`;
  }
  return preset.name;
}

export function craftConfigMetersLabel(config: CraftConfig): string {
  if (config.generation) {
    return selectedMeters(adaptGenerationSettings(config)).join(', ');
  }
  if (config.meter !== 'auto') return config.meter;
  return getCraftPreset(config.presetId).metersLabel;
}

/** Adapt Uno / UIL / Custom configurations to Rhythm Craft's puzzle generator settings. */
export function adaptGenerationSettings(config: CraftConfig): GenerationSettings {
  const preset = getCraftPreset(config.presetId);
  const base = config.generation
    ? structuredClone(config.generation)
    : structuredClone(preset.definition.recommended);
  if (!config.generation && base.figureProfile && config.scope === 'percussion') {
    base.figureProfile.scope = 'percussion';
    base.ingredients = figureIngredients(base.figureProfile);
  }

  const allowedMeters = config.generation ? selectedMeters(base) : compatibleMeters(config.presetId);
  const meters: CountMeter[] =
    config.meter !== 'auto' && allowedMeters.includes(config.meter)
      ? [config.meter]
      : [...allowedMeters];

  let ingredients: IngredientId[] = base.ingredients.filter(id => !excludedSet.has(id));
  let figureProfile = base.figureProfile ? { ...base.figureProfile } : undefined;
  let patterns: SixteenthPatternId[] | undefined = base.sixteenthPatterns
    ? [...base.sixteenthPatterns]
    : figureProfile
      ? [...selectedSixteenthPatterns(base)]
      : undefined;

  if (!config.elements.rests) {
    ingredients = ingredients.filter(id => !restIngredients.has(id));
    figureProfile = undefined;
  } else if (!ingredients.some(id => restIngredients.has(id))) {
    const fallbackRest: IngredientId = meters.every(m => m === '6/8') ? 'eighth-rest' : 'quarter-rest';
    ingredients = [...ingredients, fallbackRest];
    figureProfile = undefined;
  }

  if (!config.elements.dots) {
    ingredients = ingredients.filter(id => !dotIngredients.has(id));
    if (patterns) patterns = patterns.filter(p => p !== 'dotted-8-16');
    figureProfile = undefined;
  } else {
    const hasDottedNote = ingredients.some(id => dotIngredients.has(id) && !restIngredients.has(id));
    if (!hasDottedNote) {
      const added: IngredientId[] = [];
      if (ingredients.includes('half') && meters.some(m => m === '3/4' || m === '4/4')) {
        added.push('dotted-half');
      }
      if (ingredients.includes('eighth') || meters.some(m => m === '6/8')) {
        added.push('dotted-quarter');
      }
      if (added.length === 0) {
        if (!ingredients.includes('eighth')) added.push('eighth');
        added.push('dotted-quarter');
      }
      ingredients = [...new Set([...ingredients, ...added])];
      figureProfile = undefined;
    }
  }

  // Ties are applied in Rhythm Craft's post-pass when enabled so UIL figure
  // profiles remain intact without tripping generationIssue's UIL-tie guard.
  const adapted: GenerationSettings = {
    meters,
    measures: 2,
    ingredients,
    allowUnintuitiveNotation: Boolean(base.allowUnintuitiveNotation),
    ties: false,
    syncopation: Boolean(base.syncopation),
    ...(figureProfile ? { figureProfile } : {}),
    ...(!figureProfile && patterns && patterns.length ? { sixteenthPatterns: patterns } : {}),
  };

  if (generationIssue(adapted) !== null) {
    delete adapted.figureProfile;
    const needed: IngredientId[] = [...adapted.ingredients];
    if (meters.some(m => m !== '6/8') && !needed.includes('quarter')) needed.push('quarter');
    if (meters.includes('6/8') && !needed.includes('eighth')) needed.push('eighth');
    adapted.ingredients = needed;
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
    ? `Try ${brandNames.character}3–${brandNames.character}5 or UIL.`
    : `Try ${brandNames.character}2–${brandNames.character}5 or UIL.`;
  return `Needs ${needNames} — ${presetName} doesn’t include ${reasonText}. ${suggestion}`;
}

export interface BuildGoalAdaptation {
  readonly config: CraftConfig;
  readonly addedMaterials: readonly MaterialId[];
  readonly addedFeatures: readonly string[];
}

/**
 * Automatically enable rests, dots/ties, or dynamics/articulations when the active
 * upgrade still needs materials not supplied by the chosen rhythm configuration.
 */
export function effectiveConfigForBuildGoal(
  baseConfig: CraftConfig,
  progress: CraftProgress,
  pathId: CraftPathId,
): BuildGoalAdaptation {
  const missing = missingMaterialsForUpgrade(progress, pathId);
  const supplied = configSuppliedMaterials(baseConfig);
  const addedMaterials: MaterialId[] = [];
  const addedFeatures: string[] = [];
  let elements = { ...baseConfig.elements };

  if (missing.detail > 0 && !supplied.detail) {
    elements = { ...elements, rests: true };
    addedMaterials.push('detail');
    addedFeatures.push('rests');
  }
  if (missing.connectors > 0 && !supplied.connectors) {
    elements = { ...elements, dots: true, ties: true };
    addedMaterials.push('connectors');
    addedFeatures.push('dots & ties');
  }
  if (missing.decor > 0 && !supplied.decor) {
    elements = { ...elements, dynamics: true, articulations: true };
    addedMaterials.push('decor');
    addedFeatures.push('dynamics & articulations');
  }

  if (addedMaterials.length === 0) {
    return { config: baseConfig, addedMaterials, addedFeatures };
  }
  return {
    config: { ...baseConfig, elements },
    addedMaterials,
    addedFeatures,
  };
}

export function formatBuildGoalBoostNotice(
  upgradeName: string,
  adaptation: BuildGoalAdaptation,
): string {
  if (adaptation.addedMaterials.length === 0) return '';
  const mats = adaptation.addedMaterials
    .map(id => materialCatalog.find(m => m.id === id)!.label)
    .join(' & ');
  const feats = adaptation.addedFeatures.join(' and ');
  return `For ${upgradeName}, puzzles also add ${feats} so you can earn ${mats} (tap ? on any piece for help).`;
}

const configStorageKey = 'tuno:rhythm-craft:config';

function sanitizeOptionalGeneration(
  raw: unknown,
  fallbackPresetId: CraftPresetId,
  scope?: InstrumentScope,
): GenerationSettings | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Partial<GenerationSettings>;
  if (!Array.isArray(obj.ingredients) || !Array.isArray(obj.meters)) return undefined;
  const cleaned = cleanGeneration({
    meters: obj.meters.filter((m): m is CountMeter => typeof m === 'string' && allMeters.includes(m as CountMeter)),
    measures: 2,
    ingredients: obj.ingredients.filter((id): id is IngredientId => typeof id === 'string'),
    allowUnintuitiveNotation: Boolean(obj.allowUnintuitiveNotation),
    ties: Boolean(obj.ties),
    syncopation: Boolean(obj.syncopation),
    ...(Array.isArray(obj.sixteenthPatterns) ? { sixteenthPatterns: obj.sixteenthPatterns } : {}),
    teachingPreset: {
      id: fallbackPresetId,
      version: getCraftPreset(fallbackPresetId).definition.version,
      customized: true,
      ...(getCraftPreset(fallbackPresetId).group === 'uil' ? { scope: scope ?? 'general' } : {}),
    },
  });
  return generationIssue(cleaned) === null ? cleaned : undefined;
}

export function sanitizeCraftConfig(raw: unknown): CraftConfig {
  const defaults = defaultCraftConfig();
  if (!raw || typeof raw !== 'object') return defaults;
  const candidate = raw as Partial<CraftConfig>;
  const presetId: CraftPresetId = craftPresets.some(p => p.id === candidate.presetId)
    ? candidate.presetId!
    : defaults.presetId;
  const preset = getCraftPreset(presetId);
  const scope: InstrumentScope | undefined =
    preset.group === 'uil' && candidate.scope === 'percussion' ? 'percussion' : undefined;
  const presetDefaults = craftConfigForPreset(presetId, scope);
  const generation = sanitizeOptionalGeneration(candidate.generation, presetId, scope);
  const allowed = generation ? selectedMeters(generation) : compatibleMeters(presetId);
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
    ...(scope ? { scope } : {}),
    ...(generation ? { generation } : {}),
  };
}

/** Solo entry derives clean preset recipes when not customized, and preserves valid custom configs. */
export function sanitizeSoloCraftConfig(raw: unknown): CraftConfig {
  if (!raw || typeof raw !== 'object') return defaultCraftConfig();
  const candidate = raw as Partial<CraftConfig>;
  const presetId: CraftPresetId = craftPresets.some(p => p.id === candidate.presetId)
    ? candidate.presetId!
    : 'uno-1';
  const preset = getCraftPreset(presetId);
  const scope: InstrumentScope | undefined =
    preset.group === 'uil' && candidate.scope === 'percussion' ? 'percussion' : undefined;
  const generation = sanitizeOptionalGeneration(candidate.generation, presetId, scope);
  if (generation) {
    return sanitizeCraftConfig({ ...candidate, presetId, scope, generation });
  }
  return craftConfigForPreset(presetId, scope);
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
