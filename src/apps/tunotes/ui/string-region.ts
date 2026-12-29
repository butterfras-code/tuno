import type { Area } from '../../../shared/input/string-space.ts';

/** Keep the actual stage inside the clear rectangle. Fixed pads stay in
 * viewport coordinates, including when the clear space is between hands. */
export function stringRegion(host: HTMLElement, area?: Area) {
  host.toggleAttribute('data-string-region',!!area);
  for (const key of ['left','top','width','height'] as const) {
    if (area) host.style.setProperty('--string-'+key,area[key]+'px');
    else host.style.removeProperty('--string-'+key);
  }
}
