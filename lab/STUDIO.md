# Playable visual study • Phase 3

The studio now opens with [Phase 4 Team Survival](SURVIVAL.md). Select Team Relay or Hybrid for the original Phase 3 study.

Use Node 24.22.1 at the repository root. Run `npm ci` followed by `node lab/serve.mjs`, then open [Design studio](http://127.0.0.1:4178/studio). This is a local design rehearsal for [#147](https://github.com/butterfras-code/tuno/issues/147). No account, room, Wrangler or production changes. The [earlier studies](README.md) remain at the lab root.

## A first rehearsal

1. Try **A · Backyard Championship** and **Team Relay**. The default is one tuba player with 49 synthetic musicians. Tap a team. Percy can be your team mascot while Daisy remains your buddy. **My seat** changes the range, practice controls, buddy, class, seed or chair and starts a new setup. Use **Join a new round** to apply.
2. Select **Projector → Open view ↗**. Move the window onto a second screen. Repeat for **Teacher**, then select **Student** in the studio. Allow local popups and leave the workbench visible. All Student views operate the same chair. Keep your private monitor off the projector. Choose **Fit** for the real viewport or a size to scale down a full layout inside the workbench. Detached views use their own window sizes.
3. **Start** enables the click from a gesture. Practice is optional. Try watching, then practicing through a handoff. Answer the note before the fourth beat ends. Device shortcuts work when the student document has focus. **Skip wait** follows the existing safe jump and stops before the turn. If you never open Student, your unanswered windows still expire. **Pause** before inspecting a design or moving windows. **Click** toggles audio. **Still** adds a motion override. The operating system’s reduce motion preference always applies.
4. Switch directions at the same instant. Test B’s pennants at a distance and C’s center clock during **Hybrid**. **A + C** pairs the yard on devices with the show on the wall. The view controls do not advance the game. A running game keeps time while you use them. Changing format starts a fresh setup.
5. **Scene** starts a disposable scripted specimen. Try Waiting → Practice → Approaching → Up next → Your turn, then Hybrid’s Shield earned, Survive, Doghouse, Recovery earned, Returning, Sidelines and Showdown. Resume a specimen to play from there. Each jump rebuilds the run and replaces the previous one. Win and Loss may search ten further round draws with the same population. The footer identifies the trial. If a scene is impossible or absent, the lab returns to the lobby and says so. Small teams can close recovery immediately. Final minute samples Relay’s last 30 seconds, including the optional double points setting.
6. Use **Restart** for a live, unscripted run from trial zero with the current team draw. **Export** pauses and downloads local JSON. Save before changing setups. A teacher stop declares no winner. **Play again** advances round randomness with the same roster. **Reshuffle** also advances the assignment draw. The separate Formats workflow still supports the original reflection and research reports.

## What to judge

| Study | Recognition cue | Main tradeoff |
| --- | --- | --- |
| A · Backyard Championship | A painted sign beside the personal buddy. Two rows of three team boards in the yard. | Familiar setting and roomy labels. Check contrast against a bright wall. |
| B · Pep Rally | A hanging team pennant, a scoreboard strip and six upright lanes. | Bold scores and team colors. The narrowest space for the next alias. |
| C · Musical Game Show | A four-beat spotlight above the staff, paired score strips and a central clock on the wall. | A clear finish. The central clock takes room from the teams and the stage styling subdues seasonal scenery. |

Start by testing A on student devices with C projected. The warm paper and persistent sign separate “my note” from “our team”. C groups the tempo and clock at one visual anchor, with stable team positions through Showdown. Keep B in the comparison. A band that follows a single lane more readily than a paired scoreboard may prefer the pennants. This is a design recommendation awaiting director review.

From the back row, try calling the beat, leader and next representative in one glance. Can players distinguish practice from competition without reading a paragraph? Do they know when they have earned a return? Ask losing musicians what they remember contributing and whether they would play another round. Only musicians can answer that. No simulated enjoyment measure was added.

## Integration and boundaries

- [Studio host](studio.ts) owns one [Parallel](parallel.ts), one monotonic time mapping and one [Projector](pulse.ts). Same-origin child windows mount display functions via direct references. The host samples elapsed time before submissions and on a 20 ms refresh, and feeds the existing beat grid and click lookahead. A hidden host pauses the round. Audio cancellation precedes jumps, pauses, resets and exit. A gap over 250 ms is logged. Focus changes in Student are recorded as interruptions. Presentation and optional practice visibility are local UI state. Exports preserve the existing input stream and replay schema plus final study settings. Design changes and focus history cannot be reconstructed from game actions alone.
- [Scene adapter](scenes.ts) calls the [Phase 2.5 presets](finalists.ts) and existing action API. Six capacity-balanced teams at 50, 60 BPM, four beats, +5 per shared rotation. Relay keeps everyone for five minutes, one point per correct answer, optional final 30 seconds doubled. Hybrid earns a shield at 15 and 30 Build notes, begins elimination at the first opening at or after two minutes, offers one five-note return while recovery is open and enters Showdown at the first opening at or after four. Local final-three closure and promised turns still apply. Six minutes is the limit. See [winter rules](WINTER.md) for ties and admissions. The illustrated lobby defaults to student preference to make team selection visible. Teacher can switch to automatic random or fluency-balanced assignment. No production gameplay changes.
- [Views](studio-views.ts) share identity, beat numbering, alias order, lead/tie logic, results and theme. The projector reads the authoritative phase and team data. Stars indicate leaders or winners, with a text summary. Build shows correct notes, elimination shows remaining players and shields. The timer counts to the next stage, then the limit. A short arrow bridges a stage boundary until the next opening. The bar under BPM estimates progress from the least advanced live queue, with completed laps counted as full. Admissions can move this estimate. The engine alone decides tempo. Private teacher checks flag a waiting player after 45 seconds or a previously expired turn. These are prompts to look, never diagnoses. Team position stays fixed during play. Final standings use game winners, then displayed values and survival times.
- [Group device](group-student.ts) supplies the existing official buddy animation, practice controls, spelling shortcuts, production staff, fingering layout and feedback. Grip orientation and hand geometry come from the original input implementation. Answer windows and recovery use note names. Private practice can use the chosen input. The team badge comes from [shared portraits](emblems.ts) and the existing Yard Guard squirrel. No asset was redrawn. The theme registry, local Nunito fonts and landscape painter are reused. The [production student](../src/apps/tunotes/ui/class-hot-dog.ts), [projector](../src/apps/tunotes/ui/class-hot-dog-projector.ts) and [teacher suite](../src/shared/classroom/suite.ts) informed the hierarchy. Their network controllers are never instantiated here.
- [Local server](serve.mjs) bundles in memory, binds to loopback, forbids outbound connections and loads the new sheet only in the studio’s stage document. An earlier check caught the buddy grid rule displacing the previous group device on short screens. Separating the stylesheet restored the original layout. No public entry, service worker, downloadable site archive or live classroom is involved.

## Rehearsal evidence

Run these from the root. Browser checks require Playwright Chromium. Keep review materials outside deployed assets.

```sh
node_modules/.bin/tsc -p lab
node --test lab/*.test.ts
node lab/studio-browser.mjs /tmp/study
node lab/studio-board.mjs /tmp/study
node lab/replay.ts /tmp/study/sessions/*.json
node lab/winter-browser.mjs
node lab/competition-browser.mjs
node lab/play-browser.mjs
node lab/browser.mjs
npm run build:community && node lab/exclusion.mjs
npm run check && node lab/exclusion.mjs
```

Check the two-page guide and comparison board alongside the original captures. The board uses the same scripted instant across each row. The transitions folder contains stills from distinct specimens and buddy states, not a continuous recording. Browser evidence uses local synthetic names and automated inputs. It includes shared playback, matching beat indicators, one audio owner, teacher control, verified submissions and replays, scripted recovery, reduced motion, 13 viewport sizes in three directions and tuba grips on three screens. The automatic bounds check covers the active staff and keys, not the legibility of every label. The Fold8 dimensions are provisional.

## Limits and review gates

No physical classroom, speaker, projector, phone or foldable was tested. Check the pulse by ear, 40-foot legibility, accent contrast, hand comfort, pose transitions and comprehension with musicians. The studio keeps timing and participant control in its opener. Popups require permission, visibility and the same browser session. It cannot host real student devices. Theme variation is most visible in A. C keeps its dark theatrical framing. Short or enlarged administrative screens may scroll. The exercise supplies concise English prompts with numbers, shapes and illustrations, without localization or a completed assistive-technology audit. A scripted specimen can include deliberately fast recovery inputs and must never be analyzed as a human run. Exports are disabled for these previews. No direction has been selected for production.
