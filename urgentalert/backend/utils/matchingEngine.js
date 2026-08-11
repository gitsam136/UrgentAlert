const pool = require('../db');
const { getCompatibleDonorGroups } = require('./compatibility');
const { distanceKm } = require('./distance');
const { getEligibility } = require('./eligibility');
const { notifyDonorEmergency, notifyRequesterBloodBankFallback } = require('./notify');
const { sendPush } = require('./fcm');

const RADIUS_LADDER_KM = [5, 10, 20, 9999]; // 9999 = "entire city / nearby districts"
const WAIT_BEFORE_EXPAND_MS = 2 * 60 * 1000; // 2 minutes, per the spec
const NOTIFY_BATCH_SIZE = 5; // only the N nearest compatible donors are pinged at once

// active expansion timers, keyed by request_id, so we can cancel them
// if enough donors accept before the timer fires
const expansionTimers = new Map();

const ACTIVE_STATUSES = ['Blood Secured', 'Donor Secured', 'Closed'];

/**
 * Compatibility + Location engine: returns eligible, available, in-radius,
 * within-own-travel-radius donor candidates sorted closest first,
 * excluding anyone already notified for this request.
 */
async function findCandidates(request, excludeDonorIds) {
  const compatibleGroups = getCompatibleDonorGroups(request.blood_group);
  const { rows: candidateDonors } = await pool.query(
    // current_active_request_id IS NULL -> donor isn't already committed (Accepted) to another active emergency
    `SELECT * FROM donors WHERE blood_group = ANY($1) AND is_available = TRUE AND current_active_request_id IS NULL`,
    [compatibleGroups]
  );

  return candidateDonors
    .filter((d) => !excludeDonorIds.has(d.id))
    .map((d) => ({
      ...d,
      distance_km: distanceKm(request.latitude, request.longitude, d.latitude, d.longitude),
      eligibility: getEligibility(d.last_donated_at),
    }))
    .filter((d) => d.distance_km <= request.search_radius_km)
    .filter((d) => d.distance_km <= (d.travel_radius_km || 9999))
    .filter((d) => d.eligibility.isEligible)
    .sort((a, b) => a.distance_km - b.distance_km);
}

async function alreadyNotifiedIds(requestId) {
  // Sent/Accepted = currently active; Declined/Withdrawn = they already said no for
  // THIS request, don't re-notify them for it even though they're free again.
  const { rows } = await pool.query(
    `SELECT donor_id FROM notifications WHERE request_id = $1 AND status IN ('Sent','Accepted','Declined','Withdrawn')`,
    [requestId]
  );
  return new Set(rows.map((r) => r.donor_id));
}

/**
 * Called right after a donor's acceptance is committed. Any OTHER pending
 * ("Sent") notifications for this donor - for different, unrelated
 * emergencies - are now stale (the donor is committed elsewhere). Expire
 * them, tell the donor's dashboard to grey them out, and backfill each of
 * those requests with the next-nearest donor so they don't stall.
 */
async function invalidateOtherPendingNotifications(io, donorId, keepRequestId) {
  const { rows: stale } = await pool.query(
    `UPDATE notifications SET status = 'Expired', responded_at = NOW()
     WHERE donor_id = $1 AND status = 'Sent' AND request_id != $2
     RETURNING request_id`,
    [donorId, keepRequestId]
  );
  if (stale.length === 0) return;

  io.to(`donor:${donorId}`).emit('notifications_invalidated', {
    requestIds: stale.map((r) => r.request_id),
    reason: 'You are already committed to another emergency.',
  });

  for (const { request_id } of stale) {
    notifyNextDonor(io, request_id).catch(console.error);
  }
}

async function notifyDonor(io, request, donor) {
  const { rows } = await pool.query(
    `INSERT INTO notifications (request_id, donor_id, distance_km) VALUES ($1,$2,$3) RETURNING *`,
    [request.id, donor.id, donor.distance_km]
  );
  await pool.query('UPDATE donors SET total_requests_received = total_requests_received + 1 WHERE id = $1', [donor.id]);

  io.to(`donor:${donor.id}`).emit('emergency_request', {
    notificationId: rows[0].id,
    requestId: request.id,
    requestCode: request.request_code,
    patientName: request.patient_name,
    hospital: request.hospital_name,
    bloodGroup: request.blood_group,
    unitsNeeded: request.units_needed,
    distanceKm: Number(donor.distance_km.toFixed(2)),
  });

  notifyDonorEmergency(donor, request, donor.distance_km).catch((e) => console.error('[notify] SMS/WhatsApp failed:', e.message));

  if (donor.notify_push) {
    const distanceLabel = donor.distance_km < 1 ? `${Math.round(donor.distance_km * 1000)}m` : `${donor.distance_km.toFixed(1)}km`;
    sendPush(donor, {
      title: `🚨 ${request.blood_group} blood needed urgently`,
      body: `${request.patient_name} needs ${request.units_needed} unit(s) at ${request.hospital_name} - ${distanceLabel} away`,
      data: { requestId: request.id, link: `${process.env.APP_BASE_URL || 'http://localhost:5173'}/donor?id=${donor.id}` },
    }).catch((e) => console.error('[notify] Push failed:', e.message));
  }
}

