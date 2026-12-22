// backend/db/seed-data.js
//
// The demo data: users, their albums with songs, playlists and comments.
// Used by the seeder (db/seeders/20261123000000-demo-data.js, empty database
// only) and by the nightly demo reset (scripts/demo-reset.js, demo user only).
//
// The music is real, freely licensed music (Creative Commons Attribution or
// CC0) by six artists. Five albums are owned by accounts named after their
// artist; the sixth, a Kevin MacLeod sampler, belongs to the demo user so
// visitors can try editing and deleting their own songs (the nightly reset
// puts it back). Every album and song description credits the artist, the
// license and where the music can be downloaded, as the licenses require,
// and says who uploaded it: these are demo accounts, not run by the artists.
// Album covers, playlist covers and avatars are original artwork made for
// this project (not the artists' own cover art, which has its own copyright).
//
// Media: every picture and audio file is referenced by its S3 key under
// seed/ (avatar, cover, audio). db/media-manifest.json lists each key with
// where the file comes from and its license. URLs are built in db/seed.js:
//   MEDIA_BASE_URL set    -> MEDIA_BASE_URL + "/" + key   (production)
//   MEDIA_BASE_URL unset  -> the bucket URL + key, else "/media/" + key
// For local development with working seed media, set MEDIA_BASE_URL to the
// live site's media URL (see .env.example).
//
// Adding data (see also scripts/seed-manifest.js):
//   1. Add an album with its songs below (or a song to an album, a playlist...).
//      Give each new file a NEW key with the next free number, e.g.
//      seed/audio/song-041.mp3. Never renumber or reuse a key once it has
//      been uploaded: CloudFront caches files for a year.
//   2. Run `npm run seed:manifest` to add the new keys to the manifest, then
//      fill in "source" and "license" for them.
//   3. `npm test` checks that every reference is valid.
//
// Rules (checked by the tests): usernames, album titles and song titles are
// unique within this file (playlists and comments refer to songs by title),
// titles are at most 30 characters and descriptions at most 256 (the API's
// limits), and a user's playlist names are unique.
//
// Relationships use these natural keys, never numeric ids: the database picks
// the ids, so Postgres' auto-increment counters stay correct.
//
// Passwords are for the public demo data only and are hashed when seeding. In
// production every seed user except the demo user gets a random password.
'use strict';

// The six artists: display name (= username), license, where to get the music.
const ARTISTS = {
  josh: { name: 'Josh Woodward', license: 'CC BY 4.0', site: 'joshwoodward.com' },
  zabriskie: { name: 'Chris Zabriskie', license: 'CC BY 4.0', site: 'chriszabriskie.com' },
  bff: { name: 'Broke For Free', license: 'CC BY 4.0', site: 'brokeforfree.bandcamp.com' },
  komiku: { name: 'Komiku', license: 'CC0 / CC BY 4.0', site: 'opengameart.org' },
  ketsa: { name: 'Ketsa', license: 'CC BY 4.0', site: 'freemusicarchive.org' },
  macleod: { name: 'Kevin MacLeod', license: 'CC BY 4.0', site: 'incompetech.com' },
};

// Last sentence of every credit: who uploaded it, so nobody mistakes a demo
// account for the artist.
const NOT_OFFICIAL = 'SoundHaze demo data, not an official artist account.';
const BY_DEMO = 'Shared by the SoundHaze demo account.';

// Credit line for a song (shown on the song and album pages).
const songCredit = (artist, album, title, note) =>
  `"${title}" by ${artist.name}, from ${album}. Licensed ${artist.license}. `
  + `Free download: ${artist.site}. ${note}`;

// An album: the description credits the artist; every song gets its own
// credit line built from its title. Owned by the artist's account unless
// `owner` says otherwise (the demo user).
const album = ({ artist, owner = artist.name, title, year, cover, about, songs }) => {
  const note = owner === artist.name ? NOT_OFFICIAL : BY_DEMO;
  return {
    title,
    owner,
    artist: artist.name, // who made it (the manifest's credit); not stored
    cover,
    description: `${about} Released ${year} by ${artist.name} under ${artist.license}. `
      + `Free download: ${artist.site}. ${note}`,
    songs: songs.map(([songTitle, audio]) => ({
      title: songTitle,
      audio,
      description: songCredit(artist, title, songTitle, note),
    })),
  };
};

const { josh, zabriskie, bff, komiku, ketsa, macleod } = ARTISTS;

