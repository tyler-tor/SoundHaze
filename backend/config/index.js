// backend/config/index.js
//
// Every setting the backend uses, read from environment variables in one
// place. Locally they come from backend/.env (loaded by dotenv in bin/www and
// config/database.js); in Docker / on the server they are real environment
// variables. backend/.env.example lists them all.
//
// Reading the file never throws: bin/www calls assertValidConfig() at startup,
// which prints every problem at once and stops the server, instead of failing
// later at the first request that needs a missing value.
'use strict';

const path = require('path');

const env = process.env;
const environment = env.NODE_ENV || 'development';
const isProduction = environment === 'production';

// "" counts as unset, so `FOO=` in a .env file behaves like a missing line.
const str = (name, fallback) => {
    const value = env[name];
    return value === undefined || value.trim() === '' ? fallback : value.trim();
};

const problems = [];

const int = (name, fallback, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) => {
    const raw = str(name);
    if (raw === undefined) return fallback;
    const value = Number(raw);
    if (!Number.isInteger(value) || value < min || value > max) {
        problems.push(`${name} must be a whole number between ${min} and ${max} (got "${raw}").`);
        return fallback;
    }
    return value;
};

const TRUE = ['1', 'true', 'yes', 'on'];
const FALSE = ['0', 'false', 'no', 'off'];
const bool = (name, fallback) => {
    const raw = str(name);
    if (raw === undefined) return fallback;
    if (TRUE.includes(raw.toLowerCase())) return true;
    if (FALSE.includes(raw.toLowerCase())) return false;
    problems.push(`${name} must be true or false (got "${raw}").`);
    return fallback;
};

const withoutTrailingSlash = (url) => url.replace(/\/+$/, '');

// ---- Database -------------------------------------------------------------
// DATABASE_URL (postgres://user@host:5432/db) switches the app to PostgreSQL in
// any environment. Without it, development and tests use the SQLite file
// DB_FILE. Production requires DATABASE_URL.
const SSL_MODES = ['disable', 'require', 'verify-ca', 'verify-full'];
const databaseUrl = str('DATABASE_URL');
let urlSslMode;
if (databaseUrl) {
    if (!/^postgres(ql)?:\/\//.test(databaseUrl)) {
        problems.push('DATABASE_URL must start with postgres:// or postgresql://.');
    } else {
        try {
            urlSslMode = new URL(databaseUrl).searchParams.get('sslmode') || undefined;
        } catch {
            problems.push('DATABASE_URL is not a valid URL. If the password has special characters, '
                + 'leave it out of the URL and set DATABASE_PASSWORD instead.');
        }
    }
}
const sslMode = str('DATABASE_SSLMODE', urlSslMode || (isProduction ? 'require' : 'disable'));
if (!SSL_MODES.includes(sslMode)) {
    problems.push(`DATABASE_SSLMODE must be one of ${SSL_MODES.join(', ')} (got "${sslMode}").`);
}
const sslRootCert = str('DATABASE_SSLROOTCERT');
if (sslMode.startsWith('verify') && !sslRootCert) {
    problems.push(`DATABASE_SSLMODE=${sslMode} needs DATABASE_SSLROOTCERT (path to the CA bundle, e.g. the RDS global bundle).`);
}

const database = {
    url: databaseUrl,
    // Kept out of the URL so RDS-generated passwords with @ / : # need no escaping.
    password: env.DATABASE_PASSWORD || undefined,
    dialect: databaseUrl ? 'postgres' : 'sqlite',
    sqliteFile: path.resolve(__dirname, '..', str('DB_FILE', 'db/dev.db')),
    sslMode,
    sslRootCert,
    // Optional; only for an old Render-style database that keeps the tables
    // in a named Postgres schema. Leave unset to use the default "public".
    schema: str('SCHEMA'),
    pool: {
        max: int('DB_POOL_MAX', 5, { min: 1, max: 100 }),
        min: int('DB_POOL_MIN', 0, { min: 0, max: 100 }),
        idle: int('DB_POOL_IDLE_MS', 10000),
        acquire: int('DB_POOL_ACQUIRE_MS', 30000),
    },
    connectTimeoutMs: int('DB_CONNECT_TIMEOUT_MS', 10000),
    statementTimeoutMs: int('DB_STATEMENT_TIMEOUT_MS', 30000),
    applicationName: str('DB_APPLICATION_NAME', 'soundhaze'),
    logging: bool('DB_LOGGING', !isProduction),
};

