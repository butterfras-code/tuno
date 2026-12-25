// Still pictures of the same Trooper. Each returns a complete SVG.
import { asleep, cushion, FRAME, picture, state } from './acting.js';
const inFrame = (svg, frame) => svg.replace(/viewBox="[^"]*"/, `viewBox="${frame}"`);
const greeting = { ...state('happy'), near: 0, far: 0, mouth: 0.4, gaze: [-4, 0] };
export const welcome = () => picture(greeting, FRAME.practice);
export const picker = () => inFrame(welcome(), '-62 -56 640 640');
export const napping = () => picture(asleep, FRAME.bed, cushion());
