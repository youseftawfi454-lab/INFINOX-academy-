'use strict';

const fs = require('node:fs');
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

loadEnvFileSafely(path.join(__dirname, '.env'));

if (!process.env.NODE_ENV) {
  process.env.NODE_ENV = 'production';
}
if (!process.env.HOSTNAME) {
  process.env.HOSTNAME = '0.0.0.0';
}

const candidates = [
  path.join(__dirname, 'standalone', 'apps', 'web', 'server.js'),
  path.join(__dirname, 'standalone', 'server.js'),
];

const serverPath = candidates.find((candidate) => fs.existsSync(candidate));
if (!serverPath) {
  console.error(
    '[cpanel:web] Missing Next.js standalone server.js. Expected one of:',
    candidates.join(', '),
  );
  process.exit(1);
}

process.chdir(path.dirname(serverPath));
require(serverPath);
