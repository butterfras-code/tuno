import type { Preset } from '../domain/presets.ts';
import type { NotesStore } from '../persistence/store.ts';
import { presetSetup, type RangeNotationPreference } from './setup.ts';

/** Both local multiplayer games edit one seat at a time and can copy a classmate's range. */
export function multiplayerPresetSetup(store: NotesStore, prefix: string,
  roster: () => readonly {id: string; name: string; preset: Preset}[],
  selected: () => string, allowAdaptive = true, allSpellings = false, notation?: RangeNotationPreference) {
  const editor = presetSetup(store,prefix,() => roster().flatMap((player,index) => {
    if (player.id === selected()) return [];
    const {pool,version,...source} = player.preset;
    return [{id:player.id, name:player.name.trim() || 'Player ' + (index+1), preset:source}];
  }),allowAdaptive,allSpellings,notation);
  editor.setupPresentation(true);
  return editor;
}
