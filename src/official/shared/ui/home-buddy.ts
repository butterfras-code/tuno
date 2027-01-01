import type { Buddy } from '../../../shared/theme/buddy.ts';
import { portrait } from './buddies.ts';

// Keep each character's SVG paint servers and clipping paths private to its image.
export function homeBuddy(id: Buddy, x: number, y: number, width: number, height: number, crop = false) {
  return `<image href="${portrait(id, crop)}" x="${x}" y="${y}" width="${width}" height="${height}"/>`;
}
