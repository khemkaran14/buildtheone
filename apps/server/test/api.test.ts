import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { SEED_PROJECTS } from '@studio/shared';
import { connectDb, type Db } from '../src/db/index.js';
import { createApp } from '../src/app.js';
import { closeRenderer } from '../src/export/renderer.js';

let db: Db;
let app: ReturnType<typeof createApp>;
const H = { 'x-studio-csrf': '1' };

async function agentFor(email: string) {
  const agent = request.agent(app);
  const r = await agent.post('/api/auth/register').set(H).send({ email, name: 'Test', password: 'correct horse battery' });
  expect(r.status).toBe(201);
  return agent;
}

beforeAll(async () => { db = await connectDb({ inMemory: true }); app = createApp(db); });
afterAll(async () => { await closeRenderer(); });

describe('auth', () => {
  it('rejects state changes without the CSRF header', async () => {
    const r = await request(app).post('/api/auth/login').send({ email: 'a@b.co', password: 'x' });
    expect(r.status).toBe(403);
  });
  it('registers, reads session, logs out and logs in', async () => {
    const agent = await agentFor('owner@example.com');
    const me = await agent.get('/api/auth/me');
    expect(me.body.user.role).toBe('admin');
    expect(me.body.workspace.activeBrandId).toBeTruthy();
    expect(me.body.workspace.role).toBe('owner');
    expect(JSON.stringify(me.body)).not.toContain('passwordHash');
    await agent.post('/api/auth/logout').set(H);
    expect((await agent.get('/api/auth/me')).status).toBe(401);
    expect((await agent.post('/api/auth/login').set(H).send({ email: 'owner@example.com', password: 'wrong password' })).status).toBe(401);
    expect((await agent.post('/api/auth/login').set(H).send({ email: 'owner@example.com', password: 'correct horse battery' })).status).toBe(200);
  });
  it('requires auth for protected routes', async () => {
    expect((await request(app).get('/api/projects')).status).toBe(401);
  });
});

describe('content workflow (manual mode)', () => {
  it('generates a prompt, validates a response and creates an editable project', async () => {
    const agent = await agentFor('writer@example.com');
    const p = await agent.post('/api/content/prompt').set(H).send({ topic: 'Kafka consumer groups', contentType: 'architecture', templateId: 'architecture-flow' });
    expect(p.status).toBe(200);
    expect(p.body.prompt).toContain('"diagram"');
    expect(p.body.prompt).toContain('AIInterviewStack.com');

    const bad = await agent.post('/api/content/validate').set(H).send({ raw: '{"title": 5' });
    expect(bad.body.ok).toBe(false);
    expect(bad.body.issues[0].message).toMatch(/Invalid JSON/);

    const raw = '```json\n' + JSON.stringify(SEED_PROJECTS[5].content) + '\n```';
    const ok = await agent.post('/api/content/validate').set(H).send({ raw });
    expect(ok.body.ok).toBe(true);

    const created = await agent.post('/api/projects').set(H).send({ content: ok.body.content, templateId: 'architecture-flow', sizePresetId: 'li-portrait', platform: 'LinkedIn' });
    expect(created.status).toBe(201);
    const proj = created.body.project;
    expect(proj.scene.width).toBe(1080);
    expect(proj.scene.elements.some((e: { type: string }) => e.type === 'connector')).toBe(true);

    // edit + reopen
    const scene = { ...proj.scene, elements: proj.scene.elements.map((e: { role?: string; text?: string }) => (e.role === 'title' ? { ...e, text: 'Edited title' } : e)) };
    expect((await agent.put(`/api/projects/${proj._id}`).set(H).send({ scene })).status).toBe(200);
    const reopened = await agent.get(`/api/projects/${proj._id}`);
    expect(reopened.body.project.scene.elements.find((e: { role?: string }) => e.role === 'title').text).toBe('Edited title');

    // list + search
    const list = await agent.get('/api/projects?q=model%20context');
    expect(list.body.total).toBe(1);
    expect(list.body.items[0].scene).toBeUndefined();

    // duplicate detection
    const dup = await agent.post('/api/projects').set(H).send({ content: ok.body.content });
    expect(dup.body.duplicateCount).toBe(1);

    // versions
    const v = await agent.post(`/api/projects/${proj._id}/versions`).set(H).send({ label: 'v2' });
    expect(v.status).toBe(201);
    const versions = await agent.get(`/api/projects/${proj._id}/versions`);
    expect(versions.body.versions.length).toBe(2);
    const initial = versions.body.versions.find((x: { label: string }) => x.label === 'Initial version');
    const restored = await agent.post(`/api/projects/${proj._id}/versions/${initial._id}/restore`).set(H);
    expect(restored.body.project.scene.elements.find((e: { role?: string }) => e.role === 'title').text).not.toBe('Edited title');
  });

  it('enforces human approval before scheduling and rejects unsafe images', async () => {
    const agent = await agentFor('approver@example.com');
    const c = await agent.post('/api/projects').set(H).send({ content: SEED_PROJECTS[0].content });
    const id = c.body.project._id;
    expect((await agent.put(`/api/projects/${id}`).set(H).send({ status: 'scheduled' })).status).toBe(400);
    expect((await agent.put(`/api/projects/${id}`).set(H).send({ status: 'approved' })).status).toBe(400);
    expect((await agent.post(`/api/projects/${id}/approve`).set(H).send({})).body.project.status).toBe('approved');
    expect((await agent.put(`/api/projects/${id}`).set(H).send({ status: 'scheduled' })).status).toBe(200);
    const scene = c.body.project.scene;
    const evil = { ...scene, elements: [...scene.elements, { id: 'img1', type: 'image', x: 0, y: 0, w: 10, h: 10, href: 'javascript:alert(1)', fit: 'contain' }] };
    expect((await agent.put(`/api/projects/${id}`).set(H).send({ scene: evil })).status).toBe(400);
  });

  it('isolates data between users', async () => {
    const a = await agentFor('alice@example.com');
    const b = await agentFor('bob@example.com');
    const c = await a.post('/api/projects').set(H).send({ content: SEED_PROJECTS[1].content });
    expect((await b.get(`/api/projects/${c.body.project._id}`)).status).toBe(404);
    expect((await b.delete(`/api/projects/${c.body.project._id}`).set(H)).status).toBe(404);
  });
});

