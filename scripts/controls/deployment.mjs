import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Tune, Tone and UnoMet share the tune entry. Admit exact emitted files only.
const adopters = new Set(['board/app.css', 'board/app.js', 'tune/app.css', 'tune/app.js', 'notes/app.css', 'notes/app.js', 'rhythm/app.css', 'rhythm/app.js', 'watch/index.html', 'watch/watch.css', 'watch/watch.js', 'watch/lesson/index.html', 'watch/lesson/lesson.css', 'watch/lesson/lesson.js', 'watch/notes-app.js', 'watch/rhythm-app.js', 'watch/tune-app.js', 'watch/board-app.js']);
const chunkAdopter = /^(?:(?:tune|notes|rhythm)\/)?chunks\/[^/]+\.js$/;
const specimen = /control-specimen|Contrast test palette|Factory markup without component styles|#probe\b|#(?:451178|ffefd0|341053|28063d)\b/i;

// Match declarations too, even if a probe is copied under a new selector.
// A color alone can be legitimate elsewhere (for example the launcher cream).
const palette = readFileSync(new URL('probe.css', import.meta.url), 'utf8');
const assignments = [...palette.matchAll(/(--[\w-]+):\s*(#[\da-f]+)/gi)];
const probe = new RegExp(assignments.map(([, name, value]) => name + ':\\s*' + value + '\\b').join('|'), 'i');

export function checkControlDeployment(files) {
  for (const [path, content] of files) {
    assert(!/control-specimen|(?:^|\/)specimen\./i.test(path), 'Deployed specimen: ' + path);
    if (!/\.(?:css|html|m?js)$/.test(path)) continue;
    const text = content.toString();
    assert(!specimen.test(text) && !probe.test(text), 'Control specimen or diagnostic palette in ' + path);
    if (/\bui-(?:controls?|field|row)\b/.test(text)) {
      assert(adopters.has(path) || chunkAdopter.test(path), 'Unexpected shared control consumer: ' + path);
    }
  }
}
