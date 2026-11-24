// backend/db/demo.js
//
// The shared demo account. Anyone can log in as it with the "Demo login"
// button, so its data is put back to the seed data every night
// (scripts/demo-reset.js).
'use strict';

const DEMO_USERNAME = 'Demo-lition';

const isDemoUsername = (username) => username === DEMO_USERNAME;

module.exports = { DEMO_USERNAME, isDemoUsername };
