# Asset licenses and proposed contribution policy

The [README](README.md) and [charter](docs/charter.md) cover project code, documentation and original artwork under [GPL-3.0-only](LICENSE.txt). Copyright © 2026 Justin Butterfras. Retain contributor and upstream notices. This index records the project's stated terms. It does not establish title to every input or introduce exceptions.

| Material | Current treatment |
| --- | --- |
| Original illustrations, characters, installation icons, scene drawings, decorative CSS, motion and embedded artwork | Keep the existing GPL grant, including for modified or relocated copies. Apply the same project terms to the community artwork and install icons. See the [inventory](docs/licensing/asset-inventory.md) for uncertain origins. |
| Nunito and Nunito Sans | SIL OFL 1.1. Ship both [Nunito](src/assets/fonts/nunito-OFL.txt) and [Nunito Sans](src/assets/fonts/nunito-sans-OFL.txt) notices with the fonts. |
| Design-reference photos and third-party reference screenshots | Excluded from the project grant. Existing rights remain with their holders. Check permission before reuse or redistribution. |
| External code, tools and other inputs | Follow [dependency provenance](docs/dependencies.md) and the upstream terms. Preserve notices in source and distribution. |
| Product names and symbols as indicators of origin | See the [draft identity guidance](TRADEMARKS.md). It adds no copyright conditions. |

## Transition record

Revision `64a679b` introduced separate build inputs after design baseline `22b8dd4`. This is the technical transition point. **No artwork has changed license.** Every current entry in the [role register](src/shared/brand/artwork.json) carries the existing project grant. The list of approved reserved files is empty. The [inventory](docs/licensing/asset-inventory.md#transition-review) identifies mixed and unresolved families.

All earlier grants remain available under their terms, including to people who received browser JavaScript, embedded images, downloaded icons or PWA caches. The absence of known forks has no bearing on those permissions. No notice in a later release changes earlier copies. Do not remove historical credits or relabel an entire tree.

## Proposed terms for Justin's final approval

**Inactive proposal.** For future independently licensable official work, the intended default is all rights reserved to the extent the identified holder controls protectable expression, with the following permissions. This proposal grants or restricts nothing today.

- The holder would permit the official service to distribute the specified versions, including via hosting providers, and allow users to display, install, cache and reopen them as part of the app. Teachers and students could use them in classes, screenshots, demonstrations, presentations, tutorials and reviews, including accessible adaptations for those uses.
- For uses outside those permissions, such as repackaging standalone character art as another product's mascot, obtain permission where required. Preserve all independent rights, prior grants, applicable exceptions and fair use. No conditions attach to exercising GPL rights. Use [identity guidance](TRADEMARKS.md) for source identifiers.
- A future declaration must name the holder, exact asset and version or hash, scope of original contributions, effective release, permitted distribution, credit, license text, evidence reference and neutral counterpart. Identify earlier GPL components separately. Keep any unverified material on its current terms.
- Before activating a declaration, obtain rights-holder authorization, legal review of the actual distribution and Justin's final approval. In the same reviewed change, narrow the general grant only for specifically approved future material, update About and the release notices, separate any incompatible work and verify the public source and neutral build. The current build rejects a changed role-register license.

## Contributor procedure

1. For original public contributions, identify what you made and what you adapted. Include editable sources and regeneration instructions. Flag uncertain inputs before posting them. No rights assignment is assumed.
2. For each new family record the path or semantic role, contributor and rights holder, date and revision, upstream sources and licenses, derivation, human edits and AI tools, evidence of permission, intended distribution, attribution and reviewer. Keep private evidence out of public commits. Use the [inventory](docs/licensing/asset-inventory.md) for related assets.
3. Discuss any proposed separately licensed work **before** contributing files under the current grant. Keep candidates out of public builds pending documented authority from relevant holders, compatibility review and Justin's explicit approval. Review earlier publication, reference rights and derivative content. A redraw, raster export, new folder or separate repository does not settle those questions.
4. If approved, record exact files and versions, terms, allowed distribution including offline copies, corresponding sources where required, credit and neutral replacements before shipping. If unresolved, use the GPL alternative or omit the proposed addition. Preserve prior releases and rights.

## Distribution review

Read the [project license](LICENSE.txt) alongside the [GNU GPLv3 text](https://www.gnu.org/licenses/gpl-3.0.html) and [GNU FAQ](https://www.gnu.org/licenses/gpl-faq.html#MereAggregation). These are engineering review points, subject to legal review.

- **§2** preserves granted rights while conditions are met. Running a copy and conveying copies are different. Account for downloads to browsers, including cached bundles.
- **§5** requires appropriate notices of changes and dates, licensing the covered modified whole under GPL and preserving required legal notices in interactive interfaces. Assess whether works are truly independent in an aggregate. Review shared paths, tightly coupled animation code, generated JS and embedded data together. A successful asset swap alone cannot decide this.
- **§6** requires a compliant Corresponding Source path when conveying non-source forms. For network distribution verify equivalent access at no extra charge, clear directions, exact revision, preferred editing forms and required build scripts. Check the About link from a fresh session. A private branch, missing assets or an upstream link for a modified fork can leave recipients without matching source. Review installation information if distributing a User Product.
- **§7** allows certain limited additional terms for qualifying contributions with authority, including declining trademark rights. It offers no general power to restrict copying GPL artwork. This proposal adds no terms.
- **§10** gives downstream recipients rights directly from licensors. Do not impose additional restrictions, fees or approval gates on exercising those rights. If a proposed combination would conflict, withhold that combination and seek review.
