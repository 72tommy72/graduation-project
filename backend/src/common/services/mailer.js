import nodemailer from 'nodemailer';
import { config } from '../../config/env.js';
import { logger } from '../../config/logger.js';

let transporter = null;
const outbox = [];
const OUTBOX_LIMIT = 50;

/**
 * One transporter per process (v1 created a new SMTP connection for every email).
 * `json` transport is used in tests and in development without SMTP credentials: messages are
 * not sent, they are kept in an in-memory outbox and logged.
 */
const getTransporter = () => {
  if (transporter) return transporter;
  if (config.mail.transport === 'smtp') {
    transporter = nodemailer.createTransport({
      host: config.mail.host,
      port: config.mail.port,
      secure: config.mail.secure,
      auth: { user: config.mail.user, pass: config.mail.pass },
    });
  } else {
    transporter = nodemailer.createTransport({ jsonTransport: true });
  }
  return transporter;
};

/**
 * Sends one email. Returns true when the provider accepted it. Throws on transport errors so
 * callers decide whether a failed email should fail the request.
 */
export const sendEmail = async ({ to, subject, html, text }) => {
  const info = await getTransporter().sendMail({
    from: `"${config.appName}" <${config.mail.from}>`,
    to,
    subject,
    html,
    text,
  });

  if (config.mail.transport === 'json') {
    outbox.push({ to, subject, html, text, sentAt: new Date() });
    if (outbox.length > OUTBOX_LIMIT) outbox.shift();
    // In development the text body (with links/codes) is logged so the flow can be tested
    // without an SMTP account. The json transport is never allowed in production.
    if (config.isDevelopment) logger.info({ to, subject, text }, 'Email captured (not sent)');
    else logger.debug({ to, subject }, 'Email captured by json transport (not sent)');
    return true;
  }
  return Array.isArray(info.accepted) && info.accepted.length > 0;
};

/**
 * Fire-and-forget for notification emails (e.g. "your password was changed") whose failure
 * must not fail the user's request.
 */
export const sendEmailInBackground = (message) => {
  sendEmail(message).catch((err) => logger.error({ err, to: message.to }, 'Notification email failed'));
};

/** Test/dev helpers for the json transport. */
export const getOutbox = () => [...outbox];
export const clearOutbox = () => {
  outbox.length = 0;
};
