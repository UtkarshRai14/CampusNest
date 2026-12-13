process.env.NODE_ENV = 'test';
process.env.SECRET_KEY = 'campusnest-test-secret-at-least-32-bytes-long';

const test = require('node:test');
const assert = require('node:assert/strict');
const authService = require('../src/services/auth.service');
const userModel = require('../src/models/user.model');
const usersController = require('../src/controllers/users.controller');
const { buildAutoReply } = require('../src/controllers/messages.controller');
const { escapeHtml, parseSender, sendVerificationEmail } = require('../src/services/email.service');

function fakeResponse() {
  return { json(body) { this.body = body; return this; } };
}

function stub(object, replacements) {
  const originals = {};
  for (const [name, value] of Object.entries(replacements)) {
    originals[name] = object[name];
    object[name] = value;
  }
  return () => Object.assign(object, originals);
}

const registration = {
  name: 'Student', email: 'Student@IIITSonepat.ac.in', password: 'valid-password-1',
  department: 'B.Tech Information Technology', school: 'IIIT Sonepat', semester: 3, enrollment_no: '21IT001',
};

test('registration stores the verification expiry as a UTC timestamp string', async () => {
  let created;
  const restore = stub(userModel, {
    findByEmail: async () => null,
    findByEnrollmentNo: async () => null,
    create: async (fields) => { created = fields; return { id: 1 }; },
  });
  const originalLog = console.log;
  console.log = () => {};
  try {
    const response = fakeResponse();
    await usersController.register({ body: registration }, response);
    assert.equal(created.email, 'student@iiitsonepat.ac.in');
    assert.equal(typeof created.emailVerificationExpiresAt, 'string');
    assert.match(created.emailVerificationExpiresAt, /Z$/);
    const hoursAhead = (Date.parse(created.emailVerificationExpiresAt) - Date.now()) / 3600000;
    assert.ok(hoursAhead > 23.9 && hoursAhead <= 24);
  } finally {
    console.log = originalLog;
    restore();
  }
});

test('registration gives the same answer for new and already-registered details', async () => {
  const restore = stub(userModel, {
    findByEmail: async () => ({ id: 1 }),
    findByEnrollmentNo: async () => null,
  });
  const originalLog = console.log;
  console.log = () => {};
  try {
    const existing = fakeResponse();
    await usersController.register({ body: registration }, existing);
    userModel.findByEmail = async () => null;
    userModel.create = async () => ({ id: 2 });
    const fresh = fakeResponse();
    await usersController.register({ body: registration }, fresh);
    assert.equal(existing.body.message, fresh.body.message);
  } finally {
    console.log = originalLog;
    restore();
  }
});

test('login explains an unverified email only after the password is correct', async () => {
  const hash = await authService.hashPassword('right-password');
  const restore = stub(userModel, {
    findByEmail: async () => ({ id: 3, password: hash, email_verified: false, token_version: 0 }),
  });
  try {
    await assert.rejects(
      usersController.login({ body: { email: 'a@iiitsonepat.ac.in', password: 'wrong-password' } }, fakeResponse()),
      (error) => error.status === 401
    );
    await assert.rejects(
      usersController.login({ body: { email: 'a@iiitsonepat.ac.in', password: 'right-password' } }, fakeResponse()),
      (error) => error.status === 403 && /Verify your email/.test(error.detail)
    );
    userModel.findByEmail = async () => null;
    await assert.rejects(
      usersController.login({ body: { email: 'nobody@iiitsonepat.ac.in', password: 'right-password' } }, fakeResponse()),
      (error) => error.status === 401
    );
  } finally {
    restore();
  }
});

test('a verified user receives a token on login', async () => {
  const hash = await authService.hashPassword('right-password');
  const restore = stub(userModel, {
    findByEmail: async () => ({ id: 4, name: 'Seller', password: hash, email_verified: true, token_version: 2 }),
  });
  try {
    const response = fakeResponse();
    await usersController.login({ body: { email: 'a@iiitsonepat.ac.in', password: 'right-password' } }, response);
    assert.equal(authService.decodeToken(response.body.access_token).ver, 2);
    assert.equal(response.body.user.id, 4);
    assert.equal('password' in response.body.user, false);
  } finally {
    restore();
  }
});

