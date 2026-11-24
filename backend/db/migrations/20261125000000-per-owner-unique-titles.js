// Titles used to be unique across the WHOLE site: once anyone had an album
// called "Greatest Hits" or a song called "Intro", nobody else could use the
// name, and the API answered 500. This migration changes the rules to:
//
//   Albums: a title is unique per user          (userId, title)
//   Songs:  a title is unique per album         (albumId, title)
//   Songs.url: no longer unique (seed songs may share a placeholder file;
//              uploads always get a random key anyway)
//
// Safe on a live database: no rows are changed. "down" puts the old global
// rules back, and refuses (changing nothing) if rows exist that would break them.
//
// Postgres drops/adds the constraints directly. SQLite cannot drop a UNIQUE
// that was written into CREATE TABLE, so the two tables are rebuilt with
// SQLite's documented procedure (copy into a new table, swap, recreate the
// indexes) with foreign keys switched off, so no cascade deletes happen.
'use strict';

const NEW_INDEXES = [
  { table: 'Albums', fields: ['userId', 'title'], name: 'albums_user_id_title' },
  { table: 'Songs', fields: ['albumId', 'title'], name: 'songs_album_id_title' },
];

// Old global rules: [table, column, Postgres constraint name]
const OLD_UNIQUES = [
  ['Albums', 'title', 'Albums_title_key'],
  ['Songs', 'title', 'Songs_title_key'],
  ['Songs', 'url', 'Songs_url_key'],
];

const schema = process.env.SCHEMA || undefined; // optional, old Render setup only
const tableRef = (name) => (schema ? { tableName: name, schema } : name);
const pgName = (name) => (schema ? `"${schema}"."${name}"` : `"${name}"`);

// ---- SQLite table rebuild --------------------------------------------------
async function rebuildSqliteTable(sequelize, table, rewriteCreateSql) {
  const [[{ sql }]] = await sequelize.query(
    "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?", { replacements: [table] }
  );
  const [indexes] = await sequelize.query(
    "SELECT sql FROM sqlite_master WHERE type = 'index' AND tbl_name = ? AND sql IS NOT NULL",
    { replacements: [table] }
  );
  const temp = `${table}__rebuild`;
  const newSql = rewriteCreateSql(sql).replace(/^CREATE TABLE [`"]?\w+[`"]?/, `CREATE TABLE \`${temp}\``);
  if (newSql === sql) throw new Error(`Rebuilding ${table}: nothing to change.`);

  await sequelize.query('PRAGMA foreign_keys = OFF');
  try {
    await sequelize.query('BEGIN');
    try {
      await sequelize.query(newSql);
      await sequelize.query(`INSERT INTO \`${temp}\` SELECT * FROM \`${table}\``);
      await sequelize.query(`DROP TABLE \`${table}\``);
      await sequelize.query(`ALTER TABLE \`${temp}\` RENAME TO \`${table}\``);
      for (const { sql: indexSql } of indexes) await sequelize.query(indexSql);
      const [problems] = await sequelize.query('PRAGMA foreign_key_check');
      if (problems.length) throw new Error(`Foreign key problems after rebuilding ${table}.`);
      await sequelize.query('COMMIT');
    } catch (err) {
      await sequelize.query('ROLLBACK');
      throw err;
    }
  } finally {
    await sequelize.query('PRAGMA foreign_keys = ON');
  }
}

// `title` VARCHAR(30) NOT NULL UNIQUE  <->  `title` VARCHAR(30) NOT NULL
const dropUnique = (column) => (sql) =>
  sql.replace(new RegExp(`(\`${column}\` [^,]*?) UNIQUE`), '$1');
const addUnique = (column) => (sql) =>
  sql.replace(new RegExp(`(\`${column}\` [A-Z]+(?:\\(\\d+\\))? NOT NULL)(?! UNIQUE)`), '$1 UNIQUE');

module.exports = {
  async up(queryInterface) {
    const { sequelize } = queryInterface;
    if (sequelize.getDialect() === 'sqlite') {
      await rebuildSqliteTable(sequelize, 'Albums', dropUnique('title'));
      await rebuildSqliteTable(sequelize, 'Songs', (sql) => dropUnique('url')(dropUnique('title')(sql)));
    } else {
      for (const [table, , constraint] of OLD_UNIQUES) {
        await sequelize.query(`ALTER TABLE ${pgName(table)} DROP CONSTRAINT IF EXISTS "${constraint}"`);
      }
    }
    for (const { table, fields, name } of NEW_INDEXES) {
      await queryInterface.addIndex(tableRef(table), fields, { name, unique: true });
    }
  },

  // Loses no data, so it is allowed in production.
  async down(queryInterface) {
    const { sequelize } = queryInterface;
    for (const [table, column] of OLD_UNIQUES) {
      const [dupes] = await sequelize.query(
        `SELECT "${column}" AS value, COUNT(*) AS n FROM ${pgName(table)} GROUP BY "${column}" HAVING COUNT(*) > 1`
      );
      if (dupes.length) {
        throw new Error(`Cannot undo: ${dupes.length} value(s) of ${table}.${column} are used more than once `
          + `(e.g. "${dupes[0].value}"). Rename them first; nothing was changed.`);
      }
    }
    for (const { table, name } of NEW_INDEXES) {
      await queryInterface.removeIndex(tableRef(table), name);
    }
    if (sequelize.getDialect() === 'sqlite') {
      await rebuildSqliteTable(sequelize, 'Albums', addUnique('title'));
      await rebuildSqliteTable(sequelize, 'Songs', (sql) => addUnique('url')(addUnique('title')(sql)));
    } else {
      for (const [table, column, constraint] of OLD_UNIQUES) {
        await sequelize.query(`ALTER TABLE ${pgName(table)} ADD CONSTRAINT "${constraint}" UNIQUE ("${column}")`);
      }
    }
  },
};
