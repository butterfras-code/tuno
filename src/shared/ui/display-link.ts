import artwork from '../../official/assets/character/show-tail.svg';
import { names } from '../brand/names.ts';
import { el } from './components.ts';

export function displayArt() {
  return Object.assign(el('img', 'display-art'), { src: artwork, alt: '', width: 48, height: 48 });
}

export function displayLink(style: string) {
  const link = el('a', style + ' display-link');
  link.href = '/board/';
  link.ariaLabel = names.board + ' · Classroom Display';
  link.title = 'Open the classroom display without starting or joining a class';
  link.ariaDescription = link.title;
  const label = el('span', '', names.board);
  label.append(el('small', '', 'Classroom Display'));
  link.append(displayArt(), label);
  return link;
}
