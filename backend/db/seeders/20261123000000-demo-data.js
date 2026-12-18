// backend/db/seeders/20261123000000-demo-data.js
//
// Inserts the demo data (users, albums, songs, playlists, comments) from
// db/seed-data.js, with media URLs built by db/seed.js. Safe to run on every
// deploy:
//   - It does nothing if the database already has users (in particular the
//     demo user), so it never touches real data and never duplicates rows.
//   - It never sets primary-key ids. The database assigns them, and related
//     rows look the ids up by natural keys (username; album title per user;
//     song title per album), so Postgres' auto-increment counters stay correct.
//   - Everything runs in one transaction: either all demo data is inserted
//     or none of it.
//   - "down" (seed undo) refuses to run when NODE_ENV=production.
'use strict';

const { loadSeed } = require('../seed');
const { insertSeed, table } = require('../seed-insert');
const { DEMO_USERNAME } = require('../demo');
const { assertNotProduction } = require('../safety');

module.exports = {
  async up(queryInterface) {
    const data = loadSeed();

    await queryInterface.sequelize.transaction(async (transaction) => {
      const existing = await queryInterface.select(null, table('Users'), {
        attributes: ['id', 'username'],
        limit: 1,
        transaction,
        raw: true
      });
      const demo = await queryInterface.select(null, table('Users'), {
        attributes: ['id'],
        where: { username: DEMO_USERNAME },
        transaction,
        raw: true
      });
      if (demo.length || existing.length) {
        console.log(
          demo.length
            ? `Demo user "${DEMO_USERNAME}" already exists: skipping demo seed data.`
            : 'Users table is not empty: skipping demo seed data (seeds only go into an empty database).'
        );
        return;
      }

      await insertSeed(queryInterface, data, transaction);
      console.log('Demo seed data inserted.');
    });
  },
  async down(queryInterface) {
    assertNotProduction('undo the demo seed data');
    // Development only: empty the tables (children first).
    for (const name of ['Comments', 'PlaylistSongs', 'Playlists', 'Songs', 'Albums', 'Users']) {
      await queryInterface.bulkDelete(table(name), null, {});
    }
  }
};
