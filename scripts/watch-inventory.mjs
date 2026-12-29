/** Writes docs/watch-inventory.md from the catalog: npm run watch:inventory. A test keeps the two together. */
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { areas, catalog } from '../src/watch/catalog.ts';
import { names } from '../src/shared/brand/names.ts';

/** Ideas that have no journey yet. An idea leaves this list when its journey joins the catalog. */
const planned = [
  [`${names.rhythm} Dig`, names.rhythm, 'Dig through the layers and stop at one that feels right.', 'Uses the existing rhythm frame.'],
  [names.board, names.board, 'Put a timer, a metronome and today’s plan on the board.', 'Needs the whole board in a frame. Today’s frame holds the celebration alone.'],
  ['Tuner', names.tuno, 'A note settles into tune.', 'Needs a recorded or generated pitch in place of the microphone, which Watch never turns on.'],
  ['Make it yours', 'Several', 'One quick run through themes, buddies and layouts.', 'Needs a journey that can cross from one frame to another.'],
  [names.explorer, names.tunotes, 'Try fingerings and hear what they play.', 'Uses the existing notes frame.'],
  [names.craft, names.rhythm, 'Build a rhythm and play it back.', 'Best with sound. Must also make sense in silence.'],
  [names.relay, names.tunotes, 'Pass the bun before the count runs out.', 'Needs several players from one hand.'],
  [names.guard, names.tunotes, 'Name notes to keep the squirrels out.', 'Runs on its own clock, so check that a pause holds it.'],
  [names.memory, names.tunotes, 'Listen, remember and play it back.', 'Depends on hearing. Needs a picture that explains it in silence.'],
  [names.sweeper, names.tunotes, 'Clear the yard one rhythm at a time.', 'Uses the existing notes frame.'],
  [names.merge, names.tunotes, 'Join two notes into a longer one.', 'Uses the existing notes frame.'],
  [names.metronome, names.tuno, 'Set a tempo with a tap.', 'Needs a frame for the tune page.'],
  ['Class', 'Class Mode', 'A teacher starts an activity and a class answers.', 'Needs a rehearsed room that never touches the class service.'],
  [`${names.character} catches a treat`, 'Between demonstrations', 'A short moment with a character.', 'Uses the real treat reward.'],
  ['Percy and his pig', 'Between demonstrations', 'A short moment with a character.', 'Needs its own artwork entry, as every drawing does.'],
];
const row = cells => `| ${cells.join(' | ')} |`;
const table = (heads, rows) => [row(heads), row(heads.map(() => '---')), ...rows.map(row)].join('\n');

export const inventory = () => `# Watch inventory

Generated from the [catalog](../src/watch/catalog.ts) by \`npm run watch:inventory\`. Edit the catalog, or the list of ideas in the [generator](../scripts/watch-inventory.mjs), and run it again. [Watch](watch.md) explains how the parts work.

## Playing now

${table(['Journey', 'App', 'Where', 'Variants', 'Picture', 'Checked at', 'Sound'], catalog.map(journey => [
  `[${journey.title}](https://tuno.cc/watch/?journey=${journey.id})<br>\`${journey.id}\``, areas[journey.area].name,
  (journey.tour ? 'Tour, Explore, Showcase' : 'Explore, Showcase') + (journey.interstitial ? '<br>Between demonstrations' : ''),
  journey.variants.map(item => `\`${item.id}\``).join(', '), `\`${journey.thumbnail}\``, ['1366x768', ...journey.viewports].join(', '), journey.sound ? 'Yes' : 'None in the app here',
]))}

Every variant plays at 1366 × 768 and the first one also at the other sizes, in Chromium and Firefox. The Showcase follows this order and starts over at the end.

### Milestones

${catalog.map(journey => `- **${journey.title}:** ${journey.milestones.map(item => `\`${item.id}\`${item.caption ? ` (“${item.caption}”)` : ''}`).join(', ')}`).join('\n')}

## Ideas

Nothing here is started or promised. The last column says what each one is waiting for.

${table(['Idea', 'App', 'What it would show', 'What it needs'], planned)}
`;
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await writeFile(new URL('../docs/watch-inventory.md', import.meta.url), inventory());
