const nodemailer = require('nodemailer');
const env = require('../config/env');

// Registration waits for the verification email, so a send must fail quickly rather than
// hold the request open (nodemailer's own connection timeout is two minutes).
const SEND_TIMEOUT_MS = 15000;

// Names are user-supplied, so they are escaped before being placed in the HTML body.
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

// Brevo's HTTPS API is preferred when configured: hosts such as Render's free plan block
// outbound SMTP ports, and an SMTP connection there hangs instead of failing.
function transportName() {
  if (env.brevoApiKey) return 'brevo';
  if (env.smtpHost && env.smtpUser && env.smtpPassword) return 'smtp';
  return null;
}

function describeTransport() {
  const name = transportName();
  if (name === 'brevo') return 'Brevo API';
  if (name === 'smtp') return `SMTP (${env.smtpHost}:${env.smtpPort})`;
  return 'not configured';
}

// Accepts "Name <address>" or a bare address.
function parseSender(from) {
  const match = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(from);
  if (match) return { name: match[1].trim() || 'CampusNest', email: match[2].trim() };
  return { name: 'CampusNest', email: from.trim() };
}

async function sendWithBrevo({ to, subject, text, html }) {
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': env.brevoApiKey, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: parseSender(env.emailFrom),
      to: [{ email: to }],
      subject,
      textContent: text,
      htmlContent: html,
    }),
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
  });
  if (!res.ok) {
    // Brevo explains configuration problems here, such as an unverified sender or a bad key.
    const detail = await res.text().catch(() => '');
    console.error(`[email] Brevo responded ${res.status}: ${detail.slice(0, 300)}`);
    const error = new Error(`Brevo rejected the email (HTTP ${res.status})`);
    error.code = `BREVO_HTTP_${res.status}`;
    throw error;
  }
}

let transporter;
function getTransporter() {
  transporter ||= nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpPort === 465,
    auth: { user: env.smtpUser, pass: env.smtpPassword },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: SEND_TIMEOUT_MS,
  });
  return transporter;
}

// Without email settings, local development prints the link to the console instead of
// emailing it. Production requires a transport: a missing configuration is a delivery failure.
async function send({ to, subject, text, html, link }) {
  const transport = transportName();
  if (!transport || !env.emailFrom) {
    if (env.nodeEnv === 'production') throw new Error('Email configuration is incomplete');
    console.log(`[email] Email is not configured. "${subject}" for ${to}: ${link}`);
    return;
  }
  if (transport === 'brevo') {
    await sendWithBrevo({ to, subject, text, html });
    return;
  }
  await getTransporter().sendMail({ from: env.emailFrom, to, subject, text, html });
}

async function sendVerificationEmail(email, name, token) {
  const link = `${env.appUrl}/verify-email?token=${encodeURIComponent(token)}`;
  await send({
    to: email,
    subject: 'Verify your CampusNest email',
    link,
    text: `Hi ${name},\n\nVerify your CampusNest account by opening this link:\n${link}\n\nThis link expires in 24 hours.`,
    html: `<p>Hi ${escapeHtml(name)},</p><p>Verify your CampusNest account by clicking the link below:</p><p><a href="${escapeHtml(link)}">Verify my email</a></p><p>This link expires in 24 hours.</p>`,
  });
}

async function sendPasswordResetEmail(email, name, token) {
  const link = `${env.appUrl}/reset-password?token=${encodeURIComponent(token)}`;
  await send({
    to: email,
    subject: 'Reset your CampusNest password',
    link,
    text: `Hi ${name},\n\nReset your CampusNest password by opening this link:\n${link}\n\nThis link expires in 30 minutes. If you did not request this, you can ignore this email.`,
    html: `<p>Hi ${escapeHtml(name)},</p><p>Reset your CampusNest password by clicking the link below:</p><p><a href="${escapeHtml(link)}">Reset my password</a></p><p>This link expires in 30 minutes. If you did not request this, you can ignore this email.</p>`,
  });
}

module.exports = { sendVerificationEmail, sendPasswordResetEmail, escapeHtml, describeTransport, parseSender };
