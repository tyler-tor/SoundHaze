// The nightly demo reset (db/demo-reset.js, scripts/demo-reset.js).
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('child_process');
const path = require('path');
const { setupTestDb, backendDir } = require('./helpers/db');

const db = setupTestDb({ seed: true });
const models = require('../db/models');
const { resetDemoData } = require('../db/demo-reset');
const { loadSeed } = require('../db/seed');
const { DEMO_USERNAME } = require('../db/demo');

const { User, Album, Song, Playlist, PlaylistSong, Comment } = models;
const seed = loadSeed();
const sortBy = (key) => (a, b) => String(a[key]).localeCompare(String(b[key]));

test.after(async () => {
  await models.sequelize.close();
  db.cleanup();
});

// The demo user's data, without ids, in a stable order.
async function demoState() {
  const demo = await User.findOne({ where: { username: DEMO_USERNAME } });
  const albums = await Album.findAll({ where: { userId: demo.id }, include: [Song] });
  const playlists = await Playlist.findAll({ where: { userId: demo.id }, include: [Song] });
  const comments = await Comment.findAll({ where: { userId: demo.id }, include: [Song] });
  return {
    email: demo.email,
    previewImage: demo.getDataValue('previewImage'),
    albums: albums.map((a) => ({
      title: a.title,
      description: a.description,
      previewImage: a.previewImage,
      songs: a.Songs.map((s) => ({ title: s.title, description: s.description, url: s.url, previewImage: s.previewImage }))
        .sort(sortBy('title')),
    })).sort(sortBy('title')),
    playlists: playlists.map((p) => ({ name: p.name, previewImage: p.previewImage, songs: p.Songs.map((s) => s.title).sort() }))
      .sort(sortBy('name')),
    comments: comments.map((c) => `${c.Song.title}: ${c.body}`).sort(),
  };
}

// What demoState() should return according to the seed data.
function expectedDemoState() {
  const demo = seed.users.find((u) => u.username === DEMO_USERNAME);
  const mine = (x) => (x.owner || x.author) === DEMO_USERNAME;
  return {
    email: demo.email,
    previewImage: demo.previewImage,
    albums: seed.albums.filter(mine).map((a) => ({
      title: a.title,
      description: a.description,
      previewImage: a.previewImage,
      songs: seed.songs.filter((s) => s.album === a.title)
        .map((s) => ({ title: s.title, description: s.description, url: s.url, previewImage: s.previewImage }))
        .sort(sortBy('title')),
    })).sort(sortBy('title')),
    playlists: seed.playlists.filter(mine).map((p) => ({ name: p.name, previewImage: p.previewImage, songs: [...p.songs].sort() }))
      .sort(sortBy('name')),
    comments: seed.comments.filter(mine).map((c) => `${c.song}: ${c.body}`).sort(),
  };
}

// Every row that belongs to someone else, with ids.
async function othersState() {
  const demo = await User.findOne({ where: { username: DEMO_USERNAME } });
  const notDemo = { userId: { [models.Sequelize.Op.ne]: demo.id } };
  const rows = async (Model, where, attrs) =>
    (await Model.findAll({ where, attributes: attrs, order: [['id', 'ASC']], raw: true }));
  const demoPlaylistIds = (await Playlist.findAll({ where: { userId: demo.id }, raw: true })).map((p) => p.id);
  return {
    users: await rows(User, { id: { [models.Sequelize.Op.ne]: demo.id } }, ['id', 'username', 'email', 'previewImage']),
    albums: await rows(Album, notDemo, ['id', 'title', 'description', 'previewImage', 'userId']),
    songs: await rows(Song, notDemo, ['id', 'title', 'description', 'url', 'previewImage', 'albumId', 'userId']),
    playlists: await rows(Playlist, notDemo, ['id', 'name', 'previewImage', 'userId']),
    playlistSongs: (await rows(PlaylistSong, {}, ['id', 'playlistId', 'songId']))
      .filter((ps) => !demoPlaylistIds.includes(ps.playlistId)),
    comments: await rows(Comment, notDemo, ['id', 'body', 'songId', 'userId']),
  };
}

const findSong = (title) => Song.findOne({ where: { title } });

test('on fresh seed data the reset changes nothing', async () => {
  assert.deepEqual(await demoState(), expectedDemoState());
  const summary = await resetDemoData(models);
  assert.equal(summary.changes, 0);
});

test('dry run reports changes but saves nothing', async () => {
  const demo = await User.findOne({ where: { username: DEMO_USERNAME } });
  const meteora = await Album.findOne({ where: { userId: demo.id, title: 'Jazz Sampler' } });
  await meteora.update({ description: 'changed by a visitor' });
  const before = await demoState();

  const summary = await resetDemoData(models, { dryRun: true });
  assert.equal(summary.dryRun, true);
  assert.equal(summary.albums.updated, 1);
  assert.deepEqual(await demoState(), before, 'nothing was saved');

  const real = await resetDemoData(models);
  assert.equal(real.albums.updated, 1);
  assert.deepEqual(await demoState(), expectedDemoState());
});

