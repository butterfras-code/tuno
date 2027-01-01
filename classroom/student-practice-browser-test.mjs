// Official build and local Wrangler. Each newPage owns its own cookie jar and storage.
import assert from 'node:assert/strict';
import { chromium } from '../scripts/test-browsers.mjs';
import { viewportProfiles } from '../scripts/viewport-profiles.mjs';

const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const browser = await chromium.launch();
const teacher = await browser.newPage();
const student = await browser.newPage({hasTouch:true, reducedMotion:'reduce'});
const projector = await browser.newPage();
const errors = [];
for (const page of [teacher, student, projector]) {
  page.setDefaultTimeout(10000);
  page.on('pageerror', e => errors.push(e.message));
}
const btn = (page,name) => page.getByRole('button',{name,exact:true});
const capture = async (name,width,height) => {
  await student.setViewportSize({width,height});
  await student.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  await student.screenshot({path:'dist/validation/student-practice/'+name+'.jpg',quality:90});
};
const staff = student.locator('.practice-play .doghouse-chart:visible');
const pitch = async () => (await staff.getAttribute('aria-label')).match(/practice note ([A-G](?: sharp| flat)?)/)[1];
const appearance = student.locator('.student-lobby .theme-toggle, .practice-play .theme-toggle').filter({visible:true});
async function choose(id,kind='choice') {
  await appearance.click();
  await student.locator('dialog[open] [data-'+kind+'="'+id+'"]').click();
  if (kind==='choice') await student.waitForFunction(id=>document.documentElement.dataset.theme===id,id);
}
try {
  await student.addInitScript(() => {
    localStorage.setItem('tunotes:input-instrument','Xylophone');
    window.WebSocket = class extends WebSocket {
      constructor(...args) {
        super(...args); window.socket = this;
        this.addEventListener('message',event=>{
          const data=JSON.parse(event.data);
          if(data.role) window.view=data;
        });
      }
    };
  });
  await teacher.goto(base);
  await btn(teacher,'Start class').click();
  const join = await teacher.locator('.suite-menu-body a').getAttribute('href');
  const display = await teacher.getByRole('link',{name:/Open projector/}).getAttribute('href');
  await Promise.all([student.goto(join),projector.goto(new URL(display,base).href)]);
  await student.waitForFunction(()=>window.view?.name);
  const name = await student.evaluate(()=>view.name);
  await student.getByRole('heading',{name:'You’re '+name+'!',exact:true}).waitFor();
  assert(!(await projector.locator('body').innerText()).includes(name));
  await choose('sunny');
  await capture('welcome',1366,650);
  await choose('wonderland');
  await capture('mobile-welcome',390,844);
  await student.getByRole('link',{name:/Practice while you wait/}).click();
  await student.locator('[data-preset-id="keyboards-one-octave"]').click();
  await staff.waitFor();
  await capture('warmup',1280,600);
  const first = await pitch();
  await btn(student,'Note labels').click();
  assert.equal(await student.locator('.practice-labels').count(),0);
  await btn(student,'Note labels').click();
  const target = await pitch();
  assert.equal(target,first);
  await student.keyboard.press(target==='A'?'b':'a');
  await student.locator('.answer-feedback').filter({hasText:'That was '+target+'.'}).waitFor();
  const current = await pitch();
  const snapshot = () => student.locator('#practice-counts').textContent();
  const counts = await snapshot();
  await student.evaluate(()=>{window.original=socket});
  await choose('under');
  await choose('Percy','buddy');
  assert.equal(await pitch(),current);
  assert.equal(await snapshot(),counts);
  assert(await student.evaluate(()=>original===socket && socket.readyState===1));
  await capture('correction',1366,650);
  await btn(student,current).first().click();
  await student.locator('.practice-play .answer-feedback[data-correct=true]').waitFor();
  await capture('success',1366,650);
  assert.notEqual(await snapshot(),counts);
  for (const {id,viewport} of viewportProfiles) {
    await capture('warmup-'+id,viewport.width,viewport.height);
    assert(await student.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),id);
    if (['chromebook','chromebook-short','phone','fold8-cover','phone-landscape'].includes(id)) {
      const keys = await student.locator('.answers:visible').boundingBox();
      assert(keys.y >= 0 && keys.y+keys.height <= viewport.height,id+' keys fit');
    }
  }
  await student.setViewportSize({width:1280,height:600});
  await student.evaluate(()=>{window.view=null; socket.close()});
  await student.waitForFunction(()=>socket!==original && socket.readyState===1 && view.name);
  assert.equal(await student.evaluate(()=>view.name),name);
  await teacher.goto(base+'/notes/');
  await appearance.click();
  await btn(teacher,'Independent practice').click();
  await btn(teacher,'Auto Every').click();
  await btn(teacher,'Send to class').click();
  await btn(teacher,'Send activity').click();
  await btn(student,'Begin').click();
  if(await student.evaluate(()=>view.classMode.notes.intro)) await student.locator('.preview-start').click();
  await student.locator('.practice-play .staff-panel .upcoming-note').waitFor();
  const timed = await pitch();
  await student.keyboard.press(timed==='A'?'b':'a');
  const guide = staff.locator('.answer-feedback');
  await guide.filter({hasText:'Try '+timed+' again.'}).waitFor();
  await guide.filter({hasText:'That was '+timed+'.'}).waitFor();
  await teacher.reload();
  await btn(teacher,'Independent practice').click();
  await btn(teacher,'Correct Only').click();
  await btn(teacher,'Send to class').click();
  await btn(teacher,'Send activity').click();
  await btn(student,'Begin').click();
  if(await student.evaluate(()=>view.classMode.notes.intro)) await student.locator('.preview-start').click();
  await staff.waitFor();
  assert.deepEqual(await student.evaluate(()=>[view.name,document.documentElement.dataset.theme,localStorage.getItem('tuno.buddy.v1')]),[name,'under','Percy']);
  const assigned = await pitch();
  await choose('classic');
  assert.equal(await pitch(),assigned);
  await capture('independent',1280,600);
  const beforeRetry = await staff.elementHandle();
  await student.keyboard.press(assigned==='A'?'b':'a');
  await student.locator('.answer-feedback').filter({hasText:'Try '+assigned+' again.'}).waitFor();
  for (const {id,viewport} of viewportProfiles) {
    await capture('assigned-'+id,viewport.width,viewport.height);
    assert(await student.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),id);
    // Both in one moment, because a new prompt can replace the staff between two looks.
    const [prompt, keys] = await (await student.waitForFunction(() => {
      const shown = ['.practice-play .doghouse-chart', '.answers'].map(name => [...document.querySelectorAll(name)].map(node => node.checkVisibility() && node.getBoundingClientRect().toJSON()).filter(box => box?.height));
      return shown.every(boxes => boxes.length === 1) && shown.flat();
    })).jsonValue();
    assert(prompt.y + prompt.height <= keys.y+1 || prompt.x + prompt.width <= keys.x+1,id+' staff clear of keys');
  }
  assert.equal(await pitch(),assigned);
  assert(await staff.locator('.answer-feedback').evaluate(t=>getComputedStyle(t).opacity==='1'));
  // Correct Only advances to a fresh prompt for the same pitch after the feedback window.
  // Observe that transition before checking that ending the room keeps the new staff mounted.
  await beforeRetry.waitForElementState('hidden');
  assert.equal(await pitch(), assigned);
  const prompt = await staff.elementHandle();
  await btn(teacher,'End class').click();
  await btn(teacher.getByRole('dialog'),'End class').click();
  await student.getByText('Class has ended. You can finish your current activity.').waitFor();
  assert(await prompt.evaluate(node=>node.isConnected));
  await btn(student,assigned).first().click();
  await student.locator('.practice-play .answer-feedback[data-correct=true]').waitFor();
  assert.deepEqual(errors,[]);
  console.log('Identity, warmup, preferences, feedback, reconnect, assigned practice and class end passed.');
} catch(error) {
  console.log(await student.locator('body').innerText(),errors);
  throw error;
} finally {await browser.close();}
