# Steph and Carl

**Squirrels** is one Official practice buddy. Steph leans into the action and calls each play. Carl saves his energy, watches her and sometimes forgets he is supposed to be against the dogs. Keep the joke on the commentators. As a student searches for a note, both look for the pitch with them. See [unconditional companionship](../pedagogy.md#p08--offer-unconditional-companionship).

## Try it

Use Node from `.nvmrc` and run `npm ci`. Start `npm run dev:official` and wait for the build. In a second terminal, run `node studio/squirrels/build.mjs`. Rebuild the panel after changes to its source or a fresh app build. These links use the default port.

- Open [Chest bump](http://127.0.0.1:5173/studio/squirrels/?act=chestBump). Replay at ¼×. Pause, select **Anatomy** and step with the arrows. **Pin frame** holds the drawing on the left while you change the time, performer or style. R replays.
- Choose **Notes** on any page to freeze the stage, including a pinned drawing. Type, tap to circle or drag to draw. The menu reopens saved notes by page. Choose **Download ZIP** and attach the file in chat, or **Copy text** for a quick reply. Notes stay in this browser on the same port. See [review notes](../../studio/feedback/README.md) to reuse the tool in other prototypes.
- In [Practice](http://127.0.0.1:5173/studio/squirrels/?act=sustain), try **Hold in tune**, move the pitch slider or set a tempo. The note is simulated. The toast buttons open the actual dialogs. Their timing runs independently of the panel speed.
- **Use in Tune** and **Use in UnoMet** save Squirrels on the current origin and open the tool. To change back, use **Appearance → Choose your practice buddy**. On [Show & Tail](http://127.0.0.1:5173/board/), choose **My board → Who’s in the yard** to add the pair. Each widget keeps its own selection.
- In [On air](http://127.0.0.1:5173/studio/squirrels/?intro=relay), watch Carl catch himself cheering. Replay here or play the introduction into its destination. Escape or **Back to Workshop** cancels a handoff. Only a handoff into Tune, UnoMet or tuNotes changes the practice buddy. A [direct Tune introduction](http://127.0.0.1:5173/studio/squirrels/?intro=tune&launch=1) runs once, so Back can return safely.
- In [Cast](http://127.0.0.1:5173/studio/squirrels/?gallery=lineup), compare the six buddies, the two looks, the turnaround and portraits at 32–160 CSS pixels. Choose a drawing, then **Line art** and **Save editable SVG** for a coloring proof. **Early studies** only appears when the local builder gets a `TUNO_SQUIRREL_STUDIES` directory containing both `study-a.png` and `study-b.png`. Keep those unpublished proofs outside the checkout.

## How the pair works

Both families use the [same skeleton](../../src/official/shared/ui/squirrels/body.js). Steph's pointed ears, narrow chest and cinnamon coat contrast with Carl's low lids, round ears, heavier haunches and gray brush. Classic uses flat fills and a heavier contour. Keep the inward lean in the paired composition. It lets Steph put a paw on Carl without merging the two silhouettes. [Portrait, compact and solo poses](../../src/official/shared/ui/squirrels/poses.js) move the bodies and tails for each frame.

The [renderer](../../src/official/shared/ui/squirrels/index.js) samples an [act](../../src/official/shared/ui/squirrels/acts.js) in milliseconds. The stage is 1000 × 800 with ground at y = 735. Each character faces right locally and Carl's group reflects him into place. `anchors()` returns stage coordinates for the palms, crown, mouth, nose, chest, hip and tail. The construction view uses the same joint solver. Give every mounted copy its own prefix. The jump has extra arm layers for the backswing. Keep them through the opening and recovery of the Super performance.

| Cue | What to look for |
| --- | --- |
| High five | The palms meet from 500 to 620 ms. The ordinary toast aims at 560 ms. The tuner and score use their own deadlines, aiming between the palms in stage coordinates. |
| Chest bump | The toes stay planted through the push. The chests meet at 1320–1400 ms. Carl lands at 1720 ms, Steph at 1760 ms. Check the knees taking the weight and the tails following through. |
| Super | A 950 ms opening puts contact at 2270–2350 ms. The dialog lasts 6.3 s, or 5 s holding a single illustrated moment with reduced motion. |
| Idle and sleep | The acorn changes paws. The board adds a short diversion 42 s into a quiet minute. When they tire, Steph settles against Carl. |

The [companion](../../src/official/shared/ui/squirrel-performer.ts) samples interrupted poses before moving to a new gesture. Keep recognition, stabilization and the 2.5 s hold in [tuner feedback](../../src/practice/feedback.ts). UnoMet supplies the beat, accent, tap and gaze. Reduced motion defaults to edge cues. An explicitly chosen pulse lets only paws and tails mark time. The [other roles](../../src/official/shared/ui/squirrel-roles.ts) fit a shared snare, sticks, hats and tools to the front stance. The pair occupies one movable spot in Show & Tail. Fixed game casts stay intact, including Yard Guard. The Workshop guard and throw poses are studies.

## Down with Dogs

The [booth](../../src/official/watch/booth/scene.ts) is ready for a journey host. Create `makeBooth()` once, mount its `node` between activities and call `draw(id, elapsedMs, { family, still })`. It returns true after 5230 ms. The first line appears at 240 ms, the second at 2380 ms and the bubble clears at 4900 ms. Remove the node on interruption or completion. The host owns navigation, the clock and cancellation. The [eight exchanges](../../src/official/watch/booth/cues.ts) are silent and leave active play unobstructed. The Workshop demonstrates the handoff separately from the existing Watch journey.

## Repeat the checks

Run `node --test tests/squirrels-*.test.mjs` for the joint, transition, role and cue checks. Follow the [verification guide](../verification-daemon.md) for the application, both editions and browser coverage. Pay particular attention to the 320-pixel tuner, both metronome tap areas, the last handoff between buddies in tuNotes and a board containing all six.

With `rsvg-convert` installed, generate contact sheets outside the checkout. Dense sheets sample every 16 ms around the difficult transitions.

```sh
node studio/squirrels/proofs.mjs ../squirrel-review --dense
node studio/squirrels/proofs.mjs ../squirrel-review classic --dense
```

The [asset inventory](../licensing/asset-inventory.md#steph-and-carl--2026-12-29) records sources and review limits. Keep the Workshop and studies out of student builds, and keep the art, acting and broadcasts in Official. Community preserves a saved board's IDs and positions across editions while displaying its own available choices.
