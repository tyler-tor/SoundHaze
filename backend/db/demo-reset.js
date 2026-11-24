// backend/db/demo-reset.js
//
// Puts the shared demo account back to the seed data (db/seed-data.js).
// Run nightly by scripts/demo-reset.js (`npm run demo:reset`).
//
// What it restores, and ONLY this:
//   - the demo user row (recreated if missing; email, picture, password)
//   - the demo user's albums and songs: exactly the seed ones. Extra ones are
//     deleted, deleted ones come back, edited ones are changed back. Seed
//     songs that still exist keep their id, so other users' playlists that
//     contain them are not affected.
//   - the demo user's playlists and the songs in them
//   - the comments the demo user wrote
//
// Other users' albums, songs, playlists and comments are never changed. The
// only effect on them is the database's own cascade: when a song the demo
// user added (not a seed song) is deleted, it also disappears from other
// users' playlists, together with comments on it.
//
// Safe in production: it all happens in one transaction (all or nothing),
// and a second run in a row changes nothing (idempotent). With dryRun the
// same work is done and then rolled back, so the summary shows what WOULD
// change.
'use strict';

const bcrypt = require('bcryptjs');
const { loadSeed } = require('./seed');
const { DEMO_USERNAME } = require('./demo');

class DryRunRollback extends Error {}

const differs = (row, values) => Object.keys(values).some((k) => row[k] !== values[k]);

