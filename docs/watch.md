# Watch

Watch is tUno demonstrating itself. The real apps run, a pointer uses their real controls, and nothing is recorded. It lives at `/watch/` and is not linked from anywhere yet.

To see it, run `TUNO_DEV_PORT=5183 npm run dev:official` and open <http://127.0.0.1:5183/watch/>. The [inventory](watch-inventory.md) lists every demonstration and the ideas for more.

## Ways to watch

| Address | What happens |
| --- | --- |
| `/watch/` | The **Grand Tour**: the highlights in about two minutes, then around again |
| `/watch/?mode=explore` | Opens on the shelves with everything in them |
| `/watch/?journey=chromatic-tug&variant=d-major` | One demonstration, then the rest from there |
| `/watch/?mode=showcase` | Everything on a loop, for a booth or an open house. Add `&lock=1` to lock the controls. |
| `/watch/?mode=howto&journey=…` | The same journeys at a slower pace. It has no button until there are lessons made for it. |

Journey and variant names in links are permanent. An unknown variant opens the journey, an unknown journey opens the mode, and an unknown mode is the Tour. A journey that the Tour leaves out opens in Explore.

The strip of pictures leaves before the first action and returns with each new demonstration, with a moving mouse, with a tap or with any key. A tap never leaves Watch. The tab on their edge puts them away for good, also while paused. Then only the tab answers a moving mouse, and a tap on the picture or the tab brings them back. Space pauses. The arrow keys step, or move along the strip when it has the focus. Escape goes home.

**Showcase** looks after itself. If someone pauses it, opens the shelves or leaves a mouse on the controls, it carries on 30 seconds after the last touch. The lock keeps passers-by from pausing or leaving: only **Controls are locked** answers, and it asks before it unlocks. It is a courtesy for a public screen and not security. Browser and system keys always work, so a venue that needs more should use its device's kiosk mode.

### Speed

The speed button goes round 0.5×, 1×, 1.5× and 2×, and `&speed=1.5` in the address does the same. The whole demonstration changes: the pointer, the app's timers and animation, and the beat it taps to. Pitch stays. Setup behind the curtain always runs at the usual speed. With sound on, a new speed starts **Count, then play** again, because the app plans its clicks ahead.

### Sound

Watch is silent until someone asks. The button starts the demonstration again with the app's own sounds. If the browser still refuses, the button turns itself off and says so. Watch never has a microphone: the page's [permission header](../src/site/_headers) and the frame both refuse it. There is no background music.

### Your turn

**Your turn** opens the app with what was just shown. These are ordinary [activity links](activity-sharing-format.md), made once by the [build](../src/watch/turns.ts), so they last for that visit and leave a saved setup alone. They never carry an answer, a score or anything from the demonstration. Chromatic Tug and Show & Tail open plainly: an activity link holds a finished range and skips the rope, and a board belongs to its teacher.

## How it fits together

```text
catalog.ts   what exists: title, variants, milestones, picture, sizes
journeys/    how each one goes, in terms of a Stage
   ├─ frame/stage.ts                 acts it out for a person, in Watch
   └─ scripts/journeys/runner.mjs    performs it with Playwright, in the ordinary app
         ├─ journeys-browser-check.mjs   looks for itself at each milestone
         └─ watch-thumbnails.mjs         takes a picture at one milestone
```

A **journey** is a short script such as “press Start Practice, read the note, press its name, wait for 1 correct”. It uses accessible names and reads what the app shows. It does not know who is watching. A **stage** decides what pressing means: a pointer that glides there, or a Playwright click. A **milestone** is a named moment the app has already reached.

The same journey in two places, [Chromatic Tug](../src/watch/journeys/tug.ts):

- In Watch, `await stage.reach('colored')` moves the progress bar and shows “One note outside the key colors the rope”.
- In the [browser check](../scripts/journeys-browser-check.mjs), the same line runs assertions that the journey knows nothing about: the count grew, the added note is pressed and, later, the round offers the same notes again (B06).

The [player](../src/watch/watch.ts) owns everything around the app: what plays, pausing, captions, the strip, the address and recovery. The [frame](../src/watch/frame/frame.ts) owns one demonstration. They exchange a handful of [messages](../src/watch/messages.ts).

### Decisions and their costs

