import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { BaseDoc, Collection, Driver, Filter, FindOptions } from './types.js';
import { matches, applyOptions } from './match.js';

/**
 * Embedded JSON-file document store for local development and tests (no MongoDB needed).
 * Single-process only. Writes are debounced and atomic (temp file + rename).
 * Use MONGODB_URI for production.
 */
export function createFileDriver(dir: string | null): Driver {
  if (dir) fs.mkdirSync(dir, { recursive: true });
  const cols = new Map<string, Collection<BaseDoc>>();
  const timers = new Set<NodeJS.Timeout>();
  const flushers: Array<() => void> = [];

  function make<T extends BaseDoc>(name: string): Collection<T> {
    const file = dir ? path.join(dir, `${name}.json`) : null;
    let data = new Map<string, T>();
    if (file && fs.existsSync(file)) {
      const arr = JSON.parse(fs.readFileSync(file, 'utf8')) as T[];
      data = new Map(arr.map((d) => [d._id, d]));
    }
    let timer: NodeJS.Timeout | null = null;
    const flush = () => {
      if (!file) return;
      const tmp = `${file}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify([...data.values()]));
      fs.renameSync(tmp, file);
    };
    flushers.push(() => { if (timer) { clearTimeout(timer); timers.delete(timer); timer = null; flush(); } });
    const persist = () => {
      if (!file || timer) return;
      timer = setTimeout(() => { timers.delete(timer!); timer = null; flush(); }, 150);
      timers.add(timer);
    };
    const clone = <X>(x: X): X => structuredClone(x);
    return {
      name,
      async insert(doc) {
        const now = new Date().toISOString();
        const d = { ...doc, _id: doc._id ?? crypto.randomUUID(), createdAt: now, updatedAt: now } as T;
        data.set(d._id, clone(d)); persist();
        return d;
      },
      async findById(id) { const d = data.get(id); return d ? clone(d) : null; },
      async findOne(filter) { for (const d of data.values()) if (matches(d, filter)) return clone(d); return null; },
      async find(filter: Filter = {}, opts: FindOptions = {}) { return applyOptions([...data.values()].filter((d) => matches(d, filter)), opts).map(clone); },
      async count(filter: Filter = {}) { let n = 0; for (const d of data.values()) if (matches(d, filter)) n++; return n; },
      async update(id, patch) {
        const d = data.get(id); if (!d) return null;
        const next = { ...d, ...clone(patch), _id: d._id, createdAt: d.createdAt, updatedAt: new Date().toISOString() } as T;
        for (const [k, v] of Object.entries(patch)) if (v === undefined) delete (next as Record<string, unknown>)[k];
        data.set(id, next); persist();
        return clone(next);
      },
      async delete(id) { const ok = data.delete(id); if (ok) persist(); return ok; },
      async deleteMany(filter) { let n = 0; for (const [id, d] of data) if (matches(d, filter)) { data.delete(id); n++; } if (n) persist(); return n; },
    };
  }

  return {
    kind: 'file',
    collection<T extends BaseDoc>(name: string) {
      if (!cols.has(name)) cols.set(name, make<BaseDoc>(name));
      return cols.get(name) as unknown as Collection<T>;
    },
    async close() { flushers.forEach((f) => f()); },
  };
}
