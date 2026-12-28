import pip from './pip.svg';

export const sheet = pip;
export function tile(_role: 'pair' | 'left' | 'right' | 'solo', _seconds: number | null) {
  return { x: 0, y: 0, width: 0, height: 0 };
}
