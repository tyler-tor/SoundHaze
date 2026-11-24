const express = require('express');
// Express 5 passes errors thrown in async route handlers (rejected promises)
// to the error handler by itself, so express-async-errors is no longer needed.
const morgan = require('morgan');
const cors = require('cors');
const { csrfProtection } = require('./utils/csrf');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const config = require('./config');
const isProduction = config.isProduction;
const routes = require('./routes');
const healthRouter = require('./routes/health');
const { ValidationError } = require('sequelize');

const app = express();

// Behind proxies (CloudFront -> Caddy -> Express) the client's real IP is in
// X-Forwarded-For. TRUSTED_PROXY_HOPS says how many of those hops to believe
// (default 1 in production, 0 in development where nobody is in front and
// the header could be faked), so req.ip, used by the rate limiter, is right.
if (config.trustedProxyHops > 0) {
    app.set('trust proxy', config.trustedProxyHops);
}

// ---- Security headers (helmet) --------------------------------------------
// Production: the frontend is static files on S3 + CloudFront (CloudFront adds
// the page's own headers) and this server only answers /api with JSON. A JSON
// response never needs to load scripts, styles or frames, so its CSP is the
// strictest possible one. With SERVE_FRONTEND=true Express also serves the
// React build, which needs a real page CSP.
const pageCsp = {
    directives: {
        'script-src': ["'self'", 'https://kit.fontawesome.com'],
        'connect-src': ["'self'", 'https://ka-f.fontawesome.com'],
        'img-src': ["'self'", 'data:', 'blob:', 'https:'],
        'media-src': ["'self'", 'blob:', 'https:'],
        'font-src': ["'self'", 'data:', 'https:']
    }
};
const apiOnlyCsp = {
    useDefaults: false,
    directives: {
        'default-src': ["'none'"],
        'frame-ancestors': ["'none'"],
        'base-uri': ["'none'"],
        'form-action': ["'none'"]
    }
};
app.use(
    helmet({
        contentSecurityPolicy: config.serveFrontend ? pageCsp : apiOnlyCsp,
        // The site and the API share one origin (CloudFront routes /api here),
        // so nothing on another origin needs to read these responses.
        crossOriginResourcePolicy: { policy: 'same-origin' },
        // Cross-Origin-Embedder-Policy stays off (helmet's default); it would
        // block the cover images and audio served from the media bucket.
        // HSTS only over real HTTPS (production); a value of 0 turns it off.
        strictTransportSecurity: isProduction && config.hstsSeconds > 0
            ? { maxAge: config.hstsSeconds, includeSubDomains: true }
            : false
    })
);

// Health checks come before logging, cookies and CSRF: Docker calls them
// every 30 seconds, and they must work without a session (routes/health.js).
app.use(healthRouter);

// One line per request; Apache "combined" format in production (for log tools).
app.use(morgan(isProduction ? 'combined' : 'dev'));
app.use(cookieParser());
// Small body limits: JSON/form bodies here are tiny. File uploads are
// multipart and handled (with their own size limits) by multer in awsS3.js.
app.use(express.urlencoded({ extended: false, limit: '100kb' }));
app.use(express.json({ limit: '100kb' }));
// Express 5 leaves req.body undefined when no body parser ran (e.g. a request
// without a JSON body). Several handlers destructure req.body, so keep the
// Express 4 behaviour of an empty object.
app.use((req, _res, next) => {
    if (req.body === undefined) req.body = {};
    next();
});

//Security Middleware
if (!isProduction) {
    //enable cors only in development
    app.use(cors());
};

// CSRF check for every POST/PUT/PATCH/DELETE (see utils/csrf.js).
// The token comes from GET /api/csrf/restore (routes/index.js).
app.use(csrfProtection);

app.use(routes);

//catch unhandles requests and forward to error handler
app.use((_req, _res, next) => {
    const err = new Error("The requested resource couldn't be found");
    err.title = "Resource Not Found";
    err.errors = ["The requested resource couldn't be found."];
    err.status = 404;
    next(err);
});

app.use((err, _req, _res, next) => {
    //check if error is Sequelize error;
    if (err instanceof ValidationError) {
        err.errors = err.errors.map((e) => e.message);
        err.title = 'Validation error';
    };
    next(err);
});

app.use((err, _req, res, next) => {
    res.status(err.status || 500);
    console.error(err);
    res.json({
        title: err.title || 'Server Error',
        message: err.message,
        errors: err.errors,
        stack: isProduction ? null : err.stack
    });
});


module.exports = app;
