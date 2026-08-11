// ============================================================
// Real SMS delivery via MSG91 (India-focused, no per-number
// verification like Twilio trial accounts) + WhatsApp via Twilio.
// If neither is configured, this silently no-ops (logs only) —
// so the app still runs fine in "in-app notification only" mode.
// ============================================================

require('dotenv').config();
const msg91 = require('./msg91');
const { sendEmail } = require('./email');

const {
  TWILIO_ACCOUNT_SID,
  TWILIO_AUTH_TOKEN,
  TWILIO_SMS_FROM,          // e.g. +14155238886 (a Twilio phone number) - fallback SMS if MSG91 not configured
  TWILIO_WHATSAPP_FROM,     // e.g. whatsapp:+14155238886 (sandbox or approved sender)
  APP_BASE_URL,             // e.g. http://localhost:5173 - used to build links inside messages
} = process.env;

const isTwilioConfigured = Boolean(TWILIO_ACCOUNT_SID && TWILIO_AUTH_TOKEN);

let client = null;
if (isTwilioConfigured) {
  const twilio = require('twilio');
  client = twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);
} else {
  console.warn('[notify] Twilio env vars not set - WhatsApp will be logged only, not sent.');
}

function toE164(phone) {
  // Assumes Indian 10-digit numbers if no country code is present.
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length === 10) return `+91${digits}`;
  if (digits.startsWith('91') && digits.length === 12) return `+${digits}`;
  return phone.startsWith('+') ? phone : `+${digits}`;
}

/** SMS goes through MSG91 first (India-friendly, no verification hassle); falls back to Twilio if MSG91 isn't configured. */
async function sendSms(toPhone, body) {
  if (msg91.isConfigured) {
    return msg91.sendSms(toPhone, body);
  }

  const to = toE164(toPhone);
  if (!isTwilioConfigured || !TWILIO_SMS_FROM) {
    console.log(`[SMS - not sent, no SMS provider configured] to ${to}: ${body}`);
    return { skipped: true };
  }
  try {
    const msg = await client.messages.create({ from: TWILIO_SMS_FROM, to, body });
    return { sid: msg.sid };
  } catch (err) {
    console.error(`[SMS] Failed to send to ${to}:`, err.message);
    return { error: err.message };
  }
}

async function sendWhatsapp(toPhone, body) {
  const to = `whatsapp:${toE164(toPhone)}`;
  if (!isTwilioConfigured || !TWILIO_WHATSAPP_FROM) {
    console.log(`[WhatsApp - not sent, Twilio not configured] to ${to}: ${body}`);
    return { skipped: true };
  }
  try {
    const msg = await client.messages.create({ from: TWILIO_WHATSAPP_FROM, to, body });
    return { sid: msg.sid };
  } catch (err) {
    console.error(`[WhatsApp] Failed to send to ${to}:`, err.message);
    return { error: err.message };
  }
}

/** Notify a donor of a new emergency, respecting their SMS/WhatsApp preferences. Email is sent whenever they've given one. */
async function notifyDonorEmergency(donor, request, distanceKm) {
  const distanceLabel = distanceKm < 1 ? `${Math.round(distanceKm * 1000)}m` : `${distanceKm.toFixed(1)}km`;
  const link = `${APP_BASE_URL || 'http://localhost:5173'}/donor?id=${donor.id}`;
  const body =
    `🚨 URGENT: ${request.blood_group} blood needed for ${request.patient_name} at ${request.hospital_name}. ` +
    `${request.units_needed} unit(s). You're ${distanceLabel} away. Open UrgentAlert to Accept/Decline: ${link}`;

  const jobs = [];
  if (donor.notify_sms) jobs.push(sendSms(donor.phone, body));
  if (donor.notify_whatsapp) jobs.push(sendWhatsapp(donor.phone, body));
  if (donor.email) {
    const html = `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto">
        <h2 style="color:#E63946;margin-bottom:4px">🚨 Urgent Blood Request</h2>
        <p style="color:#6B7280;margin-top:0">Someone nearby needs your help.</p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0">
          <tr><td style="padding:6px 0;color:#6B7280">Patient</td><td style="padding:6px 0;font-weight:600">${request.patient_name}</td></tr>
          <tr><td style="padding:6px 0;color:#6B7280">Blood Group</td><td style="padding:6px 0;font-weight:600">${request.blood_group}</td></tr>
          <tr><td style="padding:6px 0;color:#6B7280">Units Needed</td><td style="padding:6px 0;font-weight:600">${request.units_needed}</td></tr>
          <tr><td style="padding:6px 0;color:#6B7280">Hospital</td><td style="padding:6px 0;font-weight:600">${request.hospital_name}</td></tr>
          <tr><td style="padding:6px 0;color:#6B7280">Distance</td><td style="padding:6px 0;font-weight:600">${distanceLabel} away</td></tr>
        </table>
        <a href="${link}" style="display:inline-block;background:#E63946;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">
          Open UrgentAlert to Accept or Decline
        </a>
      </div>`;
    jobs.push(sendEmail(donor.email, `🚨 ${request.blood_group} blood needed at ${request.hospital_name}`, html));
  }
  await Promise.allSettled(jobs);
}

/** Notify the requester once a donor accepts */
async function notifyRequesterDonorAccepted(request, donor, etaMinutes) {
  const body =
    `Good news! ${donor.name} (${donor.blood_group}) accepted your blood request for ${request.patient_name}. ` +
    `Phone: ${donor.phone}. ETA: ~${etaMinutes} min.`;
  await sendSms(request.contact_phone, body);
}

/** Notify the requester when the search falls back to blood banks */
async function notifyRequesterBloodBankFallback(request, topBank) {
  if (!topBank) return;
  const body =
    `No nearby donors found for ${request.patient_name}'s ${request.blood_group} request. ` +
    `Nearest option: ${topBank.name} (${topBank.distance_km}km) - ${topBank.units_available} units available. Call: ${topBank.phone || 'see app'}`;
  await sendSms(request.contact_phone, body);
}

/** Notify the requester once the donor has reached the hospital and donated */
async function notifyRequesterCompleted(request) {
  const body = `✅ Emergency completed for ${request.patient_name}. Blood has been donated at ${request.hospital_name}. Thank you for using UrgentAlert.`;
  await sendSms(request.contact_phone, body);
}

module.exports = {
  isConfigured: isTwilioConfigured,
  isSmsConfigured: msg91.isConfigured || isTwilioConfigured,
  sendSms,
  sendWhatsapp,
  notifyDonorEmergency,
  notifyRequesterDonorAccepted,
  notifyRequesterBloodBankFallback,
  notifyRequesterCompleted,
};