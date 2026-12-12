# Interchangeable product identity

**Proposed direction.** Share the technology. Preserve the identity. The [current asset terms](../../ASSET-LICENSES.md) still apply. This design makes substitution testable and leaves legal independence for review.

## Implemented slice

The build passes [officialInstall](../../src/shared/brand/install.ts) to [installResources](../../scripts/install-resources.ts). Names and local PNG sources belong to the pack. The builder owns stable installed-app IDs, scopes, start URLs, output filenames, descriptions and the existing colors. The root and tune manifests share an identity. The HTML touch icon keeps its existing relative location. App hashes include manifest and icon bytes. No brand setting, runtime request or additional browser code is needed.

After `npm ci` on the pinned Node 24, run `node --test tests/install-brand.test.ts`. The [test](../../tests/install-brand.test.ts) supplies a second identity to the same builder for all three apps, checks names, stable metadata, local PNG dimensions and replacement bytes. Its [neutral source](../../tests/fixtures/community/install.svg) uses four simple bars under the project grant. To recreate each committed PNG from the repository root, set SIZE to 192 or 512 and run the following command.

```sh
for SIZE in 192 512; do
  rsvg-convert -w "$SIZE" -h "$SIZE" -o "tests/fixtures/community/icon-$SIZE.png" tests/fixtures/community/install.svg
done
```

The rasterizer is only needed to regenerate fixtures. The test creates no deployable community edition. `npm run build` always uses official resources. Templates, UI and services still contain product references.

## How to extend it

- Keep music, audio, assessment and game rules independent of identity. Application code owns interactions, accessible descriptions of outcomes, layouts, timing, reduced motion and state. Have the build select one local module for both templates and esbuild entry points. Only bundle the selected assets. Keep the official default and fail on missing required roles instead of silently mixing identities.
- Grow the contract by tested surface. Key activity labels by the existing registry IDs. Add product text, logos, splash and promotional images, install metadata and decorative color tokens as needed. Keep plain text available for accessible names. Keep service addresses, source provenance and copyright notices separate from display strings.
- Request roles such as `feedback.success`, `class.waiting` and `game[activity].background`. For each role agree on bounds, anchors, contrast, optional motion and a static fallback. Start with local images and data. Keep renderers, event handlers and clocks GPL-covered. Pass semantic events or beat phase to a renderer. Keep character-specific paths and choreography out of scoring. Review tightly coupled renderers and authored sequences together.
- Keep packs in-tree under existing terms during migration. A separate versioned repository could help with independently cleared masters and access control later. It also adds source availability, reproducibility, CI credentials and version drift risks. Consider it only after a clean public checkout works alone and rights have been reviewed. Browser files will remain accessible. Avoid remote dependencies and DRM.

## Design handoff

Continue [PR #122](https://github.com/butterfras-code/tuno/pull/122) in place. Keep related poses and editable sources together in the existing character directory, with scene-specific drawings beside their renderers. Record source, derivation, authors, AI assistance, rights and transform instructions using the [proposed process](../../ASSET-LICENSES.md). Discuss uncertain or separately intended work before committing it. No asset moves or change of license are requested.

The install contract is the only live contract. For the next illustration, document its role, dimensions, SVG group IDs, pivot points, neutral fallback and reduced-motion state. Introduce a typed role and two local implementations together once the design settles. Keep the Workshop outside the student build. Preserve tuner path order, beat phase, lane-specific IDs, muzzle anchors, theme IDs and `tuno.theme.v1`.

[PR #124](https://github.com/butterfras-code/tuno/pull/124) joined the design branch at `819e55a`. The four manifests and six installed icon files matched `6c496ac` byte for byte. Keep the neutral install fixtures out of student builds. The [design revision notes](../licensing/asset-inventory.md#design-revision-notes) illustrate how to document an existing pose without moving assets or introducing another contract.

Keep tuNotes independent of tUno practice, audio and private UI modules. The projector and Worker use the [shared tool adapter](../../src/shared/sharing/tools.ts) to validate snapshots against [tool options](../../src/music/tool-options.ts). Only tUno captures and applies them through its practice store. The tuner and tuNotes share the [expectant pose renderer](../../src/shared/ui/expectant-uno.ts) while each owns its feedback rules. After a build, run `npm run release:check` to verify the bundle boundary.

## Prioritized migration and acceptance

1. **Review provenance first.** Resolve the [inventory questions](../licensing/asset-inventory.md#decisions-before-separation), audit preferred source files and keep a public GPL implementation for every capability. Obtain explicit approval for any change of terms.
2. **Finish identity text.** Use one configuration for titles and noscript copy in app and site HTML, Arcade title in `scripts/suite-build.mjs`, navigation, installation instructions, activity labels, About and projector copy. Preserve `src/distribution/release.ts` install behavior. Keep URLs, query values, protocol IDs, storage keys, progress and cache scope stable. Test long labels before extending to art.
3. **Replace art incrementally.** Start with a static illustration, then classroom overlays, game sprites and environments, then articulated motion. Add neutral counterparts with equivalent cues, affordances and accessible feedback. Compare screenshots at all primary and applicable stress profiles from the [responsive standard](../responsive-design.md). Test keyboard, touch, reduced motion, constrained Chromebook layouts, animation and audio performance.
4. **Enable two builds after review.** Make the public build reproducible with local assets alone. Parameterize the source revision host in build, About fallback and release checks, the feedback mailbox, and the tuno.cc warning in `src/shared/sharing/share-control.ts`. Derive join and share links from the serving origin. Supply independent Worker names, routes and room storage in place of official `classroom/wrangler.jsonc` settings. Keep same-origin /class-api and WebSockets. Use [Wrangler rehearsals](../../classroom/README.md) without official credentials. Keep official Pages settings, `dist/hosted`, staging and production workflows unchanged.
5. **Gate distribution.** Build both from clean sources on isolated origins. Inspect esbuild inputs, embedded SVG, CSS and output for unintended art, outbound hosts and missing notices. Distinguish attribution and internal IDs from user-facing names. Verify exact source availability and package, font and artwork records. Exercise every route and all six games, saved state, classroom live/independent/demo support, projector, no-login flows, install, updates and offline recovery. Retain directory workers, suite integrity hashes and cache exclusions. Run `npm run check`, relevant browser and classroom tests and the [release procedure](../releasing.md) before a release. Keep policy approval and publication separate.
