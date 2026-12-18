// backend/db/seed-insert.js
//
// Inserts the seed data (db/seed-data.js, URLs resolved by db/seed.js) into
// empty tables, inside the caller's transaction. Used by the seeder
// (db/seeders/20261123000000-demo-data.js) and by scripts/replace-seed-data.js.
//   - It never sets primary-key ids. The database assigns them, and related
//     rows look the ids up by natural keys (username; album title per user;
//     song title per album), so Postgres' auto-increment counters stay correct.
//   - In production only the demo user keeps its known password; every other
//     seed user gets a random one (seedPasswordFor).
'use strict';

const bcrypt = require('bcryptjs');
const { seedPasswordFor } = require('./seed');
const { isProduction } = require('../config');
const { DEMO_USERNAME } = require('./demo');

// Only for an old Render-style database that keeps tables in a named schema.
const schema = process.env.SCHEMA || undefined;
const table = (tableName) => (schema ? { tableName, schema } : tableName);

// Map of "a|b" natural key -> id for the rows of `tableName` matching `where`.
async function idMap(queryInterface, tableName, keyColumns, where, transaction) {
  const rows = await queryInterface.select(null, table(tableName), {
    attributes: ['id', ...keyColumns],
    where,
    transaction,
    raw: true
  });
  return new Map(rows.map((row) => [keyColumns.map((c) => row[c]).join('|'), row.id]));
}

const lookup = (map, key, what) => {
  const id = map.get(key);
  if (id === undefined) throw new Error(`Seed lookup failed: ${what} "${key}"`);
  return id;
};

async function insertSeed(queryInterface, data, transaction) {
  // Users. In production only the demo user keeps its known password;
  // the other seed users get random ones (see seedPasswordFor).
  await queryInterface.bulkInsert(table('Users'), data.users.map((u) => ({
    username: u.username,
    email: u.email,
    hashedPassword: bcrypt.hashSync(seedPasswordFor(u, { isProduction, demoUsername: DEMO_USERNAME })),
    previewImage: u.previewImage
  })), { transaction });
  const userIds = await idMap(queryInterface, 'Users', ['username'],
    { username: data.users.map((u) => u.username) }, transaction);
  const userId = (username) => lookup(userIds, username, 'user');

  // Albums (titles are unique per user)
  await queryInterface.bulkInsert(table('Albums'), data.albums.map((a) => ({
    title: a.title,
    description: a.description,
    previewImage: a.previewImage,
    userId: userId(a.owner)
  })), { transaction });
  const albumIds = await idMap(queryInterface, 'Albums', ['userId', 'title'],
    { userId: [...userIds.values()] }, transaction);
  const albumId = (owner, title) => lookup(albumIds, `${userId(owner)}|${title}`, 'album');

  // Songs (titles are unique per album)
  await queryInterface.bulkInsert(table('Songs'), data.songs.map((s) => ({
    title: s.title,
    description: s.description,
    url: s.url,
    previewImage: s.previewImage,
    albumId: albumId(s.owner, s.album),
    userId: userId(s.owner)
  })), { transaction });
  const songIdsByAlbum = await idMap(queryInterface, 'Songs', ['albumId', 'title'],
    { albumId: [...albumIds.values()] }, transaction);
  // Playlists and comments name songs by title (unique within the seed data).
  const songByTitle = new Map(data.songs.map((s) => [s.title, s]));
  const songId = (title) => {
    const s = songByTitle.get(title);
    if (!s) throw new Error(`Seed lookup failed: song "${title}"`);
    return lookup(songIdsByAlbum, `${albumId(s.owner, s.album)}|${title}`, 'song');
  };

  // Playlists
  await queryInterface.bulkInsert(table('Playlists'), data.playlists.map((p) => ({
    name: p.name,
    previewImage: p.previewImage,
    userId: userId(p.owner)
  })), { transaction });
  const playlistIds = await idMap(queryInterface, 'Playlists', ['userId', 'name'],
    { userId: [...userIds.values()] }, transaction);

  // Songs in playlists
  const entries = data.playlists.flatMap((p) => p.songs.map((title) => ({
    playlistId: lookup(playlistIds, `${userId(p.owner)}|${p.name}`, 'playlist'),
    songId: songId(title)
  })));
  if (entries.length) await queryInterface.bulkInsert(table('PlaylistSongs'), entries, { transaction });

  // Comments
  if (data.comments.length) {
    await queryInterface.bulkInsert(table('Comments'), data.comments.map((c) => ({
      body: c.body,
      songId: songId(c.song),
      userId: userId(c.author)
    })), { transaction });
  }
}

module.exports = { insertSeed, table };
