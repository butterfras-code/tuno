# Daisy in the suite

[Storybook Daisy](../../src/official/shared/ui/daisy/) is drawn from code, like [Uno](uno.md), [Trooper](trooper.md) and [Percy](percy.md), on every screen where a student can choose her. Classic keeps her [Yard Pack drawings](yard-and-uno.md) and the community edition keeps its neutral companion.

## Who she is

She is a lean tan dog with an independent streak, a tomboy with a low-key dingo look. Her muzzle is slightly boxy, and her lower jaw is a wedge about half as wide, tucked under it. Her ears are huge: one stands straight up and the other leans out. Her nose is brown with a soft dark patch under it. She has a pale chin, a white tick on her forehead and a white tip on her tail. In every pose she wears a purple harness and a daisy tag with a D in it. At rest her mouth is closed and her look is level.

Her eyes are small and dark with no pale corners. Measured from her photographs, each climbs about 30° from the corner by her nose to the corner by her cheekbone, **along the line through both eyes**, not along the page: her head is usually tipped about 21°. So the near eye looks almost level and the far one is a steep, narrower oval. Awake and asleep they keep that angle. `tests/daisy-story.test.mjs` holds the eyes, the jaw and her size on her feet.

## How she moves

| Part | Rule |
| --- | --- |
| Body | Turns about her hips and stays one size. Lean, never pinched at the waist. |
| Legs | Straight bones with a real elbow and wrist. Four toes, drawn as three lines that reach the edge of the paw. |
| Tail | One length. Curled round her feet when she sits, up in a sickle when she runs or keeps the beat. |
| Bed and flamingo | The page gives her a bed, and her pink flamingo is always there. Keep the toy smaller and plainer than she is. tuNotes has no bed, so there she sits facing the music. |

[head.js](../../src/official/shared/ui/daisy/head.js) is the only drawing of her head. It turns from one side to the other, so a correction there reaches every scene.

## Where she performs

| Scene | File | What is hers |
| --- | --- | --- |
| Tuner, tuNotes, Show & Tail | [acting.js](../../src/official/shared/ui/daisy/acting.js) | She offers a paw. She naps on her flamingo and one ear stays on duty. |
| UnoMet | [beat.js](../../src/official/shared/ui/daisy/beat.js) | Bounce brings her tail down on the floor. Sides swings it like a pendulum. |
| Uno234 | [drum.js](../../src/official/shared/ui/daisy/drum.js) | The snare, sticks and arms come from the shared [drum kit](../../src/official/shared/ui/storybook/drum-kit.js). |
| Rhythm Craft | [foreman.js](../../src/official/shared/ui/daisy/foreman.js) | The hat sits between her ears. |
| Yard Guard | [guard.js](../../src/official/shared/ui/daisy/guard.js) | She trots home with her tail up. |
| Super celebration | [zoomies.js](../../src/official/shared/ui/daisy/zoomies.js) | Past, round the back of the room, past again, a skid, a cloud of dust, and she is sitting there. |

[run.js](../../src/official/shared/ui/daisy/run.js) draws her on her feet. Her ribs and pelvis are two solid pieces that hinge at the loin, and each paw is placed first. Her gait comes from private video of her at full gallop. She runs low, her front legs reach out almost flat, and all four paws bunch under her belly. The leg comes down into the heel and the whole foot is in front of it. Paws lie flat with the toes forward, peel off heel first and fold back in the air. Wrists and hocks always lead the paw. Her gallop is a dog's: the feet land round her body and she leaves the ground twice in each stride. `BODY` makes her as big on her feet as she is sitting. The sitting and running drawings never fade through each other in the zoomies. The dust covers the change.

The zoomies are told how much floor shows on each side, so she leaves the screen completely on a phone or a wide board. With reduced motion the scene is one picture of her sitting.

## Still to come

Her only [gap](buddy-contract.md#the-stock-set) is the quiet minute. Between visits on Show & Tail she naps and breathes.
