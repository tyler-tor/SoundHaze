// Settings page endpoints (routes/api/account.js): edit profile, profile
// picture, change password, delete account. The demo account is read-only.
// Runs the real app over HTTP (with CSRF and the login cookie); only the S3
// upload is replaced, since tests have no bucket.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { setupTestDb } = require('./helpers/db');

const db = setupTestDb({ seed: true });

const awsS3 = require('../awsS3');
awsS3.singlePublicFileUpload = async () => 'https://media.example.test/images/new-avatar.webp';

const app = require('../app');
const models = require('../db/models');
const { DEMO_USERNAME } = require('../db/demo');

const { User, Album, Song, Playlist, PlaylistSong, Comment } = models;

let server;
let base;
test.before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => {
  server.close();
  await models.sequelize.close();
  db.cleanup();
});

// A tiny browser: keeps cookies and the CSRF token between requests.
function client() {
  const jar = new Map();
  let csrf = null;
  const cookieHeader = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
  const store = (res) => {
    for (const line of res.headers.getSetCookie()) {
      const [pair] = line.split(';');
      const i = pair.indexOf('=');
      const name = pair.slice(0, i);
      const value = pair.slice(i + 1);
      if (value === '' || /Expires=Thu, 01 Jan 1970/i.test(line)) jar.delete(name);
      else jar.set(name, value);
    }
  };
  const request = async (method, path, body, { form } = {}) => {
    if (method !== 'GET' && !csrf) await refreshCsrf();
    const headers = { cookie: cookieHeader() };
    if (method !== 'GET') headers['x-csrf-token'] = csrf;
    let payload;
    if (form) payload = form;
    else if (body !== undefined) { headers['content-type'] = 'application/json'; payload = JSON.stringify(body); }
    const res = await fetch(base + path, { method, headers, body: payload });
    store(res);
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  };
  const refreshCsrf = async () => {
    const res = await fetch(`${base}/api/csrf/restore`, { headers: { cookie: cookieHeader() } });
    store(res);
    csrf = (await res.json()).csrfToken;
  };
  return {
    get: (p) => request('GET', p),
    put: (p, b, o) => request('PUT', p, b, o),
    post: (p, b) => request('POST', p, b),
    del: (p, b) => request('DELETE', p, b),
    async login(credential, password) {
      const res = await request('POST', '/api/session/login', { credential, password });
      await refreshCsrf(); // the token is bound to the login cookie
      return res;
    },
    async signup(fields) {
      const form = new FormData();
      for (const [k, v] of Object.entries(fields)) form.append(k, v);
      const res = await request('POST', '/api/users/signup', undefined, { form });
      await refreshCsrf();
      return res;
    },
    me: async () => (await request('GET', '/api/my')).body.currUser,
  };
}

let n = 0;
async function newUser() {
  n += 1;
  const c = client();
  const fields = { username: `settings${n}`, email: `settings${n}@example.test`, password: 'secret1',
    firstName: 'Set', lastName: 'Tings' };
  const res = await c.signup(fields);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return { c, ...fields, id: res.body.id };
}

// ---- profile --------------------------------------------------------------

test('edit profile: saves, re-issues the login cookie, new username logs in', async () => {
  const { c } = await newUser();
  const res = await c.put('/api/account/profile',
    { username: 'renamed1', email: 'renamed1@example.test', firstName: 'Re', lastName: 'Named' });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.username, 'renamed1');
  const me = await c.me();
  assert.deepEqual([me.username, me.email, me.firstName, me.lastName],
    ['renamed1', 'renamed1@example.test', 'Re', 'Named']);
  assert.equal((await client().login('renamed1', 'secret1')).status, 200);
});

test('edit profile: saving your own unchanged details is fine', async () => {
  const u = await newUser();
  const res = await u.c.put('/api/account/profile',
    { username: u.username, email: u.email, firstName: 'Set', lastName: 'Tings' });
  assert.equal(res.status, 200, JSON.stringify(res.body));
});

test('edit profile: someone else\'s username or email is refused', async () => {
  const u = await newUser();
  const other = await newUser();
  let res = await u.c.put('/api/account/profile', { username: other.username, email: u.email });
  assert.equal(res.status, 409);
  assert.deepEqual(res.body.errors, ['Username is already taken.']);
  res = await u.c.put('/api/account/profile', { username: u.username, email: other.email });
  assert.equal(res.status, 409);
  assert.deepEqual(res.body.errors, ['Email is already taken.']);
});

test('edit profile: validation errors', async () => {
  const { c } = await newUser();
  const res = await c.put('/api/account/profile', { username: 'ab', email: 'not-an-email' });
  assert.equal(res.status, 400);
  assert.ok(res.body.errors.includes('Username must be between 4 and 30 characters.'));
  assert.ok(res.body.errors.includes('Please provide a valid email.'));
});

// ---- picture --------------------------------------------------------------

