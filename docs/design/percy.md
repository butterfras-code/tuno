# Percy in the suite

[Storybook Percy](../../src/official/shared/ui/percy/) is drawn from code, like [Uno](uno.md) and [Trooper](trooper.md), in the tuner, tuNotes and Show & Tail. His other screens still use older drawings. Classic keeps his [Yard Pack drawings](yard-and-uno.md) and the community edition keeps its neutral companion.

## Who he is

He is a 95 pound black Lab: broad chest, long muzzle, compact folded ears, amber eyes and tan brows. His tail is thick and lies out behind him. In every pose he wears a slim orange collar with a small round silver tag that has a P on it. He sleeps with his cheek on his pink polka-dot pig. His treat is a biscuit, his tongue is spotted, and he asks by offering a paw.

## How he moves

| Part | Rule |
| --- | --- |
| Ribs, belly, neck, head | Solid pieces. They turn at the hips, the base of the neck and the skull. Never blend his body between two outlines, because it swells on the way. |
| Forelegs | Hung from a shoulder on the ribcage, with an elbow and a forearm of one length. As he lies down his elbows go forward with his chest and his paws slide out ahead of them. |
| Haunch, hind feet, tail | Stay on the floor. His tail thumps from its root. |
| Bed and pig | The page gives him his own bed. His pig is beside it all the time. tuNotes has no bed, so there he only sits. |

He takes about six seconds to lie down and fall asleep, and a second and a half to get up. On Show & Tail he goes on breathing. Everywhere else he is still once he is asleep, so a quiet page stays quiet.

[figure.js](../../src/official/shared/ui/percy/figure.js) draws one moment, and [acting.js](../../src/official/shared/ui/percy/acting.js) decides which. The order and timing of the nap are shared with Daisy in [napper.js](../../src/official/shared/ui/storybook/napper.js). The whole scene is one [named drawing](buddy-contract.md#named-drawings). A piece that passes behind another has a place on both sides and shows in one of them.

`tests/percy-story.test.mjs` measures his body through the whole nap and follows both elbows. With reduced motion he holds one still pose for each state.

## Still to come

His [gaps](buddy-contract.md#the-stock-set) are the quiet minute and Yard Guard. The picker, Tone, UnoMet, Uno234, Rhythm Craft and tuNotes' tug still show his earlier drawings, without the tag.
