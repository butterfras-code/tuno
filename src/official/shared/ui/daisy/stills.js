// Still pictures of the same Daisy. Each returns a complete SVG.
import { full } from '../storybook/napper.js';
import { napping as asleep, seated, state } from './acting.js';
const greeting = full({ ...state('wag'), mouth: 0.42, tongue: 0.5, gaze: [-1, 0], ear: 2 });
export const welcome = () => seated.picture(greeting, seated.FRAME.practice);
export const picker = () => seated.picture(greeting, '-150 40 820 820');
export const napping = asleep;
