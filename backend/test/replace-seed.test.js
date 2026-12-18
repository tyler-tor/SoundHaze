// scripts/replace-seed-data.js: swaps whatever is in the database for the
// current seed data, in one transaction. Dry run by default.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('child_process');
const path = require('path');
const { setupTestDb, backendDir } = require('./helpers/db');

// An empty, migrated database (no seed): the test fills it with "old" data.
const db = setupTestDb({ seed: false, env: process.env.TEST_DATABASE_URL
  ? { DATABASE_URL: process.env.TEST_DATABASE_URL, DATABASE_SSLMODE: 'disable' } : {} });
const models = require('../db/models');
const { loadSeed } = require('../db/seed');
const { User, Album, Song, Playlist, PlaylistSong, Comment } = models;

const script = path.join(backendDir, 'scripts', 'replace-seed-data.js');
const run = (...args) => spawnSync(process.execPath, [script, ...args], { env: process.env, encoding: 'utf8' });

test.after(async () => {
  await models.sequelize.close();
  db.cleanup();
});

test('dry run changes nothing; --yes replaces everything with the seed data', async () => {
  // "Old" data: a user from the previous seed data, with a playlist that has
  // a song, a comment, and someone who signed up.
  const old = await User.create({ username: 'Los Lonley Boys', email: 'old@user.io', hashedPassword: 'x'.repeat(60) });
  const stranger = await User.create({ username: 'someone', email: 'someone@example.test', hashedPassword: 'y'.repeat(60) });
  const album = await Album.create({ title: 'Sacred', description: 'old', previewImage: 'https://x.test/a.jpg', userId: old.id });
  const song = await Song.create({ title: 'My Way', description: 'old', url: 'https://x.test/1.m4a', previewImage: 'https://x.test/a.jpg', albumId: album.id, userId: old.id });
  const list = await Playlist.create({ name: 'Chill', previewImage: 'https://x.test/p.jpg', userId: stranger.id });
  await PlaylistSong.create({ playlistId: list.id, songId: song.id });
  await Comment.create({ body: 'old comment', songId: song.id, userId: stranger.id });

  const dry = run();
  assert.equal(dry.status, 0, dry.stderr);
  assert.match(dry.stdout, /Users that are not in the new seed data \(2\): Los Lonley Boys, someone/);
  assert.match(dry.stdout, /Dry run: nothing was changed/);
  assert.equal(await User.count(), 2, 'dry run kept everything');

  const real = run('--yes');
  assert.equal(real.status, 0, real.stderr);
  assert.match(real.stdout, /Replaced\./);

  const seed = loadSeed();
  assert.deepEqual((await User.findAll({ order: [['username', 'ASC']] })).map((u) => u.username),
    seed.users.map((u) => u.username).sort());
  assert.equal(await Album.count(), seed.albums.length);
  assert.equal(await Song.count(), seed.songs.length);
  assert.equal(await Playlist.count(), seed.playlists.length);
  assert.equal(await PlaylistSong.count(), seed.playlists.reduce((n, p) => n + p.songs.length, 0));
  assert.equal(await Comment.count(), seed.comments.length);
  assert.equal(await Song.count({ where: { title: 'My Way' } }), 0, 'old songs are gone');

  // The demo account works with its well-known password afterwards.
  assert.ok(await User.login({ credential: 'Demo-lition', password: 'password' }));

  // Running it again gives the same result (no duplicates).
  assert.equal(run('--yes').status, 0);
  assert.equal(await Song.count(), seed.songs.length);
});

test('bad options exit 2', () => {
  const bad = run('--force');
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /Unknown option/);
});
