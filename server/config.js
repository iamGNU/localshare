import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const MB = 1024 * 1024;

const DEFAULTS = {
  appName: 'LocalShare',
  port: 8080,
  host: '0.0.0.0',
  dataDir: 'data',
  maxFileSizeMB: 2048,
  minFreeDiskMB: 1024,
  maxFilesPerShare: 1000,
  localName: 'localshare', // answers to http://localshare.local; '' turns this off
};

/**
 * Settings come from, in rising priority: defaults, config.json in the project
 * folder, environment variables (PORT, HOST, DATA_DIR), then `overrides`.
 */
export function loadConfig(overrides = {}) {
  let fromFile = {};
  const cfgPath = process.env.LOCALSHARE_CONFIG || path.join(ROOT, 'config.json');
  if (fs.existsSync(cfgPath)) {
    try {
      fromFile = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    } catch (err) {
      throw new Error(`Could not read ${cfgPath}: ${err.message}`);
    }
  }

  const fromEnv = {};
  if (process.env.PORT) fromEnv.port = Number(process.env.PORT);
  if (process.env.HOST) fromEnv.host = process.env.HOST;
  if (process.env.DATA_DIR) fromEnv.dataDir = process.env.DATA_DIR;

  const raw = { ...DEFAULTS, ...fromFile, ...fromEnv, ...overrides };

  const port = Number(raw.port);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid port: ${raw.port}`);
  }
  for (const key of ['maxFileSizeMB', 'minFreeDiskMB', 'maxFilesPerShare']) {
    if (!(Number(raw[key]) >= 0)) throw new Error(`Invalid ${key}: ${raw[key]}`);
  }

  const localName = String(raw.localName ?? '').trim().toLowerCase().replace(/\.local$/, '');
  if (localName && !/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(localName)) {
    throw new Error(`Invalid localName "${raw.localName}": use letters, digits and hyphens only.`);
  }

  return {
    appName: String(raw.appName),
    localName,
    port,
    host: String(raw.host),
    dataDir: path.resolve(ROOT, String(raw.dataDir)),
    maxFileSize: Math.floor(Number(raw.maxFileSizeMB) * MB),
    minFreeDisk: Math.floor(Number(raw.minFreeDiskMB) * MB),
    maxFilesPerShare: Math.floor(Number(raw.maxFilesPerShare)),
  };
}
