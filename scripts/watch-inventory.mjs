/** Writes docs/watch-inventory.md from the catalog: npm run watch:inventory. A test keeps the two together. */
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { stories } from '../src/official/watch/stories.ts';
import { areas, catalog, rotation } from '../src/watch/catalog.ts';
import { names } from '../src/shared/brand/names.ts';

/** Ideas that have no journey yet. An idea leaves this list when its journey joins the catalog. */
const planned = [
  [names.relay, names.tunotes, 'Pass the bun before the count runs out.', 'Needs several players from one hand.'],
  [names.memory, names.tunotes, 'Listen, remember and play it back.', 'Depends on hearing. Needs a picture that explains it in silence.'],
  [names.sweeper, names.tunotes, 'Clear the yard one rhythm at a time.', 'Uses the notes frame. Can begin under way, as Yard Guard does.'],
  ['Zoomies', names.tunotes, 'The new game, in the middle of a run.', 'Waits for the game itself to be merged.'],
  ['Two ways to play it', names.explorer, 'One note, two fingerings, and why a player would choose each.', 'Uses the notes frame.'],
  ['Across the strings', names.explorer, 'The same hand shape on the next string, then let it ring.', 'Uses the notes frame.'],
  ['Hear the difference', names.tuno, 'Two notes beat against each other until they agree.', 'Depends on hearing. The simulated musician can play it.'],
  [names.metronome, names.tuno, 'Set a tempo with a tap, then change the pattern.', 'The metronome loads its beat as a separate file, which a frame may not fetch.'],
  [`${names.rhythm} Dig`, names.rhythm, 'Dig through the layers and stop at one that feels right.', 'Uses the rhythm frame.'],
  ['Hold that thought', names.rhythm, 'A tie changes what you play and not what you count.', 'Uses the rhythm frame.'],
  ['Build what you hear', names.craft, 'Listen, build it, compare.', 'Depends on hearing.'],
  ['Who’s up?', names.board, 'Draw a name, and nobody gets left out.', 'Needs invented names that cannot be mistaken for a class.'],
  ['Your ticket in', names.board, 'An entry ticket waits on the board before the bell.', 'Uses the board frame.'],
  ['Make it yours', 'Several', 'One quick run through themes, buddies and layouts.', 'Needs a journey that can cross from one frame to another.'],
  ['Class', 'Class Mode', 'A teacher starts an activity and a small invented class answers.', 'Needs a rehearsed room that never touches the class service, and several views at once.'],
  [`${names.character} catches a treat`, 'Between demonstrations', 'A short moment with a character.', 'Uses the real treat reward.'],
  ['Percy and his pig', 'Between demonstrations', 'A short moment with a character.', 'Uses his own act on the board.'],
];
const row = cells => `| ${cells.join(' | ')} |`;
const table = (heads, rows) => [row(heads), row(heads.map(() => '---')), ...rows.map(row)].join('\n');

export const inventory = () => `# Watch inventory

Generated from the [catalog](../src/watch/catalog.ts) by \`npm run watch:inventory\`. Edit the catalog, or the list of ideas in the [generator](../scripts/watch-inventory.mjs), and run it again. [Watch](watch.md) explains how the parts work.

## Playing now

${table(['Journey', 'App', 'Kind', 'Where', 'Variants', 'Picture', 'Checked at', 'Sound'], catalog.map(journey => [
  `[${journey.title}](https://tuno.cc/watch/?journey=${journey.id})<br>\`${journey.id}\``, areas[journey.area].name, `${journey.experience}, ${journey.energy}`,
  (rotation.includes(journey.id) ? 'Tour, Showcase, Explore' : 'Explore') + (journey.interstitial ? '<br>Between demonstrations' : '') + (stories.includes(journey) ? '<br>Official only' : ''),
  journey.variants.map(item => `\`${item.id}\``).join(', '), `\`${journey.thumbnail}\``, ['1366x768', ...journey.viewports].join(', '), journey.sound ? 'Yes' : 'None in the app here',
]))}

Every variant plays at 1366 × 768 and the first one also at the other sizes, in Chromium and Firefox.

### The Tour and the Showcase

${rotation.map(id => { const { title, experience } = catalog.find(journey => journey.id === id); return `- ${title} (${experience})`; }).join('\n')}

Every round has a new order. Two of the same kind never follow each other. The rest wait on the shelves in Explore.

### Milestones

${catalog.map(journey => `- **${journey.title}:** ${journey.milestones.map(item => `\`${item.id}\`${item.caption ? ` (“${item.caption}”)` : ''}`).join(', ')}`).join('\n')}

## Ideas

Nothing here is started or promised. The last column says what each one is waiting for.

${table(['Idea', 'App', 'What it would show', 'What it needs'], planned)}
`;
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await writeFile(new URL('../docs/watch-inventory.md', import.meta.url), inventory());
