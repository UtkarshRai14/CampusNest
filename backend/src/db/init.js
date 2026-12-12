const pool = require('./pool');

// The baseline schema (migration 0000). It uses CREATE TABLE IF NOT EXISTS and idempotent
// ALTER statements so it also brings older databases up to the baseline. Later schema changes
// go in numbered files in migrations/, applied by src/db/migrate.js.
// chat_history belonged to a removed chatbot feature; the table is kept so no data is dropped.
async function initDb(db = pool) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name VARCHAR NOT NULL,
      email VARCHAR NOT NULL UNIQUE,
      password VARCHAR NOT NULL,
      phone VARCHAR,
      department VARCHAR NOT NULL,
      school VARCHAR NOT NULL,
      semester INTEGER NOT NULL,
      is_active BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMP DEFAULT (NOW() AT TIME ZONE 'utc')
    );
  `);

  await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS enrollment_no VARCHAR;`);
  // No two accounts share an enrollment number; case is ignored ("21cs001" = "21CS001").
  // Registration requires one, but accounts created before that may still have none.
  await db.query(`CREATE UNIQUE INDEX IF NOT EXISTS users_enrollment_no_key ON users (UPPER(enrollment_no));`);
  await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS whatsapp VARCHAR;`);
  await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE;`);
  // Existing accounts remain usable; only newly registered accounts require verification.
  await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT TRUE;`);
  await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verification_token_hash VARCHAR;`);
  await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verification_expires_at TIMESTAMP;`);

  await db.query(`
    CREATE TABLE IF NOT EXISTS listings (
      id SERIAL PRIMARY KEY,
      title VARCHAR NOT NULL,
      description TEXT,
      price DOUBLE PRECISION NOT NULL,
      condition INTEGER NOT NULL,
      category VARCHAR NOT NULL,
      listing_type VARCHAR NOT NULL DEFAULT 'sell'
        CHECK (listing_type IN ('sell', 'rent', 'borrow', 'swap')),
      department_tag VARCHAR,
      semester_tag INTEGER,
      image_url VARCHAR,
      is_active BOOLEAN DEFAULT TRUE,
      availability_status VARCHAR NOT NULL DEFAULT 'available',
      seller_id INTEGER REFERENCES users(id),
      created_at TIMESTAMP DEFAULT (NOW() AT TIME ZONE 'utc')
    );
  `);

  // Safe, idempotent migration for databases created before availability tracking.
  await db.query(`ALTER TABLE listings ADD COLUMN IF NOT EXISTS availability_status VARCHAR;`);
  await db.query(`UPDATE listings SET availability_status = 'available' WHERE availability_status IS NULL OR availability_status NOT IN ('available', 'sold', 'rented', 'borrowed', 'completed');`);
  await db.query(`ALTER TABLE listings ALTER COLUMN availability_status SET DEFAULT 'available';`);
  await db.query(`ALTER TABLE listings ALTER COLUMN availability_status SET NOT NULL;`);
  await db.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'listings_availability_status_check'
      ) THEN
        ALTER TABLE listings
          ADD CONSTRAINT listings_availability_status_check
          CHECK (availability_status IN ('available', 'sold', 'rented', 'borrowed', 'completed'));
      END IF;
    END $$;
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS messages (
      id SERIAL PRIMARY KEY,
      content TEXT NOT NULL,
      sender_id INTEGER REFERENCES users(id),
      listing_id INTEGER REFERENCES listings(id),
      receiver_id INTEGER NOT NULL REFERENCES users(id),
      is_read BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMP DEFAULT (NOW() AT TIME ZONE 'utc')
    );
  `);

  // Databases created before read-tracking: existing messages count as already read,
  // only messages created from now on start as unread.
  await db.query(`ALTER TABLE messages ADD COLUMN IF NOT EXISTS is_read BOOLEAN NOT NULL DEFAULT TRUE;`);
  await db.query(`ALTER TABLE messages ALTER COLUMN is_read SET DEFAULT FALSE;`);

  // Databases created before receiver_id was a real reference. NOT VALID enforces the
  // constraint for new rows without failing on any old orphaned rows.
  await db.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'messages_receiver_id_fkey') THEN
        ALTER TABLE messages
          ADD CONSTRAINT messages_receiver_id_fkey
          FOREIGN KEY (receiver_id) REFERENCES users(id) NOT VALID;
      END IF;
    END $$;
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS chat_history (
      id SERIAL PRIMARY KEY,
      user_id INTEGER REFERENCES users(id),
      role VARCHAR NOT NULL,
      content TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT (NOW() AT TIME ZONE 'utc')
    );
  `);

}

module.exports = { initDb };
