/** Check and every finished take in Uno234 show their result in the dig. Close it and read the same result in Feedback.
 * `scripts/rhythm-knocks-browser-check.mjs` covers the dig itself. */
export async function toFeedback(page) {
  const ending = page.locator('.dig-ending[open]');
  await ending.waitFor(); await ending.evaluate(dialog => dialog.close());
  await page.locator('.ending-stage').waitFor({ state: 'detached' });
  const feedback = page.locator('.feedback-snapshot');
  if (!await feedback.isVisible()) await page.getByRole('button', { name: 'Feedback', exact: true }).evaluate(button => button.click());
  await feedback.waitFor();
}
