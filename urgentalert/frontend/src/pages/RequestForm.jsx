import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import LocationPicker from '../components/LocationPicker.jsx';

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const EMERGENCY_TYPES = ['Accident', 'Surgery', 'Delivery', 'ICU', 'Other'];
const RELATIONSHIPS = ['Father', 'Mother', 'Brother', 'Sister', 'Spouse', 'Friend', 'Other'];

const initialForm = {
  patientName: '', patientAge: '', patientGender: 'Male',
  bloodGroup: 'A+', unitsNeeded: 2, emergencyType: 'Accident',
  hospitalName: '', wardNumber: '', doctorName: '',
  requesterName: '', relationship: 'Brother', contactPhone: '', alternatePhone: '',
  priority: 'Critical',
  latitude: null, longitude: null,
};

export default function RequestForm() {
  const navigate = useNavigate();
  const [form, setForm] = useState(initialForm);
  const [place, setPlace] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const update = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const handleLocate = (latitude, longitude, geo) => {
    setForm((f) => ({ ...f, latitude, longitude }));
    setPlace(geo);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.latitude || !form.longitude) {
      setError('Please share the hospital location first.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const request = await api.createRequest({ ...form, area: place?.area, district: place?.district, state: place?.state });
      navigate(`/track/${request.id}`);
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-5 py-10">
      <h1 className="font-display font-bold text-2xl text-ink mb-1">Broadcast Emergency Request</h1>
      <p className="text-sm text-mute mb-6">Takes about a minute. This goes out to compatible, nearby donors immediately.</p>

      <form onSubmit={handleSubmit} className="bg-white border border-line rounded-xl p-6 space-y-6">

        <Section title="👤 Patient Details">
          <Field label="Patient Name">
            <input required value={form.patientName} onChange={update('patientName')} className="input" placeholder="Kishore" />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Age"><input type="number" min="0" value={form.patientAge} onChange={update('patientAge')} className="input" /></Field>
            <Field label="Gender">
              <select value={form.patientGender} onChange={update('patientGender')} className="input">
                <option>Male</option><option>Female</option><option>Other</option>
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Blood Group">
              <select value={form.bloodGroup} onChange={update('bloodGroup')} className="input">
                {BLOOD_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </Field>
            <Field label="Units Needed">
              <input type="number" min="1" value={form.unitsNeeded} onChange={update('unitsNeeded')} className="input" />
            </Field>
          </div>
          <Field label="Emergency Type">
            <select value={form.emergencyType} onChange={update('emergencyType')} className="input">
              {EMERGENCY_TYPES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </Field>
        </Section>

        <Section title="🏥 Hospital Details">
          <Field label="Hospital Name">
            <input required value={form.hospitalName} onChange={update('hospitalName')} className="input" placeholder="Government Hospital, Kovilpatti" />
          </Field>
          <Field label="Ward / ICU Number">
            <input value={form.wardNumber} onChange={update('wardNumber')} className="input" placeholder="Ward 4B" />
          </Field>
          <Field label="Doctor Name (optional)">
            <input value={form.doctorName} onChange={update('doctorName')} className="input" placeholder="Dr. John" />
          </Field>
        </Section>

        <Section title="📞 Requester Details">
          <Field label="Requester Name">
            <input value={form.requesterName} onChange={update('requesterName')} className="input" placeholder="Your name" />
          </Field>
          <Field label="Relationship to Patient">
            <select value={form.relationship} onChange={update('relationship')} className="input">
              {RELATIONSHIPS.map((r) => <option key={r}>{r}</option>)}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Mobile Number">
              <input required value={form.contactPhone} onChange={update('contactPhone')} className="input" placeholder="9876543210" />
            </Field>
            <Field label="Alternate Number (optional)">
              <input value={form.alternatePhone} onChange={update('alternatePhone')} className="input" />
            </Field>
          </div>
          <Field label="Priority">
            <select value={form.priority} onChange={update('priority')} className="input">
              <option>Critical</option><option>High</option><option>Normal</option>
            </select>
          </Field>
        </Section>

        <Section title="📍 Location">
          <LocationPicker latitude={form.latitude} longitude={form.longitude} place={place} onLocate={handleLocate} accent="alert" />
        </Section>

        {error && <p className="text-alert text-sm">{error}</p>}

        <button type="submit" disabled={submitting}
          className="w-full bg-alert hover:bg-alertDark disabled:opacity-60 text-white font-semibold py-4 rounded-lg transition-colors">
          {submitting ? 'Broadcasting...' : 'Broadcast Emergency Request'}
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
