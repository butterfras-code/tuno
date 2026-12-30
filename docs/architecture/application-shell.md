# Application shell

Activity URLs, classroom seats and offline workers remain independent. The frame is shared DOM and CSS. A route change can load another document. Changing themes, viewport size or the open menu must leave the mounted activity alone.

See [control styles and visual baselines](control-baselines.md) for the development-only control specimen, color ownership and exact screenshot comparisons.

## Adding an activity

1. Use [createAppHeader](../../src/shared/ui/app-header.ts) for a practice workspace. Browsing pages use [shellBar](../../src/shared/ui/shell.ts) with their existing hero and [classEntry](../../src/shared/classroom/suite.ts). Pass the activity name from brand configuration. Keep the document heading accessible even when an illustrated shortcut or hero already identifies the activity.
2. Put settings, instructions and musical controls in the workspace. For supported links call `addActivityShare(header, shareControl(adapter, capture))`. Capture on demand. Keep the activity adapter responsible for serializable settings and live state exclusions. Scope form queries to the activity, since Join class also owns a form.
3. Use [createAppFooter](../../src/shared/ui/app-footer.ts) once. Supply the app identity, offline status and any live error node. More contains installation, About and licensing, privacy, feedback where available, Teacher Resources and routine offline status. Connection failures and recovery guidance stay outside the menu. The footer's visible pill is about 30 px tall. Its buttons keep 44 px targets that reach past the pill but stay inside the footer's own box, so use the footer's margin, not the pill's, to space it from a page.
4. Register classroom support in [activities](../../src/shared/classroom/activities.ts) and supply handlers through the [classroom suite](../../src/shared/classroom/suite.ts). The suite owns the persistent teacher or student row, including transitions between preparation and live results. Never reconstruct a room from a display name. Preserve each game's before-leave guard for both the wordmark and shortcuts.
5. Run the [shell checks](../../scripts/shared-shell-browser-check.mjs), the activity checks and the [classroom rehearsals](../../classroom/README.md#run-locally). Review the [capture sheet](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/evidence/shared-shell/README.md). Check both editions when changing brand imports.

## Navigation and layout

The left region holds the branded Home link, contextual Back and any distinct game title. The fork illustration opens the tuner. The selected area is opaque and uses aria-current. A game marks Play Time as its parent. Solo Home already has its wordmark and four launcher cards. It offers direct class entry at 700 CSS pixels and above. Other solo activities offer Class. Start class and Join class stay first. Show & Tail opens the independent [classroom display](board.md) without creating a room. Teacher Resources also links to the display. Keep the four practice destinations separate from this teacher shortcut.

The grid has equal side tracks around the illustrated destinations. Its width is 94vw, centered with matching negative margins inside narrower workspaces. At 700px and below the side insets become 8px. A fixed fingering column reserves its physical edge. Below 1100px the same navigation becomes a native popover. The trigger uses the activity name and a chevron. A media-query listener handles transitions and keyboard focus. Short screens reduce padding. Activity layouts can wrap and scroll independently. Do not apply clipping or transforms to the page to fit the frame.

In a room, the teacher's delivery or live action stays exposed. Room contains secondary management and private link sharing. Sending an independent activity and starting a live round remain separate operations. A student's header contains identity and an explicit leave action. It omits global route links. Keep the personal lobby greeting, waiting practice invitation, contextual Appearance and note-label controls. The global footer remains available during play.

## Surfaces

[Shell tokens](../../src/shared/ui/shell.css) control only the background color. The foreground, portraits, current destination and primary actions remain solid. The following percentages are surface opacity.

| Theme | Rest | Quiet play |
| --- | ---: | ---: |
| Sunny Yard | 60% | 55% |
| Under the Shed | 75% | 70% |
| Christmas Blanket | 75% | 63% |
| tUno Classic | 60% | 48% |

The quiet state subtracts 12 points, bounded by the theme's readability floor. CSS applies it on fine-pointer devices during practice. Entering the row, focusing a control, pressing it or opening a menu restores the surface. A targeted control becomes opaque. No blur filter, pointer tracker or timer is needed. Reduced motion removes transitions. Reduced transparency, increased contrast and unsupported color mixing use opaque surfaces.

For review, compare the same board across themes and try the shortcuts against both sunlit grass and shaded timber. Use the real backdrop because a flat color swatch cannot expose every contrast problem.
