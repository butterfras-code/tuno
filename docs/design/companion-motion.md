# Companion motion in practice

## From answer to reaction

[NotesProgress](../../src/apps/tunotes/engine/progress.ts) owns earned milestones, streaks and the next treat. The default ten-correct benchmark gives a look at two, a wag at four, a nod at six and raised paws at eight. Streaks of five, ten and twenty can also request a nod. The first treat leads to happy. Later treats can start directly from happy. A miss keeps the earned posture and the staff supplies the correction. There is no disappointed pose.

Practice, Challenge and each multiplayer lane keep one [notes companion](../../src/apps/tunotes/ui/notes-uno.ts) for the active exercise. Moving between setup and play reuses it. Replacing a lane disposes it. A new answer supersedes the flight even when the underlying milestone is unchanged. The old Practice loop suppressed later poses until a deadline, while multiplayer could hold catch until the next event. Both now use a single cancellable 450 ms recovery per dog. Pause, another pose and disposal clear it. A treat takes precedence over a simultaneous streak nod. The staff, announcements, scoring and input use their own clocks.

The seated SVG stays visible at rest. The separate resting image is still available for Yard Guard's stun, and the tuner keeps its sleeping illustration when listening stops. Uno Says and Hot Dog share the seated transitions and coalesce overlapping nods. Yard Guard owns its bark transform and measures the live muzzle. Its recruits and the Uno234 drummer have separate motion systems. Keep wrist contact in the drummer's attack handler.

## Drawing and timing

The existing `pose(value, instant = false)` accepts an optional third [NoteReward](../../src/shared/ui/uno-pose.ts) argument for catch. Its duration is visual time in milliseconds. A marker identifies the score element. With no marker the note preview supplies its own toy and raises the paws before measuring the muzzle. With no reward argument the tuner follows its detector and longer catch. Instant poses remain useful for serialized result portraits. The community renderer can display its static star.

[Expectant motion](../../src/official/shared/ui/expectant-motion.ts) cancels the previous frame and starts from the last drawn lift, head angle, jaw, gaze and smile. Repeat posture requests leave the frame running. The score bone travels inside the head group, reaches the open mouth at 74% of 450 ms, then stays there through jaw closure. The next pose settles from that position. No completion schedules audio or advances a question. A motion preference change cancels the frame and any nod and draws the current endpoint. The reward still appears and expires. Normal greetings have finite wags.

- Storybook interpolates matching path commands through bent elbows. Keep the haunches fixed, rotate about the neck at (729,634) and move the collar with the shoulders. Keep the gesture inside the head.
- [Classic](../../src/official/shared/ui/classic-pose.ts) maps its 320-unit stage into the shared SVG. Its face pivots at (160,145) locally and its jaw at (160,150) maps to (649,577). Classic catches at the pivot itself, while Storybook bites eight units lower. The renderer supplies that same local mouth point to the note preview. Keep pupil highlights together in the gaze groups and reverse horizontal travel in the mirrored right eye. Brow lift, gaze and tongue exposure follow the current pose values so interruptions need no extra timers. The two wrists follow the forearm endpoints. Preserve the separate Classic viewBox and mirrored drawing groups.
- A live appearance change selects the other drawing and redraws the same movement phase. During a score flight the renderer measures the bone before changing viewBoxes and converts that screen point into the new local space. Only the remaining arc changes. Screen geometry is read at launch and on a switch, never on every frame. A new companion should adapt local pivots and endpoints here, leaving activities independent of anatomy.

[UnoMet](../../src/official/ui/beat-dog.ts) takes beat index, fraction and accent from the audio controller. Vertical motion lands down each beat and side motion alternates using beat identity. The drag turn is separate from the tap dip. Repeated taps sample the current pose on contact. A preference change defaults to edge cues unless the student chose a visualization explicitly.

## Review

After an official build, run `node scripts/notes-motion-browser-check.mjs` and `node scripts/animation-browser-check.mjs`. Repeat with `TUNO_BROWSER=firefox`. The notes test switches both ways from another tab during a flight, answers before contact, switches back during recovery and verifies the same mounted dog, mouth contact, pause, resume and reduced motion. The audio check exercises hosted and cached pages with a synthetic pitch.

Review close-ups at normal speed, then step through the jaw and wrist movements. Compare the same interactions with Sunny Yard and Classic. On short layouts that hide the companion, check that the staff and answers still work. The drawing itself changes immediately on an explicit appearance switch. A flight samples the launch marker once, so resizing mid-flight can change its path on screen. Preview uses a separately positioned toy. Physical Chromebook rendering, speakers, microphones and classroom pace still need hands-on review.
