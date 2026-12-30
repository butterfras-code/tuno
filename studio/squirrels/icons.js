// Small line drawings for the Workshop's own controls.
const paths = {
  moon: 'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11ZM17 2v5m-2.5-2.5h5',
  sun: 'M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 1 1 9 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4L19 5',
  open: 'M5 19 19 5M6.5 5H19v12.5',
  pause: 'M8 5v14M16 5v14',
  play: 'M6 4v16l13-8Z',
  replay: 'M4 4v6h6M4 10a8.5 8.5 0 1 1 .5 5',
  prev: 'M6 5v14M18 5 9 12l9 7Z',
  next: 'M18 5v14M6 5l9 7-9 7Z',
  pin: 'm14 3 7 7-3 1-4 4v4l-9-9h4l4-4ZM4 20l5-5',
  joints: 'M6 17 11 8m3 0 4 5M7 19a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm8-13a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm7 9a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
  ink: 'M4 20 6 12 16 2l6 6L12 18ZM13 5l6 6M6 13l5 5m3 3h7',
  calm: 'M3 13a2 2 0 1 0 0-4C1 9 1 13 3 13Zm2-1h2l4-6 7 2 3 6H6M10 14l-3 4m9-4 3 4M7 12l5-1 4 3',
  clap: 'M3 10h18v10H3ZM3 10 2 6l17-4 1 4ZM7 5l3 3m3-5 3 3M7 10l3 4m4-4 3 4M3 14h18',
  note: 'M8 17V6l12-3v12M8 9l12-3M8 17c0 4-7 5-7 2s7-5 7-2m12-2c0 4-7 5-7 2s7-5 7-2',
  mic: 'M8.3 6a3.7 3.7 0 0 1 7.4 0v5a3.7 3.7 0 0 1-7.4 0ZM5 10v1a7 7 0 0 0 14 0v-1M12 18v4m-4 0h8',
  phones: 'M3 14v-3a9 9 0 0 1 18 0v3M8 13H5a2 2 0 0 0-2 2v3a2 2 0 0 0 2 2h3Zm8 0h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-3Z',
  cast: 'M2 20v-2c0-6 13-6 13 0v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Zm4-3c4 0 4 6 0 7m1 3q5 0 5 6',
  burst: 'm12 2 2.5 7L22 7l-5 6 4 6-7-2-2 5-3-6-7 2 5-6-4-7 7 4Z',
  hands: 'M7 21 3 16l-2-5 1-1 3 3-2-7 2-1 2 6V4l2 1 1 9-1 5M17 21l4-5 2-5-1-1-3 3 2-7-2-1-2 6V4l-2 1-1 9 1 5M12 2v3',
  save: 'M4 15v5h16v-5M12 3v12m-5-5 5 5 5-5',
  feedback: 'M12 4H4a1 1 0 0 0-1 1v15a1 1 0 0 0 1 1h15a1 1 0 0 0 1-1v-7M8 16l1-4L19 2l3 3L12 15ZM16 5l3 3',
};
export function icon(node, name) {
  node.querySelector('svg')?.remove();
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('viewBox', '0 0 24 24');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', paths[name]);
  path.setAttribute('fill', name === 'play' ? 'currentColor' : 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', name === 'pause' ? '4' : '2');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.append(path);
  node.prepend(svg);
}
