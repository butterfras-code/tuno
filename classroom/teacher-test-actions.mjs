// Exercise the intent picker while retaining the older suites' explicit confirmation cases.
export function classroomButton(page, name) {
  if (!['Send to class', 'Start round with class'].includes(name)) return page.getByRole('button', {name, exact:true});
  const independent = name === 'Send to class';
  return {
    async click() {
      const previous = await page.evaluate(() => window.roomView ?? window.view);
      await page.getByRole('button', {name:independent?'Independent practice':'Live together', exact:true}).click();
      await page.locator('.class-launch .teacher-launch-actions .control--primary').click();
      // Older flows already accept notes rounds and replacements explicitly.
      const expectsConfirmation = independent ? previous?.open : previous?.open || new URL(page.url()).pathname === '/notes/' && !new URL(page.url()).searchParams.has('game');
      if (!expectsConfirmation) await page.locator('dialog.class-confirm[open] .control--primary').click();
    },
    waitFor: () => page.getByRole('button',{name:'Independent practice',exact:true}).waitFor(),
    count: () => page.locator('.class-launch .teacher-launch-actions').count(),
  };
}
