process.env.NODE_ENV = 'test';
process.env.SECRET_KEY = 'campusnest-test-secret-at-least-32-bytes-long';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const sharp = require('sharp');
const pool = require('../src/db/pool');
const authService = require('../src/services/auth.service');
const userModel = require('../src/models/user.model');
const listingModel = require('../src/models/listing.model');
const usersController = require('../src/controllers/users.controller');
const listingsController = require('../src/controllers/listings.controller');
const { parsePassword } = require('../src/utils/validators');
const HttpError = require('../src/utils/HttpError');
const { getListingSortSql } = require('../src/utils/listingSort');
const { rejectsNewBuyerEnquiry } = require('../src/utils/messageRules');
const { sanitizeAutomaticReply } = require('../src/utils/contactPrivacy');
const { createLimiter } = require('../src/middleware/rateLimit.middleware');
const { inspectImageBuffer, MAX_FILE_SIZE, MAX_IMAGE_PIXELS } = require('../src/middleware/upload.middleware');
const { toListingDict } = require('../src/controllers/listings.controller');

test('listing sort options are allowlisted and stable', () => {
  assert.equal(getListingSortSql('newest'), 'l.created_at DESC, l.id DESC');
  assert.equal(getListingSortSql('price_low'), 'l.price ASC, l.id ASC');
  assert.equal(getListingSortSql('price_high'), 'l.price DESC, l.id DESC');
  assert.equal(getListingSortSql('condition'), 'l.condition DESC, l.created_at DESC, l.id DESC');
  assert.equal(getListingSortSql('price_low; DROP TABLE listings'), null);
});

test('new password validation enforces minimum length and bcrypt byte maximum', () => {
  assert.throws(() => parsePassword('short', { min: 8, max: 128 }), HttpError);
  assert.throws(() => parsePassword('😀'.repeat(19), { min: 8, max: 128 }), /72 UTF-8 bytes/);
  assert.equal(parsePassword('a-valid-passphrase', { min: 8, max: 128 }), 'a-valid-passphrase');
});

test('the built-in JWT secret is rejected outside development and test', () => {
  const configPath = require.resolve('../src/config/env');
  const previousNodeEnv = process.env.NODE_ENV;
  const previousSecret = process.env.SECRET_KEY;
  process.env.NODE_ENV = 'staging';
  process.env.SECRET_KEY = 'campusnest-secret-key';
  delete require.cache[configPath];
  try {
    assert.throws(() => require(configPath), /permitted only in development and test/);
  } finally {
    process.env.NODE_ENV = previousNodeEnv;
    process.env.SECRET_KEY = previousSecret;
    delete require.cache[configPath];
    require(configPath);
  }
});

test('bcrypt hashing and comparison are asynchronous and do not truncate new passwords', async () => {
  const hash = await authService.hashPassword('long-enough-password');
  assert.equal(await authService.verifyPassword('long-enough-password', hash), true);
  assert.equal(await authService.verifyPassword('different-password', hash), false);
  await assert.rejects(authService.hashPassword('😀'.repeat(19)), /72-byte limit/);
});

test('JWT rejects tampered and expired tokens and checks token versions', async () => {
  const token = authService.createAccessToken({ sub: '7', ver: 2 });
  assert.equal(authService.decodeToken(token).ver, 2);
  assert.equal(authService.decodeToken(`${token}x`), null);
  const expired = jwt.sign({ sub: '7' }, process.env.SECRET_KEY, { algorithm: 'HS256', expiresIn: -1 });
  assert.equal(authService.decodeToken(expired), null);

  const originalQuery = pool.query;
  try {
    pool.query = async () => ({ rows: [{ id: 7, token_version: 3 }] });
    assert.equal(await authService.getUserFromToken(token), null);
    const current = authService.createAccessToken({ sub: '7', ver: 3 });
    assert.equal((await authService.getUserFromToken(current)).id, 7);
  } finally {
    pool.query = originalQuery;
  }
});

