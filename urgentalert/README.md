# UrgentAlert — Emergency Blood Donor Matching

React (Vite) frontend + Node/Express + PostgreSQL backend, with Socket.io for
real-time notifications and live tracking.

```
urgentalert/
├── backend/     Express API + PostgreSQL + Socket.io
└── frontend/    React (Vite) app
```

## What it does

- **Request Blood** — family fills patient/hospital/requester details, shares
  GPS location (auto reverse-geocoded to area/city/district/state via
  OpenStreetMap — no API key needed), and submits.
- **Matching Engine** — checks blood-group compatibility, filters donors by
  availability + 3-month donation eligibility + distance + each donor's own
  travel radius, then notifies the 5 nearest matching donors at once.
- **Decline cascades automatically** to the next-nearest donor — no manual
  re-broadcasting.
- **Privacy** — the "Nearby Compatible Donors" list shows the donor's phone
  number directly (per your product decision). Note: this trades off donor
  privacy — donors may get called by strangers even if they never accept.
  If you'd rather protect donors, hide the phone in
  `backend/routes/requests.js` (`GET /:id`) and only reveal it in
  `accepted_donors` once they accept — that's how an earlier version of
  this app worked.
- **Multi-unit requests** — each acceptance covers 1 unit; the request stays
  open until all units are secured, then remaining notifications auto-cancel.
- **No response after 2 minutes** → search radius auto-expands
  5 → 10 → 20 km → city-wide, then falls back to nearby blood banks with
  live stock.
- **Live tracking** — once a donor accepts, their GPS updates stream to the
  family's screen in real time (Uber-style distance countdown + ETA).
- **Donor Dashboard** — availability toggle, travel radius, eligibility date,
  lifetime stats (requests received / donations / lives helped), and a
  history of Accepted / Completed / Declined / Missed requests.

---

## 1. Prerequisites

- Node.js 18+
- PostgreSQL 14+ running locally (or a hosted instance)

## 2. Backend setup

```bash
cd backend
npm install
cp .env.example .env
```

Edit `.env` with your own Postgres credentials:

```
PORT=4000
PGHOST=localhost
PGPORT=5432
PGUSER=postgres
PGPASSWORD=your_password
PGDATABASE=urgentalert
```

### 2a. Real SMS + WhatsApp (Twilio)

The app sends real messages via Twilio whenever: a donor is matched to an
emergency, a donor accepts (SMS to the requester), the search falls back to
blood banks, and when the donor reaches the hospital. **If you leave the
Twilio env vars blank, none of this breaks** — messages are just logged to
the backend console instead, so you can demo everything without a Twilio
account.

To enable it for real:

1. Sign up at [twilio.com](https://www.twilio.com/try-twilio) (free trial
   gives you credit + a trial phone number).
