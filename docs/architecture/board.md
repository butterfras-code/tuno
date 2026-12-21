# Rehearsal board

Open **tUno Board** on Home or visit [/board/](http://localhost:5173/board/) with `npm run dev:official`. The community edition calls it **Studio Board**. A board belongs to one browser profile and origin. Use **Board → Download board** before changing machines, browser profiles or local ports. Files are readable JSON. Names and picks are excluded by default. Announcements and drawings are always included, so review those for names too.

## In rehearsal

- Tap a tool to add it. Hover over a panel, tap its top edge or tab into it to reveal controls. Drag the dotted grip or bottom corner to move or resize. Keyboard users can focus either handle and use arrows, with Shift for one pixel. Tap the corners icon to enlarge a tool, then **Restore** to put it back. Use **Board → Bring forward** to reach covered tools.
- The padlock fixes positions and sizes. Use **Tools** to collapse or reopen the dock independently of **Full screen**. Full screen keeps the navigation and all board controls available. Choose **Exit** to return.
- Choose a timer duration or start the two-minute preset. Choose **Count up** in the timer header for a stopwatch. The bell controls the chime. The metronome speaker opens sound, volume and accent controls while playback continues. Change announcement style, tuning and meter directly in each panel. Whiteboard colors select the pen, the dot cycles widths and **Staff** toggles five lines.
- Choose **Add names** or the list icon and paste comma-separated names or a column. The repeat arrows allow repeat picks when highlighted. Check the editable lines before saving. **Reset** clears picks. Remove a name picker to delete its list from the current board. Anyone using this browser profile can see stored lists.
- **Board → Characters** selects visitors and optionally enables celebration sound for this visit. Tap an exposed companion or use **Celebrate**. Tap anywhere on a celebration to dismiss it.
- **Board → Next class** asks before clearing strokes, picks and progress. It stops audio and keeps reusable content. After 50 minutes away, returning offers the same choice. Visible boards stay uninterrupted.
- **Class** leaves the board for the existing class entry. After ending the room, teachers can reopen the board. Use [Wrangler](../../classroom/README.md#run-locally) for this flow.

## Implementation

[Suite build](../../scripts/suite-build.mjs) bundles an independent page and includes its HTML, JS and CSS in the root worker's integrity list alongside the existing metronome worklet. In a hosted build, open **Board → More** to check offline readiness. The board has no room connection, share adapter, or network storage. Following the link on a QR card opens the teacher's HTTPS destination in a separate tab.

[Model](../../src/board/model.ts) defines version 1. Item order is back to front. Boxes are fractions of the available surface. [Windows](../../src/board/windows.ts) fits these into the current viewport without saving temporary shifts or enlargement. The minimum sizes can force overlap when space is tight. The board menu lists every item. Each widget owns its live DOM and disposal callbacks. Moving a window does not reconstruct its contents.

[Music](../../src/board/music.ts) shares one practice store and audio controller across the singleton tuner and metronome. Rendering follows the audio thread. Timer progress uses elapsed milliseconds plus a wall-clock start, independent of paint frequency. Files take paused snapshots. Microphone capture, playback and permission to sound a chime are never serialized. [Drawing](../../src/board/drawing.ts) stores normalized pen and eraser paths. Widths scale with the paper. A different aspect ratio can stretch freehand shapes.

[IndexedDB](../../src/board/storage.ts) saves one current board after edits and on departure. Use one editing tab per origin. Concurrent edits are not reconciled. If saving fails, the visible board remains available for download. Imports are capped at 8 MiB and 24 tools, with limits of 500 names per picker and 2,000 strokes or 100,000 points per drawing. File validation precedes confirmation. Imported strings only reach text and form controls, apart from parsed HTTPS links. QR generation runs locally.

[Characters](../../src/board/cast.ts) use fixed members of the existing companion rig. They do not change the practice buddy preference. The official pack has no Percy pig wrestling sequence or complete walking cycles. Short local shifts and existing poses stand in for roaming.

## Checks

Run `npm run check`, then `node scripts/board-browser-check.mjs` and `TUNO_BROWSER=firefox node scripts/board-browser-check.mjs`. Set `BOARD_CAPTURE` to a directory outside the checkout to retain images across builds. Set `BOARD_VIDEO=1` for a paced recording. Use `node classroom/board-browser-test.mjs` with Wrangler to rehearse class entry, ending the room and recovery. Use fictional names or section labels in captures. Check scan distance, actual pen response, microphone pickup and speaker timing on classroom hardware separately.