test('password reset accepts one valid token and rejects expired, invalid, and reused tokens', async () => {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  let reset = { tokenHash, expiresAt: Date.now() + 60_000 };
  let savedPasswordHash = null;
  const originalConsume = userModel.consumePasswordReset;
  userModel.consumePasswordReset = async (submittedHash, passwordHash) => {
    if (!reset || submittedHash !== reset.tokenHash || reset.expiresAt <= Date.now()) return null;
    reset = null;
    savedPasswordHash = passwordHash;
    return { id: 7 };
  };

  const response = { json(body) { this.body = body; return this; } };
  try {
    await usersController.resetPassword({ body: { token, password: 'new-valid-password' } }, response);
    assert.equal(response.body.message, 'Password reset successfully. Please log in again.');
    assert.equal(await authService.verifyPassword('new-valid-password', savedPasswordHash), true);

    await assert.rejects(
      usersController.resetPassword({ body: { token, password: 'another-valid-password' } }, response),
      (error) => error.status === 400
    );

    const expiredToken = crypto.randomBytes(32).toString('hex');
    reset = {
      tokenHash: crypto.createHash('sha256').update(expiredToken).digest('hex'),
      expiresAt: Date.now() - 1000,
    };
    await assert.rejects(
      usersController.resetPassword({ body: { token: expiredToken, password: 'another-valid-password' } }, response),
      (error) => error.status === 400
    );

    reset = null;
    await assert.rejects(
      usersController.resetPassword({ body: { token: 'not-a-reset-token', password: 'another-valid-password' } }, response),
      (error) => error.status === 400
    );
  } finally {
    userModel.consumePasswordReset = originalConsume;
  }
});

test('new enquiries require an active and available listing; established discussions can continue', () => {
  const available = { is_active: true, availability_status: 'available' };
  assert.equal(rejectsNewBuyerEnquiry({ listing: available, senderIsSeller: false, existingMessageCount: 0 }), false);
  assert.equal(rejectsNewBuyerEnquiry({ listing: { ...available, is_active: false }, senderIsSeller: false, existingMessageCount: 0 }), true);
  assert.equal(rejectsNewBuyerEnquiry({ listing: { ...available, availability_status: 'sold' }, senderIsSeller: false, existingMessageCount: 0 }), true);
  assert.equal(rejectsNewBuyerEnquiry({ listing: { ...available, is_active: false }, senderIsSeller: false, existingMessageCount: 2 }), false);
  assert.equal(rejectsNewBuyerEnquiry({ listing: { ...available, is_active: false }, senderIsSeller: true, existingMessageCount: 0 }), false);
});

test('automatic replies redact old seller contacts after consent is withdrawn', () => {
  const oldReply = 'Email: seller@example.test\n📱 WhatsApp: +91 9876543210\n(This is an automatic reply.)';
  const privateReply = sanitizeAutomaticReply(oldReply, {
    isSellerMessage: true,
    shareEmail: false,
    shareWhatsapp: false,
  });
  assert.match(privateReply, /Email: \(not shared\)/);
  assert.doesNotMatch(privateReply, /seller@example\.test|9876543210/);
  assert.equal(sanitizeAutomaticReply(oldReply, { isSellerMessage: false, shareEmail: false, shareWhatsapp: false }), oldReply);
});

test('listing responses expose contact details only for individually consented fields', () => {
  const listing = {
    id: 1, title: 'Book', price: 50, condition: 3, category: 'Books', listing_type: 'sell',
    seller_email: 'seller@iiitsonepat.ac.in', seller_whatsapp: '9876543210',
    seller_share_email: false, seller_share_whatsapp: false,
  };
  const privateResult = toListingDict(listing, true);
  assert.equal(privateResult.seller_email, '');
  assert.equal(privateResult.seller_whatsapp, null);
  const optedInResult = toListingDict({ ...listing, seller_share_email: true }, true);
  assert.equal(optedInResult.seller_email, listing.seller_email);
  assert.equal(optedInResult.seller_whatsapp, null);
});

