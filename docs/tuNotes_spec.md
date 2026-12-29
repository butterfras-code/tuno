# tuNotes product and implementation specification

> Distribution update: standalone HTML releases are retired. Current delivery uses installable PWAs with verified offline caching; see [distribution architecture](architecture.md). Portable-file requirements and measurements below describe the earlier format and do not require new portable builds.

Current status (2026-11-07): Practice, solo Challenge and local Multi Player are implemented, with instrument/fingering and microphone input in solo activities, activity sharing, and transactional local progress. See [fingering evidence](validation/tunotes-fingering.md), [microphone contract and evidence](validation/tunotes-microphone.md), [storage evidence](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/validation/tunotes-storage.md), and [sharing](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/activity-sharing-spec.md). Teams, co-op, relay and Flow remain unimplemented; physical/classroom acceptance remains open. Later implementation sections supersede the original stage defaults below.

Historical stage snapshot (2026-09-27): Stages 0–5 implemented as a local Practice, solo Challenge and Multi Player preview, 2026-09-27. Independent hosted/portable builds include full clef/key/accidental presets, teacher-reviewed instrument Starters, Custom pools, optional profiles and local backup. The in-phase Stage 2 answer-entry revision below replaces the accidental dropdown with fixed spelling targets and explicit keyboard alterations. Adaptive Practice, the optional note preview, solo Challenge, turns and pairs are implemented; teams, co-op, relay and Flow remain planned. See [Phase 5 validation](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/validation/tunotes-stage5.md), [Phase 4 validation](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/validation/tunotes-stage4.md), and [Phase 3 validation](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/validation/tunotes-stage3.md). The Stage 2 implementation, including the answer-entry follow-ups, is recorded in local commit `73eba41`; this does not imply publication. See [Stage 2 validation](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/validation/tunotes-stage2.md) and [answer-entry validation](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/validation/tunotes-input.md) for automated evidence and remaining human acceptance.

This is the implementation reference derived from the [initial specification](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/tuNotes_initial-spec.md) and [design conversation](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/tuNotes_chat.txt), reviewed against repository revision `c3759c8f08ce400c67443d1673f4175e2d088a31`. Preserve those inputs as design history. The [staged build plan](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/tuNotes_build-plan.md) defines delivery order and acceptance gates.

Requirements inherited from the source documents are commitments. Exact defaults, algorithms, ranges, paths, and interaction rules supplied here are **proposed implementation decisions**, not previously approved classroom findings. Implement these defaults unless changed during review; record changes here before dependent work. The Starter keys/ranges below have teacher approval; the instrument-specific revision below supersedes the original Phase 3 expansion bounds. Engraving/device acceptance still requires the review identified in the build plan.

## 1. Product and release boundary

tuNotes builds recognition of written musical notes through Practice, Challenge, and **Flow** (the proposed public name for Flash/Read-Along). The normal path is activity → preset → Start; Challenge adds players and rules. A first-time student starts with Practice, Treble — Lines + Spaces, adaptive off, and letter buttons. No profile or settings visit is required.

The complete first release includes all three activities, treble/bass/alto/tenor clefs, clef/instrument/custom presets, single accidentals and key signatures, optional adaptation, 1–8 local players, two simultaneous panels, turns/heats/teams/relay, competitive/cooperative results, Uno feedback, and optional local history with backup. Intermediate stages are usable previews, not claims that this full release is complete.

Speed mastery, rest cards, more than two simultaneous panels, alternate naming systems, intervals, chords, sight transposition, accounts, network multiplayer, LMS integration, and teacher servers remain deferred. Microphone and instrument/fingering answers are implemented in solo activities; see §12 and the linked input validation records. Runtime networking, analytics, and external assets are not required. Development may use pinned build/test dependencies.

Deliver the hosted `/notes/` PWA with verified offline caching after an initial online visit. Standalone HTML distribution is retired. Each application can be used independently; installation is optional. The [distribution architecture](architecture.md) owns the current packaging contract.

## 2. Screens and session behavior

| Screen | Required behavior |
| --- | --- |
| Home/setup | Activity cards; compact Clef/Instrument selection wizard with saved/custom entry points; visible preset summary; Start; optional local player selection |
| Practice | One large staff, stable answer controls, correct/attempt count, optional accuracy, streak, Uno, Pause and Finish |
| Challenge setup | Add/remove/reorder players (1–8), local names, preset/adaptive per player; Timed/Target, competition/co-op, turns/pairs/relay, optional teams; plain-language rule summary |
| Challenge ready/play | Name and preset privately visible before start; explicit Ready/count-in; at most two isolated input panels; remaining time or correct-note target; shared pause |
| Results | Participation summary, personal coaching, scoreboard when competitive; Retry, Edit setup, Home; no automatic restart |
| Flow | Current staff and smaller muted Next staff, pacing/hint controls, Start/Pause/Stop, optional click; no answer buttons or score |
| Local data | Remember progress toggle, profiles, export/import, delete selected profile or all tuNotes data; storage explanation |

Use explicit lifecycle states: `setup → ready → countdown → running → feedback → running → finished`. Pause may interrupt countdown/running/feedback; feedback is a per-player substate in simultaneous games. Flow uses running without answer feedback. Session IDs and prompt IDs reject late input, timer callbacks, and duplicate completion events.

The Challenge note area remains visible from Ready through count-in, play, pause and results. Ready/count-in show Uno centered in the wag pose over an empty staff, with a large countdown and no exercise-note reveal. During play, remaining time and correct/Target progress appear inside the note area, with Uno beside the notes. Pause retains the same panel with an explicit Resume control. Reduced motion keeps the pose static.

Practice is untimed and ends on Finish. Challenge defaults to a three-second countdown; no answers count before running. Configuration freezes when the round starts. Editing requires ending/restarting the round. Finish during Challenge records an unranked partial result, never a qualifying finish. Reload returns to setup, not an active timer.

Visibility loss pauses the entire session and all sound. Require explicit Resume; preserve the current prompt and its remaining time. Exclude pause/countdown/handoff time from active duration. A manually or automatically paused competitive run is marked interrupted and unranked; co-op/Practice may continue with that annotation. A responsive layout change that makes two panels unusable also pauses; let the user restore the layout or restart as turns, never silently change the competition format.

## 3. Musical domain and notation

### Written pitch and answer identity

Represent spelling explicitly: `{ letter: 'F', accidental: 1, octave: 4 }`; accidental is -1, 0, or +1. Scientific pitch naming uses C4 for middle C. Source preset strings use `Bb3`, `F#4`; labels use B♭, F♯. Double accidentals are out of scope. Octave is part of prompt identity and learning statistics, but initial letter answers omit octave: F4 and F5 both accept F; F♯ and G♭ never accept one another in letter mode.

Separate `WrittenPitch`, `AnswerSpelling` (letter + accidental), `Clef`, `KeySignature`, and a rendered prompt. Chromatic number/frequency is a derived value only. Existing `src/music/pitch.ts` is suitable for frequency conversion but its preferred `noteName()` spelling must not generate notation or answer identity.

Staff position is diatonic and independent of accidentals. Define positions in half staff-space steps: bottom line = 0, top line = 8. Bottom-line anchors are E4 treble, G2 bass, F3 alto, D3 tenor. Position parity even = line, odd = space, including outside the staff. Draw ledger lines only at even positions outside 0…8 between the staff and notehead. This gives testable anchors: treble C4 is -2, bass C4 is 10, alto C4 is 4, tenor C4 is 6.

One prompt is an isolated whole note, not a measure of accumulating accidental state. Show clef and active key on each staff. Each prompt resets accidental context; previous prompts and Next never affect the current answer. An accidental matching the key is omitted, a natural cancelling the key displays ♮, and other alterations display ♯/♭. The renderer supports C and all major signatures through seven sharps or seven flats. The current answer layout excludes C♭ major from selectable exercises because its tonic is omitted; minor-key names are deferred because the signature behavior is identical. Use canonical standard symbol order and clef-specific placement tables with reviewed fixtures, not a generic transposition of one clef's key glyphs.

