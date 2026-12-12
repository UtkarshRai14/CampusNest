const nodemailer = require('nodemailer');
const env = require('../config/env');

// Names are user-supplied, so they are escaped before being placed in the HTML body.
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function smtpConfigured() {
  return Boolean(env.smtpHost && env.smtpUser && env.smtpPassword && env.smtpFrom);
}

let transporter;
function getTransporter() {
  transporter ||= nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpPort === 465,
    auth: { user: env.smtpUser, pass: env.smtpPassword },
  });
  return transporter;
}

// Without SMTP settings, local development prints the link to the console instead of
// emailing it. Production requires SMTP: a missing configuration is a delivery failure.
async function send({ to, subject, text, html, link }) {
  if (!smtpConfigured()) {
    if (env.nodeEnv === 'production') throw new Error('SMTP email configuration is incomplete');
    console.log(`[email] SMTP is not configured. "${subject}" for ${to}: ${link}`);
    return;
  }
  await getTransporter().sendMail({ from: env.smtpFrom, to, subject, text, html });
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

module.exports = { sendVerificationEmail, sendPasswordResetEmail, escapeHtml };
