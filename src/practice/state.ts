import { DEFAULT_CLICK_VOLUME } from '../shared/audio/click-preferences.ts';
import { DEFAULT_A4_HZ, noteFrequency, steadyPitch } from '../music/pitch.ts';
import { CLICK_SOUNDS, DEFAULT_CLICK_SOUND, type ClickSound } from '../music/click-sounds.ts';
import { TONE_SOUNDS, type ToneSound } from '../music/tone-sounds.ts';

import { LIMITS, METERS, TONE_KEYS, TRANSPOSITIONS, TUNER_ACCURACIES, TUNER_VIEWS, beatAccentCount, type Focus, type Meter, type ToneKeys, type TunerAccuracy, type TunerView } from '../music/tool-options.ts';
export { LIMITS, METERS, TOOLS, TRANSPOSITIONS, TUNER_ACCURACIES, type Focus, type Meter, type TunerAccuracy, type TunerView } from '../music/tool-options.ts';

export type Settings = Readonly<{ a4: number; transposition: number; showUno: boolean }>;
export type MicStatus = 'idle' | 'requesting' | 'listening' | 'no-signal' | 'unreliable' | 'error' | 'interrupted';
export type AudioState = Readonly<{ micStatus: MicStatus; pitchUpdatedAt: number; liveHz: number | null; displayHz: number | null; rms: number; quality: number; tonePlaying: boolean; metronomePlaying: boolean; currentBeat: number | null; currentPart: number; audioError: string }>;
export type PracticeState = Settings & AudioState & Readonly<{
  focus: Focus;
  tunerAccuracy: TunerAccuracy;
  tunerView: TunerView;
  /** Cents from the note's center to aim for. It belongs to this visit to the Tuner: never saved or shared. */
  tunerTarget: number;
  /** The note now showing, so a pitch between two notes does not flip between them. */
  heldNote: number | null;
  manualHz: number | null;
  toneNote: number;
  octave: number;
  /** The most keys Tone shows. A narrower window shows fewer without changing the choice. */
  toneKeys: ToneKeys;
  sustain: boolean;
  toneVolume: number;
  toneSound: ToneSound;
  tempo: number;
  meter: Meter;
  numbered: boolean;
  subdivision: number;
  accent: boolean;
  beatAccents: readonly boolean[];
  clickVolume: number;
  clickSound: ClickSound;
}>;
export type Action =
  | { type: 'audio'; value: Partial<AudioState> }
  | { type: 'focus'; value: Focus }
  | { type: 'tuner-accuracy'; value: TunerAccuracy }
  | { type: 'tuner-view'; value: TunerView }
  | { type: 'tuner-target'; value: number }
  | { type: 'pitch'; value: number | null }
  | { type: 'settings'; value: Settings }
  | { type: 'tone-note'; value: number }
  | { type: 'octave'; value: number }
  | { type: 'tone-keys'; value: ToneKeys }
  | { type: 'sustain'; value: boolean }
  | { type: 'tone-volume'; value: number }
  | { type: 'tone-sound'; value: ToneSound }
  | { type: 'tempo'; value: number }
  | { type: 'meter'; value: Meter }
  | { type: 'numbered'; value: boolean }
  | { type: 'subdivision'; value: number }
  | { type: 'accent'; value: boolean }
  | { type: 'beat-accent'; value: number }
  | { type: 'click-volume'; value: number }
  | { type: 'click-sound'; value: ClickSound };

function inRange(value: number, min: number, max: number, integer = false): boolean {
  return Number.isFinite(value) && value >= min && value <= max && (!integer || Number.isInteger(value));
}

/** Silence lets go of the note. A moment of unclear sound does not. */
function hold(state: PracticeState, next: Partial<AudioState>): { heldNote?: number | null } {
  const status = next.micStatus ?? state.micStatus;
  if (status !== 'listening' && status !== 'unreliable') return { heldNote: null };
  if (!next.displayHz) return {};
  return { heldNote: steadyPitch(next.displayHz, state.a4, 0, state.heldNote, state.tunerTarget).concertNote };
}

