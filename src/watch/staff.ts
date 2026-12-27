// The default Practice range is natural notes within the staff.
const positions = ['first line', 'first space', 'second line', 'second space',
  'third line', 'third space', 'fourth line', 'fourth space', 'fifth line'];

export function readStaff(label: string) {
  const notes = label.startsWith('treble clef,') ? 'EFGABCDEF'
    : label.startsWith('bass clef,') ? 'GABCDEFGA' : '';
  const note = notes[positions.findIndex(position => label.includes(position))];
  if (!note || /sharp|flat/.test(label)) throw Error('Unexpected staff: ' + label);
  return note;
}
