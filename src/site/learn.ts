import { community, names } from '../shared/brand/names.ts';
import { mountLandscape } from '../official/site/landscape.ts';
import { createAppFooter } from '../shared/ui/app-footer.ts';
import { el } from '../shared/ui/components.ts';
import { backLink } from '../shared/ui/go-back.ts';
import { areas } from '../watch/areas.ts';
import { lessons } from '../watch/lessons/catalog.ts';
import { demonstrationAddress, lessonAddress, libraryAddress, pickLeadLesson, readVisit, saveCutscenes, tour, tourAddress, wayBack, type Visit } from '../watch/library.ts';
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

interface Entry { id: string; title: string; about: string; /** The app, or several. */ where: string }
/** `address` is asked again whenever the visit changes. */
function card(entry: Entry, kind: keyof typeof kinds, address: () => string, changes: (() => void)[], leading = false, domId = entry.id) {
  const node = el('a', `launcher-card lesson-card lesson-card--${kind}${leading ? ' lesson-card--leading' : ''}`), picture = el('span', 'lesson-picture'), label = el('span', 'lesson-kind');
  node.id = domId;
  node.dataset.entry = entry.id;
  const update = () => { node.href = address(); };
  update();
  changes.push(update);
  // Whoever comes back, by any Back there is, goes on from this card.
  node.addEventListener('click', () => history.replaceState(history.state, '', '#' + entry.id));
  // Pictures of the app belong to the official edition. A plain tile does the same job.
  if (community) picture.append(icon(kind));
  else {
    const cover = entry.id + '.cover.webp';
    const file = LESSON_COVERS.includes(cover) ? cover : entry.id + '.webp';
    picture.append(Object.assign(el('img'), { src: '/watch/thumbnails/' + file, alt: '', width: 400, height: 250, loading: leading ? 'eager' : 'lazy' }));
  }
  label.append(icon(kind), kinds[kind].label);
  const words = el('span', 'lesson-words');
  words.append(label, el(leading ? 'h2' : 'h3', 'lesson-title', entry.title), el('p', '', entry.about), el('small', '', entry.where));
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
  backLink(back);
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
  const available = lessons.filter(lesson => CHROMATIC_TUG_OPEN || !lesson.needsTug);
  const featured = pickLeadLesson(available);
  const tryCards = available.map(lesson => card({ ...lesson, where: areas[lesson.area].name }, 'do', () => lessonAddress(lesson.id, visit), changes));
  // The Tour's own list, so the two never differ.
  const list = playlist('library');
  const watching = list.map(journey => card({ ...journey, where: areas[journey.area].name }, 'watch', () => demonstrationAddress(journey.id, visit), changes));
  // Two ways to begin, side by side: sit back, or have a go. Every lesson sits below under Try it yourself.
  const lead = el('section', 'lesson-lead');
  lead.ariaLabel = 'Start here';
  lead.append(card({ ...tour, where: [...new Set(list.map(journey => areas[journey.area].name))].join(' · ') }, 'watch', () => tourAddress(visit), changes, true),
    ...(featured ? [card({ ...featured, where: areas[featured.area].name }, 'do', () => lessonAddress(featured.id, visit), changes, true, 'try-it')] : []));
  main.append(hero, bar, lead, ...(tryCards.length ? [shelf('lessons', 'Try it yourself', tryCards)] : []),
    shelf('demonstrations', 'Watch how it goes', watching), createAppFooter());
  mountLandscape(hero);
  // Someone who comes back goes on from the card they chose. A browser that kept this page kept its place as well.
  const chosen = () => location.hash ? [...main.querySelectorAll<HTMLElement>('.lesson-card')].find(item => '#' + item.id === location.hash) : undefined;
  chosen()?.scrollIntoView({ block: 'center' });
  chosen()?.focus({ preventScroll: true });
  // Firefox lets go of it while it finishes showing the page.
  addEventListener('pageshow', () => setTimeout(() => { if (document.activeElement === document.body) chosen()?.focus({ preventScroll: true }); }));
}
