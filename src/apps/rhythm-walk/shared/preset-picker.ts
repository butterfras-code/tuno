import { names as brandNames } from '../../../shared/brand/names.ts';
import { button, el, select, field, segmentedOption } from '../../../shared/ui/components.ts';
import { renderRhythmSymbol, renderRhythmPattern, renderTimeSignature } from './notation.ts';
import { generationIssue, ingredients, reachableSymbols, type IngredientId } from './generation.ts';
import type { GenerationSettings } from './generation.ts';
import { chosenMeter, generationLevels, keptMeters, levelMeters, resolveTeachingPreset, shortLevelLabel } from './teaching-presets.ts';
import type { TeachingPresetDefinition } from './teaching-presets.ts';
import { meterPolicy } from './meter.ts';
import type { CountMeter } from './meter.ts';
import { profileFigures, rhythmFigures } from './figures.ts';
import type { InstrumentScope } from './figures.ts';

/** Say whether the level's own rules still apply to the settings shown in Custom. */
function customContext(settings: GenerationSettings, namesMeter: boolean): string {
  const { teachingPreset } = settings;
  if (!teachingPreset) return 'Choose the rhythms for your next exercise.';
  const level = generationLevels.find(p => p.id === teachingPreset.id);
  if (!level) return 'Based on your settings';
  if (namesMeter && chosenMeter(settings)) return `${shortLevelLabel(settings)}. ${level.source ? 'Changing anything but length turns off the UIL figure and rest rules.' : 'Changing the notes, rests or patterns makes it custom.'}`;
  if (teachingPreset.customized) return `Based on ${level.label}, customized.${level.source ? ' The UIL figure and rest rules are off.' : ''}`;
  return `${level.label}, unchanged. ${level.source ? 'Changing anything but length turns off the UIL figure and rest rules.' : 'Changing anything but length makes it custom.'}`;
}

const listed = (items: readonly string[], word: string) => items.length < 2 ? items.join() : `${items.slice(0, -1).join(', ')} ${word} ${items.at(-1)}`;
const inMeasures = (count: number) => `${count} ${count === 1 ? 'measure' : 'measures'}`;
/** The Time signature row. Only one meter is ever used in an exercise. */
function meterRow(definition: TeachingPresetDefinition, current: () => GenerationSettings, choose: (meter?: CountMeter) => void) {
  const node = el('fieldset', 'level-meter segmented-field'); node.append(el('legend', '', 'Time signature'));
  const usual = definition.recommended.meters!, meters = levelMeters(definition);
  // A level that always uses one time signature has no mix to offer. Its own meter is the starting choice.
  const choices: (CountMeter | undefined)[] = [...(usual.length > 1 ? [undefined] : []), ...meters];
  const own = usual.length > 1 ? undefined : usual[0];
  const options = el('div', 'segmented-options');
  const inputs = choices.map(meter => {
    const { label, input } = segmentedOption({
      label: meter ?? 'Any of this level’s time signatures', content: meter ? renderTimeSignature(meterPolicy(meter).meter) : el('span', 'level-meter-any', 'Any'),
      type: 'radio', name: 'level-meter', value: meter ?? 'any', checked: false, changed: () => choose(meter),
    });
    options.append(label); return input;
  });
  const issue = (meter: CountMeter, measures: number) => generationIssue({ ...definition.recommended, meters: [meter], measures });
  const notes = el('div', 'level-meter-notes'), status = el('p'); status.setAttribute('role', 'status');
  node.append(options, notes);
  const unused = (meter: CountMeter | undefined): Set<string> => {
    const settings = { ...current(), meters: meter ? [meter] : usual };
    if (!meter || meter === own || generationIssue(settings)) return new Set();
    const used = reachableSymbols(settings, meter);
    return new Set((settings.figureProfile ? profileFigures(settings.figureProfile) : settings.ingredients).filter(id => !used.has(id)));
  };
  function describe(meter: CountMeter | undefined): string {
    const { measures } = current(), short = meters.filter(m => issue(m, measures));
    const enough = Math.max(...short.map(m => [1, 2, 3, 4].find(n => !issue(m, n))!));
    return [
      meter ? `Every exercise is in ${meter}.` : `Each exercise uses one: ${listed(meters.filter(m => usual.includes(m)), 'or')}.`,
      meter && !usual.includes(meter) && `${definition.label} usually uses ${listed(usual, 'or')}.`,
      unused(meter).size && `Faded symbols won’t appear in ${inMeasures(measures)} of ${meter}.`,
      short.length && `${listed(short, 'and')} ${short.length === 1 ? 'needs' : 'need'} at least ${inMeasures(enough)}.`,
    ].filter(Boolean).join(' ');
  }
  return { node, unused: () => unused(chosenMeter(current()) ?? own), update() {
    const meter = chosenMeter(current()) ?? own, { measures } = current();
    inputs.forEach((input, index) => {
      const choice = choices[index];
      // Two of the level's time signatures, saved from the dig, are neither Any nor one of them.
      input.checked = choice === meter && !(choice === undefined && keptMeters(current()));
      input.disabled = !input.checked && !!choice && !!issue(choice, measures);
    });
    const text = describe(meter); if (status.textContent !== text) status.textContent = text;
    // Hidden copies of every message keep the card the same height whichever is showing.
    notes.replaceChildren(status, ...choices.map(choice => { const copy = el('p', 'level-meter-space', describe(choice)); copy.setAttribute('aria-hidden', 'true'); return copy; }));
  } };
}

