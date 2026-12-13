require('dotenv').config();

const nodeEnv = process.env.NODE_ENV || 'development';
const jwtAlgorithms = new Set(['HS256', 'HS384', 'HS512']);
const jwtAlgorithm = process.env.ALGORITHM || 'HS256';
const configuredExpiry = process.env.ACCESS_TOKEN_EXPIRE_MINUTES;
const defaultExpiry = nodeEnv === 'production' ? 60 : 10080;
const accessTokenExpireMinutes = configuredExpiry === undefined || configuredExpiry === ''
  ? defaultExpiry
  : Number(configuredExpiry);
const suppliedSecret = process.env.SECRET_KEY || '';
const developmentSecret = 'campusnest-secret-key';
const minimumSecretBytes = { HS256: 32, HS384: 48, HS512: 64 }[jwtAlgorithm];

if (!jwtAlgorithms.has(jwtAlgorithm)) {
  throw new Error('ALGORITHM must be one of HS256, HS384, or HS512.');
}
if (!Number.isInteger(accessTokenExpireMinutes) || accessTokenExpireMinutes < 5 || accessTokenExpireMinutes > 10080) {
  throw new Error('ACCESS_TOKEN_EXPIRE_MINUTES must be an integer between 5 and 10080.');
}
if (nodeEnv === 'production' && (!suppliedSecret || suppliedSecret === developmentSecret || Buffer.byteLength(suppliedSecret) < minimumSecretBytes)) {
  throw new Error(`Production requires a non-default SECRET_KEY of at least ${minimumSecretBytes} bytes for ${jwtAlgorithm}.`);
}
if (suppliedSecret === developmentSecret && !['development', 'test'].includes(nodeEnv)) {
  throw new Error('The development SECRET_KEY is permitted only in development and test environments.');
}
if (!suppliedSecret && !['development', 'test'].includes(nodeEnv)) {
  throw new Error('SECRET_KEY must be configured outside development and test environments.');
}

// Express "trust proxy". Hosting platforms such as Render put a proxy in front of the API,
// so without this every visitor shares the proxy's IP and one rate-limit bucket.
// TRUSTED_PROXY_CIDRS (known proxy ranges) takes precedence over TRUST_PROXY_HOPS (a count).
// In production the hop count defaults to 1; elsewhere forwarded headers are ignored.
const trustedProxyCidrs = (process.env.TRUSTED_PROXY_CIDRS || '').split(',').map((value) => value.trim()).filter(Boolean);
const configuredHops = process.env.TRUST_PROXY_HOPS;
const trustProxyHops = configuredHops === undefined || configuredHops === ''
  ? (nodeEnv === 'production' ? 1 : 0)
  : Number(configuredHops);
if (!Number.isInteger(trustProxyHops) || trustProxyHops < 0 || trustProxyHops > 10) {
  throw new Error('TRUST_PROXY_HOPS must be an integer between 0 and 10.');
}

const env = {
  port: parseInt(process.env.PORT || '8000', 10),
  // Comma-separated, so the deployed frontend and local development can both be allowed.
  clientUrls: (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((url) => url.trim().replace(/\/+$/, ''))
    .filter(Boolean),

  databaseUrl: process.env.DATABASE_URL || '',
  appUrl: (process.env.APP_URL || process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim().replace(/\/+$/, ''),
  // The mixed-case names are accepted too, as some deployments were configured with them.
  smtpHost: process.env.SMTP_HOST || process.env.SMTP_Host || '',
  smtpPort: parseInt(process.env.SMTP_PORT || process.env.SMTP_Port || '587', 10),
  smtpUser: process.env.SMTP_USER || process.env.SMTP_User || '',
  smtpPassword: process.env.SMTP_PASSWORD || process.env.SMTP_Password || '',
  // Email over HTTPS, for hosts that block SMTP. Takes precedence over SMTP when set.
  brevoApiKey: process.env.BREVO_API_KEY || '',
  emailFrom: process.env.EMAIL_FROM || process.env.SMTP_FROM || process.env.SMTP_USER || process.env.SMTP_User || '',

  nodeEnv,
  jwtSecret: suppliedSecret || developmentSecret,
  jwtAlgorithm,
  accessTokenExpireMinutes,
  trustProxy: trustedProxyCidrs.length ? trustedProxyCidrs : (trustProxyHops || false),

  cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
  cloudinaryApiKey: process.env.CLOUDINARY_API_KEY || '',
  cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET || '',
};

if (!suppliedSecret) console.warn('[config] SECRET_KEY is not set - using the development-only default. Set it in .env.');

if (!env.databaseUrl) {
  console.warn('[config] DATABASE_URL is not set - database connections will fail.');
}

module.exports = env;