/**
 * Steps: compatibility check -> location search -> sort by distance
 * -> notify only the nearest NOTIFY_BATCH_SIZE candidates (keeps the
 * notified pool "topped up" to that size as declines/expansions happen).
 */
async function searchAndNotify(io, requestId) {
  const { rows: reqRows } = await pool.query('SELECT * FROM blood_requests WHERE id = $1', [requestId]);
  const request = reqRows[0];
  if (!request || ACTIVE_STATUSES.includes(request.status)) return;

  const excluded = await alreadyNotifiedIds(requestId);
  const candidates = await findCandidates(request, excluded);

  const pendingSlots = NOTIFY_BATCH_SIZE - excluded.size;
  const toNotify = candidates.slice(0, Math.max(pendingSlots, 0));

  if (toNotify.length === 0 && excluded.size === 0) {
    return expandOrFallback(io, requestId);
  }

  for (const donor of toNotify) {
    await notifyDonor(io, request, donor);
  }

  if (toNotify.length > 0) {
    await logStatus(requestId, request.status, `Notified ${toNotify.length} nearest donor(s) within ${request.search_radius_km >= 9999 ? 'city-wide' : request.search_radius_km + 'km'}`);
  }

  io.to(`request:${requestId}`).emit('status_update', {
    requestId,
    status: request.status,
    message: `Searching... ${excluded.size + toNotify.length} donor(s) notified, waiting for response`,
  });

  scheduleExpansion(io, requestId);
}

/** Decline handler: top the notified batch back up with the next-nearest donor */
async function notifyNextDonor(io, requestId) {
  const { rows } = await pool.query('SELECT * FROM blood_requests WHERE id = $1', [requestId]);
  const request = rows[0];
  if (!request || ACTIVE_STATUSES.includes(request.status)) return;

  const excluded = await alreadyNotifiedIds(requestId);
  const candidates = await findCandidates(request, excluded);

  if (candidates.length === 0) return; // nothing left in current radius, expansion timer will handle it

  const next = candidates[0];
  await notifyDonor(io, request, next);
  await logStatus(requestId, request.status, `${next.name} declined/unavailable - notified next nearest donor (${next.distance_km.toFixed(2)}km)`);
}

function scheduleExpansion(io, requestId) {
  clearExpansion(requestId);
  const timer = setTimeout(() => {
    expandOrFallback(io, requestId).catch(console.error);
  }, WAIT_BEFORE_EXPAND_MS);
  expansionTimers.set(requestId, timer);
}

function clearExpansion(requestId) {
  const existing = expansionTimers.get(requestId);
  if (existing) {
    clearTimeout(existing);
    expansionTimers.delete(requestId);
  }
}

/** "What if nobody accepts?" -> widen radius 5 -> 10 -> 20 -> city-wide -> nearby districts -> blood banks */
async function expandOrFallback(io, requestId) {
  const { rows } = await pool.query('SELECT * FROM blood_requests WHERE id = $1', [requestId]);
  const request = rows[0];
  if (!request || ACTIVE_STATUSES.includes(request.status)) return;

  const currentIdx = RADIUS_LADDER_KM.indexOf(request.search_radius_km);
  const nextRadius = RADIUS_LADDER_KM[currentIdx + 1];

  if (nextRadius) {
    await pool.query('UPDATE blood_requests SET search_radius_km = $1, updated_at = NOW() WHERE id = $2', [nextRadius, requestId]);
    await logStatus(requestId, request.status, `No response - expanding search radius to ${nextRadius >= 9999 ? 'entire city / nearby districts' : nextRadius + 'km'}`);
    io.to(`request:${requestId}`).emit('status_update', {
      requestId, status: request.status,
      message: `Still searching... expanding radius to ${nextRadius >= 9999 ? 'entire city / nearby districts' : nextRadius + ' km'}`,
    });
    return searchAndNotify(io, requestId);
  }

  // No donors found anywhere -> fall back to blood banks
  await pool.query(`UPDATE blood_requests SET status = 'Searching Blood Banks', updated_at = NOW() WHERE id = $1`, [requestId]);

  const { rows: stock } = await pool.query(
    `SELECT bb.id, bb.name, bb.city, bb.phone, bb.latitude, bb.longitude, s.units_available
     FROM blood_bank_stock s JOIN blood_banks bb ON bb.id = s.blood_bank_id
     WHERE s.blood_group = $1 AND s.units_available >= $2
     ORDER BY s.units_available DESC`,
    [request.blood_group, request.units_needed - request.units_secured]
  );

  const banks = stock.map((b) => ({
    ...b,
    distance_km: Number(distanceKm(request.latitude, request.longitude, b.latitude, b.longitude).toFixed(2)),
  })).sort((a, b) => a.distance_km - b.distance_km);

  await logStatus(requestId, 'Searching Blood Banks', `No donors available - found ${banks.length} blood bank(s) with stock`);
  io.to(`request:${requestId}`).emit('blood_bank_fallback', { requestId, banks });
  notifyRequesterBloodBankFallback(request, banks[0]).catch((e) => console.error('[notify] SMS failed:', e.message));
}

async function logStatus(requestId, status, note) {
  await pool.query('INSERT INTO request_status_log (request_id, status, note) VALUES ($1, $2, $3)', [requestId, status, note]);
}

module.exports = { searchAndNotify, notifyNextDonor, clearExpansion, logStatus, invalidateOtherPendingNotifications, RADIUS_LADDER_KM };