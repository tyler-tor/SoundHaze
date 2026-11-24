// backend/db/seed-data.js
//
// The demo data: users, their albums with songs, playlists and comments.
// Used by the seeder (db/seeders/20261123000000-demo-data.js, empty database
// only) and by the nightly demo reset (scripts/demo-reset.js, demo user only).
//
// Media: every picture and audio file is referenced by its S3 key under
// seed/ (avatar, cover, audio). db/media-manifest.json lists each key with
// where the file comes from. URLs are built in db/seed.js:
//   MEDIA_BASE_URL set    -> MEDIA_BASE_URL + "/" + key   (production)
//   MEDIA_BASE_URL unset  -> the manifest's legacyUrl      (local development)
//
// Adding data (see also scripts/seed-manifest.js):
//   1. Add an album with its songs below (or a song to an album, a playlist...).
//      Give each new file a NEW key with the next free number, e.g.
//      seed/audio/song-101.mp3. Never renumber or reuse a key: CloudFront
//      caches files for a year.
//   2. Run `npm run seed:manifest` to add the new keys to the manifest, then
//      fill in "source" (and "license") for them.
//   3. `npm test` checks that every reference is valid.
//
// Rules (checked by the tests): usernames, album titles and song titles are
// unique within this file (playlists and comments refer to songs by title),
// and a user's playlist names are unique.
//
// Relationships use these natural keys, never numeric ids: the database picks
// the ids, so Postgres' auto-increment counters stay correct.
//
// Passwords are for the public demo data only and are hashed when seeding. In
// production every seed user except the demo user gets a random password.
'use strict';

