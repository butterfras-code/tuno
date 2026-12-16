import assert from 'node:assert/strict';
import test from 'node:test';
import { checkControlDeployment } from '../scripts/controls/deployment.mjs';

test('only approved bundles can opt in and none may ship the specimen or probe', () => {
  const check = (path, text) => checkControlDeployment(new Map([[path, Buffer.from(text)]]));
  check('tune/app.css', '.ui-control{}');
  check('tune/app.js', '"ui-controls"');
  check('notes/app.css', '.control{}');
  for (const marker of ['ui-control', 'ui-controls', 'ui-field', 'ui-row']) {
    assert.throws(() => check('notes/app.js', marker), /Unexpected shared/);
  }
  assert.throws(() => check('control-specimen.html', ''), /Deployed specimen/);
  assert.throws(() => check('tune/app.css', '.ui-control{color:#ffefd0}'), /diagnostic/);
  assert.throws(() => check('tune/app.css', '.theme{--color-on-teal: #bfffee}'), /diagnostic/);
  assert.throws(() => check('tune/app.js', 'Contrast test palette'), /specimen/);
});