test('profile picture: upload, then remove back to the default avatar', async () => {
  const { c } = await newUser();
  const form = new FormData();
  form.append('image', new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' }), 'me.jpg');
  let res = await c.put('/api/account/picture', undefined, { form });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.previewImage, 'https://media.example.test/images/new-avatar.webp');
  res = await c.del('/api/account/picture');
  assert.equal(res.status, 200);
  assert.notEqual(res.body.previewImage, 'https://media.example.test/images/new-avatar.webp');
});

test('profile picture: no file is a 400', async () => {
  const { c } = await newUser();
  const res = await c.put('/api/account/picture', undefined, { form: new FormData() });
  assert.equal(res.status, 400);
});

// ---- password -------------------------------------------------------------

test('change password: needs the current one; afterwards only the new one works', async () => {
  const u = await newUser();
  let res = await u.c.put('/api/account/password', { currentPassword: 'wrong!', newPassword: 'newsecret' });
  assert.equal(res.status, 400);
  assert.deepEqual(res.body.errors, ['Current password is incorrect.']);
  res = await u.c.put('/api/account/password', { currentPassword: 'secret1', newPassword: 'short' });
  assert.equal(res.status, 400);
  res = await u.c.put('/api/account/password', { currentPassword: 'secret1', newPassword: 'newsecret' });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal((await client().login(u.username, 'secret1')).status, 401);
  assert.equal((await client().login(u.username, 'newsecret')).status, 200);
});

// ---- delete ---------------------------------------------------------------

test('delete account: removes the user and everything they own, others untouched', async () => {
  const u = await newUser();
  const other = await User.findOne({ where: { username: 'lofi.lena' } }) || await User.findOne({ where: { username: { [require('sequelize').Op.ne]: DEMO_USERNAME } } });
  const otherPlaylist = await Playlist.findOne({ where: { userId: other.id } })
    || await Playlist.create({ userId: other.id, name: 'Other list', previewImage: 'https://x.test/p.webp' });
  const album = await Album.create({ userId: u.id, title: 'Doomed Album', description: 'x', previewImage: 'https://x.test/a.webp' });
  const song = await Song.create({ userId: u.id, albumId: album.id, title: 'Doomed Song', description: 'x', url: 'https://x.test/a.mp3', previewImage: 'https://x.test/a.webp' });
  const mine = await Playlist.create({ userId: u.id, name: 'Doomed List', previewImage: 'https://x.test/p.webp' });
  await PlaylistSong.create({ playlistId: mine.id, songId: song.id });
  await PlaylistSong.create({ playlistId: otherPlaylist.id, songId: song.id });
  const someoneElsesSong = await Song.findOne({ where: { userId: { [require('sequelize').Op.ne]: u.id } } });
  await Comment.create({ userId: u.id, songId: someoneElsesSong.id, body: 'bye' });
  await Comment.create({ userId: other.id, songId: song.id, body: 'on the doomed song' });
  const songsBefore = await Song.count();

  let res = await u.c.del('/api/account', { password: 'nope!!' });
  assert.equal(res.status, 400);
  assert.ok(await User.findByPk(u.id));

  res = await u.c.del('/api/account', { password: 'secret1' });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(await User.findByPk(u.id), null);
  assert.equal(await Album.count({ where: { userId: u.id } }), 0);
  assert.equal(await Playlist.count({ where: { userId: u.id } }), 0);
  assert.equal(await Comment.count({ where: { userId: u.id } }), 0);
  assert.equal(await Comment.count({ where: { songId: song.id } }), 0);
  assert.equal(await PlaylistSong.count({ where: { songId: song.id } }), 0);
  assert.equal(await Song.count(), songsBefore - 1);
  assert.ok(await Playlist.findByPk(otherPlaylist.id), "other user's playlist is kept");
  assert.equal(await u.c.me(), undefined, 'logged out afterwards');
});

// ---- demo account ---------------------------------------------------------

test('demo account: every change is refused and nothing changes', async () => {
  const c = client();
  assert.equal((await c.login(DEMO_USERNAME, 'password')).status, 200);
  const before = await c.me();
  assert.equal(before.isDemo, true);
  const form = new FormData();
  form.append('image', new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' }), 'me.jpg');
  const results = [
    await c.put('/api/account/profile', { username: 'hijacked', email: 'x@example.test' }),
    await c.put('/api/account/picture', undefined, { form }),
    await c.del('/api/account/picture'),
    await c.put('/api/account/password', { currentPassword: 'password', newPassword: 'hijacked' }),
    await c.del('/api/account', { password: 'password' }),
  ];
  for (const res of results) {
    assert.equal(res.status, 403, JSON.stringify(res.body));
    assert.match(res.body.errors[0], /demo account is read-only/);
  }
  assert.deepEqual(await c.me(), before);
  assert.equal((await client().login(DEMO_USERNAME, 'password')).status, 200);
});

test('not logged in: 401', async () => {
  const c = client();
  for (const res of [
    await c.put('/api/account/profile', { username: 'whoever', email: 'w@example.test' }),
    await c.put('/api/account/password', { currentPassword: 'a', newPassword: 'bbbbbb' }),
    await c.del('/api/account', { password: 'a' }),
  ]) assert.equal(res.status, 401);
});
