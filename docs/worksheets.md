# Printable worksheets

## Teacher Resources routes

Run `npm run dev:official` and open [the local generator](http://127.0.0.1:5173/resources/worksheets/). Link directly to these paths on the same origin.

| Public URL | Selected tab |
| --- | --- |
| `/resources/worksheets/?type=notes` | Note Identification |
| `/resources/worksheets/?type=rhythm` | Rhythm Counting |
| `/resources/worksheets/?type=staff` | Staff Paper |

The bare path, an empty type and unrecognized values open Note Identification without rewriting the incoming URL. All three tabs remain available. Selecting a different tab updates only `type` and adds one history entry. Selecting the active tab adds none. Back and Forward restore the selected type. Refresh opens the same type with a fresh exercise. Links identify a document type only. They do not encode titles, settings, exercises or answers.

The homepage shortcuts and the cards at `/resources/` use the same [catalog](../src/site/resources.ts). Each worksheet mode links back to that hub. The official coloring gallery has its own static entry at `/resources/coloring/`. The generator bundle loads only on the worksheet route.

## Using the generator

The community build uses the neutral artwork. Warm is the default. Switch among Clean, Warm and Playful without changing the music. Print the displayed page or download it, then select **Answer key** for a separate teacher copy. **Worksheet + key PDF** always puts the student page first and its matching answer key second. Staff Paper has no key. On phones, **Worksheet settings** opens the controls above the preview. A reload starts a new set.

Preset selections suggest a title until you edit it. Choose **Use suggested title** to resume automatic titles. Longer titles shrink and wrap onto two lines. If the text would be illegibly small, shorten it before exporting.

- **Choose notes** opens the tuNotes range dialog with clef, band, orchestra, vocal, saved and custom ranges. Choose 10, 15, 20, 25 or 30 numbered notes. The practice shuffled bag supplies one sequence. Changing the count shows a shorter or longer portion of it.
- **Keep question order** is off by default. Choose an Orchestra Big 5 range, then turn it on to match question numbers across string parts in the same key. Each part uses its own written pitches and clef. In D, cello and double bass read D3–A3, while viola and violin read D4–A4. Double bass sounds an octave below written pitch. **Shuffle** starts a new shared order. An incompatible choice leaves the current worksheet in place and explains how to switch. Turn the option off to resume independent generation.
- **Individual notes** starts each question with a clef. **Continuous staff** groups notes on shared lines. Accidentals carry within each line for the same pitch and octave. A new line resets them to the key signature. The answer format can be letter names or tuNotes solfège. Fixed Do uses C. Movable Do uses the written tonic and requires a keyed range with no out-of-key notes.
- **Choose rhythms** opens the same two-step Uno234 dialog for rhythms and counting style. One or two measures give six exercises. Three or four measures give three exercises split across two rows each. The shared generator chooses a compatible meter for each exercise. The printed key uses the same count positions and tokens as the digital counting plan. The key follows the selected rest marks, subdivision height and connecting lines. The six eighths of 6/8 are numbered. Changing the counting convention preserves the score.
- Staff Paper counts each piano pair as one system. Staff space means the distance between adjacent lines. System gap runs from the bottom line to the next top line. Both use points at 72 per inch. Switching to grand staff reduces the count if needed. Time appears on the first system and keys repeat. Clear the title and uncheck Name and Date to omit those fields.

The preview is one 612 × 792 point SVG with embedded local assets. Browser printing preserves vector notation. Download PDF renders the same page at 300 dpi in grayscale. Use US Letter, actual size and no browser headers or footers. Nothing is uploaded.

After building, run `node scripts/worksheets-browser-check.mjs` and repeat with `TUNO_BROWSER=firefox`. Both engines check direct links, reload, fallback behavior, tab changes, query and fragment preservation, Back and Forward. Chromium writes A/B/C Letter samples with identical exercises, keys, downloads and viewport screenshots to `dist/validation/worksheets-chromium/`. Builds replace that directory. Inspect the proofs and try a real print and photocopy with students.
