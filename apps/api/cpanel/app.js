'use strict';

const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');

function loadEnvFileSafely(envPath) {
  if (!fs.existsSync(envPath)) {
    return;
  }
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }
    const normalized = line.startsWith('export ') ? line.slice(7).trim() : line;
    const eqIndex = normalized.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }
    const key = normalized.slice(0, eqIndex).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      continue;
    }
    if (process.env[key] !== undefined && process.env[key] !== '') {
      continue;
    }
    let value = normalized.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

// Load .env from Application Root before changing cwd into ./app
// Never overrides variables already provided by Phusion Passenger / cPanel UI.
loadEnvFileSafely(path.join(__dirname, '.env'));

if (!process.env.NODE_ENV) {
  process.env.NODE_ENV = 'production';
}

// Phusion Passenger for Node.js overrides http.Server.listen internally.
// Preserve numeric PORT if supplied by Passenger; fall back to 4000 otherwise.
if (!process.env.PORT) {
  process.env.PORT = '4000';
}
// When running standalone (e.g., via PM2), bind strictly to loopback unless HOST is explicitly set.
if (!process.env.HOST && !process.env.PASSENGER_APP_ENV) {
  process.env.HOST = '127.0.0.1';
}

const appDir = path.join(__dirname, 'app');
const bundledNodeModules = path.join(appDir, 'node_modules');

if (fs.existsSync(bundledNodeModules)) {
  const existingNodePath = process.env.NODE_PATH ? process.env.NODE_PATH.split(path.delimiter) : [];
  if (!existingNodePath.includes(bundledNodeModules)) {
    process.env.NODE_PATH = [bundledNodeModules, ...existingNodePath].join(path.delimiter);
    Module._initPaths();
  }
}

const candidates = [
  path.join(appDir, 'dist', 'main.js'),
  path.join(appDir, 'dist', 'src', 'main.js'),
];

const entryPath = candidates.find((candidate) => fs.existsSync(candidate));
if (!entryPath) {
  console.error(
    '[cpanel:api] Missing compiled NestJS entrypoint. Expected one of:',
    candidates.join(', '),
  );
  process.exit(1);
}

process.chdir(appDir);
require(entryPath);