module.exports = {
  users: [
    { username: 'Demo-lition', email: 'demo@user.io', password: 'password', avatar: 'seed/avatars/user-01.webp' },
    { username: 'Los Lonley Boys', email: 'loslonleyboys@user.io', password: 'password2', avatar: 'seed/avatars/user-02.webp' },
    { username: 'Mac Miller', email: 'macmiller@user.io', password: 'password3', avatar: 'seed/avatars/user-03.webp' },
    { username: 'Leon Bridges', email: 'leonbridges@user.io', password: 'password3', avatar: 'seed/avatars/user-04.webp' },
    { username: 'Kid Cudi', email: 'kidcudi@user.io', password: 'password3', avatar: 'seed/avatars/user-05.webp' },
    { username: 'JohnSmith', email: 'john.smith@gmail.com', password: 'JohnsPassword', avatar: 'seed/avatars/user-06.webp' },
    { username: 'JaneDoe', email: 'jane.doe@gmail.com', password: 'JanesPassword', avatar: 'seed/avatars/user-07.webp' },
  ],

  // Each album lists its songs. A song uses the album's cover and
  // songDescription unless it sets its own `cover` / `description`.
  albums: [
    {
      title: 'Sacred',
      owner: 'Los Lonley Boys',
      cover: 'seed/covers/album-01.webp',
      description: 'Sacred is the Los Lonely Boys\' fourth album and their second studio set, released on July 18, 2006.',
      songDescription: 'Sacred is the Los Lonely Boys\' fourth album and their second studio set',
      songs: [
        { title: 'My Way', audio: 'seed/audio/song-001.mp3' },
        { title: 'Oracle', audio: 'seed/audio/song-002.mp3' },
        { title: 'Diamonds', audio: 'seed/audio/song-003.mp3' },
        { title: 'Oye Mamacita', audio: 'seed/audio/song-004.mp3' },
        { title: 'I Never Met A Woman', audio: 'seed/audio/song-005.mp3' },
        { title: 'Roses', audio: 'seed/audio/song-006.mp3' },
        { title: 'Texican Style', audio: 'seed/audio/song-007.mp3' },
        { title: 'One More Day', audio: 'seed/audio/song-008.mp3' },
        { title: 'Memories', audio: 'seed/audio/song-009.mp3' },
        { title: 'My Loneliness', audio: 'seed/audio/song-010.mp3' },
        { title: 'Outlaws', audio: 'seed/audio/song-011.mp3' },
        { title: 'Home', audio: 'seed/audio/song-012.mp3' },
        { title: 'Living My Life', audio: 'seed/audio/song-013.mp3' },
      ]
    },
    {
      title: 'Hyrbrid Theory',
      owner: 'Demo-lition',
      cover: 'seed/covers/album-02.webp',
      description: 'Hybrid Theory is the debut studio album by American rock band Linkin Park, released on October 24, 2000',
      songDescription: 'Hybrid Theory is the debut studio album by American rock band Linkin Park',
      songs: [
        { title: 'Papercut', audio: 'seed/audio/song-014.mp3' },
        { title: 'One Step Closer', audio: 'seed/audio/song-015.mp3' },
        { title: 'With You', audio: 'seed/audio/song-016.mp3' },
        { title: 'Points of Authority', audio: 'seed/audio/song-017.mp3' },
        { title: 'Crawling', audio: 'seed/audio/song-018.mp3' },
        { title: 'Runaway', audio: 'seed/audio/song-019.mp3' },
        { title: 'By Myself', audio: 'seed/audio/song-020.mp3' },
        { title: 'In The End', audio: 'seed/audio/song-021.mp3' },
        { title: 'A Place for my Head', audio: 'seed/audio/song-022.mp3' },
        { title: 'Forgotten', audio: 'seed/audio/song-023.mp3' },
        { title: 'Cure For the Itch', audio: 'seed/audio/song-024.mp3' },
        { title: 'Pushing Me Away', audio: 'seed/audio/song-025.mp3' },
      ]
    },
    {
      title: 'Meteora',
      owner: 'Demo-lition',
      cover: 'seed/covers/album-03.webp',
      description: 'Meteora is the second studio album by American rock band Linkin Park. It was released on March 25, 2003',
      songDescription: 'Meteora is the second studio album by American rock band Linkin Park.',
      songs: [
        { title: 'Foreword', audio: 'seed/audio/song-026.mp3' },
        { title: 'Dont Stay', audio: 'seed/audio/song-027.mp3' },
        { title: 'Somewhere I Belong', audio: 'seed/audio/song-028.mp3' },
        { title: 'Lying From You', audio: 'seed/audio/song-029.mp3' },
        { title: 'Hit the Floor', audio: 'seed/audio/song-030.mp3' },
        { title: 'Easier to Run', audio: 'seed/audio/song-031.mp3' },
        { title: 'Faint', audio: 'seed/audio/song-032.mp3' },
        { title: 'Figure', audio: 'seed/audio/song-033.mp3' },
        { title: 'Breaking the Habit', audio: 'seed/audio/song-034.mp3' },
        { title: 'From the Inside', audio: 'seed/audio/song-035.mp3' },
        { title: 'Nobodys Listening', audio: 'seed/audio/song-036.mp3' },
        { title: 'Session', audio: 'seed/audio/song-037.mp3' },
        { title: 'Numb', audio: 'seed/audio/song-038.mp3' },
      ]
    },
    {
      title: 'Coming Home',
      owner: 'Leon Bridges',
      cover: 'seed/covers/album-04.webp',
      description: 'Coming Home is the debut studio album by American singer Leon Bridges. It was released on June 23',
      songDescription: 'Coming Home is the debut studio album by American singer Leon Bridges.',
      songs: [
        { title: 'Coming Home', audio: 'seed/audio/song-039.mp3' },
        { title: 'Better Man', audio: 'seed/audio/song-040.mp3' },
        { title: 'Brown Skin Girl', audio: 'seed/audio/song-041.mp3' },
        { title: 'Smooth Sailin', audio: 'seed/audio/song-042.mp3' },
        { title: 'Shine', audio: 'seed/audio/song-043.mp3' },
        { title: 'Lisa Sawyer', audio: 'seed/audio/song-044.mp3' },
        { title: 'Flowers', audio: 'seed/audio/song-045.mp3' },
        { title: 'Pull Away', audio: 'seed/audio/song-046.mp3' },
        { title: 'Twistin & Groovin', audio: 'seed/audio/song-047.mp3' },
        { title: 'River', audio: 'seed/audio/song-048.mp3' },
        { title: 'There She Goes', audio: 'seed/audio/song-049.mp3' },
        { title: 'Daisy Mae', audio: 'seed/audio/song-050.mp3' },
        { title: 'Mississippi Kisses', audio: 'seed/audio/song-051.mp3' },
        { title: 'Here In My Arms', audio: 'seed/audio/song-052.mp3' },
        { title: 'Outta Line', audio: 'seed/audio/song-053.mp3' },
      ]
    },
    {
      title: 'K.I.D.S',
      owner: 'Mac Miller',
      cover: 'seed/covers/album-05.webp',
      description: 'K.I.D.S. is the fourth mixtape by American rapper Mac Miller.',
      songDescription: 'K.I.D.S. is the fourth mixtape by American rapper Mac Miller.',
      songs: [
        { title: 'K.I.D.S', audio: 'seed/audio/song-054.mp3' },
        { title: 'Outside', audio: 'seed/audio/song-055.mp3' },
        { title: 'Get Em Up', audio: 'seed/audio/song-056.mp3' },
        { title: 'Nikes on My Feet', audio: 'seed/audio/song-057.mp3' },
        { title: 'Senior Skip Day', audio: 'seed/audio/song-058.mp3' },
        { title: 'The Spins', audio: 'seed/audio/song-059.mp3' },
        { title: 'Dont Mind If I Do', audio: 'seed/audio/song-060.mp3' },
        { title: 'Paper Route', audio: 'seed/audio/song-061.mp3' },
        { title: 'Good Evening', audio: 'seed/audio/song-062.mp3' },
        { title: 'Ride Around', audio: 'seed/audio/song-063.mp3' },
        { title: 'Knock Knock', audio: 'seed/audio/song-064.mp3' },
        { title: 'Mad Flava, Heavy Flow', audio: 'seed/audio/song-065.mp3' },
        { title: 'Kool Aid & Frozen Pizza', audio: 'seed/audio/song-066.mp3' },
        { title: 'All I Want is You', audio: 'seed/audio/song-067.mp3' },
        { title: 'Poppy', audio: 'seed/audio/song-068.mp3' },
        { title: 'Face in the Crowd', audio: 'seed/audio/song-069.mp3' },
        { title: 'Ayye', audio: 'seed/audio/song-070.mp3' },
        { title: 'Back in the Day', audio: 'seed/audio/song-071.mp3' },
      ]
    },
    {
      title: 'Circles',
      owner: 'Mac Miller',
      cover: 'seed/covers/album-06.webp',
      description: 'Circles is the sixth and final studio album by American rapper and singer Mac Miller',
      songDescription: 'Circles is the sixth and final studio album by American rapper and singer Mac Miller.',
      songs: [
        { title: 'Circles', audio: 'seed/audio/song-072.mp3' },
        { title: 'Complicated', audio: 'seed/audio/song-073.mp3' },
        { title: 'Blue World', audio: 'seed/audio/song-074.mp3' },
        { title: 'Good News', audio: 'seed/audio/song-075.mp3' },
        { title: 'I Can See', audio: 'seed/audio/song-076.mp3' },
        { title: 'Everybody', audio: 'seed/audio/song-077.mp3' },
        { title: 'Woods', audio: 'seed/audio/song-078.mp3' },
        { title: 'Hand Me Downs', audio: 'seed/audio/song-079.mp3' },
        { title: 'That\'s On Me', audio: 'seed/audio/song-080.mp3' },
        { title: 'Hands', audio: 'seed/audio/song-081.mp3' },
        { title: 'Surf', audio: 'seed/audio/song-082.mp3' },
        { title: 'Once A Day', audio: 'seed/audio/song-083.mp3' },
        { title: 'Right', audio: 'seed/audio/song-084.mp3' },
        { title: 'Floating', audio: 'seed/audio/song-085.mp3' },
      ]
    },
    {
      title: 'Entergalactic',
      owner: 'Kid Cudi',
      cover: 'seed/covers/album-07.webp',
      description: 'Entergalactic is the eighth studio album by American musician Kid Cudi. The album was issued on September 30, 2022',
      songDescription: 'Entergalactic is the eighth studio album by American musician Kid Cudi.',
      songs: [
        { title: 'Entergalactic Theme', audio: 'seed/audio/song-086.mp3' },
        { title: 'New Mode', audio: 'seed/audio/song-087.mp3' },
        { title: 'Do What I Want', audio: 'seed/audio/song-088.mp3' },
        { title: 'Angel', audio: 'seed/audio/song-089.mp3' },
        { title: 'Ignite The Love', audio: 'seed/audio/song-090.mp3' },
        { title: 'In Love', audio: 'seed/audio/song-091.mp3' },
        { title: 'Willing to Trust', audio: 'seed/audio/song-092.mp3' },
        { title: 'Cant Believe it', audio: 'seed/audio/song-093.mp3' },
        { title: 'Livin My Truth', audio: 'seed/audio/song-094.mp3' },
        { title: 'Maybe So', audio: 'seed/audio/song-095.mp3' },
        { title: 'Cant Shake Her', audio: 'seed/audio/song-096.mp3' },
        { title: 'Shes Lookin for Me', audio: 'seed/audio/song-097.mp3' },
        { title: 'My Drug', audio: 'seed/audio/song-098.mp3' },
        { title: 'Somewhere To Fly', audio: 'seed/audio/song-099.mp3' },
        { title: 'Burrow', audio: 'seed/audio/song-100.mp3' },
      ]
    },
  ],

  // Songs are referred to by title.
  playlists: [
    {
      name: 'Chill',
      owner: 'Demo-lition',
      cover: 'seed/covers/playlist-01.webp',
      songs: ['My Way', 'Oracle', 'Papercut', 'One Step Closer', 'Foreword', 'Dont Stay', 'Coming Home', 'Better Man', 'K.I.D.S', 'Outside', 'Circles']
    },
    {
      name: 'Summer Nights',
      owner: 'Demo-lition',
      cover: 'seed/covers/playlist-02.webp',
      songs: ['Complicated', 'Blue World', 'Entergalactic Theme', 'New Mode', 'Diamonds', 'Oye Mamacita', 'With You', 'Points of Authority', 'Somewhere I Belong', 'Lying From You']
    },
    {
      name: 'Plug Away',
      owner: 'Demo-lition',
      cover: 'seed/covers/playlist-03.webp',
      songs: ['Brown Skin Girl', 'Smooth Sailin', 'Get Em Up', 'Nikes on My Feet', 'Good News', 'I Can See', 'Do What I Want', 'Angel', 'I Never Met A Woman', 'Roses']
    },
    {
      name: 'Smile',
      owner: 'Los Lonley Boys',
      cover: 'seed/covers/playlist-04.webp',
      songs: ['Crawling', 'Runaway', 'Easier to Run', 'Faint', 'Shine', 'Lisa Sawyer', 'Senior Skip Day', 'The Spins', 'Everybody', 'Woods']
    },
    {
      name: 'Drive',
      owner: 'Los Lonley Boys',
      cover: 'seed/covers/playlist-05.webp',
      songs: ['Ignite The Love', 'In Love', 'Texican Style', 'One More Day', 'By Myself', 'In The End', 'Hit the Floor', 'Figure', 'Flowers', 'Pull Away']
    },
    {
      name: 'Take A Hike',
      owner: 'Los Lonley Boys',
      cover: 'seed/covers/playlist-06.webp',
      songs: ['Dont Mind If I Do', 'Paper Route', 'Hand Me Downs', 'That\'s On Me', 'Willing to Trust', 'Cant Believe it', 'Memories', 'My Loneliness', 'A Place for my Head', 'Forgotten']
    },
    {
      name: 'China Town',
      owner: 'Mac Miller',
      cover: 'seed/covers/playlist-07.webp',
      songs: ['Breaking the Habit', 'From the Inside', 'Twistin & Groovin', 'River', 'Good Evening', 'Ride Around', 'Hands', 'Surf', 'Livin My Truth', 'Maybe So']
    },
    {
      name: 'Game Away',
      owner: 'Mac Miller',
      cover: 'seed/covers/playlist-08.webp',
      songs: ['Outlaws', 'Home', 'Cure For the Itch', 'Pushing Me Away', 'Nobodys Listening', 'Session', 'There She Goes', 'Daisy Mae', 'Knock Knock', 'Mad Flava, Heavy Flow']
    },
    {
      name: 'Weekend Hangout',
      owner: 'Mac Miller',
      cover: 'seed/covers/playlist-09.webp',
      songs: ['Once A Day', 'Right', 'Cant Shake Her', 'Shes Lookin for Me', 'Living My Life', 'Numb', 'Mississippi Kisses', 'Here In My Arms', 'Outta Line', 'Kool Aid & Frozen Pizza']
    },
    {
      name: 'Lonely Adventure',
      owner: 'Leon Bridges',
      cover: 'seed/covers/playlist-10.webp',
      songs: ['All I Want is You', 'Poppy', 'Face in the Crowd', 'Ayye', 'Back in the Day', 'Floating', 'My Drug', 'Somewhere To Fly', 'Burrow', 'I Never Met A Woman']
    },
    {
      name: 'Beach Vibes',
      owner: 'Leon Bridges',
      cover: 'seed/covers/playlist-11.webp',
      songs: ['Forgotten', 'From the Inside', 'Brown Skin Girl', 'Good Evening', 'Outside', 'Nikes on My Feet', 'Circles', 'Back in the Day', 'Hand Me Downs', 'Once A Day']
    },
    {
      name: 'Deep Thoughts',
      owner: 'Leon Bridges',
      cover: 'seed/covers/playlist-12.webp',
      songs: ['Entergalactic Theme', 'Willing to Trust', 'Livin My Truth', 'Texican Style', 'Foreword', 'Easier to Run', 'Nobodys Listening', 'Smooth Sailin', 'Outta Line', 'Get Em Up']
    },
    {
      name: 'Study Away',
      owner: 'Kid Cudi',
      cover: 'seed/covers/playlist-13.webp',
      songs: ['Paper Route', 'Oracle', 'Memories', 'Home', 'The Spins', 'Faint', 'Shine', 'In Love', 'Floating', 'Crawling']
    },
    {
      name: 'The Future',
      owner: 'Kid Cudi',
      cover: 'seed/covers/playlist-14.webp',
      songs: ['Numb', 'River', 'Senior Skip Day', 'Poppy', 'Woods', 'Do What I Want', 'My Drug', 'Burrow', 'Points of Authority', 'Dont Stay']
    },
    {
      name: 'Lunch Time',
      owner: 'Kid Cudi',
      cover: 'seed/covers/playlist-15.webp',
      songs: ['Session', 'Twistin & Groovin', 'All I Want is You', 'Everybody', 'New Mode', 'Shes Lookin for Me', 'Runaway', 'Lying From You', 'Coming Home', 'There She Goes']
    },
  ],

  comments: [
    { author: 'Demo-lition', song: 'My Way', body: 'This is a comment for song 1' },
    { author: 'Los Lonley Boys', song: 'Oracle', body: 'This is a comment for song 2' },
  ]
};
