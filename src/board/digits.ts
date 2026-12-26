import { el, icon } from './ui.ts';

const longest = 24 * 3600 - 1;
const pad = (n: number) => String(n).padStart(2, '0');

/**
 * The timer's digits. Unlocked, each pair has an arrow above and below and can be typed over in place.
 * Locked, only the digits show. They keep the same size and position, so nothing jumps when time starts.
 */
export function timeDigits(change: (seconds: number) => void, done: () => void) {
  const node = el('div', 'time');
  let total = 0,
    locked = true,
    release = () => {},
    editing: (() => void) | undefined,
    announce = 0;
  // Arrows leave focus on themselves, so say the result once the teacher pauses.
  const spoken = el('span', 'spoken');
  spoken.role = 'status';

  const units = (
    [
      ['hour', 3600, 3600],
      ['minute', 60, 60],
      ['second', 1, 5],
    ] as const
  ).map(([name, size, step]) => {
    const cell = el('span', 'unit'),
      pair = el('span', 'pair'),
      text = el('span', 'digits'),
      input = el('input', 'typed');
    const value = () => (size === 3600 ? Math.floor(total / 3600) : Math.floor(total / size) % 60);
    input.inputMode = 'numeric';
    input.maxLength = 2;
    input.enterKeyHint = 'done';
    input.autocomplete = 'off';
    input.role = 'spinbutton';
    input.ariaLabel = name[0]!.toUpperCase() + name.slice(1) + 's';
    input.ariaValueMin = '0';
    input.ariaValueMax = size === 3600 ? '23' : '59';

    // Land on whole steps, so 00:07 goes to 00:10 and not 00:12.
    function next(direction: number) {
      const to =
        size === 1
          ? (direction > 0 ? Math.floor(total / step) + 1 : Math.ceil(total / step) - 1) * step
          : total + direction * step;
      return to < 0 || (to > longest && total === longest) ? total : Math.min(longest, to);
    }
    function nudge(direction: number) {
      editing?.();
      const to = next(direction);
      if (locked || to === total) return false;
      change(to);
      // A pair that still has the cursor starts over from the new time.
      const field = units.find((unit) => unit.input === document.activeElement);
      if (field?.cell.hidden) units[1]!.input.focus();
      else field?.edit();
      clearTimeout(announce);
      announce = window.setTimeout(() => (spoken.textContent = time(total)), 600);
      return true;
    }
    const arrows = ([1, -1] as const).map((direction) => {
      const b = el('button', 'step');
      b.type = 'button';
      b.ariaLabel = (direction > 0 ? 'Add ' : 'Remove ') + (step === 5 ? '5 seconds' : '1 ' + name);
      b.append(icon(direction > 0 ? 'up' : 'down'));
      let hold = 0,
        repeated = false;
      const end = () => {
        clearTimeout(hold);
        if (release === end) release = () => {};
      };
      b.onpointerdown = (e) => {
        if (e.button || !e.isPrimary) return;
        release();
        release = end;
        repeated = false;
        let pace = 260;
        const run = () => {
          repeated = true;
          if (!nudge(direction)) return end();
          hold = window.setTimeout(run, pace);
          pace = Math.max(55, pace * 0.88);
        };
        hold = window.setTimeout(run, 450);
        b.setPointerCapture(e.pointerId);
      };
      b.onpointerup = b.onpointercancel = b.onlostpointercapture = end;
      b.oncontextmenu = (e) => e.preventDefault();
      // A tap, or the keyboard. A swipe that scrolls the board never gets here.
      b.onclick = () => {
        if (!repeated) nudge(direction);
        repeated = false;
      };
      return { b, direction };
    });

    function edit() {
      editing?.();
      input.value = text.textContent;
      input.select();
      const before = total,
        others = total - value() * size;
      let last = input.value;
      input.oninput = () => {
        last = input.value = input.value.replace(/\D/g, '');
        // The other pairs wait to be redrawn until this one is finished, so 90 minutes can be typed.
        if (last) change(Math.min(longest, others + Number(last) * size));
        else if (total !== before) change(before);
      };
      editing = () => {
        editing = undefined;
        input.oninput = null;
        draw();
      };
      input.onkeydown = (e) => {
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          nudge(e.key === 'ArrowUp' ? 1 : -1);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          editing?.();
          done();
        } else if (e.key === 'Escape' && total !== before) {
          // The first Escape takes the typing back. The next one is for the board.
          e.stopPropagation();
          change(before);
          edit();
        }
      };
    }
    input.onfocus = edit;
    input.onclick = () => input.select();
    input.onblur = () => editing?.();
    pair.append(text, input);
    cell.append(arrows[0]!.b, pair, arrows[1]!.b);
    return { size, cell, text, input, arrows, value, next, edit };
  });
  const colons = [el('span', 'colon', ':'), el('span', 'colon', ':')];
  node.append(units[0]!.cell, colons[0]!, units[1]!.cell, colons[1]!, units[2]!.cell, spoken);

  function draw() {
    node.ariaLabel = time(total);
    if (editing) return;
    const long = total >= 3600;
    units[0]!.cell.hidden = colons[0]!.hidden = !long;
    colons[0]!.textContent = long ? ':' : '';
    node.style.setProperty('--digits', long ? '8' : '5');
    for (const { size, text, input, value, arrows, next } of units) {
      text.textContent = size === 3600 && !long ? '' : pad(value());
      input.ariaValueNow = String(value());
      input.ariaValueText = value() + ' ' + input.ariaLabel!.toLowerCase();
      for (const { b, direction } of arrows) b.ariaDisabled = String(next(direction) === total);
    }
  }
  const time = (s: number) =>
    (s >= 3600 ? pad(Math.floor(s / 3600)) + ':' : '') + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60);
  draw();
  return {
    node,
    show(seconds: number) {
      if (seconds === total) return;
      total = seconds;
      draw();
    },
    lock(on: boolean) {
      if (on) {
        release();
        editing?.();
        clearTimeout(announce);
        spoken.textContent = '';
      }
      locked = on;
      node.role = on ? 'timer' : 'group';
      node.classList.toggle('settable', !on);
      for (const { text } of units) text.ariaHidden = String(!on);
      for (const { input } of units) input.disabled = on;
    },
    /** Finish a pair that is still being typed. */
    commit: () => editing?.(),
    dispose() {
      release();
      clearTimeout(announce);
    },
  };
}
