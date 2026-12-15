# Music Stand verification

Official browser builds of 9faa174 and the Practice implementation. Each pair uses the same CSS viewport and instrument. Images are scaled for comparison. The 400 × 650 cover and 768 × 800 inner Fold profiles are provisional. Tablet profiles simulate touch at 1400 × 780 and 876 × 1304. No hardware validation is implied.

[Landscape phones including horn](phones.jpg) · [Portrait and Fold](portrait.jpg) · [Tablet, Chromebook and desktop](wide.jpg) · [Inputs and fit](inputs.jpg) · [Four themes](themes.jpg)

## Geometry

Chromium, trumpet, default fit. Values in CSS pixels from rendered bounding rectangles, before → after. Reach measures the nearest center from the indicated viewport edge. Pitch is adjacent center spacing. Step measures adjacent staff lines. Notehead is the new rendered width × height. The landscape phone changes the playing edge, so reach alone cannot predict comfort.

| Viewport | Edge | Reach | Target width | Pitch | Staff step | Notehead |
| --- | --- | --- | --- | --- | --- | --- |
| 1400 × 780 | bottom | 225 → 68 | 76 → 82 | 84 → 96 | 16.8 → 49.9 | 82.9 × 53 |
| 876 × 1304 | bottom | 225 → 68 | 64 → 82 | 84 → 96 | 33.3 → 46.9 | 77.9 × 49.8 |
| 390 × 844 | bottom | 217.8 → 56 | 64 → 64 | 84 → 76 | 19.5 → 20.3 | 33.8 × 21.6 |
| 400 × 650 | bottom | 188 → 56 | 64 → 64 | 84 → 76 | 12.9 → 20.9 | 34.7 × 22.2 |
| 844 × 390 | bottom → right | 59 → 56 | 64 → 64 | 84 → 76 | 16.1 → 25.1 | 41.7 × 26.6 |
| 667 × 375 | bottom → right | 58.8 → 56 | 56 → 64 | 55.6 → 76 | 11.9 → 18.9 | 31.4 × 20 |
| 768 × 800 | bottom | 225 → 68 | 64 → 82 | 84 → 96 | 19.3 → 36.5 | 60.7 × 38.7 |
| 320 × 568 | bottom | 174.8 → 56 | 64 → 64 | 84 → 76 | 8.7 → 16.4 | 27.3 × 17.5 |
| 400 × 550 | bottom | 171.8 → 56 | 64 → 64 | 84 → 76 | 7.7 → 16 | 26.6 × 17 |
| 1366 × 650 | bottom | 275.5 → 68 | 76 → 74 | 84 → 88 | 33.5 → 38.6 | 64.2 × 41 |
| 1920 × 1080 | bottom | 235.2 → 68 | 76 → 74 | 84 → 88 | 43.6 → 79.7 | 132.5 × 84.6 |
| 2560 × 1440 | bottom | 287 → 68 | 76 → 74 | 84 → 88 | 66.2 → 115.7 | 192.3 × 122.8 |

At 844 × 390 the horn moved from bottom to left. Staff step increased from 16.1 to 22.7. The thumb center sits 56 from the edge and the three valves sit 132 inward. The four pads shrink from 64 to 49 to clear the header and each other. The 667 × 375 layout reaches the 48 minimum. Test that tradeoff on hardware first.

## Reproduce

Use the pinned Node 24 and run from the repository root.

```sh
npm ci
npm run check
node scripts/notes-fingering-browser-check.mjs shared
node scripts/notes-fingering-browser-check.mjs horn-f
TUNO_BROWSER=firefox node scripts/notes-fingering-browser-check.mjs shared
python3 -m http.server 4173 --bind 127.0.0.1 --directory dist/hosted
```

Open http://127.0.0.1:4173/notes/ and select a brass preset, start Practice, then choose Instrument. On short screens use Tools to change methods. For LAN testing replace 127.0.0.1 in the command and address with the computer's trusted private network address. Stop the server after testing. Plain LAN HTTP may prevent microphone and service worker access. Use localhost or trusted HTTPS for those checks. Static hosting excludes live classroom services.

## Results and limits

- Both editions built. The main check passed 741 tests. Chromium and Firefox exercised saved placement, reversal, transfer to Challenge, reset and horn layouts. Chromium touch injection reproduced 100-pixel spacing and the curved points (597,696), (697,680), (793,703) within one CSS pixel in preview and play. At 844 × 390 the right-hand trumpet print (785,216), (785,165), (785,114) kept all three centers through Apply and reload. Its 51 px spacing allowed 48 px pads with 3 px gaps. The test checks contact markers, actual pressed background, immediate retry after an overlapping print, Apply without Test and shell clearance. No attempts scored during calibration. Held contacts stayed still on resize and touch cancellation cleared the hand. Switching through microphone during rotation restored the original fit.
- Chromium checks covered Practice, Challenge, Pass and Play, entry, feedback, keyboard, solfège, mock microphone, Uno Says including offline, Yard Guard and shared game input. Additional inspection covered four themes, reduced motion, a 24 px root and 200% browser zoom. No physical keyboard rollover, real microphone, live classroom or device posture certification.
- One Chromium run missed the paused Challenge Resume hit target during the 667 × 375 to 683 × 325 transition. The same check passed on rerun. Cause unconfirmed. Recheck on a short landscape phone.
- The separate Hot Dog Relay browser check reports a 695 px document at 1366 × 650 on both builds. Keep that regression guard. Investigate the game page independently before changing its layout.

## Physical playtest

1. With a phone held horizontally, reach in from the right for trumpet and from the left for horn. Check finger order, trigger clearance, palm occlusion and system gestures before looking away from the hand.
2. Repeat on a tablet held upright and lying flat. Read high and low notes with accidentals, hold combinations, change one finger and release into an open answer. Watch for drift during feedback.
3. Try four valves and violin. Place fingers, lift one at a time, Apply, reload and switch activities. Repeat with optional Test. Compare spacing and reset to automatic.
4. Rotate, change browser chrome, enter and leave fullscreen, enlarge text and try a hybrid keyboard. Report the instrument, posture, CSS viewport and the first action that felt awkward.
