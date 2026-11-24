// backend/config/database.js
//
// Sequelize settings, used by the app (db/models/index.js) and by
// sequelize-cli (npm run db:migrate / db:seed). Everything comes from
// config/index.js, i.e. from environment variables:
//
//   DATABASE_URL set      -> PostgreSQL (production: AWS RDS; locally: the
//                            optional docker compose "postgres" profile)
//   DATABASE_URL not set  -> SQLite file DB_FILE (development and tests only)
//
// Each environment is a getter, so a missing production setting only fails
// when production settings are actually used.
'use strict';

// Load backend/.env so sequelize-cli sees it without dotenv-cli. Does nothing
// if there is no .env file (Docker, the server).
require('dotenv').config();
const fs = require('fs');
const config = require('./index');

const db = config.database;
const log = db.logging ? (sql) => console.log(sql) : false;

// The connection URL with DATABASE_PASSWORD put in (escaped) and the libpq
// "sslmode" parameter removed (node-postgres does not understand it; the
// value is read by config/index.js instead).
const connectionUrl = () => {
  const url = new URL(db.url);
  url.searchParams.delete('sslmode');
  if (db.password) url.password = encodeURIComponent(db.password);
  return url.toString();
};

// node-postgres TLS options for DATABASE_SSLMODE:
//   disable      plain TCP (local Postgres in docker compose)
//   require      encrypted, server certificate not checked (RDS works with this)
//   verify-ca    encrypted, certificate must be signed by DATABASE_SSLROOTCERT
//   verify-full  as verify-ca, and the host name must match the certificate
const sslOptions = () => {
  switch (db.sslMode) {
    case 'disable':
      return false;
    case 'require':
      return { rejectUnauthorized: false };
    case 'verify-ca':
      return {
        rejectUnauthorized: true,
        ca: fs.readFileSync(db.sslRootCert, 'utf8'),
        checkServerIdentity: () => undefined,
      };
    case 'verify-full':
      return { rejectUnauthorized: true, ca: fs.readFileSync(db.sslRootCert, 'utf8') };
    default:
      throw new Error(`Unknown DATABASE_SSLMODE "${db.sslMode}".`);
  }
};

const postgres = () => {
  if (!db.url) {
    throw new Error('DATABASE_URL is not set. Production needs PostgreSQL, e.g. '
      + 'DATABASE_URL=postgres://soundhaze@<rds-endpoint>:5432/soundhaze plus DATABASE_PASSWORD.');
  }
  return {
    url: connectionUrl(),
    dialect: 'postgres',
    // No seeder bookkeeping table: the demo seeder checks the data itself.
    seederStorage: 'none',
    logging: log,
    // Small pool: the RDS instance is shared by several apps.
    pool: { ...db.pool },
    dialectOptions: {
      ssl: sslOptions(),
      application_name: db.applicationName,
      connectionTimeoutMillis: db.connectTimeoutMs,
      statement_timeout: db.statementTimeoutMs,
      keepAlive: true,
    },
    ...(db.schema ? { define: { schema: db.schema } } : {}),
  };
};

const sqlite = () => ({
  dialect: 'sqlite',
  storage: db.sqliteFile,
  seederStorage: 'none',
  logging: log,
  logQueryParameters: true,
  typeValidation: true,
});

const forDevelopment = () => (db.url ? postgres() : sqlite());

module.exports = {
  get development() { return forDevelopment(); },
  get test() { return forDevelopment(); },
  get production() { return postgres(); },
};
