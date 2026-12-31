# What every buddy can do

Every buddy should have the same stock set of Storybook animations. Each can also have specials of their own. [contract.ts](../../src/official/shared/ui/storybook/contract.ts) holds the names, the list of what is still missing and the types each scene needs. The musical meaning of a pose stays in [companion motion](companion-motion.md). Classic has its own older set, and the community mascot is separate.

## The stock set

| Scene | Acts | Where | Who performs |
| --- | --- | --- | --- |
| `companion` | `sleep`, `rest` (sit), `wag` (greet and listen), `beg` (ask), `catch`, `happy`, `nod`, `minute` (the quiet minute) | Tuner, tuNotes, Show & Tail | [companions.ts](../../src/official/shared/ui/storybook/companions.ts) |
| `beat` | `beat` | UnoMet | [beats.ts](../../src/official/shared/ui/storybook/beats.ts) |
| `drum` | `drum` | Uno234 | [drummers.ts](../../src/official/shared/ui/storybook/drummers.ts) |
| `foreman` | `moods` | Rhythm Craft | [foremen.ts](../../src/official/shared/ui/storybook/foremen.ts) |
| `guard` | `watch`, `bark`, `bonk`, `leave` (go home) | Yard Guard | [guards.ts](../../src/official/shared/ui/storybook/guards.ts) |

Uno, Trooper and Daisy are in every table. [Steph and Carl](squirrels.md) share one Squirrels entry in the first four tables. Their Yard Guard acts are in `notApplicable` because they keep their existing role as opponents. Percy is in the companion table. The rest of his set, and all of Ollie's, still run through older code outside the tables. `gaps` lists the stock acts they lack:

| Buddy | Missing |
| --- | --- |
| Percy | `minute` and all four Yard Guard acts. Between visits on Show & Tail he naps and breathes, which is not yet a quiet minute. |
| Ollie | `minute`. The Yard Guard acts do not apply to him, so they are in `notApplicable`. |

The tests fail if a gap appears without being listed, or stays listed after it is filled.

## Specials

| Buddy | Special |
| --- | --- |
| Uno | `biscuit`, the long biscuit on his bed |
| Trooper | `wiggle` (Mr. Wiggle Buttz) and `petting` (leaning into a hand on his head) |
| Percy | `wrestle`, with his pig |
| Daisy | `zoomies`, flat out round the whole screen, and `petting` (she holds out for a second, then leans in) |
| Ollie | `daydream`, in which he is a tiger until he opens his eyes |
| Squirrels | `highFive` for the catch and `chestBump` for Super |

`petting` is the one special that buddies share. Each answers a hand in their own way.

A screen asks what a buddy can do and is ready for a no. It never checks for a name to find out:

- `can(id, act)` answers for the Storybook drawings.
- `dog.performs(act)` answers for the drawing showing now, so it is always no in Classic and in the community edition.
- `dog.specials` lists the acts that belong to this buddy.
- `dog.lasts` says how long the act under way has left.
- `signature(id)` plays the buddy's special celebration, or the stock one of three treats. [Classic](classic.md#super-toasts) has a performance for each of the six.

Shared code reaches these through the dog object or a registered [artwork role](../architecture/branding.md). It must not import the contract itself, because that would pull official code into the community build.

## What is shared, and what is not

| Shared host | Looks after |
| --- | --- |
| [shared.js](../../src/official/shared/ui/storybook/shared.js) | The path of a tossed treat into a moving mouth, and finishing a treat before the smile |
| [napper.js](../../src/official/shared/ui/storybook/napper.js) | Lying down with a favorite toy, sleeping, getting up, greeting and catching. Percy and Daisy bring their own faces and joints. A buddy may also bring `live`, a quiet minute that can feel a hand. |
| [drum-kit.js](../../src/official/shared/ui/storybook/drum-kit.js) | The snare, the sticks and a pair of arms, for Trooper and Daisy |
| [actor.js](../../src/official/shared/ui/uno/story/actor.js) | Mounting a drawing, patching it, replacing it, the frame clock and blinks |
| [performer](../../src/official/shared/ui/uno/index.js) | Start, end, interruption, treat timing, reduced motion and disposal for the companion acts |
| [watch.js](../../src/official/shared/ui/uno/story/watch.js), [on-site.js](../../src/official/shared/ui/uno/story/on-site.js), [metronome.js](../../src/official/shared/ui/uno/story/metronome.js), [drumming.js](../../src/official/shared/ui/uno/story/drumming.js) | The same for Yard Guard, Rhythm Craft, UnoMet and Uno234 |

