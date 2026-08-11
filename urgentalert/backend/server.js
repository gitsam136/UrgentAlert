require('dotenv').config();
const express = require('express');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');

const requestsRouter = require('./routes/requests');
const donorsRouter = require('./routes/donors');
const pool = require('./db');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.set('io', io);
app.use(cors());
app.use(express.json());

app.use('/api/requests', requestsRouter);
app.use('/api/donors', donorsRouter);

/** Nearby blood banks, regardless of a specific request (used for the fallback screen) */
app.get('/api/blood-banks', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT bb.*, s.blood_group, s.units_available
     FROM blood_banks bb
     LEFT JOIN blood_bank_stock s ON s.blood_bank_id = bb.id
     ORDER BY bb.name`
  );
  res.json(rows);
});

app.get('/api/health', (req, res) => res.json({ ok: true }));

/** Real live counts for the homepage stats bar - no dummy numbers */
app.get('/api/stats', async (req, res) => {
  try {
    const [{ rows: donorRows }, { rows: reqRows }, { rows: hospitalRows }] = await Promise.all([
      pool.query('SELECT COUNT(*)::int AS count FROM donors'),
      pool.query(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE status = 'Donor Secured')::int AS fulfilled
         FROM blood_requests`
      ),
      pool.query('SELECT COUNT(DISTINCT hospital_name)::int AS count FROM blood_requests'),
    ]);

    const total = reqRows[0].total;
    const fulfilled = reqRows[0].fulfilled;
    const successRate = total > 0 ? Math.round((fulfilled / total) * 100) : null;

    res.json({
      activeDonors: donorRows[0].count,
      requestsFulfilled: fulfilled,
      partnerHospitals: hospitalRows[0].count,
      successRate,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ------------------------------------------------------------
// Socket.io realtime rooms:
//   donor:<donorId>        -> that donor's personal notification channel
//   request:<requestId>    -> the family/patient side, tracking + status
//   request:<requestId>:donors -> all donors notified for that request
//                                 (so we can tell losers "request filled")
// ------------------------------------------------------------
io.on('connection', (socket) => {
  socket.on('join_donor_room', (donorId) => {
    socket.join(`donor:${donorId}`);
  });

  socket.on('join_request_room', (requestId) => {
    socket.join(`request:${requestId}`);
  });

  socket.on('join_request_donor_room', (requestId) => {
    socket.join(`request:${requestId}:donors`);
  });
});

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log(`UrgentAlert backend running on http://localhost:${PORT}`);
});