import pino from 'pino';
import { config } from '../config.js';

/** Structured JSON logs (one line per event). Secrets are redacted by path. */
export const log = pino({
  level: config.isTest ? 'silent' : config.LOG_LEVEL,
  redact: { paths: ['req.headers.cookie', 'req.headers.authorization', '*.password', '*.apiKey', '*.token'], censor: '[redacted]' },
  base: { app: 'content-studio' },
});
