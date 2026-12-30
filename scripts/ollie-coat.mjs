// Keep Studio paint IDs for the sleeping drawing and the rig. As in the
// other Storybook portraits, the irises are the only graduated paint.
const coat = '#ce905a', shade = '#ac693e', stripe = '#70402b';
const colors = {
  Tail: shade, 'Far-haunch-Folded-leg': shade, 'Torso-Mantle': coat,
  'Torso-Rib-stripes': stripe, 'Near-haunch-Hip-and-hock': coat, 'Near-haunch-Flank': stripe,
  'Far-foreleg-Leg': '#ba7848', 'Near-foreleg-Leg': coat, 'Near-foreleg-Bracelets': stripe,
  'Chest-Bib': '#ffe1b0', 'Tail-curl-Middle': '#c3834d', 'Tail-curl-Tip': '#543024',
  'Head-Far-ear-Shell': coat, 'Head-Near-ear-Shell': coat, 'Head-Skull-Face': coat,
  'Head-Skull-M': '#613625', 'Head-Muzzle-and-jaw-Chin': '#f5cb98', 'Head-Muzzle-and-jaw-Muzzle': '#ffe1b0',
};
// Keep the lower wrists clear as the toes roll. Broad bands stay above
// the bend so their points never stick out of the forelegs.
const bands = {
  'Far-foreleg-Bracelets': 'M148 308C164 309 177 318 186 333C172 325 161 322 150 323ZM158 349C169 349 180 354 185 364C174 360 166 360 161 361Z',
  'Near-foreleg-Bracelets': 'M201 318C216 303 237 306 245 324C232 315 214 317 202 328ZM202 352C211 341 227 345 233 358C223 352 211 353 202 361Z',
};
const detail = /-(Cast-shadow|Fold|Coat-grain|Elbow|Fleck(-\d)?|Scapula|Neck-grain|Ring-fur|Rim|Tufts|Sunlit-rim|Zygoma|Bridge|Crown|Temple-fur|Guard-hairs|Tear-ducts|Bridge-light|Socket-folds|Lower-lid-light)$/;

export function storybookCoat(svg) {
  return svg.replace(/(<radialGradient id="color-Storybook-([^"]+)"[^>]*>).*?<\/radialGradient>/gs,
    (all, open, name) => colors[name] ? open + `<stop stop-color="${colors[name]}"/></radialGradient>` : all)
    .replace(/<path id="Storybook-([^"]+)"[^>]*\/>/g, (path, name) =>
      bands[name] ? path.replace(/ d="[^"]+"/, ` d="${bands[name]}"`) :
      detail.test(name) && !path.includes('display="none"') ? path.replace('/>', ' display="none"/>') : path);
}