test('listing endpoint omits another seller’s private contact details from an authenticated response', async () => {
  const originalFindById = listingModel.findById;
  listingModel.findById = async () => ({
    id: 1, title: 'Book', price: 50, condition: 3, category: 'Books', listing_type: 'sell',
    seller_id: 9, seller_email: 'seller@iiitsonepat.ac.in', seller_whatsapp: '9876543210',
    seller_share_email: false, seller_share_whatsapp: false,
  });
  const response = { json(body) { this.body = body; return this; } };
  try {
    await listingsController.getListing({ params: { id: '1' }, user: { id: 7 } }, response);
    assert.equal(response.body.seller_email, '');
    assert.equal(response.body.seller_whatsapp, null);
    assert.equal(response.body.seller_id, 9);
  } finally {
    listingModel.findById = originalFindById;
  }
});

test('image decoding accepts JPEG, PNG, and WebP and rejects unsupported or malformed files', async () => {
  for (const format of ['jpeg', 'png', 'webp']) {
    const buffer = await sharp({ create: { width: 12, height: 10, channels: 3, background: '#00a896' } })[format]().toBuffer();
    const metadata = await inspectImageBuffer(buffer);
    assert.equal(metadata.format, format);
  }

  await assert.rejects(
    inspectImageBuffer(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20"/></svg>')),
    (error) => error instanceof HttpError
  );
  await assert.rejects(inspectImageBuffer(Buffer.from('not an image')));
  const oversizedDimensions = await sharp({ create: { width: 5001, height: 1, channels: 3, background: '#000' } }).png().toBuffer();
  await assert.rejects(inspectImageBuffer(oversizedDimensions), /Image dimensions are too large/);
  assert.equal(MAX_FILE_SIZE, 10 * 1024 * 1024);
  assert.equal(MAX_IMAGE_PIXELS, 20_000_000);
});

test('verification resend keeps the prior token when delivery fails and serializes concurrent sends', async () => {
  const originalConnect = pool.connect;
  const state = {
    user: { id: 1, email: 'student@iiitsonepat.ac.in', name: 'Student', email_verified: false, email_verification_token_hash: 'old' },
    locked: false,
    waiters: [],
  };
  const releaseLock = () => {
    state.locked = false;
    state.waiters.shift()?.();
  };
  pool.connect = async () => {
    let holdsLock = false;
    return {
      async query(sql, values = []) {
        if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') {
          if (sql !== 'BEGIN' && holdsLock) { holdsLock = false; releaseLock(); }
          return { rows: [] };
        }
        if (sql.includes('SELECT * FROM users WHERE id = $1 FOR UPDATE')) {
          while (state.locked) await new Promise(resolve => state.waiters.push(resolve));
          state.locked = true;
          holdsLock = true;
          return { rows: [{ ...state.user }] };
        }
        if (sql.includes('UPDATE users SET email_verification_token_hash')) {
          state.user.email_verification_token_hash = values[1];
          state.user.email_verification_expires_at = values[2];
          return { rows: [] };
        }
        throw new Error(`Unexpected query in resend test: ${sql}`);
      },
      release() { if (holdsLock) { holdsLock = false; releaseLock(); } },
    };
  };
  try {
    await assert.rejects(
      userModel.resendVerification(1, 'failed-hash', new Date(), async () => { throw new Error('smtp unavailable'); }),
      error => error.deliveryFailure === true
    );
    assert.equal(state.user.email_verification_token_hash, 'old');

    const delivered = [];
    await Promise.all([
      userModel.resendVerification(1, 'hash-a', new Date(), async () => { delivered.push('a'); await new Promise(resolve => setTimeout(resolve, 15)); }),
      userModel.resendVerification(1, 'hash-b', new Date(), async () => { delivered.push('b'); }),
    ]);
    assert.deepEqual(delivered, ['a', 'b']);
    assert.equal(state.user.email_verification_token_hash, 'hash-b');
  } finally {
    pool.connect = originalConnect;
  }
});

