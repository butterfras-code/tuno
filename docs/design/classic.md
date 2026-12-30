# Classic buddies

Classic is flat, warm and simple: one confident outline, two or three flat colors per part, big clear eyes. Keep that style when improving anything here. A few bold signs carry each likeness. Accuracy matters where a mistake would show, such as the number of legs, a neck that joins or a tail that grows from the spine.

| Buddy | What makes them who they are |
| --- | --- |
| Uno | Folded ears, tan brows, graying muzzle, white bib, red collar with a U, ivory tail tip |
| Percy | Broad black head, long low ears, spotted tongue, orange collar with a P |
| Trooper | Brown coat, dark muzzle, white blaze and paws, dark collar with a blue T tag |
| Daisy | Tall ears set apart, boxy muzzle, purple harness with a daisy tag, curled tail |
| Ollie | Orange tabby with an M on his forehead, half-closed green eyes, ringed tail, blue and orange plaid bow tie with a cream O tag |
| Squirrels | Cinnamon Steph with high pointed ears, gray Carl with round ears and a heavy brush |

## How they work

The [Squirrels pair](squirrels.md) draws both families from the same joints, with flat colors and a heavier line in Classic. Each of the five solo buddies has a figure in [classic-pack](../../src/official/shared/ui/classic-pack/). A figure file has no imports:

- `channels(t)` gives every joint at second `t` of that buddy's 14-second film. All five share the same timing: sit, sit pretty, thank you, lie down, sleep, get up.
- `figure(channels)` draws it. The drawing keeps the same parts in the same order on every frame, and every ID starts with the buddy's name.
- `headPlace(channels)`, `LIPS` and `NECK` say where the head, the mouth and the neck are.

[host.js](../../src/official/shared/ui/classic-pack/host.js) turns a figure into the `Companion`, `Beat` and `Guard` shapes of the [buddy contract](buddy-contract.md), so the same [performer](../../src/official/shared/ui/uno/index.js) plays Classic and Storybook. It picks the part of the film a screen needs, blends out of whatever came before and adds the treat. Dogs get a bone. Ollie gets a little fish. The page sets a few joints by name: `mouth`, `glad`, `lookX`, `lookY`, `tilt`, `lift`, `wag`, `lid`, and `beating`, `sweep` and `raise` for the metronome tail.

Classic buddies nap on the floor. Specials such as minutes and petting belong to Storybook.

## Super toasts

Each buddy has a longer performance for the Super button on Show & Tail, in [toasts](../../src/official/shared/ui/classic-pack/toasts/). The ideas are the same as in Storybook. The acting is their own.

| Buddy | Performance |
| --- | --- |
| Uno | Catches a long biscuit, shakes it, lies down with it, finishes it and smiles |
| Percy | Flops over with his pig, wrestles it, holds it up high and hugs it |
| Trooper | Wiggles until his back end nearly tips him over, looks round at it and goes again |
| Daisy | Runs past three times and skids. When the dust clears she is sitting there |
| Ollie | Puffs up into a tiger, roars, shrinks and goes on roaring. The message waits until he has noticed |
| Squirrels | Steph and Carl spring up, bump chests and share a laugh as oak leaves fall |

`draw(ms, half)` returns the whole drawing. `half` is how much floor shows on each side of the middle, so Uno's biscuit and Daisy come from beyond the edge of any screen. `BOX` frames the performance, `HELD` is the picture for reduced motion and `REVEAL` holds the message back. [signature.ts](../../src/official/shared/ui/signature.ts) plays them.

The pair uses [its own drummer and foreman](../../src/official/shared/ui/squirrel-roles.ts). The older Uno234 drummers, the rest of the Rhythm Craft crew and Uno's scene pictures on the home page and in the launcher still use the [older Classic drawings](../../src/official/assets/character/classic/).

## Checks

Run `node --test tests/classic-pack.test.mjs tests/classic-toasts.test.mjs` after any edit, and `scripts/classic-toasts-browser-check.mjs` on an official build after changing a toast. It plays every act and interruption and checks that the drawing never changes its parts, jumps or draws a broken number. Then look at the tuner, tuNotes, UnoMet, Yard Guard and the picker with `?theme=classic`.
