# Interchangeable product identity

Share the technology. Preserve the identity. The [asset index](../../ASSET-LICENSES.md) governs the current grant and proposed changes. [Provenance and outstanding questions](../licensing/asset-inventory.md#transition-review) live in the inventory. A build choice has no licensing effect.

## Repository decision

Use **one public repository**, with explicit roles and licensing records. Both editions currently use GPL project artwork. No new private checkout, token, pipeline or deployment step is required. Revisit the decision if independently cleared material needs restricted authoring access.

| Arrangement | Daily work, deployment and source |
| --- | --- |
| A. Public tree with recorded asset terms | One revision for design, GitHub reviews, local and remote agents, Pages builds and source links. Simple to reproduce. Public files are accessible. Review every new input before committing because publication and ambiguous blanket grants are hard to undo. |
| B. Public software and private pack | Can isolate unpublished masters and permissions. Requires version pinning, access for designers and agents, credentialed Pages builds and a public alternative for each role. Does not settle whether shipped works are independent. Never hide required Corresponding Source. |
| C. Private development and public release export | Requires synchronized history or exports, license filtering, automated rebuilds, source retention and a release gate against missing files or accidental publication. Harder to review rapidly. A stale public mirror could leave browser recipients without matching source. |

## Build and check

Use Node from [the pin](../../.nvmrc) and run `npm ci`. Each build replaces `dist/`. Stop any dev server or Wrangler before rebuilding. Use distinct origins for side-by-side testing. Installed IDs and local progress deliberately remain stable on the same origin.

| Operation | Official | Community |
| --- | --- | --- |
| Local preview | `npm run dev:official` | `npm run dev` |
| Build static output | `npm run build:official` | `npm run build` or `npm run build:community` |
| Check current output | `npm run release:check` | `npm run release:check` |
| Browser smoke test | `node scripts/brand-browser-check.mjs` | Same |
| Install and offline | `node scripts/pwa-browser-check.mjs` | Same |
| Local classroom after `npm ci --prefix classroom` | `npm --prefix classroom run dev` | `npm --prefix classroom run dev:community` |

Keep the official renderers, scenes and dedicated artwork in `src/official/`. Community bundles and source downloads exclude those implementations. The only files allowed under that path in a community archive are generated TypeScript declarations for the neutral alternatives. Keep unpublished studies and private source photos outside Git. See [Pages selection](../hosting.md#pages-project-settings) for the deployment exception.

Serve all of `dist/hosted/` at the origin root. Use HTTPS or localhost. For a complete class, follow the [classroom guide](../../classroom/README.md#run-locally) on one origin. The [community Worker](../../classroom/wrangler.community.jsonc) serves the built files and same-origin class API with its own SQLite room binding and no official domain routes. Use a unique Worker name and independently managed deployment account if hosting it. Local practice and local emulation require no account. The existing Pages and Worker workflows remain official.

In a full checkout, run `npm run check` first. It ends with an official build. Exercise each edition in turn using the table, `node scripts/viewport-browser-check.mjs` and `node classroom/teacher-ux-browser-test.mjs` against the corresponding Wrangler instance. Set `TUNO_BROWSER=firefox` to repeat supported checks. Run official theme and animation checks and follow the [release procedure](../releasing.md) for promotion. The complete official suite contains specific Uno artwork assertions.

Run the gameplay checks from the root after each build. The checks read the edition from `dist/release.json`.

```sh
for game in notes-memory hot-dog double-whole yard-guard yard-sweeper rhythm-craft; do
  node "scripts/$game-browser-check.mjs" || exit 1
done
```

### Source delivery

Official About links use the public Git revision. Verify from a signed-out browser that the revision matches the clean build. A fork using the official build must update its repository URL and release check. Community About links use a local ZIP generated from the launcher, app, worklet and Worker input graphs plus build scripts, MIT package sources, font notices and editable icons. Clean Git builds use `/source-REVISION.zip`. Dirty or archive builds use `/source.zip`. Retain matching archives at accessible URLs for distributed versions, including across updates. For repeated non-Git releases use distinct immutable origins or paths. The archive is available online and does not increase the offline precache.

Extract the ZIP in an empty directory. Run `npm ci`, `npm run typecheck`, `npm run build:community` and `npm run release:check`. The archive is a community build source distribution. Full test suites, official artwork and reference photographs are omitted. Type declarations in place of the official renderer modules point at their community equivalents. Check extracted builds before distributing. Update the [input list](../../scripts/community-source.mjs) when introducing non-bundled resources or dependencies.

## Design handoff

Community gives teachers a working application they can customize. Keep shared functionality usable with minimal presentation. Produce new character art, animation and storytelling for Official (Storybook and Classic) by default. Community needs no parallel creative assets. This sets the scope of future work and leaves existing assets and licenses unchanged.

For example, a teacher should be able to replace the tuner indicator. A shared tuner must communicate pitch direction and center accessibly in both builds. A pair of squirrels reacting to pitch or hosting a demo can live entirely in Official. Reuse the existing Community indicator without drawing substitute characters.

1. Keep the [Yard design guide](../design/yard-and-uno.md) authoritative for official visuals. Keep editable SVGs in `src/official/assets/character/`, environmental drawings with their scenes, choreography with the relevant renderer and the design Workshop outside student builds. Preserve group IDs, pivots, layered poses and reduced-motion behavior.
2. Change product, activity, character and theme labels in [names](../../src/shared/brand/names.ts) and installation metadata in [install](../../src/shared/brand/install.ts). Leave URLs, app IDs, activity keys, classroom messages, game state, storage keys and theme IDs unchanged. For example, `memory` selects the same rules for Uno Says and Echo.
3. When a shared caller needs a new interchangeable renderer, add a semantic role in the [register](../../src/shared/brand/artwork.json). The first path is relative to `src/`, the second to [community](../../src/shared/brand/community/). Both modules must supply the exports and geometry their callers use. Meet that contract with existing controls, text or simple shapes in Community. Omit purely decorative reactions there. [Build selection](../../scripts/brand.mjs) redirects imports before loading. It also handles families of legacy SVGs. No runtime pack loader is involved. Test actual cues and interaction, including timers and keyboard controls, in both builds. Avoid a blanket filename rewrite or changing user content.
4. Keep input, beat clocks, scoring, semantic feedback, hit testing, accessibility and state in common code. Preserve lane IDs, muzzle anchors and live audio during theme changes. The [shared tool adapter](../../src/shared/sharing/tools.ts) validates projector snapshots against [tool options](../../src/music/tool-options.ts). Keep tuNotes independent of tuner-private practice, UI and audio modules.
5. Add source, derivation, human decisions, AI assistance and permissions to the inventory. Discuss candidates for separate licensing before importing them. Obtain the approvals in the asset index before changing distribution terms. The release checks cover registered inputs and key official modules. They cannot identify unregistered artwork hidden in arbitrary code.

For the neutral install icon, regenerate the two committed PNGs from the editable SVG when needed. Builds only copy the files.

```sh
cd src/shared/brand/community
for SIZE in 192 512; do
  rsvg-convert -w "$SIZE" -h "$SIZE" -o "icon-$SIZE.png" install.svg
done
```

## Practice companion resolution

The [preference module](../../src/shared/theme/buddy.ts) owns the local key `tuno.buddy.v1`. Official offers Uno, Percy, Trooper, Daisy, Ollie and Squirrels. Community recognizes all six saved IDs when a board travels between editions and shows its own available choices. Missing, removed or obsolete values resolve to Uno. Storage errors leave the page-local choice in memory. Storage events update other tabs. Keep this key out of exercise URLs, classroom payloads, scoring and audio state.

Use `buddyName()` for personal feedback and brand names for established characters. [Portraits](../../src/official/shared/ui/buddies.ts) resolve from the chosen buddy and current family. Only build picker images on opening. Cache static portraits by buddy, family and crop. Community substitutes Pip and omits the dog picker. See the [coverage matrix](../design/yard-and-uno.md#selectable-practice-buddies) before changing a game.

Live views subscribe to both preferences and replace only the illustration inside the mounted stage. Release subscriptions on disposal or unmount. The [pose adapter](../../src/official/shared/ui/buddy-pose.ts) maps each open jaw to the renderer’s mouth point, (649, 577) in Classic and (649, 585) in Storybook. The preview toy, score reward and tuner catch share this destination. For [Steph and Carl](../design/squirrels.md) the common point is between their palms in stage coordinates. A gesture on either head leaves it in place. The adapter reads lift, angle, gaze, smile and mouth opening from the current frame. Preserve the gesture wrapper, reward node, beat clock and drummer wrists. Animation scheduling, interruption and reduced motion stay with the existing controllers. Pass `false` to the tuNotes dog factory for fixed cast members.

## Teacher Resources

The [suite build](../../scripts/suite-build.mjs) writes the Teacher Resources hub at `/resources/` for both editions. The [destination list](../../src/site/resources.ts) supplies the wide homepage shortcuts and hub cards. Link each worksheet mode by its [type parameter](../worksheets.md) and keep generator code in the worksheet bundle. Phones use one hub link. The classroom display appears first in the hub and the wide shortcut bar. The registered classroom.display role supplies the illustration on those links, in Class and on an empty board. Normal anchors preserve browser navigation.

The official build embeds the printable catalog in the online-only `/resources/coloring/` entry and copies the packet, PDFs, previews and thumbnails listed in `inventory.json` from `src/official/resources/coloring/`. Keep masters and private references outside that directory. Removing a sheet from the inventory and rebuilding the packet excludes it from the next official build. Community omits the coloring route, its links, assets and PDF assembly module. The existing launcher artwork role supplies the sheet-carrying pose and a neutral music tile. Do not put print files in a service worker integrity map. The release check verifies the PDF hashes separately.

Each collection has a stable ID and title, packet and ordered items. Each item's ID identifies the worksheet across exports. Its collection field identifies the illustration series within Coloring Pages. Keep descriptions in alt, searchable terms in tags, and paper, orientation and page count with the PDF. Add future interactive generators as separate views alongside the printable collections in [the destination](../../src/site/resources.ts). They own their settings and generated output. Only mount populated collections.

For new coloring exports, keep the original PDFs and supplied thumbnails, update the paths and SHA-256 values in the official inventory, and run `python3 scripts/prepare-coloring.py` with Poppler utilities and Pillow. This compares packet and individual page renders, checks margins and thumbnails, and writes lossless 200 dpi WebP previews. Commit those derivatives so Pages needs only Node. Browsing uses lazy thumbnails. Preview and Print load the larger image on demand. Print uses the browser's print dialog with one lossless image per Letter page. Selected printing uses that same path and falls back to a packet download when printing is unavailable. The linked worksheet title and preview's Open PDF action give access to the original in browsers with limited print support.

Run `npm run build:official`, `npm run release:check` and `node scripts/resources-browser-check.mjs`. Repeat the browser check with `TUNO_BROWSER=firefox`. Inspect the Chromium print PDF and viewport captures in `dist/validation/resources-chromium/`. Repeat the release and browser checks after `npm run build:community` to verify exclusion.

The selection stays in the mounted gallery while teachers preview a worksheet or switch themes. The separate [packet module](../../src/site/packet.ts) copies pages from the individual PDFs in inventory order on demand. Only the selected files are fetched. Downloads use short-lived local blob URLs. **Download all pages** always links directly to the combined file.

### Rebuild the Classic sheets

Keep the editable vectors in `src/official/resources/classic/`. Use librsvg with the repository's variable Nunito font available to Fontconfig. The following commands run from the project root. Build the combined PDF from the individual sheets in inventory order.

```sh
work=$(mktemp -d)
printf '<fontconfig><dir>%s/src/assets/fonts</dir></fontconfig>\n' "$PWD" > "$work/fonts.conf"
base=src/official/resources
# Export only the SVG you edited. Use the stable ID from inventory.json.
id=sing-the-songs-of-your-people
FONTCONFIG_FILE="$work/fonts.conf" rsvg-convert -f pdf -o "$base/coloring/pdf/$id.pdf" "$base/classic/$id.svg"
(cd "$base/coloring" && python3 - <<'PYTHON'
import json
import subprocess
from pathlib import Path

catalog = json.loads(Path("../inventory.json").read_text())
pages = [item["pdf"] for item in sorted(catalog["items"], key=lambda item: item["order"])]
subprocess.run(["pdfunite", *pages, catalog["packet"]], check=True)
PYTHON
)
```

Update each changed file's byte count and SHA-256 digest, including `packetSha256`, in the inventory. Run the preparation and browser checks above before distributing. Review instrument geometry, text and notation at actual print size.
