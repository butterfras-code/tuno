// Only the default round advertises a tap count. Changing native selects
// takes different gestures on different devices.
export const notesClips = [
  { id: 'treble', preset: null, caption: '1 tap to play', part: 'Treble clef', input: 'Note names', exercise: 'Practice' },
  { id: 'bass', preset: 'Lines bass clef, no key signature, G 2 to A 3', caption: 'Bass · Fixed Do', part: 'Bass clef', input: 'Fixed do', exercise: 'Practice' },
  { id: 'keys', preset: 'Spaces treble clef, no key signature, F 4 to E 5', caption: 'Piano Challenge', part: 'Treble clef', input: 'Piano keys', exercise: 'Challenge' },
] as const;

export type Clip = typeof notesClips[number];

export const clips = [
  notesClips[0],
  { id: 'hand', caption: 'B♭ Trumpet', exercise: 'Warm-up' },
  { id: 'rhythm', caption: 'Counts', exercise: 'Rhythm' },
  notesClips[1],
  notesClips[2],
] as const;
