import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const PARSEABLE = /\.(?:[cm]?js|tsx?|mts)$/;
const DIR_FILES = /\.(?:[cm]?js|tsx?|mts|json)$/;
const ROOT_SELF = new Set(['.', './', '..', '../']);

function stripComments(source) {
  return source.replace(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (match, literal) => literal ?? ' ');
}

function directoryPrefix(specifier) {
  const slash = specifier.lastIndexOf('/');
  return slash >= 0 ? specifier.slice(0, slash + 1) : '';
}

/** Extracts relative local specifiers referenced by static/dynamic imports, template imports, and import.meta.url. */
export function extractSpecifiers(source) {
  const text = stripComments(source);
  const found = new Set();
  const add = value => {
    if (!value || ROOT_SELF.has(value)) return;
    if (value.startsWith('./') || value.startsWith('../')) found.add(value);
  };
  for (const match of text.matchAll(/(?:^|[\n;{}])\s*(?:import|export)\s+(?:type\s+)?(?:[\w*{}\s,$]+?\s+from\s+)?['"](\.{1,2}(?:\/[^'"]*)?)['"]/gm)) {
    add(match[1]);
  }
  for (const match of text.matchAll(/\bimport\s*\(\s*['"](\.{1,2}(?:\/[^'"]*)?)['"](?:\s+as\s+[^,)]+)?(?:\s*,[\s\S]*?)?\)/g)) {
    add(match[1]);
  }
  for (const match of text.matchAll(/\bimport\s*\(\s*`(\.{1,2}(?:\/[^$`]*)?)\$\{[^`]*`(?:\s+as\s+[^,)]+)?(?:\s*,[\s\S]*?)?\)/g)) {
    const prefix = directoryPrefix(match[1]);
    if (prefix) add(prefix);
  }
  for (const match of text.matchAll(/\bnew\s+URL\(\s*['"](\.{1,2}(?:\/[^'"]*)?)['"]\s*,\s*import\.meta\.url\s*\)/g)) {
    add(match[1]);
  }
  return [...found];
}

function toPosixRelative(root, absolute) {
  const rel = path.relative(root, absolute).split(path.sep).join('/');
  if (!rel || rel.startsWith('../') || rel === '..' || path.isAbsolute(rel)) return undefined;
  return rel;
}

function listDirectoryFiles(root, absDir) {
  const files = [];
  let entries;
  try { entries = readdirSync(absDir, { recursive: true, withFileTypes: true }); } catch { return files; }
  for (const entry of entries) {
    if (!entry.isFile() || !DIR_FILES.test(entry.name)) continue;
    const rel = toPosixRelative(root, path.join(entry.parentPath, entry.name));
    if (rel && !/(^|\/)node_modules\//.test(rel)) files.push(rel);
  }
  return files.sort();
}

/** Resolves a local relative specifier inside `root`, returning zero or more POSIX relative file paths. */
export function resolveLocalImport(root, fromRelPath, specifier) {
  if (!specifier || ROOT_SELF.has(specifier)) return [];
  const baseDir = path.posix.dirname(fromRelPath.split(path.sep).join('/'));
  const clean = specifier.split(/[?#]/)[0];
  if (!clean.startsWith('./') && !clean.startsWith('../')) return [];
  const absRoot = path.resolve(root);
  const absTarget = path.resolve(absRoot, baseDir, clean);
  const relTarget = toPosixRelative(absRoot, absTarget);
  if (!relTarget || /(^|\/)node_modules\//.test(relTarget)) return [];

  const isDir = existsSync(absTarget) && statSync(absTarget).isDirectory();
  if (clean.endsWith('/') || isDir) {
    if (!isDir) return [];
    return listDirectoryFiles(absRoot, absTarget);
  }

  const candidates = [
    absTarget,
    `${absTarget}.ts`,
    `${absTarget}.mjs`,
    `${absTarget}.js`,
    `${absTarget}.json`,
    path.join(absTarget, 'index.ts'),
    path.join(absTarget, 'index.mjs'),
    path.join(absTarget, 'index.js'),
  ];
  if (clean.endsWith('.js')) {
    candidates.push(`${absTarget.slice(0, -3)}.ts`);
  }
  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) {
      const rel = toPosixRelative(absRoot, candidate);
      if (rel && !/(^|\/)node_modules\//.test(rel)) return [rel];
    }
  }
  return [];
}

/** Collects sorted unique POSIX relative dependency paths reachable from `entryRelPaths`. */
export function collectDependencies(root, entryRelPaths, cache = new Map()) {
  const absRoot = path.resolve(root);
  const seen = new Set();
  const queue = [];
  for (const entry of entryRelPaths) {
    const normalized = entry.split(path.sep).join('/');
    const abs = path.resolve(absRoot, normalized);
    if (!existsSync(abs) || !statSync(abs).isFile()) continue;
    const rel = toPosixRelative(absRoot, abs);
    if (rel && !seen.has(rel)) {
      seen.add(rel);
      queue.push(rel);
    }
  }
  while (queue.length) {
    const current = queue.shift();
    if (!PARSEABLE.test(current)) continue;
    let resolved = cache.get(current);
    if (!resolved) {
      resolved = new Set();
      let source = '';
      try { source = readFileSync(path.join(absRoot, current), 'utf8'); } catch { source = ''; }
      for (const spec of extractSpecifiers(source)) {
        for (const dep of resolveLocalImport(absRoot, current, spec)) resolved.add(dep);
      }
      cache.set(current, resolved);
    }
    for (const dep of resolved) {
      if (!seen.has(dep)) {
        seen.add(dep);
        queue.push(dep);
      }
    }
  }
  return [...seen].sort();
}

/** Builds forward and reverse dependency maps for the given entry files. */
export function buildReverseGraph(root, entryRelPaths) {
  const cache = new Map();
  const deps = new Map();
  const reverse = new Map();
  for (const entry of entryRelPaths) {
    const normalized = entry.split(path.sep).join('/');
    const reachable = new Set(collectDependencies(root, [normalized], cache));
    deps.set(normalized, reachable);
    for (const dep of reachable) {
      let owners = reverse.get(dep);
      if (!owners) { owners = new Set(); reverse.set(dep, owners); }
      owners.add(normalized);
    }
  }
  return { deps, reverse };
}