Use a small native SVG renderer for this bounded notation: staff, clef, whole-note head, ledger lines, key and single accidentals. Bundle project-owned or compatible licensed glyphs, with provenance in dependency documentation. No external font fetch. If a notation library proves necessary, decide it in the notation stage with portable packaging and licensing evidence. Scale spacing to fit the selected pool without clipping, including four-ledger clef presets and instrument envelopes beyond them (flute C7 requires five ledger lines above treble staff); Next uses the same renderer. Rendering must not decide answers or mutate the exercise.

### Presets and normalization

Source definitions remain teacher-readable. Normalize once to a finite, nonempty pool of explicitly spelled notes. Invalid definitions produce actionable build/test errors; invalid Custom settings disable Start and describe the conflict.

```ts
// Proposed source shape; instrument metadata is separate from reading scope.
{
  id: 'clarinet-bb-starter', version: 1,
  name: 'B♭ Clarinet — Starter', clef: 'treble',
  instrument: 'clarinet-bb',
  range: ['C4', 'G4'], content: 'lines-and-spaces',
  accidentals: 'key-only', key: 'C',
  expansion: { range: ['C4', 'C6'], direction: 'both' }
}
```

Supported content: lines, spaces, lines-and-spaces. Original Stage 2 accidental policies (the configurator refinement below adds independent modifiers): `key-only` (natural notes when key=C), `sharps`, `flats`, `both`. For each eligible letter/octave position, include its key-implied spelling; other modes additionally allow natural plus the requested alteration(s), deduplicated. Thus sharps in B♭ still contains the key's B♭; explain the UI as “Key notes + extra sharps.” The advanced preview lists the resulting spellings. The written-pitch model, notation renderer and legacy-data validation retain E♯/B♯/C♭/F♭ support, but current exercise pools and answer targets exclude all four, including in matching signatures. Never silently respell them. C♭ major is unavailable for new exercises; renderer support for all 15 major signatures does not imply all are playable.

