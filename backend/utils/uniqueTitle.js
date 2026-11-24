// backend/utils/uniqueTitle.js
//
// Album titles are unique per user and song titles unique per album (see the
// per-owner-unique-titles migration). A duplicate used to surface as a raw
// database error (500); these helpers turn it into 409 Conflict with a
// message the forms can show.
const { UniqueConstraintError } = require('sequelize');

const ALBUM_TITLE_TAKEN = 'You already have an album with that title. Please choose a different title.';
const SONG_TITLE_TAKEN = 'This album already has a song with that title. Please choose a different title.';

const conflict = (message) => {
  const err = new Error(message);
  err.status = 409;
  err.title = 'Duplicate title';
  err.errors = [message];
  return err;
};

// Runs `save` and maps a unique-constraint failure to a 409 with `message`.
// Checking first is not enough on its own: two requests can race, so the
// database constraint is the real guard and this catches it.
const saveWithUniqueTitle = async (save, message) => {
  try {
    return await save();
  } catch (err) {
    if (err instanceof UniqueConstraintError) throw conflict(message);
    throw err;
  }
};

module.exports = { ALBUM_TITLE_TAKEN, SONG_TITLE_TAKEN, conflict, saveWithUniqueTitle };
