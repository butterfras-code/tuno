import { confirmProfileDefault, confirmedProfileDefault, clearNoteChoices, forgetNotes, personalChoice, rememberRange, restoredPreset } from '../persistence/class-range.ts';
import { names as brandNames } from '../../../shared/brand/names.ts';
import { el, recommendAction } from '../../../shared/ui/components.ts';
import { clefForPitch, isWorking, modifiersFor, rangeSpan, generatedPresetName, defaultPreset, findPresetSource, normalizePreset, presets, receivedRange, unnamed, workingRange } from '../domain/presets.ts';
import type { Preset, PresetSource } from '../domain/presets.ts';
import { elsewhere, isVersion2, openSaved } from '../domain/saved-range.ts';
import { customized } from '../domain/collection.ts';
import { storedSource } from '../domain/tug-range.ts';
import { pitchLabel, spelling, theoretical, chromatic, diatonic } from '../domain/notation.ts';
import { titleCase, presetPicker } from './preset-picker.ts';
import { customConfigurator } from './custom-configurator.ts';
import { rangePicker } from './range-picker.ts';
import type { CopyPlayers } from './range-picker.ts';
import { renderStaff } from './staff.ts';
import { MAX_BYTES, NotesStore, parseBackup } from '../persistence/store.ts';
import type { Snapshot } from '../persistence/store.ts';
import { freeId, unreadMessage, unreadMessages, unreadNotice, unreadPreset } from '../persistence/unread.ts';
export function button(text: string, action: () => void) { const b = el('button','control',text); b.type = 'button'; b.addEventListener('click',action); return b; }
function select(label: string, values: readonly (string | readonly [string,string])[], initial: string) {
  const node = el('label','setting',label); const input = el('select','control'); input.setAttribute('aria-label',label);
  for (const value of values) { const [id,name] = typeof value === 'string' ? [value,value] : value; const option = el('option','',name); option.value = id; input.append(option); }
  input.value = initial; node.append(input); return { node,input };
}
function endpoints(preset: Preset) {
  const pool = preset.collection ? preset.pool :
    [...preset.pool].sort((a,b) => diatonic(a)-diatonic(b) || chromatic(a)-chromatic(b));
  return {low:pool[0]!, high:pool.at(-1)!};
}
export function renderRangeEndpoints(preview: HTMLElement, preset: Preset, showSignature = false) {
  const {low,high} = endpoints(preset);
  for (const [label,pitch] of [['Low note',low],['High note',high]] as const) {
    const endpoint = el('div','range-endpoint');
    const staff = renderStaff(pitch,clefForPitch(preset,pitch),preset.key,preset.keyless,showSignature); staff.classList.replace('staff','endpoint-staff');
    endpoint.append(el('h4','',label),el('output','',pitchLabel(pitch)),staff); preview.append(endpoint);
  }
}
export type RangeNotationPreference = { get: () => boolean; set: (value: boolean) => void };

export function soloSetup(store: NotesStore, personal: boolean, game?: 'memory' | 'yard-guard') {
  const setup = presetSetup(store, game ? game + '-' : '', undefined, game !== 'memory', !!game, undefined, personal, !game);
  const trigger = setup.rangeTrigger;
  let start: HTMLButtonElement | undefined;
  function present() {
    if (!start) return;
    const established = setup.established() || (personal && confirmedProfileDefault(store));
    const inline = setup.node.classList.contains('has-tug');
    const ready = (inline || established) && !start.disabled;
    trigger.textContent = established ? 'Change notes' : game ? 'Choose notes' : 'Choose Notes';
    recommendAction(trigger, !ready);
    recommendAction(start, ready);
  }
  return { ...setup, present, bindStart(button: HTMLButtonElement, supplied: boolean) {
    start = button;
    if (supplied) setup.establish();
    setup.onRangeChoice(present);
    present();
  }};
}

