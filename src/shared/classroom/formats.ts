/** What a class page can read. Pages and the class server share this list.
 *
 * Add a name when class data gains a meaning that an older page would get wrong or could not open. Say how to find
 * it in `format-needs.ts`. Never rename, reuse or redefine a name: a changed meaning gets a new one.
 * A page that declares nothing reads the baseline, which is every class message that production release 82e9a5a reads.
 * The baseline never grows. See docs/architecture/class-formats.md.
 */
export const classFormats = [
  /** Ranges with individual note choices, version 1. */
  'range-collection-1',
  /** The same, version 2: keys past seven signs, and 𝄪 or 𝄫 among the choices. Read since this name exists, and sent in Practice and Challenge. */
  'range-collection-2',
  /** E♯, B♯, C♭ and F♭ as notes to read and answer by name. */
  'uncommon-names-1',
  /** Hot Dog Relay as Team Survival. It replaced the relay messages that baseline pages read. */
  'team-survival-1',
  /** A UIL rhythm level in one chosen time signature, with its figure and rest rules on. */
  'level-meter-1',
  'chromatic-solfege-1',
  /** Trombone slide positions as a game's way to answer. */
  'slide-positions-1',
  /** Mutt Merge with the beats goal, which goes on past a double whole. */
  'merge-beats-1',
] as const;
export type ClassFormat = typeof classFormats[number];

/** Sent once with each connection, in the address of the socket. Older class servers ignore it. */
export const formatsParam = 'reads';
export const declaredFormats = () => classFormats.join(',');

/** Untrusted text in, known names out. Anything else is the baseline. It never throws, and never keeps or repeats what it was sent. */
export function readDeclaration(value: unknown): ClassFormat[] {
  if (typeof value !== 'string' || value.length > 256) return [];
  const names = value.split(',');
  return classFormats.filter(name => names.includes(name));
}
