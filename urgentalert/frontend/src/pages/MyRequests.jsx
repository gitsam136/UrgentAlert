import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';

const STATUS_STYLES = {
  'Urgent Need': 'bg-alert/10 text-alert',
  'Donor Found': 'bg-alert/10 text-alert',
  'Blood Secured': 'bg-signal/10 text-signal',
  'Donor Secured': 'bg-signal/10 text-signal',
  'Searching Blood Banks': 'bg-mute/10 text-mute',
  'Closed': 'bg-mute/10 text-mute',
  'Unfulfilled': 'bg-mute/10 text-mute',
};

export default function MyRequests() {
  const [phoneInput, setPhoneInput] = useState('');
  const [requests, setRequests] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const lookup = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await api.getRequestHistory(phoneInput.trim());
      setRequests(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const isActive = (status) => ['Urgent Need', 'Donor Found', 'Searching Blood Banks'].includes(status);
  const isCompleted = (status) => ['Blood Secured', 'Donor Secured'].includes(status);

  const active = requests?.filter((r) => isActive(r.status)) || [];
  const completed = requests?.filter((r) => isCompleted(r.status)) || [];
  const cancelled = requests?.filter((r) => !isActive(r.status) && !isCompleted(r.status)) || [];

  return (
    <div className="max-w-lg mx-auto px-5 py-10">
      <h1 className="font-display font-bold text-xl text-ink mb-1 text-center">My Requests</h1>
      <p className="text-sm text-mute text-center mb-6">Enter the mobile number you used when requesting blood.</p>

      <form onSubmit={lookup} className="flex gap-2 mb-8">
        <input value={phoneInput} onChange={(e) => setPhoneInput(e.target.value)} className="input" placeholder="9876543210" required />
        <button disabled={busy} className="bg-alert text-white font-semibold px-5 rounded-lg whitespace-nowrap">
          {busy ? '...' : 'Look Up'}
        </button>
      </form>

      {error && <p className="text-alert text-sm text-center mb-4">{error}</p>}

      {requests && requests.length === 0 && (
        <p className="text-sm text-mute text-center py-8">No requests found for this number.</p>
      )}

      {requests && requests.length > 0 && (
        <div className="space-y-6">
          {active.length > 0 && <RequestGroup title="Active Requests" items={active} />}
          {completed.length > 0 && <RequestGroup title="Completed Requests" items={completed} />}
          {cancelled.length > 0 && <RequestGroup title="Other" items={cancelled} />}
        </div>
      )}
    </div>
  );
}

function RequestGroup({ title, items }) {
  return (
    <div>
      <div className="font-display font-semibold text-sm text-ink mb-2">{title}</div>
      <div className="space-y-3">
        {items.map((r) => (
          <Link key={r.id} to={`/track/${r.id}`}
            className="block bg-white border border-line rounded-xl p-4 hover:border-alert transition-colors">
            <div className="flex items-center justify-between mb-1">
              <span className="font-mono text-xs text-mute">{r.request_code}</span>
              <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${STATUS_STYLES[r.status] || 'bg-mute/10 text-mute'}`}>
                {r.status}
              </span>
            </div>
            <div className="text-sm text-ink font-medium">{r.patient_name} &middot; {r.blood_group} &middot; {r.units_needed} unit(s)</div>
            <div className="text-xs text-mute">{r.hospital_name}{r.donor_name ? ` · Donor: ${r.donor_name}` : ''}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}
