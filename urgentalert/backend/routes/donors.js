const express = require('express');
const router = express.Router();
const pool = require('../db');
const { getEligibility } = require('../utils/eligibility');

/** Register a new donor with full profile */
router.post('/', async (req, res) => {
  try {
    const {
      name, age, gender, bloodGroup,
      phone, alternatePhone, email,
      latitude, longitude, area, city, district, state, pincode,
      travelRadiusKm, weightKg, isHealthy, illness,
      lastDonatedAt,
      notifySms, notifyPush, notifyWhatsapp, consentGiven,
    } = req.body;

    if (!name || !bloodGroup || !phone || latitude == null || longitude == null) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    if (!consentGiven) {
      return res.status(400).json({ error: 'Consent is required to register as a donor' });
    }

    const { rows } = await pool.query(
      `INSERT INTO donors
        (name, age, gender, blood_group, phone, alternate_phone, email,
         latitude, longitude, area, city, district, state, pincode,
         travel_radius_km, weight_kg, is_healthy, illness, last_donated_at,
         notify_sms, notify_push, notify_whatsapp, consent_given)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
       ON CONFLICT (phone) DO UPDATE SET
         latitude = $8, longitude = $9, area = $10, city = $11, district = $12,
         state = $13, pincode = $14, travel_radius_km = $15
       RETURNING *`,
      [name, age || null, gender || null, bloodGroup, phone, alternatePhone || null, email || null,
       latitude, longitude, area || null, city || null, district || null, state || null, pincode || null,
       travelRadiusKm || 10, weightKg || null, isHealthy !== false, illness || 'None', lastDonatedAt || null,
       notifySms !== false, notifyPush !== false, !!notifyWhatsapp, !!consentGiven]
    );

    const donor = rows[0];
    res.status(201).json({ ...donor, eligibility: getEligibility(donor.last_donated_at) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

/** Save/update a donor's FCM push token (called from the browser after permission is granted) */
router.patch('/:id/fcm-token', async (req, res) => {
  const { fcmToken } = req.body;
  const { rows } = await pool.query(
    'UPDATE donors SET fcm_token = $1 WHERE id = $2 RETURNING id, name, fcm_token',
    [fcmToken, req.params.id]
  );
  res.json(rows[0]);
});

/** Toggle donor availability (busy / available) */
router.patch('/:id/availability', async (req, res) => {
  const { isAvailable } = req.body;
  const { rows } = await pool.query(
    'UPDATE donors SET is_available = $1 WHERE id = $2 RETURNING *',
    [isAvailable, req.params.id]
  );
  res.json(rows[0]);
});

/** Change travel radius */
router.patch('/:id/travel-radius', async (req, res) => {
  const { travelRadiusKm } = req.body;
  const { rows } = await pool.query(
    'UPDATE donors SET travel_radius_km = $1 WHERE id = $2 RETURNING *',
    [travelRadiusKm, req.params.id]
  );
  res.json(rows[0]);
});

/** Look up a donor by phone (simple no-password "login" for the dashboard demo) */
router.get('/by-phone/:phone', async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM donors WHERE phone = $1', [req.params.phone]);
  const donor = rows[0];
  if (!donor) return res.status(404).json({ error: 'No donor found with this phone number' });
  res.json({ ...donor, eligibility: getEligibility(donor.last_donated_at) });
});

/** Donor profile + dashboard stats + eligibility */
router.get('/:id', async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM donors WHERE id = $1', [req.params.id]);
  const donor = rows[0];
  if (!donor) return res.status(404).json({ error: 'Not found' });
  res.json({ ...donor, eligibility: getEligibility(donor.last_donated_at) });
});

/** Pending notifications for a donor (their "inbox" of emergency requests) */
router.get('/:id/notifications', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT n.*, r.request_code, r.patient_name, r.hospital_name, r.blood_group,
            r.units_needed, r.emergency_type, r.status AS request_status,
            r.latitude AS hospital_lat, r.longitude AS hospital_lng
     FROM notifications n
     JOIN blood_requests r ON r.id = n.request_id
     WHERE n.donor_id = $1
     ORDER BY n.sent_at DESC
     LIMIT 20`,
    [req.params.id]
  );
  res.json(rows);
});

router.get('/', async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM donors ORDER BY created_at DESC');
  res.json(rows.map((d) => ({ ...d, eligibility: getEligibility(d.last_donated_at) })));
});

module.exports = router;
