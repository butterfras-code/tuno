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
| UnoMet | [beat.js](../../src/official/shared/ui/daisy/beat.js) | She sits three-quarters on, chest and front paws toward us, with her harness in a V. Between her front legs her belly goes down to the floor she sits on, with no gap and never as one flat dark shape. The fold beside her thigh runs up from the floor. One running across looks like a cushion. The inside of her far thigh shows there too, widening from her groin to a knee outside her far front leg. A knee and a foot show on each side of her, pointing the same way, so her hips sit squarely under her chest. Bounce brings her tail down on the floor. Sides sweeps it flat across the floor behind her, from beside her haunch to past her far front leg. It never lifts, which would read as up and down. |
| Uno234 | [drum.js](../../src/official/shared/ui/daisy/drum.js) | The snare, sticks and arms come from the shared [drum kit](../../src/official/shared/ui/storybook/drum-kit.js). |
| Rhythm Craft | [foreman.js](../../src/official/shared/ui/daisy/foreman.js) | The hat sits between her ears. |
| Yard Guard | [guard.js](../../src/official/shared/ui/daisy/guard.js) | She trots home with her tail up. |
| Show & Tail, between greetings | [minute.js](../../src/official/shared/ui/daisy/minute.js), [pet.js](../../src/official/shared/ui/daisy/pet.js) | [Her quiet minute](#her-quiet-minute) and being petted. |
| Super celebration | [zoomies.js](../../src/official/shared/ui/daisy/zoomies.js) | Past, round the back of the room, past again, a skid, a cloud of dust, and she is sitting there. |

[run.js](../../src/official/shared/ui/daisy/run.js) draws her on her feet. Her ribs and pelvis are two solid pieces that hinge at the loin, and each paw is placed first. Her gait comes from private video of her at full gallop. She runs low, her front legs reach out almost flat, and all four paws bunch under her belly. The leg comes down into the heel and the whole foot is in front of it. Paws lie flat with the toes forward, peel off heel first and fold back in the air. Wrists and hocks always lead the paw. Her gallop is a dog's: the feet land round her body and she leaves the ground twice in each stride. `BODY` makes her as big on her feet as she is sitting. The sitting and running drawings never fade through each other in the zoomies. The dust covers the change.

The zoomies are told how much floor shows on each side, so she leaves the screen completely on a phone or a wide board. With reduced motion the scene is one picture of her sitting.

## Her quiet minute

Between greetings on Show & Tail she lives [one minute](../../src/official/shared/ui/daisy/minute.js) that joins itself. An ear hears something first, then her eyes go, and her head follows when it has decided to. She tips her head and holds it too long, looks away on purpose and gets caught glancing back, yawns, lies down, pulls her flamingo closer, falls asleep with one ear on duty and gets up again. She already sits with her head tipped, so a deliberate tilt goes the other way to show.

Press on her anywhere and she can be [petted](../../src/official/shared/ui/daisy/pet.js). She gives you a sideways look for about a second, then her ears fold back, her eyes close and she leans in. When the hand leaves she looks round to see why. Lying down or asleep she only folds her ears and sighs. Her minute waits while she is petted, but she finishes a yawn, lying down or getting up first, so a hand never holds her halfway. No hand is drawn. A quick tap is still a treat, and moving the pointer over her does nothing. With reduced motion she sleeps.

She has no [gaps](buddy-contract.md#the-stock-set).
