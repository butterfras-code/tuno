// Executed in the browser. Read the effective style at each scope, including
// the body where illustrated environments can change the root palette.
export function measure(selector) {
  const sample = node => {
    const css = getComputedStyle(node);
    const { x, y, width, height } = node.getBoundingClientRect();
    return {
      tag: node.localName, classes: node.getAttribute('class'),
      label: node.getAttribute('aria-label') || (node.matches('button,.field-label') ? node.innerText : undefined),
      x, y, width, height, overflow: [node.scrollWidth - node.clientWidth, node.scrollHeight - node.clientHeight],
      color: css.color, background: css.backgroundColor, font: css.font, padding: css.padding,
      border: css.borderTop, radius: css.borderRadius, outline: css.outline, offset: css.outlineOffset,
      shadow: css.boxShadow, opacity: css.opacity, decoration: css.textDecorationLine,
      focused: node.matches(':focus-visible'), hover: node.matches(':hover'), active: node.matches(':active'),
      disabled: node.matches(':disabled'), pressed: node.getAttribute('aria-pressed'), checked: node.matches(':checked'),
    };
  };
  return {
    root: sample(document.documentElement), body: sample(document.body),
    items: [...document.querySelectorAll(selector)].filter(node => node.getClientRects().length).map(sample),
  };
}

export function checkPairs(roles = [
  ['.control--primary', 'accent'], ['.control--cta', 'cta'],
  ['.control--destructive', 'destructive'], ['[aria-pressed=true]', 'teal'],
]) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  function luminance(color) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3).reduce((sum, byte, i) => {
      const c = byte / 255;
      return sum + [0.2126, 0.7152, 0.0722][i] * (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
    }, 0);
  }
  const pairs = [];
  // Inspect every matching control against its own palette, including nested groups.
  for (const [selector, role] of roles) {
    for (const node of document.querySelectorAll(selector)) {
      const group = node.closest('.ui-controls');
      if (!group) continue;
      const css = getComputedStyle(node);
      const expected = document.createElement('span');
      expected.style.color = role === 'tint' ? 'var(--color-ink)' : 'var(--color-on-' + role + ')';
      expected.style.backgroundColor = 'var(--color-' + role + ')';
      group.append(expected);
      const target = getComputedStyle(expected);
      const paired = css.color === target.color && css.backgroundColor === target.backgroundColor;
      expected.remove();
      const [dark, light] = [css.color, css.backgroundColor].map(luminance).sort((a, b) => a - b);
      pairs.push({ group: group.id, role, paired, ratio: (light + .05) / (dark + .05) });
    }
  }
  return pairs;
}
