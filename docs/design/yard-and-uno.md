# Yard themes and Uno

Use this handoff for the December 2026 visual refresh. It supersedes the early Figma motion and palette notes for the launcher and tUno. The repository contains the artwork and animation source needed to continue. No design subscription or previous chat is needed.

[The buddy contract](buddy-contract.md) lists the Storybook animations every buddy should have and the gaps that remain.

## Navigation in the environment

Keep the landscape visible around the workspace and between controls. Use the [integrated application shell](../architecture/application-shell.md) for new routes. Preserve the offset wordmark for Home and the illustrated tuning fork for the tuner. Keep the activity title as text unless it opens the compact selector. The selected shortcut and live classroom actions stay solid. Apply translucency only to secondary surfaces. Check all four scenes, keyboard focus and the first touch.

## See it locally

Use the Node version in [`.nvmrc`](../../.nvmrc), run `npm ci` and `npm run dev:official`, then open the following routes. The development server serves the client. For Class Mode follow the [local Wrangler guide](../../classroom/README.md).

| Scene | Launcher | Tuner | Tone | Metronome |
| --- | --- | --- | --- | --- |
| Sunny Yard | [Home](http://127.0.0.1:5173/?theme=sunny) | [Tune](http://127.0.0.1:5173/tune/?theme=sunny) | [Tone](http://127.0.0.1:5173/tone/?theme=sunny) | [UnoMet](http://127.0.0.1:5173/tempo/?theme=sunny) |
| Under the Shed | [Home](http://127.0.0.1:5173/?theme=under) | [Tune](http://127.0.0.1:5173/tune/?theme=under) | [Tone](http://127.0.0.1:5173/tone/?theme=under) | [UnoMet](http://127.0.0.1:5173/tempo/?theme=under) |
| Uno’s Christmas Blanket | [Home](http://127.0.0.1:5173/?theme=wonderland) | [Tune](http://127.0.0.1:5173/tune/?theme=wonderland) | [Tone](http://127.0.0.1:5173/tone/?theme=wonderland) | [UnoMet](http://127.0.0.1:5173/tempo/?theme=wonderland) |
| tUno Classic | [Home](http://127.0.0.1:5173/?theme=classic) | [Tune](http://127.0.0.1:5173/tune/?theme=classic) | [Tone](http://127.0.0.1:5173/tone/?theme=classic) | [UnoMet](http://127.0.0.1:5173/tempo/?theme=classic) |

The query selects the initial scene for that page without saving it. Use **Appearance** in the footer to keep a choice across routes and tabs. Without a saved choice, **Use seasonal and device defaults** is enabled. Remove the query when testing automatic selection. December 1–25 inclusive uses the blanket by local date. Otherwise light uses Sunny Yard and dark uses Under the Shed. Selecting automatic clears the saved choice. Classic is available by explicit selection. Keep the storage key `tuno.theme.v1` and the `wonderland` ID. Older `default` and `fireside` choices resolve to Sunny Yard and Christmas Blanket respectively. See [registry](../../src/shared/theme/registry.ts), [state](../../src/shared/theme/state.ts) and [theme CSS](../../src/shared/theme/themes.css).

## What makes it feel like Uno

- Uno is a black pit–Lab mix. Preserve the broad brow, folded ears, expressive amber eyes, tapered grey muzzle, small white chest blaze, red collar and small pale spot near the tail tip. Check the [character drawings](../../src/official/assets/character/). Keep the same dog across tasks. Let him participate. On the launcher he offers the controller in his mouth and turns his paws with the drumsticks.
- Use warm, layered shapes with directional shadows, restrained texture and clear silhouettes. Keep the fur dimensional without posterizing a photo. Avoid glossy fantasy lighting, conspicuous brushwork or exaggerated mascot eyes. Favor broadleaf oak canopies, dappled light and depth. The blue building is the house. The shed is pale.
- Sunny Yard puts Uno in a warm pool of light with Trooper farther back. Under the Shed looks outward from cool dirt past concrete blocks, joists, roots and sparse grass into a bright daytime yard. Preserve the sunlit opening even with dark controls. Christmas Blanket wraps Uno in plaid by a window. Keep text and notation on quiet surfaces.
- Carry the setting around the whole practice surface. The launcher has the scene dogs. Inside practice, leave the background dogs out so the interactive Uno owns the student’s attention. Keep controls reachable on a short Chromebook.

## tUno Classic

See [companion motion](companion-motion.md) for interruption, reward timing, live appearance changes and the two drawing conventions.

Keep Classic flat and warm. The launcher pairs mint, peach, lavender and butter yellow with a single link per card. The practice tools use quiet cream surfaces and dark notation on warm paper. Classic skips landscape painting. The same components, classroom actions, input handlers and musical clocks serve all four appearances.

The buddies who listen, nap, catch treats, keep the beat and guard the yard are live figures. See [Classic buddies](classic.md). Uno's scene pictures and the drummer are separate drawings: edit those [Classic SVGs](../../src/official/assets/character/classic/) directly. Keep the 320-unit stage, part IDs and pivot metadata. Uno has a strong chest, long front legs, compact haunches, folded ears and a tapered muzzle. He listens to the fork, reaches for a note, drums and grips a controller. Keep both paws connected to the props. The drummer uses mirrored wrist pivots at (89,184).

Check [tuNotes](http://127.0.0.1:5173/notes/?theme=classic) and [Uno234](http://127.0.0.1:5173/rhythm/?theme=classic). Run `TUNO_THEME=classic node scripts/viewport-browser-check.mjs` for the full profile matrix. Check live switching while playing, both wrists at impact, the offline treat catch and reduced motion.

## Where to edit

| Concern | Source and boundaries |
| --- | --- |
| Full-page scenes | [Landscape](../../src/official/site/landscape.ts) mounts a decorative canvas on the body, observes header and page sizing, and cleans up with the header. [Yard](../../src/official/site/yard.ts), [shed](../../src/official/site/under.ts), [ground](../../src/official/site/ground.ts) and [blanket](../../src/official/site/blanket.ts) use repeatable geometry. Keep scenery independent of the audio loop. Preserve the pixel budget and pointer transparency. |
| Launcher and Arcade | [Launcher](../../src/site/main.ts) uses [four illustrated cards](../../src/official/site/scenes.ts) and [launcher CSS](../../src/site/yard.css). Arcade shares the landscape. Its [badge drawings](../../src/official/shared/ui/arcade-badges.ts) use [stills of Uno](../../src/official/shared/ui/uno/story/stills.js) inside [shared game artwork](../../src/shared/ui/arcade-artwork.ts). Keep changes to expression local to the badge so the practice animations keep their original poses. |
| Practice shell | [App](../../src/ui/app.ts), [practice CSS](../../src/ui/practice-art.css) and [motion styles](../../src/official/ui/companion.css). Tuner, keyboard and metronome share one mounted store. Changing appearance must leave audio running. |
| Tuner | [Dial and Trail](tuner.md) explains both views, the target and the accuracy bands. [Feedback](../../src/practice/feedback.ts) owns evidence, timing and rearming. [Uno](../../src/official/shared/ui/expectant-uno.ts) mounts [his own figure](uno.md). For the other buddies, [sit pretty](../../src/official/shared/ui/sit-pretty.ts) and [motion](../../src/official/shared/ui/expectant-motion.ts) use matching SVG path commands. Preserve path order and element IDs when editing. Start an interrupted transition from the current lift. |
| Metronome | [Audio controller](../../src/audio/controller.ts) supplies beat index, phase and accent from scheduled audio. [Pet tempo](../../src/ui/pet-tempo.ts) owns gestures. [Beat dog](../../src/official/ui/beat-dog.ts) owns the articulated welcome SVG. Preserve separate head, eyes, muzzle, ears and tail groups. |
| tuNotes | [Appearance](../../src/apps/tunotes/appearance.css) frames practice, range selection, results and the five game routes. [Notes Uno](../../src/apps/tunotes/ui/notes-uno.ts) reuses the tuner drawing with separate SVG IDs per lane. Keep nods on the inner gesture group so they do not change the head pivot. The 450 ms reward starts at the score. The preview flies its own toy instead. [Yard Guard](../../src/apps/tunotes/ui/yard-guard-dog.ts) uses the transformed muzzle for barks. |
| Uno234 | [Appearance](../../src/apps/rhythm-walk/appearance.css) frames the score, rhythm picker, response panels and Rhythm Craft. The [snare illustration](../../src/official/shared/ui/drummer.ts) with its [wrist pivots](../../src/official/shared/ui/drummer.css) moves from the heading to the performance pad. Storybook Uno plays through [his own drawing](../../src/official/shared/ui/uno/story/drumming.js), and the CSS pivots serve Classic and the other buddies. Alternate right and left on accepted playing attacks. Verify the active tip on the head at 50 ms and keep the launcher pose static. See the [drawing anchors](../licensing/asset-inventory.md#design-revision-notes). Keep count-in cues clear and respect reduced motion. |

## Classic Yard Pack

Yard Guard uses the **Classic** drawings of Percy B and, in tUno Classic, Daisy B and Trooper A in the [official Yard Pack](../../src/official/assets/yard-pack/). Percy keeps his in every theme. Keep their graphic contours, warm flat colors and small eye highlights. Percy has a broad chest, folded ears, orange collar and spotted tongue. Trooper has a fine white nose streak, bib, white toes and crossed resting forelegs. Daisy has a lighter frame, high ears, harness and listening tilt.

**Storybook** Uno, Trooper and Daisy guard with their own figures ([Uno](uno.md), [Trooper](trooper.md), [Daisy](daisy.md)) and go home on their own feet. The **pixel art** [Rhythm Craft crew](../../src/official/apps/rhythm-craft/art/crew.ts) has its own grid and frame constraints.

Edit the SVGs directly. Each `-beg.svg` contains both foreleg sets, the tail, head and jaw. The standalone file shows raised paws. In play the grounded set appears until patience drops below the existing threshold. Each `-rest.svg` faces left and follows the active drawing when mirrored. Keep the contact shadow at y=273 in the 300-unit square. Use the `-line.svg` drawings and [Percy profile](../../src/official/assets/yard-pack/percy-profile.svg) as independent references. They are outside the game import graph. Check matching contours after changing a pose.

- Preserve group IDs for editing and classes for playback. The [SVG importer](../../src/shared/ui/dog-artwork.ts) strips IDs, so use direct paint values. The local `data-pivot` coordinates are editing hints. The game turns the head wrapper at (155,134) and wags the active tail at (210,247).
- The [renderer](../../src/apps/tunotes/ui/yard-guard-dog.ts) reads (92,120) for Percy and Trooper and (99,120) for Daisy in `.pack-head-art` coordinates. The offset on that group and the inverse offset on `portrait` register the mouth without changing the drawing. Keep those points inside the open jaw as it turns. The [scene](../../src/apps/tunotes/ui/yard-guard-scene.ts) projects the first wave from the transformed muzzle.
- After `npm run build:official`, run `node scripts/yard-guard-browser-check.mjs` and repeat with `TUNO_BROWSER=firefox`. Inspect the pack captures under `dist/validation/`. Check both directions, the eyes against the canopy, paws on the grass, and the ear tips below the patience meters. Repeat the rehearsal after `npm run build:community` for the neutral players.

## Environmental review

Use the header height as the scale for the entire painting. Pass the full canvas height to each scene and convert it to that same coordinate system. The [drawing helpers](../../src/official/site/environment.ts) use seeded geometry. Avoid starting another texture at the bottom of the header. Keep the existing pixel budget and repaint on size or appearance changes only.

- **Under the Shed** — Follow the beam ends down the cropped concrete piers to their contact shadows. The center pier shelters the title on wider screens. On a phone the opening stays clear behind the compact wordmark. Daylight travels from the yard across the dirt.
- **Sunny Yard** — The meadow starts at the fence. Look for a continuous change in grass scale through the former header boundary, with clusters of light and shade, bare ground and small flowers. Keep the pale shed on the left and blue house on the right.
- **Christmas Blanket** — The oak, fence and distant lights belong outside the window. Both directions of the tartan follow the same folds. Check the weave at actual size, especially on tall screens.

Compare 1366 × 650, 1920 × 1080 and 390 × 844. In the browser inspector, temporarily hide the main element with `visibility: hidden` to review the landscape without changing its measurements. The launcher and Arcade keep their existing dogs. Check a playing metronome through an appearance switch with no dog in the background.

## Musical paper and encouragement

**Uno never looks disappointed in the student.** Keep him attentive and ready to help throughout corrections. Celebrate success without competing with reading. Retain the approved poses and review any new expression separately.

**Show only what was meaningfully assessed.** A measured difficulty deserves the same clear reporting as a success. Omit unassessed skills and unreliable estimates from the summary and its accessible ratings. Leave explanations of missing evidence in details. Lead with a demonstrated strength when available, then offer one useful next step. Keep scores separate from character rewards. See [performance feedback](../rhythm/assessment.md#shared-outcomes-and-child-facing-feedback).

Use [music tokens](../../src/shared/theme/music.css) for conventional staff notation, including previews, game prompts, dialog examples and projected copies. Keep dark ink, quieter staff lines and a distinct light paper edge in every theme. Under the Shed uses warm shaded paper inside the green controls. The reusable staff carries `data-music` even when its class changes. Scope palette overrides to the score or working track. Preserve the instructional blueprint in Rhythm Craft. [Mutt Merge tiles](mutt-merge.md) are game pieces and use their own colors instead of paper. Use shapes and labels alongside ink changes for focus, pending work and playback.

[Try a half rest](http://127.0.0.1:5173/prototypes/rhythm-walk/?fixture=half-rest&theme=under) with 1 and 4 in the first two boxes. Check, follow Fix next count, mark Rest and Connect on the first group, enter 2, 3 and 4 in the next positions, then Check Again. Fix last count takes you to the final &. The [review script](../../scripts/feedback-review.mjs) runs this sequence and uses synthetic audio clocks for slower and faster playing, uneven beats, measured short holds, sparse input, silence and combined examples. Run `node scripts/feedback-review.mjs` after a build for captures under `dist/validation/feedback-review/`. These fixtures do not measure hardware latency.

Run `node scripts/music-paper-browser-check.mjs` for the theme comparisons and `node scripts/drummer-browser-check.mjs` for enlarged ready, downstroke, contact and rebound frames. The official drummer owns its optional strike and cancellation methods. Keep alternate static branding usable without animation hooks. For the [community build](../architecture/branding.md), keep the official drawing assertions in the official build and verify that input still works with a static replacement.

In [Pass and Play](http://127.0.0.1:5173/notes/?theme=under), choose Multi Player, add a player, configure the note ranges and start a Pass and Play round. Check that Uno welcomes the student beside their name, range and rules. After the first turn, the next player sees “Pass to” and their name. Only “I’m ready!” starts the countdown. The prompt stays hidden until play. Rotate during play to check that the keys remain usable. Run `node scripts/pass-and-play-review.mjs` after a build to reproduce both handoffs, note names and solfège in all three environments. Screenshots go to `dist/validation/pass-and-play-chromium/`. Use `TUNO_BROWSER=firefox` for the Firefox set.

## Review before extending

1. Play a sustained in-tune note. Uno wakes, wags, sits upright with both paws raised, opens his mouth to catch and settles happy. Check torso continuity, planted haunches and a single reward per sustained note. Silence while listening leaves him awake. Stopping the mic returns him to sleep.
2. Drag the tempo number or adjacent strip in both directions. His muzzle turns toward the number, eyes follow and the neck stays over the collar. Tap the head for tempo. Look for a small forward dip, soft eyelids and an averted glance. Double-tap the body through vertical wag, side wag and green edges. The vertical tail lands down on each beat and rises halfway. Side wags alternate across beats even through odd meters. Check subdivisions, accents, stop/restart and reduced motion.
3. Switch appearance during playback. Check the launcher, Arcade, all three tools, tuNotes and Uno234 for overflow, contrast and legible controls. Use the [viewport profiles](../../scripts/viewport-profiles.mjs). Stop the dev server before running these checks sequentially with Playwright Chromium installed.

```sh
npm run check
node scripts/theme-browser-check.mjs
node scripts/animation-browser-check.mjs
node scripts/viewport-browser-check.mjs
```

Inspect screenshots in `dist/validation/`. The animation test injects synthetic microphone input and checks hosted and cached pages. Record device testing separately. Follow the [release process](../releasing.md) before production.

For tuNotes, compare [Sunny Yard](http://127.0.0.1:5173/notes/?theme=sunny), [Under the Shed](http://127.0.0.1:5173/notes/?theme=under) and [Christmas Blanket](http://127.0.0.1:5173/notes/?theme=wonderland). Check Choose Notes, the preview catch, a Challenge streak and both multiplayer lanes. Run the [range picker](../../scripts/notes-range-picker-browser-check.mjs), [adaptive preview](../../scripts/notes-adaptive-browser-check.mjs), [viewport](../../scripts/notes-viewport-browser-check.mjs) and [results](../../scripts/notes-results-browser-check.mjs) checks with Node.

For Uno234, compare [Sunny Yard](http://127.0.0.1:5173/rhythm/?theme=sunny), [Under the Shed](http://127.0.0.1:5173/rhythm/?theme=under) and [Christmas Blanket](http://127.0.0.1:5173/rhythm/?theme=wonderland). Check Counts, Perform and Feedback on one exercise, then try the rhythm picker and [Rhythm Craft](http://127.0.0.1:5173/rhythm/?game=rhythm-craft). Run the [workspace](../../scripts/responsive-workspace-browser-check.mjs), [preset picker](../../scripts/rhythm-preset-picker-browser-check.mjs), [performance](../../scripts/performance-follow-browser-check.mjs) and [Rhythm Craft](../../scripts/rhythm-craft-browser-check.mjs) checks with Node.

## Continue from here

The integrated pass covers the launcher, tUno, tuNotes and Uno234. The Arcade badge performances, double outlines and short game descriptions are approved. Keep the title and description centered together beside each badge on phones and wide screens. Compare [Sunny Yard](http://127.0.0.1:5173/arcade/?theme=sunny), [Under the Shed](http://127.0.0.1:5173/arcade/?theme=under) and [Christmas Blanket](http://127.0.0.1:5173/arcade/?theme=wonderland). Check the double rims, gaze and silhouettes at actual phone and Chromebook sizes, then check the shared art in game setup, the Rhythm Craft workspace and the Hot Dog projector. Uno Says scores sequence length. Hot Dog allows four beats per turn.

Review the continuous landscapes and card spacing before considering any further card decoration. Keep any proposed Arcade hero poses separate for review before replacing the current art. Preserve the landing poses. Inventory each interaction before replacing an illustration. Keep shared game behavior and class flows intact. Check everyday use with a real instrument and touch input when available.

Keep the design Workshop separate from student builds. For character review, see [companion motion](companion-motion.md) and [Steph and Carl](squirrels.md). Avoid importing Workshop routes, other Workshop tooling or private review files into the student build. For a new thread, start with this document and the current branch diff against `origin/dev`. Review the running screens before proposing another art pass.

## Selectable practice buddies

In the official edition, open **Appearance → Choose your practice buddy**. Each named portrait is a button. Tab or use the left and right arrows, then press Enter or Space. The check mark and pressed state identify the choice. Selecting closes the dialog and returns focus. The two arrows beside a tuNotes companion open the same picker at the current buddy. The metronome head remains a tempo input. Either squirrel’s head works. Steph and Carl are a single saved choice, **Squirrels**.

| Surface | Coverage | Character behavior |
| --- | --- | --- |
| Appearance | Complete | Uno by default. Sunny Yard, Under the Shed and Christmas Blanket use Storybook. Classic uses grounded portraits including the seated Ollie rig. |
| tuNotes | Complete in existing companion slots | Setup, preview, practice, Challenge, Pass and Play handoff and lanes, score treats and results. Short screens reserve space beside the title. Input layouts with no companion keep the controls first. |
| Tune | Complete in existing slots | Pitch, anticipation, catch and rest use the chosen buddy. The pair shares an acorn and a single needle tip on Trail. |
| Tone | Partial layout | A buddy portrait where space permits, with the selected name in the listening display. |
| UnoMet | Complete | Beat-driven tail, downward beat, side changes, edge mode, head taps, tempo tracking and body gestures. |
| Uno234 | Complete in existing drummer slots | The Perform drummer keeps alternating strokes, drum contact and the existing feedback timing. Treat text follows the selection. |
| Rhythm Craft | Foreman | Steph holds the selected tool. Both wear hard hats. The rest of the crew keeps its existing roles. |
| Show & Tail | Yard, widgets and celebrations | The pair shares a draggable spot and performs in both toast levels. A widget selection stays local to its tool. |
| Home | Personal | The four activity cards, Teacher Resources, both Show & Tail links and four printable badges follow the practice buddy. The hero keeps its cast, and the tutorials keep their squirrel. Navigation elsewhere uses the original icons. |
| Arcade and branding | Fixed roles | Uno Says, Hot Dog, Yard Guard recruitment and results, logos, hero scenes and environmental cameos keep their cast. No new mascot in games or class views without a companion slot. |

See [Uno’s drawing, role map and validation](uno.md) for his figure and the specialized exceptions.

Use the existing anticipation cue for Uno's sit-pretty, Percy's paw, Trooper's [small hop](trooper.md), Daisy's listening tilt, Ollie’s grounded [attention sequence](ollie.md) and the squirrels’ expectant pose. Do not interpolate between illustration families. Supply local pivots and contact anchors to the existing motion controller. Coordinate transitions and interruption work with #153 and #170.

Use the [verification daemon](../verification-daemon.md) to cover `scripts/buddy-browser-check.mjs` on the maintainer’s machines. Inspect the picker captures under `dist/validation/buddies-*`. Check that the fifth note and the four correct answers remain in place when changing buddy and appearance. Run the drummer and notes viewport checks, then the [class rehearsal](../../classroom/README.md) for student isolation.

## Active music practice

Keep the chosen buddy and illustrated surroundings visible around the reading area. Pose and feedback changes must leave the student’s resting hand still. See [Music Stand](../architecture/fingering.md).
