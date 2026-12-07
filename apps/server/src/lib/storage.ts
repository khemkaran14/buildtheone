import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from '../config.js';

/** Local-disk object storage. Swap for S3-compatible storage by implementing the same functions. */
export const storage = {
  async put(buf: Buffer, ext: string): Promise<string> {
    await fs.mkdir(config.storageDir, { recursive: true });
    const name = `${crypto.randomUUID()}.${ext}`;
    await fs.writeFile(path.join(config.storageDir, name), buf);
    return name;
  },
  async get(name: string): Promise<Buffer> {
    if (!/^[A-Za-z0-9._-]+$/.test(name) || name.includes('..')) throw new Error('bad name');
    return fs.readFile(path.join(config.storageDir, name));
  },
  async remove(name: string) { await fs.rm(path.join(config.storageDir, name), { force: true }); },
};
