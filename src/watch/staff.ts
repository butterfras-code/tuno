import type { Clip } from './clips.ts';

// Each featured range is natural notes within the staff.
const positions = ['first line', 'first space', 'second line', 'second space',
  'third line', 'third space', 'fourth line', 'fourth space', 'fifth line'];

export function readStaff(label: string) {
  const notes = label.startsWith('treble clef,') ? 'EFGABCDEF'
    : label.startsWith('bass clef,') ? 'GABCDEFGA' : '';
  const note = notes[positions.findIndex(position => label.includes(position))];
  if (!note || /sharp|flat/.test(label)) throw Error('Unexpected staff: ' + label);
  return note;
}

// The one-octave keyboard accepts pitch classes. Use the upper C for the third space.
export function answerButton(letter: string, input: Clip['input']) {
  const index = 'CDEFGAB'.indexOf(letter);
  if (index < 0 || letter.length !== 1) throw Error('Unexpected note: ' + letter);
  if (input === 'Fixed do') return ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Ti'][index]!;
  if (input === 'Piano keys') return 'Answer ' + letter + (letter === 'C' ? ' 5' : ' 4');
  return letter;
}
