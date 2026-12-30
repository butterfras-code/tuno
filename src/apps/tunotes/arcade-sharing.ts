import { names as brandNames } from '../../shared/brand/names.ts';
import { arcadeActivities } from '../../shared/classroom/activities.ts';
import { bool, choice, list, number, record, text, type ActivityAdapter } from '../../shared/sharing/activity-link.ts';
import { pitchLabel } from './domain/notation.ts';
import { selectedPitches, catalogInstrumentId, instruments, vocalRanges, type Preset, type PresetSource } from './domain/presets.ts';
import { speedPresets } from './engine/hot-dog.ts';
import { microphoneTranspositions } from './engine/microphone.ts';
import { MAX_PLAYERS } from './engine/multiplayer.ts';
import { portableSource, validateRangeSource } from './sharing.ts';
import { arcadeInputs as inputs } from './domain/input.ts';

export interface GameNotes {
  source: PresetSource;
  notes: string[];
  input: typeof inputs[number];
}
export function gameNotes(preset: Preset | undefined, input: string): GameNotes {
  if (!preset?.pool.length) throw new Error('Choose at least one note to share.');
  return { source: portableSource(preset), notes: preset.pool.map(pitchLabel), input: choice(input,inputs) };
}
export function validateGameNotes(value: unknown): GameNotes {
  const raw = record(value, ['source','notes','input']);
  const preset = validateRangeSource(raw.source,true);
  const notes = list(raw.notes,189).map(n => text(n,5));
  const pool = selectedPitches(preset, notes);
  if (!pool.length || notes.length !== pool.length) throw new Error('Choose notes from the selected range.');
  return gameNotes({...preset,pool},choice(raw.input,inputs));
}

export interface MemorySettings {
  range: GameNotes;
  showKeySignature: boolean;
  micOffset: string;
}
export const memoryAdapter: ActivityAdapter<MemorySettings> = {
  app:'memory', version:1, path: () => arcadeActivities['memory'].path,
  validate(value) {
    const raw = record(value,['range','showKeySignature','micOffset']);
    return {range:validateGameNotes(raw.range), showKeySignature:bool(raw.showKeySignature),
      micOffset:choice(raw.micOffset,microphoneTranspositions.map(t => String(t.offset)))};
  },
  describe: s => `${brandNames.memory} · ` + s.range.source.name + ' · ' + s.range.notes.length + ' notes',
};

export interface RelaySettings {
  doghouse?: boolean;
  players: number;
  seats: (GameNotes & { instrument: string })[];
  showKeySignature: boolean;
  speed: keyof typeof speedPresets | 'Custom';
  pace?: {start: number; increase: number; rounds: number; maximum?: number};
}
export const relayAdapter: ActivityAdapter<RelaySettings> = {
  app:'hot-dog', version:1, path: () => arcadeActivities['hot-dog'].path,
  validate(value) {
    const raw = record(value,['players','seats','showKeySignature','speed','pace','doghouse']);
    const players = number(raw.players,2,MAX_PLAYERS);
    const seats = list(raw.seats,MAX_PLAYERS).map(value => {
      const {instrument,...notes} = record(value,['instrument','source','notes','input']);
      const id = typeof instrument === 'string' ? catalogInstrumentId(instrument) : instrument;
      return {...validateGameNotes(notes), instrument:choice(id,['', ...instruments.map(i => i.id), ...vocalRanges.map(v => 'vocal-' + v.name.toLowerCase())])};
    });
    if (seats.length !== 1 && seats.length !== players) throw new Error('Choose notes for every player.');
    const speed = choice(raw.speed,[...Object.keys(speedPresets) as (keyof typeof speedPresets)[],'Custom'] as const);
    const settings = {...(raw.doghouse === undefined ? {} : {doghouse:bool(raw.doghouse)}),players,seats,speed,showKeySignature:bool(raw.showKeySignature)};
    if (speed !== 'Custom') {
      if (raw.pace !== undefined) throw new Error('Choose Custom to set the relay tempo.');
      return settings;
    }
    const pace = record(raw.pace,['start','rounds','increase','maximum']);
    const start = number(pace.start,20,300);
    return {...settings,pace:{start,rounds:number(pace.rounds,1,256),increase:number(pace.increase,0,100),
      ...(pace.maximum === undefined ? {} : {maximum:number(pace.maximum,start,1000)})}};
  },
  describe: s => `${brandNames.relay} · ` + s.players + ' players · ' + s.speed,
};
/** No goal means a double whole, as in every link and class from before there was a choice. */
export interface MergeSettings { layout: 3 | 4; goal?: 'beats' }
export const mergeAdapter: ActivityAdapter<MergeSettings> = {
  app:'mutt-merge', version:1, path: () => arcadeActivities['mutt-merge'].path,
  validate(value) {
    const raw = record(value,['layout','goal']);
    return {layout:number(raw.layout,3,4) as 3 | 4, ...(raw.goal === undefined ? {} : {goal:choice(raw.goal,['beats'] as const)})};
  },
  describe: s => `${brandNames.merge} · ` + s.layout + '×' + s.layout + (s.goal ? ' · Beat treats' : ''),
};
export interface SweeperSettings { size: 'Small' | 'Medium' | 'Large'; difficulty: 'Easy' | 'Normal' | 'Hard'; key: boolean }
export const sweeperAdapter: ActivityAdapter<SweeperSettings> = {
  app:'yard-sweeper', version:1, path: () => arcadeActivities['yard-sweeper'].path,
  validate(value) {
    const raw = record(value,['size','difficulty','key']);
    return {size:choice(raw.size,['Small','Medium','Large']),difficulty:choice(raw.difficulty,['Easy','Normal','Hard']),key:bool(raw.key)};
  },
  describe: s => `${brandNames.sweeper} · ` + s.size + ' · ' + s.difficulty,
};
export const arcadeAdapters = {memory:memoryAdapter,'hot-dog':relayAdapter,'mutt-merge':mergeAdapter,'yard-sweeper':sweeperAdapter};
