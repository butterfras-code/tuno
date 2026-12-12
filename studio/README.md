# tUno Design Studio

Keep this work on `design/studio`. Bring approved application changes into dev
selectively. Never merge the workbench into dev or main.

## Run and verify

Use the repository Node version and `npm ci`. Run `npm run build:studio`, then
`python3 -m http.server 8102 --bind 127.0.0.1 --directory dist/hosted` to serve
the built files locally. Open http://127.0.0.1:8102/studio/ and rebuild after edits.
Use `npm run test:studio` with Playwright Chromium installed or CHROMIUM_PATH
pointing to a compatible local executable. Screenshots go under dist.

The standard build recreates dist and checks for leaked studio references.
Only Cloudflare's design/studio branch gets /studio/ via postbuild. No studio
resources are inserted into the application bundles or offline cache lists.
The studio uses same-origin, interactive previews. The frames share app storage.
Use the screen selector for reproducible starting points. Compare uses an
unedited theme on the left, or above on a narrow device with a landscape preset.

## Review

Choose a theme, edit the live pane, then save a named variation. Saves belong
to the current browser and origin. Copy view link or export JSON for handoff
across devices or deployments. The snapshot records one active theme's edits,
screen, device, comparison options and source revision. It does not pin the
deployed code, record interactions, or include practice data. Use the unique
deployment URL for historical comparisons. Unsaved edits disappear on refresh.

Palette, radius and font settings override existing tokens. Desktop launcher
cards use Surface and mobile cards use Card. Gap and shadow are preview-only
launcher experiments that require CSS implementation if adopted. Fold sizes
are provisional. New visual directions are deferred until design review.
