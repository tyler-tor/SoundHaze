// backend/db/seed.js
//
// Turns db/seed-data.js into plain rows with real URLs, for the seeder and the
// nightly demo reset, and checks that the seed data and db/media-manifest.json
// agree (used by `npm test` and `npm run seed:manifest`).
//
// Media URL for a seed key (e.g. "seed/audio/song-001.mp3"):
//   MEDIA_BASE_URL set    -> MEDIA_BASE_URL + "/" + key  (the files are in the
//                            media bucket, served by CloudFront)
//   MEDIA_BASE_URL unset  -> the manifest's legacyUrl if an entry has one,
//                            else the bucket URL + key, else "/media/" + key
'use strict';

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const MANIFEST_PATH = path.join(__dirname, 'media-manifest.json');
const MANIFEST_GROUPS = ['audio', 'covers', 'avatars'];

const readManifest = () => JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));

const manifestIndex = (manifest) => {
  const byKey = new Map();
  for (const group of MANIFEST_GROUPS) {
    for (const entry of manifest[group] || []) byKey.set(entry.key, { ...entry, group });
  }
  return byKey;
};

// Which manifest group each kind of seed reference belongs to.
const groupForKey = (key) => {
  if (key.startsWith('seed/audio/')) return 'audio';
  if (key.startsWith('seed/covers/')) return 'covers';
  if (key.startsWith('seed/avatars/')) return 'avatars';
  return null;
};

// Every media key the seed data uses, with a description for the manifest.
const mediaReferences = (data) => {
  const refs = [];
  for (const u of data.users) refs.push({ key: u.avatar, usedBy: `user: ${u.username}` });
  for (const a of data.albums) {
    refs.push({ key: a.cover, usedBy: `album: ${a.title}` });
    for (const s of a.songs) {
      refs.push({ key: s.audio, usedBy: `song: ${s.title} (${a.title})` });
      if (s.cover) refs.push({ key: s.cover, usedBy: `song cover: ${s.title} (${a.title})` });
    }
  }
  for (const p of data.playlists) refs.push({ key: p.cover, usedBy: `playlist: ${p.name} (${p.owner})` });
  return refs;
};

const makeMediaUrl = (byKey, { mediaBaseUrl, mediaBaseUrlIsSet }) => {
  let warned = false;
  return (key) => {
    const entry = byKey.get(key);
    if (!entry) throw new Error(`Seed media key "${key}" is not in db/media-manifest.json (run npm run seed:manifest).`);
    if (mediaBaseUrlIsSet) return `${mediaBaseUrl}/${key}`;
    if (entry.legacyUrl) return entry.legacyUrl;
    // ("source" is the page the file was downloaded from, not a playable
    // file, so it is never used as a URL.)
    if (mediaBaseUrl) return `${mediaBaseUrl}/${key}`;
    // No bucket either (local development): seed anyway, with a path that
    // works once MEDIA_BASE_URL is set.
    if (!warned) {
      warned = true;
      console.warn(`Seed media "${key}" (and the rest) has no URL here: using /media/${key}. `
        + 'Set MEDIA_BASE_URL (see .env.example) to play the seed music locally.');
    }
    return `/media/${key}`;
  };
};

