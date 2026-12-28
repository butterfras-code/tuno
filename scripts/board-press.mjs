// The board keeps its layout and display buttons in the dock's tray. Every check reaches them the way a teacher does.
const inTray = new Set(['Yard view', 'Clock view', 'Arrange', 'Undo Arrange', 'Lock layout', 'Unlock layout', 'Full screen', 'Exit full screen']);
const button = (scope, name) => scope.getByRole('button', { name, exact: true });

export const isTrayAction = (name) => inTray.has(name);

/** Open the tray and return it. */
export async function openTray(page) {
  const tray = page.locator('.tray');
  if (!(await tray.isVisible())) await button(page, 'All tools').click();
  await tray.waitFor();
  return tray;
}
export async function closeTray(page) {
  const tray = page.locator('.tray');
  if (await tray.isVisible()) await button(page, 'All tools').click();
  await tray.waitFor({ state: 'hidden' });
}
/** Press one of the tray's buttons, by name, and leave the tray closed. */
export async function pressInTray(page, name) {
  const tray = await openTray(page);
  await button(tray, name).click();
  if (name.endsWith('ull screen')) {
    const wanted = name === 'Full screen';
    await page.waitForFunction((on) => !!document.fullscreenElement === on, wanted);
  }
  await closeTray(page);
}
/** Press a tool, in the dock or, where the dock is too narrow for it, in the tray. */
export async function pressTool(page, name) {
  const tool = button(page.locator('.tools'), name);
  if (await tool.isVisible()) return tool.click();
  const tray = await openTray(page);
  await tray.getByRole('button', { name: new RegExp('^(Add|Hide|Show) ' + name + '$') }).click();
}
/** Name a time for a clock's alarm. The quick times come first until a teacher asks for the exact one. */
export async function fillAlarmTime(widget, time) {
  await alarmField(widget).then((field) => field.fill(time));
}
export async function alarmField(widget) {
  const field = widget.getByLabel('Alarm time', { exact: true });
  if (!(await field.isVisible())) await button(widget, 'Alarm at…').click();
  return field;
}
