/** Asks the class validators which fields and choices they accept, so that a new one cannot slip in unnoticed.
 * `record()` and `choice()` test each name with `list.includes(name)`. Offering a name that nobody would choose shows the list. */
type Validate = (value: unknown) => unknown;
export type Vocabulary = Record<string, string[]>;
const probe = '__class-format-probe__';

function offered(run: () => unknown): string[] | undefined {
  const original = Array.prototype.includes;
  let list: unknown[] | undefined;
  Array.prototype.includes = function (this: unknown[], ...args: [unknown, number?]) {
    if (args[0] === probe) list ??= [...this];
    return original.apply(this, args);
  };
  try { run(); } catch { /* Refusing the probe is the point. */ } finally { Array.prototype.includes = original; }
  return list?.every(item => typeof item === 'string') ? list as string[] : undefined;
}
/** Paths such as `ranges[].source` with the names accepted there. Note IDs differ in each exercise, so they are left out. */
export function vocabulary(validate: Validate, samples: readonly unknown[]): Vocabulary {
  const found = new Map<string, Set<string>>();
  const learn = (path: string, names?: string[]) => { if (names) found.set(path, new Set([...found.get(path) ?? [], ...names])); };
  for (const sample of samples) {
    const visit = (value: unknown, steps: (string | number)[]) => {
      const path = steps.map(step => typeof step === 'number' ? '[]' : '.' + step).join('');
      const changed = (change: (parent: Record<string | number, unknown>, key: string | number) => void) => offered(() => {
        const root = { value: structuredClone(sample) };
        let parent = root as unknown as Record<string | number, unknown>, key: string | number = 'value';
        for (const step of steps) { parent = parent[key] as typeof parent; key = step; }
        change(parent, key); validate(root.value);
      });
      if (typeof value === 'string' && !path.endsWith('.id')) learn(path + '=', changed((parent, key) => { parent[key] = probe; }));
      if (!value || typeof value !== 'object') return;
      if (!Array.isArray(value) && !path.endsWith('.expressions')) learn(path || '.', changed((parent, key) => { (parent[key] as Record<string, unknown>)[probe] = 1; }));
      const entries: [string | number, unknown][] = Array.isArray(value) ? value.slice(0, 4).map((child, i) => [i, child]) : Object.entries(value);
      for (const [key, child] of entries) visit(child, [...steps, path.endsWith('.expressions') ? 0 : key]);
    };
    visit(sample, []);
  }
  return Object.fromEntries([...found].sort(([a], [b]) => a < b ? -1 : 1).map(([path, names]) => [path, [...names].sort()]));
}