// Problems with the seed data / manifest, as a list of messages (empty = OK).
const validateSeed = (data, manifest) => {
  const problems = [];
  const dupes = (label, values) => {
    const seen = new Set();
    for (const v of values) {
      if (seen.has(v)) problems.push(`Duplicate ${label}: "${v}"`);
      seen.add(v);
    }
  };
  const users = new Set(data.users.map((u) => u.username));
  const songs = new Set(data.albums.flatMap((a) => a.songs.map((s) => s.title)));
  dupes('username', data.users.map((u) => u.username));
  dupes('email', data.users.map((u) => u.email));
  dupes('album title', data.albums.map((a) => a.title));
  dupes('song title', data.albums.flatMap((a) => a.songs.map((s) => s.title)));
  dupes('playlist (owner/name)', data.playlists.map((p) => `${p.owner}/${p.name}`));
  for (const a of data.albums) {
    if (!users.has(a.owner)) problems.push(`Album "${a.title}": unknown owner "${a.owner}"`);
    if (!a.songs.length) problems.push(`Album "${a.title}" has no songs`);
    for (const s of a.songs) {
      if (!(s.description || a.songDescription)) problems.push(`Song "${s.title}" has no description`);
      if (s.title.length > 30) problems.push(`Song "${s.title}" is longer than 30 characters`);
      const d = s.description || a.songDescription || '';
      if (d.length > 256) problems.push(`Song "${s.title}": description is longer than 256 characters`);
    }
    if (a.title.length > 30) problems.push(`Album "${a.title}" is longer than 30 characters`);
    if ((a.description || '').length > 256) problems.push(`Album "${a.title}": description is longer than 256 characters`);
  }
  for (const p of data.playlists) {
    if (!users.has(p.owner)) problems.push(`Playlist "${p.name}": unknown owner "${p.owner}"`);
    for (const t of p.songs) if (!songs.has(t)) problems.push(`Playlist "${p.name}": unknown song "${t}"`);
    dupes(`song in playlist "${p.name}"`, p.songs);
  }
  for (const c of data.comments) {
    if (!users.has(c.author)) problems.push(`Comment: unknown author "${c.author}"`);
    if (!songs.has(c.song)) problems.push(`Comment: unknown song "${c.song}"`);
  }

  const byKey = manifestIndex(manifest);
  dupes('manifest key', MANIFEST_GROUPS.flatMap((g) => (manifest[g] || []).map((e) => e.key)));
  const used = new Set();
  for (const { key, usedBy } of mediaReferences(data)) {
    used.add(key);
    if (!key) { problems.push(`${usedBy}: missing media key`); continue; }
    const group = groupForKey(key);
    if (!group) problems.push(`${usedBy}: key "${key}" must start with seed/audio/, seed/covers/ or seed/avatars/`);
    const entry = byKey.get(key);
    if (!entry) problems.push(`${usedBy}: key "${key}" is not in db/media-manifest.json (run npm run seed:manifest)`);
    else if (group && entry.group !== group) problems.push(`Manifest: "${key}" is listed under "${entry.group}", expected "${group}"`);
  }
  for (const key of byKey.keys()) {
    if (!used.has(key)) problems.push(`Manifest: "${key}" is not used by the seed data (run npm run seed:manifest)`);
  }
  return problems;
};

// The seed data as rows ready to insert (URLs resolved, no ids).
//   options.mediaBaseUrl / mediaBaseUrlIsSet: from config.s3 (defaults to it)
const loadSeed = (options = {}) => {
  const data = options.data || require('./seed-data');
  const manifest = options.manifest || readManifest();
  const s3 = options.s3 || require('../config').s3;
  const mediaUrl = makeMediaUrl(manifestIndex(manifest), s3);

  return {
    users: data.users.map((u) => ({
      username: u.username,
      email: u.email,
      password: u.password,
      previewImage: mediaUrl(u.avatar),
    })),
    albums: data.albums.map((a) => ({
      title: a.title,
      description: a.description,
      previewImage: mediaUrl(a.cover),
      owner: a.owner,
    })),
    songs: data.albums.flatMap((a) => a.songs.map((s) => ({
      title: s.title,
      description: s.description || a.songDescription,
      url: mediaUrl(s.audio),
      previewImage: mediaUrl(s.cover || a.cover),
      album: a.title,
      owner: a.owner,
    }))),
    playlists: data.playlists.map((p) => ({
      name: p.name,
      previewImage: mediaUrl(p.cover),
      owner: p.owner,
      songs: [...p.songs],
    })),
    comments: data.comments.map((c) => ({ body: c.body, song: c.song, author: c.author })),
  };
};

// Seed users can log in with their seed passwords locally. In production only
// the demo account keeps its well-known password; every other seed user gets
// a random one that is never printed or stored anywhere (nobody needs it).
const seedPasswordFor = (user, { isProduction, demoUsername }) =>
  (isProduction && user.username !== demoUsername ? crypto.randomBytes(32).toString('base64url') : user.password);

module.exports = {
  MANIFEST_PATH,
  MANIFEST_GROUPS,
  readManifest,
  manifestIndex,
  groupForKey,
  mediaReferences,
  validateSeed,
  loadSeed,
  seedPasswordFor,
};
