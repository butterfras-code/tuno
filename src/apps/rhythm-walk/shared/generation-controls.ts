import { el, segmentedOption } from '../../../shared/ui/components.ts';
import {
  enableMeter,
  generationIssue,
  ingredients,
  selectedSixteenthPatterns,
  sixteenthPatterns,
  type GenerationSettings,
  type IngredientId,
} from './generation.ts';
import { meterPolicy, meters } from './meter.ts';
import { renderRhythmPattern, renderRhythmSymbol, renderTimeSignature } from './notation.ts';

export interface RhythmGenerationControlsOptions {
  readonly initial: GenerationSettings;
  readonly includeMeasures?: boolean;
  readonly excludeIngredients?: readonly IngredientId[];
  readonly extraFieldset?: HTMLElement;
  readonly onChange: (next: GenerationSettings, customize: boolean) => void;
  readonly onStatus?: (issue: string | null) => void;
}

/** Shared rhythm meter, vocabulary, sixteenth-grouping, and pattern editor used by Uno234 and Rhythm Craft. */
export function createRhythmGenerationControls(options: RhythmGenerationControlsOptions) {
  let generation = structuredClone(options.initial);
  generation.sixteenthPatterns = selectedSixteenthPatterns(generation);
  const excluded = new Set<IngredientId>(options.excludeIngredients ?? []);
  const includeMeasures = options.includeMeasures !== false;

  const node = el('div', 'settings-live-controls shared-exercise-settings');

  const lengthField = el('fieldset', 'exercise-length segmented-field');
  lengthField.dataset.setting = 'exercise-length';
  lengthField.append(el('legend', '', 'Measures'));
  const lengthSegments = el('div', 'segmented-options');
  for (const measures of [1, 2, 3, 4]) {
    const { label } = segmentedOption({
      label: `${measures} ${measures === 1 ? 'measure' : 'measures'}`,
      content: el('span', 'length-segment-number', String(measures)),
      type: 'radio',
      name: 'exercise-length',
      value: String(measures),
      checked: generation.measures === measures,
      changed: input => {
        generation = { ...generation, measures: Number(input.value) };
        emitChange(false);
      },
    });
    lengthSegments.append(label);
  }
  lengthField.append(lengthSegments);

  const meterField = el('fieldset', 'active-meters segmented-field');
  meterField.append(el('legend', '', 'Allowed Time Signatures'));
  const meterSegments = el('div', 'segmented-options');
  for (const meter of meters) {
    const { label, input } = segmentedOption({
      label: meter,
      content: renderTimeSignature(meterPolicy(meter).meter),
      type: 'checkbox',
      value: meter,
      checked: (generation.meters ?? [generation.meter ?? '4/4']).includes(meter),
      changed: control => {
        if (control.checked) generation = enableMeter(generation, meter);
        else {
          const { meter: _legacy, ...current } = generation;
          generation = {
            ...current,
            meters: (generation.meters ?? [generation.meter ?? '4/4']).filter(value => value !== meter),
          };
        }
        vocabulary.querySelectorAll<HTMLInputElement>('[data-ingredient]').forEach(elInput => {
          elInput.checked = generation.ingredients.includes(elInput.dataset.ingredient as IngredientId);
        });
        emitChange(true);
      },
    });
    input.dataset.meter = meter;
    meterSegments.append(label);
  }
  meterField.append(meterSegments);

  const vocabulary = el('div', 'active-ingredients');
  const vocabularyHeadings = el('div', 'ingredient-headings');
  vocabularyHeadings.append(el('h3', '', 'Allowed Notes'), el('h3', '', 'Allowed Rests'));
  vocabulary.append(vocabularyHeadings);
  for (const [value, name] of [
    ['whole', 'Whole'],
    ['half', 'Half'],
    ['quarter', 'Quarter'],
    ['eighth', 'Eighth'],
    ['16th', 'Sixteenth'],
  ] as const) {
    const valueRow = el('div', 'ingredient-value-row');
    valueRow.dataset.value = value;
    for (const rest of [false, true]) {
      const row = el('div', 'ingredient-row');
      row.setAttribute('role', 'group');
      row.setAttribute('aria-label', `${name} ${rest ? 'rests' : 'notes'}`);
      for (const ingredient of ingredients.filter(
        i =>
          !['sixteenth', 'dotted-eighth'].includes(i.id) &&
          !excluded.has(i.id) &&
          i.event.type === value &&
          (i.event.kind === 'rest') === rest,
      )) {
        const { label, input } = segmentedOption({
          label: ingredient.label,
          content: renderRhythmSymbol(ingredient.event),
          type: 'checkbox',
          value: ingredient.id,
          checked: generation.ingredients.includes(ingredient.id),
          changed: () => {
            generation = {
              ...generation,
              ingredients: ingredients
                .filter(
                  i =>
                    !excluded.has(i.id) &&
                    (vocabulary.querySelector<HTMLInputElement>(`[data-ingredient="${i.id}"]`)?.checked ??
                      generation.ingredients.includes(i.id)),
                )
                .map(i => i.id),
            };
            emitChange(true);
          },
        });
        input.dataset.ingredient = ingredient.id;
        label.classList.add('ingredient-toggle');
        label.title = ingredient.label;
        row.append(label);
      }
      valueRow.append(row);
    }
    vocabulary.append(valueRow);
  }

  const groupingOptions = el('div', 'sixteenth-grouping-options');
  for (const pattern of sixteenthPatterns) {
    const { label, input } = segmentedOption({
      label: pattern.label,
      content: renderRhythmPattern(pattern.events),
      type: 'checkbox',
      value: pattern.id,
      checked: selectedSixteenthPatterns(generation).includes(pattern.id),
      changed: () => {
        const selected = sixteenthPatterns
          .filter(p => groupingOptions.querySelector<HTMLInputElement>(`[data-sixteenth-pattern="${p.id}"]`)!.checked)
          .map(p => p.id);
        generation = {
          ...generation,
          sixteenthPatterns: selected,
          ingredients: [
            ...generation.ingredients.filter(id => !['sixteenth', 'dotted-eighth'].includes(id)),
            ...(selected.length ? ['sixteenth' as const] : []),
            ...(selected.includes('dotted-8-16') ? ['dotted-eighth' as const] : []),
          ],
        };
        emitChange(true);
      },
    });
    input.dataset.sixteenthPattern = pattern.id;
    label.title = pattern.label;
    groupingOptions.append(label);
  }
  vocabulary.querySelector('[data-value="16th"] .ingredient-row')!.append(groupingOptions);

  const patternFields = el('div', 'segmented-options pattern-toggles');
  for (const [key, id, title] of [
    ['allowUnintuitiveNotation', 'unintuitive-notation', 'Unusual Notation'],
    ['ties', 'ties', 'Ties'],
    ['syncopation', 'syncopation', 'Syncopation'],
  ] as const) {
    const { label, input } = segmentedOption({
      label: title,
      content: el('span', '', title),
      type: 'checkbox',
      value: id,
      checked: Boolean(generation[key]),
      changed: control => {
        generation = { ...generation, [key]: control.checked };
        emitChange(true);
      },
    });
    input.dataset.setting = id;
    input.dataset.generationKey = key;
    patternFields.append(label);
  }

  const generationStatus = el('p', 'setting-hint');
  generationStatus.setAttribute('role', 'status');

  function updateStatus() {
    const issue = generationIssue(generation);
    generationStatus.textContent = issue ?? '';
    generationStatus.hidden = !issue;
    options.onStatus?.(issue);
  }

  function sync(next: GenerationSettings) {
    generation = structuredClone(next);
    generation.sixteenthPatterns = selectedSixteenthPatterns(generation);
    if (includeMeasures) {
      lengthField.querySelectorAll<HTMLInputElement>('input').forEach(input => {
        input.checked = Number(input.value) === generation.measures;
      });
    }
    meterField.querySelectorAll<HTMLInputElement>('[data-meter]').forEach(input => {
      input.checked = (generation.meters ?? []).includes(input.dataset.meter as typeof meters[number]);
    });
    vocabulary.querySelectorAll<HTMLInputElement>('[data-ingredient]').forEach(input => {
      input.checked = generation.ingredients.includes(input.dataset.ingredient as IngredientId);
    });
    groupingOptions.querySelectorAll<HTMLInputElement>('[data-sixteenth-pattern]').forEach(input => {
      input.checked = selectedSixteenthPatterns(generation).some(id => id === input.dataset.sixteenthPattern);
    });
    patternFields.querySelectorAll<HTMLInputElement>('input').forEach(input => {
      input.checked = Boolean(
        generation[input.dataset.generationKey as 'allowUnintuitiveNotation' | 'ties' | 'syncopation'],
      );
    });
    updateStatus();
  }

  function emitChange(customize: boolean) {
    updateStatus();
    options.onChange(structuredClone(generation), customize);
  }

  node.append(
    meterField,
    ...(includeMeasures ? [lengthField] : []),
    ...(options.extraFieldset ? [options.extraFieldset] : []),
    vocabulary,
    patternFields,
    generationStatus,
  );
  updateStatus();

  return {
    node,
    statusEl: generationStatus,
    sync,
    updateStatus,
    setLocked(active: boolean) {
      node.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLButtonElement>('input, select, button').forEach(
        control => {
          control.disabled = active;
        },
      );
    },
  };
}
