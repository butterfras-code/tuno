# Trooper in the suite

[Storybook Trooper](../../src/official/shared/ui/trooper/) is drawn from code, like [Uno](uno.md). Each function returns a complete SVG for one moment, and the shared hosts in [uno/story](../../src/official/shared/ui/uno/story/) mount it and patch what changed. Classic keeps his [Yard Pack drawings](yard-and-uno.md) and the community edition keeps its neutral companion.

## Who he is

He is as big as Uno and very athletic: lean, with ribs that show when he barks, a white chest and underbelly, and four white feet. His muzzle is short and dark, his blaze stops between his eyes, and his ears fold down and out. Keep the collar right behind his ears. Its blue tag has a T on it. He is affectionate, a little anxious and a nuzzler. He loves ice cubes, so his treat is one.

- Do not draw hands or arms with him. He responds to the student's own press instead.
- Folded legs show the knee, hide the shin and put one foot out under the haunch. Never outline a limb as its own closed shape.
- Paws stay on the floor when he begs, apart from one small hop.
- His tail grows from the end of his spine, where his back line meets his rump. In UnoMet it swings from that point. Side to side, it lies flat and whips across the floor behind him, from beside his haunch to past his far front leg. It never lifts, which would read as up and down. It is long and thin with a white tip.

## Where he appears

| Place | Drawing |
| --- | --- |
| Tuner, tuNotes, Show & Tail | [Acting](../../src/official/shared/ui/trooper/acting.js) blends one pose into the next, naps through [nap](../../src/official/shared/ui/trooper/nap.js) and catches his [ice cube](../../src/official/shared/ui/trooper/treat.js). |
| Show & Tail, between greetings | [A quiet minute](../../src/official/shared/ui/trooper/minute.js). Press and rub him anywhere and he [leans into your hand](../../src/official/shared/ui/trooper/pet.js). Moving the pointer over him does nothing. A quick tap is still a treat. |
| Super celebration | [Mr. Wiggle Buttz](../../src/official/shared/ui/trooper/wiggle.js). His paws mostly stay put and his hips do the work. |
| UnoMet, Uno234 | [Beat](../../src/official/shared/ui/trooper/beat.js) and [snare](../../src/official/shared/ui/trooper/drum.js). |
| Yard Guard | [Watch, bark, bonk and the walk home](../../src/official/shared/ui/trooper/guard.js). He wiggles when the yard is safe. |
| Rhythm Craft | [Foreman](../../src/official/shared/ui/trooper/foreman.js). The tool turns with his jaw. The [pixel crew](../../src/official/apps/rhythm-craft/art/crew.ts) has his dark mask and caramel ears. |
| Portraits | [Stills](../../src/official/shared/ui/trooper/stills.js) for the picker, Tone, the UnoMet tap key, results and Hot Dog. The home page uses [trooper-yard.svg](../../src/official/assets/character/trooper-yard.svg). |

## Changing him

Every live drawing of him has a [name](buddy-contract.md#named-drawings). One name keeps one set of elements and is patched in place. When he stands up he is a new drawing with a new name, and the host starts over. Keep the companion scene one drawing throughout. `tests/buddy-companions.test.mjs` and `tests/buddy-drawings.test.mjs` check the shapes. `tests/trooper-story.test.mjs` checks paint references and unique IDs. The [contract](buddy-contract.md) lists his stock acts and specials.

With reduced motion he holds a still pose for each state. On UnoMet his tail moves only if someone chooses a moving mode, and his head stays still.
