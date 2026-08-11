import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import LocationPicker from '../components/LocationPicker.jsx';

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const RADIUS_OPTIONS = [
  { label: '5 km', value: 5 },
  { label: '10 km', value: 10 },
  { label: '20 km', value: 20 },
  { label: 'Anywhere', value: 9999 },
];

const initialForm = {
  name: '', age: '', gender: 'Male', bloodGroup: 'O+',
  phone: '', alternatePhone: '', email: '',
  travelRadiusKm: 10, weightKg: '', isHealthy: true, illness: 'None',
  donatedRecently: 'No', lastDonatedAt: '',
  notifySms: true, notifyPush: true, notifyWhatsapp: false,
  consentGiven: false, consentShare: false,
  latitude: null, longitude: null,
};

export default function DonorRegister() {
  const navigate = useNavigate();
  const [form, setForm] = useState(initialForm);
  const [place, setPlace] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const update = (key) => (e) => {
    const val = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [key]: val }));
  };

  const handleLocate = (latitude, longitude, geo) => {
    setForm((f) => ({ ...f, latitude, longitude }));
    setPlace(geo);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.latitude || !form.longitude) return setError('Please share your location first.');
    if (!form.consentGiven) return setError('Please agree to receive emergency requests to continue.');

    setSubmitting(true);
    setError('');
    try {
      const donor = await api.registerDonor({
        ...form,
        city: place?.city, district: place?.district, state: place?.state, pincode: place?.pincode,
        lastDonatedAt: form.donatedRecently === 'Yes' ? form.lastDonatedAt : null,
      });
      navigate(`/donor?id=${donor.id}&registered=1`);
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-5 py-10">
      <h1 className="font-display font-bold text-2xl text-ink mb-1">Become a Donor</h1>
      <p className="text-sm text-mute mb-6">Register once. We'll only alert you for compatible, nearby emergencies.</p>

      <form onSubmit={handleSubmit} className="bg-white border border-line rounded-xl p-6 space-y-6">

        <Section title="👤 Personal Details">
          <Field label="Full Name"><input required value={form.name} onChange={update('name')} className="input" /></Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Age"><input type="number" min="18" value={form.age} onChange={update('age')} className="input" /></Field>
            <Field label="Gender">
              <select value={form.gender} onChange={update('gender')} className="input">
                <option>Male</option><option>Female</option><option>Other</option>
              </select>
            </Field>
          </div>
          <Field label="Blood Group">
            <select value={form.bloodGroup} onChange={update('bloodGroup')} className="input">
              {BLOOD_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </Field>
        </Section>

        <Section title="📞 Contact Details">
          <Field label="Mobile Number"><input required value={form.phone} onChange={update('phone')} className="input" placeholder="9876543210" /></Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Alternate Number (optional)"><input value={form.alternatePhone} onChange={update('alternatePhone')} className="input" /></Field>
            <Field label="Email (optional)"><input type="email" value={form.email} onChange={update('email')} className="input" /></Field>
          </div>
        </Section>

        <Section title="📍 Location Details">
          <LocationPicker latitude={form.latitude} longitude={form.longitude} place={place} onLocate={handleLocate} accent="signal" />
        </Section>

        <Section title="🩸 Donation Details">
          <Field label="Last donated within 3 months?">
            <div className="flex gap-3">
              {['No', 'Yes'].map((opt) => (
                <button type="button" key={opt}
                  onClick={() => setForm((f) => ({ ...f, donatedRecently: opt }))}
                  className={`flex-1 py-2 rounded-lg text-sm font-medium border ${form.donatedRecently === opt ? 'bg-ink text-white border-ink' : 'border-line text-mute'}`}>
                  {opt}
                </button>
              ))}
            </div>
          </Field>
          {form.donatedRecently === 'Yes' && (
            <Field label="Last Donation Date">
              <input type="date" value={form.lastDonatedAt} onChange={update('lastDonatedAt')} className="input" />
            </Field>
          )}
        </Section>

        <Section title="🩺 Basic Health Details">
          <Field label="Weight (kg)"><input type="number" min="40" value={form.weightKg} onChange={update('weightKg')} className="input" /></Field>
          <Field label="Currently healthy?">
            <div className="flex gap-3">
              {[true, false].map((v) => (
                <button type="button" key={String(v)}
                  onClick={() => setForm((f) => ({ ...f, isHealthy: v }))}
                  className={`flex-1 py-2 rounded-lg text-sm font-medium border ${form.isHealthy === v ? 'bg-ink text-white border-ink' : 'border-line text-mute'}`}>
                  {v ? 'Yes' : 'No'}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Any serious illness?">
            <select value={form.illness} onChange={update('illness')} className="input">
              <option>None</option><option>Diabetes</option><option>Heart Disease</option><option>Other</option>
            </select>
          </Field>
        </Section>

        <Section title="📲 Notification Preferences">
          <div className="flex flex-col gap-2 text-sm text-ink">
            <label className="flex items-center gap-2"><input type="checkbox" checked={form.notifySms} onChange={update('notifySms')} /> SMS</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={form.notifyPush} onChange={update('notifyPush')} /> Push Notification</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={form.notifyWhatsapp} onChange={update('notifyWhatsapp')} /> WhatsApp</label>
          </div>
        </Section>

        <Section title="🚗 Travel Radius">
          <Field label="Maximum distance you're willing to travel">
            <div className="grid grid-cols-4 gap-2">
              {RADIUS_OPTIONS.map((r) => (
                <button type="button" key={r.value}
                  onClick={() => setForm((f) => ({ ...f, travelRadiusKm: r.value }))}
                  className={`py-2 rounded-lg text-xs font-medium border ${form.travelRadiusKm === r.value ? 'bg-signal text-white border-signal' : 'border-line text-mute'}`}>
                  {r.label}
                </button>
              ))}
            </div>
          </Field>
        </Section>

        <Section title="🔒 Privacy & Consent">
          <label className="flex items-start gap-2 text-xs text-mute">
            <input type="checkbox" checked={form.consentGiven} onChange={update('consentGiven')} className="mt-0.5" />
            I agree to receive emergency blood donation requests.
          </label>
          <label className="flex items-start gap-2 text-xs text-mute">
            <input type="checkbox" checked={form.consentShare} onChange={update('consentShare')} className="mt-0.5" />
            My contact details will only be shared after I accept an emergency request.
          </label>
        </Section>

        {error && <p className="text-alert text-sm">{error}</p>}

        <button type="submit" disabled={submitting}
          className="w-full bg-signal hover:opacity-90 disabled:opacity-60 text-white font-semibold py-4 rounded-lg transition-colors">
          {submitting ? 'Registering...' : 'Register as Donor'}
        </button>
      </form>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div className="space-y-4">
      <div className="font-display font-semibold text-sm text-ink border-b border-line pb-2">{title}</div>
      {children}
    </div>
  );
}
function Field({ label, children }) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-mute uppercase tracking-wide mb-1 block">{label}</span>
      {children}
    </label>
  );
}
