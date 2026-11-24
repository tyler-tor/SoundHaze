 'use strict';
const {Model, Validator} = require('sequelize');
const bcrypt = require('bcryptjs');

// Shown for users who signed up without a profile image. The default is a
// file in frontend/public, so it is served by the frontend itself. Set
// DEFAULT_AVATAR_URL to use a different image (for example one on S3/CloudFront).
const { defaultAvatarUrl: DEFAULT_AVATAR_URL } = require('../../config');
const { isDemoUsername } = require('../demo');

module.exports = (sequelize, DataTypes) => {
  class User extends Model {

    toSafeObject() {
      const { id, username, email } = this;
      //context will be the User instance,
      return { id, username, email };
    };

    validatePassword(password){
      return bcrypt.compareSync(password, this.hashedPassword.toString());
    };

    static getCurrentUserById(id){
      return User.scope('currentUser').findByPk(id);
    };

    static async login({ credential, password }) {
      const { Op } = require('sequelize');
      const user = await User.scope('loginUser').findOne({
        where: {
          [Op.or]: {
            username: credential,
            email: credential
          }
        }
      });
      if(user && user.validatePassword(password)){
        return await User.scope('currentUser').findByPk(user.id);
      };
    }

    static async signup({ username, email, password, firstName, lastName, profileImageUrl }) {
      const hashedPassword = bcrypt.hashSync(password);
      const user = await User.create({
        username,
        email,
        hashedPassword,
        firstName,
        lastName,
        previewImage: profileImageUrl
      });
      return await User.scope('currentUser').findByPk(user.id);
    };

    static associate(models) {
      User.hasMany(
        models.Album, {
          foreignKey: 'userId',

        }
      ),
      User.hasMany(
        models.Playlist, {
          foreignKey: 'userId',
        }
      ),
      User.hasMany(
        models.Song, {
          foreignKey: 'userId'
        }
      ),
      User.hasMany(
        models.Comment, {
          foreignKey: 'userId'
        }
      )
    }
  }
  User.init({
    username: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
      validate: {
        len: [4,30],
        isNotEmail(val){
          if (Validator.isEmail(val)){
            throw new Error('Cannot be email');
          }
        }
      }
    },
    email: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
      validate: {
        len: [3,256],
        isEmail: true
      }
    },
    firstName: {
      type: DataTypes.STRING,
    },
    lastName: {
      type: DataTypes.STRING,
    },
    hashedPassword: {
      type: DataTypes.STRING.BINARY,
      allowNull: false,
      validate: {
        len: [60,60]
      }
    },
    previewImage: {
      type: DataTypes.STRING,
      get() {
        return this.getDataValue('previewImage') || DEFAULT_AVATAR_URL;
      }
    },
    // True for the shared demo account, so the frontend can show the
    // "demo data resets nightly" notice. Not stored in the database.
    isDemo: {
      type: DataTypes.VIRTUAL,
      get() {
        return isDemoUsername(this.getDataValue('username'));
      }
    }
  }, {
    sequelize,
    modelName: 'User',
    hooks: {
      // The demo account is shared by every visitor and restored nightly;
      // nothing may delete it (there is no delete-account route today, this
      // guards any future one).
      beforeDestroy(user) {
        if (isDemoUsername(user.username)) {
          const err = new Error('The demo account cannot be deleted.');
          err.status = 403;
          err.title = 'Forbidden';
          err.errors = ['The demo account cannot be deleted.'];
          throw err;
        }
      }
    },
    defaultScope: {
      attributes: {
        exclude: ['hashedPassword', 'createdAt', 'updatedAt']
      }
    },
    scopes: {
      currentUser: {
        attributes: { exclude: ['hashedPassword', 'createdAt', 'updatedAt'] }
      },
      loginUser: {
        attributes: {}
      },
      // Public profile fields only. Never include email here: this scope is
      // used by public endpoints (artists, album/song/playlist details).
      includedArtist: {
        attributes: {
          exclude: ['updatedAt', 'createdAt', 'hashedPassword', 'email', 'isDemo']
        }
      },
      includedInComment: {
        attributes: {
          exclude: ['updatedAt', 'createdAt', 'hashedPassword', 'email', 'firstName', 'lastName', 'isDemo']
        }
      }
    }
  });
  return User;
};
