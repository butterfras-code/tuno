import { el } from './components.ts';
import { prepareSuiteOffline } from '../../distribution/suite-offline.ts';
import './app-header.css';
import { activeRoom } from '../classroom/connection.ts';
import { classEntry } from '../classroom/suite.ts';
import { shellBar } from './shell.ts';
import { initTheme } from '../theme/state.ts';

/** Room navigation lives outside the activity so it survives switching to live results. */
export function createAppHeader(title: string, subtitle: string, entry?: HTMLElement) {
  initTheme();
  const header = el('header', 'app-header suite-header');
  const brand = el('div', 'brand');
  brand.append(el('h1', 'wordmark', title));
  if (subtitle) brand.append(el('p', 'tagline', subtitle));
  if (activeRoom()) header.append(brand);
  else header.append(shellBar(brand, entry ?? classEntry()));
  prepareSuiteOffline();
  return header;
}
