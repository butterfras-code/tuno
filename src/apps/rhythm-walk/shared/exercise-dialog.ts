import { button, el } from '../../../shared/ui/components.ts';
import type { createSettingsPage } from './settings.ts';

/** Keep rhythm selection and counting choices in a single cancellable draft. */
export function exerciseDialog(settings: ReturnType<typeof createSettingsPage>, styleDialog?: () => HTMLElement) {
  const customDialog = el('dialog', 'custom-exercise-dialog'); customDialog.id = 'custom-exercise';
  customDialog.setAttribute('aria-labelledby', 'custom-exercise-title');
  const customTitle = el('h2', '', 'Choose rhythms'); customTitle.id = 'custom-exercise-title';
  const openRhythmPicker = () => { settings.beginPresetSelection(); customClose.disabled = !settings.validGeneration(); customDialog.showModal(); };
  const customClose = button('Use these rhythms', () => {
    if (!settings.validGeneration()) return;
    settings.showExample();
    setCountingStep(true);
  }, true);
  function setCountingStep(enabled: boolean) {
    customTitle.textContent = enabled ? 'How to count these rhythms' : 'Choose rhythms';
    customDialog.classList.toggle('practice-dialog', enabled);
    settings.presetChooser.hidden = presetFooter.hidden = enabled;
    const fixtures = customDialog.querySelector('details.testing-fixtures');
    fixtures?.toggleAttribute('hidden', enabled);
    if (enabled) customDialog.append(settings.page);
    else if (styleDialog) styleDialog().append(settings.page);
    else settings.page.remove();
    customDialog.scrollTop = 0;
    if (customDialog.open) {
      customTitle.tabIndex = -1;
      customTitle.focus({ preventScroll: true });
    }
  }
  function closePicker() {
    settings.finishPresetSelection(false);
    customDialog.close();
    setCountingStep(false);
  }
  const cancelPreset = button('Cancel', closePicker);
  const dismissPreset = button('×', closePicker);
  dismissPreset.setAttribute('aria-label', 'Cancel rhythm selection');
  customDialog.addEventListener('cancel', event => { event.preventDefault(); closePicker(); });
  const customHeader = el('div', 'custom-exercise-header'); customHeader.append(customTitle, dismissPreset);
  customDialog.append(customHeader);
  const presetFooter = el('div', 'rhythm-preset-footer'); presetFooter.append(cancelPreset, customClose);
  const more = el('span', 'rhythm-preset-more', 'More below ↓');
  more.setAttribute('aria-hidden', 'true');
  presetFooter.prepend(more);
  customDialog.append(settings.presetChooser, presetFooter);
  const updateScrollHint = () => {
    more.hidden = customDialog.scrollHeight - customDialog.clientHeight - customDialog.scrollTop <= 2;
  };
  const sizes = new ResizeObserver(updateScrollHint);
  sizes.observe(customDialog);
  sizes.observe(settings.presetChooser);
  customDialog.addEventListener('scroll', updateScrollHint);
  for (const event of ['change', 'click']) customDialog.addEventListener(event, () => { customClose.disabled = !settings.validGeneration(); });
  settings.presetTrigger.addEventListener('click', openRhythmPicker);
  return { customDialog, setCountingStep };
}
