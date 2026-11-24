// The seed data, the media manifest and the seeder.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('child_process');
const path = require('path');
const { setupTestDb, backendDir } = require('./helpers/db');

const { loadSeed, validateSeed, readManifest, seedPasswordFor } = require('../db/seed');
const seedData = require('../db/seed-data');

test('seed data and media manifest agree, with no problems', () => {
  assert.deepEqual(validateSeed(seedData, readManifest()), []);
  // Exits 1 if the manifest would change or anything is invalid.
  execFileSync(process.execPath, [path.join(backendDir, 'scripts', 'seed-manifest.js'), '--check'], { stdio: 'pipe' });
});

test('every manifest key lives under seed/ and has a source field', () => {
  const manifest = readManifest();
  for (const group of ['audio', 'covers', 'avatars']) {
    for (const entry of manifest[group]) {
      assert.match(entry.key, new RegExp(`^seed/${group}/`));
      assert.equal(typeof entry.source, 'string', `${entry.key} needs a "source" field`);
      assert.ok(entry.contentType, `${entry.key} needs a contentType`);
    }
  }
});

test('validateSeed reports broken references', () => {
  const broken = JSON.parse(JSON.stringify(seedData));
  broken.playlists[0].songs.push('No Such Song');
  broken.albums[0].songs.push({ title: broken.albums[1].songs[0].title, audio: 'seed/audio/song-999.mp3' });
  const problems = validateSeed(broken, readManifest());
  assert.ok(problems.some((p) => p.includes('unknown song "No Such Song"')));
  assert.ok(problems.some((p) => p.includes('Duplicate song title')));
  assert.ok(problems.some((p) => p.includes('seed/audio/song-999.mp3') && p.includes('not in db/media-manifest.json')));
});

test('media URLs: MEDIA_BASE_URL + key when set, old URLs otherwise', () => {
  const prod = loadSeed({ s3: { mediaBaseUrl: 'https://soundhaze.example/media', mediaBaseUrlIsSet: true } });
  assert.equal(prod.songs[0].url, 'https://soundhaze.example/media/seed/audio/song-001.mp3');
  assert.equal(prod.albums[0].previewImage, 'https://soundhaze.example/media/seed/covers/album-01.webp');
  assert.equal(prod.users[0].previewImage, 'https://soundhaze.example/media/seed/avatars/user-01.webp');
  assert.equal(prod.songs[0].previewImage, prod.albums[0].previewImage, 'songs use their album cover');

  const local = loadSeed({ s3: { mediaBaseUrl: '', mediaBaseUrlIsSet: false } });
  const manifest = readManifest();
  assert.equal(local.songs[0].url, manifest.audio[0].legacyUrl);
  assert.ok(local.users.every((u) => /^https:\/\//.test(u.previewImage)));
});

test('seeder fills an empty database once, then skips', async () => {
  const db = setupTestDb({ seed: true });
  const models = require('../db/models');
  try {
    const seed = loadSeed();
    assert.equal(await models.User.count(), seed.users.length);
    assert.equal(await models.Album.count(), seed.albums.length);
    assert.equal(await models.Song.count(), seed.songs.length);
    assert.equal(await models.Playlist.count(), seed.playlists.length);
    assert.equal(await models.PlaylistSong.count(), seed.playlists.reduce((n, p) => n + p.songs.length, 0));
    assert.equal(await models.Comment.count(), seed.comments.length);

    execFileSync(path.join(backendDir, 'node_modules', '.bin', 'sequelize-cli'), ['db:seed:all'],
      { cwd: backendDir, env: process.env, stdio: 'pipe' });
    assert.equal(await models.Song.count(), seed.songs.length, 'a second seed run adds nothing');
  } finally {
    await models.sequelize.close();
    db.cleanup();
  }
});

test('production seeding: random passwords for everyone except the demo user', () => {
  const demoUsername = 'Demo-lition';
  const users = seedData.users;
  const demo = users.find((u) => u.username === demoUsername);
  const others = users.filter((u) => u !== demo);
  assert.ok(demo && others.length);

  assert.equal(seedPasswordFor(demo, { isProduction: true, demoUsername }), 'password');
  const first = others.map((u) => seedPasswordFor(u, { isProduction: true, demoUsername }));
  const second = others.map((u) => seedPasswordFor(u, { isProduction: true, demoUsername }));
  others.forEach((u, i) => {
    assert.notEqual(first[i], u.password, `${u.username} must not keep the seed password`);
    assert.ok(first[i].length >= 40, 'long random password');
    assert.notEqual(first[i], second[i], 'a new random password each time');
  });

  // Development and tests keep the seed passwords, so every seed user can log in.
  for (const u of users) assert.equal(seedPasswordFor(u, { isProduction: false, demoUsername }), u.password);
});