async function resetDemoData(models, { dryRun = false, seed = loadSeed() } = {}) {
  const { sequelize, User, Album, Song, Playlist, PlaylistSong, Comment } = models;
  const summary = {
    user: { created: 0, updated: 0 },
    albums: { created: 0, updated: 0, deleted: 0 },
    songs: { created: 0, updated: 0, deleted: 0 },
    playlists: { created: 0, updated: 0, deleted: 0 },
    playlistSongs: { added: 0, removed: 0 },
    comments: { created: 0, deleted: 0 },
    warnings: [],
  };

  const demoSeed = seed.users.find((u) => u.username === DEMO_USERNAME);
  if (!demoSeed) throw new Error(`The seed data has no demo user "${DEMO_USERNAME}".`);
  const mine = (list) => list.filter((x) => (x.owner || x.author) === DEMO_USERNAME);

  const work = async (transaction) => {
    const t = { transaction };

    // ---- 1. The demo user ------------------------------------------------
    const profile = { email: demoSeed.email, previewImage: demoSeed.previewImage, firstName: null, lastName: null };
    let demo = await User.scope('loginUser').findOne({ where: { username: DEMO_USERNAME }, ...t });
    if (!demo) {
      demo = await User.create({
        username: DEMO_USERNAME, ...profile, hashedPassword: bcrypt.hashSync(demoSeed.password),
      }, t);
      summary.user.created++;
    } else {
      const changes = {};
      // Compare the stored value, not the getter (which fills in a default avatar).
      if (demo.getDataValue('previewImage') !== profile.previewImage) changes.previewImage = profile.previewImage;
      for (const k of ['email', 'firstName', 'lastName']) if (demo[k] !== profile[k]) changes[k] = profile[k];
      if (!bcrypt.compareSync(demoSeed.password, demo.hashedPassword.toString())) {
        changes.hashedPassword = bcrypt.hashSync(demoSeed.password);
      }
      if (Object.keys(changes).length) {
        await demo.update(changes, t);
        summary.user.updated++;
      }
    }
    const demoId = demo.id;

    // ---- 2. Albums: make sure every seed album exists (matched by title) ---
    const seedAlbums = mine(seed.albums);
    const albums = await Album.findAll({ where: { userId: demoId }, order: [['id', 'ASC']], ...t });
    const albumByTitle = new Map();
    for (const a of albums) if (!albumByTitle.has(a.title)) albumByTitle.set(a.title, a);
    for (const sa of seedAlbums) {
      const values = { description: sa.description, previewImage: sa.previewImage };
      const album = albumByTitle.get(sa.title);
      if (!album) {
        albumByTitle.set(sa.title, await Album.create({ title: sa.title, ...values, userId: demoId }, t));
        summary.albums.created++;
      } else if (differs(album, values)) {
        await album.update(values, t);
        summary.albums.updated++;
      }
    }

    // ---- 3. Songs: match each seed song to an existing demo song ----------
    // By URL first (the audio file never changes through the app), then by
    // album + title, then by title. Matched songs keep their id.
    const seedSongs = mine(seed.songs).map((s) => ({
      ...s, albumId: albumByTitle.get(s.album).id,
    }));
    let unmatched = await Song.findAll({ where: { userId: demoId }, order: [['id', 'ASC']], ...t });
    const matches = new Map(); // seed song -> existing row
    const take = (seedSong, pred) => {
      if (matches.has(seedSong)) return;
      const row = unmatched.find(pred);
      if (row) {
        matches.set(seedSong, row);
        unmatched = unmatched.filter((r) => r !== row);
      }
    };
    for (const s of seedSongs) take(s, (r) => r.url === s.url);
    for (const s of seedSongs) take(s, (r) => r.albumId === s.albumId && r.title === s.title);
    for (const s of seedSongs) take(s, (r) => r.title === s.title);

    if (unmatched.length) {
      await Song.destroy({ where: { id: unmatched.map((r) => r.id) }, ...t });
      summary.songs.deleted += unmatched.length;
    }
    const target = (s) => ({
      title: s.title, description: s.description, url: s.url, previewImage: s.previewImage, albumId: s.albumId,
    });
    const toUpdate = [...matches].filter(([s, row]) => differs(row, target(s)));
    // Two steps, so swapped titles never collide with the per-album unique rule.
    for (const [, row] of toUpdate) {
      if (toUpdate.length > 1) await row.update({ title: `~reset~${row.id}` }, t);
    }
    for (const [s, row] of toUpdate) await row.update(target(s), t);
    summary.songs.updated += toUpdate.length;

    const songIdByTitle = new Map([...matches].map(([s, row]) => [s.title, row.id]));
    for (const s of seedSongs) {
      if (!matches.has(s)) {
        const row = await Song.create({ ...target(s), userId: demoId }, t);
        songIdByTitle.set(s.title, row.id);
        summary.songs.created++;
      }
    }

    // ---- 4. Albums that are not in the seed data (now empty of seed songs) --
    const keepAlbumIds = new Set(seedAlbums.map((a) => albumByTitle.get(a.title).id));
    const extraAlbums = (await Album.findAll({ where: { userId: demoId }, ...t }))
      .filter((a) => !keepAlbumIds.has(a.id));
    if (extraAlbums.length) {
      await Album.destroy({ where: { id: extraAlbums.map((a) => a.id) }, ...t });
      summary.albums.deleted += extraAlbums.length;
    }

    // Song title (from the seed data) -> id in this database, for playlists
    // and comments. Songs of other users are looked up, never changed.
    const songByTitle = new Map(seed.songs.map((s) => [s.title, s]));
    const otherSongIds = new Map();
    const resolveSong = async (title) => {
      if (songIdByTitle.has(title)) return songIdByTitle.get(title);
      if (otherSongIds.has(title)) return otherSongIds.get(title);
      const s = songByTitle.get(title);
      let id = null;
      const owner = s && await User.findOne({ where: { username: s.owner }, attributes: ['id'], ...t });
      const album = owner && await Album.findOne({ where: { userId: owner.id, title: s.album }, attributes: ['id'], ...t });
      const song = album && await Song.findOne({ where: { albumId: album.id, title }, attributes: ['id'], ...t });
      if (song) id = song.id;
      else summary.warnings.push(`Song "${title}" no longer exists, so it was left out.`);
      otherSongIds.set(title, id);
      return id;
    };

    // ---- 5. Playlists and the songs in them ------------------------------
    const seedPlaylists = mine(seed.playlists);
    let playlists = await Playlist.findAll({ where: { userId: demoId }, order: [['id', 'ASC']], ...t });
    for (const sp of seedPlaylists) {
      let playlist = playlists.find((p) => p.name === sp.name);
      if (playlist) {
        playlists = playlists.filter((p) => p !== playlist);
        if (playlist.previewImage !== sp.previewImage) {
          await playlist.update({ previewImage: sp.previewImage }, t);
          summary.playlists.updated++;
        }
      } else {
        playlist = await Playlist.create({ name: sp.name, previewImage: sp.previewImage, userId: demoId }, t);
        summary.playlists.created++;
      }

      const wanted = new Set();
      for (const title of sp.songs) {
        const id = await resolveSong(title);
        if (id) wanted.add(id);
      }
      const current = await PlaylistSong.findAll({ where: { playlistId: playlist.id }, ...t });
      const extra = current.filter((ps) => !wanted.has(ps.songId));
      if (extra.length) {
        await PlaylistSong.destroy({ where: { id: extra.map((ps) => ps.id) }, ...t });
        summary.playlistSongs.removed += extra.length;
      }
      const have = new Set(current.map((ps) => ps.songId));
      const missing = [...wanted].filter((id) => !have.has(id));
      if (missing.length) {
        await PlaylistSong.bulkCreate(missing.map((songId) => ({ playlistId: playlist.id, songId })), t);
        summary.playlistSongs.added += missing.length;
      }
    }
    if (playlists.length) {
      await Playlist.destroy({ where: { id: playlists.map((p) => p.id) }, ...t });
      summary.playlists.deleted += playlists.length;
    }

    // ---- 6. Comments written by the demo user ----------------------------
    let comments = await Comment.findAll({ where: { userId: demoId }, order: [['id', 'ASC']], ...t });
    for (const sc of mine(seed.comments)) {
      const songId = await resolveSong(sc.song);
      if (!songId) continue;
      const existing = comments.find((c) => c.songId === songId && c.body === sc.body);
      if (existing) {
        comments = comments.filter((c) => c !== existing);
      } else {
        await Comment.create({ body: sc.body, songId, userId: demoId }, t);
        summary.comments.created++;
      }
    }
    if (comments.length) {
      await Comment.destroy({ where: { id: comments.map((c) => c.id) }, ...t });
      summary.comments.deleted += comments.length;
    }

    if (dryRun) throw new DryRunRollback();
  };

  try {
    await sequelize.transaction(work);
  } catch (err) {
    if (!(err instanceof DryRunRollback)) throw err;
  }
  summary.changes = Object.entries(summary)
    .filter(([k]) => k !== 'warnings')
    .reduce((n, [, counts]) => n + Object.values(counts).reduce((a, b) => a + b, 0), 0);
  summary.dryRun = dryRun;
  return summary;
}

const formatSummary = (s) => {
  const parts = [];
  for (const [what, counts] of Object.entries(s)) {
    if (['warnings', 'changes', 'dryRun'].includes(what)) continue;
    const nonZero = Object.entries(counts).filter(([, n]) => n).map(([k, n]) => `${n} ${k}`);
    if (nonZero.length) parts.push(`${what}: ${nonZero.join(', ')}`);
  }
  const head = s.dryRun ? 'Dry run (nothing was saved). Would change' : 'Demo data reset. Changed';
  const lines = [parts.length ? `${head}: ${parts.join('; ')}.` : `${s.dryRun ? 'Dry run: ' : ''}Demo data already matches the seed data; nothing to change.`];
  for (const w of s.warnings) lines.push(`Warning: ${w}`);
  return lines.join('\n');
};

module.exports = { resetDemoData, formatSummary };
