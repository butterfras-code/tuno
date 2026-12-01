const ns = 'http://www.w3.org/2000/svg';
/** Parse only bundled, project-owned SVGs. No remote artwork or HTML enters this path. */
export function artwork(url: string) {
  const payload = url.slice(url.indexOf(',') + 1);
  const xml = url.slice(0, url.indexOf(',')).includes(';base64') ? atob(payload) : decodeURIComponent(payload);
  const svg = new DOMParser().parseFromString(xml, 'image/svg+xml').documentElement;
  svg.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
  return document.importNode(svg, true) as unknown as SVGSVGElement;
}
export function group(name: string) {
  const node = document.createElementNS(ns, 'g');
  node.setAttribute('class', name);
  return node;
}
