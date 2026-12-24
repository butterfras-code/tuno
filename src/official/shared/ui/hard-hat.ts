// The crew hard hat. Rhythm Craft and its badge share it.
export function hardHatDome(classic: boolean): string {
  const stroke = classic ? '#382218' : '#4a2614';
  const sw = classic ? '5.6' : '5.2';
  return `
    <g class="rcb-hardhat-dome" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round">
      <path d="M-122 8 C-120 -92 -52 -114 0 -114 C52 -114 120 -92 122 8 Q0 -16 -122 8 Z" fill="#f6ae1c"/>
      ${classic ? '' : '<path d="M-120 6 Q0 -18 120 6 L116 -13 Q0 -34 -116 -13 Z" fill="#df8e10" opacity=".44" stroke="none"/>'}
      ${classic ? '' : '<path d="M-96 -10 C-90 -70 -56 -90 -26 -94 L-54 -8 Z" fill="#fff29a" stroke="none" opacity=".78"/>'}
      <path d="M-23 -16 L-27 -110 Q0 -122 27 -110 L23 -16 Q0 -24 -23 -16 Z" fill="#ffd952"/>
    </g>`;
}

export function hardHatBrim(classic: boolean): string {
  const stroke = classic ? '#382218' : '#4a2614';
  const sw = classic ? '5.6' : '5.2';
  return `
    <g class="rcb-hardhat-brim" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round">
      <path d="M-130 14 Q0 -12 130 14 Q0 2 -130 14 Z" fill="#120c0e" opacity="${classic ? '.22' : '.34'}" stroke="none"/>
      <path d="M-142 12 Q0 -26 142 12 Q137 29 122 27 Q0 -1 -122 27 Q-137 29 -142 12 Z" fill="#ffdb5e"/>
      <path d="M-122 11 Q0 -18 122 11" fill="none" stroke="#fff5b8" stroke-width="3.4" opacity=".76"/>
    </g>`;
}

/**
 * Yellow construction hard hat centered at (0, 0) along the brow line.
 * Dome spans roughly x=[-124..124], y=[-116..10]; brim spans x=[-144..144], y=[-14..28].
 */
export function hardHat(classic: boolean): string {
  return `<g class="rcb-hardhat">${hardHatDome(classic)}${hardHatBrim(classic)}</g>`;
}
