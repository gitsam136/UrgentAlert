// ============================================================
// MSG91 SMS - Indian SMS gateway, no per-number verification
// (unlike Twilio trial accounts). Requires an MSG91 account +
// authkey, and (for production) a DLT-registered sender ID +
// template. If MSG91_AUTH_KEY isn't set, this silently no-ops
// (logs only) so the app still runs without it.
// ============================================================

require('dotenv').config();

const { MSG91_AUTH_KEY, MSG91_SENDER_ID } = process.env;
const isConfigured = Boolean(MSG91_AUTH_KEY && MSG91_SENDER_ID);

if (!isConfigured) {
  console.warn('[msg91] MSG91_AUTH_KEY / MSG91_SENDER_ID not set - SMS will be logged only, not sent.');
}

function toIndianDigits(phone) {
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  return digits;
}

async function sendSms(toPhone, body) {
  const mobile = toIndianDigits(toPhone);

  if (!isConfigured) {
    console.log(`[SMS - not sent, MSG91 not configured] to ${mobile}: ${body}`);
    return { skipped: true };
  }

  const params = new URLSearchParams({
    authkey: MSG91_AUTH_KEY,
    mobiles: mobile,
    message: body,
    sender: MSG91_SENDER_ID,
    route: '4',
    country: '91',
  });

  try {
    const res = await fetch(`https://api.msg91.com/api/sendhttp.php?${params.toString()}`);
    const text = await res.text();
    if (/^\d+$/.test(text.trim())) {
      return { requestId: text.trim() };
    }
    console.error(`[msg91] SMS failed for ${mobile}: ${text}`);
    return { error: text };
  } catch (err) {
    console.error(`[msg91] SMS request failed for ${mobile}:`, err.message);
    return { error: err.message };
  }
}

module.exports = { sendSms, isConfigured };