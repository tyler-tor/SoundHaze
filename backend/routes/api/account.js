// backend/routes/api/account.js
//
// The logged-in user's own account (Settings page):
//   PUT    /api/account/profile   username, email, first and last name
//   PUT    /api/account/picture   new profile picture (multipart "image")
//   DELETE /api/account/picture   back to the default avatar
//   PUT    /api/account/password  needs the current password
//   DELETE /api/account           deletes the account and everything it owns
//
// The shared demo account (Demo-lition) can read its details through
// GET /api/my like everyone else, but every change here answers 403: all
// visitors share it, so one of them must not lock the others out.
'use strict';

const express = require('express');
const { Op, UniqueConstraintError } = require('sequelize');
const { check } = require('express-validator');
const { requireAuth, setTokenCookie } = require('../../utils/auth');
const { handleValidationErrors } = require('../../utils/validation');
const { passwordCheckLimiter } = require('../../utils/rateLimit');
const { singlePublicFileUpload, singleMulterUpload } = require('../../awsS3');
const { sequelize, User, Album, Song, Playlist, Comment } = require('../../db/models');

const router = express.Router();

const httpError = (status, message, title = 'Bad request.') => {
    const err = new Error(message);
    err.status = status;
    err.title = title;
    err.errors = [message];
    return err;
};

// Runs after requireAuth.
const notDemo = (req, _res, next) => {
    if (req.user.isDemo) {
        return next(httpError(403,
            'The demo account is read-only. Sign up to manage your own account.', 'Forbidden'));
    }
    return next();
};

// The full user (with the password hash), for password checks.
const withPassword = (id) => User.scope('loginUser').findByPk(id);

const currentUser = (id) => User.scope('currentUser').findByPk(id);

// Same limits as signup (routes/api/users.js).
const validateProfile = [
    check('email')
        .exists({ checkFalsy: true })
        .isEmail()
        .withMessage('Please provide a valid email.')
        .isLength({ max: 256 })
        .withMessage('Email must be 256 characters or less.'),
    check('username')
        .exists({ checkFalsy: true })
        .isLength({ min: 4, max: 30 })
        .withMessage('Username must be between 4 and 30 characters.'),
    check('username')
        .not()
        .isEmail()
        .withMessage('Username cannot be an email.'),
    check('firstName')
        .optional()
        .isLength({ max: 30 })
        .withMessage('First name must be 30 characters or less.'),
    check('lastName')
        .optional()
        .isLength({ max: 30 })
        .withMessage('Last name must be 30 characters or less.'),
    handleValidationErrors
];

const validatePassword = [
    check('currentPassword')
        .exists({ checkFalsy: true })
        .withMessage('Please enter your current password.'),
    check('newPassword')
        .exists({ checkFalsy: true })
        .isLength({ min: 6 })
        .withMessage('New password must be 6 characters or more.'),
    handleValidationErrors
];

router.put('/profile', requireAuth, notDemo, validateProfile, async (req, res, next) => {
    const { username, email, firstName = null, lastName = null } = req.body;
    const id = req.user.id;

    // A clear message for which one is taken (signup only says "username or
    // email"); the unique index below still catches a race.
    const taken = await User.findOne({
        where: { id: { [Op.ne]: id }, [Op.or]: [{ username }, { email }] }
    });
    if (taken) {
        const field = taken.username === username ? 'Username' : 'Email';
        return next(httpError(409, `${field} is already taken.`, 'Update failed'));
    }

    try {
        await User.update(
            { username, email, firstName: firstName || null, lastName: lastName || null },
            { where: { id }, validate: true, individualHooks: false }
        );
    } catch (e) {
        if (e instanceof UniqueConstraintError) {
            return next(httpError(409, 'Username or email already taken.', 'Update failed'));
        }
        return next(e);
    }

    const user = await currentUser(id);
    // The token carries the username and email; re-issue it so it matches.
    setTokenCookie(res, user);
    return res.json(user);
});

router.put('/picture', requireAuth, notDemo, singleMulterUpload('image', 'image'), async (req, res, next) => {
    if (!req.file) return next(httpError(400, 'Image file is required.'));
    const url = await singlePublicFileUpload(req.file);
    await User.update({ previewImage: url }, { where: { id: req.user.id } });
    return res.json(await currentUser(req.user.id));
});

router.delete('/picture', requireAuth, notDemo, async (req, res) => {
    await User.update({ previewImage: null }, { where: { id: req.user.id } });
    return res.json(await currentUser(req.user.id));
});

// Rate limited like login: it checks a password.
router.put('/password', requireAuth, passwordCheckLimiter, notDemo, validatePassword, async (req, res, next) => {
    const user = await withPassword(req.user.id);
    if (!user.validatePassword(req.body.currentPassword)) {
        return next(httpError(400, 'Current password is incorrect.'));
    }
    const bcrypt = require('bcryptjs');
    await User.update(
        { hashedPassword: bcrypt.hashSync(req.body.newPassword) },
        { where: { id: user.id } }
    );
    return res.json({ message: 'Password changed.' });
});

router.delete('/', requireAuth, passwordCheckLimiter, notDemo,
    check('password').exists({ checkFalsy: true }).withMessage('Please enter your password.'),
    handleValidationErrors,
    async (req, res, next) => {
        const user = await withPassword(req.user.id);
        if (!user.validatePassword(req.body.password)) {
            return next(httpError(400, 'Password is incorrect.'));
        }

        // Explicit deletes, children first, in one transaction: the Playlists
        // table's userId has no ON DELETE CASCADE, so deleting only the user
        // would fail on PostgreSQL. Songs' comments and playlist entries (also
        // other users' playlists containing these songs) cascade from Songs;
        // playlist entries of the user's own playlists cascade from Playlists.
        // Uploaded files stay in the media bucket (the server's role can't
        // delete).
        await sequelize.transaction(async (transaction) => {
            const where = { userId: user.id };
            await Comment.destroy({ where, transaction });
            await Playlist.destroy({ where, transaction });
            await Song.destroy({ where, transaction });
            await Album.destroy({ where, transaction });
            await user.destroy({ transaction }); // the model hook still refuses the demo user
        });

        res.clearCookie('token');
        return res.json({ message: 'Account deleted.' });
    });

module.exports = router;
