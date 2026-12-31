# Hosting and deployment

tUno uses Cloudflare Pages with the custom domain **tuno.cc**, registered at Cloudflare. Cloudflare manages the domain's DNS and HTTPS. Pages serves the static files generated in `dist/hosted/`. Solo activities run in the browser. The optional suite-wide [Class Mode service](../classroom/README.md) uses a separate Worker route and SQLite-backed Durable Objects.

## Pages project settings

The Git-connected Pages project uses these settings:

| Setting | Value |
| --- | --- |
| GitHub repository | `butterfras-code/tuno` |
| Production branch | `main` |
| Framework preset | None |
| Root directory | Repository root |
| Build command | `npm run build` |
| Build output directory | `dist/hosted` |
| Build environment variable | `NODE_VERSION=24.22.1` (production and preview) |
| Custom domain | `tuno.cc` |

The default build selects the official edition when Cloudflare sets `CF_PAGES=1` and the deployment host is `tuno-864.pages.dev` or a subdomain. Local and unrelated builds default to community. If the project is renamed, set the Pages command to `npm run build:official` before the change or update the exact host check. Confirm “Building official edition” in the preview log and check the launcher, install icons and About source link before promoting. This selection is a convenience, not access control.

The build log also says whether Chromatic Tug is open. It is open in every build. [One switch](architecture/chromatic-tug.md#where-it-is-open) can close it on tuno.cc (`main`) only.

Keep the production and preview `NODE_VERSION` settings aligned with `.nvmrc`, and confirm the resolved Node version in each deployment's build log. The settings above describe the required configuration; editing this document does not update the Cloudflare dashboard. Cloudflare supports explicit versions through [`NODE_VERSION` or `.nvmrc`](https://developers.cloudflare.com/pages/configuration/build-image/), and its v3 build system does not select Node from `package.json` engines.

Node 24.22.1 includes the [October 21, 2026 security fixes](https://nodejs.org/en/blog/vulnerability/october-2026-security-releases). The package engine minimum excludes earlier Node 24 releases, but the Node executable itself must be upgraded; installing npm dependencies does not patch it. Future Node security updates should advance the pin, engine minimum, matching lockfile metadata, and Cloudflare settings together.

This is a **Pages** project. Its configuration uses a build output directory; the Workers setup form with a Wrangler deploy command is a different deployment flow.

Manage the domain under the Pages project's **Custom domains** settings. Since the domain is already registered and managed at Cloudflare, no registrar transfer or nameserver change is needed. See Cloudflare's [Git integration guide](https://developers.cloudflare.com/pages/get-started/git-integration/) and [custom domain guide](https://developers.cloudflare.com/pages/configuration/custom-domains/).

## Changes and automatic deployment

Every push to `main`, including a merged pull request, triggers the production build. A successful deployment updates `https://tuno.cc`; a failed build leaves the previous successful deployment live. Documentation-only pushes can also trigger a build.

Use `dev` for staging and review before promoting to `main`. Fetch first and merge `origin/main` into `dev` when needed, preserving commits unique to `dev`. Push `dev` only when requested for staging. A release PR from `dev` into `main` may be used for review, but production promotion must fast-forward `main` to the validated `dev` commit after explicit publication authorization, by an agent or with [Promote to main](verification-daemon.md#promote-to-main) in the daemon's dashboard; do not use a PR merge commit, squash or rebase merge. See [AGENTS.md](../AGENTS.md) for the branching and publication rules.

Cloudflare Pages can build non-production branches and provide preview URLs when preview deployments are enabled. Use the deployment URL reported by Cloudflare to review changes before merging; a preview does not update `tuno.cc`.

The hosting build runs `npm run build`, not the full test suite. Follow [release instructions](releasing.md) for validation before publishing and production checks afterward. Do not treat a successful deployment as proof that all tests or physical-device checks passed.

## Offline updates

The first visit requires connectivity. The app reports **Offline ready** after verifying its essential cached resources. When online, page loads and refreshes use a **network-first** strategy (with `Cache-Control: no-cache` revalidation) so every route serves the live deployment immediately without requiring a manual update button. When offline—or if a request fails or times out on an unreliable connection—the service worker falls back seamlessly to its SHA-256-verified precache.

Deployment never forces an active practice session to reload. Updated service workers verify and precache the new build in the background and activate silently (`skipWaiting()` + `clients.claim()`) so offline caches stay current across all tools without asking users to close other tabs or click an update banner. An already-open tab stays undisturbed until the user reloads or navigates; **About → Check for updates** shows the current build, checks for a newer deployment, and offers **Reload** if that open tab is behind the active build.

Already-cached versions from earlier cache-first releases transition cleanly once their controlled tabs close or on one final **Update and reload** click; afterward, online visits always serve the live deployment automatically. Clearing browsing data is unnecessary and can remove saved practice information.

Tune, Tone and Tempo share background update checks covering both the directory-scoped tuner cache and the root suite cache. tuNotes and Uno234 maintain their own independent directory-scoped caches. All four share only the text fonts described below.

### Shared text fonts

Nunito, Nunito Sans and the double accidentals are one stylesheet, `/fonts/text-<hash>.css`. Every `app.css` imports it. The font data stays inside the stylesheet, so a page cannot paint or measure text before its fonts arrive. Each page also asks for it early with a preload link.

A page's own worker answers for everything the page requests, so sharing one copy works across the separate worker scopes. During installation, every worker makes sure the browser holds a verified copy in the `shared-fonts` cache, which all apps on the site use. An app that cannot save the fonts does not report **Offline ready**. It checks again on the next online visit.

The file name follows its content, so apps on different builds never overwrite each other's fonts. No worker deletes a font file, because another app or an earlier build may still need it offline. Two costs follow. Changing the fonts leaves the old copy (about 1.1 MB) in browsers that already have it. Rolling back to a release from before the shared file does the same. Do not add automatic cleanup unless it can prove that no installed app still needs the file.

To rehearse updates and rollbacks against real earlier builds, set `TUNO_PREVIOUS_BUILDS` to their `dist/hosted` directories, separated by commas, and run `shared-fonts-browser-check.mjs` through the browser suite.

Deploy the complete hosted output together, including the `fonts` directory and each app’s manifest, icons and worker. The caching, resource-serving, and release-retention requirements are documented in [release instructions](releasing.md).

## Site URLs

| URL | Content |
| --- | --- |
| `https://tuno.cc/` | Uno's Practice Tools launcher |
| `https://tuno.cc/tune/` | tUno tuner |
| `https://tuno.cc/tone/` | tUno reference tones |
| `https://tuno.cc/tempo/` | tUno metronome |
| `https://tuno.cc/notes/` | tuNotes |
| `https://tuno.cc/rhythm/` | Uno234 |
| `https://tuno.cc/arcade/` | Play Time: six Arcade games |
| `https://tuno.cc/learn/` | Down With Dogs: lessons and single demonstrations |
| `https://tuno.cc/watch/` | [Watch](watch.md): the Grand Tour and one lesson at a time |
| `https://tuno.cc/class/` | Start Class Mode (teacher) |
| `https://tuno.cc/join/` | Join as student or projector |

All destinations have real directory index files. No SPA rewrite or additional Cloudflare setting is required. `src/site/_redirects` canonicalizes slashless app paths; the root no longer redirects. A top-level `404.html` keeps missing resources from returning an app shell. `_headers` requests revalidation for app resources and worker endpoints.

Tune, Tone and Tempo share one bundle and use History API navigation without recreating the store or audio controller. Direct loads select the view named by the path, overriding the last saved focus. Settings remains a dialog. Cross-app and Tools links use normal document navigation, preserving app isolation and normal browser history. Existing page-hide/visibility handlers stop or pause active practice resources.

Both `/prototypes/rhythm-walk/` and `/prototypes/count-writing/` remain compatible entry pages using the canonical `/rhythm/` assets. Their query strings and hashes, including counting preferences and Settings links, remain intact. Uno234 is included in the existing tUno PWA: the suite worker precaches its HTML, JavaScript and CSS even before the first rhythm visit. Uno234 also has an independent installation with its own `/rhythm/` manifest identity, worker and offline-readiness status. Standalone HTML releases are retired across all apps.

`npm run dev` serves all three apps, the launcher, Arcade and classroom entry pages on port 5173. The notes/counts/walk development aliases serve the same complete site. Offline preparation stays disabled in development. This server has no classroom API: use [local Wrangler emulation](../classroom/README.md#run-locally) on port 8787 for working rooms, WebSockets and Durable Objects.

Class Mode uses a separately deployed Worker on `/class-api/*`: `tuno-classroom-beta` at `beta.tuno.cc` for `dev`, and `tuno-classroom` at `tuno.cc` for `main`. Pages branch previews alone do not provision a matching classroom backend. See the [classroom deployment guide](../classroom/README.md#cloudflare-setup-for-the-maintainer) for revision matching and smoke checks.

## PWA migration and isolation

The existing `/tune/sw.js` and `/notes/sw.js` registrations retain their directory scopes, integrity checks, cache namespaces and background updates. tUno keeps manifest identity `/` and start URL `/tune/`; its manifest scope expands to `/` so `/tone/` and `/tempo/` stay within the installed application. tuNotes keeps its independent manifest identity and scope. The root `/manifest.webmanifest` remains a compatibility copy of tUno's manifest.

A separate root registration at `/suite-sw.js` caches the launcher, the Tone/Tempo entry pages, Uno234 and the enumerated tUno resources they require. Its build identifier includes the rhythm assets so rhythm changes invalidate the suite cache. It does not intercept tuNotes, prototype routes or unknown files. A root scope is necessary because the new entry paths are siblings. More-specific existing app workers still take precedence. Each app header prepares this cache so Tools can return to the launcher offline after preparation; tuNotes still requires its own online preparation. Tone/Tempo direct loads verify the suite worker's build before reporting Offline ready. No practice state or preferences are shared by this worker.

Suite updates verify and activate silently in the background alongside the per-app caches so online visits always receive the live launcher, Tone, Tempo, and Uno234 pages without a separate update notice. Its cache name includes scope and build. The suite worker retires only obsolete suite caches and the exact former root-scoped tUno cache, leaving directory-scoped app caches and browser preferences intact.

Keep `/sw.js` available as the retirement endpoint for older installations. It still has no fetch handler and waits for legacy clients to close before removing their cache. It then stays idle until the next page replaces it with `/suite-sw.js`. It must not unregister itself: doing so while a page registers the replacement removes both, leaving the launcher without an offline copy until the next online visit. A visitor who opens the new launcher may instead replace that root registration with `/suite-sw.js`; the suite worker performs the same narrowly targeted legacy-cache cleanup on activation. Both paths preserve active old sessions until they close.

Migration requires connectivity. An old cached root page may appear on the first return. Close all site tabs/app windows after practice and reopen online to finish migration. A stale OS shortcut pointing at `/` now opens the launcher; tUno's manifest still starts at `/tune/`. Browser installation metadata refresh varies, so verify existing installations on real devices and recreate stale shortcuts if needed.

## Staging acceptance before promotion

Enable preview deployments for `dev` and test its exact HTTPS deployment URL. Confirm `/` displays the launcher, all listed page routes survive direct loading and refresh, and missing assets return 404. Check MIME types and revalidation headers for all app manifests/workers. Confirm fresh installations start at their respective app paths, then close/reopen them offline and exercise the core controls on real hardware.

Also test an installation from the previous root deployment **on the same staging origin**, without clearing site data: keep two old app windows open through deployment, confirm practice continues and retirement waits, close all controlled windows, reopen online, and wait for offline readiness at `/tune/`. Check that the legacy `/sw.js` registration is retired or replaced by `/suite-sw.js` while `/tune/` and `/notes/` retain separate registrations, preferences remain, and the existing OS icon launches correctly online and offline after its metadata refreshes. A clean preview origin cannot establish legacy migration. Automated browser tests simulate the old root worker/cache lifecycle; they do not prove OS installation behavior, Cloudflare account-level rules, or physical-device acceptance.
