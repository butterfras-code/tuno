# Asset and ownership inventory

Historical baseline of `origin/dev` at `96637b6` and [design PR #122](https://github.com/butterfras-code/tuno/pull/122) at `a580aec`. Paths below are relative to the repository root. The [asset index](../../ASSET-LICENSES.md) describes current terms and the proposed review process. Findings are grouped by what a maintainer can change together.

## Transition review

Design baseline `22b8dd4` includes PR #124 via `819e55a`. Revision `64a679b` adds the [role register](../../src/shared/brand/artwork.json). It identifies replaceable inputs, all currently GPL-3.0-only. **No family has evidence sufficient to clear a separately restricted distribution.** Existing grants, third-party terms and unresolved inputs stay as documented below. Source identifiers are assessed separately under the [draft policy](../../TRADEMARKS.md).

| Official family and editable source | Current handling and action before separate terms |
| --- | --- |
| App names, six game labels, wordmark text and [install identity](../../src/shared/brand/install.ts) | Charter and Git establish project use. Review clearance, relevant territories and possible conflicting identifiers. Existing PNGs derive from the GPL Uno vector. Keep them GPL and retain the SVG source. |
| [Seven character drawings](../../src/official/assets/character/), companions, head, sleeping poses, costumes and squirrel | Check sketches, reference permissions, human authors and prior exports. Icons, class pause art and pose variants inherit unresolved derivation questions. Community uses Pip, a pause symbol and abstract player markers. |
| [Tuner poses](../../src/official/shared/ui/expectant-uno.ts), [beat dog](../../src/official/ui/beat-dog.ts), [drummer](../../src/official/shared/ui/drummer.ts), note catches and gestures | `3a61ed0` extends the drummer and `22b8dd4` moves shared rendering. Keep path morphs, authored sequences and runtime code under current terms. Evaluate any independent animation data separately. Preserve audio phase and gesture handling in public code. |
| [Launcher cards](../../src/official/site/scenes.ts), [landscape](../../src/official/site/landscape.ts), [badges](../../src/official/shared/ui/arcade-badges.ts), seasonal illustration and decorative tokens | Community replaces illustrated cards, landscapes and badges. CSS, controls, palettes and layout remain shared GPL material. Separate any future commissioned masters before importing. |
| [Rhythm Craft grids](../../src/official/apps/rhythm-craft/art/), [Yard Guard actors](../../src/official/apps/tunotes/ui/yard-guard-actors.ts), other game illustrations | Community provides geometric grids and actors. Tree, shed and other integrated scene drawings remain GPL in both editions. Review those mixed files, in-game effects and remaining decorative CSS before considering restrictions. |
| Promotional masters, screenshots, tutorials and design studies | No distinct marketing pack cleared. Verify every included layer and publication permission before reuse. Exclude private evidence and third-party references from packs. |

Justin requested a neutral edition and continued visual development. Codex implemented the neutral vectors, geometric sprites and build adapters at `b00ef33` and `64a679b`, reusing the four-bar install study from `0c3d1ba`. Codex added firefly and snow layers to the existing illustrated cards at `c1f0ddc`, retaining the supplied foreground poses and pivots. These edits used code generation with no new imported images. No independent human authorship of the generated details is asserted. The project grant applies to the extent rights exist. Reviewers should record any subsequent human redrawing, arrangement or selection separately.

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
| Photographs and references | Two personal collages removed from the current tree (previously in `docs/design/uno-reference/`) and the [ToneSavvy screenshot](../rhythm/reference/README.md) are outside the project grant. Confirm photographer, reference, publication and adaptation rights. Keep them out of packs and distribution bundles. |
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

On 2026-12-12, Justin Butterfras directed two refinements to existing project artwork. Codex assisted by editing the drawing and animation code and checking rendered frames. Revision `6c496ac` follows `a580aec`. Both changes retain the existing project grant for official distribution. No third-party artwork was added in this revision. Earlier source authorship, permissions and AI use remain open where indicated above. These notes document the edits only.

- **Sleeping scene, Christmas Blanket.** Justin specified that the far hem should disappear behind Uno. The editable canvas paths in [blanket.ts](../../src/official/site/blanket.ts) wrap the existing [sleeping pose](../../src/official/assets/character/uno-sleeping.svg). Keep the visible hem separate from the closed plaid silhouette. Both use the sleeping pose’s local coordinates. The scene is static.
- **Metronome tap feedback.** Justin specified a slight dip toward the hand with the head shape preserved. [beat-dog.ts](../../src/official/ui/beat-dog.ts) wraps the [welcome pose](../../src/official/assets/character/uno-welcome.svg) group `#head` in `#beat-nod` with a 50% 77% pivot. Keep `#muzzle` and `#smile` together and the collar fixed. Reduced motion skips the dip. The tap still sets BPM and the tempo display provides feedback.

Both render from editable sources at runtime. No raster exports are required. Run `npm run dev` and inspect `/arcade/?theme=wonderland` and `/tempo/`. The [animation check](../../scripts/animation-browser-check.mjs) verifies the head proportions after a build.

### Shared illustrations through `22b8dd4` and the practice fit pass

Justin directed the setting, Uno’s likeness, game-specific expressions, paw grip and drum contact, and reviewed the poses. Codex assisted with SVG and canvas implementation, motion, responsive placement and frame checks. This records direction and implementation, without attributing authorship of each underlying drawing. Earlier contributors, reference rights and earlier AI involvement remain unknown where the evidence above is incomplete. This pass imported no third-party artwork. These are revisions to the existing project assets under the current grant.

| Role | Editable sources and derivation | Registration and motion |
| --- | --- | --- |
| Rhythm guide and pad response | [Drummer](../../src/official/shared/ui/drummer.ts) derives from [welcome](../../src/official/assets/character/uno-welcome.svg). Hide `forelegs` and `haunches`, then draw the arms, paws, sticks and snare. The launcher retains its single static beat. | [Wrist origins](../../src/official/shared/ui/drummer.css) are (91,97) and (228,106) in the drawing. Each grip turns with its stick. Only the shaft foreshortens. The pad turns +121° and −106° to contact at 27% of 185 ms. Justin requested alternating strokes with independent recovery. Codex adapted the existing choreography using Web Animations. Uno’s right (`.stick-up`, viewer left) leads, then his left (`.stick-down`). Each `.shaft` shortens to 52% in transit. The shared `.drum-strike` follows the active tip. Reproduce both sets of frames with `node scripts/drummer-browser-check.mjs` after building. No new third-party material or licensing change. |
| Practice companion and reward | [Assembly](../../src/official/shared/ui/expectant-uno.ts) uses [expectant](../../src/official/assets/character/uno-expectant.svg), [sit pretty](../../src/official/shared/ui/sit-pretty.ts) and the sleeping pose in [bed](../../src/official/assets/character/bolster-bed.svg) at `#sleeper`. [Note companion](../../src/apps/tunotes/ui/notes-uno.ts) substitutes the resting pose and prefixes paint servers per instance. | [Motion](../../src/official/shared/ui/expectant-motion.ts) rotates `expectant-head` around (729,634) and the chin around (694,591). Keep the tail rooted in the haunch. The reward lands at (649,577) and the [preview](../../src/apps/tunotes/ui/note-preview.ts) uses (649,585) inside `.notes-gesture`. |
| Six Arcade game marks | [Badge drawings](../../src/official/shared/ui/arcade-badges.ts) adapt welcome’s `head`, `ears`, `eyes` and `smile` for listening, hurrying, sniffing and inspecting. Yard Guard uses the expectant profile and a clipped jaw. Mutt Merge uses illustrated music tiles. | Static portraits turn at (292,313) in the welcome assembly. The barking head turns at (725,576). Keep the badge crops independent of the live rigs. |
| Landscape backdrops | [Landscape](../../src/official/site/landscape.ts) composes [yard](../../src/official/site/yard.ts), [meadow](../../src/official/site/ground.ts), [shed](../../src/official/site/under.ts) and [blanket](../../src/official/site/blanket.ts) from editable canvas paths. These depict the owner-described yard, timber and concrete supports, moonlit window and tartan folds. | Static scenes share the header edge and canvas extent. Basking Uno and Trooper, resting Uno and sleeping Uno are separate image inputs on the launchers. Practice supplies its own interactive character. |

Rebuild with `npm ci` and `npm run build:official` using the pinned Node version. No separate export or Studio runtime is needed. Review the launcher, Arcade, Counts, Perform and note preview with `npm run dev:official`. Preserve the source groups and anchors when replacing a drawing. Keep transport, reward eligibility and note selection outside the illustration modules.

## Decisions before separation

1. Justin and contributors should confirm chain of title, third-party permissions, publication history and which identifiers actually indicate source. Review possible conflicting names and jurisdictions with counsel.
2. Counsel should assess derivation, independent distribution versus a combined work, source obligations for embedded or generated artwork, and any proposed terms for delivery, caching and redistribution.
3. Engineering should verify editable sources and build instructions, independent hosting, notice coverage and equal functionality using the [migration plan](../architecture/branding.md). Record review outcomes per family before changing terms.

## Printable coloring pages

[Editable drawings, digital proof and export instructions](../../src/official/coloring/README.md) for #150. The maintainer specified the characters, identifying features, low-ink treatment, name line, paw, wordmark, footer and optional note hunt. Codex adapted selected paths from the shipped [welcome pose](../../src/official/assets/character/uno-welcome.svg), [Percy begging](../../src/official/assets/yard-pack/percy-beg.svg) and [Eyes Up squirrel](../../src/official/assets/eyes-up-squirrel.svg). The [snare scene](../../src/official/shared/ui/drummer.ts) informed Uno’s pose. Codex composed the outline scenes, redrew details including the paws and drum, placed the notes, wrote prompts and generated the PDFs and contact sheet. No external artwork or private photos were used.

For the revision, the maintainer asked for current Uno throughout with one nostalgic 2D appearance. Codex revised the drummer’s face and paws, paired the [expectant pose](../../src/official/assets/character/uno-expectant.svg) with Percy and adapted the [sleeping pose](../../src/official/assets/character/uno-sleeping.svg) with a new winter window and plaid inspired by the [Christmas blanket scene](../../src/official/site/blanket.ts). Only the note hunt uses the [original sitting dog](../../src/official/assets/uno-happy.svg). These outline adaptations use the same shipped sources and rights assumptions.

The PDFs embed subsets of the bundled [Nunito](../../src/assets/fonts/nunito-OFL.txt) at fixed weights. The drawings and exports follow the existing GPL-3.0-only grant. Earlier character references and authorship retain the uncertainties above. No separate clearance or new license is claimed. Only the official edition offers these downloads.