- **The real app in a frame, not a video.** It cannot go out of date and looks right at every size. It costs a few hundred kilobytes for each frame, and a changed button name stops a journey. The check exists to notice that first.
- **The app has the whole screen, and the controls lie over it.** Nothing in the app moves when they come and go. While they are up, they cover the bottom of the app, so they leave before the first action.
- **Chance is seeded for each variant**, and starts again from the seed at every press. The same questions come up everywhere, whatever an idle character draws from chance in between.
- **Time inside the frame belongs to the player.** It can run faster, slower or not at all: timers, animation and the audio clock. Tapping a rhythm goes on exactly where it stopped. After switching tabs, the demonstration starts again, because browsers slow or discard hidden pages.
- **The next frame loads behind the results.** Two frames exist for a moment and never more. Replaced frames are removed and ignored.
- **Failures move on.** A journey that fails gives way to the next and leaves its name, variant and last steps in the console. When a whole round fails, the page offers the apps and **Try again**. The Showcase also tries again every minute.
- **Show & Tail shows only its celebration.** The [board frame](../src/watch/frame/celebration.ts) runs the real celebration without the rest of the board. A journey about the board itself needs a frame for it.

### What a frame may not do

A demonstration must not touch the person's own tUno, in this tab or another. Its frame has an opaque origin and no scripts from elsewhere. Before the app loads, the [isolation](../src/watch/frame/isolate.ts) replaces storage with memory and removes databases, locks, network connections, workers and the microphone, and the page's policy refuses connections as well. A direct visit to a frame's address does nothing. The app's bundles inside Watch are separate files, stay out of the offline caches and cost an ordinary visit nothing.

The one difference on screen is the line about offline use, which is hidden. The Watch check compares positions and styles with the ordinary app and accepts no others, apart from the fingertips on the trumpet valves.

## Add a journey

1. **Describe it** in the [catalog](../src/watch/catalog.ts): an id that can stay forever, a short title, one line for the shelves, a variant with a seed, the milestones, the milestone to picture and the sizes that matter. Give a caption only where the picture is not enough.
2. **Write the script** in [`src/watch/journeys/`](../src/watch/journeys/) and add it to the [index](../src/watch/journeys/index.ts). Press by accessible name. After each action, wait for the app to show the result, and only then `reach` a milestone. Do not measure pixels that depend on the screen. Everything before `stage.open()` happens behind the curtain. `linger` is time for a person and is skipped in checks; `pass` is time that the app itself needs.
3. **Say what must be true** at its milestones in the [browser check](../scripts/journeys-browser-check.mjs). Look at the page there. Do not trust the script.
4. **Give it a turn** in [turns.ts](../src/watch/turns.ts), and a place in the [Watch check](../scripts/watch-browser-check.mjs).
5. **Take its picture**, once for each edition, and look at the result before committing it:

   ```sh
   npm run build:community && npm run watch:thumbnails -- my-journey
   npm run build:official && npm run watch:thumbnails -- my-journey
   npm run watch:inventory && npm run build:official
   ```

   The files go to [community](../src/watch/thumbnails/) and [official](../src/official/watch/thumbnails/) folders. Nothing takes pictures by itself, so take them again when an app's look changes.
6. **Check it** in both browsers:

   ```sh
   JOURNEYS=my-journey node scripts/journeys-browser-check.mjs
   WATCH=my-journey node scripts/watch-browser-check.mjs
   TUNO_BROWSER=firefox node scripts/journeys-browser-check.mjs
   ```

A character moment is a journey with `interstitial: true`. It has the screen to itself, so the controls stay away. Use the app's own drawing and choreography.

A new app also needs an entry in `areas` and a frame in the [build](../scripts/build.mjs).

## Checks

`journeys-browser-check.mjs` performs every variant in the ordinary apps and takes about a minute. `watch-browser-check.mjs` covers the player: each journey from start to handover, the strip, links, Your turn, the Showcase and its lock, leaving and returning, failure, sound, twelve screen sizes and the comparison with the ordinary app. It also takes about a minute. With Wrangler stopped, `node classroom/rehearse.mjs watch` shows that a student in another tab keeps their seat while Watch plays.

A journey that stops early never passes. The check also renames a button on purpose and expects to be told.

The pretend student misses the fourth note on purpose, and the round goes on (P04). The trumpet lifts for Open and never presses it (B03).
