import { el } from './components.ts';
import './activity-frame.css';

/** Layout only: callers own state, timing and the contents of each region. */
export function activityFrame(node: HTMLElement, options: { contextRail?: boolean } = {}) {
  node.classList.add('activity-frame');
  node.classList.toggle('activity-frame--rail', !!options.contextRail);
  const context = el('div', 'activity-context');
  const task = el('div', 'activity-task');
  const prompt = el('div', 'activity-prompt');
  const response = el('div', 'activity-response input-workspace');
  const feedback = el('div', 'activity-feedback');
  task.append(prompt, response);
  const secondary = el('details', 'activity-secondary');
  const summary = el('summary', '', 'Help and activity details');
  secondary.append(summary);
  secondary.addEventListener('keydown', event => {
    if (event.key === 'Escape' && secondary.open) {
      secondary.open = false; summary.focus(); event.stopPropagation();
    }
  });
  const notice = el('p', 'activity-overflow-warning');
  notice.setAttribute('role', 'status');
  const work = el('div', 'activity-work');
  work.append(notice, task);
  node.append(context, work, secondary, feedback);
  let frame = 0, disposed = false;
  const measure = () => {
    frame = 0;
    // Document origin stays stable while the user scrolls the overflow fallback.
    const top = node.getBoundingClientRect().top + scrollY;
    const available = Math.max(0, (visualViewport?.height ?? innerHeight) - top - 8);
    node.style.setProperty('--activity-available', `${available}px`);
    const origin = node.getBoundingClientRect().top;
    // Prefer prompt above input. Only use lateral space when the intrinsic stack
    // cannot fit. The warning's own height must not change this fit decision.
    const taskTop = task.getBoundingClientRect().top - origin - (notice.offsetHeight ? notice.getBoundingClientRect().height + parseFloat(getComputedStyle(notice).marginTop) + parseFloat(getComputedStyle(notice).marginBottom) : 0);
    const gap = parseFloat(getComputedStyle(task).rowGap) || 0;
    const stacked = prompt.offsetHeight + response.offsetHeight + gap;
    node.dataset.taskLayout = taskTop + stacked <= available + 1 ? 'stacked' : 'lateral';
    const required = taskTop + task.offsetHeight;
    node.dataset.fit = required > available + 1 ? 'overflow' : 'fit';
  };
  const refresh = () => { if (!disposed && !frame) frame = requestAnimationFrame(measure); };
  const observer = new ResizeObserver(refresh);
  observer.observe(node); observer.observe(context); observer.observe(task);
  // Shell wrapping and text changes can move the frame without resizing it.
  if (node.parentElement) observer.observe(node.parentElement);
  window.addEventListener('resize', refresh);
  visualViewport?.addEventListener('resize', refresh);
  document.fonts.ready.then(refresh);
  refresh();
  return { context, task, prompt, response, feedback, secondary, notice, refresh,
    dispose() {
      disposed = true; cancelAnimationFrame(frame); observer.disconnect();
      window.removeEventListener('resize', refresh);
      visualViewport?.removeEventListener('resize', refresh);
    },
  };
}

/** Geometry guard for mounted content, independent of any activity's selectors. */
export function visibleInViewport(node: Element) {
  const box = node.getBoundingClientRect(), style = getComputedStyle(node);
  return box.width > 0 && box.height > 0 && box.top >= 0 && box.left >= 0 &&
    box.bottom <= (visualViewport?.height ?? innerHeight) && box.right <= innerWidth &&
    style.visibility !== 'hidden' && style.display !== 'none';
}
