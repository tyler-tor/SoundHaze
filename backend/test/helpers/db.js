// Test helper: a fresh SQLite database file with all migrations (and
// optionally the seed data), using the real sequelize-cli commands.
//
// Call setupTestDb() BEFORE requiring anything that loads db/models or
// config: it sets the environment variables those modules read.
'use strict';

const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const backendDir = path.resolve(__dirname, '..', '..');
const cli = path.join(backendDir, 'node_modules', '.bin', 'sequelize-cli');

function setupTestDb({ seed = true, env = {} } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soundhaze-test-'));
  const dbFile = path.join(dir, 'test.db');
  Object.assign(process.env, {
    NODE_ENV: 'test',
    DB_FILE: dbFile,
    DB_LOGGING: 'false',
    JWT_SECRET: 'test-secret-that-is-long-enough-1234567890',
    DATABASE_URL: '',
    MEDIA_BASE_URL: '',
    S3_BUCKET: '',
    ...env,
  });
  const run = (...args) => execFileSync(cli, args, { cwd: backendDir, env: process.env, stdio: 'pipe' });
  run('db:migrate');
  if (seed) run('db:seed:all');
  return {
    dbFile,
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

module.exports = { setupTestDb, backendDir };
