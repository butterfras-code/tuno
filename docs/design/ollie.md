# Ollie in the suite

[Official sources](../../src/official/shared/ui/ollie/) contain the two neutral drawings, rig code and an application adapter. All dimensions are in the original 440 × 500 drawing space. The existing practice, metronome, drummer and construction roles select these assets in the official build. Their community replacements remain unchanged. The suite bundles the SVG strings and JavaScript locally through the existing PWA build.

## Surfaces

| Surface | Drawing and motion |
| --- | --- |
| Appearance, Tone, welcome, practice selectors and result portraits | Static, cropped or full, from the corrected neutral rig. Each live instance prefixes its paint servers and clips. |
| Tune with the microphone off, board sleep and resting result portraits | The [sleeping body](../../src/official/shared/ui/ollie/sleep.js) supports the seated rig's head in a held slow blink. The [adapter](../../src/official/shared/ui/ollie/index.js) caches one isolated SVG image per family. Waking returns to the seated rig, even during silence. |
| Tune, tuNotes preview, practice, Challenge, Pass and Play and student practice | The expectant controller retains reward artwork, evidence thresholds and timing. The first wag cue brings Ollie's eyes and ears forward. Beg brings him into Hunting. The shoulders shift above fixed front feet. |
| Show & Tail visitors, board music and applicable classroom displays | Existing fixed or personal buddy selections use the same expectant and beat controllers. No new classroom identity, persistence or protocol. |
| UnoMet | Audio supplies phase. In bounce mode the tail whips up and lands on each click. In side mode he holds his happy slow blink while making biscuits, pressing screen left on beat one, then screen right. The toes spread under pressure and stay planted through the first half beat as the wrist rolls up and forward. The elbow then lifts back toward the haunch and the toes leave the floor. Accents bring his head and shoulders forward and down. Edge mode leaves the tail at rest. The sideways Unimpressed glance is confined to metronome idle. |
| Uno234 Perform | The seated head and bib fit behind the existing drum and moving grips. Strike timing and wrist paths stay in the drummer. |
| Rhythm Craft | The seated illustration faces the work area. Hat, eyelids and tool remain local to the head. Other construction crew art is fixed. |
| Super celebration on Show & Tail | [His daydream](#his-daydream): a tiger twice his size, and then himself again. |
| Launcher, logos, arcade badges, Yard Guard, fixed game casts and coloring sheets | No selectable seated Ollie at those sites. Yard Guard's pack has Uno, Percy, Daisy and Trooper. The old Yard Pack Ollie illustration no longer supplies a live buddy. |

## His coat

The [Storybook import pass](../../scripts/ollie-coat.mjs) keeps the tabby M clear of the brow and hides the fine crown stripes. Broad areas of color and a few shaped shadows model the coat. Keep the green iris gradients and the named paints that his sleeping pose shares. After changing the M, regenerate the daydream outlines so the marking stays in place as he grows.

## His collar

He wears a slim blue collar with a blue and orange plaid bow tie. A little cream O tag hangs from the knot. [collar.js](../../src/official/shared/ui/ollie/collar.js) adds it when his drawings load, because the SVG files are regenerated from Studio. Its pieces are named for his chest or throat, so the rig bends them with his neck. The tiger wears it too, let out as far as it goes and just below his ruff. His open jaw presses the front of it down. After changing its shape, run `node scripts/ollie-outlines.mjs`.

His regular toast uses the same [sardine](../../src/official/shared/ui/ollie/sardine.ts) as his other catches in both looks.

## His daydream

He sits up with an idea, puffs himself into a tiger in three breaths, roars, and shrinks back in the middle of it. He goes on roaring with his eyes shut. The message arrives with the roar, 1.4 to 2 times its usual size, and stays to the end. Then he looks at us, and at his paws. The pause before his eyes open is the joke, so shorten anything else first.

- [dream.js](../../src/official/shared/ui/ollie/dream.js) holds the timing. `REVEAL` is when the message comes. `loud` on the act gives it its own place in [celebration.css](../../src/shared/ui/celebration.css): beside him on a wide screen, above him on an upright one. Classic Ollie’s toast does the same. `HELD` is the roar, which is the one picture for reduced motion.
- [dream-poses.js](../../src/official/shared/ui/ollie/dream-poses.js) holds his faces, as settings of the seated rig.
- [tiger.js](../../src/official/shared/ui/ollie/tiger.js) draws the animal at any size between the two. Every outline starts as his own and travels point by point to the tiger's. He keeps his green eyes and the M on his forehead. His tail uncurls along the floor and comes up behind him.
- [outlines.js](../../src/official/shared/ui/ollie/outlines.js) is his own shape at the start and the end, written by [ollie-outlines.mjs](../../scripts/ollie-outlines.mjs). Run that script after any change to the rig or his faces. With `--check` it only compares.

While he is himself the scene shows his live rig, not a copy. It hands over in a fifth of a second while both have the same outline.

## Moving contact

The head rotates around its calibrated neck. The reward adapter applies the muzzle's local translation, jaw aperture and head transform to the grip. The existing reward group travels with that point. The portrait cancels the extra translation inside the gesture wrapper so the torso stays put. The external preview toy samples the end of this same curve at launch. Existing markers rebase their remaining flight on buddy and style changes.

Generated idle schedules are seeded per mount and renewed each minute. The active beat controller owns tail phase and does not run a second idle loop. Reduced motion suppresses ambient movement. Visibility observers, animation callbacks and listeners are released by the host's normal disposal path.

## Bringing in the next approved rig

1. Approve the working version in the private Studio. Incorporate chosen manual adjustments into the model and calibration first. Private snapshots, original photos, Penpot files and review movies stay outside Git.
2. From the repository root run `node scripts/import-ollie.mjs /absolute/path/to/buddy-studio`. The importer reads local sources only. It copies deterministic neutral construction SVGs, keeps pivot entries, inlines model data and extracts the generated idle schedule. The corrected ear shell and upright Classic curl come from the anatomy and renderer modules. A neutral SVG alone cannot reproduce the working design.
3. Run `node scripts/ollie-outlines.mjs` so the tiger still starts from his real outline. Review the generated diff, especially the SVG path names, source coordinates, ear overlap, tail return and jaw origin. The importer keeps the local upright forehead M in both drawings. The importer targets the Pass G module structure. Review it when Studio changes its source layout. Keep suite behavior in the handwritten index adapter and its declaration. Repeating the transfer should produce an identical diff.
4. Run `npm run check`, then `node scripts/ollie-browser-check.mjs` and repeat with `TUNO_BROWSER=firefox`. Set `TUNO_EVIDENCE_DIR` outside the repo to preserve evidence across builds. Set `OLLIE_FRAMES=1` for a sequence sampled at approximately 25 fps. Check contact, ears, planted paws, the two tail silhouettes and small-size contrast visually. Run the buddy, notes-motion, animation, drummer, board, viewport and Rhythm Craft browser checks. Rehearse student practice against the local classroom Worker.
5. Check the community build separately. Log new references, permissions, assistance and artistic decisions in the [asset inventory](../licensing/asset-inventory.md).

## Rest and remaining poses

The two old `ollie-rest.svg` drawings are historical references. Keep the curled sleep drawing separate from the seated metronome idle so the head stays under the tap target. When refreshing Studio geometry, check the chin against the paws and verify that Storybook coat gradient IDs still resolve. Run `node scripts/buddy-browser-check.mjs` in both browsers to check sleep, wake, return to sleep, metronome stop and offline reload.

Play and box drawings are separate legacy assets. The old Storybook welcome and expectant drawings and Classic beg drawing remain historical source references only. A continuous transition between sleeping and sitting would require articulated intermediate drawings.