module.exports = {
  users: [
    { username: 'Demo-lition', email: 'demo@example.com', password: 'password', avatar: 'seed/avatars/user-01.webp' },
    { username: josh.name, email: 'josh.woodward@example.com', password: 'password2', avatar: 'seed/avatars/user-02.webp' },
    { username: zabriskie.name, email: 'chris.zabriskie@example.com', password: 'password3', avatar: 'seed/avatars/user-03.webp' },
    { username: bff.name, email: 'brokeforfree@example.com', password: 'password4', avatar: 'seed/avatars/user-04.webp' },
    { username: komiku.name, email: 'komiku@example.com', password: 'password5', avatar: 'seed/avatars/user-05.webp' },
    { username: ketsa.name, email: 'ketsa@example.com', password: 'password6', avatar: 'seed/avatars/user-06.webp' },
    // Two listeners (made up), who make playlists and leave comments.
    { username: 'lofi.lena', email: 'lena@example.com', password: 'LenasPassword', avatar: 'seed/avatars/user-07.webp' },
    { username: 'vinyl.marco', email: 'marco@example.com', password: 'MarcosPassword', avatar: 'seed/avatars/user-08.webp' },
  ],

  albums: [
    album({
      artist: josh,
      title: 'The Wake',
      year: 2012,
      cover: 'seed/covers/album-01.webp',
      about: 'Upbeat acoustic folk-pop with vocals.',
      songs: [
        ['I Will Not Let You Let Me Down', 'seed/audio/song-001.mp3'],
        ['This Is Everything', 'seed/audio/song-002.mp3'],
        ['Hollow Grove', 'seed/audio/song-003.mp3'],
        ['Crazy Glue', 'seed/audio/song-004.mp3'],
        ['Oh Mallory', 'seed/audio/song-005.mp3'],
        ['Water in the Creek', 'seed/audio/song-006.mp3'],
        ['Golden Sunrise', 'seed/audio/song-007.mp3'],
        ['Gemini', 'seed/audio/song-008.mp3'],
      ],
    }),
    album({
      artist: zabriskie,
      title: 'Cylinders',
      year: 2014,
      cover: 'seed/covers/album-02.webp',
      about: 'Quiet, minimal ambient pieces built around piano and synth.',
      songs: [
        ['Cylinder One', 'seed/audio/song-009.mp3'],
        ['Cylinder Two', 'seed/audio/song-010.mp3'],
        ['Cylinder Three', 'seed/audio/song-011.mp3'],
        ['Cylinder Four', 'seed/audio/song-012.mp3'],
        ['Cylinder Five', 'seed/audio/song-013.mp3'],
        ['Cylinder Six', 'seed/audio/song-014.mp3'],
      ],
    }),
    album({
      artist: bff,
      title: 'Layers',
      year: 2012,
      cover: 'seed/covers/album-03.webp',
      about: 'Warm, chilled-out electronic instrumentals.',
      songs: [
        ['As Colourful As Ever', 'seed/audio/song-015.mp3'],
        ['Only Knows', 'seed/audio/song-016.mp3'],
        ['Murmur', 'seed/audio/song-017.mp3'],
        ['Spellbound', 'seed/audio/song-018.mp3'],
        ['A Year', 'seed/audio/song-019.mp3'],
      ],
    }),
    album({
      artist: komiku,
      title: "Poupi's Incredible Adventures",
      year: 2018,
      cover: 'seed/covers/album-04.webp',
      about: 'A chiptune soundtrack for a video game that does not exist, starring a little dog named Poupi.',
      songs: [
        ['Cat City', 'seed/audio/song-020.mp3'],
        ['Space MTV', 'seed/audio/song-021.mp3'],
        ['Swimming with the fish', 'seed/audio/song-022.mp3'],
        ['Cave of time', 'seed/audio/song-023.mp3'],
        ['Together we are stronger', 'seed/audio/song-024.mp3'],
        ['The Moment of Truth', 'seed/audio/song-025.mp3'],
        ['Ending', 'seed/audio/song-026.mp3'],
      ],
    }),
    album({
      artist: ketsa,
      title: 'Upbeat Street',
      year: 2025,
      cover: 'seed/covers/album-05.webp',
      about: 'Feel-good instrumental beats with funk, soul and Latin flavours.',
      songs: [
        ['Unrealness', 'seed/audio/song-027.mp3'],
        ['Vibrant Life', 'seed/audio/song-028.mp3'],
        ['Cuban Crunch', 'seed/audio/song-029.mp3'],
        ['All Fine All Shine', 'seed/audio/song-030.mp3'],
        ['Sun Still Sky', 'seed/audio/song-031.mp3'],
        ['Latin Life', 'seed/audio/song-032.mp3'],
        ['Soft Landing', 'seed/audio/song-033.mp3'],
      ],
    }),
    album({
      artist: macleod,
      owner: 'Demo-lition',
      title: 'Jazz Sampler',
      year: 2011,
      cover: 'seed/covers/album-06.webp',
      about: 'A selection of jazz pieces from the incompetech library.',
      songs: [
        ['Night on the Docks - Sax', 'seed/audio/song-034.mp3'],
        ['I Knew a Guy', 'seed/audio/song-035.mp3'],
        ['Dances and Dames', 'seed/audio/song-036.mp3'],
        ['Backed Vibes (clean)', 'seed/audio/song-037.mp3'],
        ['Acid Trumpet', 'seed/audio/song-038.mp3'],
        ['Off to Osaka', 'seed/audio/song-039.mp3'],
        ['As I Figure', 'seed/audio/song-040.mp3'],
      ],
    }),
  ],

  playlists: [
    {
      name: 'Late Night Focus',
      owner: 'Demo-lition',
      cover: 'seed/covers/playlist-01.webp',
      songs: ['Cylinder One', 'Cylinder Three', 'Murmur', 'Only Knows', 'Backed Vibes (clean)', 'Cylinder Five', 'Soft Landing', 'A Year'],
    },
    {
      name: 'Road Trip',
      owner: 'Demo-lition',
      cover: 'seed/covers/playlist-02.webp',
      songs: ['I Will Not Let You Let Me Down', 'Vibrant Life', 'Crazy Glue', 'Cat City', 'Golden Sunrise', 'Latin Life', 'Oh Mallory', 'Space MTV'],
    },
    {
      name: 'Sunday Morning',
      owner: 'Demo-lition',
      cover: 'seed/covers/playlist-03.webp',
      songs: ['This Is Everything', 'Cylinder Four', 'As Colourful As Ever', 'Dances and Dames', 'Sun Still Sky'],
    },
    {
      name: 'Coffee Shop Jazz',
      owner: 'lofi.lena',
      cover: 'seed/covers/playlist-04.webp',
      songs: ['Night on the Docks - Sax', 'I Knew a Guy', 'Dances and Dames', 'As I Figure', 'Sun Still Sky', 'Off to Osaka'],
    },
    {
      name: 'Rainy Day',
      owner: 'lofi.lena',
      cover: 'seed/covers/playlist-05.webp',
      songs: ['Hollow Grove', 'Cylinder Two', 'Water in the Creek', 'Spellbound', 'Cylinder Six', 'Gemini'],
    },
    {
      name: 'Upbeat Mornings',
      owner: 'vinyl.marco',
      cover: 'seed/covers/playlist-06.webp',
      songs: ['Unrealness', 'This Is Everything', 'Cuban Crunch', 'As Colourful As Ever', 'All Fine All Shine', 'Acid Trumpet'],
    },
    {
      name: 'Game Night',
      owner: 'vinyl.marco',
      cover: 'seed/covers/playlist-07.webp',
      songs: ['Cat City', 'Swimming with the fish', 'Cave of time', 'Together we are stronger', 'The Moment of Truth', 'Ending'],
    },
  ],

  // Only the demo user and the two made-up listeners comment: the artist
  // accounts never say anything, so no words are put in real people's mouths.
  comments: [
    { author: 'Demo-lition', song: 'Hollow Grove', body: 'The harmonies in the chorus get me every time.' },
    { author: 'lofi.lena', song: 'Cylinder One', body: 'Perfect for studying. So calm.' },
    { author: 'vinyl.marco', song: 'Cat City', body: 'This should be in a real game!' },
    { author: 'lofi.lena', song: 'Night on the Docks - Sax', body: 'That sax line is so smooth.' },
    { author: 'Demo-lition', song: 'Cuban Crunch', body: 'Instant good mood.' },
    { author: 'vinyl.marco', song: 'Murmur', body: 'Love how this one builds up.' },
    { author: 'vinyl.marco', song: 'Crazy Glue', body: 'Catchy from the first line.' },
    { author: 'lofi.lena', song: 'Soft Landing', body: 'Great way to wind down after work.' },
    { author: 'vinyl.marco', song: 'Golden Sunrise', body: 'On repeat this week.' },
    { author: 'Demo-lition', song: 'Ending', body: 'Such a satisfying finale.' },
  ],
};