/** The rhythm counterpart of tuNotes' range chooser. All edits belong to its draft. */
export function rhythmPresetPicker(options: {
  editor: HTMLElement;
  details: HTMLElement;
  current: () => GenerationSettings;
  choose: (id: string, scope: InstrumentScope) => void;
  /** Adds the Time signature row to the selected level. Without a meter, the level goes back to its own. */
  chooseMeter?: (meter?: CountMeter) => void;
  excludeIngredients?: readonly IngredientId[];
  recommendedId?: string;
  presetExtras?: (presetId: string) => readonly string[];
}) {
  const node = el('div', 'rhythm-preset-picker');
  const tabs = el('div', 'rhythm-preset-tabs'); tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Rhythm preset category');
  const panel = el('section', 'rhythm-preset-panel'); panel.id = 'rhythm-preset-panel'; panel.setAttribute('role', 'tabpanel');
  const list = el('div', 'rhythm-preset-list');
  const custom = el('div', 'rhythm-preset-custom'); custom.append(options.editor, options.details);
  const context = el('p', 'setting-hint'); context.setAttribute('role', 'status');
  let category = 0;
  /** The level in use. A chosen time signature still counts as the level. */
  const levelInUse = (current = options.current()) => options.chooseMeter && chosenMeter(current) || !current.teachingPreset?.customized ? current.teachingPreset?.id : undefined;
  // Choosing a meter updates the card in place, so the row keeps its focus and the list its position.
  let shown = '', refreshCard: (() => void) | undefined;
  const scope = select([{ value: 'general', label: 'General' }, { value: 'percussion', label: 'Percussion' }], () => {
    const current = options.current();
    if (current.teachingPreset?.id.startsWith('uil-') && !current.teachingPreset.customized) {
      const meter = chosenMeter(current);
      options.choose(current.teachingPreset.id, scope.value as InstrumentScope);
      if (meter) options.chooseMeter?.(meter);
    }
    render();
  });
  const scopeField = field('UIL instrument scope', scope);
  const buttons = [`${brandNames.character}’s Choice`, 'UIL Sight Reading', 'Custom'].map((name, index) => {
    const tab = button(name, () => show(index)); tab.id = `rhythm-preset-tab-${index}`;
    tab.setAttribute('role', 'tab'); tab.setAttribute('aria-controls', panel.id);
    tab.addEventListener('keydown', event => {
      const next = event.key === 'ArrowRight' ? (index + 1) % 3 : event.key === 'ArrowLeft' ? (index + 2) % 3 : event.key === 'Home' ? 0 : event.key === 'End' ? 2 : undefined;
      if (next !== undefined) { event.preventDefault(); show(next); buttons[next]!.focus(); }
    });
    tabs.append(tab); return tab;
  });
  function show(index: number) {
    // Tabs are views. Only an edit in the Custom editor customizes the level.
    category = index; render();
  }
  function render() {
    const current = options.current();
    buttons.forEach((tab, index) => { tab.setAttribute('aria-selected', String(index === category)); tab.tabIndex = index === category ? 0 : -1; });
    panel.setAttribute('aria-labelledby', buttons[category]!.id);
    list.hidden = category === 2; custom.hidden = category !== 2; scopeField.hidden = category !== 1;
    const message = category === 1 ? 'Allowed figures and rests' : category === 2 ? customContext(current, !!options.chooseMeter) : '';
    if (context.textContent !== message) context.textContent = message;
    context.hidden = !context.textContent;
    const key = [category, scope.value, levelInUse(current), current.measures].join();
    if (refreshCard && key === shown) { refreshCard(); return; }
    shown = key; refreshCard = undefined;
    list.replaceChildren();
    if (category === 2) return;
    for (const preset of generationLevels.filter(p => Boolean(p.source) === (category === 1))) {
      const resolution = resolveTeachingPreset(preset, undefined, scope.value as InstrumentScope);
      const card = el('div', 'rhythm-preset-card'); card.dataset.presetId = preset.id;
      const selected = levelInUse(current) === preset.id;
      card.classList.toggle('is-selected', selected);
      const choose = button('', () => { options.choose(preset.id, scope.value as InstrumentScope); render(); list.querySelector<HTMLButtonElement>(`[data-preset-id="${preset.id}"] .rhythm-preset-select`)?.focus(); });
      choose.classList.add('rhythm-preset-select'); choose.disabled = !resolution.supported;
      choose.setAttribute('aria-pressed', String(selected)); choose.setAttribute('aria-label', preset.label);
      const heading = el('span', 'rhythm-preset-heading');
      heading.append(el('strong', '', preset.label));
      if (options.recommendedId === preset.id) {
        heading.append(el('span', 'rc-level-badge', 'Good first choice'));
      }
      heading.append(el('span', 'rhythm-preset-check', selected ? '✓' : ''));
      const symbols = el('span', 'rhythm-preset-symbols');
      const settings = resolution.supported ? resolution.settings : preset.recommended;
      const excluded = new Set(options.excludeIngredients ?? []);
      const previews = settings.figureProfile
        ? profileFigures(settings.figureProfile).map(id => ({ id, label: id, events: rhythmFigures[id].events }))
        : ingredients
            .filter(i => settings.ingredients.includes(i.id) && !excluded.has(i.id))
            .map(i => ({ id: i.id, label: i.label, events: [i.event] }));
      for (const preview of previews) {
        const symbol = el('span', 'rhythm-preset-symbol'); symbol.title = preview.label; symbol.dataset.symbol = preview.id;
        symbol.append(preview.events.length === 1 ? renderRhythmSymbol(preview.events[0]!) : renderRhythmPattern(preview.events)); symbols.append(symbol);
      }
      const labels = previews.map(p => p.label).join(', ');
      symbols.setAttribute('aria-label', `Allowed ${preset.source ? 'figures' : 'symbols'}: ${labels}`);
      const customExtras = options.presetExtras?.(preset.id) ?? [];
      const extras = [settings.ties && 'Ties', settings.syncopation && 'Syncopation', settings.allowUnintuitiveNotation && 'Unusual notation', ...customExtras].filter(Boolean);
      const row = selected && options.chooseMeter && levelMeters(preset).length ? meterRow(preset, options.current, options.chooseMeter) : undefined;
      const footer = el('span', 'rhythm-preset-meta', [...(row ? [] : settings.meters ?? []), ...extras].join(' · '));
      footer.hidden = !footer.textContent;
      choose.setAttribute('aria-description', `${labels}. ${footer.textContent}`);
      choose.append(heading, symbols, footer);
      const edit = button('', () => { if (!row) options.choose(preset.id, scope.value as InstrumentScope); show(2); buttons[2]!.focus(); });
      edit.classList.add('rhythm-preset-edit'); edit.setAttribute('aria-label', `Customize ${preset.label}`); edit.title = `Customize ${preset.label}`; edit.disabled = !resolution.supported;
      edit.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l4 4M4 20l5-1L20 8a2.8 2.8 0 0 0-4-4L5 15z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
      card.append(choose, edit);
      if (row) {
        refreshCard = () => {
          row.update();
          const unused = row.unused(), missing = previews.filter(p => unused.has(p.id)).map(p => p.label);
          symbols.querySelectorAll<HTMLElement>('.rhythm-preset-symbol').forEach(symbol => symbol.classList.toggle('is-unused', unused.has(symbol.dataset.symbol!)));
          choose.setAttribute('aria-description', [labels + '.', footer.textContent && footer.textContent + '.', missing.length && `Not in these exercises: ${missing.join(', ')}.`].filter(Boolean).join(' '));
        };
        card.append(row.node); refreshCard();
      }
      if (!resolution.supported) card.append(el('span', 'setting-hint', 'Unavailable for this scope'));
      list.append(card);
    }
  }
  panel.append(scopeField, context, list, custom); node.append(tabs, panel);
  return { node, refresh: render, open() {
    const identity = options.current().teachingPreset;
    category = !identity || !levelInUse() ? 2 : identity.id.startsWith('uil-') ? 1 : 0;
    scope.value = identity?.scope ?? 'general'; shown = ''; render();
  } };
}
