import { community } from '../brand/names.ts';
export const clubs = community
  ? ['Ocean', 'Amber', 'Sky', 'Berry', 'Violet', 'Gold']
  : [
      'Unstoppable Uno',
      'Powerful Percy',
      'Tenacious Trooper',
      'Daring Daisy',
      'Outrageous Ollie',
      'Speedy Squirrels',
    ];
export const clockText = (ms: number) => {
  const n = Math.ceil(Math.max(0, ms) / 1000);
  return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
};
