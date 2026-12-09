import { button } from '../ui/components.ts';
import { onUnmount } from '../ui/unmount.ts';
import { showWonderlandToast } from './garland.ts';
import { PUBLIC_THEMES, SECRET_THEME_ID, getThemeDefinition, type ThemeId } from './registry.ts';
import { cycleTheme, getTheme, initTheme, subscribeTheme, toggleSecretTheme } from './state.ts';

const DOUBLE_CLICK_MS = 320;

/**
 * Shared footer theme switch.
 * Publicly acts as a two-state Holiday theme On/Off toggle across PUBLIC_THEMES,
 * while hiding the Festive Wonderland Easter egg behind a double-click, double-tap, or Shift+Enter/Space.
 */
export function createThemeControl(): HTMLButtonElement {
  const control = button('');
  control.classList.add('theme-toggle');

  let pendingTimer: number | undefined;
  let lastSecretToggleAt = -Infinity;
  let shiftSecretKeyAt = -Infinity;

  const clearPending = () => {
    if (pendingTimer !== undefined) {
      window.clearTimeout(pendingTimer);
      pendingTimer = undefined;
    }
  };

  const activateSecret = () => {
    clearPending();
    lastSecretToggleAt = performance.now();
    const next = toggleSecretTheme();
    if (next === SECRET_THEME_ID) showWonderlandToast();
  };

  control.addEventListener('keydown', event => {
    if (event.shiftKey && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      shiftSecretKeyAt = performance.now();
      activateSecret();
    }
  });

  control.addEventListener('click', event => {
    if (event.detail === 0) {
      if (performance.now() - shiftSecretKeyAt < 400) {
        shiftSecretKeyAt = -Infinity;
        return;
      }
      if (event.shiftKey) activateSecret();
      else {
        clearPending();
        cycleTheme();
      }
      return;
    }
    if (pendingTimer !== undefined) {
      activateSecret();
    } else {
      pendingTimer = window.setTimeout(() => {
        pendingTimer = undefined;
        cycleTheme();
      }, DOUBLE_CLICK_MS);
    }
  });

  control.addEventListener('dblclick', () => {
    if (performance.now() - lastSecretToggleAt < 500) return;
    activateSecret();
  });

  const sync = (theme: ThemeId) => {
    const def = getThemeDefinition(theme);
    if (theme === SECRET_THEME_ID) {
      control.textContent = `Holiday theme: ${def.shortLabel}`;
      control.setAttribute('aria-pressed', 'true');
      control.setAttribute(
        'aria-label',
        `${def.label} theme active. Click to turn off holiday theme, or double-click to return to Fireside holiday theme.`,
      );
    } else if (PUBLIC_THEMES.length === 2) {
      const on = theme !== 'default';
      control.textContent = on ? 'Holiday theme: On' : 'Holiday theme: Off';
      control.setAttribute('aria-pressed', String(on));
      control.setAttribute(
        'aria-label',
        on ? 'Turn off holiday theme and return to default appearance' : 'Turn on Fireside holiday theme',
      );
    } else {
      control.textContent = `Theme: ${def.label}`;
      control.removeAttribute('aria-pressed');
      control.setAttribute('aria-label', `Current theme: ${def.label}. Activate to switch themes.`);
    }
  };
  initTheme();
  sync(getTheme());
  const unsubscribe = subscribeTheme(sync);
  onUnmount(control, () => {
    clearPending();
    unsubscribe();
  });
  return control;
}
