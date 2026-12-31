import { community, names } from '../shared/brand/names.ts';
import { mountLandscape } from '../official/site/landscape.ts';
import { createAppFooter } from '../shared/ui/app-footer.ts';
import { el } from '../shared/ui/components.ts';
import { areas, type Area } from '../watch/areas.ts';
import { lessons } from '../watch/lessons/catalog.ts';
import { demonstrationAddress, lessonAddress, libraryAddress, readVisit, saveCutscenes, wayBack, type Visit } from '../watch/library.ts';
import { playlist } from '../watch/program.ts';

const kinds = {
  // An open hand and a play button. The words beside them say it too.
  do: { label: 'You do this one', icon: 'M8 12V5.5a1.5 1.5 0 0 1 3 0V11m0-6.5v-1a1.5 1.5 0 0 1 3 0V11m0-5.5a1.5 1.5 0 0 1 3 0V12m0-3.5a1.5 1.5 0 0 1 3 0V15a7 7 0 0 1-7 7h-1.5a6 6 0 0 1-4.8-2.4L4.3 15a1.6 1.6 0 0 1 2.5-2L8 14.5V12' },
  watch: { label: 'Watch', icon: 'M8 5.5v13l10.5-6.5z' },
} as const;
function icon(kind: keyof typeof kinds) {
  const node = el('span', 'lesson-icon');
  node.ariaHidden = 'true';
  node.innerHTML = `<svg viewBox="0 0 24 24" fill="${kind === 'watch' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${kinds[kind].icon}"/></svg>`;
  return node;
}

interface Entry { id: string; title: string; about: string; area: Area }
/** `address` is asked again whenever the visit changes. */
function card(entry: Entry, kind: keyof typeof kinds, address: () => string, changes: (() => void)[]) {
  const node = el('a', `launcher-card lesson-card lesson-card--${kind}`), picture = el('span', 'lesson-picture'), label = el('span', 'lesson-kind');
  node.id = entry.id;
  const update = () => { node.href = address(); };
  update();
  changes.push(update);
  // Pictures of the app belong to the official edition. A plain tile does the same job.
  if (community) picture.append(icon(kind));
  else picture.append(Object.assign(el('img'), { src: `/watch/thumbnails/${entry.id}.webp`, alt: '', width: 400, height: 250, loading: 'lazy' }));
  label.append(icon(kind), kinds[kind].label);
  const words = el('span', 'lesson-words');
  words.append(label, el('h3', '', entry.title), el('p', '', entry.about), el('small', '', areas[entry.area].name));
  node.append(picture, words);
  return node;
}
function shelf(name: string, title: string, cards: HTMLElement[]) {
  const section = el('section', 'lesson-shelf ' + name), heading = el('h2', '', title), list = el('div', 'lesson-cards');
  heading.id = name;
  section.setAttribute('aria-labelledby', heading.id);
  list.append(...cards);
  section.append(heading, list);
  return section;
}

/** The tutorials: lessons to do, and what the Grand Tour plays, one at a time. */
export function mountLibrary(main: HTMLElement) {
  let visit: Visit = readVisit(location.search);
  const changes: (() => void)[] = [];
  const hero = el('header', 'launcher-brand');
  hero.append(el('h1', '', names.tutorials), el('p', '', names.tutorialsLine));

  const bar = el('div', 'lesson-bar'), way = wayBack(visit), back = el('a', 'lesson-back', way.label);
  back.href = way.href;
  bar.append(back);
  if (!community) {
    const choice = el('label', 'lesson-cutscenes'), input = el('input');
    input.type = 'checkbox';
    input.setAttribute('role', 'switch');
    input.checked = visit.cutscenes;
    input.autocomplete = 'off';
    input.onchange = () => {
      visit = { ...visit, cutscenes: input.checked };
      saveCutscenes(visit.cutscenes);
      history.replaceState(null, '', libraryAddress(visit));
      for (const change of changes) change();
    };
    choice.append(input, 'Squirrel cutscenes');
    bar.append(choice);
  }

  // The first lesson is about the setup sentence, so it is here only while that is.
  const doing = CHROMATIC_TUG_OPEN ? lessons.map(lesson => card(lesson, 'do', () => lessonAddress(lesson.id, visit), changes)) : [];
  // The Tour's own list, so the two never differ.
  const watching = playlist('library').map(journey => card(journey, 'watch', () => demonstrationAddress(journey.id, visit), changes));
  main.append(hero, bar, ...(doing.length ? [shelf('lessons', 'Try it yourself', doing)] : []),
    shelf('demonstrations', 'Watch how it goes', watching), createAppFooter());
  mountLandscape(hero);
  // Someone who comes back goes on from the card they chose.
  const chosen = location.hash && [...main.querySelectorAll<HTMLElement>('.lesson-card')].find(item => '#' + item.id === location.hash);
  if (chosen) { chosen.scrollIntoView({ block: 'center' }); chosen.focus({ preventScroll: true }); }
}
