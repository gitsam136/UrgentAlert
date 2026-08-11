// ============================================================
// Email notifications via Gmail SMTP (nodemailer). Free, no
// per-recipient verification needed (unlike Twilio trial SMS).
// If GMAIL_USER / GMAIL_APP_PASSWORD aren't set, this silently
// no-ops (logs only) so the app still runs without it.
// ============================================================

require('dotenv').config();
const nodemailer = require('nodemailer');

const { GMAIL_USER, GMAIL_APP_PASSWORD } = process.env;
const isConfigured = Boolean(GMAIL_USER && GMAIL_APP_PASSWORD);

let transporter = null;
if (isConfigured) {
  transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD },
  });
} else {
  console.warn('[email] GMAIL_USER / GMAIL_APP_PASSWORD not set - emails will be logged only, not sent.');
}

async function sendEmail(to, subject, html) {
  if (!to) return { skipped: true };

  if (!isConfigured) {
    console.log(`[Email - not sent, not configured] to ${to}: ${subject}`);
    return { skipped: true };
  }

  try {
    const info = await transporter.sendMail({
      from: `"UrgentAlert" <${GMAIL_USER}>`,
      to,
      subject,
      html,
    });
    console.log(`[email] Sent to ${to}: ${info.messageId}`);
    return { messageId: info.messageId };
  } catch (err) {
    console.error(`[email] Failed to send to ${to}:`, err.message);
    return { error: err.message };
  }
}

module.exports = { sendEmail, isConfigured };