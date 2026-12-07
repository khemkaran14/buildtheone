import type { Filter, FindOptions } from './types.js';

const get = (o: unknown, path: string): unknown => path.split('.').reduce<unknown>((a, k) => (a == null ? undefined : (a as Record<string, unknown>)[k]), o);
const cmp = (a: unknown, b: unknown) => (a === b ? 0 : (a as never) < (b as never) ? -1 : 1);
const eq = (v: unknown, x: unknown) => (Array.isArray(v) ? v.includes(x) : v === x);

export function matches(doc: unknown, filter: Filter = {}): boolean {
  for (const [key, cond] of Object.entries(filter)) {
    if (key === '$or') { if (!(cond as Filter[]).some((f) => matches(doc, f))) return false; continue; }
    const v = get(doc, key);
    if (cond && typeof cond === 'object' && !Array.isArray(cond) && Object.keys(cond).some((k) => k.startsWith('$'))) {
      const c = cond as Record<string, unknown>;
      if ('$in' in c && !(c.$in as unknown[]).some((x) => eq(v, x))) return false;
      if ('$nin' in c && (c.$nin as unknown[]).some((x) => eq(v, x))) return false;
      if ('$ne' in c && eq(v, c.$ne)) return false;
      if ('$exists' in c && (v !== undefined && v !== null) !== c.$exists) return false;
      if ('$gt' in c && !(v != null && cmp(v, c.$gt) > 0)) return false;
      if ('$gte' in c && !(v != null && cmp(v, c.$gte) >= 0)) return false;
      if ('$lt' in c && !(v != null && cmp(v, c.$lt) < 0)) return false;
      if ('$lte' in c && !(v != null && cmp(v, c.$lte) <= 0)) return false;
      if ('$regex' in c) {
        const re = new RegExp(c.$regex as string, (c.$options as string) ?? '');
        if (!(Array.isArray(v) ? v.some((x) => re.test(String(x))) : typeof v === 'string' && re.test(v))) return false;
      }
    } else if (!eq(v, cond)) return false;
  }
  return true;
}

export function applyOptions<T>(docs: T[], opts: FindOptions = {}): T[] {
  let out = docs;
  if (opts.sort) {
    const entries = Object.entries(opts.sort);
    out = [...out].sort((a, b) => {
      for (const [k, dir] of entries) { const c = cmp(get(a, k) ?? '', get(b, k) ?? ''); if (c) return c * dir; }
      return 0;
    });
  }
  const skip = opts.skip ?? 0;
  return opts.limit !== undefined ? out.slice(skip, skip + opts.limit) : out.slice(skip);
}

export const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
