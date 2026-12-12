# Yard themes and Uno

Use this handoff for the December 2026 visual refresh. It supersedes the early Figma motion and palette notes for the launcher and tUno. The repository contains the artwork and animation source needed to continue. No design subscription or previous chat is needed.

## See it locally

Use the Node version in [`.nvmrc`](../../.nvmrc), run `npm ci` and `npm run dev`, then open the following routes. The development server serves the client. For Class Mode follow the [local Wrangler guide](../../classroom/README.md).

| Scene | Launcher | Tuner | Tone | Metronome |
| --- | --- | --- | --- | --- |
| Sunny Yard | [Home](http://127.0.0.1:5173/?theme=sunny) | [Tune](http://127.0.0.1:5173/tune/?theme=sunny) | [Tone](http://127.0.0.1:5173/tone/?theme=sunny) | [UnoMet](http://127.0.0.1:5173/tempo/?theme=sunny) |
| Under the Shed | [Home](http://127.0.0.1:5173/?theme=under) | [Tune](http://127.0.0.1:5173/tune/?theme=under) | [Tone](http://127.0.0.1:5173/tone/?theme=under) | [UnoMet](http://127.0.0.1:5173/tempo/?theme=under) |
| Uno’s Christmas Blanket | [Home](http://127.0.0.1:5173/?theme=wonderland) | [Tune](http://127.0.0.1:5173/tune/?theme=wonderland) | [Tone](http://127.0.0.1:5173/tone/?theme=wonderland) | [UnoMet](http://127.0.0.1:5173/tempo/?theme=wonderland) |

The query selects the initial scene for that page without saving it. Use **Appearance** in the footer to keep a choice across routes and tabs. Remove the query when testing automatic selection. December 1–25 inclusive uses the blanket by local date. Otherwise light uses Sunny Yard and dark uses Under the Shed. The automatic option clears the manual choice. Keep the storage key `tuno.theme.v1` and the `wonderland` ID. Older `default` and `fireside` choices resolve to Sunny Yard and Christmas Blanket respectively. See [registry](../../src/shared/theme/registry.ts), [state](../../src/shared/theme/state.ts) and [theme CSS](../../src/shared/theme/themes.css).

## What makes it feel like Uno

- Uno is a black pit–Lab mix. Preserve the broad brow, folded ears, expressive amber eyes, tapered grey muzzle, small white chest blaze, red collar and small pale spot near the tail tip. Check the [reference photos](uno-reference/) and the [six reusable SVGs](../../src/assets/character/). Keep the same dog across tasks. Let him participate, with paws around the controller or playing the drum.
- Use warm, layered shapes with directional shadows, restrained texture and clear silhouettes. Keep the fur dimensional without posterizing a photo. Avoid glossy fantasy lighting, conspicuous brushwork or exaggerated mascot eyes. Favor broadleaf oak canopies, dappled light and depth. The blue building is the house. The shed is pale.
- Sunny Yard puts Uno in a warm pool of light with Trooper farther back. Under the Shed looks outward from cool dirt past concrete blocks, joists, roots and sparse grass into a bright daytime yard. Preserve the sunlit opening even with dark controls. Christmas Blanket wraps Uno in plaid by a window. Keep text and notation on quiet surfaces.
- Carry the setting around the whole practice surface. The launcher has the scene dogs. Inside practice, leave the background dogs out so the interactive Uno owns the student’s attention. Keep controls reachable on a short Chromebook.

## Where to edit

| Concern | Source and boundaries |
| --- | --- |
| Full-page scenes | [Landscape](../../src/site/landscape.ts) mounts a decorative canvas on the body, observes header and page sizing, and cleans up with the header. [Yard](../../src/site/yard.ts), [shed](../../src/site/under.ts), [ground](../../src/site/ground.ts) and [blanket](../../src/site/blanket.ts) use repeatable geometry. Keep scenery independent of the audio loop. Preserve the pixel budget and pointer transparency. |
| Launcher and Arcade | [Launcher](../../src/site/main.ts) uses [four illustrated cards](../../src/site/scenes.ts) and [launcher CSS](../../src/site/yard.css). Arcade shares the landscape and retains its game-specific art. |
| Practice shell | [App](../../src/ui/app.ts), [practice CSS](../../src/ui/practice-art.css) and [motion styles](../../src/styles.css). Tuner, keyboard and metronome share one mounted store. Changing appearance must leave audio running. |
| Tuner | [Feedback](../../src/practice/feedback.ts) owns evidence, timing and rearming. [Uno](../../src/ui/uno.ts) builds the expectant pose. [Sit pretty](../../src/ui/sit-pretty.ts) and [motion](../../src/ui/tuner-motion.ts) use matching SVG path commands. Preserve path order and element IDs when editing. Start an interrupted transition from the current lift. |
| Metronome | [Audio controller](../../src/audio/controller.ts) supplies beat index, phase and accent from scheduled audio. [Pet tempo](../../src/ui/pet-tempo.ts) owns gestures. [Beat dog](../../src/ui/beat-dog.ts) owns the articulated welcome SVG. Preserve separate head, eyes, muzzle, ears and tail groups. Other games still use the [shared Uno](../../src/shared/ui/uno.ts). |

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

## Continue from here

The first integrated pass covers the launcher and tUno. Shared colors and some artwork also reach the rest of the suite. Suggested next review is the Arcade badges, tuNotes entry and range picker, then Uno234 and in-game feedback. Inventory each interaction before replacing an illustration. Keep shared game behavior and class flows intact. Check everyday use with a real instrument and touch input when available.

Keep the design Workshop on `design/studio` separate from student builds. The feature branch contains the runtime art and code. Avoid importing Workshop routes, tooling or private review files. For a new thread, start with this document and the current branch diff against `origin/dev`. Review the running screens before proposing another art pass.
