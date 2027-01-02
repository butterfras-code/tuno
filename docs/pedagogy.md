# tUno Pedagogical Design Canon

**We teach the whole person. Music is our medium.**

Use these principles to judge design choices. The [behavior catalog](#behavior-catalog) records specific decisions and why they matter. Examples illustrate intent without requiring new features.

## Foundations

### P01 — Preserve productive struggle

**Principle** — Remove unnecessary friction. Preserve the difficulty that teaches.

**Why** — Choosing where an accent belongs is part of learning to hear it.

**Avoid** — Placing it for the student after a fixed number of attempts.

### P02 — Make getting started easy

**Principle** — The challenge should begin with the music.

**Why** — Setup consumes attention students could spend practicing. A playful gesture can earn its place by making a concept clearer or inviting another try.

**Avoid** — Requiring students to understand every setting before playing their first note.

### P03 — Foster discovery

**Principle** — Help students figure out what worked and do it again.

**Why** — Trial and error can lead to a breakthrough. Rapid changes may signal frustration or exploration. Start with a small nudge, such as “What sounded different?”

**Avoid** — Revealing the answer because a student tried several things quickly, or assuming one success proves mastery.

### P04 — Make failure recoverable

**Principle** — Allow frustration. Encourage curiosity. Leave a next move.

**Why** — Students build persistence when they can act on honest feedback and try a new idea.

**Avoid** — Scolding, long consolation messages, or a dead end after a miss.

### P05 — Celebrate achievement

**Principle** — Give the breakthrough a moment.

**Why** — A hard-won success deserves recognition. Revisiting the skill later gives students a chance to reproduce it.

**Avoid** — Immediately replacing a celebration with a harder assignment.

### P06 — Design for joy

**Principle** — Joy is a legitimate design objective.

**Why** — A student who wants another turn gets another opportunity to learn.

**Avoid** — Optimizing away delight for a faster click, or making the reward more compelling than the musical activity.

### P07 — Everything speaks

**Principle** — Every detail tells students how it feels to learn here.

**Why** — Wording, sound, movement and illustration can communicate warmth, humor and respect.

**Avoid** — Generic filler, careless error messages and characters whose personalities change to fit the screen.

### P08 — Offer unconditional companionship

**Principle** — Students earn celebrations. They never have to earn affection.

**Why** — A buddy can stay quietly ready after a miss and share the joy of success. Percy rolling over with his pig can make a breakthrough memorable.

**Avoid** — Disappointed buddies, withdrawn affection or a special trick students can trigger only by answering incorrectly.

### P09 — Teach the whole person

**Principle** — Leave room for students to recognize themselves in the music.

**Why** — Trooper has stage fright because musicians do. Uno reassures him because friends do. Students can find their own meaning in that scene.

**Avoid** — Turning a moment of kindness into a required social-skills lesson.

### P10 — Design for musical transfer

**Principle** — Ask what gets easier at the music stand.

**Why** — Music lives in sound. Reading a symbol, choosing a fingering and producing a sound have to come together in real time.

**Avoid** — Treating a high game score as proof that a student can perform the passage.

### P11 — Build bridges between skills

**Principle** — Invite students to connect what they know with what they can do.

**Why** — Trying the same notes by name, by fingering or on an instrument can reveal where the connection breaks down. Moving in either direction can help.

**Avoid** — Forcing a sequence, treating a change of input as a demotion or assuming every instrument supports every method.

### P12 — Diagnose with humility

**Principle** — A mistake is an observation. Its cause is a hypothesis.

**Why** — A student may know the fingering and misunderstand the controls. A microphone may pick up the room instead of the player.

**Avoid** — Telling students they need remedial practice based on input errors alone.

### P13 — Respect individual learning timelines

**Principle** — Difficult things can take different people different amounts of time.

**Why** — A student who keeps coming back to something they find difficult may be showing extraordinary commitment.

**Avoid** — Equating speed with understanding, slower progress with lesser potential, or repetition with failure.

### P14 — Preserve belonging

**Principle** — Every student deserves a meaningful place in the musical experience.

**Why** — Contributing to a group can keep a student coming back while a skill is still taking shape.

**Avoid** — Public humiliation, prolonged exclusion, or games where the students who need the most practice get the least.

### P15 — Recognize partial mastery

**Principle** — Show students each thing they can already do, even when the whole task is not finished.

**Why** — Musical tasks combine several skills that develop independently. Difficulty with one should not hide understanding of another. Asking for help preserves what a student has already shown.

**Avoid**

- Withholding rhythm credit because a pitch was incorrect.
- Requiring complete success before acknowledging progress.
- Making students choose between receiving help and keeping what they earned.
- Treating an unconventional but musically valid strategy as inferior.

## Behavior catalog

Preserve the teaching intent when changing the implementation. Use the IDs in reviews and regression tests so the reason for each choice stays easy to find.

| ID | Intentional behavior | Teaching reason |
| --- | --- | --- |
| B01 | Place sharps above naturals and flats below them in note-name input. | The layout shows that sharps raise pitch and flats lower it. A piano layout would lose that cue. |
| B02 | Require explicit keyboard accidentals. Hold Down and press B for B♭. B alone means B natural. For B♭, B is wrong. For F♯, G♭ is wrong in Note Names. The only exception is B08. | The student must identify the accidental even when the key signature makes it predictable. |
| B03 | For winds, lifting the fingers is the way to play Open. On orchestral strings, lift all fingers and activate the chosen string. In solo wind Practice, normal play never requires pressing Open. Keep the Open button and Space shortcut in scored play for anyone who needs them. The wind fingering warm-up has neither: each open note follows a held one, and having every finger up is enough. | Students practice the physical transition to Open. Pressing something for Open teaches the opposite of what the hand does on the instrument. |
| B04 | Preserve instrument-specific orientation. Brass valves run 1–2–3 from nearest to farthest. For strings, finger 1 follows the left index finger wherever the student puts it. Finger 4 follows the little finger. | The layout follows the playing hand. A uniform number order could train the wrong movement. |
| B05 | Generate only targets the selected input can distinguish and the student can perform. Apply this throughout the suite. | A student who reads both notes correctly deserves an input that can show the change. |
| B06 | Keep the rope interaction in Chromatic Tug. | A playful pull can make setup itself a musical experience worth repeating. |
| B07 | In Rhythm Craft, let students listen, consult help indicators and move accents themselves. | A hint can direct attention while the student still makes the musical decision. |
| B08 | Make enharmonic relationships visible when they become relevant. While a question contains E♯, B♯, C♭, F♭ or a double accidental, the answer board shows the second names of that whole family, such as F / E♯. Accept the written name or its everyday partner, and reinforce the link: “Correct! F𝄪 sounds like G.” | An unfamiliar spelling is a chance to connect notation with a pitch the student already knows. The whole family appears, so the student must still identify the note. |
| B09 | On an Entry Ticket, a wrong answer draws a dashed notehead where that answer sits, beside the printed note: “F sits here. Where is your note?” The question stays, and the student tries again. Every answer on the board can be tapped, inside the key or not. | Seeing both notes on one staff gives the student something to compare. The ticket shows where their answer is, never what the printed note is called. Answers outside the key let students practice reading the key signature. |
| B10 | After Check in Uno234, show each part the student got right and leave the rest buried. Beside a mistake, ask a question the student can answer from the music: which beat, or on the beat or between. When the count is right but a mark is missing, say “The count is right. But it’s missing something.” After another miss, ask “How would you show a silence?” Never give the answer. A blank answer earns nothing and points to the first note. In Uno234, offer to play the rhythm only after the student has tried it. | The student sees what already works, then finds the mistake by looking at the music again. The second question says what to show, and the student still decides how. |

### B08 in detail

**Do** — Show the family on every button it belongs to, in the button’s usual place and size. Treat a pair as one answer. Keep the written name in the question, feedback and history. Accept a piano key, fingering or sung pitch by its sound, because those inputs cannot express a spelling.

**Avoid** — Showing only the correct button’s second name. Leaving extra names on the ordinary board. Stopping play to explain. Accepting F for F♯, or G♭ for F♯. Counting a spelling error from an input that cannot spell. Showing in a class that an answer was right before the class or the teacher does.

**Limits the owner chose** — E♯, B♯, C♭ and F♭ have no buttons of their own. E𝄪 accepts F♯, but not G♭: “Same sound!”

**Solfège is separate.** The same sound does not make the same syllable or scale function. Solfège answers did not change. In fixed Do, F𝄪 is Fa, not Sol.

This decision draws on [P01](#p01--preserve-productive-struggle), [P03](#p03--foster-discovery), [P04](#p04--make-failure-recoverable), [P10](#p10--design-for-musical-transfer), [P11](#p11--build-bridges-between-skills) and [P12](#p12--diagnose-with-humility). The owner approved it in December 2026.

### B09 in detail

**Do** — Put the dashed notehead at the octave nearest the printed note, with the full name they chose, sharp or flat included, beside the staff. Show only the latest try. When the letter is right and only the accidental is wrong, both notes would share one place, so draw nothing and say “Right letter. Now check the key signature.” For a note the teacher added, which has its own sharp, flat or natural printed beside it, say “Right letter. Now check the sign beside the note.” Let the student answer again at once, for as long as they like. Keep every answer on the board open and alike, including those outside the key: with a B♭ on the staff in B♭ major, both B and B♭ can be tapped. Remembering the key signature is the student’s job. Use the same C to C board for every key, because a board that starts on the tonic gives the key away. Follow [B08](#b08-in-detail) for uncommon spellings.

**Avoid** — Dimming, disabling or marking answers by key. Naming the printed note, removing the wrong choice, counting tries, or changing the question after a miss. Keeping any record of who answered or how it went.

This decision draws on [P01](#p01--preserve-productive-struggle), [P03](#p03--foster-discovery) and [P04](#p04--make-failure-recoverable). The owner approved it in December 2026, and on 2026-12-27 decided that answers outside the key can be tapped.

### B03 in detail

**Orchestral strings** — The right hand starts every sound, including an open string. The left hand can prepare a stop or release to open without scoring. Do not submit on release, show a separate Open pad or let Space answer a string by itself. For the same string and anatomical finger, a misplaced stop gets one correction before scoring. The clock keeps running. Accept every supported equivalent first. Keep placement reminders and successful corrections separate from accuracy and adaptive evidence. Show direction cues for the exercise as a whole, so an individual question cannot reveal the answer. Offer a skippable, unscored gesture rehearsal before the first exercise that requires an altered stop. Use the fitted hand and the exercise range to demonstrate the movement. The following lift timing applies to winds.

**Do** — Start a solo Practice round on a fingered note and put a fingered note after every open one, wherever the chosen notes allow it. Count a hand that let go early as Open once the student has had time to read the note. Use the instrument’s chart to decide what is open, including every open string.

**Avoid** — An open note that marks itself right as it appears. Credit for a student who has not been playing, or who left the page, paused or changed input. A fingered note that answers itself because an open alternate exists.

**The limit we accept** — A hand that is already up looks the same whether the student is answering or has just stopped. So one open note, right after a note the student did finger, can count without a new movement. It cannot happen twice in a row.

**Timing** — Crediting an already lifted hand applies to solo Practice, including a shared link. B05 governs target selection everywhere. See [the exact timing](validation/tunotes-fingering.md#lifting-for-open-in-solo-practice).

This decision draws on [P01](#p01--preserve-productive-struggle), [P10](#p10--design-for-musical-transfer) and [P12](#p12--diagnose-with-humility). The owner approved the behavior in December 2026.

### B05 in detail

A player who attacks a string for each note can start open and repeat any playable pitch, including on a single-note range. A string focus narrows the questions while every physically valid alternate remains correct. A selected bass position can change between attacks.

For inputs that submit by holding a shape, start each generated fingering sequence with fingers down. Adjacent notes must share no accepted physical shape, including Open, alternate valves, optional strings and slide positions. A trumpet player can play both D4 and G4 with 1 and 3. Asking for one immediately after the other can make a correct answer invisible.

A microphone hears concert pitch. Keep octaves distinct and compare sounds across spellings and transpositions. A gap in the music alone gives no evidence that the student released a note. Direct buttons can register a fresh press. Retain their spelling, syllable and octave rules.

Apply the check before weighting, queuing or assigning a question. Carry the preceding target through refills, rests and changes of difficulty. A retry keeps the existing question. If no sequence works, explain the conflict and let the student choose another input or range. Keep authored music intact and check compatibility before offering it.

The owner extended the generation rules of TUNODEVELO-59 across the suite in TUNODEVELO-163 and TUNODEVELO-137. See the [activity audit](architecture/musical-model.md#activity-audit). This protects P01, P10, P11 and P12.

## Maintaining the canon

Keep IDs stable. When a decision changes, update its rationale and any affected tests together. Confirm unfamiliar behavior with the maintainer before adding it here. An existing quirk alone is insufficient evidence of teaching intent.
