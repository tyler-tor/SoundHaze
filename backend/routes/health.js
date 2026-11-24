// backend/routes/health.js
//
//   GET /api/health     the process is up and answering. No database, no
//                       cookies: used by Docker's HEALTHCHECK and by the
//                       reverse proxy, so a slow database never gets a
//                       healthy container restarted.
//   GET /api/health/db  runs SELECT 1: 200 if the database answers within
//                       a few seconds, otherwise 503. For monitoring and for
//                       checking a deploy by hand.
//
// Mounted in app.js before cookie parsing, CSRF and request logging.
const express = require('express');
const { sequelize } = require('../db/models');

const router = express.Router();
const DB_CHECK_TIMEOUT_MS = 3000;

router.use('/api/health', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

router.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

router.get('/api/health/db', async (_req, res) => {
  let timer;
  const timeout = new Promise((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error('timed out')), DB_CHECK_TIMEOUT_MS);
  });
  try {
    await Promise.race([sequelize.query('SELECT 1'), timeout]);
    res.json({ status: 'ok', database: 'ok' });
  } catch (err) {
    // Details go to the server log only, never to the client.
    console.error(`Health check: database unreachable (${err.message})`);
    res.status(503).json({ status: 'error', database: 'unreachable' });
  } finally {
    clearTimeout(timer);
  }
});

module.exports = router;