describe('brands', () => {
  it('creates and switches brand profiles', async () => {
    const agent = await agentFor('brand@example.com');
    const created = await agent.post('/api/brands').set(H).send({ name: 'Divyrs Systems', website: 'https://example.com/', colors: { dark: '#111111', primary: '#0055FF', accent: '#FF6600', success: '#00AA44', secondary: '#6600CC', light: '#F5F5F5', white: '#FFFFFF' } });
    expect(created.status).toBe(201);
    await agent.post(`/api/brands/${created.body.brand._id}/activate`).set(H);
    expect((await agent.get('/api/auth/me')).body.workspace.activeBrandId).toBe(created.body.brand._id);
    const prompt = await agent.post('/api/content/prompt').set(H).send({ topic: 'CAP theorem' });
    expect(prompt.body.prompt).toContain('Divyrs Systems');
    expect((await agent.put(`/api/brands/${created.body.brand._id}`).set(H).send({ ...created.body.brand, colors: { ...created.body.brand.colors, primary: 'red' } })).status).toBe(400);
  });
});

describe('AI providers', () => {
  it('generates content with the mock provider and records usage', async () => {
    const agent = await agentFor('ai@example.com');
    const r = await agent.post('/api/content/generate').set(H).send({ topic: 'Database sharding', templateId: 'dos-donts' });
    expect(r.status).toBe(200);
    expect(r.body.provider).toBe('mock');
    expect(r.body.content.dos.length).toBeGreaterThan(0);
    const usage = await agent.get('/api/ai/usage');
    expect(usage.body.totals.requests).toBe(1);
  });
  it('handles provider failure gracefully', async () => {
    const agent = await agentFor('fail@example.com');
    const r = await agent.post('/api/content/generate').set(H).send({ topic: '__fail__ topic' });
    expect(r.status).toBe(502);
    expect(r.body.error).toMatch(/manual mode/);
    const k = await agent.post('/api/content/generate').set(H).send({ topic: 'x topic', provider: 'anthropic' });
    expect(k.status).toBe(400); // not enabled
  });
  it('stores API keys encrypted and never returns them', async () => {
    const agent = await agentFor('keys@example.com');
    const r = await agent.put('/api/ai/settings').set(H).send({ providers: { anthropic: { enabled: true, apiKey: 'sk-ant-test-1234567890' } } });
    expect(r.status).toBe(200);
    expect(JSON.stringify(r.body)).not.toContain('sk-ant-test');
    expect(r.body.settings.providers.anthropic.hasKey).toBe(true);
    const stored = await db.aiSettings.findOne({});
    expect(JSON.stringify(stored)).not.toContain('sk-ant-test-1234567890');
  });
});

describe('assets and export', () => {
  it('sanitizes uploaded SVG and rejects non-images', async () => {
    const agent = await agentFor('assets@example.com');
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script><rect width="10" height="10"/></svg>';
    const up = await agent.post('/api/assets').set(H).attach('file', Buffer.from(svg), 'logo.svg');
    expect(up.status).toBe(201);
    const got = await agent.get(up.body.asset.url);
    expect(got.text ?? got.body.toString()).not.toMatch(/script|onload/);
    const bad = await agent.post('/api/assets').set(H).attach('file', Buffer.from('#!/bin/sh'), 'x.png');
    expect(bad.status).toBe(415);
  });

  it('renders a 2x PNG (2160x2700) and a multi-page PDF on the server', async () => {
    const agent = await agentFor('export@example.com');
    const c = await agent.post('/api/projects').set(H).send({ content: SEED_PROJECTS[3].content, sizePresetId: 'li-portrait' });
    const scene = c.body.project.scene;
    const png = await agent.post('/api/export/render').set(H).send({ scenes: [scene], format: 'png', scale: 2 }).buffer(true).parse((res, cb) => { const chunks: Buffer[] = []; res.on('data', (d: Buffer) => chunks.push(d)); res.on('end', () => cb(null, Buffer.concat(chunks))); });
    expect(png.status).toBe(200);
    const buf = png.body as Buffer;
    expect(buf.readUInt32BE(16)).toBe(2160);
    expect(buf.readUInt32BE(20)).toBe(2700);
    const pdf = await agent.post('/api/export/render').set(H).send({ scenes: [scene, scene, scene], format: 'pdf' }).buffer(true).parse((res, cb) => { const chunks: Buffer[] = []; res.on('data', (d: Buffer) => chunks.push(d)); res.on('end', () => cb(null, Buffer.concat(chunks))); });
    expect(pdf.status).toBe(200);
    const text = (pdf.body as Buffer).toString('latin1');
    expect(text.startsWith('%PDF')).toBe(true);
    expect((text.match(/\/Type\s*\/Page[^s]/g) ?? []).length).toBe(3);
  });
});

describe('dashboard', () => {
  it('returns real counts and no fabricated performance metrics', async () => {
    const agent = await agentFor('dash@example.com');
    await agent.post('/api/projects').set(H).send({ content: SEED_PROJECTS[2].content });
    const d = await agent.get('/api/dashboard');
    expect(d.body.totals.assets).toBe(1);
    expect(d.body.performance).toBeNull();
  });
});
