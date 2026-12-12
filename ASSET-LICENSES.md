# Asset licenses and proposed contribution policy

**Current grant unchanged.** The [README](README.md) and [charter](docs/charter.md) cover project code, documentation and original artwork under [GPL-3.0-only](LICENSE.txt). Copyright © 2026 Justin Butterfras. Retain contributor and upstream notices. This index records the project's stated terms. It does not establish title to every input or introduce exceptions.

| Material | Current treatment |
| --- | --- |
| Original illustrations, characters, installation icons, scene drawings, decorative CSS, motion and embedded artwork | Keep the existing GPL grant, including for modified or relocated copies. Apply the same project terms to the neutral install fixtures. See the [inventory](docs/licensing/asset-inventory.md) for uncertain origins. |
| Nunito and Nunito Sans | SIL OFL 1.1. Ship both [Nunito](src/assets/fonts/nunito-OFL.txt) and [Nunito Sans](src/assets/fonts/nunito-sans-OFL.txt) notices with the fonts. |
| Design-reference photos and third-party reference screenshots | Excluded from the project grant. Existing rights remain with their holders. Check permission before reuse or redistribution. |
| External code, tools and other inputs | Follow [dependency provenance](docs/dependencies.md) and the upstream terms. Preserve notices in source and distribution. |
| Product names and symbols as indicators of origin | See the [draft identity guidance](TRADEMARKS.md). It adds no copyright conditions. |

## Proposed process for future artwork

Draft for Justin's review. No reserved pack or new license is in effect.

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