test('the automatic first reply lists only contact details the seller shares', () => {
  const buyer = { name: 'Buyer' };
  const listing = { title: 'Calculator' };
  const seller = { email: 'seller@iiitsonepat.ac.in', whatsapp: '9876543210' };
  const privateReply = buildAutoReply(buyer, { ...seller, share_email: false, share_whatsapp: false }, listing);
  assert.doesNotMatch(privateReply, /seller@|9876543210|Email|WhatsApp/);
  assert.match(privateReply, /\(This is an automatic reply\.\)/);
  const whatsappOnly = buildAutoReply(buyer, { ...seller, share_email: false, share_whatsapp: true }, listing);
  assert.match(whatsappOnly, /WhatsApp: \+91 9876543210/);
  assert.doesNotMatch(whatsappOnly, /seller@/);
});

test('names are escaped before being placed in email HTML', () => {
  assert.equal(escapeHtml('<b>"Tom" & Jerry\'s</b>'), '&lt;b&gt;&quot;Tom&quot; &amp; Jerry&#39;s&lt;/b&gt;');
});

test('the sender accepts "Name <address>" or a bare address', () => {
  assert.deepEqual(parseSender('CampusNest <noreply@example.com>'), { name: 'CampusNest', email: 'noreply@example.com' });
  assert.deepEqual(parseSender('"Campus Nest" <a@example.com>'), { name: 'Campus Nest', email: 'a@example.com' });
  assert.deepEqual(parseSender('a@example.com'), { name: 'CampusNest', email: 'a@example.com' });
});

test('with a Brevo key, email is sent over the Brevo HTTPS API and failures are reported', async (t) => {
  const env = require('../src/config/env');
  const saved = { brevoApiKey: env.brevoApiKey, emailFrom: env.emailFrom };
  t.after(() => Object.assign(env, saved));
  Object.assign(env, { brevoApiKey: 'test-key', emailFrom: 'CampusNest <noreply@example.com>' });

  const calls = [];
  t.mock.method(global, 'fetch', async (url, options) => {
    calls.push({ url, options });
    return { ok: true, status: 201, text: async () => '{}' };
  });
  await sendVerificationEmail('student@iiitsonepat.ac.in', 'Student', 'a'.repeat(64));

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.brevo.com/v3/smtp/email');
  assert.equal(calls[0].options.headers['api-key'], 'test-key');
  assert.ok(calls[0].options.signal, 'the request has a timeout');
  const body = JSON.parse(calls[0].options.body);
  assert.deepEqual(body.sender, { name: 'CampusNest', email: 'noreply@example.com' });
  assert.deepEqual(body.to, [{ email: 'student@iiitsonepat.ac.in' }]);
  assert.match(body.htmlContent, /verify-email\?token=a{64}/);

  t.mock.method(console, 'error', () => {});
  global.fetch.mock.mockImplementation(async () => ({ ok: false, status: 401, text: async () => '{"code":"unauthorized"}' }));
  await assert.rejects(sendVerificationEmail('student@iiitsonepat.ac.in', 'Student', 'a'.repeat(64)), { code: 'BREVO_HTTP_401' });
});

test('production trusts one proxy hop by default and the setting can be overridden', () => {
  const configPath = require.resolve('../src/config/env');
  const saved = { ...process.env };
  const load = (overrides) => {
    Object.assign(process.env, overrides);
    delete require.cache[configPath];
    return require(configPath);
  };
  try {
    const productionSecret = 'x'.repeat(40);
    assert.equal(load({ NODE_ENV: 'production', SECRET_KEY: productionSecret, TRUST_PROXY_HOPS: '' }).trustProxy, 1);
    assert.equal(load({ NODE_ENV: 'production', SECRET_KEY: productionSecret, TRUST_PROXY_HOPS: '0' }).trustProxy, false);
    assert.equal(load({ NODE_ENV: 'development', SECRET_KEY: productionSecret, TRUST_PROXY_HOPS: '' }).trustProxy, false);
    assert.throws(() => load({ NODE_ENV: 'development', TRUST_PROXY_HOPS: 'abc' }), /TRUST_PROXY_HOPS/);
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
    Object.assign(process.env, saved);
    delete require.cache[configPath];
    require(configPath);
  }
});
