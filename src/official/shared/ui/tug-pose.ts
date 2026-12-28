import { rig } from './percy-tug.js';

export const tugName = 'Percy';
export const animated = true;
// The editable rig emits the same paths in the same order at every pose.
// Mount once, then patch only changed paths and transforms (including eyelids).
function layer(node: SVGGElement, prefix: string) {
  let parts: Element[] | undefined;
  return (markup: string) => {
    if (!parts) {
      node.innerHTML = markup.replaceAll('id="', 'id="' + prefix).replaceAll('url(#', 'url(#' + prefix);
      parts = Array.from(node.querySelectorAll('[transform],[d]'));
      return;
    }
    let i = 0;
    for (const [, name, value] of markup.matchAll(/ (transform|d)="([^"]*)"/g)) {
      const part = parts[i++]!;
      if (part.getAttribute(name!) !== value) part.setAttribute(name!, value!);
    }
  };
}
let nextPoseId = 0;
export function tugPose(defs: SVGDefsElement, body: SVGGElement, head: SVGGElement) {
  const prefix = 'tug-' + ++nextPoseId + '-';
  defs.innerHTML = rig.defs.replaceAll('id="', 'id="' + prefix).replaceAll('url(#', 'url(#' + prefix);
  const back = layer(body, prefix),
    front = layer(head, prefix);
  return (t: number, tension: number, tilt: number, phase: number, active: number) => {
    const frame = rig.dog(t, tension, tilt, phase, active);
    back(frame.body);
    front(frame.head);
    return { x: frame.x, y: frame.y };
  };
}
