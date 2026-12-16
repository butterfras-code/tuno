import '../../src/tokens.css';
import '../../src/shared/ui/fonts.css';
import '../../src/shared/ui/controls.css';
import { button, el, field, row, segmentedOption, select } from '../../src/shared/ui/components.ts';
import { THEMES } from '../../src/shared/theme/registry.ts';
import { applyThemeToDocument } from '../../src/shared/theme/state.ts';
import './specimen.css';
import './probe.css';

const requested = new URLSearchParams(location.search).get('theme');
const theme = THEMES.find(item => item.id === requested) ?? THEMES[0];
applyThemeToDocument(theme.id);
const picker = select(THEMES.map(({ id, label }) => ({ value: id, label })), value => {
  const choice = THEMES.find(item => item.id === value);
  if (choice) applyThemeToDocument(choice.id);
});
picker.value = theme.id;
document.body.append(el('h1', '', 'Control reference'), field('Theme', picker));

for (const [id, title] of [
  ['shared', 'Shared controls'],
  ['probe', 'Contrast test palette'],
  ['native', 'Factory markup without component styles'],
] as const) {
  const group = el('section');
  group.id = id;
  const primary = button('Continue', undefined, true);
  const start = button('Start');
  start.classList.add('control--cta');
  const remove = button('Delete');
  remove.classList.add('control--destructive');
  const icon = button('+');
  icon.classList.add('control--icon');
  icon.setAttribute('aria-label', 'Add');
  const disabled = button('Unavailable');
  disabled.disabled = true;
  const toggle = button('Hints', () => {
    toggle.setAttribute('aria-pressed', String(toggle.getAttribute('aria-pressed') !== 'true'));
  });
  toggle.setAttribute('aria-pressed', 'false');
  const actions = row(primary, button('Cancel'), start, remove, icon, disabled, toggle);
  const level = field('Level', select([{ value: '1', label: 'Beginner' }, { value: '2', label: 'Advanced' }]));
  const options = ['Notes', 'Rhythm'].map((label, index) => segmentedOption({
    label, content: el('span', '', label), type: 'radio', name: id,
    checked: index === 0, value: label, changed: () => {},
  }).label);
  const settings = row(level, ...options);
  group.append(el('h2', '', title), actions, settings);
  if (id !== 'native') {
    group.classList.add('ui-controls');
    actions.classList.add('ui-row');
    settings.classList.add('ui-row');
    level.classList.add('ui-field');
    group.querySelectorAll('.control').forEach(node => node.classList.add('ui-control'));
  }
  document.body.append(group);
}
