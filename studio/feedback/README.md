# Review notes for local prototypes

Open **Notes** on the view you want to discuss. Type, tap the picture to circle a point, draw with the pen or drag an arrow. **Undo** removes one mark. **Done** returns to the prototype. Notes save automatically in this browser, on this origin (including port). The menu groups saved notes by page. Select one to edit it or choose **+ New** to add a separate comment on the current view.

Choose **Download ZIP** and attach that one file in chat. It includes all notes for this project. For a text-only handoff use **Copy text**. Nothing is uploaded automatically. Use synthetic examples and review the pictures before sharing. Keep private studies and exports outside Git.

## Add to another interaction study

Bundle [index.js](index.js) with the prototype's local esbuild entry. The repository already includes `fflate` and the styles are bundled into the editor's shadow root. Add a normal `<button type="button" id="feedback" aria-haspopup="dialog">Notes</button>` outside the area to capture.

```js
import { mountFeedback } from '../feedback/index.js';

const removeNotes = mountFeedback({
  project: 'layout-study',
  trigger: document.querySelector('#feedback'),
  view() {
    return {
      target: document.querySelector('#comparison'),
      page: 'Settings',
      title: 'Choose a tempo',
      detail: 'A · slider on left / B · stepper on right',
      state: { leftBpm: slider.value, rightBpm: stepper.value },
    };
  },
});
```

- Pick a stable, unique project slug. Reuse it across related pages to get a single export. The trigger's `data-notes` holds the count. Call `removeNotes()` when unmounting.
- Read the live state when `view()` runs. Pause animation there if needed. Choose a specific visible element containing both variants and their labels. Include the page and title, an optional short detail for chat and any JSON-safe reproduction fields. The [Squirrels panel](../squirrels/panel.js) records the pinned pose separately.
- Capture works best with local HTML, inline SVG, inline backgrounds and same-origin images. Browsers may substitute fonts. For custom rendering, external CSS assets or complex widgets, pass a canvas containing the intended frame. Check the frozen preview. If the browser blocks capture, text notes still work.
- Mount only in a local prototype. Keep the editor out of student entry points. Avoid secrets, real students and classroom data in the target and metadata.

## Read a handoff

Extract the archive outside the checkout. Read `notes.txt` alongside its numbered PNGs. Each picture already includes the markup. `feedback.json` pairs each comment with its view, viewport, capture size and points measured from the top left as fractions of the frozen picture. A missing image is recorded as `null`.

Run `node --test tests/studio-feedback.test.mjs` from the repository root. In the browser, mark two variants, resize, close and reopen, add a note on another page and reload. Check the menu, undo, text-only fallback and the actual downloaded pictures.
