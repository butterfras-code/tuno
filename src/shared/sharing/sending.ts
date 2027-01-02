/** What tUno puts into new links and class activities. Pages and the class server share it.
 *
 * To stop sending, change a value here and release that. Reading, `format-needs.ts` and `Room.view()` stay as they are,
 * so links and rooms that already hold such a range keep working and older pages stay protected.
 * Never go back to an older class server for this. See docs/architecture/class-formats.md#rolling-back.
 */
export const sending = {
  /** E♯, B♯, C♭, F♭ and C♭ major in a class’s tuNotes ranges. Links have always had them. */
  completeKeys: true,
  /** Ranges with individual note choices, version 1. */
  noteChoices: true,
  /** Version 2: double sharps and flats, and keys past seven signs, in Practice and Challenge. Its reader,
   * `range-collection-2`, reached tuno.cc and its class server in 5fbe8726. */
  doubles: true,
  /** Two of a UIL level's three time signatures. Released pages turn that into a customized level or refuse it. Turn it on
   * only after a release that reads it is live, and after `format-needs.ts` gives it a name of its own for classes. */
  someLevelMeters: false,
};
/** Refuses a range or level that may not be sent, before it leaves the page. It looks at the data, not at a label. */
export function requireSendable(value: unknown): void {
  if (!value || typeof value !== 'object') return;
  if (Object.hasOwn(value, 'collection')) {
    const rule = (value as { collection?: { version?: unknown } | null }).collection;
    if (rule?.version !== 1 && !(rule?.version === 2 && sending.doubles)) throw new Error('These notes can’t be shared yet. Choose a range without double sharps or flats.');
    if (!sending.noteChoices) throw new Error('Ranges with individual note choices can’t be sent right now. Choose another range.');
  }
  const { figureProfile, meters } = value as { figureProfile?: unknown; meters?: unknown };
  if (figureProfile && Array.isArray(meters) && meters.length === 2 && !sending.someLevelMeters) throw new Error('Two UIL time signatures together can’t be shared yet. Choose one, or all three.');
  for (const child of Object.values(value)) requireSendable(child);
}