test('rate limits return 429, allow normal requests, then recover after the window', async () => {
  const limiter = createLimiter({ windowMs: 120, limit: 2, message: 'Slow down' });
  async function dispatch() {
    return new Promise((resolve, reject) => {
      const request = {
        ip: '192.0.2.17', method: 'GET', path: '/limited', originalUrl: '/limited',
        headers: {}, socket: { remoteAddress: '192.0.2.17' },
        app: { get: () => false },
      };
      const responseHeaders = new Map();
      const response = {
        statusCode: 200,
        getHeader: name => responseHeaders.get(name.toLowerCase()),
        setHeader: (name, value) => responseHeaders.set(name.toLowerCase(), value),
        append(name, value) {
          const current = this.getHeader(name);
          this.setHeader(name, current ? `${current}, ${value}` : value);
        },
        status(code) { this.statusCode = code; return this; },
        json(body) { resolve({ status: this.statusCode, body }); return this; },
      };
      Promise.resolve(limiter(request, response, (error) => {
        if (error) reject(error);
        else resolve({ status: response.statusCode, body: null });
      })).catch(reject);
    });
  }
  assert.equal((await dispatch()).status, 200);
  assert.equal((await dispatch()).status, 200);
  assert.deepEqual(await dispatch(), { status: 429, body: { detail: 'Slow down' } });
  await new Promise(resolve => setTimeout(resolve, 150));
  assert.equal((await dispatch()).status, 200);
});

function captureResponse() {
  return { json(body) { this.body = body; return this; } };
}

const registrationBody = {
  name: 'New Student', email: 'new.student@iiitsonepat.ac.in', password: 'a-valid-passphrase',
  department: 'B.Tech Information Technology', school: 'IIIT Sonepat', semester: 3, enrollment_no: '24IT001',
};

test('registration returns the same message for new and already-registered accounts', async () => {
  const emailService = require('../src/services/email.service');
  const originals = {
    findByEmail: userModel.findByEmail,
    findByEnrollmentNo: userModel.findByEnrollmentNo,
    create: userModel.create,
    send: emailService.sendVerificationEmail,
  };
  let created = null;
  userModel.findByEmail = async () => null;
  userModel.findByEnrollmentNo = async () => null;
  userModel.create = async (fields) => { created = fields; return { id: 42 }; };
  emailService.sendVerificationEmail = async () => {};
  try {
    const fresh = captureResponse();
    await usersController.register({ body: registrationBody }, fresh);

    userModel.findByEmail = async () => ({ id: 1, email: registrationBody.email });
    const existing = captureResponse();
    await usersController.register({ body: registrationBody }, existing);

    assert.equal(fresh.body.message, existing.body.message);

    // Expiry is sent as a UTC ISO string so a non-UTC server cannot shift it.
    assert.equal(typeof created.emailVerificationExpiresAt, 'string');
    assert.match(created.emailVerificationExpiresAt, /Z$/);
    const hoursAhead = (Date.parse(created.emailVerificationExpiresAt) - Date.now()) / 3_600_000;
    assert.ok(hoursAhead > 23.9 && hoursAhead <= 24, `expected ~24h, got ${hoursAhead}`);
  } finally {
    userModel.findByEmail = originals.findByEmail;
    userModel.findByEnrollmentNo = originals.findByEnrollmentNo;
    userModel.create = originals.create;
    emailService.sendVerificationEmail = originals.send;
  }
});