export function createPracticeStore() {
  let state: PracticeState = Object.freeze({
    micStatus: 'idle', pitchUpdatedAt: 0, liveHz: null, displayHz: null, rms: 0, quality: 0, tonePlaying: false, metronomePlaying: false, currentBeat: null, currentPart: 0, audioError: '',
    focus: 'tuner', tunerAccuracy: 'beginner', tunerView: 'dial', tunerTarget: 0, heldNote: null, manualHz: null, a4: DEFAULT_A4_HZ, transposition: 0,
    showUno: true, toneNote: 58, octave: 3, toneKeys: 22, sustain: true, toneVolume: 40, toneSound: 'rich',
    tempo: 96, meter: 'free', numbered: false, subdivision: 1, accent: true, beatAccents: Array.from({length: beatAccentCount}, (_, i) => i === 0), clickVolume: DEFAULT_CLICK_VOLUME, clickSound: DEFAULT_CLICK_SOUND,
  });
  const listeners = new Set<(state: PracticeState) => void>();
  return {
    get: () => state,
    subscribe(listener: (state: PracticeState) => void) {
      listeners.add(listener);
      listener(state);
      return () => listeners.delete(listener);
    },
    dispatch(action: Action) {
      let patch: Partial<PracticeState>;
      switch (action.type) {
        case 'audio': patch = { ...action.value, ...hold(state, action.value) }; break;
        case 'focus':
          // Nobody comes back to a target they forgot about.
          patch = { focus: action.value, ...(action.value === 'tuner' ? {} : { tunerTarget: 0 }) }; break;
        case 'tuner-accuracy':
          if (!TUNER_ACCURACIES.some((accuracy) => accuracy.value === action.value)) return;
          patch = { tunerAccuracy: action.value }; break;
        case 'tuner-view':
          if (!TUNER_VIEWS.some((view) => view.value === action.value)) return;
          patch = { tunerView: action.value }; break;
        case 'tuner-target':
          if (!inRange(action.value, LIMITS.tunerTarget.min, LIMITS.tunerTarget.max, true)) return;
          patch = { tunerTarget: action.value }; break;
        case 'pitch':
          if (action.value !== null && !inRange(action.value, LIMITS.frequency.min, LIMITS.frequency.max)) return;
          patch = { manualHz: action.value }; break;
        case 'settings':
          if (!inRange(action.value.a4, LIMITS.a4.min, LIMITS.a4.max)
            || !TRANSPOSITIONS.some((item) => item.value === action.value.transposition)) return;
          patch = action.value; break;
        case 'tone-note':
          if (!inRange(action.value, LIMITS.toneNote.min, LIMITS.toneNote.max, true)) return;
          patch = { toneNote: action.value }; break;
        case 'octave':
          if (!inRange(action.value, LIMITS.octave.min, LIMITS.octave.max, true)) return;
          patch = { octave: action.value }; break;
        case 'tone-keys':
          if (!TONE_KEYS.includes(action.value)) return;
          patch = { toneKeys: action.value }; break;
        case 'sustain': patch = { sustain: action.value }; break;
        case 'tone-volume':
          if (!inRange(action.value, 0, 100, true)) return;
          patch = { toneVolume: action.value }; break;
        case 'tone-sound':
          if (!TONE_SOUNDS.some((sound) => sound.value === action.value)) return;
          patch = { toneSound: action.value }; break;
        case 'tempo':
          if (!inRange(action.value, LIMITS.tempo.min, LIMITS.tempo.max, true)) return;
          patch = { tempo: action.value }; break;
        case 'meter':
          if (!METERS.some((meter) => meter.value === action.value)) return;
          patch = { meter: action.value, numbered: action.value !== 'free' }; break;
        case 'subdivision':
          if (!inRange(action.value, LIMITS.subdivision.min, LIMITS.subdivision.max, true)) return;
          patch = { subdivision: action.value }; break;
        case 'accent': patch = { accent: action.value, beatAccents: [action.value, ...state.beatAccents.slice(1)] }; break;
        case 'beat-accent':
          if (!inRange(action.value, 0, state.beatAccents.length - 1, true)) return;
          patch = { beatAccents: state.beatAccents.map((value, index) => index === action.value ? !value : value) }; break;
        case 'click-volume':
          if (!inRange(action.value, 0, 100, true)) return;
          patch = { clickVolume: action.value }; break;
        case 'click-sound':
          if (!CLICK_SOUNDS.some((sound) => sound.value === action.value)) return;
          patch = { clickSound: action.value }; break;
        case 'numbered': patch = { numbered: action.value }; break;
      }
      state = Object.freeze({ ...state, ...patch });
      listeners.forEach((listener) => listener(state));
    },
  };
}
export type PracticeStore = ReturnType<typeof createPracticeStore>;
export const displayedHz = (state: PracticeState) => state.micStatus === 'idle' ? state.manualHz : state.displayHz;
const readPitch = (state: PracticeState, hz: number) =>
  steadyPitch(hz, state.a4, state.transposition, state.heldNote, state.tunerTarget);
export const pitchReading = (state: PracticeState) => {
  const hz = displayedHz(state);
  return hz === null ? null : readPitch(state, hz);
};
/** Whole cents from a moved target, for every place that puts the pitch into words. Null while the usual sharp and flat apply. */
export const fromTarget = (state: PracticeState) => {
  const reading = state.tunerTarget !== 0 ? pitchReading(state) : null;
  if (!reading) return null;
  const off = Math.round(reading.cents - state.tunerTarget) || 0, cents = Math.abs(off);
  const unit = off ? `${cents === 1 ? 'cent' : 'cents'} ${off > 0 ? 'above' : 'below'} target` : 'On target';
  return { off, cents, unit, words: off ? `${cents} ${unit}` : unit };
};
export const rawPitchReading = (state: PracticeState) => state.liveHz === null
  ? null
  : readPitch(state, state.liveHz);
export const toneHz = (state: PracticeState) => noteFrequency(state.toneNote, state.a4);
export const meterInfo = (state: PracticeState) => METERS.find((meter) => meter.value === state.meter)!;
