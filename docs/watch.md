# Watch

Watch is tUno demonstrating itself. The real apps run, a pointer uses their real controls, and nothing is recorded. It lives at `/watch/`. The [tutorial library](#the-library) at `/learn/` links to its demonstrations one at a time, next to the [lessons](#lessons) that a person does. The first card there is the Grand Tour. Explore and the Showcase are not linked from anywhere yet.

To see it, run `TUNO_DEV_PORT=5183 npm run dev:official` and open <http://127.0.0.1:5183/watch/>. The [inventory](watch-inventory.md) lists every demonstration and the ideas for more.

## Ways to watch

| Address | What happens |
| --- | --- |
| `/watch/` | The **Grand Tour**: the highlights in about four and a half minutes, in a new order each time, introduced by two announcers |
| `/watch/?mode=explore` | Opens on the shelves with everything in them |
| `/watch/?journey=chromatic-tug&variant=d-major` | One demonstration, then the rest from there |
| `/watch/?mode=showcase` | The same highlights left running, for a booth or an open house. Add `&lock=1` to lock the controls. |
| `/watch/?via=learn` | The Grand Tour from the library. Only its way out and its announcers differ: it exits to the library and follows the cutscenes switch. |
| `/watch/?mode=library&journey=…` | One demonstration, chosen in the library, and then back to the library |
| `/watch/lesson/?lesson=start-practice` | A [lesson](#lessons): the viewer does it |
| `/watch/?mode=howto&journey=…` | The same journeys at a slower pace. It has no button until there are lessons made for it. |

Journey and variant names in links are permanent. An unknown variant opens the journey, an unknown journey opens the mode, and an unknown mode is the Tour. A journey that the Tour leaves out opens in Explore. A Showcase plays it and then goes back to its own.

The strip of pictures leaves before the first action and returns with each new demonstration, with a moving mouse, with a tap or with any key. A tap never leaves Watch. The Controls handle stays below the picture. Tap it, swipe it up or press Enter or Space on it to show the strip. Close it there to leave the strip hidden even when the mouse moves or another demonstration starts. A tap on the picture also brings it back. The whole scene scales down to fit above the handle, preserving the app’s layout. Space pauses. The arrow keys step, or move along the strip when it has the focus. Escape goes home.

**Showcase** looks after itself. If someone pauses it, opens the shelves or leaves a mouse on the controls, it carries on 30 seconds after the last touch. The lock keeps passers-by from pausing or leaving: only **Controls are locked** answers, and it asks before it unlocks. It is a courtesy for a public screen and not security. Browser and system keys always work, so a venue that needs more should use its device's kiosk mode.

### The announcers

Steph and Carl introduce every demonstration that starts: the first one, the next one and any that someone picks. Watch is an episode of their podcast, [*Down with Dogs*](design/squirrels.md#down-with-dogs), about every way the dogs ruin Carl’s naps. From their booth they look back at what just played, then introduce what comes next. **When Watch opens** they have a welcome of four turns at most instead of a look back, once for each visit. It says what the podcast is about, while the banner says that tUno plays itself and that the mouse or a tap brings the controls. When the controls are locked it leaves that out. For the introduction, a plain banner along the bottom gives the title and describes it in the dry, hushed voice of a golf commentator. Its small label says “Up next”, or what the demonstration’s own `label` says: Yard Guard is an “Instant replay”. The squirrels have the jokes and the banner has the facts, so a stranger who reads only the banner knows what they are about to see. Meanwhile the next demonstration loads behind them, so nobody sees it get ready. If it needs longer, they wait at their desk.

They have the screen alone. A moving mouse, a tap or a key brings the controls as always, a pause holds them in the middle of a word, and **Next** goes straight to the demonstration they talk about. One that was picked gets only its introduction, about five seconds, and the controls leave so that they do not cover the banner. **Play this one again**, a turned phone and a return from another tab start the same one again without them, and so does moving on after a failure. A break lasts about ten seconds, the opening fifteen, and at most 1.5 times as fast, because people have to read along. With reduced motion they hold still.

**What they say belongs to the demonstration.** Each one owns its *takes*: the lines before it and the lines after it, written to go together. A break is put together when it happens, from the end of the last demonstration's take and the beginning of the next one's. So a new order, a shuffle or a skipped demonstration needs no new lines. One that was skipped or failed gets no lines after it. Each time a demonstration comes round it has its next take. The cost is that no line may mention a neighbor, and each has to make sense alone. Each take is a scene with a small plot, and either of them may begin it.

The words are in [commentary.json](../src/official/watch/booth/commentary.json), with the `welcome` first. A turn is a line or a look by one of them, with optional `extra` seconds. `steph` and `carl` say how each of them takes it, whoever is speaking: `dry`, `cheer`, `protest`, `skeptical`, `sly`, `hopeful`, `down` (at the yard), `startled` or `asleep`. Without a reaction they speak and listen as usual. Two reactions in a list, such as `["asleep", "startled"]`, change halfway, or at `when`, a share of the turn from 0.1 to 0.9. They move from one pose to the next, quickly for a fright and slowly into sleep. With reduced motion they change at once and hold still. A turn takes as long as its words need to be read, with 170 ms more for each pause inside a line. A `pace` under 1 slows a whole conversation. Carl is against the dogs until he forgets, and Steph sees through him, as [their personalities](design/squirrels.md) have it. The joke is on them and never on someone who is learning (P08). Lines stay under 42 characters and descriptions under 70. [commentary.ts](../src/official/watch/booth/commentary.ts) works out the timing and checks the file.

**To edit it,** run `npm run commentary` and open the address it prints. Every change plays at once in the real booth, in the welcome, after or before any demonstration and at the sizes of a projector, a laptop and a phone. The editor names the lines that do not fit somewhere. **Save** writes that one file in the checkout, for you to review and commit. Until then the browser keeps your changes. Other devices on your Tailscale network can open it too, and anyone on that network can save while it runs. It is a [Workshop tool](../studio/commentary/serve.mjs) and never part of a build.

### Speed

The speed button goes round 0.5×, 1×, 1.5× and 2×, and `&speed=1.5` in the address does the same. The whole demonstration changes: the pointer, the app's timers and animation, and the beat it taps to. Pitch stays. Setup behind the curtain keeps its own pace. With sound on, a new speed starts a demonstration with a beat again, because the app plans its clicks ahead.

### Sound

Watch asks to play sound when it opens. When the controls are unlocked and the browser waits for a press, the speaker says **Enable sound** until a tap, click or key lets the audio start. A demonstration that began without speakers restarts with the same example. **Mute** stays beside Controls and is remembered on this device until **Unmute**. A locked Showcase opens or reloads at full size with sound if the browser allows autoplay and the viewer hasn’t muted it. If autoplay is blocked, it stays quiet until unlocked. Locking a running show preserves its sound setting. Watch never has a microphone: the page's [permission header](../src/site/_headers) and the frame both refuse it, and the tuner listens to a [simulated player](#someone-plays-for-the-tuner). There is no background music.

Steph and Carl talk along with their lines, only while sound is on. The browser makes the sound, with nothing recorded: Steph is a small soprano saxophone and Carl is a muted trombone, and both nearly say the words, because a mouth shapes the tone with each word's own vowels. The words themselves are only in the bubble. Justin chose the sound by ear, so ask before changing how it sounds.

[speech.ts](../src/official/watch/booth/speech.ts) works out the syllables from the text alone, so a new line needs no settings. A word in capitals takes the emphasis and what follows it drops. Without one, the last word that means something takes it. A yes-or-no question goes up at the end, and a question with what, why or how comes down. “!” makes the melody wider, “…” trails off, a comma lifts and a period drops. A line all in lowercase is flat and quiet. “(whistles, very sharp)” is a whistle. The reactions change only the picture. Pitch and pace vary a little each time.

The mouths follow the same syllables, with or without sound: open on each one, wider on a strong one and shut in a pause. With reduced motion they hold still. [voices.ts](../src/official/watch/booth/voices.ts) plays a whole line at once, so a computer that is busy loading the next demonstration does not make them stutter. A pause, a skip or turning the sound off silences them within a tenth of a second. Afterward, and after a change of speed, they go on with the next syllable. A new speed changes the pace and not the pitch. Both have a fixed level, measured over every line so that they sound about equally loud and stay under a note in the apps.

### Your turn

**Your turn** opens the app with what was just shown. These are ordinary [activity links](activity-sharing-format.md), made once by the [build](../src/watch/turns.ts), so they last for that visit and leave a saved setup alone. They never carry an answer, a score or anything from the demonstration. Chromatic Tug, the games, the tuner and Show & Tail open plainly: an activity link holds a finished range and skips the rope, a game starts where everyone starts it, and a board belongs to its teacher.

**Count, then play** shows Counting options → 1 +, then the first rhythm level. Counts include rests and held beats. The performance follows the same attacks, leaving rests and held beats alone. **Your turn** keeps that style and level with a fresh rhythm.

## The library

**Down With Dogs** at `/learn/` is one page with two ways in: the last card of Play Time, and Teacher Resources on Home and at `/resources/`. `from=arcade`, `from=resources` or nothing (Home) in the address says where someone came from. It travels along through a lesson or a demonstration, so **Back to …** always leads to the same place, and the card they came from has the focus again. Any other value leads Home. [library.ts](../src/watch/library.ts) owns these addresses.

**The first row** splits between the Grand Tour and a rotating **Try it** lesson card that advances through available lessons across visits (`tuno:learn-lead`). Every available lesson also appears below under **Try it yourself**. **Watch how it goes** has exactly what the Tour plays: the page asks `playlist('library')`, which is the Tour's `rotation`, and takes the titles, `about` lines and pictures from the catalog. A demonstration added to the rotation appears here by itself. Each card says **You do this one** or **Watch**.

**Back goes to where someone came from.** An app that a lesson, a demonstration or the Tour opened, with **Keep practicing** or **Your turn**, has a Back in its header that leads to that card in the library. A game opened that way goes back there and not to Play Time, and it still asks before a round is lost. The app recognizes this from the page that opened it (`document.referrer`), so nothing is added to its address, and going on inside tUno ends it. All of these Backs return to the page that is already in the tab's history ([go-back.ts](../src/shared/ui/go-back.ts)). A second copy would make the browser's own Back open the lesson again.

A demonstration in the library has no welcome and plays once, with its results. Then the library comes back. Its strip, Next and Previous still reach the other demonstrations. The rest of the player is the same.

**Squirrel cutscenes** turns the announcers off for lessons and demonstrations. It is kept on the device as `tuno:squirrel-cutscenes` and in the links as `cutscenes=off`, and the address decides. It has nothing to do with reduced motion, which holds the squirrels still and lets them speak. The Tour follows it when it was opened from the library. Any other Tour and the Showcase ignore it. Community has no squirrels, so its **Lessons** page has no switch.

## Lessons

In a journey a script presses and a person watches. In a lesson a person presses, and the page only looks. They share the [frame](../src/watch/frame/frame.ts), the areas, the announcers and the build. A lesson is never in the catalog, so nothing that plays unattended can reach it.

```text
lessons/catalog.ts   what exists: id, title, card line
lessons/guides.ts    looks at the app and says where the learner is
lessons/lesson.ts    the page: the squirrels, the app and the lower third below it
frame/lesson.ts      runs the guide inside the frame and draws the ring
```

- **A guide finds the place and does not count steps.** After every change in the app, `find()` reads the screen and answers with a place, `away` or `done`. So any order works, a detour costs nothing, and there is no script that can get out of step. It never presses anything for the learner.
- **Nothing runs out.** There is no patience and no hint that gives the answer away (P01, P02). Only loading has a limit, 20 seconds, and then the page offers **Try again** and the app itself.
- **Another tab, a dialog, a pause or the results are `away`**: “Look around if you like. The lesson waits here.” **Back to the lesson** returns to the place, and so does finding the way back alone.
- **The lower third is beside the app and not over it.** The frame ends where the prompt begins, so it cannot cover the sentence, Start or an answer at any size. The prompt is a status for screen readers, and it is enough without the squirrels.
- **The bottom bar and Controls menu match Watch.** Every lesson keeps the **Controls** handle and **Mute** / **Unmute** / **Enable sound** button along the bottom edge, during both the announcers' intro and the lesson itself. Sound asks to start on open and shares `tuno.watch.muted` with `/watch/`, covering both Steph and Carl's voices and the audio inside the lesson frame (app clicks, note sounds and the simulated player) without allowing a microphone. Opening **Controls** (tap, click, swipe up, Enter or Space) slides up a menu over the page with Previous, Replay, Next, **Open …**, **Back to …**, and a horizontal strip of **Try it yourself** lessons and **Watch how it goes** demonstrations; while open during an intro or outro it pauses the announcers, and Escape or clicking outside closes it.
- **The controls are the app's own**, with real focus, keyboard and touch. [isolate.ts](../src/watch/frame/isolate.ts) has two parts. `seal` protects the person's tUno and applies to both: memory instead of storage, no databases, network, workers or microphone. `isolate` also takes focus and pointer capture away, and only journeys use it. Links in a lesson go nowhere, and the app's header and footer are left out.
- **The app knows very little about it.** [shared/lesson.ts](../src/shared/lesson.ts) is the whole contract: Practice leaves Mic out of its answers, hands over the setup for **Keep practicing**, and can go back to its sentence. The frame's parameter is `learn`, because `lesson` in an app's address belongs to class preparation.
- **Keep practicing** opens an ordinary [activity link](activity-sharing-format.md) with `sentence=` and the way of answering added. Like every such link it is a setup for that visit. It has no answer or score in it and leaves a saved setup alone.

### Start tuNotes practice

1. “Change the sentence to match how you want to practice.” Changing the menu beside the verb, changing the way to answer, or **Next** goes on. Another verb alone does not, because it brings another menu. Start works from the beginning.
2. “Ready? Press Start Practice.”
3. “Name this note.”, “Name this note’s syllable.” or “Play this note.”, as the way of answering has it. On a touch screen with valves, a slide or strings the app asks for the hand first, and the prompt says so.

The first right answer finishes it. After a wrong one the app says what it always says and goes on (P04), and the lesson waits.

The lesson needs Chromatic Tug's sentence. In a build with [that switch](architecture/chromatic-tug.md) closed, the library leaves it out.

### Tune one note

1. “Start the tuner. No microphone is on.” The frame opens on Trail view in memory without changing saved preferences.
2. “Bring the note in tune.” A [simulated player](#someone-plays-for-the-tuner) holds concert B♭4 out of tune (+36 cents) with no microphone, and the lower third adds a simple pitch control labeled “Practice player · No microphone is on”. The prompt stays neutral so the learner reads the tuner to decide which way to move (P01, P03).
3. “Hold it steady.” Once the learner moves into tune, holding the note fills the treat bar and finishes the lesson.

**Keep practicing** opens the real tuner at `/tune/`.

### Set your beat

1. “Start the beat.” Opens the metronome in memory at 96 BPM without changing saved preferences.
2. “Change the speed.” Any new speed counts (buttons, typing, dragging, tapping, or changing it before pressing Start).
3. “Hear or see the new speed.” Runs the metronome inside the sealed frame with an in-process Web Audio beat scheduler ([metronome.ts](../src/audio/metronome.ts)), so the frame never fetches `metronome-worklet.js` or weakens its sandbox. Plays ~4 beats (~3 seconds) at the new speed before finishing, and remains visible with sound off (tail/indicator and reduced-motion green edges).

**Keep practicing** opens `/tempo/?activity=...` at the chosen speed as a temporary setup link, leaving saved preferences alone.

### Add a lesson

Describe it in [lessons/catalog.ts](../src/watch/lessons/catalog.ts) with its `steps`, write its guide, and give it a picture with `npm run watch:thumbnails -- my-lesson`. Justin directs what the squirrels say. The words are in [lessons.json](../src/official/watch/booth/lessons.json), which holds the two-line *Down with Dogs* intros for all three lessons (`before`) and supports optional `after` (outro) takes; the commentary editor does not open it yet. A lesson without an entry there begins and finishes at once.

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

### What plays, and in what order

`experience` says what kind of thing happens in a journey, and `energy` how much. `rotation` in the catalog lists what the Tour and the Showcase play. [program.ts](../src/watch/program.ts) shuffles it for every visit and again for every round, and never puts two of the same kind next to each other. A demonstration that a link asks for goes first. The browser checks hold the shuffle still, except the one that is about it. Reading a note on a staff is the heart of tuNotes and four demonstrations of it in a row is a drill, so most of those wait in Explore.

### Beginning in the middle

A game is worth watching once it is under way. `underWay: true` allows a script to call `stage.rush(20)` before the curtain rises. The app's clock then runs twenty times faster, and the script **really plays** its way to a good moment. No score, board or answer is ever put in place, so an app that changes its rules cannot leave a false picture here. The clock stops at `stage.open()` and waits there until the demonstration begins.

Hurry only while waiting, and go back to `rush(1)` before each action. Otherwise a slow computer answers late and loses the game before anyone sees it.

### Someone plays for the tuner

`musician: true` gives the frame a [simulated player](../src/watch/frame/musician.ts). It makes a tone, and the app's own pitch detection has to find it, with the same code that listens to a trumpet. No permission is asked for, and no device exists in the frame. A caption says so, because the app's microphone button lights up. With sound on, the viewer hears the tone too. The Trail starts with a sine tone at the pitch and level where Carl leaves his whistle.

### Editions

The player, the stages and the activity journeys are shared. Demonstrations that tell a story with the characters are [official](../src/official/watch/stories.ts), and so are the pictures. Steph and Carl are official as well. Community has none of them: its strip shows plain tiles and comes back between demonstrations to mark the next one, and its [empty list](../src/shared/brand/community/stories.ts) is where an educator can add stories of their own.

### Decisions and their costs

- **The real app in a frame, not a video.** It cannot go out of date and looks right at every size. It costs a few hundred kilobytes for each frame, and a changed button name stops a journey. The check exists to notice that first.
- **The app has the whole screen, and the controls lie over it.** Nothing in the app moves when they come and go. While they are up, they cover the bottom of the app, so they leave before the first action.
- **Chance is seeded for each variant**, and starts again from the seed at every press. The same questions come up everywhere, whatever an idle character draws from chance in between.
- **Time inside the frame belongs to the player.** It can run faster, slower or not at all: timers, animation and the audio clock. Tapping a rhythm goes on exactly where it stopped. After switching tabs, the demonstration starts again, because browsers slow or discard hidden pages.
- **The next frame loads behind the results and the announcers.** They cost about nine seconds for each demonstration and hide up to five seconds of loading. Two frames exist for a moment and never more. Replaced frames are removed and ignored.
- **Failures move on.** A journey that fails gives way to the next and leaves its name, variant and last steps in the console. When a whole round fails, the page offers the apps and **Try again**. The Showcase also tries again every minute.
- **Show & Tail is the whole board, unsaved.** Its warning that nothing can be saved is removed in the frame, where saving nothing is the point. Sealed frames run the metronome with an in-process Web Audio beat scheduler rather than fetching `metronome-worklet.js`, keeping network and worklet restrictions intact.
- **Yard Guard and the board's timer keep real time**, in checks as well. How many notes fit depends on the computer, so the check compares what happened and not which buttons were pressed.

### What a frame may not do

A demonstration must not touch the person's own tUno, in this tab or another. Its frame has an opaque origin and no scripts from elsewhere. Before the app loads, the [isolation](../src/watch/frame/isolate.ts) replaces storage with memory and removes databases, locks, network connections, workers and the microphone, and the page's policy refuses connections as well. A direct visit to a frame's address does nothing. The app's bundles inside Watch are separate files, stay out of the offline caches and cost an ordinary visit nothing.

The differences on screen are the lines about offline use and unsaved boards, which are left out. The Watch check compares positions and styles with the ordinary app and accepts no others, apart from the fingertips on the trumpet valves.

## Add a journey

1. **Describe it** in the [catalog](../src/watch/catalog.ts): an id that can stay forever, a short title, one line for the shelves, a variant with a seed, the milestones, the milestone to picture, the sizes that matter, and its `experience` and `energy`. Add it to `rotation` if it belongs in the Tour. A story with the characters goes in the [official stories](../src/official/watch/stories.ts) instead. Give a caption only where the picture is not enough.
2. **Write the script** in [`src/watch/journeys/`](../src/watch/journeys/) and add it to the [index](../src/watch/journeys/index.ts). Press by accessible name. After each action, wait for the app to show the result, and only then `reach` a milestone. Do not measure pixels that depend on the screen. Everything before `stage.open()` happens behind the curtain. `linger` is time for a person and is skipped in checks; `pass` is time that the app itself needs.
3. **Say what must be true** at its milestones in the [browser check](../scripts/journeys-browser-check.mjs). Look at the page there. Do not trust the script.
4. **Give the announcers something to say** with `npm run commentary`: a take before and after it, and usually a second one if it is in the Tour. A test limits the length, and the Watch check tries every line at every size.
5. **Give it a turn** in [turns.ts](../src/watch/turns.ts), and a place in the [Watch check](../scripts/watch-browser-check.mjs).
6. **Take its picture**, and look at the result before committing it:

   ```sh
   npm run build:official && npm run watch:thumbnails -- my-journey
   npm run watch:inventory && npm run build:official
   ```

   The file goes to the [official folder](../src/official/watch/thumbnails/). Nothing takes pictures by itself, so take them again when an app's look changes.
7. **Check it** in both browsers:

   ```sh
   JOURNEYS=my-journey node scripts/journeys-browser-check.mjs
   WATCH=my-journey node scripts/watch-browser-check.mjs
   TUNO_BROWSER=firefox node scripts/journeys-browser-check.mjs
   ```

A character moment is a journey with `interstitial: true`. It has the screen to itself, so the controls stay away. Use the app's own drawing and choreography.

A new app also needs an entry in `areas` and a frame in the [build](../scripts/build.mjs).

## Checks

`lessons-browser-check.mjs` covers the library and the lessons, each section in a minute or less: `LESSONS=keyboard,wandering node scripts/lessons-browser-check.mjs` runs some of them. `journeys-browser-check.mjs` performs every variant in the ordinary apps. `watch-browser-check.mjs` covers the player: each journey from start to handover, the welcome, the announcers, the strip, links, Your turn, the Showcase and its lock, leaving and returning, failure, sound, twelve screen sizes and the comparison with the ordinary app. Each takes about a minute and a half. A community build gets the same checks for the journeys it has. With Wrangler stopped, `node classroom/rehearse.mjs watch` shows that a student in another tab keeps their seat while Watch plays.

A journey that stops early never passes. The check also renames a button on purpose and expects to be told.

The pretend student misses the fourth note on purpose, and the round goes on (P04). The trumpet begins with three simulated fingertips on the app’s own hand screen, which finds them and puts the valves there. It lifts for Open and never presses it (B03).

### Library covers

In Official, `/learn/` prefers `<id>.cover.webp` and falls back to the ordinary still. The Watch filmstrip always uses `<id>.webp`. Community keeps its plain tiles.

Treat a real control, game piece or piece of notation as a prop when it tells the story. Keep its meaning intact. Aim the character’s gaze or gesture at it, and choose a reaction that fits this particular moment. Leave the title and explanation in HTML. Following [YouTube’s thumbnail tips](https://support.google.com/youtube/answer/12340300), keep one clear action, use off-center framing where it helps and check that it still reads at phone size.

To make a cover, add the journey or lesson ID to `covers` in [watch-covers.mjs](../scripts/watch-covers.mjs). Layers paint back to front. Give each image its center, width, optional rotation in degrees and optional horizontal flip. For example, `layer(carl('skeptical'), 274, 148, 516, -12)` tilts Carl toward the dog. A `crop` also takes the source ID and a rectangle in the 400 × 250 journey still, in left, top, width, height order.

Run `npm run watch:covers` after editing the layers or refreshing the source stills. It uses local Chromium and writes only the covers. Restart the Official preview to pick up new files. Check the middle 400 × 250 (400 × 200 for the lead pair) and the narrower phone crop before committing the WebPs.
