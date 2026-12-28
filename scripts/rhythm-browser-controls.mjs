/** Open Uno234 at the music, as on every visit after the first. Pass a page or a context before it navigates. */
export const pastDig = target => target.addInitScript(() => {
  const key = 'tuno.rhythm-walk.preferences.v1';
  // The self-playing demo's frames have no storage.
  try { if (!localStorage.getItem(key)) localStorage.setItem(key, '{"version":1,"dug":true}'); } catch { /* sandboxed */ }
});
/** Select a pending length through the learner's customization dialog. */
export async function selectExerciseLength(page, value) {
  await page.getByRole('button', { name: 'Choose rhythms', exact: true }).click();
  await page.getByRole('tab', { name: 'Custom', exact: true }).click();
  await page.locator(`[data-setting="exercise-length"] input[value="${value}"]`).check();
  await page.getByRole('button', { name: 'Use these rhythms', exact: true }).click();
  await page.getByRole('button', { name: 'Start practice', exact: true }).click();
}