test('login rejects wrong and unknown credentials alike and explains an unverified account', async () => {
  const originalFind = userModel.findByEmail;
  const passwordHash = await authService.hashPassword('correct-password');
  let account = null;
  userModel.findByEmail = async () => account;
  try {
    await assert.rejects(
      usersController.login({ body: { email: 'nobody@iiitsonepat.ac.in', password: 'whatever-password' } }, captureResponse()),
      (error) => error.status === 401 && error.detail === 'Invalid email or password'
    );

    account = { id: 5, name: 'Student', email: 'student@iiitsonepat.ac.in', password: passwordHash, email_verified: false, token_version: 0 };
    await assert.rejects(
      usersController.login({ body: { email: account.email, password: 'wrong-password' } }, captureResponse()),
      (error) => error.status === 401 && error.detail === 'Invalid email or password'
    );
    await assert.rejects(
      usersController.login({ body: { email: account.email, password: 'correct-password' } }, captureResponse()),
      (error) => error.status === 403 && /Verify your email/.test(error.detail)
    );

    account = { ...account, email_verified: true };
    const response = captureResponse();
    await usersController.login({ body: { email: account.email, password: 'correct-password' } }, response);
    assert.equal(response.body.user.id, 5);
    assert.equal(typeof response.body.access_token, 'string');
  } finally {
    userModel.findByEmail = originalFind;
  }
});

test('email HTML escapes user-supplied names', () => {
  const { escapeHtml } = require('../src/services/email.service');
  assert.equal(escapeHtml('<a href="x">Eve</a> & \'co\''), '&lt;a href=&quot;x&quot;&gt;Eve&lt;/a&gt; &amp; &#39;co&#39;');
});

test('startup schema check reports pending migrations and rejects edited ones', async () => {
  const { findPendingMigrations, readMigrations } = require('../scripts/migrate');
  const migrations = readMigrations();
  const fakeDb = (present, history) => ({
    async query(sql) {
      if (sql.includes('to_regclass')) return { rows: [{ present }] };
      return { rows: history };
    },
  });

  assert.deepEqual(
    await findPendingMigrations(fakeDb(false, [])),
    ['0000_legacy_baseline', ...migrations.map((m) => m.name)]
  );
  const fullHistory = [
    { version: '0000_legacy_baseline', checksum: 'initDb-v1' },
    ...migrations.map((m) => ({ version: m.name, checksum: m.checksum })),
  ];
  assert.deepEqual(await findPendingMigrations(fakeDb(true, fullHistory)), []);
  assert.deepEqual(await findPendingMigrations(fakeDb(true, fullHistory.slice(0, 1))), migrations.map((m) => m.name));
  await assert.rejects(
    findPendingMigrations(fakeDb(true, [fullHistory[0], { version: migrations[0].name, checksum: 'edited' }])),
    /differs from the file on disk/
  );
});

test('TRUST_PROXY_HOPS configures a hop count and rejects invalid values', () => {
  const configPath = require.resolve('../src/config/env');
  const previous = process.env.TRUST_PROXY_HOPS;
  const load = (value) => {
    process.env.TRUST_PROXY_HOPS = value;
    delete require.cache[configPath];
    return require(configPath);
  };
  try {
    assert.equal(load('1').trustProxy, 1);
    assert.equal(load('').trustProxy, false);
    assert.throws(() => load('yes'), /TRUST_PROXY_HOPS/);
    assert.throws(() => load('-1'), /TRUST_PROXY_HOPS/);
  } finally {
    if (previous === undefined) delete process.env.TRUST_PROXY_HOPS;
    else process.env.TRUST_PROXY_HOPS = previous;
    delete require.cache[configPath];
    require(configPath);
  }
});

test('recommendations never include the user\'s own listings', async () => {
  const recommender = require('../src/services/recommender.service');
  const originalQuery = pool.query;
  const originalFindById = userModel.findById;
  const queries = [];
  userModel.findById = async () => ({ id: 7, department: 'B.Tech Information Technology', semester: 3 });
  pool.query = async (sql) => {
    queries.push(sql);
    return { rows: [] };
  };
  try {
    assert.deepEqual(await recommender.getRecommendations(7), []);
    assert.ok(queries.length > 0);
    for (const sql of queries) assert.match(sql, /seller_id != \$1/);
  } finally {
    pool.query = originalQuery;
    userModel.findById = originalFindById;
  }
});
