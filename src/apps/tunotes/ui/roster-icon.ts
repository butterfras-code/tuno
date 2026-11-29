export function rosterIcon(action: 'edit' | 'remove') {
  const path = action === 'edit' ? 'M4 16v4h4L20 8l-4-4Z M14 6l4 4' : 'M6 6l12 12 M18 6L6 18';
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24'); svg.setAttribute('aria-hidden','true');
  svg.setAttribute('focusable','false');
  const mark = document.createElementNS(svg.namespaceURI,'path');
  mark.setAttribute('d',path); mark.setAttribute('fill','none'); mark.setAttribute('stroke','currentColor');
  mark.setAttribute('stroke-width','2'); mark.setAttribute('stroke-linecap','round'); mark.setAttribute('stroke-linejoin','round');
  svg.append(mark); return svg;
}