Each buddy keeps their own drawings, joints and acting. Never copy one animal's movement onto another. Share a clock or a mount, and draw the movement again from that animal's anatomy.

## Named drawings

Every live drawing writes its name on its `<svg>`, such as `data-drawing="trooper/companion"`. The slash matters: the host renames anything that starts with `uno-`, `trooper-`, `percy-`, `daisy-` or `ollie-`.

- The same name means the same elements, nested the same way, in the same order and with the same attributes. The host patches it in place.
- A new name is a new drawing. The host replaces the contents and keeps the root. Trooper standing up is `trooper/foreman/standing`.
- An unnamed drawing, or one that changes shape under its name, is a mistake. Tests fail. In the live app the host replaces the drawing, which always comes out right, and logs one warning.

Replacing a drawing discards its parts. `actor(markup, mounted)` calls `mounted` at the start and after every replacement, so label parts there. Read a part from the performer when you need it. If a screen must keep one, take it again in `dog.onRedraw(listener)`, as [tuNotes](../../src/apps/tunotes/ui/notes-uno.ts) does with the head.

## Rules

1. Give each drawing a name. One name means the same pieces, in the same order, with the same attributes.
2. Hide optional pieces with `display="none"` or zero opacity. Don't leave them out.
3. A pose depends only on time and its starting pose. No timers or random numbers inside it.
4. Always draw the final frame before stopping the clock.
5. Don't keep a part across frames unless you set it up again after a replacement.
6. Use an existing clock and easing. If you need a new one, say why in a comment.
7. Every new motion defines its reduced-motion pose, what interrupts it and what stops it.
8. Never put a CSS transform on a part the drawing already positions. Wrap it in a group.
9. Animation shows musical events. It never schedules sound, judges input or advances a question.
10. Compare frames before and after changing shared code. Look at contact, joints and the last frame.

## Adding a gesture

To fill a gap, or bring a buddy into a scene:

1. Draw the act in the buddy's own folder, with every piece present in every pose. Give each live drawing a name such as `ollie/companion`.
2. Export what the scene's type in `contract.ts` asks for. For a companion, `perform` returns `end` and `at(time)`, starting from the pose it was given. `shown` is the still pose for reduced motion.
3. Add the buddy to the scene's table. They now owe that scene in full. Only `minute` can wait: a companion without one naps in its place and keeps it on `gaps`.
4. Take the act off `gaps`.
5. If shared code now needs a new file, follow the [branding handoff](../architecture/branding.md#design-handoff). Record new art in the [asset inventory](../licensing/asset-inventory.md).

A new act for everyone also goes in `stock`. List it in `gaps` for each buddy who does not have it yet.

## Adding a special

1. Add the name to `Special` and to that buddy in `specials`. A special belongs to one buddy.
2. If it is a celebration, add its scene to `performances` in [signature.ts](../../src/official/shared/ui/signature.ts). The other buddies keep the stock celebration. If it has an ending to wait for, give the act a `reveal` time. The message, confetti and sound wait until then. `loud` makes the message much larger and gives it a place of its own.
3. If a screen starts it, have the screen ask `dog.specials` or `dog.performs()` and do something sensible when the answer is no.

## Checks

| Check | Covers |
| --- | --- |
| `tests/buddy-contract.test.mjs` | The stock set, the gaps, the specials, and that acts start where the buddy is and end |
| `tests/buddy-drawings.test.mjs`, `tests/buddy-companions.test.mjs` | Every live drawing every 16 ms, for its name and shape |
| `scripts/buddy-contract-browser-check.mjs` | Replacing a drawing, labels and held parts, and every stock act in its real host for all five buddies |

`npm run check` runs the first two rows. Run the browser check with `TUNO_BROWSER=firefox` too.
