# Uno in the suite

Uno is the namesake and flagship. Compare any new buddy capability with his artwork, expression and motion before accepting a change. Preserve his own adult proportions, folded ears, warm eyes, long graying muzzle, white bib, red collar and single ivory tail marking.

## Artwork boundary

There are two drawings of him, one for each family.

- **Storybook** (Sunny Yard, Under the Shed, Christmas Blanket) is [one figure in movable parts](../../src/official/shared/ui/uno/story/). Every live Uno and every still picture in those themes comes from it.
- **Classic** keeps Balanced (B) in [classic.js](../../src/official/shared/ui/uno/classic.js) with its own beds, neck and chest helpers.

The theme and buddy subscriptions choose between them. The public entrances remain [animatedUno](../../src/official/shared/ui/expectant-uno.ts) for a companion and [beatDog](../../src/official/ui/beat-dog.ts) for an instrument. The community aliases remain Pip. Keep private development, likeness references and exports outside the checkout.

| Site and role | Decision |
| --- | --- |
| Tune and Show & Tail tuner, interactive | Use the full figure including sleep on the compact cushion, live lift, listening, sit-pretty, biscuit and smile. In the Tuner he also faces the player and tips his head with the pitch. Leave the [gauges](tuner.md), marker, thresholds and captions to the tuner. |
| Tone, static | Use the seated portrait beside the small tuner on every screen, at the maintainer's request on December 26, 2026. Hiding the buddy gives the strip the space. |
| UnoMet and board metronome, interactive | Use the slight Storybook turn toward the player (B), instrument tail, head tap, drag gaze and accent. Keep the small control's dedicated tap-head icon, keyboard access, body mode cycling and compact controls. |
| Appearance and board buddy picker, navigation | Use a cropped portrait. Keep the original controls, names and stored IDs. |
| tuNotes, interactive and static | Practice setup and play, intro toy, Challenge, pass-and-play setup and lanes, and serialized results use the full figure. After a score treat he keeps chewing until he finishes it. The next cue always interrupts him. At small sizes reserve space beside the portrait for the 44 px shortcut. In live Challenge the shortcut travels with the score. The layout can omit a companion at short heights. |
| Uno Says and Hot Dog, activity | Keep the fixed Uno cast and use the new generic companion for its existing cue, handoff, nod and reward roles. Preserve badges and staff graphics. |
| Class Hot Dog and shared celebrations, classroom | Update existing companion and dialog actors. Selection, scoring, audio, room state, dismissal and projector content remain with the host. |
| Yard Guard, sprite and results | Storybook Uno sits on watch, barks from his own mouth, takes a bonk and shakes it off, and trots home when his patience runs out. Storybook Trooper [does the same](trooper.md). Classic and the other recruits keep their sprites. The game still owns facing, health, projectiles and timing. |
| Uno234 and Rhythm Craft, activity | Storybook Uno plays the snare with both paws and blinks between strokes. As foreman he turns from one mood to the next with the tool in his teeth. [Trooper](trooper.md) has his own drawings. Other buddies keep their grips. |
| Show & Tail visitors, classroom | Keep the bolster under Uno throughout an appearance. Between greetings Storybook Uno lives a quiet minute: he watches the room, yawns, lies down and naps. A tap throws him a biscuit that he catches, shakes, lies down with and finishes. [Trooper](trooper.md) and [Daisy](daisy.md#her-quiet-minute) have their own minutes and like to be petted. Other visitors nap. Board placement, collision handling, busy guards, timers, relocation and interaction priority stay with the board. |
| Launcher cards, Play Time and resource badges, yard backgrounds | Storybook stills of the same figure from [stills.js](../../src/official/shared/ui/uno/story/stills.js). Keep each scene’s props and lighting. |
| Mutt Merge, Yard Sweeper, navigation icons, Show & Tail emblem, holiday costumes | Retain the authored sprites and icons. |
| Logos, install icons, worksheet and coloring resources, decorative art | Retain the existing branding and print assets. No new character slots. |

## Motion contract

The host's six states are unchanged. `sleep` is the floor or bed pose. `rest` is seated and present. `wag` supplies recognition and a listening tilt. `beg` means sit pretty with folded wrists. `catch` receives the ordinary practice biscuit or preview toy. `happy` returns to the open smile. Wake and settle are transitions. Reduced motion evaluates a still endpoint and keeps the host's timing. In UnoMet a user can explicitly choose a moving mode even when edges are the accessibility default. His tail then moves and his head stays still. The drawing's own transforms place his head, so a reduced-motion style must never cancel them. `scripts/reduced-motion-browser-check.mjs` checks this for every buddy.

The marker reaches the jaw at 74% of its 450 ms slot. The external preview measures the future bite for its own 750 ms flight. Unmarked flight uses 450 ms after any needed lift. A pose interruption starts from current joint channels. A family change replaces the local drawing and projects an in-flight reward through its new coordinates. The old pack actor still owns its established coordinate space. Instance-local resource IDs isolate clips and paint.

Normal frames use a fixed square per family and scene. A long practice chew, the board's living minute and the longer board catch belong to the Storybook drawing and never delay a host event. Classic reserves seven extra units at the left for the nose during lift. Tune uses the same scale awake and asleep. Its stationary cushion and load shadow fade with support as Uno rises. The board visitor has a wider reserved bed square with permanent upholstery. Paint order puts the strap under the folded shoulder. The metronome has a separate arc to expose the tip at both beat extremes. Its transforms use the supplied phase, with no timer in the instrument drawing. The Storybook instrument redraws from the supplied phase. Between gestures a companion only blinks. Animators patch attributes, stop after the gesture and cancel on hide or disposal.

## The Storybook figure

`uno(pose, title, box)` in [figure.js](../../src/official/shared/ui/uno/story/figure.js) returns a complete SVG for one pose. It always writes the same elements with the same attributes in the same order, so [actor.js](../../src/official/shared/ui/uno/story/actor.js) can mount it once and patch only what changed. A part that is not showing is drawn with zero opacity or `display="none"`. Never leave an element or an attribute out for one pose. Each live drawing has a name, and [the buddy contract](buddy-contract.md#named-drawings) explains what the name promises and how it is tested.

| File | Owns |
| --- | --- |
| `figure.js`, `profile.js`, `tail.js`, `props.js` | Seated, begging and lying anatomy, the head turn, the profile bark, the tail and the inside of the mouth |
| `acting.js` | The six host states, transitions between them and the path of a biscuit into his teeth |
| `minute.js`, `catch.js`, `quick.js` | The living minute, the board catch and the shorter practice chew |
| `beat.js`, `metronome.js` | UnoMet and the board metronome |
| `drum.js`, `drumming.js` | The snare and its strokes |
| `guard.js`, `trot.js`, `yard.js`, `watch.js` | Yard Guard, from his watch to the trot home |
| `foreman.js`, `on-site.js` | Rhythm Craft moods, [hard hat](../../src/official/shared/ui/hard-hat.ts) and tool |
| `lounge.js`, `stills.js` | Lying in the yard, home cards, badges and backgrounds |

Hold these when you revise him. They were settled with the owner against private photographs and video.

- He is an adult pit–Lab mix: broad flat skull, a real stop, a square deep muzzle that leads with the nose, folded ears set high, and a jaw that sits back under the lip.
- Sitting or begging, his head is about two fifths of his seated height. The owner chose this on December 24, 2026, 11% smaller than study r21. `size` in `rest` sets it. Lying down his head comes toward the viewer, so it eases to full size. The walking views and yard scenes carry their own head sizes.
- When he barks his lips draw back into the cheek and the open mouth is a wedge with its point high, close under the near eye. The jaw is one smooth line with no cheek outline drawn over it. The owner chose this height from three on December 24, 2026.
- His chest is deep and his waist tucks up. Both hind legs are drawn whenever he is upright. The far hip disappears behind him only when he is lying down.
- The collar rides high on the neck with the tag just under the jaw. The ivory mark is a patch inside dark fur, just short of a dark tail tip. It is on the left side of his tail, so it is out of sight when the tail swings to his right. His tail is about three fifths as long as his body.
- His tail grows from the end of his spine. Sitting, that is low on his rump, about a third of the way up the thigh, and it runs out nearly flat (`TAIL` and `fallen` in `tail.js`). Started at the floor it looks attached to his bottom. Started at the top of the hip it looks attached to the middle of his back.
- Perspective shortens a limb that points at the viewer and enlarges the paw. It never makes the limb wider or swollen.
- Lying down, his neck is as thick as his cheeks and runs straight into the withers. His back slopes to the croup, his thigh is the largest shape and his forearms are slim. The tail rests on the ground behind him. A level back, a stalk of a neck or a tail curled around him reads as a cat.
- Sitting pretty, his elbows are low and widest and his wrists hang between elbows and shoulders.
- He is calm and attentive. He never looks disappointed in the student.

The instrument starts near the front with his gaze toward the player and looks toward the dial during adjustment. Leave the head target on the existing accessible button. Storybook and Classic carry the head at different heights, so [companion.css](../../src/official/ui/companion.css) moves the head and body boundary with the family. The board uses a separate compact target. Check both at display size.

## Validation

Run `npm run check`, `node scripts/release-check.mjs`, then the official `uno`, `animation`, `notes-motion`, `drummer`, `yard-guard`, `rhythm-craft`, `board`, `buddy` and `viewport` browser checks with Chromium and Firefox. Each uses `node scripts/NAME-browser-check.mjs` with optional `TUNO_BROWSER=firefox`. Repeat the release and brand checks after `npm run build:community`. Verify the [classroom flow](../../classroom/README.md) for any change affecting automatic celebrations. Recheck provenance for new inputs.

## Longer performances

The board minute and the board catch are the only long performances. Keep one owner of time per actor, a stable bed, the hidden-page guard and immediate interruption. Ordinary pitch and score rewards stay short so that the music stays the point (P05, P06). The board catch is also his Super celebration in Show & Tail, which only the teacher starts and anyone can dismiss. Review the classroom dialog duration, dismissal and completion callback before giving any other celebration a longer one.