export function presetSetup(store: NotesStore, idPrefix = '', copyPlayers?: CopyPlayers, allowAdaptive = true, allSpellings = false,
  notation?: RangeNotationPreference, personal = false, written = false) {
  /** Practice and Challenge are `written`: they also open saved ranges with a key past seven signs or doubles. */
  const normalize = (source: PresetSource) => (written ? openSaved : normalizePreset)(source, { legacySpellings: allSpellings });
  const node = el('div','preset-setup');
  const overview = el('div','preset-overview');
  let current: Preset | undefined, currentSource: PresetSource | undefined;
  let selectionError = '';
  /** The saved choice cannot be read, so a built-in range stands in for it. The saved choice stays. */
  let standIn = '';
  let changed = () => {}, editing = false, draft: Preset | undefined, returnFocus: HTMLElement | undefined;
  let adaptiveChoice = (_enabled: boolean) => {};
  let rangeChoice = () => {};
  let established = false;
  function commitChoice() {
    if (standIn) {
      standIn = '';
      standInNotice.hidden = true;
      standInNotice.textContent = '';
    }
    if (personal && current) rememberRange(store, current, showKeySignature());
    if (current) established = true;
    rangeChoice();
  }
  const showKeySignature = () => notation?.get() ?? store.data.configuration.showKeySignature ?? false;
  function applyNotation(value: boolean, save?: PresetSource) {
    notation?.set(value);
    if (notation && !save) return;
    store.update(data => {
      if (!notation) data.configuration.showKeySignature = value;
      if (save) { data.customPresets.push(save); data.configuration.presetId = save.id; }
    });
  }
  const pickerUI = presetPicker(() => store.myRanges(),id => {
    if (id === 'custom') openEditor(defaultPreset); else selectPreset(id);
  },idPrefix,true,'Preset',{
    begin: () => {
      const source = currentSource, selected = current, error = selectionError, notice = standIn;
      return () => { currentSource = source; current = selected; selectionError = error; standIn = notice; renderOverview(); };
    },
    select: id => selectPreset(id),
    range: () => preview,
    notation: {
      get: showKeySignature,
      preview: () => {}, // Gameplay notation does not alter preset previews.
      apply: value => {
        applyNotation(value);
        renderOverview();
      },
    },
  });
  const picker = pickerUI.picker;
  const editor = customConfigurator(() => { if (editing) summarizeDraft(); },idPrefix);
  const frame = el('section','custom-editor'); frame.hidden = true; frame.setAttribute('aria-label','Custom range editor');
  const heading = el('h2','','Custom range');
  const summary = el('p','preset-summary'); summary.id = `${idPrefix}preset-summary`; summary.setAttribute('role','status');
  const preview = el('div','preset-preview range-grid');
  const previewScene = el('div','preset-preview-scene');
  const companion = el('div','preset-preview-companion'); companion.hidden = true;
  previewScene.append(preview,companion);
  const saveName = el('input','control'); saveName.maxLength = 80; saveName.setAttribute('aria-label','Custom preset name');
  let nameOverride = false;
  const draftSource = () => {
    const source = editor.source('custom-current','Custom');
    const generated = generatedPresetName(source);
    if (!nameOverride) saveName.value = generated;
    return {...source,name:saveName.value.trim() || generated};
  };
  saveName.addEventListener('input',() => { nameOverride = !!saveName.value.trim(); summarizeDraft(); });
  const savePanel = el('label','setting custom-save-name','Preset name'); savePanel.append(saveName); savePanel.hidden = true;
  const message = el('p','custom-save-message'); message.setAttribute('role','status');
  const saveToggle = button('Save as preset…',() => {
    savePanel.hidden = !savePanel.hidden;
    saveToggle.textContent = savePanel.hidden ? 'Save as preset…' : 'Back to editing';
    saveToggle.setAttribute('aria-expanded',String(!savePanel.hidden));
    apply.textContent = savePanel.hidden ? 'Use range' : 'Save preset';
    if (!savePanel.hidden) { saveName.focus(); saveName.select(); }
  }); saveToggle.classList.add('custom-save-toggle'); saveToggle.setAttribute('aria-expanded','false');
  const apply = button('Use range',() => {
    if (!draft) return;
    try {
      let source = draftSource();
      if (!savePanel.hidden) {
        source = {...source,id:`custom-${crypto.randomUUID()}`};
        store.update(data => { data.customPresets.push(source); data.configuration.presetId = source.id; });
      }
      currentSource = source; current = normalize(source); closeEditor(); commitChoice();
    } catch (error) { message.textContent = (error as Error).message; }
  }); apply.classList.add('control--primary');
  const cancel = button('Cancel',() => closeEditor());
  const actions = el('div','custom-editor-actions'); actions.append(saveToggle,cancel,apply);
  const footer = el('div','custom-editor-footer'); footer.append(summary,savePanel,message,actions);
  frame.append(heading,editor.node,footer);
  const adjustRange = button('Adjust range',() => { if (currentSource) openEditor(storedSource(current ?? currentSource)); }); adjustRange.classList.add('adjust-range');
  let draftPicker: {
    source: PresetSource; signature: boolean;
    choose: (source: PresetSource, signature: boolean, save: boolean, adaptive?: boolean) => void;
  } | undefined;
  function applyRange(source: PresetSource, signature: boolean, save: boolean, adaptive?: boolean) {
    const normalized = normalize(source);
    applyNotation(signature,save ? source : undefined);
    currentSource = source; current = normalized; selectionError = ''; closeEditor(false);
    if (adaptive !== undefined) adaptiveChoice(adaptive);
    commitChoice();
  }
  /** Shows the new name at once when the range is in use. */
  function renameRange(id: string, name: string) {
    const source = store.renamePreset(id,name);
    if (currentSource?.id === id) { currentSource = source; current = normalize(source); renderOverview(); }
    return source;
  }
  /** Its scores go with it. A range in use stays in use, as one that is not saved. */
  function deleteRange(id: string) {
    store.removePreset(id);
    if (currentSource?.id !== id) return;
    currentSource = {...currentSource,id:workingRange}; current = normalize(currentSource);
    renderOverview(); commitChoice();
  }
  const rangePickerUI = rangePicker(idPrefix,(id,enabled,showKeySignature) => {
    if (draftPicker) {
      const source = findPresetSource(id, store.data.customPresets, 'custom');
      if (source) draftPicker.choose(source,showKeySignature,false,enabled);
      return;
    }
    applyNotation(showKeySignature);
    selectPreset(id); adaptiveChoice(enabled); commitChoice();
  },{
    current: () => storedSource(draftPicker?.source ?? currentSource ?? defaultPreset),
    saved: () => store.myRanges(),
    unread: () => unreadMessages(store.data,brandNames.tunotes),
    written,
    customNotice: () => {
      const source = draftPicker?.source ?? currentSource;
      if (!source?.key || !isVersion2(source) || !theoretical(source.key)) return undefined;
      return `Custom can’t edit ${spelling(source.key.tonic)} major yet. It starts a new range in ${spelling(storedSource(source).key!.tonic)} major, without individual note choices. The saved range stays.`;
    },
    apply: (source,showKeySignature,save) => {
      if (draftPicker) draftPicker.choose(source,showKeySignature,save);
      else applyRange(source,showKeySignature,save);
    },
    showKeySignature: () => draftPicker?.signature ?? showKeySignature(),
  },copyPlayers,allowAdaptive, personal ? { recent: true, forget: () => forgetNotes(store) } : undefined);
  picker.after(rangePickerUI.trigger);
  const standInNotice = el('p','preset-stand-in'); standInNotice.id = `${idPrefix}preset-stand-in`; standInNotice.setAttribute('role','status'); standInNotice.hidden = true;
  overview.append(standInNotice,pickerUI.node,previewScene,summary,adjustRange); node.append(overview,frame,rangePickerUI.dialog);

  function describe(preset: Preset) {
    const {low,high} = endpoints(preset);
    const label = preset.collection ? rangeSpan(preset,preset.pool.map(pitchLabel)) : pitchLabel(low)+'–'+pitchLabel(high);
    const modifiers = modifiersFor(preset);
    const additions = modifiers.filter(m => m !== 'key').map(m => ({flat:'flats',natural:'naturals',sharp:'sharps'}[m])).join(', ');
    const clefs = (preset.availableClefs ?? [preset.clef]).map(titleCase).join(' / ');
    return `${modifiers.includes('key') ? `${spelling(preset.key.tonic)} Major` : 'No key signature'} · ${label} · ${preset.content === 'lines-and-spaces' ? 'Lines and Spaces' : titleCase(preset.content)}${additions ? ` (${additions})` : ''}${customized(preset.collection) ? ' (individual notes chosen)' : ''} · ${clefs} ${preset.availableClefs && preset.availableClefs.length > 1 ? 'clefs' : 'clef'}`;
  }
  function summarizeDraft() {
    message.textContent = '';
    try { draft = normalize(draftSource()); summary.textContent = describe(draft); editor.describe(draft); }
    catch (error) {
      draft = undefined; editor.clearDescription();
      summary.textContent = (error as Error).message.replace('Select at least one modifier.', 'Turn on a key signature or choose an additional spelling.').replace('These settings produce an empty pool. Widen the range or change content or modifiers.', 'No notes match these settings. Widen the range or change staff content or spellings.');
    }
    apply.disabled = !draft;
  }
  function renderOverview() {
    if (standInNotice.textContent !== standIn) standInNotice.textContent = standIn; // A repeat would be read aloud again.
    standInNotice.hidden = !standIn;
    preview.replaceChildren();
    if (currentSource) pickerUI.set(currentSource.id,currentSource.name);
    if (!current) summary.textContent = selectionError;
    if (current) {
      pickerUI.set(current.id,current.name); summary.textContent = describe(current);
      if (!node.classList.contains('has-tug')) renderRangeEndpoints(preview,current,showKeySignature());
    }
    changed();
  }
  function openEditor(source: PresetSource) {
    returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : picker;
    // All changes stay in the editor until applied, including edits to saved presets.
    editing = true; overview.hidden = true; frame.hidden = false; node.classList.add('is-editing');
    footer.prepend(summary); nameOverride = false; savePanel.hidden = true; saveToggle.textContent = 'Save as preset…'; saveToggle.setAttribute('aria-expanded','false'); apply.textContent = 'Use range';
    editor.load(source); editor.resetView(); editor.focus();
  }
  function closeEditor(focus = true) {
    editing = false; frame.hidden = true; overview.hidden = false; node.classList.remove('is-editing');
    previewScene.after(summary); renderOverview();
    if (focus) (returnFocus?.isConnected && returnFocus.getClientRects().length ? returnFocus : picker).focus();
  }
  function selectPreset(id: string) {
    const found = findPresetSource(id, store.data.customPresets, 'custom');
    settle(found, found ? undefined : unreadPreset(store.data,id));
  }
  function settle(found: PresetSource | undefined, unread?: Parameters<typeof unreadMessage>[0]) {
    const later = found && !written && isVersion2(found) ? elsewhere(found) : unread && unreadMessage(unread, brandNames.tunotes);
    currentSource = !later && found || defaultPreset;
    standIn = later ? `${later} Using ${defaultPreset.name} for now.` : '';
    try { current = normalize(currentSource); selectionError = ''; }
    catch (error) { current = undefined; selectionError = (error as Error).message; }
    closeEditor(false);
  }
  /** The working range has no place in a full list. It can still be played, without a record. */
  const noRoom = (id: string) => store.tugRanges && isWorking(id) && store.rangesFull && !store.data.customPresets.some(p => p.id === id);
  function persistCurrent(create = false) {
    if (!currentSource || !current || editing) return false;
    if (!store.tugRanges && isVersion2(current)) return true; // Played, never recorded.
    if (!presets.some(p => p.id === current!.id)) {
      if (store.tugRanges && !create) {
        if (store.savedRange(currentSource.id)) return true; // Practice never rewrites a preset.
        // A preset deleted in another tab is still in use here. It does not return to the list.
        // Neither does one from a link or a class. As the working range it would replace the student's own.
        if (!unnamed(currentSource.id) && currentSource.id !== receivedRange) { currentSource = {...currentSource,id:workingRange}; current = normalize(currentSource); }
      }
      if (noRoom(currentSource.id)) return true;
      const id = freeId(store.data,currentSource.id);
      if (id !== currentSource.id) { currentSource = {...currentSource,id}; current = normalize(currentSource); }
      const source = currentSource;
      store.automaticPreset(source.id);
      store.update(data => { const index = data.customPresets.findIndex(p => p.id === source.id); if (index < 0) data.customPresets.push(source); else data.customPresets[index] = source; });
    }
    return true;
  }
  function loadRange(preset: Preset) {
    const {pool,version,...source} = preset;
    standIn = '';
    currentSource = source;
    current = allSpellings ? normalize(source) : preset;
    selectionError = '';
    closeEditor(false);
  }
  let returning: Preset | undefined;
  function refresh() {
    returning = undefined;
    established = false;
    const choice = personal ? personalChoice(store) : undefined;
    if (!choice) {
      const profile = personal ? store.profile() : undefined;
      selectPreset(profile?.defaultPresetId ?? store.data.configuration.presetId);
      established = personal && !standIn && isVersion2(currentSource);
      return;
    }
    store.data.configuration.showKeySignature = choice.range.showKeySignature;
    const preset = restoredPreset(store, choice);
    if (!written && isVersion2(preset)) { settle(preset); return; }
    if (choice.explicit) returning = preset;
    established = choice.explicit || preset.id !== defaultPreset.id;
    loadRange(preset);
    return choice.range;
  }
  const savedRange = refresh();
  rangePickerUI.dialog.addEventListener('close', () => { draftPicker = undefined; });
  return { node,picker,savedRange,
    showKeySignature, applyRange, renameRange, deleteRange,
    presetById: (id: string) => store.savedRange(id),
    saveRange: (source: PresetSource, name: string) => store.savePreset(source,name),
    unrecorded: (id: string) => !!store.profile() && noRoom(presets.some(p => p.id === id) || store.savedRange(id) || id === 'custom-current' ? id : workingRange),
    /** Resolves to the reason when changes are not on this device. */
    saved: async () => { await store.flush(); return store.durable ? '' : store.message; },
    browse(from: HTMLElement, draft: NonNullable<typeof draftPicker>, all = false) {
      draftPicker = draft;
      rangePickerUI.browse(from, all ? undefined : draft.source);
    },
    established: () => established,
    establish: () => { established = true; },
    continuing: () => !!returning && current === returning,loadRange,rangeTrigger: rangePickerUI.trigger,rangeContext: rangePickerUI.forContext,refresh,refreshNotation: renderOverview,companion, setupPresentation: (enabled: boolean) => {
    pickerUI.separateName(enabled); companion.hidden = !enabled;
    adjustRange.textContent = enabled ? 'Customize…' : 'Adjust range';
    if (enabled) {
      picker.remove(); rangePickerUI.trigger.remove(); adjustRange.remove();
    } else {
      pickerUI.node.append(picker,rangePickerUI.trigger); overview.append(adjustRange);
    }
  }, editCurrent: () => { if (currentSource) openEditor(storedSource(current ?? currentSource)); }, selectPreset,
    onAdaptiveChoice: (fn: (enabled: boolean) => void) => { adaptiveChoice = fn; },
    onRangeChoice: (fn: () => void) => { rangeChoice = fn; },
    selected: () => editing ? undefined : current, onChange: (fn: () => void) => { changed = fn; },
    saveForRoster: () => {
      if (editing || !currentSource) return undefined;
      try {
        if (currentSource.id === 'custom-current' || isWorking(currentSource.id)) { currentSource = {...currentSource,id:`custom-${crypto.randomUUID()}`}; current = normalize(currentSource); }
        if (!persistCurrent(true)) return undefined;
        renderOverview(); return current;
      } catch (error) { summary.textContent = (error as Error).message; return undefined; }
    },
    saveConfiguration: (selfPaced: boolean) => {
      try {
        if (!persistCurrent()) return false;
        store.update(data => { if (!standIn && store.records(current!)) data.configuration.presetId = current!.id; data.configuration.selfPaced = selfPaced; }); return true;
      } catch (error) { summary.textContent = (error as Error).message; return false; }
    }
  };
}
export function localData(store: NotesStore, reload: () => void, playerChanged: () => void = () => {}) {
  const node = el('details','local-data'); node.append(el('summary','','Profiles and backups'));
  node.append(el('p','muted','Profiles save progress on this device. Export a backup to keep a copy. Guest progress lasts until you close the app.'));
  let remembering = false;
  const remember = button('Remember progress', () => {
    store.update(data => {
      data.configuration.remember = !remembering;
      const profile = data.profiles.find(p => p.id === data.configuration.profileId) ?? data.profiles[0];
      if (!profile) return;
      if (data.configuration.remember) data.configuration.profileId = profile.id;
      data.configuration.presetId = data.configuration.remember ? profile.defaultPresetId : defaultPreset.id;
    });
    refresh();
  });
  remember.id = 'remember-progress';
  const rememberLabel = el('label','pace-option'); rememberLabel.append(remember);
  const profiles = select('Saved profile',[['','No saved profiles']], ''); profiles.input.id = 'profile';
  const selectedProfile = () => store.data.profiles.find(p => p.id === store.data.configuration.profileId) ?? store.data.profiles[0];
  const create = button('Add profile',() => {
    try {
      store.update(data => {
        const p = { id: crypto.randomUUID(), name: `Profile ${data.profiles.length+1}`, results: [], contexts: [], defaultPresetId: data.configuration.presetId };
        data.profiles.push(p); data.configuration.profileId = p.id; data.configuration.remember = true;
      });
      refresh(); showSaved(); name.focus(); name.select();
    } catch (error) { status.textContent = (error as Error).message; }
  });
  const card = el('section','profile-card');
  const heading = el('h3');
  const name = el('input','control'); name.maxLength = 40; name.setAttribute('aria-label','Profile name'); name.placeholder = 'Profile name';
  const nameLabel = el('label','setting','Name'); nameLabel.append(name);
  const profilePreset = presetPicker(() => store.myRanges(),id => {
    const p = selectedProfile(); if (!p) return;
    store.saveProfileDefault(p.id,id); confirmProfileDefault(store,id); refresh();
    showSaved();
  },'profile-',false,'Default preset');
  const status = el('p'); status.setAttribute('role','status'); status.id = 'storage-status';
  const kept = el('p','unread-data'); kept.id = 'unread-data';
  const saved = el('p','profile-save-status'); saved.setAttribute('role','status');
  let saveNotice = 0;
  function showSaved() {
    const own = ++saveNotice;
    saved.textContent = store.durable ? 'Saving changes…' : 'Changes kept in memory only.';
    void Promise.resolve(store.flush()).then(() => {
      if (saveNotice === own) saved.textContent = store.durable ? 'Changes saved.' : 'Changes kept in memory only.';
    });
  }
  const history = el('p'); history.id = 'profile-history';
  const previous = button('Prev',() => selectNearby(-1)); previous.setAttribute('aria-label','Previous profile');
  const next = button('Next',() => selectNearby(1)); next.setAttribute('aria-label','Next profile');
  const navigation = el('div','profile-navigation'); navigation.append(previous,next);
  const remove = button('Delete profile',() => {
    const id = selectedProfile()?.id;
    if (!id || !window.confirm('Delete this local profile and all its learning and results on this device?')) return;
    store.update(data => {
      const index = data.profiles.findIndex(p => p.id === id); data.profiles.splice(index,1);
      const selected = data.profiles[index] ?? data.profiles[index-1];
      data.configuration.profileId = selected?.id ?? null;
      if (data.configuration.remember) data.configuration.presetId = selected?.defaultPresetId ?? defaultPreset.id;
    }); refresh(); saved.textContent = ''; profiles.input.focus();
  }); remove.classList.add('control--destructive'); remove.setAttribute('aria-label','Delete selected profile');
  const footer = el('div','profile-card-footer'); footer.append(navigation,remove);
  card.append(heading,nameLabel,profilePreset.node,history,footer,saved);
  const refresh = () => {
    remembering = store.data.configuration.remember; remember.setAttribute('aria-pressed',String(remembering)); profiles.input.replaceChildren();
    if (!store.data.profiles.length) { const empty = el('option','','No saved profiles'); empty.value = ''; profiles.input.append(empty); }
    store.data.profiles.forEach((p,index) => { const o = el('option','',`${p.name} · ${index+1}`); o.value = p.id; profiles.input.append(o); });
    const p = selectedProfile(); profiles.input.value = p?.id ?? ''; profiles.input.disabled = !p;
    card.hidden = !p;
    if (p) {
      const index = store.data.profiles.indexOf(p);
      heading.textContent = `Profile ${index+1} settings`; name.value = p.name;
      profilePreset.set(p.defaultPresetId,findPresetSource(p.defaultPresetId, store.data.customPresets, 'custom')?.name ?? unreadPreset(store.data,p.defaultPresetId)?.name ?? 'Unavailable range');
      previous.disabled = index === 0; next.disabled = index === store.data.profiles.length-1;
    }
    history.textContent = p ? `${p.results.length} recent sessions · ${p.results.reduce((sum,r) => sum+r.correct,0)} correct notes in retained history. Last session: ${p.results.at(-1)?.challenge?.raceInput ? brandNames.zoomies + ' · ' : ''}${p.results.at(-1)?.correct ?? 0} correct / ${p.results.at(-1)?.attempts ?? 0} attempts.` : 'Guest: progress stays in this session only.';
    status.textContent = store.message; kept.textContent = unreadNotice(store.data,brandNames.tunotes); kept.hidden = !kept.textContent; playerChanged();
  };
  profiles.input.addEventListener('change',() => { store.update(data => { data.configuration.profileId = profiles.input.value; const p = data.profiles.find(p => p.id === data.configuration.profileId); if (p && data.configuration.remember) data.configuration.presetId = p.defaultPresetId; }); refresh(); saved.textContent = ''; });
  name.addEventListener('blur',() => {
    const p = selectedProfile(); if (!p) return;
    const next = name.value.trim();
    if (!next) { name.value = p.name; status.textContent = 'Give the profile a name.'; saved.textContent = ''; return; }
    if (next === p.name) return;
    try { store.update(data => { data.profiles.find(v => v.id === p.id)!.name = next; }); refresh(); showSaved(); }
    catch (error) { status.textContent = (error as Error).message; name.value = p.name; }
  });
  name.addEventListener('keydown',event => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); name.blur(); profiles.input.focus(); } });
  function selectNearby(delta: number) {
    const index = store.data.profiles.findIndex(p => p.id === selectedProfile()?.id);
    const target = store.data.profiles[index+delta]; if (!target) return;
    store.update(data => { data.configuration.profileId = target.id; if (data.configuration.remember) data.configuration.presetId = target.defaultPresetId; }); refresh(); saved.textContent = '';
    const control = delta < 0 ? previous : next; if (control.disabled) profiles.input.focus(); else control.focus();
  }
  function resetChoices() {
    try { clearNoteChoices(); } catch { /* Storage blocked. */ }
  }
  const erase = button(`Delete all ${brandNames.tunotes} data`,async () => {
    if (!window.confirm(store.canDeleteSavedData ? `Delete all ${brandNames.tunotes} profiles, presets, settings and progress in this storage context? Other browsers, files and ${brandNames.tuno} data are unaffected.` : `Delete only this tab’s in-memory ${brandNames.tunotes} data? Saved data will stay unchanged.`)) return;
    node.inert = true;
    try {
      await store.clear();
      if (store.canDeleteSavedData) resetChoices();
      refresh(); reload();
    } catch { status.textContent = 'Data could not be deleted. Please try again.'; }
    finally { node.inert = false; }
  });
  const backupLink = el('a','control','Save backup JSON'); backupLink.hidden = true; backupLink.download = 'tunotes-backup.json'; let url = '';
  const exportButton = button('Export backup',() => {
    if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(new Blob([store.export()],{type:'application/json'})); backupLink.href = url; backupLink.hidden = false; backupLink.click();
    status.textContent = 'If the download did not start, use Save backup JSON or open the link and choose Save As. Keep the .json extension.';
  });
  const fileLabel = el('label','setting','Import backup'); const file = el('input'); file.type = 'file'; file.accept = '.json,application/json'; file.id = 'import-backup'; fileLabel.append(file);
  let candidate: Snapshot | undefined; let generation = 0;
  const preview = el('p'); preview.setAttribute('role','status'); preview.id = 'import-preview';
  const replace = button(`Replace ${brandNames.tunotes} data`,async () => {
    if (!candidate) return;
    node.inert = true;
    try {
      await store.replace(candidate);
      if (store.durable) resetChoices();
      candidate = undefined; replace.hidden = true; preview.textContent = store.message; refresh(); reload();
    }
    catch (error) { preview.textContent = `Backup was not saved. ${(error as Error).message}`; }
    finally { node.inert = false; }
  }); replace.hidden = true;
  file.addEventListener('change',async () => {
    const own = ++generation; candidate = undefined; replace.hidden = true; preview.textContent = '';
    try {
      const selected = file.files?.[0]; if (!selected) return;
      if (selected.size > MAX_BYTES) throw new Error('Backup exceeds 5 MiB.');
      const parsed = parseBackup(await selected.text()); if (own !== generation) return;
      const aside = unreadNotice(parsed,brandNames.tunotes,'It will be kept.');
      candidate = parsed; preview.textContent = `${parsed.profiles.length} profiles, ${parsed.customPresets.length} custom presets, ${parsed.profiles.reduce((sum,p) => sum+p.results.length,0)} results. ${aside && `${aside} `}Replace all current ${brandNames.tunotes} data? ${store.durable ? 'This replaces saved data on this device.' : 'Storage unavailable: replacement will be memory-only.'}`; replace.hidden = false;
    } catch (error) { if (own === generation) preview.textContent = (error as Error).message; }
  });
  node.append(rememberLabel,profiles.node,create,card,status,kept,erase,exportButton,backupLink,fileLabel,preview,replace); refresh();
  const stopStatus = store.onStatusChange(() => { status.textContent = store.message; });
  return { node,refresh,dispose: () => { stopStatus(); generation++; if (url) URL.revokeObjectURL(url); } };
}
