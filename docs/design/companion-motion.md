# Companion motion in practice

[What every buddy can do](buddy-contract.md) lists the stock acts, each buddy's specials and how to add one.

## From answer to reaction

[NotesProgress](../../src/apps/tunotes/engine/progress.ts) owns earned milestones, streaks and the next treat. The rules are in [Treats](../architecture/notes-practice.md#treats). The default ten-correct benchmark gives a look at two, a wag at four, a nod at six and raised paws at eight. Streaks of five, ten and twenty can also request a nod. The first treat leads to happy. Later treats can start directly from happy. A miss keeps the earned posture and the staff supplies the correction. There is no disappointed pose.

Practice, Challenge and each multiplayer lane keep one [notes companion](../../src/apps/tunotes/ui/notes-uno.ts) for the active exercise. Moving between setup and play reuses it. Replacing a lane disposes it. A new answer supersedes the flight even when the underlying milestone is unchanged. The old Practice loop suppressed later poses until a deadline, while multiplayer could hold catch until the next event. Both now use a single cancellable 450 ms recovery per dog. Pause, another pose and disposal clear it. A treat takes precedence over a simultaneous streak nod. The staff, announcements, scoring and input use their own clocks.

The seated SVG stays visible at rest. In the tuner and in Yard Guard almost everyone is one live drawing. Only Storybook Ollie still swaps to a resting image in the tuner. Uno Says and Hot Dog share the seated transitions and coalesce overlapping nods. Yard Guard owns its bark transform and measures the live muzzle. Its recruits and the Uno234 drummer have separate motion systems. Keep wrist contact in the drummer's attack handler.

## Drawing and timing

This section covers Storybook Ollie's older adapter and the timing everyone shares. Storybook Uno, Trooper, Percy, Daisy and [Squirrels](squirrels.md) follow the same pose, reward and interruption rules through their own figures, and so do all six [Classic buddies](classic.md) ([Uno](uno.md#the-storybook-figure), [Trooper](trooper.md), [Percy](percy.md), [Daisy](daisy.md)).

The existing `pose(value, instant = false)` accepts an optional third [NoteReward](../../src/shared/ui/uno-pose.ts) argument for catch. Its duration is visual time in milliseconds. A marker identifies the score element. With no marker the note preview supplies its own toy and raises the paws before measuring the muzzle. With no reward argument the tuner follows its detector and longer catch. Instant poses remain useful for serialized result portraits. The community renderer can display its static star.

[Expectant motion](../../src/official/shared/ui/expectant-motion.ts) cancels the previous frame and starts from the last drawn lift, head angle, jaw, gaze and smile. Repeat posture requests leave the frame running. The score bone travels inside the head group, reaches the open mouth at 74% of 450 ms, then stays there through jaw closure. The next pose settles from that position. No completion schedules audio or advances a question. A motion preference change cancels the frame and any nod and draws the current endpoint. The reward still appears and expires. Normal greetings have finite wags.

- Storybook interpolates matching path commands through bent elbows. Keep the haunches fixed, rotate about the neck at (729,634) and move the collar with the shoulders. Keep the gesture inside the head.
- A live appearance change selects the other drawing and redraws the same movement phase. During a score flight the renderer measures the bone before changing viewBoxes and converts that screen point into the new local space. Only the remaining arc changes. Screen geometry is read at launch and on a switch, never on every frame. A new companion should adapt local pivots and endpoints here, leaving activities independent of anatomy.

[UnoMet](../../src/official/ui/beat-dog.ts) takes beat index, fraction and accent from the audio controller. Vertical motion lands down each beat and side motion alternates using beat identity. The drag turn is separate from the tap dip. The tap moves a wrapper around the snout and uses a separate transform on the eyes, leaving CSS translation available to a simultaneous drag. Repeated taps sample the current pose on contact. A preference change defaults to edge cues unless the student chose a visualization explicitly.

## Storybook Percy

In the tuner, tuNotes and Show & Tail Percy is now [his own figure](percy.md). The seated master and the notes below still apply to Tone, the picker, UnoMet and Uno234.

[Percy's seated master](../../src/official/assets/character/percy-expectant.svg) is shared by Tone, the picker, UnoMet and the cropped drummer. Edit this SVG directly. The older Welcome drawing still supplies Rhythm Craft's construction costume. Keep that game's head and equipment IDs intact. Classic and Yard Guard retain their own art.

- The torso faces left with the far foreleg on screen left. Only the head is reflected about x = 198. The [pose adapter](../../src/official/shared/ui/percy-pose.ts) puts the upper muzzle in front of the shared treat and the jaw behind it. Both rotate with the existing head and gesture. The mouth at (320,184) in head coordinates maps to (649,585) before that gesture. Keep the treat outside the reflection. When fitting a new buddy, preserve its foot line while adjusting the viewBox around that anchor.
- The [far foreleg](../../src/official/shared/ui/percy-paw.ts) follows the shared eased lift in both directions. The chest edge rolls forward and the highlight shifts toward the supporting side before toe clearance. The shoulder moves from (110,382) to (101,370), with the elbow behind the chest. Project the elbow-to-wrist segment in depth early, then rotate the full-size paw around the wrist. On descent this restores contact before unloading. Keep the supporting leg outside that transform. A visible instance has an independent breath and blink cycle. Hold the idle head phase through contact so a preview toy can use its single muzzle measurement. Cancel the observer and visual frame when removing the drawing.
- [Tail geometry](../../src/official/shared/ui/percy-tail.ts) starts behind the hip at (351,697). The 32 equal links turn in depth. A shorter projection on screen is expected. The cross sections, taper and length in model space stay fixed. Pass the continuous beat index plus fraction, including in odd meters. Blend the angles before constructing the outline. Never apply the beat to the pelvis or either foot.
- Future revisions can keep the shared reward, gesture, phase and interruption code. Give each drawing explicit local pivots, a contact point and a private instance of every paint server and clip. Reuse an elbow or tail model only when the anatomy matches. Check both mounted practice tools and simultaneous tuNotes lanes.

### Local character Workshop

For the pair, see [Steph and Carl](squirrels.md) for frame inspection, simultaneous gestures, contact timing, the podcast booth and paired portraits.

Start `npm run dev:official`, then run `node studio/characters/build.mjs` in another terminal. Open [Storybook companions](http://127.0.0.1:5173/studio/characters/). Rebuild the panel after edits. The [Workshop entry](../../studio/characters/panel.js) bundles the practice renderer with an isolated clock and fixed buddy choice. No preferences are saved. Normal builds recreate the output directory and omit the panel. Keep this tooling separate from production entry points.

Compare the resting foot line at inspection size and at the measured square artwork sizes. **Planted reference** draws a stationary copy of the resting paw and haunch contours. Try **Wag** in both directions, change tempo, then interrupt **Anticipation** with **Catch**. Press **Catch** again during the flight or use **Repeat catch**. Check single frames at contact and switch to reduced motion. The panel extends the wag for inspection. Use UnoMet to check scheduled beats, accents, taps, drags and edge feedback with audio.

Pause during the lift and switch between **A · Previous** and **B · Refined**. Both use the current lift. **Joint overlay** plots the render coordinates, the recent paw path and the fixed resting contact. The shoulder and elbow are inferred points behind the coat. The [Workshop build](../../studio/characters/build.mjs) substitutes a review adapter only here. Run `node studio/characters/check.mjs` after building the panel to check both browsers at 5 ms intervals.

**Attention** and **Signature Play** are independent Percy scenes. The delivery lasts 4.6 seconds. The approved wrestling loop lasts five seconds at 36 frames per second on its wide stage. Select either scene explicitly. No practice event starts them and there is no seated-to-inverted transition. The wrestling loop is also Percy’s [Super celebration](../architecture/board.md#celebration-integration) in Show & Tail, where the teacher starts it. The Workshop and the board share one [source](../../src/official/shared/ui/percy-wrestle.js).

## Review

After an official build, run `node scripts/notes-motion-browser-check.mjs` and `node scripts/animation-browser-check.mjs`. Repeat with `TUNO_BROWSER=firefox`. The notes test projects the center of the visible bone into each open mouth path and checks its fill in both families. It switches both ways from another tab during a flight, answers before contact, switches back during recovery and verifies the same mounted dog, mouth contact, pause, resume and reduced motion. The audio check exercises hosted and cached pages with a synthetic pitch.

Review close-ups at normal speed, then step through the jaw and wrist movements. Compare the same interactions with Sunny Yard and Classic. On short layouts that hide the companion, check that the staff and answers still work. The drawing itself changes immediately on an explicit appearance switch. A flight samples the launch marker once, so resizing mid-flight can change its path on screen. Preview uses a separately positioned toy. Physical Chromebook rendering, speakers, microphones and classroom pace still need hands-on review.
