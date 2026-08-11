// ============================================================
// Firebase Cloud Messaging (FCM) - real push notifications to
// a donor's browser/device, no phone verification needed.
//
// If FIREBASE_SERVICE_ACCOUNT isn't set in .env, this silently
// no-ops (logs to console) so the app still runs without Firebase.
// ============================================================

require('dotenv').config();

let admin = null;
let isConfigured = false;

try {
  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    admin = require('firebase-admin');
    const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
    if (!admin.apps.length) {
      admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
    }
    isConfigured = true;
  } else {
    console.warn('[fcm] FIREBASE_SERVICE_ACCOUNT not set — push notifications will be logged only, not sent.');
  }
} catch (err) {
  console.error('[fcm] Failed to initialize Firebase Admin:', err.message);
}

/**
 * Sends a push notification to one donor's registered browser/device.
 * `donor` must have a non-null fcm_token for anything to actually send.
 */
async function sendPush(donor, { title, body, data = {} }) {
  if (!donor?.fcm_token) {
    console.log(`[Push - no fcm_token] ${donor?.name || 'donor'}: ${title} - ${body}`);
    return { skipped: true };
  }
  if (!isConfigured) {
    console.log(`[Push - not sent, Firebase not configured] to ${donor.name}: ${title} - ${body}`);
    return { simulated: true };
  }

  try {
    const response = await admin.messaging().send({
      token: donor.fcm_token,
      notification: { title, body },
      data: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)])), // FCM data payload must be string values
      webpush: {
        fcmOptions: { link: data.link || process.env.APP_BASE_URL || 'http://localhost:5173' },
        notification: { icon: '/urgentalert-icon.png' },
      },
    });
    console.log(`[fcm] Push sent to ${donor.name}: ${response}`);
    return { messageId: response };
  } catch (err) {
    console.error(`[fcm] Push FAILED for ${donor.name} (token: ${donor.fcm_token?.slice(0, 20)}...):`, err.code || err.message);
    return { error: err.message };
  }
}

module.exports = { sendPush, isConfigured };
