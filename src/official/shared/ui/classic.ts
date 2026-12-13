// Standalone drawings have named editable parts. Inline copies must be safe
// alongside other players' dogs, including multiple instances of one pose.
export function classicDrawing(source: string) {
  const root = new DOMParser().parseFromString(source, 'image/svg+xml').documentElement;
  const parts = new Map<string, SVGElement>();
  for (const node of root.querySelectorAll<SVGElement>('[id]')) {
    parts.set(node.id, node);
    node.dataset.part = node.id;
    node.removeAttribute('id');
  }
  return { root, part: (name: string) => parts.get(name)! };
}
