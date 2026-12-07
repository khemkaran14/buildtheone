import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { env: { NODE_ENV: 'test', ALLOW_REGISTRATION: 'true', SEED_SAMPLE_CONTENT: 'false', DATA_DIR: '/tmp/studio-test-data' }, testTimeout: 60_000, hookTimeout: 60_000 } });
