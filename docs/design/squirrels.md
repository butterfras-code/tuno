# Steph and Carl

**Squirrels** is one Official practice buddy. Steph leans into the action and calls each play. Carl saves his energy, watches her and sometimes forgets he is supposed to be against the dogs. Keep the joke on the commentators. As a student searches for a note, both look for the pitch with them. See [unconditional companionship](../pedagogy.md#p08--offer-unconditional-companionship).

## Try it

Use Node from `.nvmrc` and run `npm ci`. Start `npm run dev:official` and wait for the build. In a second terminal, run `node studio/squirrels/build.mjs`. Rebuild the panel after changes to its source or a fresh app build. These links use the default port.

- Open [Chest bump](http://127.0.0.1:5173/studio/squirrels/?act=chestBump). Replay at ¼×. Pause, select **Anatomy** and step with the arrows. **Pin frame** holds the drawing on the left while you change the time, performer or style. R replays.
- To annotate the whole toast, open **Practice → [Review Super frame by frame](http://127.0.0.1:5173/studio/squirrels/?act=superReplay)**. It uses the same six seconds of acting as the live dialog, including the opening nod. Try [contact](http://127.0.0.1:5173/studio/squirrels/?act=superReplay&ms=2300) or [the ending](http://127.0.0.1:5173/studio/squirrels/?act=superReplay&ms=5745). **Super-toast** still opens the actual timed dialog.
- Pause or step to copy a link to [one frame](http://127.0.0.1:5173/studio/squirrels/?act=chestBump&ms=1360). The `ms` value holds that instant until you press Play. In a feedback ZIP, each view has its own `route` in `feedback.json`, including the left side of a pinned comparison.
- Choose **Notes** on any page to freeze the stage, including a pinned drawing. Type, tap to circle or drag to draw. The menu reopens saved notes by page. Choose **Download ZIP** and attach the file in chat, or **Copy text** for a quick reply. Notes stay in this browser on the same port. See [review notes](../../studio/feedback/README.md) to reuse the tool in other prototypes.
- Move the [pitch needle](http://127.0.0.1:5173/studio/squirrels/?act=pitch&cents=-40) from flat to sharp. The pair watches it cheek to cheek. Try [Hold in tune](http://127.0.0.1:5173/studio/squirrels/?act=sustain) to simulate a steady note and watch them pull back for the high five. The toast buttons open the actual dialogs at normal speed.
- In [Patty-cake](http://127.0.0.1:5173/studio/squirrels/?act=beat&pattern=sides), count four with the dots. Select **Downbeat** to restart on one. Switch to **Sway** for the default motion. In UnoMet, choose a meter and double-tap below the heads to change motion. The same control accepts Enter or Space.
- **Use in Tune** and **Use in UnoMet** save Squirrels on the current origin and open the tool. To change back, use **Appearance → Choose your practice buddy**. On [Show & Tail](http://127.0.0.1:5173/board/), choose **My board → Who’s in the yard** to add the pair. Each widget keeps its own selection.
- In [On air](http://127.0.0.1:5173/studio/squirrels/?intro=relay), watch Carl catch himself cheering. Replay here or play the introduction into its destination. Escape or **Back to Workshop** cancels a handoff. Only a handoff into Tune, UnoMet or tuNotes changes the practice buddy. A [direct Tune introduction](http://127.0.0.1:5173/studio/squirrels/?intro=tune&launch=1) runs once, so Back can return safely.
- In [Cast](http://127.0.0.1:5173/studio/squirrels/?gallery=lineup), compare the six buddies, the two looks, the turnaround and portraits at 32–160 CSS pixels. Choose a drawing, then **Line art** and **Save editable SVG** for a coloring proof. **Early studies** only appears when the local builder gets a `TUNO_SQUIRREL_STUDIES` directory containing both `study-a.png` and `study-b.png`. Keep those unpublished proofs outside the checkout.

## How the pair works

Both families use the [same skeleton](../../src/official/shared/ui/squirrels/body.js). Steph has upright tapered ears, a compact muzzle, a cinnamon coat and a quick, curling tail. Carl has round ears, one questioning brow, heavier haunches and a pale rim on his gray brush. Classic uses flat fills and a heavier contour. Keep the inward lean in the paired composition. It lets Steph put a paw on Carl without merging the two silhouettes. [Portrait, compact and solo poses](../../src/official/shared/ui/squirrels/poses.js) move the bodies and tails for each frame.

The [renderer](../../src/official/shared/ui/squirrels/index.js) samples an [act](../../src/official/shared/ui/squirrels/acts.js) in milliseconds. The stage is 1000 × 800 with ground at y = 735. Each character faces right locally and Carl's group reflects him into place. `anchors()` returns stage coordinates for the palms, crown, mouth, nose, chest, hip and tail. The construction view uses the same joint solver. Give every mounted copy its own prefix. The far arm starts behind the torso. Only the front view exposes both shoulders and knees. The pitch close-up and the jump’s falling leaves each have their own drawing name so the live renderer can change layers safely.

| Cue | What to look for |
| --- | --- |
| Pitch | Both squirrels follow the needle and glance at each other at center. The view pulls back in time to catch the acorn. In the 260 × 212 board tuner, both smiles should clear the hold bar and the needle should end above the high five. |
| Sway | The pair lean the same way over planted feet. Steph travels farther and Carl marks the pulse with his toes. |
| Patty-cake | Both pat their knees on ordinary beats. They reach up on the final beat of the bar and meet palms on one. The metronome sends the bar position separately from click accents. In Free pulse every beat is a knee pat. |
| High five | The palms meet from 500 to 620 ms. The ordinary toast aims at 560 ms. The tuner and score use their own deadlines, aiming between the palms in stage coordinates. |
| Chest bump | The toes stay planted through the push. The chests meet at 1320–1400 ms. Carl lands at 1720 ms, Steph at 1760 ms. Check the knees taking the weight and the tails following through. |
| Super | A 950 ms opening puts contact at 2270–2350 ms. Three oak leaves drift behind the tails. Carl smooths his chest, tries to look serious, then joins Steph in a laugh. The dialog lasts 6.3 s, or 5 s holding a single illustrated moment with reduced motion. |
| [Acorn toss](http://127.0.0.1:5173/studio/squirrels/?act=throw&ms=548) | Steph swings her paw past her knee and releases the acorn at 548 ms. Carl ducks, then peeks with one eye. |
| Idle and sleep | Steph flicks her tail twice. Carl checks over his shoulder and copies her. The board adds a short diversion at 42 s. When Steph nods off, Carl shifts his weight over his planted feet and settles against her. |

The [companion](../../src/official/shared/ui/squirrel-performer.ts) samples interrupted poses before moving to a new gesture. Keep recognition, stabilization and the 2.5 s hold in [tuner feedback](../../src/practice/feedback.ts). The [audio renderer](../../src/audio/metronome-renderer.ts) supplies the first and last beats for Patty-cake. Subdivisions leave that position alone. The mode IDs `bounce` and `sides` remain the same for every buddy. Reduced motion defaults to edge cues. An explicitly chosen pulse lets only paws and tails mark time. The [other roles](../../src/official/shared/ui/squirrel-roles.ts) fit a shared snare, sticks, hats and tools to the front stance. The pair occupies one movable spot in Show & Tail. In Yard Guard they are always the first two on the branch, whoever the practice buddy is. [perch.js](../../src/official/shared/ui/squirrels/perch.js) poses the same skeleton for that size: about 25 CSS pixels on a phone, so the heads are larger, the paint is flatter and the outline is heavier. The [game’s actors](../../src/official/apps/tunotes/ui/yard-guard-actors.ts) paint each pose once at the size shown and copy it on every frame. Steph and Carl come once each. A long game brings up to eight more, and each of those is the same [plain squirrel](../../src/official/shared/ui/squirrels/stranger.js): seen from the side, low on its haunches, with one small ear, a dark back stripe and a tail that trails behind. It has no name and carries nothing of its own. The pair are painted last, so they stay in view when everyone crowds together over Uno. Nobody leaves during a game, so neither of the pair is ever replaced, and a new game starts with the two of them again. The other fixed game casts stay intact. The Workshop guard and throw poses are studies.

## Down with Dogs

The [booth](../../src/official/watch/booth/scene.ts) has the breaks in [Watch](../watch.md#the-announcers), where `npm run commentary` edits what they say. To use it elsewhere, create `makeBooth()` once, mount its `node` between activities and call `draw(moment, elapsedMs, { family, still })`. A moment says who speaks, the line, the mood and what the banner announces, if anything. It can also say how far the speaker's mouth is open, as Watch does from the syllables. Without that the mouth moves on its own. A mood is for both of them, or an object with one for each. The booth blends from pose to pose while the time you pass moves forward, and cuts when it jumps. Remove the node on interruption or completion. The host owns navigation, the clock and cancellation.

The Workshop's [eight introductions](../../src/official/watch/booth/cues.ts) work out their moments with `cueAt(id, elapsedMs)`. The first line appears at 240 ms, the second at 2380 ms, the bubble clears at 4900 ms and `done` follows at 5230 ms. They are silent and leave active play unobstructed. The Workshop demonstrates the handoff on its own.

## Repeat the checks

Run `node --test tests/squirrels-*.test.mjs` for the joint, transition, role and cue checks. Follow the [verification guide](../verification-daemon.md) for the application, both editions and browser coverage. Pay particular attention to the 320-pixel tuner, both metronome tap areas, the last handoff between buddies in tuNotes and a board containing all six.

With `rsvg-convert` installed, generate contact sheets outside the checkout. Dense sheets sample every 16 ms around the difficult transitions.

```sh
node studio/squirrels/proofs.mjs ../squirrel-review --dense
node studio/squirrels/proofs.mjs ../squirrel-review classic --dense
```

The [asset inventory](../licensing/asset-inventory.md#steph-and-carl--2026-12-29) records sources and review limits. Keep the Workshop and studies out of student builds, and keep the art, acting and broadcasts in Official. Community preserves a saved board's IDs and positions across editions while displaying its own available choices.
