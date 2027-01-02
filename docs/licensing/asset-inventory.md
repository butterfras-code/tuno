# Asset and ownership inventory

Historical baseline of `origin/dev` at `96637b6` and [design PR #122](https://github.com/butterfras-code/tuno/pull/122) at `a580aec`. Paths below are relative to the repository root. The [asset index](../../ASSET-LICENSES.md) describes current terms and the proposed review process. Findings are grouped by what a maintainer can change together.

## Home buddy illustrations (TUNODEVELO-212)

Justin chose to personalize the ten Official home illustrations and retain the hero. Codex adapted the [existing portraits](../../src/official/shared/ui/buddies.ts), drummer poses, classroom display, [launcher props](../../src/official/site/scenes.ts) and [printable badges](../../src/official/shared/ui/arcade-badges.ts) through SVG composition, framing and layering. No external references or new third-party assets were used. The existing GPL grant and source artwork uncertainties below remain unchanged.

## Transition review

Design baseline `22b8dd4` includes PR #124 via `819e55a`. Revision `64a679b` adds the [role register](../../src/shared/brand/artwork.json). It identifies replaceable inputs, all currently GPL-3.0-only. **No family has evidence sufficient to clear a separately restricted distribution.** Existing grants, third-party terms and unresolved inputs stay as documented below. Source identifiers are assessed separately under the [draft policy](../../TRADEMARKS.md).

| Official family and editable source | Current handling and action before separate terms |
| --- | --- |
| App names, six game labels, wordmark text and [install identity](../../src/shared/brand/install.ts) | Charter and Git establish project use. Review clearance, relevant territories and possible conflicting identifiers. Existing PNGs derive from the GPL Uno vector. Keep them GPL and retain the SVG source. |
| [Seven character drawings](../../src/official/assets/character/), companions, head, sleeping poses, costumes and squirrel | Check sketches, reference permissions, human authors and prior exports. Icons, class pause art and pose variants inherit unresolved derivation questions. Community uses Pip, a pause symbol and abstract player markers. |
| [Tuner poses](../../src/official/shared/ui/expectant-uno.ts), [beat dog](../../src/official/ui/beat-dog.ts), [drummer](../../src/official/shared/ui/drummer.ts), note catches and gestures | `3a61ed0` extends the drummer and `22b8dd4` moves shared rendering. Keep path morphs, authored sequences and runtime code under current terms. Evaluate any independent animation data separately. Preserve audio phase and gesture handling in public code. |
| [Launcher cards](../../src/official/site/scenes.ts), [landscape](../../src/official/site/landscape.ts), [badges](../../src/official/shared/ui/arcade-badges.ts), seasonal illustration and decorative tokens | Community replaces illustrated cards, landscapes and badges. CSS, controls, palettes and layout remain shared GPL material. Separate any future commissioned masters before importing. |
| [Rhythm Craft grids](../../src/official/apps/rhythm-craft/art/), [Yard Guard actors](../../src/official/apps/tunotes/ui/yard-guard-actors.ts), other game illustrations | Community provides geometric grids and actors. Tree, shed and other integrated scene drawings remain GPL in both editions. Review those mixed files, in-game effects and remaining decorative CSS before considering restrictions. |
| [Watch pictures](../../src/official/watch/thumbnails/) | Screenshots of the official app that [`npm run watch:thumbnails`](../../scripts/watch-thumbnails.mjs) takes from the running build. They contain Uno, Percy, Trooper, Daisy, Ollie, the Rhythm Craft crew, the yard and the Nunito fonts, and nothing from outside the repository. `start-practice.webp` shows the first step of a [lesson](../watch.md#lessons), with the ring that marks it, `tune-one-note.webp` shows the tuner's trail view with a held note out of tune during the Tune one note lesson, `set-your-beat.webp` shows the metronome controls during the Set your beat lesson, and `grand-tour.webp` shows Steph and Carl in their booth as they welcome everyone. The library at `/learn/` uses separate [episode covers](../../scripts/watch-covers.mjs) where available, including `tune-one-note.cover.webp` and `set-your-beat.cover.webp` composed from those stills and the existing Steph and Carl booth portraits. Justin specified the episode concepts, expressions and oversized crops. Codex composed the existing stills, booth, characters and game artwork, adapting the rope from Chromatic Tug. Following Justin’s feedback, Codex varied Carl’s expressions using the existing face rig and added motion lines to the matching tiles. No outside artwork or new permissions. They inherit the questions of the artwork they show. Community shows plain tiles and has no pictures. |
| Promotional masters, screenshots, tutorials and design studies | No distinct marketing pack cleared. Verify every included layer and publication permission before reuse. Exclude private evidence and third-party references from packs. |

Justin requested a neutral edition and continued visual development. Codex implemented the neutral vectors, geometric sprites and build adapters at `b00ef33` and `64a679b`, reusing the four-bar install study from `0c3d1ba`. Codex added firefly and snow layers to the existing illustrated cards at `c1f0ddc`, retaining the supplied foreground poses and pivots. These edits used code generation with no new imported images. No independent human authorship of the generated details is asserted. The project grant applies to the extent rights exist. Reviewers should record any subsequent human redrawing, arrangement or selection separately.

## Classic appearance

The [eight editable Classic drawings](../../src/official/assets/character/classic/) implement the existing character, launcher, badge and motion roles. Justin chose the original Classic Plus silhouette, specified the athletic proportions, folded ears, expression and activity poses, and selected the cream, plum and gold interface. Codex generated the vector paths and choreography from that direction and the private Classic studies, using the project's welcome and expectant drawings at `eceb200` as likeness references. The seated skull, chest, collar, blaze and legs follow the original Classic Plus study. Eye, muzzle, paw and ear details adapt the Polished study. The tap head and sleeping portrait derive from the seated drawing. The game badges reuse the existing game props. At Justin’s direction, Codex grouped the seated pupils with their highlights, animated anticipation and widened the jaw with a warmer interior and a higher bone contact point using the existing artwork.

No new third-party pictures, photos, video or fonts were imported. Private studies remain outside the checkout. These variants use the existing GPL-3.0-only grant to the extent rights exist. Human authorship of generated paths and clearance for separate licensing remain unverified. The community build substitutes Pip and the existing neutral artwork implementations.

## Evidence and limits

- [README](../../README.md), [charter](../charter.md), [dependency history](../dependencies.md), package metadata, [About](../../src/shared/ui/information.ts) and license commit `7a06a2c` support GPL-3.0-only for original project work. Preserve Justin Butterfras's notice and the tUno contributors notice in `src/apps/rhythm-walk/main.ts`.
- `git shortlog -sn 96637b6` shows 167 commits under Justin Butterfras and 96 under Justin. Both labels occur in the design delta. Names and Git authorship cannot establish identity, assignments, authorship of imported work or exclusive control. No general contributor assignment was located. Ask contributors and the maintainer for records before considering different terms.
- `git ls-files 'src/assets/*.svg'` counted 87 vectors before the official files moved to `src/official/`, plus two installation PNGs, two TTFs and two font notices in that tree. Beyond files, `rg -l '<svg|createElementNS' src -g '*.ts'` finds 29 modules and `rg -l 'keyframes|gradient\(' src -g '*.css'` finds nine stylesheets. These searches include functional drawings and miss procedural art. Inspect canvas, path data, pixel arrays, pseudo-elements, CSS URLs and data URLs too.
- `rg -l 'tUno|tuNotes|Uno234' src -g '*.ts'` finds 40 modules on dev. Check the HTML, build scripts, games, worker, docs and tests separately. Repeat against the integrated tree with `git diff --name-status 96637b6...HEAD` and inspect esbuild inputs and resulting bundles. Counts describe the baseline, not release gates.

## 1. Open-source functionality

| Area | Keep reusable and GPL-covered |
| --- | --- |
| Music, input and practice | `src/music`, shared audio, instrument ranges, fingering and teaching presets, pitch evidence, worklet timing, rhythm generation/counting/assessment and `src/apps/tunotes/ui/staff.ts`. Keep original notation paths available and check source citations such as UIL criteria in `rhythm-walk/shared/teaching-presets.ts`. No claim over musical facts or teaching methods. |
| Games and Class Mode | Keep rules, progression, scores, layouts, keyboard and pointer controls, accessibility, shared activity IDs, projector snapshots, QR joins, `classroom/worker.js` and room protocols usable without any particular illustration. Retain build tooling, tests and technical documentation. |
| Visual infrastructure | Keep responsive geometry, animation scheduling, reduced motion, hit targets, contrast, staff drawing, pixel primitives and media lifecycle in public code. Retain general-purpose mic/play/stop and instrument symbols where provenance permits. |

## 2. Existing artwork under the project grant

Treat original expression here as GPL-covered under the current grant. Separate questions about source identification from copyright in the drawings.

| Family | Provenance, coupling and next action |
| --- | --- |
| Uno and companions | `src/official/assets/uno-*.svg`, `yard-pack/`, `tempo-dogs/`, eyes-up squirrel variants, pitch and volume bones and tempo hint. Figma nodes and subsequent revisions are partly documented in [dependencies](../dependencies.md). Trace remaining variants to creators. Preserve pose geometry, IDs and gesture affordances in adapters. |
| Launcher and games | 21 `src/official/assets/launcher/` illustrations including seasonal variants. Inventory alongside `src/site/main.ts`, `shared/ui/arcade-artwork.ts` under src and game views. Map by activity ID and role. Keep existing variants available with their original terms. |
| Install and product identity | `src/official/assets/icons/app-icon.svg` wraps the approved Uno vector. Both PNGs are derived exports. Keep source and rasterization recipe together. Distinguish the charter's tuning-fork U concept from actual shipped artwork. Replace names, launch art and icons together when ready. |
| Project documentation | Review screenshots under `docs/{evidence,figma-review,screenshots,validation}`, design notes, README and specifications for depicted third-party layers, photos and personal information before promotional reuse. Preserve release evidence and original credit. |

## 3. Prospective candidates only

Consider separately managing genuinely new wordmark drawings, character models, independent illustrations, authored motion sequences, game badges, decorative environments and marketing masters. Review tUno, Uno, tool and game names as potential source identifiers independently. No existing file has been selected for restriction. Record sources, authors and permissions before importing new work. If a candidate incorporates GPL expression, keep that grant intact and review the combined work before promising other terms.

## 4. Independent rights and dependencies

| Input | Evidence and follow-up |
| --- | --- |
| Nunito and Nunito Sans | Local TTFs, two OFL notices and About disclosures. Check both notices with each distribution and retain upstream names and credits. |
| Photographs and references | Two personal collages removed from the current tree (previously in `docs/design/uno-reference/`) and the [ToneSavvy screenshot](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/rhythm/reference/README.md) are outside the project grant. Confirm photographer, reference, publication and adaptation rights. Keep them out of packs and distribution bundles. |
| Browser dependencies | esbuild output inputs in `dist/build-meta.json` and a separate launcher metafile show qrcode and dijkstrajs. Baseline minification lost source credits. [Build notices](../../scripts/browser-notices.mjs) include Arase, Day and Baldwin and MIT terms. Check credits and package paths on upgrades. @xmldom/xmldom is used by MusicXML tests outside these bundles. |
| Tooling | Review both lockfiles when distributing tools. Root dev dependencies also include jsQR, fake-indexeddb and QR typings. Classroom uses Wrangler for development and deployment. Check each upstream license before redistributing toolchains. See [provenance](../dependencies.md) for pitch-tracker revision and explicit reuse permission. No upstream license was found there. Preserve that evidence and confirm scope for additional imports. |

## 5. Mixed material and unresolved provenance

| Review surface | Split to investigate |
| --- | --- |
| Character rendering | `src/official/shared/ui/uno.ts` assembles specific SVGs. Separate the functional response to pitch, beat and gesture from poses, tail paths, costumes and expressive timing. Keep feedback equally legible with abstract cues. |
| Arcade | `src/apps/tunotes/ui/yard-guard-{actors,trees,scene,dog}.ts`, Yard Guard keyframes, Hot Dog views and projector CSS mix drawing, positioning, hit feedback and round state. In `src/apps/rhythm-craft/art/` inspect pixel-engine, crew, motifs, house, bed, food and toy separately. Keep puzzle semantics, sprite bounds and timing independent of pixel designs. |
| Classroom | `src/shared/classroom/activities.ts` couples names to stable IDs for Uno Says, Hot Dog, Mutt Merge, Yard Sweeper, Yard Guard and Rhythm Craft. `suite.ts` and `suite.css` couple the pause overlay and squirrel costumes. Audit projector, lobby, teacher, student and demo labels together. Keep pause, scoring and sharing operational without art. |
| Design PR #122 | Seven additions in `src/official/assets/character/`, inline Arcade badges, canvas yard/ground/shed/blanket, launcher scenes, theme registry, tuner morphs and beat dog are under active development. The branch retains the public grant. Check parent drawings, reference photos, path reuse and editable sources with designers. Keep published permissions intact. See [handoff](../architecture/branding.md#design-handoff). |
| AI and imported art | No reliable per-asset AI or human authorship record was found. Do not infer process from appearance or Git history. Ask for tool terms, inputs, human-authored sketches, selection, arrangement and revisions. For US review, [Copyright Office guidance](https://www.copyright.gov/newsnet/2025/1060.html) distinguishes human expression from prompting alone. Eligibility and rights in inputs need individual review. |

## Design revision notes

### Steph and Carl on air in Watch · 2026-12-30

Justin asked for the pair to announce each Watch demonstration from their booth, like commentators at a sporting event. Claude Opus 5.6 wrote the first [lines](../../src/official/watch/booth/commentary.json) from the two established personalities and added the banner under them, at Justin’s request in the style of a golf broadcast, as text and CSS over the existing [desk](../../src/official/watch/booth/desk.svg). The welcome and all the demonstrations now use a second script with acting directions from Justin’s planning session. Justin set the podcast premise, directed every scene and wrote many of the lines. Claude drafted the rest, and Justin reviewed them. Claude turned the directions into reactions from the existing poses. Five are poses the pair already had, seated, and looking down at the yard is the seated pose with new numbers. The raised paw of a protest moved into view. Justin chose and directed the sound of their [voices](../../src/official/watch/booth/voices.ts) by ear, a small soprano saxophone for Steph and a muted trombone for Carl. Claude wrote the synthesis, which the browser makes from plain tones and noise. Nothing is recorded or sampled. No artwork was added. No third-party material was used, and the existing grant applies.

For Justin’s December 30 review, Codex removed the loose cable under the desk and redrew the [house seen from the oak](../../src/official/watch/booth/oak.svg) to match the blue siding, dark roof and glazed doors of the existing [Sunny Yard](../../src/official/site/yard.ts). Both edits use the project’s own vector and canvas drawings. Codex refreshed the Grand Tour, timer and counting thumbnails with the [Watch screenshot script](../../scripts/watch-thumbnails.mjs) from the running Official edition. No outside artwork or new permissions were needed. The existing grant applies.

### Steph and Carl · 2026-12-29

Justin specified one selectable practice pair, the two commentators’ personalities, their
backyard show *Down with Dogs*, the high five and the airborne chest bump. The
[editable figures and motion](../../src/official/shared/ui/squirrels/index.js) are
original code-drawn vectors by Claude Opus 5.6 with Codex direction, integration and
revision. The shoulders, paws, eyes and tail roots changed after comparison with the
existing cast and a separate Gemini character study. Codex wrote the
[booth and exchanges](../../src/official/watch/booth/scene.ts) from Justin’s premise
and suggested dialogue. New imagery includes the oak, microphone stands, headphones, desk and snack shelf,
the acorn reward, paws wrapped around the existing drumsticks and tools, and the
[overhead Trail pair](../../src/official/ui/tuner-art.ts) drawn in SVG by Codex.
Earlier project references include the squirrel badge, Eyes Up
art, *Meanwhile Upstairs*, the two existing art families and Daisy’s drawing helpers.
Keep the studies, photos and review sheets outside both builds and the source archive.

In the December 29 revision, Justin annotated the Workshop frames, chose the
cheek-to-cheek tuner pose and the Sway and Patty-cake motions, and supplied
Gemini’s written suggestions on anatomy and silhouette. Codex redrew the skulls,
ears, eyes, tails, forepaws and seated legs in the editable vectors, revised
the choreography and changed the view from the oak to look down on the yard.
Steph now tosses the acorn underhand and Carl peeks as it passes.
The Workshop dial is original SVG. The marked screenshots remain private
review material. No new third-party artwork or license terms were added.

In a second review, Justin flagged the house perspective, the acorn exchange, Carl’s
balance and the Super ending. Codex redrew the [cottage](../../src/official/watch/booth/oak.svg)
in SVG, planted Carl’s weight over his feet, and animated two answering tail flicks
and a shared laugh. Three small leaves drawn from the project’s oak motif fall
behind the pair. The acorn remains in the toss study and the practice reward.
Justin requested a larger pair in UnoMet and a perch wherever the dogs have a bed.
Codex drew the [branch](../../src/official/shared/ui/squirrels/branch.ts) in SVG using
the booth oak’s palette and tucked the tails up for the metronome frame. On January 1,
2027, Justin reviewed it and asked for the branch to bounce on accented beats; Claude
added that motion. No new external assets or permissions were involved.

On December 30, 2026, Justin asked for the generic squirrels in Yard Guard to become
Steph and Carl. Claude posed the [existing figures](../../src/official/shared/ui/squirrels/perch.js)
on the branch with larger heads, flatter paint and a heavier outline, and used
Steph for the squirrel in the Yard Guard badge. The earlier squirrel drawings were
removed from both places. No outside reference or artwork was used.

On December 31, 2026, Justin asked for a separate generic squirrel for everyone who
arrives after Steph and Carl. Claude drew [the plain squirrel](../../src/official/shared/ui/squirrels/stranger.js)
from scratch as original vector paths in project code, with its own silhouette, markings
and colors. Nothing was traced, and no outside reference or artwork was used. The
existing GPL grant applies.

Posture, face, paw and movement references only, with no tracing or embedded photos:
[Berea College](https://forestryoutreach.berea.edu/the-center/the-forest-is-their-home/mammals/eastern-gray-squirrel/),
[Tennessee Wildlife Resources Agency](https://www.tn.gov/twra/wildlife/mammals/medium/eastern-gray-squirrel.html),
[Hunt et al. on leaping](https://news.berkeley.edu/2021/08/05/leaping-squirrels-parkour-is-one-of-their-many-feats-of-agility/),
and photographs on Commons of [sitting](https://commons.wikimedia.org/wiki/File:06-06-100002squirrel.jpg),
[crouching](https://commons.wikimedia.org/wiki/File:1,_Bad_squirrel_by_davidjoyner.jpg),
[profile](https://commons.wikimedia.org/wiki/File:2,_Bad_squirrel_by_davidjoyner.jpg),
[resting](https://commons.wikimedia.org/wiki/File:Coast_watch_(1979)_(20471450838).jpg),
[feeding](https://commons.wikimedia.org/wiki/File:Curious_Squirrel_DSCN.jpg)
and [a front view](https://commons.wikimedia.org/wiki/File:Door_Is_Open.jpg).
Proportions are stylized estimates. The project’s existing GPL-3.0-only grant remains
in place. Final design approval, rights in the individual AI-assisted contributions
and any separate permission to redistribute reference materials remain unverified.
No separate licensing is proposed.

On 2026-12-12, Justin Butterfras directed two refinements to existing project artwork. Codex assisted by editing the drawing and animation code and checking rendered frames. Revision `6c496ac` follows `a580aec`. Both changes retain the existing project grant for official distribution. No third-party artwork was added in this revision. Earlier source authorship, permissions and AI use remain open where indicated above. These notes document the edits only.

- **Sleeping scene, Christmas Blanket.** Justin specified that the far hem should disappear behind Uno. The editable canvas paths in [blanket.ts](../../src/official/site/blanket.ts) wrap his [sleeping pose](../../src/official/shared/ui/uno/story/stills.js). Keep the visible hem separate from the closed plaid silhouette. Both use the sleeping pose’s local coordinates. The scene is static.
- **Metronome tap feedback.** Justin specified a slight dip toward the hand with the head shape preserved. [beat-dog.ts](../../src/official/ui/beat-dog.ts) wraps the [welcome pose](../../src/official/assets/character/uno-welcome.svg) group `#head` in `#beat-nod` with a 50% 77% pivot. Keep `#muzzle` and `#smile` together and the collar fixed. Reduced motion skips the dip. The tap still sets BPM and the tempo display provides feedback.

Both render from editable sources at runtime. No raster exports are required. Run `npm run dev` and inspect `/arcade/?theme=wonderland` and `/tempo/`. The [animation check](../../scripts/animation-browser-check.mjs) verifies the head proportions after a build.

### Eye corrections · 2026-12-27

The maintainer requested eye-only corrections that preserve each buddy’s design. Codex adjusted catchlights, pupil placement, iris edges and lid clipping in the existing project vectors and Classic catch animation. This includes the earlier [choir SVG](../../src/official/resources/classic/sing-the-songs-of-your-people.svg). The approved replacement PDF and its derivatives are unchanged. No new artwork, outside references or permissions were introduced. The existing grant and provenance limitations still apply.

### Paw placement, gait and moving highlights · 2026-12-27

Justin requested canine joint and paw corrections that keep each buddy recognizable. He supplied two illustrated anatomy guides for direction on weight, taper and forward toe placement. Their authorship and reuse terms are unverified. No guide image was traced or included in the project.

Codex assisted with the existing project paths, joint calculations, timing and rendered comparisons. The revisions cover the official character, launcher, Yard Pack and install drawings, Storybook departures, Tug, Classic celebrations, the tuner, Rhythm Craft crew and the studio delivery study. The dog changes keep the existing coats, faces and collar designs. All five Classic figures adjust the reflections during an upward glance. Ollie's limb artwork and motion are unchanged.

The two install PNGs were regenerated from the edited vector using the [existing rasterization recipe](../dependencies.md). The comparisons stay outside the checkout. These changes use the existing project grant and establish no additional permissions.

### Practice buddies · 2026-12-13

The practice buddies depict Justin Butterfras’s real dogs. Justin supplied personal photographs, directed the iterative character studies in ChatGPT, selected the likenesses and poses, and approved the six Storybook drawings.

| Stage | Source and use | Distribution |
| --- | --- | --- |
| Photographic references | Justin’s personal references informed the likenesses, including Daisy’s markings and the labeled [Classic Yard Pack](#classic-yard-pack-for-yard-guard) references. | Keep photographs and private evidence outside the checkout and both editions. |
| AI-assisted concept artwork | The intermediate ChatGPT studies include six private PNGs showing Percy, Trooper and Daisy in welcome and expectant poses. | Exclude studies from the source tree, builds and public review materials. |
| Production illustrations | Codex used the selected studies and existing Uno pair as visual references to implement editable SVG paths and inspect rendered sizes. Justin directed the revisions described below. | The official edition uses these SVGs, the Classic Yard Pack and their pose adapters. The [community build](../architecture/branding.md#design-handoff) substitutes Pip and neutral artwork. |

**Maintainer confirmation · 2026-12-13.** Justin confirmed that the reference use, AI-assisted development and distribution of the resulting official tUno illustrations under the [existing GPL-3.0-only grant](../../ASSET-LICENSES.md) were authorized. This records his confirmation for the project. It makes no claim about who took each photograph, ownership of individual AI outputs or rights to redistribute private inputs separately. The existing licensing and branding arrangements are unchanged.

Percy keeps his spotted tongue and offers a paw, Trooper keeps both paws down and looks up through dark eye markings, and Daisy changes her ear angle and neck extension above a purple harness. No third-party artwork was separately imported.

| Character | Welcome | Expectant |
| --- | --- | --- |
| Percy | [Welcome](../../src/official/assets/character/percy-welcome.svg) | [Expectant](../../src/official/assets/character/percy-expectant.svg) |
| Trooper | Replaced 2026-12-25 by [his own figure](../../src/official/shared/ui/trooper/) | Replaced |
| Daisy (not shown since 2026-12-26) | [Welcome](../../src/official/assets/character/daisy-welcome.svg) | [Expectant](../../src/official/assets/character/daisy-expectant.svg) |

Justin requested a second pass to preserve head volume across poses, broaden Percy’s chest and paws, shorten Daisy’s neck, enlarge her head by about 8% and soften the shading. Codex revised the contours and gradients, differentiated Daisy’s seated build from Trooper’s and compared both poses in measured metronome and tuner frames.

The SVGs are the editable masters. Each ID starts with the dog and pose. Left and right refer to the viewer. Each `data-pivot` gives x and y in the group's own coordinates before its transform. Keep the source viewBoxes paired with Uno's corresponding poses. Justin also requested a longer, less rounded muzzle for Percy. Codex adapted private instances of the approved art and the Classic Yard Pack for the [practice roles](../design/yard-and-uno.md#selectable-practice-buddies), including the grounded Classic portraits, moving paw and ears, beat tail and drum grips. The [portrait role](../../src/shared/brand/artwork.json) has a neutral substitute. After Justin flagged detached, blunt metronome tails, Codex drew individual tapered outlines (`buddy-tail.ts`, removed 2026-12-27) for Percy's broad sweep, Trooper's turned tip and Daisy's finer curve. The renderer uses the welcome coat and fold gradients or the corresponding Yard Pack tail colors. The hip joint sits behind the seated drawing in the metronome's 320-unit coordinate system. At Justin’s request, Codex shortened the visible metronome sweep of Daisy’s tail by about 30% and connected her shoulder straps and girth band to the back contour. The Classic harness adjustment applies only to the practice instance. No new external sources or permission changes.

After Justin flagged the shoulder position in Percy's paw lift, Codex redrew the Storybook foreleg and adjusted the private Classic practice pose using the existing Percy vectors. At Justin’s direction the far shoulder and chest share a continuous outer contour. The forearm turns at the elbow, with a separate wrist turn in Storybook. No external references or changes to permissions.

Justin supplied a private photo of Daisy and requested her small white forehead mark and white tail tip in both families. Codex drew the markings as local SVG paths in the Storybook masters, Classic practice instances and moving metronome tail. The photograph is excluded from the repository and review materials. The confirmation above covers use as a visual reference. The photographer and any separate redistribution rights remain unverified. Codex also adapted the existing three mouths and eye groups to the renderer's catch target, including editable mouth interiors and tongue shapes in the [pose adapter](../../src/official/shared/ui/buddy-pose.ts). Yard Guard's source artwork and the existing grant are unchanged.

### Storybook Percy revision · 2026-12-20

Justin Butterfras supplied the Percy handoff, drawn with AI assistance from his private Labrador photographs, earlier concept illustrations and his direction on build, muzzle, ears, amber eyes, orange collar, spotted tongue and polka-dotted plush pig. Justin approved the v4 wrestling motion and requested local integration and visual review. He directed a planted seated wag, a left-facing body and a shorter paw offer led by the shoulder and elbow. The original review package, photographs and private evidence stay outside the repository.

Codex adapted the supplied vectors and motion equations into the [editable seated drawing](../../src/official/assets/character/percy-expectant.svg), [pose and jaw](../../src/official/shared/ui/percy-pose.ts) and [articulated tail](../../src/official/shared/ui/percy-tail.ts). On December 21, 2026, Codex refined the [offered foreleg](../../src/official/shared/ui/percy-paw.ts) from the maintainer’s shoulder, wrist and weight-transfer direction, retaining the previous corrected version for local comparison. No new external references or permissions were introduced. The shared tUno bone and reward clock are unchanged. The [delivery](../../studio/characters/delivery.mjs) and [v4 wrestling scene](../../src/official/shared/ui/percy-wrestle.js) were local Workshop adaptations only (see the next entry for the scene’s later use). See the [assembly and review notes](../design/companion-motion.md#storybook-percy). Existing community roles continue to use neutral art.

The earlier authorization above covers the existing practice family. No additional third-party artwork was identified in the handoff. Ownership of individual AI outputs, photographic rights and independent rights in the toy design have not been verified. This records the requested local review. No separate licensing, change to the current GPL grant or publication is authorized by this record.

### Percy's nap and figure · 2026-12-26

The maintainer asked for Percy to be brought up to the standard of Uno and Trooper, starting with a nap. Claude wrote [his figure and acting](../../src/official/shared/ui/percy/) as code-generated vector paths over eight private studies. The sitting pose starts from the points of the editable [seated drawing](../../src/official/assets/character/percy-expectant.svg) recorded above. The lying and sleeping poses are new. The maintainer accepted the sleeping pose, asked for a slim collar and a small tag with a P in every pose, sent back four versions of the movement for the way his chest and body changed size and his forelegs moved, and approved the eighth. For the app Claude added the offered paw, open mouth, biscuit and greetings in the same drawing, following the poses he already had. The maintainer reviewed those additions in the app artwork on December 26, 2026 and accepted them. The plush pig is the one from his [wrestle](../../src/official/shared/ui/percy-wrestle.js), and the ink, curve and limb helpers are Uno's and Trooper's. No photograph, third-party artwork, font or runtime dependency was used. The community edition is unchanged. The existing GPL-3.0-only terms apply, and the open questions in the Percy entry above apply here too.

### Daisy's figure · 2026-12-26

The maintainer asked for Daisy to be redrawn from photographs to the standard of Uno and Trooper. Claude wrote [her figure and every scene](../../src/official/shared/ui/daisy/) as code-generated vector paths over a series of private studies.

- **Sources.** The maintainer supplied three private photographs and three private videos of Daisy as likeness and movement references, a shop picture of her flamingo toy, and four pictures of other dogs in beds. The dogs in beds were used only for how a paw and wrist rest on the edge of a bed. No photograph was auto-traced or embedded. For her three-quarter metronome body, Claude read outline positions by eye from an enlargement of one of those photographs with a grid over it, then adjusted and simplified them. All of it stays outside the repository and the builds.
- **Human decisions.** The maintainer directed her character, the boxy muzzle and dingo look, the daisy tag with a D, the fit of the harness and waist, the size and plainness of the toy, the anatomy of her legs and paws, and the slant of her eyes. The maintainer approved the sitting pose for now and accepted the nap. The maintainer accepted the running, and Daisy's own person approved the likeness. The maintainer then asked for a three-quarter metronome pose and a side-to-side tail, then sent back the flat dark shape under her chest and a head that sat off her neck, and then a gap under her belly and a far hind leg that turned inward and made her hips look crooked, and then a fold that looked like a cushion under her. The maintainer accepted the corrected pose as final, and accepted the drumming, Rhythm Craft and Yard Guard scenes. The maintainer agreed the outline of her quiet minute, reviewed stills and a clip of the minute and of her being petted, and asked for both to go into the app.
- **AI assistance.** Claude drew all shapes and motion. The drum, sticks and arms are Trooper's, moved to a [shared file](../../src/official/shared/ui/storybook/drum-kit.js) without changing his drawing.
- **Third parties.** The flamingo is modeled on a commercially sold plush toy. The drawing is simplified and carries no brand or label. Rights in the toy's design have not been checked. The photographers, and any rights in the reference pictures, are unverified.
- **Permissions.** The existing GPL-3.0-only terms apply. No font or runtime dependency was added, and the community edition is unchanged. The earlier Storybook drawings of Daisy stay in the repository.

### Super celebrations · 2026-12-24

Justin asked for a longer Show & Tail celebration using Percy’s approved pig wrestle and Uno’s existing board catch. Claude moved the v4 scene from the Workshop to the [official runtime](../../src/official/shared/ui/percy-wrestle.js) without changing a drawing or its timing, and wrote the [sequencing](../../src/official/shared/ui/signature.ts). The [community version](../../src/shared/brand/community/signature.ts) rearranges the existing Pip and star shapes. The Celebrate and Super buttons use two new geometric line icons in [the board icon set](../../src/board/ui.ts): a dog treat, and the same treat with six rays. Justin asked for the treat and the step up; Claude drew both paths from scratch. Both editions share them. No new character art, external source or permission. This is the scene’s first use in a student-facing build, so the open questions in the Percy entry above apply to it and publication still needs Justin’s approval.

### Paw-sition Practice, formerly Fingering Explorer · 2026-12-29

Justin requested an Arcade sandbox for orchestral strings. Codex composed its [badge](../../src/official/shared/ui/arcade-badges.ts) with the existing listening portrait, theme-aware frame and a new code-drawn four-string violin. The [community launcher](../../src/shared/brand/community/launcher.ts) uses a quarter-note symbol. Both use the existing game badge role. No third-party artwork or separate grant was supplied. Existing project terms and uncertainties about the underlying portrait and AI-assisted contributions apply.

### Shared illustrations through `22b8dd4` and the practice fit pass

Justin directed the setting, Uno’s likeness, game-specific expressions, paw grip and drum contact, and reviewed the poses. Codex assisted with SVG and canvas implementation, motion, responsive placement and frame checks. This records direction and implementation, without attributing authorship of each underlying drawing. Earlier contributors, reference rights and earlier AI involvement remain unknown where the evidence above is incomplete. This pass imported no third-party artwork. These are revisions to the existing project assets under the current grant.

| Role | Editable sources and derivation | Registration and motion |
| --- | --- | --- |
| Rhythm guide and pad response | [Drummer](../../src/official/shared/ui/drummer.ts) derives from [welcome](../../src/official/assets/character/uno-welcome.svg). Hide `forelegs` and `haunches`, then draw the arms, paws, sticks and snare. The launcher retains its single static beat. | [Wrist origins](../../src/official/shared/ui/drummer.css) are (91,97) and (228,106) in the drawing. Each grip turns with its stick. Only the shaft foreshortens. The pad turns +121° and −106° to contact at 27% of 185 ms. Justin requested alternating strokes with independent recovery. Codex adapted the existing choreography using Web Animations. Uno’s right (`.stick-up`, viewer left) leads, then his left (`.stick-down`). Each `.shaft` shortens to 52% in transit. The shared `.drum-strike` follows the active tip. Reproduce both sets of frames with `node scripts/drummer-browser-check.mjs` after building. No new third-party material or licensing change. |
| Practice companion and reward | [Assembly](../../src/official/shared/ui/expectant-uno.ts) uses [expectant](../../src/official/assets/character/uno-expectant.svg), [sit pretty](../../src/official/shared/ui/sit-pretty.ts) and the sleeping pose in [bed](../../src/official/assets/character/bolster-bed.svg) at `#sleeper`. [Note companion](../../src/apps/tunotes/ui/notes-uno.ts) substitutes the resting pose and prefixes paint servers per instance. | [Motion](../../src/official/shared/ui/expectant-motion.ts) rotates `expectant-head` around (729,634) and the chin around (694,591). Keep the tail rooted in the haunch. The reward lands at (649,577) and the [preview](../../src/apps/tunotes/ui/note-preview.ts) uses (649,585) inside `.notes-gesture`. |
| Six Arcade game marks | [Badge drawings](../../src/official/shared/ui/arcade-badges.ts) adapt welcome’s `head`, `ears`, `eyes` and `smile` for listening, hurrying, sniffing and inspecting. Yard Guard uses the expectant profile and a clipped jaw. Mutt Merge uses illustrated music tiles. | Static portraits turn at (292,313) in the welcome assembly. The barking head turns at (725,576). Keep the badge crops independent of the live rigs. |
| Landscape backdrops | [Landscape](../../src/official/site/landscape.ts) composes [yard](../../src/official/site/yard.ts), [meadow](../../src/official/site/ground.ts), [shed](../../src/official/site/under.ts) and [blanket](../../src/official/site/blanket.ts) from editable canvas paths. These depict the owner-described yard, timber and concrete supports, moonlit window and tartan folds. | Static scenes share the header edge and canvas extent. Basking Uno and Trooper, resting Uno and sleeping Uno are separate image inputs on the launchers. Practice supplies its own interactive character. |

On 2026-12-25 the maintainer asked for the old sleeping Trooper to be removed from the home page yard. Claude drew a [new sleeping pose](../../src/official/assets/character/trooper-yard.svg) as code-generated vector paths, directed by the maintainer's review notes and privately supplied photographs of Trooper used as pose and likeness references. Leg lengths and joints follow Trooper's seated study drawing. No photographic pixels or third-party artwork are included. The file is an export of the study described next and can be edited directly.

On 2026-12-25 the maintainer asked for that Trooper to replace the older Storybook drawings everywhere he appears. Claude wrote [his figure and scenes](../../src/official/shared/ui/trooper/) as code-generated vector paths over a series of private studies. The maintainer directed proportions, leg anatomy, face, eye placement, gait, sleeping pose and each performance, chose among variants, and supplied photographs and videos of Trooper as likeness, pose and motion references. Those references stay private and outside the repository. No photographic pixels or third-party artwork are included. The earlier `trooper-welcome.svg` and `trooper-expectant.svg` were removed. Classic Trooper, the printed coloring pages and the community edition are unchanged. The pixel crew's Trooper was recolored to match. Existing GPL-3.0-only terms and uncertainties about AI-assisted contributions continue to apply.

Rebuild with `npm ci` and `npm run build:official` using the pinned Node version. No separate export or Studio runtime is needed. Review the launcher, Arcade, Counts, Perform and note preview with `npm run dev:official`. Preserve the source groups and anchors when replacing a drawing. Keep transport, reward eligibility and note selection outside the illustration modules.

### Classic buddies · 2026-12-27

On 2026-12-27 the maintainer asked for the Classic buddies to be brought up to the standard of the Storybook ones while keeping the Classic style. The [five figures](../../src/official/shared/ui/classic-pack/), with their seated, begging, sleeping and metronome drawings and the movement between them, are code-generated vector paths.

- **AI assistance:** GPT-6.3 (Astra) drew and animated the figures. Claude wrote the briefs, reviewed each round and wrote the shared [host](../../src/official/shared/ui/classic-pack/host.js), the bone and the fish.
- **Sources:** the project's own earlier Classic artwork and its Storybook figures. The private photographs of the animals were not given to the drawing model for this work. No third-party artwork was imported.
- **Human decisions:** the maintainer chose the direction between the old Classic look and a more realistic one, corrected head shapes, muzzles, chests, necks and coat detail over several rounds, and approved the poses and then the movement. The metronome tails and the way the figures fit each screen came after that approval.
- **Uncertain:** nothing further is known. The work falls under the [current GPL grant](../../ASSET-LICENSES.md) like the art it replaces, and is official-edition character art that could be licensed separately later.

The [five super toasts](../../src/official/shared/ui/classic-pack/toasts/) were added the same day: Uno's biscuit, Percy's pig, Trooper's wiggle, Daisy's zoomies and Ollie's tiger. GPT-6.3 (Astra) drew and animated them from these figures, after the ideas of the project's own Storybook performances. The maintainer approved the stills after one round of corrections, asked for less swing to the left from Trooper, and accepted the films. Claude wrote the briefs, reviewed the stills, framed the performances for the app and made Uno's biscuit start off screen. No photographs or third-party artwork were used. Their terms and their possible separate licensing are the same as for the figures.

Also on 2026-12-27 the maintainer asked for a T on Trooper's tag and a collar with an O for Ollie, in both looks. Claude drew them as code. The teal and cream were Claude's choice.

They replace the Classic drawings in the tuner, tuNotes, Show & Tail, UnoMet, Yard Guard and the picker. The Uno234 drummer, the Rhythm Craft crew and Uno's Classic scene pictures are unchanged.

### Classic Yard Pack for Yard Guard

The maintainer selected Percy B, Trooper A and Daisy B for Classic and Yard Guard, directed the build and expression refinements, and specified Trooper's crossed resting paws. Codex authored and refined the SVG contours, pose layers, local pivots and line drawings using the named active and resting pack art, privately supplied labeled likeness references, and the Classic Plus study for visual comparison. The drawings were constructed from paths without photo tracing. No photos, private reference material, study files or new third-party artwork are bundled. Justin confirmed reference use for these drawings in the [practice buddy record](#practice-buddies--2026-12-13). Photo ownership and independent reuse permissions remain unverified. Keep that evidence private. The existing project grant remains unchanged.

The editable [Yard Pack files](../../src/official/assets/yard-pack/) are the source. Each dog's active and rest pair replaces the corresponding artwork at the same path. The line variants and Percy profile are standalone derivatives for future reference. No export step is needed. See the [registration and review notes](../design/yard-and-uno.md#classic-yard-pack). The existing [community substitution](../../scripts/brand.mjs) maps this family to the neutral player. Storybook Uno, Sunny Yard's sleeping Trooper and Rhythm Craft's pixel crew retain their separate sources and provenance.

## Decisions before separation

1. Justin and contributors should confirm chain of title, third-party permissions, publication history and which identifiers actually indicate source. Review possible conflicting names and jurisdictions with counsel.
2. Counsel should assess derivation, independent distribution versus a combined work, source obligations for embedded or generated artwork, and any proposed terms for delivery, caching and redistribution.
3. Engineering should verify editable sources and build instructions, independent hosting, notice coverage and equal functionality using the [migration plan](../architecture/branding.md). Record review outcomes per family before changing terms.

## Teacher Resources and coloring collection

The maintainer supplied and approved the packet, 12 individual PDFs, WebP thumbnails and descriptive inventory in `tUno-Coloring-Resources.zip` for official distribution. The initial import preserved the supplied artwork, text and pagination. The inventory adds the packet hash and records the larger preview paths and dimensions. Codex used [Poppler and Pillow](../../scripts/prepare-coloring.py) to check the pages and produce lossless grayscale print previews from the individual PDFs. The initial import used the supplied illustrations. Earlier authorship, AI involvement, fonts, reference permissions and third-party provenance of the supplied exports have not been independently established.

The maintainer directed a happy Uno carrying sheet music below the four tools. Codex adapted the existing welcome and Classic seated drawings in `src/official/site/scenes.ts` with a hand-positioned SVG score behind the muzzle, preserving the original poses and pivots. Classic layers the forelegs behind the score. No new external artwork or private studies were imported. The community launcher provides a neutral symbol and omits this collection. The existing GPL grant remains unchanged. This record does not establish separate licensing rights.

### Six additional Classic sheets

The maintainer selected the six completed pages from the local tUno Printable Coloring Book project for inclusion. The supplied production record identifies Classic Uno, the Classic Yard Pack, squirrel and launcher props at `665e7a5` as likeness references. It reports AI-assisted illustration using Gemini Nano Banana 3 from local reference renders, followed by Lanczos scaling, sharpening and ink cleanup. No private photos or outside illustrations were reported. Independent rights in the generated art remain unverified. Keep the existing project grant and [Nunito](../../src/assets/fonts/nunito-OFL.txt) and [Nunito Sans](../../src/assets/fonts/nunito-sans-OFL.txt) notices.

The earlier SVG layouts at [4bdb624](https://github.com/butterfras-code/tuno/tree/4bdb624eed4154447a3b443d2b968ee48f356db1/src/official/resources) contain the previous artwork and packet sources. They correspond, in order, to Classic 01–04, 06 and 07 in the source manifest. Use the repository fonts with `rsvg-convert --format=pdf` for layout revisions. The supplied six-page packet was assembled with Ghostscript. Codex preserved the individual PDFs, six-page packet and WebP thumbnails byte for byte, mapped the manifest to the public catalog and prepared print previews. The original record flags the snare grip, stand crossing the score and Percy's missing tongue spots for possible polish. No artwork changes were made. Unfinished designs and private references remain outside the repository.


### Classic coloring revisions and unified packet

The maintainer specified the six scenes, the individual dogs' features, corrected grips and instruments, and the original twelve pages' typography and footer. Codex used OpenAI image generation with renders of the project Classic seated, drumming and playing Uno, the three Yard Pack poses, the earlier six-page contact sheet and the approved book as references. A second pass adjusted Daisy's mallets and ears, Trooper's markings, the controller and game tiles. No external illustration, private likeness photo or additional font was imported.

The black contours were traced from those purpose-made illustrations with Potrace. Codex added editable SVG details for the snare score, valve tubing and harness and set the page furniture using the approved Letter layout and Nunito. The [previous collection](https://github.com/butterfras-code/tuno/tree/bf35a8af12cf3b5d229db456a9ce2436c1fc282e/src/official/resources) remains in Git history. The instrument designs are simplified illustrations and have not had independent musician or classroom review. Existing project and font terms continue to apply. Separate rights in AI-assisted revisions remain unverified.

### Current seven-page collection

The maintainer supplied and approved `tUno-Revised-Coloring-Pages-v2.pdf` for the first two sheets, *Internalizing the Pulse* and *The Choir Sounds Better With All the Parts*. These PDF pages supersede the earlier SVG versions described below. Codex split the file and rebuilt the packet and previews with Poppler and Pillow. The revisions’ underlying sources, AI involvement, third-party references and separate permissions remain unverified. The existing project grant applies.

#### Internalizing the Pulse

The maintainer replaced the xylophone scene with a study of steady beat, chose the title and specified that Daisy’s head and tail should follow the metronome’s pendulum. OpenAI image generation used renders of the project’s [seated Daisy](../../src/official/assets/yard-pack/daisy-line.svg) and [begging pose](../../src/official/assets/yard-pack/daisy-beg.svg) as character references. Codex selected a rightward swing, a wind-up metronome, a braided rug and matching motion lines. At the maintainer’s request, a second OpenAI image edit widened the view, placed the smaller metronome on a low table and showed Daisy watching from the floor, using her approximate 25-pound size for scale. Codex traced the black contours with Potrace. The [editable sheet](../../src/official/resources/classic/daisys-xylophone-garden.svg) retains the prior ID for existing links. No external artwork or private photographs were used. The existing project grant applies. Separate rights in this AI-assisted artwork remain unverified.

#### Sing the Songs of Your People

The maintainer supplied the title, the ensemble singing prompt and the idea of a shared lined bubble above a simple stage. OpenAI image generation used project renders of Uno’s welcome portrait and the Yard Pack’s Percy, Trooper, Daisy and Ollie as likeness references. Codex specified the six singers, including a squirrel with an acorn, the individual expressions, stage and curtains. Codex traced the line art with Potrace, completed the stage edges and drew the shared bubble with one tail per singer and four handwriting lines in the [editable sheet](../../src/official/resources/classic/sing-the-songs-of-your-people.svg). The sheet uses the existing Nunito layout. No outside images or private photos were supplied. The existing project grant applies. Separate rights in the AI-assisted illustration remain unverified.

#### Ollie’s Revenge

The maintainer supplied the finished [Ollie’s Revenge PDF](../../src/official/resources/coloring/pdf/ollies-revenge.pdf) for the collection. This PDF is the master for the page, including its custom footer and scales book. Codex preserved the supplied file byte for byte, rendered the gallery images with Poppler and Pillow and added the sheet to the combined packet. An earlier concept used OpenAI image generation with the maintainer’s Ollie reference and the project’s Uno portrait. The final PDF’s derivation, use of AI and separate reuse rights have not been independently established. The existing project grant applies.

#### Dynamic Differences

The maintainer supplied Dynamic-Differences-v2.pdf as the [finished page](../../src/official/resources/coloring/pdf/dynamic-differences.pdf). Codex preserved the PDF byte for byte, rendered the gallery images with Poppler and Pillow and appended the page to the packet. The source artwork, third-party references, AI involvement and separate reuse rights remain unverified. The existing project grant applies.

#### A Real Page-Turner

The maintainer supplied [A Real Page-Turner](../../src/official/resources/coloring/pdf/a-real-page-turner.pdf) as a finished PDF. Codex kept the original file unchanged, used the printed title for the gallery, rendered previews with Poppler and Pillow and added the page to the packet. The artwork’s origins, third-party references, AI involvement and separate reuse rights remain unverified. The existing project grant applies.

#### Stage Fright

The maintainer supplied `Stage-Fright-Wings.pdf` as the finished [Stage Fright page](../../src/official/resources/coloring/pdf/stage-fright.pdf). Codex replaced the rolling case with a director’s chair, added straight curtain ropes, a callboard, brick details and a floor line using OpenAI image generation and PDF drawing tools at the maintainer’s request, retained the original page outside the backstage edit, wrote the gallery description, rendered the preview and thumbnail with Poppler and Pillow, and appended the page to the packet with pdfunite. The artwork’s underlying sources, AI involvement and separate reuse rights remain unverified. The existing project grant applies.

#### Meanwhile, Upstairs...

The maintainer chose the upstairs squirrel podcast, title, banner, calls to action and musical interruption from below. OpenAI image generation produced the scene from text without supplied third-party artwork or private photos. Codex traced the illustration with Potrace and added the approved footer, project paw mark and Nunito lettering in Coloring Studio. The [SVG master](../../src/official/resources/classic/meanwhile-upstairs.svg) includes outlined lettering. Export it with `rsvg-convert -f pdf` at its native Letter size. The [approved PDF](../../src/official/resources/coloring/pdf/meanwhile-upstairs.pdf) was appended to the packet with pdfunite. Poppler and Pillow generated the gallery images. The existing project grant applies. Separate rights in the AI-assisted illustration remain unverified.

## Worksheet prototype (#177)

The [header strip](../../src/official/assets/worksheet-poses.png) contains three equal square cells, ordered listening, drumming and carrying manuscript paper. After the maintainer spotted an extra leg in the first study and preferred Warm, the revised strip uses head-and-collar portraits. The maintainer specified the three actions, expression, collar, markings, minimal ink and clear writing area. OpenAI image generation produced this new black-and-white strip using the project’s [Uno welcome pose](../../src/official/assets/character/uno-welcome.svg) and the *Uno’s Backyard Drum Solo* coloring proof from #150 as visual references. The coloring proof is separate work in progress. No external character references were supplied. Approval of the new likeness, authorship and separate permissions for the underlying art remain unverified. Keep the existing GPL terms and review before separate licensing or publication.

[Worksheet layout](../../src/worksheets/layout.ts) selects the cell, draws the outlined paw and typesets the wordmark in the project’s Nunito. Regenerate all three cells together on white with clear gutters and preserve the 3:1 strip geometry. Community replaces the role with [Pip](../../src/shared/brand/community/pip.svg) and uses neutral copy.

### Show & Tail classroom display

The maintainer named the product and chose Uno looking out of a display. Codex adapted the face and folded ears from [Classic Play Time](../../src/official/assets/character/classic/play.svg) and drew a teal monitor, glass, shoulders, collar and paws as editable paths in the [official SVG](../../src/official/assets/character/show-tail.svg). The [community SVG](../../src/shared/brand/community/display.svg) uses the same new display frame and the existing neutral Pip design. The artwork is static. No outside illustration or new permission is involved. Existing character provenance and GPL terms remain unchanged. The unused seated concept stays outside the distributed assets.

### Teacher Resources shortcuts

The maintainer requested four distinct badges and retention of the paper-delivery pose. Codex composed [editable SVG scenes](../../src/official/shared/ui/arcade-badges.ts) from the existing Arcade disc, welcome and Classic portraits. The note sheet, drum and sticks, manuscript and pencil, crayons and partly colored puppy are new code-drawn props. Both placements use the same theme-aware badge renderer. The hero reuses the existing delivery drawing unchanged. Community builds use neutral [launcher tiles](../../src/shared/brand/community/launcher.ts) for the three available worksheet modes. No new third-party references or permission grants. Existing project terms and uncertainties about AI-assisted contributions still apply.

### Rhythm Craft construction buddies · 2026-12-14

As part of the Rhythm Craft C2 Foreman's Workshop redesign, the maintainer directed unboxed construction poses for the four selectable practice buddies (`Uno`, `Percy`, `Trooper`, `Daisy`) wearing a fitted hard hat and holding project-matched tools (wooden hammer, measuring tape, wrench, carpenter pencil) between the jaws. Gemini assisted with SVG composition in [construction-buddy.ts](../../src/official/apps/rhythm-craft/construction-buddy.ts), deriving directly from the existing editable Storybook welcome SVGs (`uno-welcome.svg`, `percy-welcome.svg`, `trooper-welcome.svg`, `daisy-welcome.svg`) and Classic/Yard Pack SVGs (`classic/sit.svg`, `classic/happy.svg`, `yard-pack/*-beg.svg`) by inserting code-drawn vector hard-hat and tool groups inside the existing head/jaw layers. No third-party artwork or external references were imported. Community builds substitute the neutral geometric emblem in [craft-buddy.ts](../../src/shared/brand/community/craft-buddy.ts) via the `game.craft.buddy` role in [artwork.json](../../src/shared/brand/artwork.json). Existing GPL-3.0-only terms and uncertainties about AI-assisted contributions continue to apply.

On 2026-12-25 the maintainer reported that the wrench did not read as a real tool. Claude redrew its vector paths in the same file as a combination wrench with an open jaw and a hex ring. No external reference was imported.

### Rhythm Craft rolled blueprint · 2026-12-27

- **Source.** [listen-view.ts](../../src/apps/rhythm-craft/listen-view.ts) holds two small pixel grids, the coil at each end of the roll and the rays around a found note. The paper, strap, colors and the lasting gold bar, diamond and frame are CSS in [listen.css](../../src/apps/rhythm-craft/listen.css). It is application code shared by both editions, with no brand role.
- **Human decisions.** The maintainer asked for a rolled blueprint, paper texture, a gentle listening light and a golden reveal in the workshop's pixel style. The maintainer then asked for lasting gold marks, with a gold underline for rhythm and a gold notehead for pitch. The finished drawing awaits the maintainer's review.
- **AI assistance.** Claude designed and wrote both grids and the motion. The found gem is the existing Decor material icon.
- **References.** None beyond the project's own artwork. No photograph, third-party art, font or dependency was used.
- **Permissions.** Existing GPL grant. Not proposed for separate licensing.

### Rhythm Craft Perform icon · 2026-12-28

- **Source.** [perform-view.ts](../../src/apps/rhythm-craft/perform-view.ts) holds one 10 by 10 pixel grid, a finger pressing a pad, colored in [perform.css](../../src/apps/rhythm-craft/perform.css). It is application code shared by both editions, with no brand role. The Perform screen reuses the existing construction buddies and material icons unchanged.
- **Human decisions.** The maintainer asked for a discoverable Perform action in the workshop's identity. The finished drawing awaits the maintainer's review.
- **AI assistance.** Claude designed and wrote the grid.
- **References.** None beyond the project's own artwork. No photograph, third-party art, font or dependency was used.
- **Permissions.** Existing GPL grant. Not proposed for separate licensing.

## Ollie, selectable practice buddy

Justin requested both families for Ollie, his friend Chris's brown tabby. Justin confirmed that Chris supplied the private photos specifically for use as references for Ollie’s tUno artwork. Justin selected the Classic and Storybook concepts and requested editable artwork. OpenAI image generation produced the concept studies. Codex authored the SVG paths and motion bindings with the existing buddy assets as style and rig references. The green eyes, striped tail, forehead markings, extended paw and box pose draw on those references. No photographic pixels or embedded raster images are included.

- Classic sources in `src/official/assets/yard-pack/` include ollie-beg, ollie-rest, ollie-box and ollie-play.
- Storybook sources in `src/official/assets/character/` include ollie-welcome, ollie-expectant, ollie-rest, ollie-box and ollie-play. These SVGs are editable masters. Keep the eye groups, muzzle, jaw, paw, ears and tail IDs intact. The Storybook reward point is (-21, 31) in head space.
- Box and play are spare expressions. The selectable buddy uses existing roles and the community edition retains its neutral replacements.

Permission to use the photos as visual references is confirmed. Keep the photos and concept studies private. The existing artwork license remains unchanged.

### Anatomy review · 2026-12-15

At the maintainer’s request, Codex adapted the supplied Ollie v4 horizontal wag to tuck the curled tip behind the torso during the side change. Codex also rounded the eye patch inside the existing [Moderato Mutt badge](../../src/official/assets/tempo-dogs/mutt.svg) to preserve a two-ear silhouette. No additional reference material was used. The existing provenance and permissions above still apply.

After the maintainer identified a second mouth in Ollie’s happy pose, Codex revised the Storybook expectant and play vectors. The open mouth now meets the base of the nose and replaces the closed smile. The existing catch target and Classic artwork are unchanged. No new sources or permission changes.

### Rehearsal board

The maintainer requested the existing cast behind teaching tools and as the focus of a full-screen celebration. Codex assisted with the original line icons in [board controls](../../src/board/ui.ts), the CSS rays, notes and confetti in [celebration styles](../../src/board/cast.css), and [pose sequencing](../../src/board/cast.ts). These use local SVG path commands, type and CSS geometry. The existing welcome, rest, expectant and beat drawings and their joint and mouth anchors are unchanged. Community builds use the existing neutral feedback and pulse renderers. No external art, character reference, pig animation or new third-party permission was introduced. The current GPL-3.0-only grant and existing uncertainties about AI-assisted authorship remain unchanged.

### Speedy Squirrels classroom emblem

`src/official/assets/character/squirrel-badge.svg` is a new, editable SVG composed with Codex assistance for the approved classroom team identity. The existing Yard Guard squirrel supplied the warm coat, profile tail and palette reference. The owner requested clearer eyes and a larger, friendly silhouette alongside the five unchanged buddy portraits. New curves, teeth and ear shapes were authored directly in SVG. No external asset, font or photograph is embedded. The community role uses the existing Pip symbol. Same project GPL grant, pending final maintainer art review.

## Double sharp and double flat

The teacher requested engraved double accidentals. Claude Code wrote the two paths in [staff.ts](../../src/apps/tunotes/ui/staff.ts) and the two-glyph text font [accidentals.ttf](../../src/assets/fonts/accidentals.ttf), generated by [accidental-font.py](../../scripts/accidental-font.py). The double flat repeats the project's own flat path. The double sharp is a new cross with square tips, one staff space tall, following ordinary engraving proportions. No outline was copied from a font. The font file is named tUno Accidentals. The style sheet assigns it to the Nunito families for these two characters only, and the Nunito files are unchanged. Same project GPL grant, pending final maintainer art review.

### Entry Ticket

Justin requested the Entry Ticket and approved its dashed notehead for a wrong answer. Claude wrote the ticket line icon in [board controls](../../src/board/ui.ts) and the paper, stub and notched edge in [ticket styles](../../src/board/ticket.css) as CSS geometry, for both editions. The staff, answer bones, instrument icons and buddies are the existing drawings listed elsewhere here. No third-party reference was used. The mock-up’s bite is a placeholder and is not in the app; its drawing needs Justin’s approval.

## Show & Tail musical stamps

The teacher requested engraved notation for both editions. Codex extracted thirteen unmodified outlines from Steinberg Media Technologies GmbH’s [Bravura OpenType font](https://github.com/steinbergmedia/bravura/blob/master/redist/otf/Bravura.otf) (SHA-256 `cdf0f893ee1fdb64b7f6713d71ee0dcfc349c0ac01429a8e451b01a9e79f5f3b`). The outlines in [stamp-paths.ts](../../src/board/stamp-paths.ts) retain the [SIL OFL 1.1 and copyright notice](../../src/assets/fonts/notation-OFL.txt), also available in the app. Bravura is a reserved font name. No replacement font is distributed. The character artwork and its existing grant are unchanged.

To regenerate, load the matching OTF with Python fontTools TTFont. For each codepoint in order (U+E050, U+E062, U+E05C, U+E1D2 through U+E1D8, then U+E262, U+E260 and U+E261), create a fresh SVGPathPen with the font glyph set, draw the glyph identified by getBestCmap() into it and use getCommands() as the corresponding path. Keep the original y-up coordinates and 250 units per staff space. Codex implemented anchoring, ledger placement and the palette separately.

### Chromatic Tug local study

The maintainer supplied the Chromatic Tug reference (snapshot 8f6287c) with editable Percy geometry. The requested placement on the left, braced stance, jaw anchor and layered rope informed the official tug pose. The drawing faces right after mirroring. Codex adapted the supplied rig, scoped its IDs, and connected the scene to range controls. The revision restores the supplied idle and reaction choreography and adds procedurally drawn highlights, twists and six colored strands following the jaw-to-handle curve. Codex implemented these details from the maintainer’s direction and reference. Following the maintainer’s marked poses, Codex placed the visible orange band and gold tag under Percy’s jaw. The cheek and ear hide the upper strap as he braces. Codex also adjusted the torso shading, gaze and tail tip using the supplied artwork. The maintainer requested a movable rope end with a knot or handle. Codex drew an original SVG loop with a knotted binding and ribbed grip for both editions, using the existing braid colors and theme accents. Following the maintainer’s refinement brief, Codex replaced the grip with a circular SVG toy using repeated twisted strands, a bound joint and an upright number. The existing theme landscape fades into a quieter ground behind the unchanged pose with a procedural contact shadow. At the maintainer’s request, Codex animated the colored strands toward the handle and added a soft glow using the same SVG paths. [The preview notes](../architecture/chromatic-tug.md) cover pose and integration boundaries. Community uses the existing Pip asset. No reference fonts, yard or third-party illustrations were imported. Original authorship, earlier AI assistance, reference permissions and separate licensing clearance remain unverified. Review before publishing. The existing GPL grant is unchanged.

### Practice result screen

The matching result screen adds two small drawings: a rope loop around a note that slipped, in [`outro-score.ts`](../../src/apps/tunotes/ui/outro-score.ts), and gold sparks when the rope catches both offers, in [`round-outro.css`](../../src/apps/tunotes/ui/round-outro.css).

- **Source.** Both are project code. The loop reuses the colors and layers of the Chromatic Tug rope. The flying notes are a text character.
- **Human decisions.** The maintainer chose the design from playable studies and directed the loop, the gold in place of a rainbow and the hidden catch.
- **AI assistance.** Claude wrote the path and style code.
- **References and permissions.** No photograph, third-party artwork, font or runtime dependency was added. The existing GPL grant applies. The screen shows the existing Percy and Pip tug drawings.

### Ollie seated revision · Pass H

Justin selected the two Buddy Studio interpretations and approved the later Storybook ear overlap and exposed dark Classic tail tip. The [official seated rig](../design/ollie.md) derives from the earlier Ollie studies above. Codex assisted with the editable vector construction, procedural anatomy, expression interpolation, local transfer and suite choreography. The existing tUno bone, drum, hat and tools are reused. No additional third-party art or private reference files were imported. The earlier paw-offering and fixed Storybook contact notes describe the legacy drawings. The new contact follows the evaluated mouth. Existing GPL terms and the recorded reference permissions remain unchanged. Separate licensing was not assessed.

### Ollie at rest

Justin requested current-family artwork for inactive practice tools. Codex drew the [curled bodies, folded paws and ringed tails](../../src/official/shared/ui/ollie/sleep.js) using the project's Pass H tabby markings, colors and contour weights. The head, whiskers, closed eyelids and Storybook paint definitions come from the existing rig. Stopped UnoMet retains the seated drawing for tap tempo. No additional photographs, third-party assets or license changes. The new sleeping compositions await visual review.

### Ollie's bow, beat and sardine · 2026-12-29

The maintainer chose the blue and orange plaid bow in a supplied Joytale product screenshot and requested a whipping tail, alternating paws starting on screen left with a satisfied expression, a head and shoulder accent and a sardine for the regular toast. Codex drew [the bow](../../src/official/shared/ui/ollie/collar.js) as tapered checks, adapted the existing Classic fish into [a sardine](../../src/official/shared/ui/ollie/sardine.ts) and animated the existing rigs. The retail image was a visual reference only. It is outside the repository and rights to it are unknown. The existing project grant is unchanged. Separate rights in the AI-assisted work are unverified.

The maintainer identified the inverted forehead marking in a screenshot of Classic Ollie. Codex redrew the project’s tabby stripes as an upright M across the character poses, tuner and tiger. The maintainer also asked for a slimmer band and a small O tag below the bow. Codex adapted the original cream tag and drew its ring under the knot. No outside artwork was added.

The maintainer requested simpler Storybook shading and a higher wrist roll over planted toes. Codex used the project’s Percy and Daisy portraits as shading references, simplified Ollie’s existing coat and foreleg bands, and cleared the crown around the M. The original eye colors and existing grant remain in place.

### Ollie's daydream

The maintainer asked for a Super celebration in which Ollie sits up, turns into a tiger twice his size, roars, and shrinks back mid-roar, surprised that it did not last. Claude wrote [the tiger](../../src/official/shared/ui/ollie/tiger.js), [the timing](../../src/official/shared/ui/ollie/dream.js) and [his faces](../../src/official/shared/ui/ollie/dream-poses.js).

- **Source.** Original vector paths in project code. The tiger's outlines start from [Ollie's own](../../src/official/shared/ui/ollie/outlines.js), read from the seated rig. His open mouth is new and drawn to fit that rig.
- **Human decisions.** The maintainer set the story and the tiger's size, asked earlier for the message to follow the animation, reviewed the stills on December 26, 2026 and approved the film the same day. They set aside an earlier idea with a ball of yarn, which is not in the project.
- **AI assistance.** Claude drew the tiger, wrote the change between the two animals and proposed the look at his paws and the timing.
- **References and permissions.** Thumbnails of tigers in a public image search were looked at for general anatomy. Nothing was traced, copied or saved to the project. No photograph, third-party artwork or font was added. The existing GPL grant applies.
- **Revision, December 30, 2026.** The maintainer asked for the collar at his neck and for a larger message during the roar. This replaces the message that followed the animation. Claude raised the tiger's collar and bow and set the words beside or above him. No outside artwork was used.
- **Revision, December 31, 2026.** The maintainer asked for the collar a little lower. Claude moved it down in the Storybook and Classic tigers. No outside artwork was used.
- **Correction.** One neck stripe in [Storybook.svg](../../src/official/shared/ui/ollie/Storybook.svg) reached just past his outline. Its top edge was moved in.

## Uno Practice and Classic B · U8A

The owner approved the U7.2 private study for integration and directed a production review before any merge. The official [editable geometry and motion](../../src/official/shared/ui/uno/) derive from the project's existing Uno Practice artwork, owner-directed private vector studies and the existing practice reward. The owner chose the three-quarter likeness and Balanced Classic proportions and directed corrections to the profile, chest, collar, wrists and tail marking. Codex assisted with SVG construction, expressive motion, production adaptation, comparison renders and tests. The [role map](../design/uno.md) identifies retained illustrations and adaptations.

The delivered paths, paint servers and local timing functions are project artwork. This transfer adds no external illustration, font or runtime dependency. No Penpot export, photograph, study history or review media is included. Earlier reference permissions and independent authorship have not been independently reverified. Approval covers incorporation in this official review branch. The existing GPL grant remains in effect. The proposed separate treatment of character artwork and choreography still requires the maintainer's licensing decision.

## Uno Storybook identity · U9C

The maintainer chose the Moderate facial planes, revised soft near ear, slight turn B for UnoMet and established C for Practice. D and Practice anchor the likeness. Classic B retains its approved design. These choices supersede the previous frontal instrument drawing. Production validation and release approval are separate.

The official [head, planes and ear paths](../../src/official/shared/ui/uno/) adapt the project's private U9B vector work and the preceding U7.2 body and bed. The owner's descriptions, annotated direction and private likeness references informed the drawing. Codex assisted with path construction, interpolation, instrument framing, the Tune bed adaptation and tests. No private image, design file, study runner, external illustration or new dependency is distributed. The earlier provenance uncertainty and existing GPL grant remain unchanged. Any separate licensing of the artwork or choreography needs an explicit maintainer decision.

## Uno Storybook figure · December 24, 2026

The maintainer accepted a redrawn Storybook Uno on December 24, 2026 and asked for it to replace the U9C head and U7.2 body wherever Storybook Uno appears. Classic, the app and navigation icons, the pixel crew and the printed collections are unchanged.

- **Source.** The [figure, performances and stills](../../src/official/shared/ui/uno/story/) are hand-written SVG path code. They keep the project's earlier Uno face as their starting point and replace his body, limbs, tail, mouth and motion. The game controller, dial, music stand, sheet music, snare, hard hat, tools and scenery are the project's existing artwork.
- **Human decisions.** Over 21 private rounds the maintainer directed likeness, proportions, skull and jaw structure, foreshortening, the sit-pretty wrists, gait, biscuit and pacing, and approved each performance.
- **AI assistance.** Claude wrote the path construction, animation functions, production adaptation and tests under that direction.
- **References.** The maintainer supplied private photographs and two private videos of Uno for proportion and gait. They were studied by eye and by measurement. None of them, and no crop, overlay or tracing file, is in this repository. General public material on canine posture and gait informed anatomy and was not copied.
- **Later revision.** On December 24, 2026 the maintainer chose a smaller head and, from annotated direction and side-by-side drawings, a new barking mouth. Both are edits to the same path code with the same AI assistance. No new reference or source was added. On December 25, 2026 the maintainer noted that his tail joined him too low, and Claude redrew every sitting tail from the end of his spine. The same day Claude found, and the maintainer asked to fix, a square block of shade that showed on his throat when he lifted his head. The shade and the edge of the white throat were reshaped in the same path code.
- **Permissions.** The code is distributed under the existing GPL grant. No font, external illustration or runtime dependency was added. Authorship of the earlier Uno face carries the uncertainty recorded above. Separate licensing of the character or choreography still needs an explicit maintainer decision.

On the same day the maintainer asked for the three home page poses to be redrawn because his body still looked tubular. `lounge.js` was rebuilt against private photographs of him lying down, compared by overlay outside the repository. The velvet pillow is new project artwork, prompted by a private photograph of him asleep with his chin propped up. Claude wrote the path code. The photographs stay private.

This removed `uno-basking.svg`, `uno-resting.svg`, `uno-sleeping.svg` and the U9C path modules. `uno-welcome.svg` stays as the source of the install icons. `uno-expectant.svg` still supplies the coordinate space for the other buddies.

## Fingering warm-up hand · December 25, 2026 · awaiting approval

The maintainer chose the four-note warm-up from a private mockup and asked for its plain hand diagram, not a character.

- **Source.** [warm-up-hand.ts](../../src/apps/tunotes/ui/warm-up-hand.ts) draws a palm-down hand from strokes, positioned by the app's own pad layout. It lives in application code and both editions share it.
- **Human decisions.** The maintainer asked for a simple diagram under the pads. **The final look has not been approved.**
- **Use.** None since December 26, 2026. Every instrument now starts from the student's own hand. The file is kept, and removing it is the maintainer's decision.
- **AI assistance.** Claude wrote the path code.
- **References.** None. No photograph, tracing, third-party art, font or dependency was used.
- **Permissions.** Existing GPL grant.

## Resting-hand setup · December 26, 2026 · direction approved

- **What changed.** The warm-up and the Move my hand screen start from the student's own resting hand, for every instrument. The drawn hand above is no longer shown.
- **Human decisions.** After trying the warm-up on a phone the maintainer wrote: “I like it and it should replace fit to my hand everywhere and be the primary input configuration experience.” The Adjust step and the wording added since then have not been reviewed.
- **Source.** Rings, round valves and dashed trails are plain CSS and SVG shapes in [hand-stage.ts](../../src/shared/input/hand-stage.ts) and its stylesheet. Uno's poses are the existing ones.
- **AI assistance.** Claude designed and wrote them. No photograph, third-party art, font or dependency was used.
- **Permissions.** Existing GPL grant.

## Tuner street and gauges · December 26, 2026

The maintainer settled a new Tuner look over four rounds of private prototypes and asked for both views to be built.

- **Source.** [tuner-art.ts](../../src/official/ui/tuner-art.ts) holds new SVG path code for the houses, mailboxes, bushes, tree, fence, blue house, gloved hand, paw print, treat and the small dog seen from above. The blue house follows the one in the project's Sunny Yard background, and the treat follows the existing biscuit. The [dial](../../src/ui/tuner/dial.ts) and [street layout](../../src/ui/tuner/trail.ts) are application code shared by both editions. The [community version](../../src/shared/brand/community/tuner-art.ts) is a separate set of plain shapes.
- **Human decisions.** The maintainer chose the head tilt and the paw trail from several directions, asked for the sidewalk, houses, blue house at the center, leash and gloved hand, set their sizes and places, and had the dog from above made smaller, simpler and shorter in the ear. A glove was chosen so that no person is drawn.
- **AI assistance.** Claude wrote the path code, layout and motion under that direction.
- **Tone's strip.** Also on December 26, Claude laid the dial's scale flat for the [small tuner in Tone](../../src/ui/tuner/strip.ts). It reuses this section's house, paw print and marker, with no new drawing or reference. It replaces the bone marker there. The maintainer approved a picture of it and asked for the buddy to sit beside it on computers as well as phones.
- **Later revision.** The same day the maintainer asked for Ollie to be drawn from above and for smaller paw prints. Claude wrote his path code from the project's existing Ollie drawings, with no new reference.
- **Trail redrawn.** Later on December 26 the maintainer asked for a cuter Uno from above and for storybook scenery. Claude wrote new path code for the dog and its walk, five houses, mailboxes, bushes, a tree, a picket fence, tufts, flowers and sidewalk slabs. They replace the first dog and scenery. Uno's markings follow the project's existing drawings. The maintainer approved a finished picture of Uno from above and one of the whole Trail in the Sunny Yard before either was built in.
- **Approved.** On December 26, 2026 the maintainer reviewed pictures of Percy, Trooper, Daisy and Ollie from above, and of Trail's evening, winter and Classic colors, and approved them. The same day they approved pictures of the other buddies' framing in the dial and the dial's evening, winter and Classic colors.
- **References.** None beyond the project's own artwork. No photograph, tracing, third-party art, font or dependency was used.
- **Permissions.** Existing GPL grant. Not proposed for separate licensing.

## Zoomies (TUNODEVELO-150)

The [Arcade badge](../../src/official/shared/ui/arcade-badges.ts) reuses Uno’s hurrying portrait in both illustration families. The track, speed lines and checked flag are new inline geometry. The [race and podium](../../src/apps/tunotes/ui/zoomies.ts) reuse the existing buddy portraits. The community edition uses the neutral flag tile and Pip. The maintainer specified a four-lane dog race and illustrated podium. Codex composed the badge and layout in code, with no outside art or reference images. Existing source permissions and the current GPL grant apply. Separate rights in the new arrangement have not been assessed. Codex added a small CSS stride and a finish podium with full portraits, pennants and place ribbons using the same approved artwork. No new character drawings or external sources were used.

## Trombone position indicator · December 26, 2026

Justin requested a small moving slide for keyboard and touch. Codex wrote the schematic SVG paths in [trombone.ts](../../src/apps/tunotes/ui/trombone.ts) and [CSS movement](../../src/apps/tunotes/ui/trombone.css) for both editions. The bell stays fixed while the outer slide travels. The existing instrument picker icon was inspected for context. No path data was taken from it, a photograph or the educational charts. The graphic uses simple tubing, a bell flare and a brace. It is a functional input indicator under the existing project terms. No separate licensing or independent rights clearance is claimed.

## The dig's yard · December 28, 2026 · awaiting approval

The maintainer asked for cinder block borders, a plywood roof and other dogs giving Uno dirt to climb out on.

- **Source.** [ground.ts](../../src/apps/rhythm-walk/dig/ground.ts) draws the plywood, cinder blocks, soil, paw-dug tunnels and heaped dirt from new SVG path code. The mound on a buried note is a small drawing in [dig.css](../../src/apps/rhythm-walk/dig/dig.css). It is application code shared by both editions.
- **Characters.** The approved digging and kicking films below replace the temporary portraits. The community edition uses Pip.
- **Human decisions.** The maintainer chose the roof, the blocks and the friends' help. They confirmed Daisy and Trooper as the helpers for now, one on each side of the hole. Daisy sits on the left and Trooper on the right. Neither portrait is mirrored, so Daisy’s tag stays readable. **The maintainer has not reviewed the look.**
- **AI assistance.** Claude wrote the path code and motion.
- **References.** A private draft made by the project's planning session. No photograph, tracing, third-party art, font or dependency was used.
- **Permissions.** Existing GPL grant. Not proposed for separate licensing.

## Uno234 digging animals · approved December 28, 2026

Justin approved the four stills, the two final films and their use in the dig. This approval does not change the GPL grant or resolve the existing rights questions. Codex integrated Claude’s drawing code and prepared a WebP sheet from the small poses. No private reference material is included.

Regenerate the sheet and frame coordinates with `node src/official/shared/ui/dig/render.mjs` using the project’s Playwright Chromium. The [renderer](../../src/official/shared/ui/dig/render.mjs) uses the approved paired film, the solo Uno cycle for side tunnels and both kicking films. For the working poses the app mirrors only Trooper, adds flying dirt and moves the pair together on the existing hop. There is no new climbing pose.

At Justin’s request, Codex reused the seated Storybook practice portraits between actions, mirroring seated Uno to face right and Trooper to face away from the hole. Daisy stays unmirrored. Percy and the pile remain in place during side trips. These frames use the same sources and permissions as the existing portraits and films.

### Uno digs in Mutt Merge · approved December 30, 2026

- **Source.** [bury.webp](../../src/official/shared/ui/dig/bury.webp) is the approved solo Uno cycle from [uno-film3.mjs](../../src/official/shared/ui/dig/uno-film3.mjs), rendered again at twice the size by [render-bury.mjs](../../src/official/shared/ui/dig/render-bury.mjs). There is no new drawing of Uno. The soil, holes and mounds are CSS in [double-whole.css](../../src/apps/tunotes/ui/double-whole.css), shared by both editions. The pile of treats repeats the existing treat from [tuner-art.ts](../../src/official/ui/tuner-art.ts), or the Community star. The maintainer asked for the pile and has not reviewed its look. The eighth rest and tied notes are new SVG path code in [double-whole-symbol.ts](../../src/apps/tunotes/ui/double-whole-symbol.ts).
- **Human decisions.** Justin approved the digging cycle for Uno234. For Mutt Merge they asked for a graphical, game-like way to show that rests can be filled. Reusing the dig was Claude's proposal. After looking at the build, Justin chose to keep it on December 30, 2026.
- **AI assistance.** Claude wrote the renderer, CSS and path code.
- **References.** None beyond the project's own artwork.
- **Rights.** The open questions in Uno's existing inventory entries apply here too.
- **Longa and maxima, December 30, 2026.** Claude drew both as plain geometric paths in [double-whole-symbol.ts](../../src/apps/tunotes/ui/double-whole-symbol.ts), from Justin's description: a hollow square notehead with a stem down from its right side, and the same notehead stretched wide. They are historical notation signs. No font, manuscript scan or other drawing was copied. Both editions share them.

### Uno digs with his front paws, u1

- **Sources.** Approved Storybook Uno code on `origin/dev` at `0d57bf48`: gradients, profile head, bone lengths, trunk outline, collar and tail (`uno/story/trot.js`, `profile.js`, `tail.js`, `figure.js`). No photograph or video was opened for this picture.
- **Derivation.** The head and tail are the approved drawings. The trunk is his nose-down walking outline, turned about his hips as one solid piece. All four legs are posed from his own bone lengths. The dirt was drawn for this picture in the style of the approved kicks.
- **Human decisions.** Justin asked for Uno to dig with his front paws and, after approving Daisy, asked for this next. Justin approved this still on December 28, 2026.
- **AI assistance.** Claude wrote the vector paths as code.
- **Third parties.** No stock image, font or outside artwork is in the drawing.
- **Rights.** The open questions in Uno's existing inventory entries apply here too.

### Percy tosses the dirt up, p1

- **Sources.** Approved Storybook Percy code on `origin/dev` at `0d57bf48` (`percy/figure.js`), and the approved Uno, Daisy and Trooper stills in the scene. No photograph or video was opened for this picture.
- **Derivation.** This is his approved jointed figure, posed. His solid ribcage tips back from the hips, one front leg lifts, his head turns up and his tail rises. His upper lip is redrawn over the handle. The spade and dirt are new.
- **Human decisions.** Justin suggested Percy in the hole with a shovel, throwing the dirt up. Holding it in his teeth and the ledge were Claude's choices. Justin approved this still, and Percy joining the hole, on December 28, 2026.
- **AI assistance.** Claude wrote the vector paths as code.
- **Third parties.** No stock image, font or outside artwork is in the drawing.
- **Rights.** The open questions in Percy's existing inventory entries apply here too.

### Daisy kicks dirt in, k1

- **Sources.** Approved Storybook Daisy code on `origin/dev` at `0d57bf48`: palette, ink, head, bone lengths, two-piece body, harness, tag and tail (`daisy/run.js`, `daisy/head.js`, `daisy/figure.js`, `daisy/ink.js`). One private video of Daisy running, supplied earlier by Justin, was looked at for this picture. It was not traced, embedded or copied here.
- **Derivation.** The head and tag are the approved drawings, unchanged. The body, harness and front legs are adapted from her running code and posed for this picture. Both back legs are redrawn whole from her bone lengths. The dirt is the spray from the approved Trooper kick. The figure is not Trooper's.
- **Human decisions.** Justin asked for the friends to kick dirt in with their back legs and, after approving Trooper, asked for Daisy next. Justin approved this still on December 28, 2026.
- **AI assistance.** Claude wrote the vector paths as code.
- **Third parties.** No stock image, font or outside artwork is in the drawing.
- **Rights.** The open questions in Daisy's existing inventory entries apply here too.

### Trooper kicks dirt in, k2

- **Sources.** Approved Storybook Trooper code on `origin/dev` at `0d57bf48`: palette, ink, profile head, bone lengths and tail (`trooper/figure.js`, `trooper/profile.js`, `trooper/walk.js`). Private photographs and videos of Trooper, supplied earlier by Justin, were looked at for build and markings. None was traced, embedded or copied here.
- **Derivation.** The head is the approved profile head. The collar, coat shapes and leg shading are adapted from the standing pose. The body, all four legs, the tail position and the dirt were posed and drawn for this picture.
- **Human decisions.** Justin asked for the friends to kick dirt in with their back legs. Justin approved this still on December 28, 2026.
- **AI assistance.** Claude wrote the vector paths as code.
- **Third parties.** No stock image, font or outside artwork is in the drawing.
- **Rights.** The open questions in Trooper's existing inventory entries apply here too.

### Uno digs right, Percy sits on the pile, film 2

- **Sources.** The approved stills Uno u1 and Percy p1 and the Storybook code they use, on `origin/dev` at `0d57bf48`. No photograph or video was opened for this film.
- **Derivation.** Both figures are posed over time by their stills' own drawing code. The dirt is drawn for this film in the same style.
- **Human decisions.** Justin asked for Uno to dig to the right and for Percy to be behind him, screen left, slightly higher, perhaps sitting on the pile Uno has dug out. The timing, the scoop, the pile's shape and the size were Claude's choices. Justin approved the film on December 28, 2026.
- **AI assistance.** Claude wrote the motion and drawing as code.
- **Third parties.** No stock image, font or outside artwork is in the drawings. The note signs in the review scenes are ordinary text.
- **Rights.** The open questions in the existing inventory entries for Uno and Percy apply here too.

### Daisy and Trooper kick dirt in, film 1

- **Sources.** The approved stills Daisy k1 and Trooper k2 and the Storybook code they use, on `origin/dev` at `0d57bf48`. No photograph or video was opened for this film.
- **Derivation.** Both are posed over time by their stills' own drawing code. The changes to that code let the tails wag and round the back of Daisy's thigh as her leg swings under her; the approved stills are drawn unchanged.
- **Human decisions.** Justin asked for the friends to kick dirt in with their back legs and, after approving the Uno and Percy film, asked for these two to be animated. The timing and the rests were Claude's choices. Justin approved the film on December 28, 2026.
- **AI assistance.** Claude wrote the motion and drawing as code.
- **Third parties.** No stock image, font or outside artwork is in the drawings. The note signs in the review scenes are ordinary text.
- **Rights.** The open questions in the existing inventory entries for Daisy and Trooper apply here too.

### Buddies on tiptoe for the noise meter

- **Sources.** The approved Storybook code for Uno's walk (`uno/story/trot.js`), Trooper's walk (`trooper/walk.js`) and Daisy's trot (`daisy/run.js`), on `origin/dev` at `ccd14855`.
- **Derivation.** [sneak.js](../../src/official/shared/ui/storybook/sneak.js) plays those movements slowly in the frame of each buddy's seat. Nothing was drawn for it. Percy and Ollie have no walk, so they fade.
- **Human decisions.** Justin and Chris asked for a noise meter with buddies who sneak in and out. Justin limited it to existing animation and chose fading for Percy and Ollie. The pace, step and placing were Claude's choices and await Justin's review.
- **AI assistance.** Claude wrote the code.
- **Third parties.** No stock image, font or outside artwork.
- **Rights.** The open questions in the existing entries for Uno, Trooper and Daisy apply here too.

## Trombone slide underlay · January 1, 2027

Justin requested a fixed bell between third and fourth position and a moving slide behind the input. Codex redrew the shared [position indicator](../../src/apps/tunotes/ui/trombone.ts) as a close view of the grip, inner tubes, outer sleeves and bell. The return bow is outside this view. The [University of Mississippi trombone reading](https://olemiss.edu/lowbrass/lowbrassmethods/readings/trombonereading.pdf) was consulted for position landmarks. No outside artwork or path data was copied. Spacing models nominal semitone travel. Instrument proportions and tuning vary. This functional diagram uses the existing project grant, with no separate rights clearance claimed.