// ---- S3 and media URLs ----------------------------------------------------
// Credentials are never configured here: the AWS SDK's default chain finds
// them (the EC2 instance role in production, AWS_PROFILE locally).
const bucket = str('S3_BUCKET');
const region = str('AWS_REGION', str('AWS_DEFAULT_REGION', 'us-east-2'));
const mediaBaseUrlRaw = str('MEDIA_BASE_URL');
if (mediaBaseUrlRaw && !/^https?:\/\//.test(mediaBaseUrlRaw)) {
    problems.push('MEDIA_BASE_URL must start with https:// (or http:// locally).');
}

const config = {
    environment,
    isProduction,
    port: int('PORT', 5000, { min: 1, max: 65535 }),
    database,
    // Kept for older code that reads config.dbFile.
    dbFile: database.sqliteFile,
    jwtConfig: {
        secret: str('JWT_SECRET'),
        // Token lifetime in seconds (default 7 days). Checked again in utils/auth.js.
        expiresIn: str('JWT_EXPIRES_IN', '604800'),
    },
    // Optional. Signs CSRF tokens; if unset, a key derived from JWT_SECRET is used.
    csrfSecret: str('CSRF_SECRET'),
    s3: {
        bucket,
        region,
        // Public URL prefix for stored files, e.g. https://soundhaze.tylertorrero.dev/media.
        // Without it, the bucket's own S3 URL (only useful for a public bucket).
        mediaBaseUrl: withoutTrailingSlash(
            mediaBaseUrlRaw || (bucket ? `https://${bucket}.s3.${region}.amazonaws.com` : '')
        ),
        mediaBaseUrlIsSet: Boolean(mediaBaseUrlRaw),
    },
    // Proxies in front of Express (Caddy on the server, then CloudFront).
    // Express believes this many X-Forwarded-For hops for req.ip, which the
    // login/signup rate limiter uses. 0 = trust nobody (local development,
    // where the header could be faked).
    trustedProxyHops: int('TRUSTED_PROXY_HOPS', isProduction ? 1 : 0, { min: 0, max: 10 }),
    // Serve the React build (frontend/dist) from Express. Off by default: in
    // production the frontend is on S3 + CloudFront, locally Vite serves it.
    serveFrontend: bool('SERVE_FRONTEND', false),
    // Strict-Transport-Security max-age in production (0 = do not send).
    hstsSeconds: int('HSTS_SECONDS', 31536000),
    // On SIGTERM (docker stop, redeploy) open requests get this long to finish
    // before the process exits anyway. Below Docker's 10 s kill timeout.
    shutdownTimeoutMs: int('SHUTDOWN_TIMEOUT_MS', 8000),
    // How long an idle keep-alive connection from the reverse proxy stays
    // open. Longer than the proxy's own idle timeout (set Caddy's upstream
    // keepalive lower), so Node never closes a connection the proxy is reusing.
    keepAliveTimeoutMs: int('KEEP_ALIVE_TIMEOUT_MS', 65000),
    defaultAvatarUrl: str('DEFAULT_AVATAR_URL', '/default-avatar.svg'),
};

// Problems that only matter for a server that will take traffic.
const startupProblems = () => {
    const list = [...problems];
    if (!config.jwtConfig.secret) {
        list.push('JWT_SECRET is not set. Generate one with: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'base64url\'))"');
    } else if (isProduction && config.jwtConfig.secret.length < 32) {
        list.push('JWT_SECRET is too short for production (use at least 32 random characters).');
    }
    const expires = Number(config.jwtConfig.expiresIn);
    if (!Number.isInteger(expires) || expires <= 0) {
        list.push(`JWT_EXPIRES_IN must be a whole number of seconds (got "${config.jwtConfig.expiresIn}").`);
    }
    if (isProduction) {
        if (!databaseUrl) list.push('DATABASE_URL is not set (production needs PostgreSQL).');
        if (!bucket) list.push('S3_BUCKET is not set (needed for uploads).');
        if (!mediaBaseUrlRaw) list.push('MEDIA_BASE_URL is not set (e.g. https://soundhaze.tylertorrero.dev/media).');
    }
    return list;
};

// Throws one error listing every problem. Called by bin/www before listening.
const assertValidConfig = () => {
    const list = startupProblems();
    if (list.length) {
        const err = new Error(`Invalid configuration (NODE_ENV=${environment}):\n  - ${list.join('\n  - ')}`);
        err.configProblems = list;
        throw err;
    }
};

module.exports = config;
module.exports.configProblems = startupProblems;
module.exports.assertValidConfig = assertValidConfig;
