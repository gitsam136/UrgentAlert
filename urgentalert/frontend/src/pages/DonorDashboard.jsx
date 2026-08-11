import React, { useEffect, useState, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { socket } from '../socket';
import { requestPushToken, listenForForegroundPush } from '../firebase';

const TABS = [
  { key: 'Inbox', label: 'Inbox' },
  { key: 'Accepted', label: 'Accepted' },
  { key: 'Completed', label: 'Completed' },
  { key: 'Declined', label: 'Declined' },
  { key: 'Missed', label: 'Missed' },
];

export default function DonorDashboard() {
  const [params] = useSearchParams();

  const [phoneInput, setPhoneInput] = useState('');
  const [donor, setDonor] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [tab, setTab] = useState('Inbox');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pushToast, setPushToast] = useState('');

  const simulateTimers = useRef({});

  // ---------------------------------------------------------
  // Load donor + notifications
  // ---------------------------------------------------------
  const loadDonor = async (id) => {
    try {
      const d = await api.getDonor(id);
      setDonor(d);

      const notifs = await api.getDonorNotifications(id);
      setNotifications(notifs);

      socket.emit('join_donor_room', id);
    } catch (err) {
      setError(err.message || 'Failed to load donor details.');
    }
  };

  // ---------------------------------------------------------
  // Load donor from URL
  // /donor?id=DONOR_ID
  // ---------------------------------------------------------
  useEffect(() => {
    const id = params.get('id');

    if (id) {
      loadDonor(id);
    }
  }, [params]);

  // ---------------------------------------------------------
  // Real-time Socket + Firebase Push
  // ---------------------------------------------------------
  useEffect(() => {
    if (!donor) return;

    const onEmergency = () => {
      loadDonor(donor.id);
    };

    const onFilled = () => {
      loadDonor(donor.id);
    };

    const onInvalidated = (payload) => {
      setPushToast(
        payload?.reason ||
          'Some of your pending requests were reassigned.'
      );

      loadDonor(donor.id);
    };

    socket.on('emergency_request', onEmergency);
    socket.on('request_filled', onFilled);
    socket.on('notifications_invalidated', onInvalidated);

    // Register FCM token
    requestPushToken()
      .then((token) => {
        if (token) {
          return api.saveFcmToken(donor.id, token);
        }
      })
      .catch((err) => {
        console.error('FCM token error:', err);
      });

    // Foreground push listener
    const unsubscribe = listenForForegroundPush((payload) => {
      const title =
        payload?.notification?.title || '🚨 UrgentAlert';

      const body =
        payload?.notification?.body ||
        'New emergency blood request received.';

      setPushToast(body);

      if (
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        const notification = new Notification(title, {
          body,
          icon: '/urgentalert-icon.png',
        });

        notification.onclick = () => {
          window.focus();
        };
      }

      loadDonor(donor.id);
    });

    return () => {
      socket.off('emergency_request', onEmergency);
      socket.off('request_filled', onFilled);
      socket.off('notifications_invalidated', onInvalidated);

      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, [donor?.id]);

  // ---------------------------------------------------------
  // Donor login / lookup
  // ---------------------------------------------------------
  const lookup = async (e) => {
    e.preventDefault();

    setError('');
    setBusy(true);

    try {
      const d = await api.getDonorByPhone(phoneInput.trim());

      if (!d?.id) {
        throw new Error('Donor not found.');
      }

      await loadDonor(d.id);
    } catch (err) {
      setError(err.message || 'Unable to find donor.');
    } finally {
      setBusy(false);
    }
  };

  // ---------------------------------------------------------
  // Accept / Decline request
  // ---------------------------------------------------------
  const respond = async (notif, accept) => {
    setError('');

    try {
      if (accept) {
        await api.acceptRequest(notif.request_id, donor.id);
      } else {
        await api.declineRequest(notif.request_id, donor.id);
      }

      await loadDonor(donor.id);
    } catch (err) {
      setError(err.message || 'Unable to update request.');
    }
  };

  // ---------------------------------------------------------
  // Withdraw accepted request
  // ---------------------------------------------------------
  const withdraw = async (notif) => {
    const confirmed = window.confirm(
      'Withdraw from this emergency? The system will search for a replacement donor.'
    );

    if (!confirmed) return;

    setError('');

    try {
      await api.withdrawRequest(notif.request_id, donor.id);
      await loadDonor(donor.id);
    } catch (err) {
      setError(err.message || 'Unable to withdraw from request.');
    }
  };

  // ---------------------------------------------------------
  // Toggle donor availability
  // ---------------------------------------------------------
  const toggleAvailability = async () => {
    setError('');

    try {
      const updated = await api.setAvailability(
        donor.id,
        !donor.is_available
      );

      setDonor((current) => ({
        ...current,
        is_available: updated.is_available,
      }));
    } catch (err) {
      setError(err.message || 'Unable to update availability.');
    }
  };

  // ---------------------------------------------------------
  // Simulate donor travelling to hospital
  // ---------------------------------------------------------
  const simulateArrival = (notif) => {
    const steps = 12;
    let step = 0;

    const startLat = Number(donor.latitude);
    const startLng = Number(donor.longitude);

    const destLat = Number(notif.hospital_lat);
    const destLng = Number(notif.hospital_lng);

    if (
      !Number.isFinite(startLat) ||
      !Number.isFinite(startLng) ||
      !Number.isFinite(destLat) ||
      !Number.isFinite(destLng)
    ) {
      setError('Location information is unavailable.');
      return;
    }

    // Prevent duplicate simulation for same request
    if (simulateTimers.current[notif.request_id]) {
      clearInterval(simulateTimers.current[notif.request_id]);
    }

    const timer = setInterval(async () => {
      step += 1;

      const fraction = step / steps;

      const lat =
        startLat + (destLat - startLat) * fraction;

      const lng =
        startLng + (destLng - startLng) * fraction;

      try {
        await api.updateVolunteerLocation(
          notif.request_id,
          lat,
          lng
        );
      } catch (err) {
        console.error(
          'Unable to update volunteer location:',
          err
        );
      }

      if (step >= steps) {
        clearInterval(timer);
        delete simulateTimers.current[notif.request_id];
      }
    }, 2000);

    simulateTimers.current[notif.request_id] = timer;
  };

  // ---------------------------------------------------------
  // Clear timers when component unmounts
  // ---------------------------------------------------------
  useEffect(() => {
    return () => {
      Object.values(simulateTimers.current).forEach((timer) => {
        clearInterval(timer);
      });

      simulateTimers.current = {};
    };
  }, []);

  // ---------------------------------------------------------
  // Login screen
  // ---------------------------------------------------------
  if (!donor) {
    return (
      <div className="max-w-sm mx-auto px-5 py-16">
        <h1 className="font-display font-bold text-xl text-ink mb-1 text-center">
          Donor Dashboard
        </h1>

        <p className="text-sm text-mute text-center mb-6">
          Enter your registered mobile number to continue.
        </p>

        <form onSubmit={lookup} className="space-y-3">
          <input
            value={phoneInput}
            onChange={(e) => setPhoneInput(e.target.value)}
            className="input"
            placeholder="9876543210"
            required
          />

          <button
            type="submit"
            disabled={busy}
            className="w-full bg-signal text-white font-semibold py-3 rounded-lg disabled:opacity-60"
          >
            {busy ? 'Looking up...' : 'Sign In'}
          </button>
        </form>

        {error && (
          <p className="text-alert text-sm text-center mt-3">
            {error}
          </p>
        )}

        <p className="text-center text-xs text-mute mt-6">
          Not registered?{' '}
          <Link
            to="/donor/register"
            className="text-alert font-medium"
          >
            Become a Donor
          </Link>
        </p>
      </div>
    );
  }

  // ---------------------------------------------------------
  // Filter notifications
  // ---------------------------------------------------------
  const filtered = notifications.filter((n) => {
    if (tab === 'Inbox') {
      return n.status === 'Sent';
    }

    if (tab === 'Accepted') {
      return n.status === 'Accepted';
    }

    if (tab === 'Completed') {
      return (
        n.status === 'Accepted' &&
        n.request_status === 'Donor Secured'
      );
    }

    if (tab === 'Declined') {
      return n.status === 'Declined';
    }

    if (tab === 'Missed') {
      return ['Expired', 'Cancelled'].includes(n.status);
    }

    return true;
  });

  // ---------------------------------------------------------
  // Main dashboard
  // ---------------------------------------------------------
  return (
    <div className="max-w-lg mx-auto px-5 py-10 space-y-6">

      {/* Push toast */}
      {pushToast && (
        <div className="bg-ink text-white rounded-xl p-4 text-sm flex items-center justify-between">
          <span>🔔 {pushToast}</span>

          <button
            onClick={() => setPushToast('')}
            className="text-white/60 hover:text-white ml-3"
          >
            ✕
          </button>
        </div>
      )}

      {/* Registration success */}
      {params.get('registered') && (
        <div className="bg-signal/10 border border-signal/30 rounded-xl p-5 text-center">
          <div className="text-2xl mb-1">❤️</div>

          <div className="font-display font-semibold text-signal">
            Thank you for registering!
          </div>

          <div className="text-xs text-mute mt-1">
            You can now receive compatible emergency blood requests.
          </div>
        </div>
      )}

      {/* Active emergency warning */}
      {donor.current_active_request_id && (
        <div className="bg-alert/10 border border-alert/20 rounded-xl p-4 text-center text-alert text-sm font-medium">
          🔴 You are currently committed to an active emergency.
          Other requests are on hold until you complete or withdraw
          from the current emergency.
        </div>
      )}

      {/* Donor profile */}
      <div className="bg-white border border-line rounded-xl p-5">

        <div className="flex items-center justify-between mb-4">
          <div>
            <div className="font-display font-bold text-lg text-ink">
              {donor.name}
            </div>

            <div className="text-xs text-mute">
              {donor.city ||
                donor.district ||
                'Location set'}
            </div>
          </div>

          <div className="text-2xl font-mono font-bold text-alert">
            {donor.blood_group}
          </div>
        </div>

        {/* Statistics */}
        <div className="grid grid-cols-3 gap-2 text-center mb-4">
          <Stat
            label="Requests"
            value={donor.total_requests_received}
          />

          <Stat
            label="Donations"
            value={donor.total_donations_completed}
          />

          <Stat
            label="Lives Helped"
            value={donor.total_donations_completed}
          />
        </div>

        {/* Donor information */}
        <div className="grid grid-cols-2 gap-3 text-xs text-mute mb-4">

          <div>
            Travel Radius:{' '}
            <span className="text-ink font-medium">
              {donor.travel_radius_km >= 9999
                ? 'Anywhere'
                : `${donor.travel_radius_km} km`}
            </span>
          </div>

          <div>
            Eligibility:{' '}
            <span
              className={`font-medium ${
                donor.eligibility?.isEligible
                  ? 'text-signal'
                  : 'text-alert'
              }`}
            >
              {donor.eligibility?.isEligible
                ? 'Eligible Now'
                : `From ${donor.eligibility?.nextEligibleDate || 'later'}`}
            </span>
          </div>
        </div>

        {/* Availability */}
        <button
          onClick={toggleAvailability}
          className={`w-full py-2.5 rounded-lg text-sm font-semibold ${
            donor.is_available
              ? 'bg-signal/10 text-signal'
              : 'bg-alert/10 text-alert'
          }`}
        >
          {donor.is_available
            ? '🟢 Available — Click to go Offline'
            : '🔴 Unavailable — Click to go Available'}
        </button>
      </div>

      {/* Tabs */}
      <div>
        <div className="flex gap-1 overflow-x-auto mb-3 text-xs font-medium">
          {TABS.map((tb) => (
            <button
              key={tb.key}
              onClick={() => setTab(tb.key)}
              className={`px-3 py-1.5 rounded-full whitespace-nowrap ${
                tab === tb.key
                  ? 'bg-ink text-white'
                  : 'bg-white border border-line text-mute'
              }`}
            >
              {tb.label}
            </button>
          ))}
        </div>

        {/* Empty state */}
        {filtered.length === 0 && (
          <p className="text-sm text-mute text-center py-8">
            Nothing here yet.
          </p>
        )}

        {/* Notifications */}
        <div className="space-y-3">

          {filtered.map((n) => (
            <div
              key={n.id}
              className="bg-white border border-line rounded-xl p-4"
            >

              <div className="flex items-center justify-between mb-1">
                <span className="font-mono text-xs text-mute">
                  {n.request_code}
                </span>

                <span className="text-xs font-mono text-alert">
                  {Number(n.distance_km) < 1
                    ? `${Math.round(
                        Number(n.distance_km) * 1000
                      )}m`
                    : `${n.distance_km}km`}
                </span>
              </div>

              <div className="text-sm text-ink font-medium">
                {n.patient_name} needs {n.blood_group}
                {' · '}
                {n.units_needed} unit(s)
              </div>

              <div className="text-xs text-mute mb-3">
                {n.hospital_name}
                {' · '}
                {n.emergency_type}
              </div>

              {/* Inbox actions */}
              {tab === 'Inbox' &&
                n.status === 'Sent' && (
                  <div className="flex gap-2">

                    <button
                      onClick={() => respond(n, true)}
                      className="flex-1 bg-signal text-white text-sm font-semibold py-2 rounded-lg"
                    >
                      Accept
                    </button>

                    <button
                      onClick={() => respond(n, false)}
                      className="flex-1 border border-line text-mute text-sm font-semibold py-2 rounded-lg"
                    >
                      Decline
                    </button>

                  </div>
                )}

              {/* Accepted actions */}
              {tab === 'Accepted' &&
                n.request_status !== 'Donor Secured' && (
                  <div className="flex gap-2">

                    <button
                      onClick={() => simulateArrival(n)}
                      className="flex-1 bg-ink text-white text-xs font-medium py-2 rounded-lg"
                    >
                      Simulate Arrival
                    </button>

                    <button
                      onClick={() => withdraw(n)}
                      className="flex-1 border border-alert/30 text-alert text-xs font-medium py-2 rounded-lg"
                    >
                      ✕ Withdraw
                    </button>

                  </div>
                )}

              {/* Completed */}
              {tab === 'Completed' &&
                n.request_status === 'Donor Secured' && (
                  <div className="text-xs text-signal font-medium">
                    ✅ Donation completed
                  </div>
                )}

              {/* Declined */}
              {tab === 'Declined' && (
                <div className="text-xs text-mute">
                  You declined this request.
                </div>
              )}

              {/* Missed */}
              {tab === 'Missed' && (
                <div className="text-xs text-alert">
                  This request is no longer available.
                </div>
              )}

            </div>
          ))}

        </div>
      </div>

      {/* Error */}
      {error && (
        <p className="text-alert text-sm text-center">
          {error}
        </p>
      )}

    </div>
  );
}

// ---------------------------------------------------------
// Statistics component
// ---------------------------------------------------------
function Stat({ label, value }) {
  return (
    <div className="bg-clinical rounded-lg py-2">
      <div className="font-display font-bold text-ink">
        {value ?? 0}
      </div>

      <div className="text-[10px] text-mute uppercase tracking-wide">
        {label}
      </div>
    </div>
  );
}