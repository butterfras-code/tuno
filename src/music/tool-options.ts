// The practice store and shared activity links accept the same tool settings.
export const TOOLS = [
  { id: 'tuner', label: 'Tuner' },
  { id: 'tone', label: 'Reference tone' },
  { id: 'metronome', label: 'Metronome' },
] as const;
export type Focus = typeof TOOLS[number]['id'];
export const TRANSPOSITIONS = [
  { value: 0, label: 'Concert pitch' },
  { value: 2, label: 'B-flat instrument' },
  { value: 9, label: 'E-flat instrument' },
  { value: 7, label: 'F instrument' },
] as const;
export const METERS = [
  { value: 'free', label: 'Free pulse', beats: 0, unit: 'Quarter note' },
  { value: '6/8', label: '6/8', beats: 2, unit: 'Dotted quarter' },
  { value: '3/4', label: '3/4', beats: 3, unit: 'Quarter note' },
  { value: '4/4', label: '4/4', beats: 4, unit: 'Quarter note' },
  { value: '5/4', label: '5/4', beats: 5, unit: 'Quarter note' },
  { value: '6/4', label: '6/4', beats: 6, unit: 'Quarter note' },
  { value: '7/4', label: '7/4', beats: 7, unit: 'Quarter note' },
] as const;
export type Meter = typeof METERS[number]['value'];
/** In tune begins within `enterCents` and lasts until the note passes `leaveCents`, sharp or flat. */
export const TUNER_ACCURACIES = [
  { value: 'beginner', label: 'BEG', enterCents: 18, leaveCents: 25 },
  { value: 'intermediate', label: 'INT', enterCents: 12, leaveCents: 18 },
  { value: 'advanced', label: 'ADV', enterCents: 8, leaveCents: 12 },
] as const;
export const TUNER_VIEWS = [
  { value: 'dial', label: 'Dial' },
  { value: 'trail', label: 'Trail' },
] as const;
export type TunerView = typeof TUNER_VIEWS[number]['value'];
export type TunerLimits = Readonly<{ enterCents: number; leaveCents: number }>;
export type TunerAccuracy = typeof TUNER_ACCURACIES[number]['value'];
/** Natural keys on Tone's keyboard: one, two or three octaves, each ending on its upper C. */
export const TONE_KEYS = [8, 15, 22] as const;
export type ToneKeys = typeof TONE_KEYS[number];
export const LIMITS = {
  frequency: { min: 1, max: 24000 },
  a4: { min: 400, max: 480 },
  toneNote: { min: 24, max: 96 },
  subdivision: { min: 1, max: 7 },
  octave: { min: 1, max: 6 },
  tempo: { min: 30, max: 240 },
  /** How far the tuning target can sit from the center of a note, in cents. */
  tunerTarget: { min: -40, max: 40 },
} as const;
export const beatAccentCount = 7;
