import { captureFailure } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { readFile } from 'node:fs/promises';
import { hostBuild } from './test-host.mjs';

const host = await hostBuild({ tls: true });
const engineName = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({ chromium, firefox })[engineName].launch(engineName === 'chromium' ? { args: [`--ignore-certificate-errors-spki-list=${host.certificateSpki}`] } : {});
try {
  // Certificate exception is only for this ephemeral localhost TLS fixture.
  const context = await browser.newContext({ ignoreHTTPSErrors: true, acceptDownloads: true });
  const page = await context.newPage();
  const clickHiddenButton = (name) => page.locator('button', { hasText: name }).evaluate((button) => button.click());
  const waitForHiddenText = (text) => page.waitForFunction((value) => document.body.textContent.includes(value), text);
  await page.goto(host.url);
  assert.equal(await page.evaluate(() => isSecureContext), true);
  await page.getByText('Offline ready', { exact: true }).waitFor({state:'attached'});
  await page.getByRole('button', { name: 'A4 = 440 Hz', exact: true }).click();
  const reference = page.getByRole('slider', { name: 'A4 reference (Hz)', exact: true });
  await reference.press('ArrowRight');
  await reference.press('ArrowRight');
  await page.keyboard.press('Escape');
  await page.reload();
  await page.getByRole('button', { name: 'A4 = 442 Hz', exact: true }).click();
  assert.equal(await reference.inputValue(), '442');
  assert.equal(await page.getByRole('button', { name: 'Stop listening', exact: true }).count(), 0);
  await reference.press('ArrowLeft');
  await reference.press('ArrowLeft');
  await page.keyboard.press('Escape');
  await page.getByRole('button', {name:'More',exact:true}).click();
  const installControl = page.getByRole('button', { name: 'Install', exact: true });
  assert.equal(await page.getByRole('navigation', { name: 'Information and installation' }).getByRole('button', { name: 'Install' }).count(), 1);
  await installControl.click();
  await page.getByRole('dialog', { name: 'Install tUno' }).waitFor();
  assert.equal(await page.getByRole('link', { name: 'Download offline HTML' }).count(), 0);
  await page.getByRole('img', { name: 'Install icon: a downward arrow into a computer screen' }).waitFor();
  assert.match(await page.locator('.install-help').textContent(), /Add to Home Screen/);
  await page.keyboard.press('Escape');
  assert.equal(await installControl.evaluate((button) => document.activeElement === button), true);
  for (const [name, title] of [['About', 'About tUno'], ['Uno', 'Meet Uno'], ['Tech help', 'Tech tips'], ['Privacy', 'Your privacy']]) {
    const trigger = page.getByRole('button', { name, exact: true });
    if (['Tech help', 'Accessibility'].includes(name) && await page.locator('.footer-more').isVisible()) await page.keyboard.press('Escape');
    if (!await trigger.isVisible()) await page.getByRole('button', {name:'More',exact:true}).click();
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: title, exact: true });
    await dialog.waitFor();
    if (name === 'About') {
      await dialog.getByText('Font licenses', { exact: true }).click();
      // The texts load when a notice is first opened.
      await dialog.locator('.license-text').filter({ hasText: 'SIL OPEN FONT LICENSE' }).waitFor();
      await dialog.getByText('GNU GPLv3 license', { exact: true }).click();
      assert.equal(await dialog.locator('details').filter({ hasText: 'GNU GPLv3 license' }).locator('.license-text').textContent(), await readFile(new URL('../LICENSE.txt', import.meta.url), 'utf8'));
      const release = JSON.parse(await readFile(new URL('../dist/release.json', import.meta.url), 'utf8'));
      assert.equal(await dialog.getByRole('link', { name: 'Source code for this version' }).getAttribute('href'), `https://github.com/butterfras-code/tuno/tree/${release.revision}`);
    }
    if (name === 'Uno') {
      assert.equal(await dialog.getByRole('link', { name: 'Support on Ko-fi' }).getAttribute('href'), 'https://ko-fi.com/qjayapp');
    }
    if (name === 'Tech help') {
      assert.match(await dialog.textContent(), /Noise cancellation or voice isolation can filter out musical notes/);
    }
    if (name === 'Uno') {
      assert.match(await dialog.textContent(), /Uno was my first dog and my best friend\. Always the goodest boy\./);
      assert.match(await dialog.textContent(), /giving time or service to your local animal shelter/);
    }
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    assert.equal(await trigger.evaluate((button) => document.activeElement === button), true);
  }
  const version = await page.locator('meta[name="tuno-version"]').getAttribute('content');
  const manifest = await page.evaluate(async () => (await fetch(document.querySelector('link[rel="manifest"]').href)).json());
  assert.equal(manifest.display, 'standalone');
  for (const item of manifest.icons) {
    const dimensions = await page.evaluate(async (src) => { const image = new Image(); image.src = src; await image.decode(); return [image.naturalWidth, image.naturalHeight]; }, item.src);
    assert.equal(dimensions.join('x'), item.sizes);
  }
  host.setAvailable(false);
  await context.setOffline(true);
  await installControl.click();
  // Installation lifecycle uses a synthetic event; an OS installation is not automated here.
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true });
    event.prompt = async () => { window.promptCalls = (window.promptCalls || 0) + 1; };
    event.userChoice = Promise.resolve({ outcome: 'dismissed' });
    dispatchEvent(event);
  });
  await clickHiddenButton('Install tUno');
  await waitForHiddenText('Installation cancelled. You can keep practicing here.');
  assert.equal(await page.evaluate(() => window.promptCalls), 1);
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true });
    event.prompt = async () => { throw Error('Install fixture failure'); };
    event.userChoice = Promise.resolve({ outcome: 'dismissed' });
    dispatchEvent(event);
  });
  await clickHiddenButton('Install tUno');
  await waitForHiddenText('Installation could not start. Use your browser’s install menu if available.');
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true });
    event.prompt = async () => {};
    event.userChoice = Promise.resolve({ outcome: 'accepted' });
    dispatchEvent(event);
  });
  await clickHiddenButton('Install tUno');
  await waitForHiddenText('Installation requested.');
  await page.evaluate(() => dispatchEvent(new Event('appinstalled')));
  await waitForHiddenText('App installed.');
  await page.reload();
  await page.getByText('Offline ready', { exact: true }).waitFor({state:'attached'});
  await page.getByRole('button', { name: 'Play tone', exact: true }).click();
  await page.getByRole('button', { name: 'Stop tone', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Start metronome', exact: true }).click();
  await page.getByRole('button', { name: 'Stop metronome', exact: true }).waitFor();
  await clickHiddenButton('Stop all audio');
  await context.close();
  console.log(`${engineName}: accessible install/footer dialogs, localhost HTTPS manifest/icons, cached offline reopening/playback, and simulated install lifecycle passed.`);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {
  await browser.close();
  await host.close();
}