2. From the [Twilio Console](https://console.twilio.com), copy your
   **Account SID** and **Auth Token**.
3. **For SMS**: buy/use your trial Twilio phone number as `TWILIO_SMS_FROM`
   (must be in `+countrycode...` format, e.g. `+14155551234`). Note: sending
   SMS to Indian numbers from a US Twilio trial number may be geo-permission
   restricted — check Twilio's [Geo Permissions](https://console.twilio.com/us1/develop/sms/settings/geo-permissions)
   and enable India, or use an Indian SMS provider (MSG91/Fast2SMS) instead
   if you hit delivery issues — swap the `sendSms` implementation in
   `backend/utils/notify.js`, the rest of the app doesn't need to change.
4. **For WhatsApp** (easiest way to test): open the
   [Twilio WhatsApp Sandbox](https://console.twilio.com/us1/develop/sms/try-it-out/whatsapp-learn),
   send the shown "join &lt;code&gt;" message from your phone to the sandbox
   number, then set `TWILIO_WHATSAPP_FROM=whatsapp:+14155238886` (the
   sandbox number). Any donor phone number you register can now receive
   real WhatsApp messages, as long as that phone also joined the sandbox.
5. Fill these into `.env`:

```
APP_BASE_URL=http://localhost:5173
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your_auth_token
TWILIO_SMS_FROM=+14155551234
TWILIO_WHATSAPP_FROM=whatsapp:+14155238886
```

A donor only receives SMS/WhatsApp if they ticked that preference during
registration (`notify_sms` / `notify_whatsapp` in `donors` table) — this
respects the "Notification Preferences" checkboxes on the Become a Donor
form.

⚠️ Real production SMS delivery to Indian numbers legally requires **DLT
(Distributed Ledger Technology) registration** with your telecom operator —
without it, transactional SMS from an unregistered sender may get silently
blocked by Indian carriers. This applies to any provider (Twilio, MSG91,
etc.), not just this app. Fine to skip for a hackathon demo using WhatsApp
sandbox or by testing with a small set of numbers; required before a real
public launch.

### 2b. Real Push Notifications (Firebase Cloud Messaging)

Unlike Twilio SMS, **FCM push has no per-number verification** — no trial
restrictions, no OTP, works for any donor the moment they grant browser
notification permission. Free, forever.

**Create a Firebase project (2 min):**

1. Go to [console.firebase.google.com](https://console.firebase.google.com) → **Add project** → give it any name → skip Google Analytics (not needed) → Create.
2. Inside the project: click the **Web icon (`</>`)** to register a web app → give it a nickname → **Register app**. You'll see a `firebaseConfig` object — copy those values.
3. Left sidebar → ⚙️ **Project settings** → **Cloud Messaging** tab → scroll to **Web Push certificates** → click **Generate key pair**. Copy the key shown (this is your VAPID key).
4. Still in Project settings → **Service accounts** tab → **Generate new private key** → downloads a JSON file. Open it and copy its *entire* contents.

**Backend (`backend/.env`)** — paste the whole service-account JSON as one line:

```
FIREBASE_SERVICE_ACCOUNT={"type":"service_account","project_id":"...","private_key":"-----BEGIN PRIVATE KEY-----\n...","client_email":"...",...}
```

**Frontend (`frontend/.env`, create it from `frontend/.env.example`)** — paste the web app config:

```
VITE_FIREBASE_API_KEY=AIzaSy...
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project
VITE_FIREBASE_STORAGE_BUCKET=your-project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=123456789
VITE_FIREBASE_APP_ID=1:123456789:web:abcdef
VITE_FIREBASE_VAPID_KEY=BN...
```

**One extra step:** service workers can't read Vite env vars, so also open
`frontend/public/firebase-messaging-sw.js` and paste the *same* 6 config
values (apiKey, authDomain, etc. — not the VAPID key) into the
`firebase.initializeApp({...})` block near the top of that file, replacing
the `PASTE_...` placeholders.

Restart both `npm run dev` processes after adding these.

**How a donor gets push notifications:** when they open the **Donor
Dashboard**, the browser will ask for notification permission — once
granted, their push token is saved automatically, and they'll get a real OS
notification (even with the tab closed/backgrounded) whenever a compatible
emergency comes in, as long as they ticked "Push Notification" during
registration.

Create the database, then load the schema (tables + a few seed donors and
blood banks around Kovilpatti so you have data to test with):

```bash
createdb urgentalert
psql -U postgres -d urgentalert -f schema.sql
```

Start the backend:

```bash
npm run dev        # nodemon, auto-restarts on changes
# or
npm start
```

You should see: `UrgentAlert backend running on http://localhost:4000`

Sanity check: open `http://localhost:4000/api/health` → `{"ok":true}`

## 3. Frontend setup

In a **second terminal**:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api/*` calls to the backend at
`localhost:4000` automatically (see `vite.config.js`), and the Socket.io
client connects directly to `http://localhost:4000` (see `src/socket.js`).

## 4. How the two are connected

- **REST**: frontend calls `fetch('/api/...')` → Vite dev proxy →
  `http://localhost:4000/api/...` → Express routes → `pg` Pool → PostgreSQL.
- **Realtime**: both sides open a Socket.io connection to `:4000`. The
  browser joins rooms (`donor:<id>`, `request:<id>`) and the server emits to
  those rooms whenever the matching engine notifies a donor, a donor
  accepts/declines, or a live-location update arrives.
- In production, set `VITE_API_URL` / update `src/socket.js` to point at
  your deployed backend URL instead of `localhost:4000`, and set
  `cors: { origin: '<your frontend URL>' }` in `backend/server.js`.

## 5. Try the full flow

1. Open the app → **Request Blood** → fill patient/hospital details → click
   **Use My Current Location** (allow browser location access) → submit.
2. You'll land on the tracking page — it shows the radar-sweep "searching"
   animation and, within a couple of seconds, the **Nearby Compatible
   Donors** list (seeded donors seed data is around Kovilpatti, so request
   from that area, e.g. lat `9.175`, lng `77.878`, to get matches).
3. Open a second browser tab → **Donor Dashboard** → sign in with one of the
   seed donor phone numbers (`9000000001` = Priya, A+; `9000000002` = Arun,
   O+, etc. — see `backend/schema.sql`) → you'll see the emergency in the
   **Inbox** tab → **Accept**.
4. Back in the first tab, the tracking page updates live: donor's name,
   phone, ETA, and a "Call" / "Navigate" button appear.
5. In the donor tab, switch to the **Accepted** tab and click
   **▶ Simulate: I'm on the way** — this fakes GPS movement toward the
   hospital every 2 seconds so you can watch the live-distance counter drop
   in the requester's tab in real time, ending in "Emergency Completed".

## 6. Registering your own donors

Go to **Become a Donor**, fill the form (age, gender, health, travel radius,
notification prefs, consent), share location, and submit. You'll land on the
Donor Dashboard automatically. Sign back in anytime with your phone number.

## 7. Real SMS + WhatsApp (Twilio)

By default the app runs in "in-app only" mode — donors are notified via the
realtime Socket.io event, but no real text message goes out. To send actual
SMS/WhatsApp, wire in a free Twilio trial account:

1. Sign up at [twilio.com/try-twilio](https://www.twilio.com/try-twilio) →
   copy your **Account SID** and **Auth Token** from the console dashboard.
2. **For SMS**: buy/activate a Twilio phone number (trial gives you one free)
   → put it in `TWILIO_SMS_FROM` as `+1XXXXXXXXXX`.
3. **For WhatsApp**: Twilio's sandbox is instant and free for testing — go to
   *Messaging → Try it out → Send a WhatsApp message*, note the sandbox
   number (usually `+14155238886`) and the join code. Every phone number you
   want to message (donor's phone, your own for testing) must first send
   that join code to the sandbox number on WhatsApp once. Put the sandbox
   number in `TWILIO_WHATSAPP_FROM` as `whatsapp:+14155238886`.
4. Add these to `backend/.env`:
   ```
   TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
   TWILIO_AUTH_TOKEN=your_auth_token
   TWILIO_SMS_FROM=+1XXXXXXXXXX
   TWILIO_WHATSAPP_FROM=whatsapp:+14155238886
   APP_BASE_URL=http://localhost:5173
   ```
5. Restart the backend. Donors are messaged only if they enabled that
   channel during registration (`notify_sms` / `notify_whatsapp` on their
   profile). The requester also gets an SMS the moment a donor accepts, and
   if the search falls back to blood banks.

**Important — Trial account limits:** on a Twilio trial, SMS can only be sent
to phone numbers you've **verified** in the Twilio console
(*Phone Numbers → Verified Caller IDs*). Upgrade to a paid account to send to
any number. For real production use in India, sending bulk/transactional SMS
also requires **DLT registration** with your telecom operator (TRAI
regulation) — a separate one-time compliance step outside of this app's code.

**What's not wired in yet:** replying "YES" to the SMS to accept (that needs
a Twilio inbound-webhook handler) — right now Accept/Decline only happens by
tapping the button in the app (the SMS just links there). Happy to add the
webhook if you want true reply-to-accept.

## Notes / things you could extend next

- Multi-donor **simultaneous** live tracking (currently tracking follows one
  primary donor per request).
- Auth (the donor "sign in" is phone-number lookup only, no password/OTP —
  fine for a demo, not for production).