Original Stage 2 Custom controls (superseded by [Preset picker and graphical configuration](#preset-picker-and-graphical-configuration-september-2026)): clef, low/high written position, lines/spaces/both, key, accidental policy, maximum ledger lines above/below (0–4). Low/high controls use natural letter/octave positions; accidentals come from policy. Intersect all filters, show pool size and a notation preview, and reject empty ranges. A ledger limit of zero permits adjacent exterior spaces (-1 and 9); “Staff only” is an explicit 0…8 range. Custom adaptation changes weights/narrows within this pool and never expands beyond its configured bounds.

Clef catalog, for each clef: staff Lines (0,2,4,6,8), staff Spaces (1,3,5,7), staff Both (0…8); plus 1 or 2 ledger lines above/below/both and 4 above-only/below-only. Expansion envelopes include all positions from the staff through the last named ledger line, inclusively: +1 above ends at 10, +2 below starts at -4, +4 above ends at 16. Default key C and key-only. Clef adaptation may expand one eligible position at a time within -8…16; Lines/Spaces filters continue to apply. No implicit accidentals or key changes through adaptation.

The teacher-approved Starter catalog follows. Its historical proposed expansion column is superseded by the instrument-specific revision below. These are limited reading exercises, **not certified beginner curricula or full playable ranges**. Retain “Starter” labels. All use key-only, both lines and spaces; adaptive expansion keeps the selected level's key. Teacher-reviewed written Starter keys (2026-09-27) are F for flute, oboe and bassoon; G for alto saxophone; C for clarinet, trumpet, horn and mallet percussion; and B♭ for bass-clef brass. Bounds constrain adaptive growth.

| Instrument/preset | Clef | Starting written range | Expansion bounds | Concert → written semitones |
| --- | --- | --- | --- | --- |
| Flute | Treble | F4–C5 | C4–C7 | 0 |
| Oboe | Treble | F4–C5 | F4–C5 | 0 |
| Bassoon | Bass | F2–C3 | F2–C3 | 0 |
| B♭ clarinet | Treble | C4–G4 | C4–C6 | +2 |
| Alto saxophone | Treble | G4–D5 | D4–F6 | +9 |
| B♭ trumpet | Treble | C4–G4 | F3–C6 | +2 |
| F horn | Treble | C4–G4 | F3–C6 | +7 |
| Trombone | Bass | B♭2–F3 | E2–B♭3 | 0 |
| Euphonium (bass clef) | Bass | B♭2–F3 | E2–B♭3 | 0 |
| Tuba (bass clef) | Bass | B♭1–F2 | E1–B♭2 | 0 |
| Mallet Percussion | Treble | C4–G4 | C4–G4 | 0 |

Table bounds indicate inclusive staff positions; the original catalog normalized source boundaries to natural letter/octave strings and derived accidentals from the key. Thus trombone originally started at source position B2 with key Bb, producing B♭2, C3, D3, E♭3, F3. The current catalog spells B♭2 explicitly. The teacher confirmed the starting keys/ranges above on 2026-09-27: clarinet/trumpet sound B♭3–F4, alto saxophone sounds B♭3–F4, and horn sounds F3–C4. The original expansion proposals were superseded; use the instrument-specific bounds below. Instrument metadata must resolve transposition with octave (e.g. +14 for a later tenor-sax profile), not infer it from an ambiguous `Bb` string. Euphonium treble-clef convention is a separate future preset. Do not reuse the initial illustrative clarinet E3–C6 as an endorsed beginner range.

### Instrument-specific range revision (2026-09-28)

The band director replaced the original Phase 3 formula with explicit written ranges for each instrument. Starter retains its previously reviewed values. The named octave levels are teaching choices and need not be nested or exactly 18 semitones for a “1.5 octaves” label. Each level has its own key. The separate `full` bound is the limit for adaptive growth from any of that instrument's levels; it is not a picker choice.

| Instrument | 1 octave | 1.5 octaves | 2 octaves | Full/adaptive bound |
| --- | --- | --- | --- | --- |
| Flute | F4–F5 | C4–F5 | C4–C6 | B3–C7 |
| Oboe | F4–F5 | B♭3–F5 | C4–C6 | B♭3–A6 |
| Bassoon | F2–F3 | F2–C4 | F2–F4 | B♭1–B♭4 |
| Mallet Percussion | C4–C5 | C4–G5 | C4–C6 | C3–C6 |
| B♭ clarinet | F3–F4 | F3–C5 | F3–F5 | E3–G6 |
| Alto saxophone | G4–G5 | C4–G5 | C4–C6 | B♭3–F6 |
| B♭ trumpet | C4–C5 | G3–C5 | G3–G5 | F♯3–C6 |
| F horn | F3–F4 | F3–C5 | F3–F5 | C2–G5 |
| Trombone, euphonium | B♭2–B♭3 | F2–B♭3 | F2–F4 | E2–B♭4 |
| Tuba | B♭1–B♭2 | F1–B♭2 | F1–F3 | E1–B♭3 |

The catalog records these values in `src/apps/tunotes/domain/presets.ts`. It spells altered endpoints explicitly (for example, `Bb2` or `F#3`), independently of the exercise key. All named clarinet and horn levels use F major; the 2 octave alto saxophone level uses C major. Other keys remain as in the Starter catalog. A level may use `key: null` for no key signature and `accidentals: 'both'` for chromatic spellings. Level IDs remain unique within each instrument. Range authorization does not constitute engraving or physical-device acceptance.

### Mallet Percussion

Students who play bells, xylophone or another mallet instrument choose **Band → Mallet Percussion**. The xylophone tile opens Big 5 and the three octave ranges above. All four use treble clef and concert pitch. Both note pickers use the Band catalog in [presets.ts](../src/apps/tunotes/domain/presets.ts). With the microphone, the written note counts at the pitch each instrument really sounds: see the [microphone contract](validation/tunotes-microphone.md).

The catalog keeps the instrument ID `keyboards` and the original `keyboards-*` preset IDs so saved progress, scores and assignments retain their keys. Older Keyboards and Xylophone selections resolve to this family. Custom titles and the piano input controls are independent of the family label.

See the [Chromebook](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/validation/mallet-percussion/chromebook.png) and [compact phone](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/validation/mallet-percussion/compact-phone.png) layouts.

### String instrument presets (2026-10-24)

Each string instrument has exactly four Starter presets, one beginning at each actual open string. Every Starter contains the first five ascending notes of that string's major scale. These replace all previous string octave presets.

| Instrument | Clef | Open strings (written, low to high) | Starter ranges in the same order |
| --- | --- | --- | --- |
| Violin | Treble | G3, D4, A4, E5 | G3–D4; D4–A4; A4–E5; E5–B5 |
| Viola | Alto | C3, G3, D4, A4 | C3–G3; G3–D4; D4–A4; A4–E5 |
| Cello | Bass | C2, G2, D3, A3 | C2–G2; G2–D3; D3–A3; A3–E4 |
| Double bass | Bass | E2, A2, D3, G3 | E2–B2; A2–E3; D3–A3; G3–D4 |

Labels identify the string, such as **Starter: A**. The key matches that string's letter: C, G, D, A or E major. Violin, viola and cello sound as written. Double bass sounds one octave below written pitch: its actual open strings sound E1, A1, D2 and G2. In particular, cello's A-string Starter begins at written/sounding A3; bass's A-string Starter begins at written A2, sounding A1. The highest string's five-note series can require shifting; these are note-reading choices, not a claim that all four are equally easy to perform.

Adaptive exercise bounds cover the four Starter ranges: violin G3–B5, viola C3–E5, cello C2–E4, and double bass written E2–D4. These are exercise bounds, not full playable instrument ranges. Band presets retain their existing ranges. The visual Orchestra filter lists these four instruments, and orders their Starter cards from lowest string to highest.

## 4. Answer entry and exercise engine

### In-phase Stage 2 update — fixed accidental controls (2026-09-27)

Teacher feedback on the Stage 2 preview supersedes the accidental dropdown and its per-prompt natural reset. Selecting an alteration and then a letter costs too many taps; searching for answers also distorts response-time measurements. This is an in-phase Stage 2 update, now implemented locally; adaptive scheduling remains Stage 3 work.

- Follow-up teacher correction: use a true half-natural-key stagger, with sharps above and flats below the gap between neighboring naturals. Matching sharp/flat positions align vertically. B♯, C♭, E♯ and F♭ have no buttons of their own. While a question contains one, they appear as second names on C, B, F and E ([B08](pedagogy.md#behavior-catalog)). Never respell a note enharmonically.
- Start the display at the selected key's tonic and repeat that same spelled tonic at the right edge, spanning one full octave inclusively. In C, the natural row is C–D–E–F–G–A–B–C. In B♭, both B♭ endpoints stay on the flat row, while the natural row runs B–C–D–E–F–G–A half a key inward. Sharp tonics use the corresponding sharp row. Both endpoints submit the same letter-mode answer; they do not require octave entry.
- Geometry remains fixed within an exercise, across prompts and adaptive expansion; only changing the configured key rotates the layout. C♭ major starts and ends on the B button. All supported spellings within the octave remain visible. Maintain 44px targets, preserving the full octave with internal scrolling when the left-hand keyboard hints and 44px targets exceed the available width.
- Spellings outside the active exercise pool remain visible but inactive. Enable a spelling if any active pitch uses that letter/accidental, since these answers omit octave. Availability follows the exercise pool, never the current answer; it must not reveal which prompt is being asked.
- Emphasize the in-key spelling for each letter as its default. In F major, B♭ is emphasized in its fixed flat position; B♮ remains in its fixed natural position. This emphasis does not change keyboard letter meanings. Tonic rotation happens at setup, never per prompt.
- Every enabled spelling accepts a direct, single click or tap. Use tap-only input with the offset layout: highlight the pressed spelling and submit on release over that same target. Leaving the target cancels; dragging to another spelling never submits it. Alternatives stay visible without a long press or a gesture. Preserve one-answer-per-prompt, cancellation, and stale/held-input protections.
- When Stage 3 adaptation makes a previously inactive spelling available, enable its existing target with a brief animation, respecting reduced motion. Adding another octave of an already enabled spelling does not create or move an answer button; the staff/expansion announcement conveys that new pitch.
- Share spelling identities, availability, key defaults and answer submission across tap input and keyboard input. This should support a later piano-keyboard input presentation without duplicating answer logic. Piano geometry and enharmonic-answer semantics remain future design work, not additional Stage 2 scope.

All 15 major keys are available with all seven of their notes. Added sharps and flats use everyday names only, so adding sharps in C major does not add E♯ or B♯. An empty resulting Custom pool disables Start. Earlier saved Custom configurations and histories remain importable. See [E♯, B♯, C♭ and F♭](architecture/musical-model.md#e-b-c-and-f).

Single-player keyboard (teacher correction during implementation, 2026-09-27): unmodified A–G always submits the natural letter, independently of the key signature. Hold Up + letter for sharp, Down + letter for flat, Right + letter for natural. These are absolute spellings: B alone is B♮, never B♭. Inactive spellings reject input. Multiple simultaneous arrow modifiers are ignored until only one remains. Enter/Space activates the exact focused spelling. Show these mappings on screen, prevent arrow scrolling while playing, ignore key repeat, reset held modifiers on blur/visibility loss, and disable global shortcuts while editing names/settings. Shift is not an alteration modifier. While a single arrow modifier is held, give its entire row a themed teal glow (Up: sharps; Down: flats; Right: naturals), muted on unavailable spellings. Show an Up/Right/Down keyboard keycap to the left of the matching row, highlighted with that row while held. Keep the keycaps visible when the note area scrolls on narrow screens. Clear both highlights on release, conflicting modifiers, pause, blur or visibility loss. This supersedes the earlier proposal for unmodified letters to use the key signature.

Response times include interface effort. The current preview reports aggregate session response time, not a standardized comparison of keyboard and pointer speed; separating physical input methods for speed benchmarks remains required before introducing speed-based assessment.

Phase 5 two-panel controls use disjoint letter mappings: left Q/W/E/R/T/Y/U and right Z/X/C/V/B/N/M map to A/B/C/D/E/F/G. Left 1/2/3 and right 8/9/0 are held absolute ♭/♮/♯ modifiers; without a modifier, letters are natural. Conflicting held modifiers suppress letter answers. Mappings appear in each panel, and mouse/touch remain available. Pointer ownership and prompt IDs prevent one panel's event changing the other. Verify simultaneous key rollover on classroom hardware; turns remain available.

Every prompt accepts exactly one answer. Correct or incorrect, lock input, show feedback, then advance to a new prompt. Wrong answers reveal the expected spelling; Correct Only practice retries the same card. Defaults: correct feedback 250 ms, incorrect feedback 800 ms, both included in Challenge time. Practice uses Normal or Correct Only as described below; Challenge uses fixed feedback to keep rules comparable. Response time runs from prompt visibility to accepted answer, excluding pauses. A new input requires a new press after feedback.

Use a shuffled bag for adaptive-off sessions, visiting every pitch before reshuffling; avoid adjacent identical prompts when possible. Inject RNG and monotonic clock for reproducible tests. Same-preset competitive streams use the same initial seed; different presets/adaptation have independent streams. Do not promise identical difficulty after differing responses. A one-note pool is legal and explained in setup.

Statistics: attempts count accepted submissions; correct counts correct submissions; wrong resets streak; unanswered timeout cards do not count as attempts. Accuracy = correct / attempts, displayed as a percentage; zero attempts displays “—” and qualifies nowhere. Record per-prompt spelling including octave, selected answer, first-response correctness, active response time, and activity/preset context. Late submissions at or after the deadline are rejected. A Target completion strictly before its deadline counts even if feedback extends past it.

## 5. Adaptive learning and coaching

Adaptive is a per-player toggle in Practice and Challenge, off by default; Flow has none. Maintain state by local profile (or ephemeral session player), preset version/configuration fingerprint, clef, and written pitch. Shared devices must not pool different players' learning records. Turning adaptive off uses exactly the configured pool, regardless of saved adaptive expansion; observations may still inform recommendations.

Initial algorithm (transparent, configurable constants):

1. Retain up to 10 recent outcomes per pitch. Mastered means at least five observations with the last five correct; latency is recorded but does not gate mastery. Adding a note counts only answers given the same way as the current one: names, solfège, fingering, piano keys or microphone. Naming a note well is not knowing its fingering. An unanswered note counts against every way.
2. Weight each active pitch by `1 + 3 × recentErrorRate + unseenBonus`, where unseenBonus=1 with no observations, otherwise 0. Sample by weight, excluding the immediately previous pitch when alternatives exist.
3. Every 10 answers, evaluate the last 20 (no narrowing before 20 exist). Below 70% accuracy, focus the next 10 prompts on up to four highest-error notes; reserve every fifth prompt for the rest of the active set. Never remove notes from the configured learning envelope or lose their history. With fewer than four available notes, use all.
4. Expand only after at least 20 answers since start/last expansion, at least 90% accuracy over the last 20, and mastery of every currently active pitch. Add one eligible outer position from the preset's expansion plan, including its allowed spellings. Alternate lower/upper growth for `both`, starting lower; honor one-sided plans. Add only notes the current way of answering can play: pass over the others, and never change the input to fit a note. The saved count still counts steps of the full plan, so Note Names later asks for the notes that a fingering chart lacks. The chosen range itself always stays whole. No expansion during a focus block.
5. Record confusions by expected spelling → selected spelling. If a pair has been confused at least three times in the last 20 answers, schedule one two-prompt contrast pair in the next 10 prompts when both are present; this replaces weighted slots, not the every-fifth review slot. Choose the most frequent pair, deterministic lexical tie-break. No forced adjacent identical pitches.

Precompute the ordered expansion candidates from each preset's filters/bounds. Expansion is finite. Show “Uno added high C” with octave or staff preview when needed for clarity. No speed requirement, hidden difficulty multiplier, or automatic key/accidental-policy change. Store an algorithm version with learned state; incompatible versions reset adaptive working state while retaining summaries.

After 20+ attempts with accuracy ≥90%, personal Practice [invites the student to try something new](#invitations-after-a-strong-round-2026-12-25). Shared links and Class Mode recommend a broader preset instead; suggest revisiting the two most-missed notes when accuracy <70%. Otherwise offer neutral encouragement. Recommendations never modify adaptive-off play. These thresholds are hypotheses to tune after classroom observation, with deterministic tests protecting whichever constants are adopted.

Implementation defaults: learned pitch histories and the expansion count resume within the same profile/configuration/adaptive context. The response window, focus/contrast queue and 20-answer start gate restart each session. Adaptive-on and adaptive-off contexts and Uno benchmarks remain separate. Algorithm-version mismatches reset working learning at session start while keeping saved result summaries. Clef ledger “above” and “below” levels use one-sided growth; other clef and instrument levels alternate lower/upper, continuing on the remaining side at a bound. Focus includes the final selected prompt in its expansion exclusion. Protected review slots take priority over contrast pairs; when all active notes belong to the focus group, review uses the available pool. Session recommendations count all accepted misses per written pitch in that session, rather than older profile mistakes.

### Invitations after a strong round (2026-12-25)

The results offer equal choices, with **Not now** beside them. This draws on [P11](pedagogy.md#p11--build-bridges-between-skills). It is an invitation, never a required sequence.

- **Try fingerings** (or **Try piano keys**) and **Grab your instrument** (or **Sing the notes**) keep the same notes and start in one tap, without the beginner preview. The microphone starts with that tap, and the round waits while the browser asks for permission.
- **Try more notes** selects the smallest built-in set that keeps every note just practiced and returns to setup. Without one, it opens the note picker. See [the choices](../src/apps/tunotes/engine/invitation.ts).
- Offer only what works for the notes. The microphone is left out when a note sounds below B♭1 or above A♭6. Names and solfège lead to either new way, fingerings and piano keys to the instrument. Never suggest an easier way back.
- **Not now** stays quiet until the page reloads and saves nothing.
- Class Mode, every shared link, Challenge and the games do not show invitations.

### Phase 3 addition: optional “Meet your notes” preview (2026-09-27)

Before a round, optionally introduce the notes to be practiced on a staff, low to high, with explicit written names including accidentals. This Phase 3 addition is implemented; it was not part of Stage 2. Offer it independently of adaptation; default it on for beginner/Starter presets with a remembered toggle. The exact beginner preset classification and animation pacing are implementation defaults to review with a teacher.

Use the active starting pool, including any restored adaptive expansion, rather than the full possible expansion envelope. Reveal each name as a ball with streamers, inspired by Uno's favorite Kong Wubba toy, bounces to its note. Uno sits to the right of the staff with his tail still until he catches the toy after the last note. Show one centered note at a time; the ball exits right, wraps out of sight to the left, and bounces off each note. Retain the complete sequence for one-note-at-a-time review with Previous/Next inside the staff panel. Show written spellings without octave numbers, with the position on the staff giving octave context. Reuse existing notation and Uno animation infrastructure.

Provide Start Practice and Replay after the introduction, and Skip while it plays. Do not automatically begin a round when the animation finishes. Reduced motion uses a static labeled display; the preview must work silently. Barking and spoken note names are optional future enhancements, not Phase 3 requirements. A short introduction of newly added adaptive notes may reuse this presentation without restarting the full preview.

Keep preview time and interactions outside answer counts, accuracy, response-time measurement, mastery observations, reward progress, and future Challenge deadlines. Record whether the preview was shown, skipped, or completed with the session result so interpretation can distinguish practice after a reminder; older results have unknown preview status. Preview use does not change the adaptive mastery rules. Follow the existing memory-only Guest and opt-in profile persistence rules. Showing note names here is intentional instruction; the no-answer-leak rule still applies to subsequent unanswered exercise prompts.

Preview defaults: on for the 12 staff-only clef presets and 11 instrument Starters; off for ledger, extended instrument and Custom presets until explicitly chosen. A named opted-in profile remembers its explicit choice independently of other players; Guest remembers it only for this document. The introduction animates on one full-size staff, not separate cards. One note is centered horizontally in the display beside Uno, including on narrow screens. Each label appears when the ball touches its note; the next pitch replaces it as the ball wraps around. Mixed-clef pools use the assigned clef for each pitch. Previous/Next review controls sit inside the staff panel and step through individual labeled notes after the catch. The current position appears below the name as “1 of 9,” without a clef label. Uno’s tail remains still during the introduction and replays, and starts wagging only when the catch finishes. Animation pacing is 1500 ms per note with a 750 ms final catch; the ball reaches a higher arc on desktop. These defaults await teacher review. `shown`, `skipped` and `completed` are independent session flags: completing once, replaying and then skipping legitimately records both completed and skipped. Reduced motion shows the first labeled note statically and immediately enables Previous/Next to review the full pool without animation. Start Practice and Replay enable after completion; Skip appears only during the animation; completion itself never starts play.

## 6. Challenge rules

All configuration dimensions use one engine: Timed/Target × competitive/co-op × turns/pairs/relay, plus optional teams. Presets and adaptive toggles are always individual. One correct note has the same value across presets; display that this is differentiated practice, not a standardized ranking.

Defaults/ranges: Timed 60 seconds (15–300); Target 10 correct (1–100), timeout 120 seconds (15–600); Target accuracy floor 80% (50–100%); Timed scoring Correct Notes × Accuracy by default, optionally Correct Notes. Timed has no separate qualifying accuracy floor. Setup shows all effective rules before Ready. Numeric settings accept finite integers only.

Let C=correct, A=attempts. Timed raw score=C. Adjusted score=`C*C/A` for A>0, otherwise 0. Compute with full precision, display two decimals, and rank by unrounded score. Target stops immediately on the Nth correct or timeout; ranking requires completion, A>0, accuracy ≥ configured floor, and an uninterrupted run. Exact ties in primary score/time share rank; do not invent streak bonuses or hidden tiebreakers. Time is recorded in integer milliseconds and displayed to hundredths.

Unqualified Target completion displays its time and accuracy without rank: “Nice run! Improve your accuracy to make finals.” Timeout displays correct/target and “Nice practice — try another round.” These words do not imply an automatic finals bracket. No elimination/finals scheduling in v1.

### Scheduling and aggregation

| Format | Allocation and completion |
| --- | --- |
| Turns | Each player receives one full Timed allowance or one Target + timeout; explicit Ready between turns |
| Pairs/heats | Pair players in setup order; up to two play concurrently, each with own clock/target; odd final player plays alone; every player has one turn; completed panel waits without input |
| Relay | One active player per team, at most two teams on screen; timed member turns or target contributions as below; explicit handoff/Ready excludes transition time |

Phase 5 exposes these individual formats through **Multi Player**, beside Practice, solo Challenge and Options. The roster has 1–8 local names and separate preset, adaptive and optional saved-profile choices. A saved profile may appear once per round; Guest learning is isolated by roster identity in memory. A three-second count-in begins simultaneously for both lanes of a pair. Resize below 960 CSS pixels of available content width or 600 CSS pixels of viewport height pauses an active pair, marks it interrupted and offers restoration or an explicit fresh start as turns. A small screen can start turns directly. Ending a round early shows unplayed players as unranked. Retry clears round counters, rewards and qualification while retaining learned contexts.

Non-relay co-op Target means **each player reaches N**, not a pool one player can finish for everyone. Group completion requires all participants to complete; display sum of individual active completion times as “Combined playing time,” so sequential/pair formats use the same metric. Show an incomplete group result if anyone times out or ends early. Apply the accuracy floor to each member for a qualifying group result, while still showing pooled accuracy and celebrating contribution.

For all Timed teams/co-op, each player receives T seconds. Aggregate C and A, then apply the chosen formula to the totals (do not sum adjusted individual scores). Unequal competitive teams must be rejected in setup to avoid unequal time budgets. Competitive teams use turns/pairs for individual allocations or relay for ordered handoffs; there are 2–4 equal-sized teams, maximum eight total players. Co-op uses one team and no leaderboard.

Relay Timed: each member gets T active seconds, ordered once through the roster; shared score accumulates, team playing time is memberCount×T. Relay Target: each member contributes N correct with their own timeout; team target is memberCount×N, team time sums active leg times. A timed-out member hands off, and the team result is incomplete/unranked; remaining members can still participate. This deliberately prevents one strong player consuming all target notes. A freely shared target without per-member contributions is deferred. Per-player presets, outcomes, accuracy qualification and coaching remain intact under the team result. Pausing one lane pauses all currently active lanes.

Competitive non-relay teams rank Target by summed member times only when every member qualifies; Timed ranks by the aggregate score and requires every allocated turn to finish uninterrupted. Group/team accuracy is pooled C/A, never the mean of percentages. Individual competitive Timed likewise requires a completed, uninterrupted allowance to rank. All zero-attempt/unfinished/interrupted results are shown but unranked. Keep matches with different rules separate; v1 has no global high-score leaderboard.

Solo scoreboard: show a large score (Timed) or active time (Target), followed by correct count, accuracy and best streak, one encouraging sentence, and Play again / Change setup. Keep it inside the note area with Uno. Round details discloses the optional profile name, preset, rules/formula, attempts, active time and qualification/interruption status; omit Player 1 / Rank 1 boilerplate in solo play. Multiplayer scoreboard: local name, C/A, accuracy, score or active completion time, best streak, completion/qualification status; team totals when applicable in Stage 6. List qualified ranks first, then participation results in roster order. Co-op leads with combined achievement and contribution, never a worst-player list. Duplicate names are permitted but receive visible session numbers; identity uses generated IDs, not names.

## 7. Uno feedback

Reuse the actual existing renderer/poses (`sleep`, `rest`, `wag`, `beg`, `catch`, `happy`), not an assumed six-frame asset sequence. Add a tuNotes-specific progress policy; do not feed note answers into tuner hold-duration logic.

Freeze the **first-treat** benchmark B at session start: max(10, best correct count from last five comparable completed sessions). Comparable means same profile, activity, preset fingerprint, adaptive toggle, input method, and Challenge rule/time/target; Practice uses correct counts within the first 20 submitted prompts per session for benchmark comparison so unbounded duration does not inflate rewards; only sessions reaching 20 submissions supply a Practice benchmark. Target uses its N as B. Interrupted/partial runs do not set benchmarks. With no history B=10 (except Target N). This is a reward benchmark, not a mastery rule.

Use correct-count progress B: start sleep/rest; 20% interested/rest with look gesture; 40% wag; 60% wag with nod; 80% beg; 100% catch then happy. Fire each initial milestone once per run, including when small targets cross several thresholds at once; coalesce to the highest reaction. Wrong answers reset streak only, not accumulated progress or earned treats. Streaks 5/10/20 trigger small positive text/nod, without scoring bonuses or overlapping treat animations. Reduced motion uses static poses and text. Flow uses quiet resting Uno, no fabricated mastery or rewards for unanswered notes.

### Ongoing treats (teacher feedback, 2026-09-27)

After the first treat, recalculate the next gap on every accepted answer:

`gap = max(3, ceil(0.20 × max(B, recentPeakStreak)) − ceil(recentWrongs / 4))`

Use the last 20 accepted answers. `recentPeakStreak` is the highest **running streak value recorded** in that window, not the longest sub-streak confined to 20 notes: a continuing 61-note streak contributes 61. `recentWrongs` counts wrong answers in that window. Both influences expire as answers leave it. This lets spacing grow during fluent play and ease during struggle; the next threshold may move in either direction. The minimum repeat gap is three correct notes. The first goal remains B, including Target goals below 10.

Count correct answers since the last treat. Mistakes never reset that progress, remove treats, or award treats themselves. If a mistake lowers the gap below existing progress, wait for another correct answer before rewarding. Award at most once per accepted correct answer and reset only the since-treat count. Repeated render/input callbacks do not grant more treats. Show “N more for a treat” beside Uno (at least one until the next correct answer); preserve the full catch reaction even when another answer arrives during it. Retry starts a fresh schedule. Scores, qualification, adaptation and mastery remain independent of rewards.

This deterministic, performance-responsive schedule is an approved starting point for classroom evaluation, not a claim that its particular constants have been validated educationally. See [Challenge presentation and reward validation](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/validation/tunotes-challenge-scene.md).

## 8. Flow timing

Defaults: time mode, 2 seconds per note, hint during final 1 second, Next visible. Time interval 0.5–30 seconds in 0.5 increments; beat mode 30–240 BPM, 1–16 beats/note (quarter-note pulse), default 60 BPM and 4 beats/note. Optional count-in off or 1–8 beats (default 4 when enabled); time-mode count-in uses one-second pulses. Click off by default and independently toggleable.

Hints: Off, Always, or Last X seconds/beats. Default X is half duration, fractional beats allowed; validate 0<X≤duration. Current label reveals at `promptStart + duration - hintDuration`, with reduced-motion-compatible appearance. Next is never labeled. Queue current/next in advance; each transition promotes exactly the previewed note. At count-in show “Ready” without exposing the first current note until play begins.

Use absolute monotonic deadlines in time mode and a musical timeline in beat mode, never accumulate setInterval drift. Share tUno's scheduling primitives; visuals read the timeline. Pacing edits apply on the next note boundary, preserve the preview, and recalculate the hint for the new interval. Resume preserves remaining current duration and hint state. If a stall skips a whole interval, pause with “Resume reading”; do not flash through missed cards. Failure to start optional audio still permits silent timing. Stop returns to setup and discards the preview queue. No response, accuracy, adaptive, or scored history is recorded.

## 9. Local data, privacy and recovery

Current persistence uses IndexedDB transactions and schema-7 JSON backups; the [writer ownership architecture](architecture.md#tunotes-writer-ownership) and [storage validation](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/validation/tunotes-storage.md) supersede the original snapshot-write mechanics below. CSV analysis export is deferred beyond the first complete release by the product decision of 2026-11-25. It remains future scope, not a first-release acceptance gate. JSON backup/restore is implemented and serves a separate purpose; it does not provide CSV analysis export.

No account or saved name is necessary. Guest sessions are memory-only by default; users opt into Remember progress and choose/create local profiles. Names: 1–40 trimmed characters, rendered as text; fallback Player 1 etc. Config preferences may save independently of progress. Explain: “Progress is saved on this device. Clearing browser or site data may erase it. Export a backup if you want to keep it.” File moves/renames and browser differences can change storage context; the HTML file does not contain saved progress.

**Which range opens**

1. A teacher-assigned range or shared activity controls that activity only. When a class uses personal ranges, the usual profile and guest rules apply.
2. With Remember progress on and a saved profile selected, switching profiles or reloading opens that profile’s default preset. Choosing a different range for practice does not edit the profile default or replace the guest choice. Change the default under Options → Profiles and backups.
3. With no active profile, an explicit guest choice enables Continue and Change notes. Returning to guest mode restores that choice. Forget my note choices clears the device shortcuts and input choice and returns to guest mode. Saved profiles, named presets and their progress remain available.

Use the tuNotes-only `tunotes-progress` IndexedDB database, never overwrite tUno preferences. Store profiles separately and apply saves in short transactions so multiple tabs can save safely. Automatically migrate the legacy `tunotes:data:v1` snapshot once. Replacement is one atomic transaction; failures retain saved data and exportable memory. JSON backups remain schema 7. See [the storage contract](architecture.md#tunotes-writer-ownership). Phase 4 uses snapshot schema version 4, with validated Challenge rule/outcome records and activity-isolated observations/results. Schema 0–3 snapshots migrate on a validated copy, retaining Practice history. Phase 3 introduced snapshot schema version 3, retaining the existing storage key and graphical editor version 2. Schema 0/1/2 snapshots migrate on a validated copy. Schema 3 adds optional per-profile adaptive/preview preferences, algorithm-versioned expansion state and result preview exposure; absent exposure remains unknown. Graphical configuration introduced schema version 2. Version 1 settings and history migrate without discarding ledger limits; opening an older Custom preset in the editor converts its effective clipped pool extent into graphical endpoints. New custom definitions carry editorVersion 2, endpoint clefs, available clefs and independent modifiers. Existing comparison fingerprints remain valid; new fingerprints append versioned clef/modifier identity. The original Stage 2 used schema version 1; the explicitly supported version 0 backup shape has identical records but no configuration, migrated to Guest/default setup on a copy. No other legacy format is inferred. Initial JSON store has schemaVersion, appId, profiles (IDs/names), custom presets, configuration, versioned adaptive summaries, and recent results. Cap at 32 profiles, 100 summaries per profile, and 10 outcomes per tracked pitch; do not retain unlimited event logs. Keep at most 128 preset-context records per profile, pruning least-recently-used records. Custom presets are capped at 100. If the complete compact snapshot exceeds 5 MiB, prune oldest observation contexts across profiles, then oldest results if necessary, so exported backups remain importable. Practice keeps only the latest 100 raw in-session observations plus aggregate totals and first-20 correct counts. Keep answers in memory. Save results and learning together at Finish; checkpoint partial results after 20 answers or 30 seconds with unsaved answers, and at safe lifecycle boundaries without relying on unload. Final results replace their partial checkpoints without double counting. Generation checks prevent stale rounds from restoring imported or deleted data. Storage denial/quota/corrupt content switches to usable in-memory mode with an unobtrusive explanation and export still available.

Export is a local JSON download with app ID/schema version and no executable content. Import limit 5 MiB; validate all types, sizes, IDs, finite numbers, bounds, references, and schema before writing. Reject future versions with a useful message; migrate supported older versions on a copy. Ignore neither invalid fields nor corrupt records silently. A single range, result or history context that cannot be read is kept exactly as found, named before the replacement is confirmed, and left out of use; see [the storage contract](architecture.md#tunotes-writer-ownership). Preview counts and offer explicit **Replace tuNotes data** (initial import mode; merging deferred). Retain the previous snapshot in memory until the validated replacement storage write succeeds; on write failure preserve existing saved data and report that import was not committed. In a storage-unavailable session, explicit replacement may update memory only, with that limitation shown before confirmation. Names never become HTML. Do not restore an active game or audio permission state. Delete controls explain their local scope and require confirmation; deleting a profile removes its learning/results. Export/import must work for hosted and portable modes, with manual Save As guidance if the browser cannot trigger download normally.

## 10. Accessibility and layouts

Keyboard, mouse and touch must support every setup/control path. Visible focus, semantic buttons/labels, no color-only feedback, 44 CSS-pixel minimum answer targets, usable 200% zoom, reduced motion, and independent named panel regions are required. Proposed pairs threshold: available content width ≥960 CSS pixels and height ≥600; verify actual staff/key/control fit and fall back to turns at setup if insufficient. Phones support all features through turns, not shrunken simultaneous panels.

Do not leak the expected answer into hidden DOM labels before submission. The staff's accessible description names clef/key/position (e.g. “Treble clef, C major, third space”), not the target spelling; this permits an alternative positional exercise but is not equivalent to visual reading. Feedback reveals the answer in a polite live region. Avoid announcing every timer tick; announce start, final ten seconds once, and end. Flow's answer hints are announced only when configured visible; Next remains unlabeled. Evaluate actual screen-reader usability and document the visual nature of staff reading.

## 11. Same-repository architecture and DRY boundaries

This section records the original two-application extraction plan. The [current architecture](architecture.md) supersedes its build paths and packaging: the pipeline now builds tUno, tuNotes and Uno234 as hosted PWAs, with no portable artifacts or download checksums. App ownership and dependency boundaries remain applicable.

Keep one package.json, lockfile, TypeScript toolchain and build/verification pipeline. Two application entry points share small internal modules; do not introduce a workspace/package-publishing system for two apps. A single-file deliverable does **not** require single-file source. No application imports the other application's store or screen shell.

Proposed destination layout (created incrementally, not a prerequisite mass move):

```text
src/
  main.ts, index.html       # existing tUno entry kept compatible
  ui/, practice/           # existing tUno-specific UI/state/feedback
  apps/tunotes/
    main.ts, index.html, styles.css
    domain/                # spelling, presets, instrument metadata, scoring
    engine/                # exercise, adaptive, challenge scheduler, flow
    state/                 # reducer, events, clock/input adapters
    ui/                    # screens, staff renderer, answer panels
    persistence/           # schema, migrations, backup
  shared/
    ui/                    # Uno renderer/pose type, genuinely common controls
    audio/                 # extracted lifecycle/scheduler when second use exists
  music/, audio/, assets/   # existing pure utilities/assets reused in place first
  distribution/            # shared distribution behavior parameterized by app
scripts/
  build.mjs                # app descriptors; builds both before packaging release
  ...                      # existing tests plus tuNotes and cross-app checks
```

| Existing source | Reuse decision and boundary |
| --- | --- |
| `src/ui/uno.ts`, `src/official/assets/uno-*.svg` | Share renderer/assets; move pose type out of tuner feedback; add disposal for listeners/animations before repeated mounts |
| `src/practice/feedback.ts` | Keep tuner feedback specific; new tuNotes progress policy consumes answer counts |
| `src/music/pitch.ts` | Reuse numeric conversion/transposition; new explicit spelling domain owns notation |
| `src/music/rhythm.ts`, `src/audio/click.ts` | Reuse pure timeline/click synthesis; extract scheduler at Flow stage with tuner regression coverage |
| `src/audio/controller.ts` | Currently imports PracticeStore, display and tuner state; do not import wholesale into tuNotes; extract lifecycle/capture adapters only when needed |
| `src/tokens.css`, `src/ui/components.ts` | Share tokens and generic element/control helpers; scope app-specific layout and Uno CSS to prevent collisions |
| `src/practice/preferences.ts` | Keep tUno key/schema; share safe-storage utility only if useful, not app data models |
| `scripts/build.mjs`, `src/distribution/*` | Parameterize product identity, paths, metadata and release manifest; retain existing tUno outputs and update invariants |

Dependency direction: app UI → app engine/domain and shared presentation; engine → pure domain and injected services; shared modules → no app store/UI imports. Audio context belongs to each running document; two windows cannot assume a shared context, mic, or clock. Shared source appears in each independent portable bundle by design; DRY concerns maintenance, not requiring a common runtime file.

Build descriptors supply app ID/name, entry/template, portable filename, hosted subdirectory, manifest identity, metadata prefix, and offline resources. Continue `dist/hosted/` for tUno, add `dist/hosted/notes/` for tuNotes, and `dist/portable/tunotes.html`. Use hosted `/notes/` only as the proposed published path; no deployment changes are part of this spec task. `npm run build` builds both, clearing dist once. Keep existing `npm run dev` behavior; add `npm run dev:notes`. Existing scripts remain available; `check` and `verify` must cover both apps before full release.

Use separate manifest IDs, download names, cache namespaces, and `/notes/` worker scope. The root tUno worker has broader path scope: explicitly test/update its request handling so it never serves tUno HTML for tuNotes navigation/assets, even before the narrower worker takes control. No HTML fallback for missing resources. Retain scope-isolated cache deletion, integrity verification, deferred activation while tabs remain open, and independent offline-ready status. First-visit tUno caching must not claim tuNotes is offline-ready. Portable apps register no worker and need no sibling file. Cross-app links are optional conveniences; portable copy explains the sibling tool without assuming it is present.

Use one repository release version initially, per-app content build IDs/checksums, and common source revision/dirty metadata. Extend release.json additively so existing tUno checks remain compatible; include each app's hosted resources and portable checksum. Include both apps' source/license notices. Hosted deployment contains both products atomically; regression gates cover tUno even when a shared change originated in tuNotes. Production publication still follows [hosting](hosting.md) and [release instructions](releasing.md).

## 12. Microphone input contract

Mic is available in Practice and solo Challenge. Selecting the input does not request permission; Start mic is explicit. Raw shared detector evidence is evaluated independently of tuner display smoothing. Matching is chromatic and octave-aware after concert-to-written transposition; displayed notation supplies enharmonic spelling.

At A4 = 440 Hz, a pitch must remain within ±40 cents for 300 ms. Silence, unreliable evidence, out-of-tolerance samples or gaps over 200 ms reset the hold. Stable wrong pitches count as wrong answers. Sustained notes submit once until silence or a different pitch rearms input; prompt changes cannot reuse a held answer. Pause, input changes, activity exit, completion, visibility loss and disposal stop capture. Permission failure leaves other input methods available. See the [microphone contract and validation](validation/tunotes-microphone.md) for transposition defaults, lifecycle details, automated evidence and outstanding physical acceptance.

## Preset picker and graphical configuration (September 2026)

The preset control opens a compact, keyboard-accessible modal popover. Choose Clef or Instrument, then a specific clef/instrument, then an existing level. Back navigation retains context. Saved custom presets and Create custom remain directly accessible. Band instrument levels consist of Starter plus the three explicitly approved Phase 3 range options. String instruments use the four open-string Starter choices in the [string preset catalog](#string-instrument-presets-2026-10-24). Do not invent additional ranges.

The **Choose Notes** control opens the visual range chooser in Practice, Challenge and Multi Player; the separate Choose preset, Select range and Customize buttons are removed from their setup panels. The chooser offers Clef / Instrument / Custom, then compact illustrated preset cards. A fourth **My Presets** option appears when stored custom presets exist and lists their names and illustrated ranges. When any displayed preset has a nonzero key signature, an Accidentals selector offers mutually exclusive On each note (default) and Key Signature modes. Only the selected option has a checkmark; the inactive option is unmarked. Preset cards and the selected-range overview always show the assigned key signature, so included accidentals remain clear. Switching modes changes gameplay notation only and leaves these previews and their notes unchanged. The choice applies to exercise notation and persists when the preset/adaptive choice is confirmed; dismissing the chooser discards the pending notation change. On desktop it sits near the viewport top. At widths of at least 1000px, Custom uses a wider two-column layout with settings and actions in one dialog; phones retain a compact single-column flow with all four clef tiles in one row. Accept and Save Preset remain reachable by scrolling when needed. Overflow scrolling remains available for short viewports or expanded ledger ranges. After choosing a preset, the same popover asks **Let Uno add new notes?** with **Uno adds notes when you’re ready and gives extra practice on notes you miss.** **Yes, let Uno help** applies the preset and enables the existing Adapt Range setting; **Keep this range** applies it with Adapt Range off. Back returns to the preset cards, and closing before either choice leaves the previous preset and adaptive setting unchanged. Adaptive preference uses the existing saved-profile or guest behavior; Multi Player uses its existing round-wide setting.

The visual Custom path contains one Range section with both endpoint staves side by side, including on phones. Each clef is a button that cycles independently through Treble / Bass / Alto / Tenor without changing the written pitch. One unboxed accidental button sits to the left of each staff and cycles Flat / Natural / Sharp on tap, click, Enter or Space, skipping unsupported spellings. Unboxed chevrons hug the top and bottom of the staff or any notes extending beyond it, moving one staff position per tap. Dragging, tapping and keyboard editing share the original endpoint logic and clamp at the other endpoint. **Accept**, below the Range section, applies the draft while retaining the current content, key, spelling and practice settings; closing discards it. Staff content appears as independent Lines and Spaces buttons in one row, each with a notehead preview and inclusion checkmark. Both are enabled by default; opening an existing configuration preserves its content choice. Turning both off disables Accept and Save Preset with an explanation. A separate Key & Accidentals section offers No Key and Key. Key opens a modal grid with staff previews in a clef inferred from the endpoint clefs and compact major/relative-minor labels such as C/a and E/c♯. Choosing a tile enables that key in the draft; dismissing the key picker preserves the prior setting. No Key retains the chosen key for re-enabling. Opening Custom retains the current key for built-in, instrument, legacy saved, and version-2 custom presets. While Key is enabled, **On each note / Key Signature** chooses exercise notation. This display choice is independent of the pitch pool and is applied only on Accept or Save Preset; cancelling discards it. Sharp, Flat and Natural inclusion buttons sit in one row below the key choices, using the same light buttons, selection checkmarks and muted plus signs. These independently add spellings throughout the range, preserving the existing modifier semantics. A separate Clefs section shows Treble, Bass, Alto and Tenor as light tiles with staff previews, labels, checkmarks and muted plus signs. Practice clefs default to the union of the endpoint clefs and track endpoint changes until explicitly edited. Manual practice-clef selections survive subsequent endpoint changes and saved custom ranges retain them on reopening. Turning all clefs off disables Accept and Save Preset with an explanation. **Save Preset** opens a naming dialog with a generated editable name. A nonblank name is required; confirming creates and selects a new saved copy without overwriting another preset. Cancel returns to the draft. Saved presets are immediately available through My Presets in Practice, Challenge and Multi Player and survive reloads and backups when storage is available. Accept uses the draft for the current exercise without creating a named copy. Invalid drafts disable both actions with an explanation.

Endpoint clefs preserve pitch independently. Practice clefs initially follow the endpoint clefs, then retain explicit selections. Assign pitches to an enabled clef with the fewest ledger lines (then closest to staff center); apply Lines/Spaces in that clef. Clamp an edited endpoint at the other endpoint if it would reverse the range, including accidental changes; never move the opposite endpoint. Announce the limit, allow equal endpoints, and keep domain validation for invalid imported definitions.

Graphical endpoints are inclusive chromatic bounds within the selected written positions. For example, D4–D♯4 with Flat/Natural/Sharp includes D4 and D♯4, but not D♭4. With Key disabled, practice shows no key signature and uses the C-based answer layout; the selected major key is retained for re-enabling Key. B♯, C♭, E♯ and F♭ endpoints are offered only in keys that use them, to match the answer layout.

Implementation and browser evidence: [preset/configurator validation](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/validation/tunotes-configurator.md). Phase 3 introduced three named instrument levels; see [Phase 3 validation](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/validation/tunotes-stage3.md). Their ranges were later revised as described above.

Custom preset names default to a deterministic `<low>–<high> <Line|Space|Both> [in <key> major] [+ ♭ ♮ ♯]` label. Include the key only when Key is enabled, and only the explicitly enabled accidental modifiers in flat/natural/sharp order. For example: `D♭4–F♯5 Line in B♭ major + ♭ ♮ ♯`. The naming dialog starts with the generated name. Empty or whitespace-only names are rejected. Saved presets retain their names on selection and reload. Opening a new editing draft starts with a generated name; the optional save step can override it for the new copy. Practice and saved presets both use the resolved name.

### Practice feedback correction (2026-09-27)

Keep the tonic-anchored layout fixed and disable spellings outside the active pool for pointer and keyboard input. B♯, C♭, E♯ and F♭ appear only as second names, while a question needs them ([B08](pedagogy.md#behavior-catalog)).

Normal advances correct responses immediately and briefly reveals misses. Correct Only counts every submitted guess and resets streak on a miss, but retries the same note until answered correctly. Feedback still gates duplicate input; each retry gets a fresh prompt token. Live statistics show correct/attempts, accuracy, and current/best streak. Feedback is drawn over the staff without covering notation, fades independently of answer pacing, and clears on pause. The engine retains legacy delay/click support for stored formats, but these are not setup controls.

Where Chromatic Tug is the setup screen, [its guide](architecture/chromatic-tug.md#in-the-tunotes-workspace) decides where Start and the mode choices go. The rest of this paragraph is for the older range chooser. Setup uses the full card width, with equal-sized Choose Notes and Start buttons at the left and right ends of the toolbar. On phones (up to 760px), Multi Player uses a two-row, three-column toolbar: Choose Notes identifies the selected player and spans the left two columns above Copy to all players; Start round spans both rows in the right column. On wider screens, the player selector is a compact horizontal row above a full-width setup, without a sidebar; Choose Notes and Copy to all players sit on the left of a single toolbar row, with a compact Start round button aligned right as in Practice and Challenge. Start round retains its label and opens the next unconfigured player’s note chooser until every player has chosen notes. Throughout the note configurator, the title reads “Choose Notes for <Player>” in Multi Player, “Choose Notes for Practice” in Practice, and “Choose Notes for Challenge” in Challenge; the current step appears below it on sub-screens. The selected player appears as a compact pill with edit/remove controls and a dropdown arrow once there are at least two players. The dropdown provides player selection and ordering controls. A fixed-width + button remains beside the pill, disabled at the eight-player limit. Fullscreen appears at the upper right below the toolbar. Practice setup appears without a Practice settings tab. A Practice Mode section replaces the settings summary: Normal (the default, instant advancement) and Correct Only (retry a missed note until answered correctly). Auto Every offers 1–4 quarter-note beats at 30–150 BPM, initially four beats at 80 BPM. The inline controls show the written duration (quarter, half, dotted half or whole). Start and resume show the current pitch during a full count-in. The numbered beat counter and optional accented metronome follow the same pulse. Each prompt lasts its full written duration. Fresh input for the incoming pitch may begin up to half a quarter-note beat before the downbeat, including at the end of a count-in. An early match earns credit on the downbeat. A matching response to an unanswered current pitch takes priority. Any input method may retry until the boundary. A correct answer earns immediate feedback and locks the prompt. Expiration without success counts once as incorrect. Optional read-ahead previews the committed next pitch. Metronome and read-ahead default on. Prior delay/click preferences use Normal in this interface; Correct Only is retained. Adaptation is chosen in the range configurator; eligible presets automatically show their intro, with no separate adaptation or intro toggles. Challenge uses the same setup layout, with a Challenge Mode section offering Timed and Goal (formerly Target), plus disabled Correct Only marked Coming soon. In both Challenge and Multi Player, each compact Timed or Goal box shows its title above an underlined editable value followed by its unit (sec or notes). Editing either value selects that mode. Goal rounds use a fixed 120-second timeout with no editable timeout control; mode descriptions and scoring/round-detail controls are omitted. Timed scoring uses correct notes × accuracy, and Goal qualification uses 80% accuracy. Multi Player also uses an inline Multi Player Mode section with Timed, Goal, and disabled Correct Only marked Coming soon. The selector has Multi Player Mode and Play Style tabs. Play Style (formerly Play format) offers matching Pass and Play, Side by Side, and Head to Head buttons, with short hints inside each button: “Take turns,” “Sit together,” and “Face each other,” respectively. The tab-header hint and separate style-description paragraph are removed. There is no standalone Adapt Range option; adaptation is chosen in the note chooser. The player roster and per-player note selection are retained.

### Pause, corrections and results (Round 1C)

Practice and Pass and Play use the [pause surface](../src/apps/tunotes/ui/pause.ts) in the space vacated by the task. Keep the current pitch, chart and Auto Every preview out of sight. Manual pause moves focus to Resume and returns it to Pause on resuming play. Keep Finish or End round available. Challenge retains its own countdown, paused cue, unranked notice and notation focus. Paired games use one shared pause control for both seats. Teacher holds remain separate from these local controls.

The [feedback layer](../src/apps/tunotes/ui/answer-feedback.ts) uses the warm paper’s full-strength semantic inks. Normal practice and ordinary Challenge advance immediately, so “That was …” names the previous answer. Correct Only keeps the retry, and scored challenges never gain an answer hint through pause. Independent chart practice and Doghouse retain their persistent guidance. Preserve the active note or solfège system and the polite status channel. Corrections stay horizontal and opaque until replacement or expiry. Keep praise still across a prompt change unless it collides with the new music. Respect reduced motion. Feedback lifetimes do not set input locks or change deadlines.

The [results overview](../src/apps/tunotes/ui/results.ts) uses accepted attempts, including automatic expirations counted by Auto Every. With no attempts, show “No notes attempted.” and the existing retry and setup controls. Omit score, accuracy, streak and treat counts. Unplayed seats remain distinct. With attempts, preserve real zeros and mark partial rounds. An incomplete Goal shows time played, never time to goal. Qualification and ties remain engine decisions. A completed uninterrupted Timed round with attempts can rank at zero.

Run the [music paper check](../scripts/music-paper-browser-check.mjs) for contrast and clearance, [feedback check](../scripts/notes-feedback-browser-check.mjs) for changing staff sizes, [results check](../scripts/notes-results-browser-check.mjs) for recovery layouts and [Challenge check](../scripts/notes-challenge-browser-check.mjs) for timed zero versus no attempts. Also run the [classroom rehearsals](../classroom/README.md#run-locally) for shared chart feedback.
