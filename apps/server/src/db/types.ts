/** Minimal Mongo-compatible filter subset supported by both storage drivers. */
export type FilterValue = unknown | { $in?: unknown[]; $nin?: unknown[]; $ne?: unknown; $gt?: unknown; $gte?: unknown; $lt?: unknown; $lte?: unknown; $exists?: boolean; $regex?: string; $options?: string };
export type Filter = Record<string, FilterValue> & { $or?: Filter[] };
export interface FindOptions { sort?: Record<string, 1 | -1>; skip?: number; limit?: number }
export interface BaseDoc { _id: string; createdAt: string; updatedAt: string }

export interface Collection<T extends BaseDoc> {
  name: string;
  insert(doc: Omit<T, 'createdAt' | 'updatedAt' | '_id'> & { _id?: string }): Promise<T>;
  findById(id: string): Promise<T | null>;
  findOne(filter: Filter): Promise<T | null>;
  find(filter?: Filter, opts?: FindOptions): Promise<T[]>;
  count(filter?: Filter): Promise<number>;
  update(id: string, patch: Partial<T>): Promise<T | null>;
  delete(id: string): Promise<boolean>;
  deleteMany(filter: Filter): Promise<number>;
}

export interface Driver {
  kind: 'mongo' | 'file';
  collection<T extends BaseDoc>(name: string, indexes?: IndexSpec[]): Collection<T>;
  close(): Promise<void>;
}
export interface IndexSpec { fields: Record<string, 1 | -1 | 'text'>; unique?: boolean; expireAfterSeconds?: number }
