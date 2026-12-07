import mongoose, { Schema } from 'mongoose';
import crypto from 'node:crypto';
import type { BaseDoc, Collection, Driver, Filter, FindOptions, IndexSpec } from './types.js';

/**
 * MongoDB driver (Mongoose). Documents use string UUID ids. Request payloads are validated with
 * Zod at the API layer; Mongoose schemas declare indexes and keep `strict: false` for nested scene data.
 */
export async function createMongoDriver(uri: string): Promise<Driver> {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
  const models = new Map<string, mongoose.Model<BaseDoc>>();

  function make<T extends BaseDoc>(name: string, indexes: IndexSpec[] = []): Collection<T> {
    let model = models.get(name);
    if (!model) {
      const schema = new Schema({ _id: { type: String, required: true }, createdAt: String, updatedAt: String }, { strict: false, versionKey: false, collection: name, minimize: false });
      for (const ix of indexes) schema.index(ix.fields as Record<string, 1 | -1>, { unique: ix.unique, expireAfterSeconds: ix.expireAfterSeconds });
      model = mongoose.model<BaseDoc>(name, schema);
      models.set(name, model);
    }
    const M = model;
    const lean = (d: unknown) => (d ?? null) as T | null;
    return {
      name,
      async insert(doc) {
        const now = new Date().toISOString();
        const d = { ...doc, _id: doc._id ?? crypto.randomUUID(), createdAt: now, updatedAt: now };
        await M.collection.insertOne(d as never);
        return d as T;
      },
      async findById(id) { return lean(await M.findById(id).lean()); },
      async findOne(filter: Filter) { return lean(await M.findOne(filter as never).lean()); },
      async find(filter: Filter = {}, opts: FindOptions = {}) {
        let q = M.find(filter as never);
        if (opts.sort) q = q.sort(opts.sort);
        if (opts.skip) q = q.skip(opts.skip);
        if (opts.limit !== undefined) q = q.limit(opts.limit);
        return (await q.lean()) as unknown as T[];
      },
      async count(filter: Filter = {}) { return M.countDocuments(filter as never); },
      async update(id, patch) {
        const set: Record<string, unknown> = {}, unset: Record<string, 1> = {};
        for (const [k, v] of Object.entries(patch)) { if (k === '_id' || k === 'createdAt') continue; if (v === undefined) unset[k] = 1; else set[k] = v; }
        set.updatedAt = new Date().toISOString();
        return lean(await M.findByIdAndUpdate(id, { $set: set, ...(Object.keys(unset).length ? { $unset: unset } : {}) }, { new: true }).lean());
      },
      async delete(id) { return (await M.deleteOne({ _id: id })).deletedCount === 1; },
      async deleteMany(filter) { return (await M.deleteMany(filter as never)).deletedCount ?? 0; },
    };
  }

  return {
    kind: 'mongo',
    collection: make,
    async close() { await mongoose.disconnect(); },
  };
}
