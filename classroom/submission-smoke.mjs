// Run after a beta deployment; start two independent sessions and remove the test room.
throw Error('TEMPORARY: a deliberate failure to prove that it stops the class server deploy');
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright';

const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const revision = process.env.EXPECTED_REVISION;
if (revision) {
  let matches = false;
  for (let attempt = 0; attempt < 30 && !matches; attempt++) {
    try {
      const response = await fetch(new URL('/class-api/revision', base), {
        cache: 'no-store', signal: AbortSignal.timeout(5000),
      });
      matches = response.ok && (await response.json()) === revision;
    } catch { /* Allow time for the Worker route to propagate. */ }
    if (!matches) await delay(2000);
  }
  assert(matches, 'The live classroom Worker must report the deployed dev SHA.');
}

const browser = await chromium.launch();
try {
  const teacher = await browser.newPage();
  const student = await browser.newPage();
  try {
    await teacher.goto(new URL('/rhythm/',base).href);
    if (revision) {
      const source = await teacher.locator('meta[name="rhythm-source"]').getAttribute('content');
      assert.equal(source,'https://github.com/butterfras-code/tuno/tree/'+revision);
    }
    await teacher.locator('.shell-class').click();
    await teacher.getByRole('button',{name:'Start class',exact:true}).click();
    const join = await teacher.locator('.suite-menu-body a, .teacher-menu-body a').getAttribute('href');
    const marker = await teacher.evaluate(() => window.smokeDocument = crypto.randomUUID());
    await student.goto(join);
    await teacher.getByRole('button',{name:'0 of 1 submitted',exact:true}).waitFor();
    await student.locator('.count-slot').first().click();
    await student.keyboard.press('1');
    await student.getByRole('button',{name:'Submit',exact:true}).click();
    await student.getByText('Received by teacher',{exact:true}).waitFor();
    const progress = teacher.getByRole('button',{name:'1 of 1 submitted',exact:true});
    await progress.waitFor();
    const answer = teacher.getByRole('button',{name:/ · (× Incorrect|✓ Correct)$/});
    if (!await answer.isVisible()) await progress.click();
    await answer.click();
    await teacher.getByText(/^Private preview · /).waitFor();
    assert.equal(await teacher.locator('.count-slot').first().textContent(),'1');
    assert.equal(await teacher.evaluate(() => window.smokeDocument), marker, 'Teacher document was reloaded.');
  } finally {
    if (new URL(teacher.url()).searchParams.has('room')) {
      const end = teacher.getByRole('button',{name:'End room',exact:true});
      if (!(await end.isVisible())) await teacher.locator('summary').filter({hasText:/^Room /}).click();
      await end.click();
      await teacher.getByRole('dialog',{name:'End this class?'}).getByRole('button',{name:'End room'}).click();
      await teacher.getByText('Room ended or expired.',{exact:true}).waitFor();
    }
  }
  console.log('Verified live submission from a separate browser session without refreshing the teacher screen.');
} finally {
  await browser.close();
}
