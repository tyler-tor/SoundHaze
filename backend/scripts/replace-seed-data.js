#!/usr/bin/env node
// Replaces ALL data with the current seed data (db/seed-data.js), once, when
// the seed data itself has changed. The normal seeder only fills an empty
// database, so it never picks up new seed data on a database that has some.
//
//   npm run seed:replace               dry run: show what is there and what
//                                      would be inserted; change nothing
//   npm run seed:replace -- --yes      do it
//
// On the server:
//   docker compose exec -T soundhaze node scripts/replace-seed-data.js
//   docker compose exec -T soundhaze node scripts/replace-seed-data.js --yes
//
// What --yes does, in ONE transaction (all or nothing):
//   1. deletes every comment, playlist entry, playlist, song, album and user
//      (seed users AND anyone who signed up: the dry run lists them first)
//   2. inserts the seed data, exactly like the seeder does on an empty
//      database (random passwords for every seed user except the demo user
//      in production)
// Files in the media bucket are not touched (the server's role can't delete).
// Allowed in production on purpose: SoundHaze's database only holds demo
// data. If real users ever sign up, don't use this.
'use strict';

require('dotenv').config();

const USAGE = 'Usage: node scripts/replace-seed-data.js [--yes]';
const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log(USAGE);
  process.exit(0);
}
const unknown = args.filter((a) => a !== '--yes');
if (unknown.length) {
  console.error(`Unknown option(s): ${unknown.join(' ')}. ${USAGE}`);
  process.exit(2);
}
const apply = args.includes('--yes');

const models = require('../db/models');
const { loadSeed } = require('../db/seed');
const { insertSeed, table } = require('../db/seed-insert');

// Children first, so foreign keys are never violated.
const TABLES = ['Comments', 'PlaylistSongs', 'Playlists', 'Songs', 'Albums', 'Users'];

async function counts(qi, transaction) {
  const out = {};
  for (const name of TABLES) {
    const [row] = await qi.select(null, table(name), {
      attributes: [[models.sequelize.fn('COUNT', models.sequelize.col('id')), 'n']],
      raw: true,
      transaction,
    });
    out[name] = Number(row.n);
  }
  return out;
}

(async () => {
  let code = 0;
  const qi = models.sequelize.getQueryInterface();
  try {
    const seed = loadSeed();
    const seedNames = new Set(seed.users.map((u) => u.username));
    const before = await counts(qi);
    const users = await qi.select(null, table('Users'), { attributes: ['username'], raw: true });
    const notInNewSeed = users.map((u) => u.username).filter((n) => !seedNames.has(n)).sort();

    console.log('Now in the database:');
    for (const name of TABLES) console.log(`  ${name.padEnd(14)} ${before[name]}`);
    console.log(`Users that are not in the new seed data (${notInNewSeed.length}): ${notInNewSeed.join(', ') || 'none'}`);
    console.log('\nThe seed data that would replace it:');
    console.log(`  Users ${seed.users.length}, Albums ${seed.albums.length}, Songs ${seed.songs.length}, `
      + `Playlists ${seed.playlists.length}, PlaylistSongs ${seed.playlists.reduce((n, p) => n + p.songs.length, 0)}, `
      + `Comments ${seed.comments.length}`);
    console.log(`  First song URL: ${seed.songs[0].url}`);

    if (!apply) {
      console.log('\nDry run: nothing was changed. Run again with --yes to replace everything.');
    } else {
      await models.sequelize.transaction(async (transaction) => {
        for (const name of TABLES) await qi.bulkDelete(table(name), {}, { transaction });
        await insertSeed(qi, seed, transaction);
      });
      const after = await counts(qi);
      console.log('\nReplaced. Now in the database:');
      for (const name of TABLES) console.log(`  ${name.padEnd(14)} ${after[name]}`);
    }
  } catch (err) {
    console.error(`Replace failed, nothing was changed: ${err.message}`);
    code = 1;
  } finally {
    await models.sequelize.close();
  }
  process.exit(code);
})();
