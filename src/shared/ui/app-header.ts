import { el } from './components.ts';
import { prepareSuiteOffline } from '../../distribution/suite-offline.ts';
import './app-header.css';
import { initTheme } from '../theme/state.ts';

/** Shared presentation only; each application owns its navigation and state. */
export function createAppHeader(title: string, subtitle: string, parent = { label: '← Tools', href: '/' }) {
  initTheme();
  const header = el('header', 'app-header suite-header');
  const tools = el('a', 'control suite-tools', parent.label);
  tools.href = parent.href;
  const brand = el('div', 'brand');
  brand.append(el('h1', 'wordmark', title));
  if (subtitle) brand.append(el('p', 'tagline', subtitle));
  header.append(tools, brand);
  prepareSuiteOffline();
  return header;
}
