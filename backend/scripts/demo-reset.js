#!/usr/bin/env node
// Restores the shared demo account (Demo-lition) to the seed data.
// Only the demo user's own data is changed; see db/demo-reset.js.
//
//   npm run demo:reset              reset now
//   npm run demo:reset -- --dry-run show what would change, save nothing
//
// Allowed in production (it is meant to run there every night):
//   docker compose exec -T <api service> node scripts/demo-reset.js
'use strict';

require('dotenv').config();

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log('Usage: node scripts/demo-reset.js [--dry-run]');
  process.exit(0);
}
const unknown = args.filter((a) => a !== '--dry-run');
if (unknown.length) {
  console.error(`Unknown option(s): ${unknown.join(' ')}. Usage: node scripts/demo-reset.js [--dry-run]`);
  process.exit(2);
}

const models = require('../db/models');
const { resetDemoData, formatSummary } = require('../db/demo-reset');

(async () => {
  let code = 0;
  try {
    const started = Date.now();
    const summary = await resetDemoData(models, { dryRun: args.includes('--dry-run') });
    console.log(`[${new Date().toISOString()}] ${formatSummary(summary)} (${Date.now() - started} ms)`);
  } catch (err) {
    console.error(`[${new Date().toISOString()}] Demo reset failed, nothing was changed: ${err.message}`);
    code = 1;
  } finally {
    await models.sequelize.close();
  }
  process.exit(code);
})();
