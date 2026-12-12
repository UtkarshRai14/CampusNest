// Applies pending database migrations without starting the API. The API also runs them on
// startup, so this is only needed to migrate ahead of a deploy or to check a database.
const pool = require('../src/db/pool');
const { runMigrations } = require('../src/db/migrate');

runMigrations()
  .then(() => console.log('[migrate] Database is up to date.'))
  .catch((error) => {
    console.error(`[migrate] ${error.message}`);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
