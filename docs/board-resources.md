# Show & Tail resources

Choose **Resources** in the dock for a new widget, type or paste a web address in **Link** and select **Done**. Try `google.com`. Leaving the field shows the finished HTTPS address. Plain HTTP addresses also switch to HTTPS. Recognized YouTube and Google share links default to **Embed**. Other links open in a new tab. Choose **Link** or **QR code** to override the suggestion. The title defaults to the domain. **Options** contains the description, icon and optional URL or short caption. Suggestions use the address locally. An embed waits for **Load embed**.

Use **+** in a widget’s header to add a link to that widget. You can also paste multiple links separated by spaces or newlines, or choose **Add link** in the editor. Two or more entries make a collection automatically, up to 24 links. Select an entry to edit, move, duplicate or remove it. Returning to one entry restores its presentation. Existing boards keep their saved view until edited. Saving a multi-entry widget shows all its entries.

Each row opens with the chosen action. Use its three dots to open the original, present, show a temporary QR code or edit. Close the dialog or press Escape to return. For another independent widget, tap **Resources** again with the layout unlocked. If a Resources widget is covered, the first tap brings it forward instead. When locked, that same dock button hides or restores the Resources widgets. The layout lock leaves resource actions available. Enlarge a small widget before projecting a dense code or operating a player.

## Provider compatibility

These are the URL conversions implemented and tested locally. Access depends on the provider, sharing settings, browser and school network. Use **Open resource** if a player is blank, blocked or requires sign-in.

| Resource | Accepted HTTPS link | After Load embed |
| --- | --- | --- |
| YouTube | Watch, youtu.be, Shorts or embed with an 11-character ID | Privacy-enhanced player, original start time and playlist omitted |
| Google Slides | Presentation share link or published /d/e/…/pub | Preview or published embed |
| Google Docs and Sheets | Document or spreadsheet share link | Preview of the file, without selected tabs or anchors |
| Drive files including PDFs | drive.google.com/file/d/…/view or /preview | Drive preview where permitted |
| Direct PDF, other websites and unrecognized paths | Any valid destination | New tab only. Link and QR still work |

See [YouTube player identification](https://developers.google.com/youtube/terms/required-minimum-functionality) and [Google publishing guidance](https://support.google.com/docs/answer/183965). Publishing can broaden access. Keep existing school permissions and use a new tab if necessary.

## Storage and privacy

The version 1 board retains the `qr` key. The shared validator upgrades the exact legacy label and URL shape on read, including through Classroom's restoreBoard path. It checks each descriptor's keys, lengths, enums, boolean and HTTPS destination. Copies and downloads use existing board serialization. Older clients cannot read the expanded shape. Keep original downloads if using older installations.

The browser stores the supplied addresses, including query strings, on the board and in exports. Use share links without secrets. The validator rejects embedded usernames and passwords but cannot identify arbitrary secret text. No provider credentials are collected. The widget never imports HTML, requests previews in advance, proxies files or stores provider responses. QR generation stays local. The suite service worker ignores cross-origin requests. A cached board can reopen offline, but external content requires a connection.

Only an explicit load creates a frame. The converter builds a fresh URL from a fixed HTTPS origin, known path and constrained ID. The provider receives the site origin and may use its own browser session. There is no board, roster or room payload. The sandbox permits scripts and provider origin for playback, omitting forms, popups, downloads and top navigation. Camera, microphone, location, autoplay and frame fullscreen are denied. Board fullscreen remains available. Global policy is unchanged. Cross-origin failures cannot reliably be distinguished from successful loads. Unload, hiding the tool, removal, editing, losing connectivity and board replacement dispose of active frames.

## Integration and verification

Classroom PR #218 is in the base. Preserve both widget cases and removal guards in windows.ts and both validators in model.ts. Resources uses existing view hooks, with no new storage keys, classroom dependencies, delivery controls or protocol changes. The descriptor in src/board/resource.ts contains plain data. Any future delivery design should explicitly select shareable fields.

Use Node 24.22.1 and run the following from the repository root. The browser check hosts its own build and saves captures in dist/validation/resources-chromium by default.

```sh
npm ci
npx playwright install chromium
npm run check
node scripts/board-resources-browser-check.mjs
node scripts/board-browser-check.mjs
node scripts/board-spatial-browser-check.mjs
node scripts/board-day-browser-check.mjs alarm content templates dock-toggle
npm run build:community
node scripts/board-resources-browser-check.mjs
```

For hands-on testing run `npm run dev:official` and open http://localhost:5173/board/. Try school-approved links, test a restricted file, unload playback and switch boards. For offline reload use the built rehearsal above. The automated playback fixture uses a local canvas stream and a separate denied frame. Live services, projector scanning and physical devices require separate review.