test('restores everything the demo user changed, and nothing of other users', async () => {
  const demo = await User.findOne({ where: { username: DEMO_USERNAME } });
  const john = await User.findOne({ where: { username: 'vinyl.marco' } });
  const meteora = await Album.findOne({ where: { userId: demo.id, title: 'Jazz Sampler' } });
  const papercut = await findSong('Night on the Docks - Sax');
  const papercutId = papercut.id;
  const kidsSong = await findSong('Backed Vibes (clean)');

  // What visitors might do while logged in as the demo user:
  await papercut.update({ title: 'Night on the Docks (live)', description: 'edited' });
  const closer = await findSong('Dances and Dames');
  const crawling = await findSong('Acid Trumpet');
  await closer.update({ title: 'tmp-swap' });
  await crawling.update({ title: 'Dances and Dames' });
  await closer.update({ title: 'Acid Trumpet' }); // two titles swapped
  await (await findSong('Off to Osaka')).destroy(); // a seed song deleted
  await meteora.update({ title: 'Jazz Sampler (Deluxe)', previewImage: 'https://example.test/x.webp' });
  const mixtape = await Album.create({ title: 'My Mixtape', description: 'new', previewImage: 'https://example.test/m.webp', userId: demo.id });
  const fresh = await Song.create({ title: 'Fresh Track', description: 'new', url: 'https://example.test/fresh.mp3', previewImage: mixtape.previewImage, albumId: mixtape.id, userId: demo.id });
  await (await Playlist.findOne({ where: { userId: demo.id, name: 'Road Trip' } })).destroy();
  await (await Playlist.findOne({ where: { userId: demo.id, name: 'Sunday Morning' } })).update({ name: 'Sunday Afternoon' });
  const chill = await Playlist.findOne({ where: { userId: demo.id, name: 'Late Night Focus' } });
  await PlaylistSong.destroy({ where: { playlistId: chill.id, songId: kidsSong.id } });
  await PlaylistSong.create({ playlistId: chill.id, songId: fresh.id });
  const extra = await Playlist.create({ name: 'Extra', previewImage: 'https://example.test/e.webp', userId: demo.id });
  await PlaylistSong.create({ playlistId: extra.id, songId: kidsSong.id });
  await Comment.destroy({ where: { userId: demo.id } });
  await Comment.create({ body: 'visitor comment', songId: kidsSong.id, userId: demo.id });
  await Comment.create({ body: 'on my own song', songId: fresh.id, userId: demo.id });

  // Meanwhile another user does things that involve the demo user's songs:
  const johnsAlbum = await Album.create({ title: "John's Album", description: 'd', previewImage: 'https://example.test/j.webp', userId: john.id });
  await Song.create({ title: 'Johns Song', description: 'd', url: 'https://example.test/j.mp3', previewImage: johnsAlbum.previewImage, albumId: johnsAlbum.id, userId: john.id });
  const johnMix = await Playlist.create({ name: 'John Mix', previewImage: 'https://example.test/jm.webp', userId: john.id });
  await PlaylistSong.bulkCreate([
    { playlistId: johnMix.id, songId: papercutId }, // a demo SEED song
    { playlistId: johnMix.id, songId: fresh.id }, // a song the demo user added
    { playlistId: johnMix.id, songId: kidsSong.id },
  ]);
  await Comment.create({ body: 'john likes papercut', songId: papercutId, userId: john.id });
  await Comment.create({ body: 'john on fresh', songId: fresh.id, userId: john.id });

  const othersBefore = await othersState();

  const summary = await resetDemoData(models);
  assert.ok(summary.changes > 0);
  assert.deepEqual(summary.warnings, []);
  assert.deepEqual(await demoState(), expectedDemoState(), 'demo data is back to the seed data');

  // Seed songs that survived keep their id, so Marco's playlist still has it.
  assert.equal((await findSong('Night on the Docks - Sax')).id, papercutId);

  // Other users: identical, except the database's cascade for the song the
  // demo user had added (it was removed from John's playlist with its comments).
  const othersAfter = await othersState();
  const freshGone = (state) => ({
    ...state,
    playlistSongs: state.playlistSongs.filter((ps) => ps.songId !== fresh.id),
    comments: state.comments.filter((c) => c.songId !== fresh.id),
  });
  assert.deepEqual(othersAfter, freshGone(othersBefore));
  assert.equal(await Song.count({ where: { id: fresh.id } }), 0);
  assert.equal(await Album.count({ where: { id: mixtape.id } }), 0);

  // Idempotent: running it again changes nothing.
  const again = await resetDemoData(models);
  assert.equal(again.changes, 0);
});

test('the demo account cannot be deleted, and is flagged isDemo', async () => {
  const demo = await User.findOne({ where: { username: DEMO_USERNAME } });
  await assert.rejects(() => demo.destroy(), (err) => err.status === 403 && /cannot be deleted/.test(err.message));
  assert.equal(await User.count({ where: { username: DEMO_USERNAME } }), 1);

  const me = (await User.getCurrentUserById(demo.id)).toJSON();
  assert.equal(me.isDemo, true);
  const john = await User.findOne({ where: { username: 'vinyl.marco' } });
  assert.equal((await User.getCurrentUserById(john.id)).toJSON().isDemo, false);
  const artist = (await User.scope('includedArtist').findByPk(demo.id)).toJSON();
  assert.equal('isDemo' in artist, false, 'public artist data does not include it');
});

test('CLI: --dry-run, a real run, and bad options', () => {
  const script = path.join(backendDir, 'scripts', 'demo-reset.js');
  const dry = execFileSync(process.execPath, [script, '--dry-run'], { env: process.env, encoding: 'utf8' });
  assert.match(dry, /Dry run: Demo data already matches the seed data/);
  const real = execFileSync(process.execPath, [script], { env: process.env, encoding: 'utf8' });
  assert.match(real, /nothing to change/);
  const bad = spawnSync(process.execPath, [script, '--force'], { env: process.env, encoding: 'utf8' });
  assert.equal(bad.status, 2);
  // Allowed in production: the script itself has no production guard.
  assert.doesNotMatch(require('fs').readFileSync(script, 'utf8'), /assertNotProduction/);
});
