const express = require('express');
const router = express.Router();
const pool = require('../db');
const { distanceKm, estimateEtaMinutes } = require('../utils/distance');
const {
  searchAndNotify, notifyNextDonor, clearExpansion, logStatus,
  invalidateOtherPendingNotifications,
} = require('../utils/matchingEngine');
const { notifyRequesterDonorAccepted, notifyRequesterCompleted } = require('../utils/notify');

async function nextRequestCode() {
  const year = new Date().getFullYear();
  const { rows } = await pool.query(
    `SELECT request_code FROM blood_requests WHERE request_code LIKE $1 ORDER BY created_at DESC LIMIT 1`,
    [`BR-${year}-%`]
  );
  let seq = 1;
  if (rows.length) seq = parseInt(rows[0].request_code.split('-')[2], 10) + 1;
  return `BR-${year}-${String(seq).padStart(3, '0')}`;
}

/** Step: Create Emergency Request (Emergency Ticket) */
router.post('/', async (req, res) => {
  const io = req.app.get('io');
  try {
    const {
      patientName, patientAge, patientGender, bloodGroup, unitsNeeded, emergencyType,
      hospitalName, wardNumber, doctorName, latitude, longitude, area, district, state,
      requesterName, relationship, contactPhone, alternatePhone, priority,
    } = req.body;

    if (!patientName || !bloodGroup || !hospitalName || !latitude || !longitude || !contactPhone) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const requestCode = await nextRequestCode();
    const { rows } = await pool.query(
      `INSERT INTO blood_requests
         (request_code, patient_name, patient_age, patient_gender, blood_group, units_needed,
          emergency_type, hospital_name, ward_number, doctor_name, latitude, longitude, area, district, state,
          requester_name, relationship, contact_phone, alternate_phone, priority, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,'Urgent Need')
       RETURNING *`,
      [requestCode, patientName, patientAge || null, patientGender || null, bloodGroup,
       unitsNeeded || 1, emergencyType || 'Other', hospitalName, wardNumber || null, doctorName || null,
       latitude, longitude, area || null, district || null, state || null,
       requesterName || null, relationship || null, contactPhone, alternatePhone || null,
       priority || 'Critical']
    );

    const request = rows[0];
    await logStatus(request.id, 'Urgent Need', 'Emergency ticket created - GPS location verified');
    await logStatus(request.id, 'Urgent Need', `Compatible donors identified for ${bloodGroup}`);

    searchAndNotify(io, request.id).catch(console.error); // fire-and-forget

    res.status(201).json(request);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

/** Requester's request history - all past requests made from a given phone number */
router.get('/history/:phone', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT br.*, d.name AS donor_name
     FROM blood_requests br
     LEFT JOIN donors d ON d.id = br.accepted_donor_id
     WHERE br.contact_phone = $1
     ORDER BY br.created_at DESC`,
    [req.params.phone]
  );
  res.json(rows);
});

/** Get a single request: status, live tracking, nearby donors, accepted donors, remaining units */
router.get('/:id', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM blood_requests WHERE id = $1', [req.params.id]);
    const request = rows[0];
    if (!request) return res.status(404).json({ error: 'Not found' });

    // Nearby Compatible Donors - shown with phone directly (product decision; see README)
    const { rows: nearby } = await pool.query(
      `SELECT n.status AS notification_status, n.distance_km, d.id AS donor_id, d.name, d.phone,
              d.blood_group, d.area, d.city, d.latitude, d.longitude
       FROM notifications n JOIN donors d ON d.id = n.donor_id
       WHERE n.request_id = $1 ORDER BY n.distance_km ASC`,
      [req.params.id]
    );

    // Currently-accepted donors only (withdrawn donors drop out of this automatically)
    const { rows: accepted } = await pool.query(
      `SELECT n.distance_km, n.responded_at, d.id, d.name, d.phone, d.blood_group
       FROM notifications n JOIN donors d ON d.id = n.donor_id
       WHERE n.request_id = $1 AND n.status = 'Accepted' ORDER BY n.responded_at ASC`,
      [req.params.id]
    );

    let etaMinutes = null;
    let liveDistanceKm = null;
    if (request.accepted_donor_id && (request.volunteer_lat != null)) {
      liveDistanceKm = distanceKm(request.latitude, request.longitude, request.volunteer_lat, request.volunteer_lng);
      etaMinutes = estimateEtaMinutes(liveDistanceKm);
    } else if (accepted[0]) {
      etaMinutes = estimateEtaMinutes(accepted[0].distance_km);
    }

    const { rows: logs } = await pool.query(
      'SELECT * FROM request_status_log WHERE request_id = $1 ORDER BY created_at ASC',
      [req.params.id]
    );

    const totalTimeMinutes = request.status === 'Donor Secured'
      ? Math.round((new Date(request.updated_at) - new Date(request.created_at)) / 60000)
      : null;

    res.json({
      ...request,
      remaining_units: Math.max(0, request.units_needed - request.units_secured),
      nearby_donors: nearby.map((d) => ({ ...d, distance_km: Number(d.distance_km.toFixed(2)) })),
      accepted_donors: accepted.map((d) => ({ ...d, distance_km: Number(d.distance_km.toFixed(2)) })),
      live_distance_km: liveDistanceKm != null ? Number(liveDistanceKm.toFixed(2)) : null,
      eta_minutes: etaMinutes,
      total_time_minutes: totalTimeMinutes,
      activity_log: logs,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

/**
 * Donor Accepts. Handles:
 *  - SCENARIO 1: two donors accepting the same request at once -> row-locked,
 *    conditional UPDATE (`WHERE status='Sent'`) means only the first commits.
 *  - SCENARIO 4: a donor already committed elsewhere can't accept a second
 *    request -> donor row is locked and current_active_request_id checked.
 *  - SCENARIO 3: multi-unit partial fulfillment, unchanged from before.
 * All checks happen inside one DB transaction - never trusts frontend state.
 */
router.post('/:id/accept', async (req, res) => {
  const io = req.app.get('io');
  const { donorId } = req.body;
  const requestId = req.params.id;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: reqRows } = await client.query('SELECT * FROM blood_requests WHERE id = $1 FOR UPDATE', [requestId]);
    const request = reqRows[0];
    if (!request) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Not found' }); }
    if (['Blood Secured', 'Donor Secured', 'Closed'].includes(request.status)) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Request Already Accepted - another donor has already secured this emergency.' });
    }

    // Lock the donor row too, so two near-simultaneous accepts (for two
    // DIFFERENT requests) by the same donor can't both succeed (Scenario 4).
    const { rows: donorLockRows } = await client.query('SELECT * FROM donors WHERE id = $1 FOR UPDATE', [donorId]);
    const donorRow = donorLockRows[0];
    if (!donorRow) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Donor not found' }); }
    if (donorRow.current_active_request_id && donorRow.current_active_request_id !== requestId) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: "You're currently committed to another emergency." });
    }

    const { rowCount } = await client.query(
      `UPDATE notifications SET status = 'Accepted', responded_at = NOW()
       WHERE request_id = $1 AND donor_id = $2 AND status = 'Sent'`,
      [requestId, donorId]
    );
    if (rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Request Already Accepted - this notification is no longer active.' });
    }

    // Donor becomes COMMITTED - blocks them from matching/accepting anywhere else
    await client.query(
      'UPDATE donors SET is_available = FALSE, current_active_request_id = $1 WHERE id = $2',
      [requestId, donorId]
    );

    const newUnitsSecured = request.units_secured + 1;
    const isFullySecured = newUnitsSecured >= request.units_needed;
    const newStatus = isFullySecured ? 'Blood Secured' : 'Donor Found';

    const updateFields = request.accepted_donor_id
      ? `units_secured = $1, status = $2, updated_at = NOW()`
      : `units_secured = $1, status = $2, accepted_donor_id = $3, updated_at = NOW()`;
    const updateParams = request.accepted_donor_id
      ? [newUnitsSecured, newStatus, requestId]
      : [newUnitsSecured, newStatus, donorId, requestId];
    await client.query(
      `UPDATE blood_requests SET ${updateFields} WHERE id = $${updateParams.length}`,
      updateParams
    );

    if (isFullySecured) {
      await client.query(
        `UPDATE notifications SET status = 'Cancelled', responded_at = NOW()
         WHERE request_id = $1 AND status = 'Sent'`,
        [requestId]
      );
    }

    await client.query('COMMIT');
    if (isFullySecured) clearExpansion(requestId);

    const { rows: freshDonorRows } = await pool.query('SELECT * FROM donors WHERE id = $1', [donorId]);
    const donor = freshDonorRows[0];
    const km = distanceKm(request.latitude, request.longitude, donor.latitude, donor.longitude);
    const eta = estimateEtaMinutes(km);

    await logStatus(requestId, newStatus, `${donor.name} accepted (${km.toFixed(2)}km, ETA ${eta} min) - ${newUnitsSecured}/${request.units_needed} unit(s) secured`);
    if (isFullySecured) await logStatus(requestId, 'Blood Secured', 'All units arranged - remaining notifications stopped');

    io.to(`request:${requestId}`).emit('donor_found', {
      requestId,
      donor: { id: donor.id, name: donor.name, phone: donor.phone },
      distanceKm: Number(km.toFixed(2)),
      etaMinutes: eta,
      unitsSecured: newUnitsSecured,
      unitsNeeded: request.units_needed,
      fullySecured: isFullySecured,
    });
    if (isFullySecured) io.to(`request:${requestId}:donors`).emit('request_filled', { requestId });

    notifyRequesterDonorAccepted(request, donor, eta).catch((e) => console.error('[notify] SMS failed:', e.message));

    // Scenario 4: donor is committed now - expire their other pending invites
    // and backfill those OTHER requests with the next-nearest donor.
    invalidateOtherPendingNotifications(io, donorId, requestId).catch(console.error);

    res.json({ status: newStatus, donor, etaMinutes: eta, unitsSecured: newUnitsSecured });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

/** Donor declines a PENDING (not yet accepted) notification - cascades to the next-nearest donor */
router.post('/:id/decline', async (req, res) => {
  const io = req.app.get('io');
  const { donorId } = req.body;
  await pool.query(
    `UPDATE notifications SET status = 'Declined', responded_at = NOW() WHERE request_id = $1 AND donor_id = $2 AND status = 'Sent'`,
    [req.params.id, donorId]
  );
  await notifyNextDonor(io, req.params.id).catch(console.error);
  res.json({ ok: true });
});

/**
 * SCENARIO 2: Donor withdraws AFTER already accepting. Only allowed before
 * the request is fully completed (donor hasn't physically reached the
 * hospital yet - 'Donor Secured'). Reopens the unit, frees the donor up,
 * and immediately resumes searching for a replacement.
 */
router.post('/:id/withdraw', async (req, res) => {
  const io = req.app.get('io');
  const { donorId } = req.body;
  const requestId = req.params.id;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: reqRows } = await client.query('SELECT * FROM blood_requests WHERE id = $1 FOR UPDATE', [requestId]);
    const request = reqRows[0];
    if (!request) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Not found' }); }
    if (request.status === 'Donor Secured') {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'This emergency has already been completed and cannot be withdrawn from.' });
    }

    const { rowCount } = await client.query(
      `UPDATE notifications SET status = 'Withdrawn', responded_at = NOW()
       WHERE request_id = $1 AND donor_id = $2 AND status = 'Accepted'`,
      [requestId, donorId]
    );
    if (rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'You have not accepted this request (or already withdrew).' });
    }

    const newUnitsSecured = Math.max(0, request.units_secured - 1);
    const newStatus = newUnitsSecured === 0 ? 'Urgent Need' : 'Donor Found';

    // If the withdrawing donor was the primary tracked donor, hand tracking
    // off to another still-accepted donor if one exists, else clear it.
    let newPrimaryDonorId = request.accepted_donor_id;
    let clearVolunteerLocation = false;
    if (request.accepted_donor_id === donorId) {
      const { rows: otherAccepted } = await client.query(
        `SELECT donor_id FROM notifications WHERE request_id = $1 AND status = 'Accepted' AND donor_id != $2 LIMIT 1`,
        [requestId, donorId]
      );
      newPrimaryDonorId = otherAccepted[0]?.donor_id || null;
      clearVolunteerLocation = true;
    }

    await client.query(
      `UPDATE blood_requests
       SET units_secured = $1, status = $2, accepted_donor_id = $3,
           volunteer_lat = CASE WHEN $4 THEN NULL ELSE volunteer_lat END,
           volunteer_lng = CASE WHEN $4 THEN NULL ELSE volunteer_lng END,
           updated_at = NOW()
       WHERE id = $5`,
      [newUnitsSecured, newStatus, newPrimaryDonorId, clearVolunteerLocation, requestId]
    );

    // Donor is free again (AVAILABLE), no longer committed to this request
    await client.query(
      'UPDATE donors SET current_active_request_id = NULL, is_available = TRUE WHERE id = $1',
      [donorId]
    );

    await client.query('COMMIT');

    const { rows: donorRows } = await pool.query('SELECT name FROM donors WHERE id = $1', [donorId]);
    const donorName = donorRows[0]?.name || 'Donor';

    await logStatus(requestId, newStatus, `${donorName} withdrew - ${newUnitsSecured}/${request.units_needed} unit(s) secured, searching for a replacement`);

    io.to(`request:${requestId}`).emit('status_update', {
      requestId, status: newStatus,
      message: `${donorName} became unavailable. Searching for another donor...`,
      unitsSecured: newUnitsSecured, unitsNeeded: request.units_needed,
    });

    // Resume searching for the reopened unit(s) - excludes the donor who just withdrew
    searchAndNotify(io, requestId).catch(console.error);

    res.json({ ok: true, unitsSecured: newUnitsSecured, status: newStatus });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

/** Live Tracking: volunteer's device pushes GPS; broadcast to the family's room */
router.patch('/:id/location', async (req, res) => {
  const io = req.app.get('io');
  const { latitude, longitude } = req.body;
  const requestId = req.params.id;

  const { rows } = await pool.query(
    `UPDATE blood_requests SET volunteer_lat = $1, volunteer_lng = $2, updated_at = NOW() WHERE id = $3 RETURNING *`,
    [latitude, longitude, requestId]
  );
  const request = rows[0];
  if (!request) return res.status(404).json({ error: 'Not found' });

  const km = distanceKm(request.latitude, request.longitude, latitude, longitude);
  const eta = estimateEtaMinutes(km);
  io.to(`request:${requestId}`).emit('tracking_update', { requestId, distanceKm: Number(km.toFixed(2)), etaMinutes: eta });

  if (km * 1000 <= 50 && request.status !== 'Donor Secured') {
    await pool.query(`UPDATE blood_requests SET status = 'Donor Secured', updated_at = NOW() WHERE id = $1`, [requestId]);

    // Lifecycle: COMMITTED -> COMPLETED -> AVAILABLE for every donor who
    // contributed a unit to this request (not just the primary tracked one).
    await pool.query(
      `UPDATE donors SET total_donations_completed = total_donations_completed + 1,
                          last_donated_at = CURRENT_DATE,
                          current_active_request_id = NULL,
                          is_available = TRUE
       WHERE id IN (SELECT donor_id FROM notifications WHERE request_id = $1 AND status = 'Accepted')`,
      [requestId]
    );

    await logStatus(requestId, 'Donor Secured', 'Donor reached hospital - blood donated, emergency completed');
    io.to(`request:${requestId}`).emit('status_update', { requestId, status: 'Donor Secured', message: 'Donor reached hospital. Emergency completed.' });
    notifyRequesterCompleted(request).catch((e) => console.error('[notify] SMS failed:', e.message));
  }

  res.json({ ok: true, distanceKm: Number(km.toFixed(2)), etaMinutes: eta });
});

module.exports = router;