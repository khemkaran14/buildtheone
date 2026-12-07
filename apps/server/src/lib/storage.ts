import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { config } from '../config.js';

export interface Storage {
  kind: 'local' | 's3';
  put(buf: Buffer, ext: string, mime: string): Promise<string>;
  get(name: string): Promise<Buffer>;
  remove(name: string): Promise<void>;
}

const validName = (name: string) => /^[A-Za-z0-9._-]+$/.test(name) && !name.includes('..');
const newName = (ext: string) => `${crypto.randomUUID()}.${ext}`;

const local: Storage = {
  kind: 'local',
  async put(buf, ext) {
    await fs.mkdir(config.storageDir, { recursive: true });
    const name = newName(ext);
    await fs.writeFile(path.join(config.storageDir, name), buf);
    return name;
  },
  async get(name) {
    if (!validName(name)) throw new Error('bad name');
    return fs.readFile(path.join(config.storageDir, name));
  },
  async remove(name) { if (validName(name)) await fs.rm(path.join(config.storageDir, name), { force: true }); },
};

/** S3-compatible object storage (AWS S3, Cloudflare R2, Backblaze B2, MinIO). Objects stay private; the API proxies reads. */
function s3(): Storage {
  const client = new S3Client({
    region: config.S3_REGION, endpoint: config.S3_ENDPOINT, forcePathStyle: !!config.S3_ENDPOINT,
    credentials: config.S3_ACCESS_KEY_ID ? { accessKeyId: config.S3_ACCESS_KEY_ID, secretAccessKey: config.S3_SECRET_ACCESS_KEY ?? '' } : undefined,
  });
  const Bucket = config.S3_BUCKET!;
  const key = (name: string) => `assets/${name}`;
  return {
    kind: 's3',
    async put(buf, ext, mime) {
      const name = newName(ext);
      await client.send(new PutObjectCommand({ Bucket, Key: key(name), Body: buf, ContentType: mime }));
      return name;
    },
    async get(name) {
      if (!validName(name)) throw new Error('bad name');
      const r = await client.send(new GetObjectCommand({ Bucket, Key: key(name) }));
      return Buffer.from(await r.Body!.transformToByteArray());
    },
    async remove(name) { if (validName(name)) await client.send(new DeleteObjectCommand({ Bucket, Key: key(name) })); },
  };
}

export const storage: Storage = config.S3_BUCKET ? s3() : local;
