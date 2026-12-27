# Watch

Run `TUNO_DEV_PORT=5183 npm run dev:official` and open <http://127.0.0.1:5183/watch/>. This unlisted page plays a silent loop. Tap the demonstration or choose **Your turn** for real practice. Enter and Space work from the stage. **Exit** and Escape go home.

The [player](../src/watch/watch.ts) owns navigation, focus, timeouts and retries. It discards the frame when hidden and starts fresh on return. After three consecutive failures the stage remains a link to the activity. Reduced motion moves the pointer instantly and shows presses by color alone.

The [build](../scripts/build.mjs) renders the notes template again without install links. Only the [demo script](../src/watch/notes.ts) can load the real notes bundle in that frame. It requires a sandbox with an opaque origin, replaces web storage with temporary memory and uses the app’s memory-only fallback. No database can survive a crash or collide with another tab. Network connections, microphone access, sound and worker registration are disabled before startup. Watch has separate checksums and stays outside the offline caches.

The clip requires Chromatic Tug. One tap on Start Practice begins the round. Meet your notes is optional. After the treat the cursor presses Finish and the rope results stay visible for the “Your turn!” invitation. The [browser check](../scripts/watch-browser-check.mjs) measures the path on a fresh ordinary page. The pretend student reads the staff label and misses the fourth answer intentionally (P04). Normal scoring and the buddy decide the reward.

## Add a clip

1. Add a frame entry to the build and a descriptor in the player’s clip list. Update the invitation, tap count and accessible labels for the new activity using configured names.
2. Share the isolation code before loading any activity script. Keep the frame inert and opaque. Use visible controls by accessible name and read the rendered prompt. Check the visible result after each press.
3. Send `playing` when the action is ready and `finished` after the celebration. Report a missing step with `{ error: message }`. Keep the clip within the playback timeout.
4. Include the files in both editions, release checksums and community source. Extend the browser check to observe the new clip through the player. Build with `CF_PAGES=1 CF_PAGES_BRANCH=dev npm run build:official`. Run `node scripts/watch-browser-check.mjs` with Chromium and with `TUNO_BROWSER=firefox`. For the live seat check follow the [classroom setup](../classroom/README.md#run-locally) and run `node classroom/rehearse.mjs watch` with Wrangler stopped.
