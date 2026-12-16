import assert from 'node:assert/strict';
import test from 'node:test';
import { checkControlDeployment } from '../scripts/controls/deployment.mjs';

test('only approved bundles can opt in and none may ship the specimen or probe', () => {
  const check = (path, text) => checkControlDeployment(new Map([[path, Buffer.from(text)]]));
  for (const route of ['tune', 'notes', 'rhythm']) {
    check(route + '/app.css', '.ui-control{}');
    check(route + '/app.js', '"ui-controls"');
    assert.throws(() => check(route + '/app.css', '.theme{--color-on-teal: #bfffee}'), /diagnostic/);
    assert.throws(() => check(route + '/app.js', 'Contrast test palette'), /specimen/);
  }
  for (const marker of ['ui-control', 'ui-controls', 'ui-field', 'ui-row']) {
    for (const file of ['notes/other.js', 'rhythm/index.html', 'resources/worksheets/app.css', 'app.js']) {
      assert.throws(() => check(file, marker), /Unexpected shared/);
    }
  }
  assert.throws(() => check('control-specimen.html', ''), /Deployed specimen/);
  assert.throws(() => check('tune/app.css', '.ui-control{color:#ffefd0}'), /diagnostic/);
});
