import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';

function buildStats(s) {
  if (!s) return null;
  return [
    { icon: <UsersIcon />, value: `${s.activeDonors}`, label: 'Active Donors' },
    { icon: <DropIcon small />, value: `${s.requestsFulfilled}`, label: 'Requests Fulfilled' },
    { icon: <HospitalIcon />, value: `${s.partnerHospitals}`, label: 'Partner Hospitals' },
    { icon: <ShieldIcon />, value: s.successRate != null ? `${s.successRate}%` : '—', label: 'Success Rate' },
  ];
}

const STEPS = [
  { icon: <FormIcon />, title: 'Submit Request', desc: 'Fill in patient, blood group, hospital & location details.' },
  { icon: <TargetIcon />, title: 'We Find Donors', desc: 'We match compatible donors within your selected radius.' },
  { icon: <BellIcon />, title: 'Donors Get Alerted', desc: 'Nearest eligible donors are notified instantly.' },
  { icon: <PersonIcon />, title: 'Donor Accepts', desc: 'The first available donor accepts your request.' },
  { icon: <HeartIcon />, title: 'You Get Help', desc: 'Donor reaches the hospital and help is delivered.' },
];

export default function Home() {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    api.getStats().then(setStats).catch(console.error);
  }, []);

  const displayStats = buildStats(stats);
  return (
    <div>
      {/* Hero */}
      <section className="bg-[#FDF3F2]">
        <div className="max-w-6xl mx-auto px-5 py-16 grid md:grid-cols-2 gap-12 items-center">
          <div>
            <div className="flex items-center gap-1.5 text-alert text-xs font-mono font-semibold tracking-wider mb-4">
              <PulseIcon /> REAL TIME. LOCAL. LIFE SAVING.
            </div>
            <h1 className="font-display text-4xl md:text-[2.75rem] font-bold text-ink leading-tight mb-5">
              When every second<br />matters, we connect<br /><span className="text-alert">you to lifesavers.</span>
            </h1>
            <p className="text-mute leading-relaxed mb-7 max-w-md">
              UrgentAlert instantly notifies nearby, compatible blood donors when you
              need help the most. No delays. No chaos. Just action.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 mb-8">
              <Link to="/request"
                className="inline-flex items-center justify-center gap-2 bg-alert hover:bg-alertDark text-white font-semibold px-6 py-3.5 rounded-xl transition-colors shadow-lg shadow-alert/20">
                <DropIcon small light /> I Need Blood — Request Now
              </Link>
              <Link to="/donor/register"
                className="inline-flex items-center justify-center gap-2 border border-line bg-white hover:border-alert text-ink font-semibold px-6 py-3.5 rounded-xl transition-colors">
                <HeartOutlineIcon /> Register as a Donor
              </Link>
            </div>

            <div className="flex flex-wrap gap-8">
              <Bullet icon={<BoltIcon />} title="Fast Matching" desc="Get notified in seconds" />
              <Bullet icon={<ShieldIcon small />} title="Verified & Secure" desc="Your data is safe with us" />
            </div>
          </div>

          <HeroIllustration />
        </div>
      </section>

      {/* Stats bar - real live counts from the database, no placeholder numbers */}
      <div className="max-w-6xl mx-auto px-5 -mt-8 relative z-10">
        <div className="bg-white border border-line rounded-2xl shadow-sm grid grid-cols-2 md:grid-cols-4 divide-x divide-line">
          {(displayStats || Array.from({ length: 4 })).map((s, i) => (
            <div key={s?.label || i} className="flex items-center gap-3 px-6 py-5">
              <div className="w-10 h-10 rounded-full bg-alert/10 text-alert flex items-center justify-center flex-shrink-0">
                {s ? s.icon : <span className="w-4 h-4 rounded-full border-2 border-alert/30 border-t-alert animate-spin" />}
              </div>
              <div>
                <div className="font-display font-bold text-ink text-lg leading-none">{s ? s.value : '—'}</div>
                <div className="text-xs text-mute mt-1">{s ? s.label : 'Loading...'}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* How it works */}
      <section className="max-w-6xl mx-auto px-5 py-16">
        <div className="text-center mb-10">
          <h2 className="font-display text-2xl md:text-3xl font-bold text-ink">
            How Urgent<span className="text-alert">Alert</span> Works
          </h2>
          <p className="text-mute text-sm mt-2">Simple steps that save lives</p>
        </div>

        <div className="grid md:grid-cols-5 gap-4 relative">
          {STEPS.map((s, i) => (
            <div key={s.title} className="relative">
              <div className="bg-white border border-line rounded-xl p-5 text-center h-full">
                <div className="relative w-12 h-12 mx-auto mb-4">
                  <div className="w-12 h-12 rounded-xl bg-alert text-white flex items-center justify-center">
                    {s.icon}
                  </div>
                  <div className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-ink text-white text-[10px] font-bold flex items-center justify-center">
                    {i + 1}
                  </div>
                </div>
                <div className="font-display font-semibold text-ink text-sm mb-1">{s.title}</div>
                <div className="text-xs text-mute leading-relaxed">{s.desc}</div>
              </div>
              {i < STEPS.length - 1 && (
                <div className="hidden md:block absolute top-1/2 -right-4 w-4 border-t-2 border-dashed border-line" />
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Privacy banner */}
      <div className="max-w-6xl mx-auto px-5 pb-16">
        <div className="bg-[#FDF3F2] border border-alert/10 rounded-xl px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-sm text-ink">
            <span className="w-8 h-8 rounded-full bg-alert/10 text-alert flex items-center justify-center flex-shrink-0">
              <ShieldIcon small />
            </span>
            Your privacy is our priority. We share your contact only with donors who accept your request.
          </div>
          <a href="#" className="text-alert text-sm font-semibold whitespace-nowrap hover:underline">
            Learn more about privacy →
          </a>
        </div>
      </div>
    </div>
  );
}

function Bullet({ icon, title, desc }) {
  return (
    <div className="flex items-center gap-3">
      <div className="w-9 h-9 rounded-full bg-alert/10 text-alert flex items-center justify-center flex-shrink-0">{icon}</div>
      <div>
        <div className="text-sm font-semibold text-ink">{title}</div>
        <div className="text-xs text-mute">{desc}</div>
      </div>
    </div>
  );
}

/** Hero illustration: central blood-drop pin surrounded by donor avatars, connected by dashed lines,
    with a live "urgent request" card - matches the app's real data shape (blood group, hospital, distance). */
function HeroIllustration() {
  const avatars = [
    { cx: 60, cy: 60 },
    { cx: 340, cy: 60 },
    { cx: 60, cy: 300 },
    { cx: 340, cy: 300 },
  ];
  return (
    <div className="relative">
      <svg viewBox="0 0 400 360" className="w-full max-w-md mx-auto" xmlns="http://www.w3.org/2000/svg">
        <circle cx="200" cy="180" r="170" fill="#E63946" opacity="0.04" />
        <circle cx="200" cy="180" r="110" fill="#E63946" opacity="0.06" />
        <circle cx="200" cy="180" r="60" fill="#E63946" opacity="0.08" />

        {avatars.map((a, i) => (
          <line key={i} x1={a.cx} y1={a.cy} x2="200" y2="180" stroke="#E63946" strokeOpacity="0.35" strokeWidth="1.5" strokeDasharray="4 4" />
        ))}

        {avatars.map((a, i) => (
          <g key={i} transform={`translate(${a.cx - 26},${a.cy - 26})`}>
            <circle cx="26" cy="26" r="26" fill="white" stroke="#E2E5EA" strokeWidth="2" />
            <circle cx="26" cy="26" r="21" fill="#FDF3F2" />
            <PersonSilhouette />
            <circle cx="44" cy="44" r="6" fill="#2A9D8F" stroke="white" strokeWidth="2" />
          </g>
        ))}

        {/* central pin */}
        <g transform="translate(178,140)">
          <path d="M22 0C10 0 0 10 0 22c0 16 22 38 22 38s22-22 22-38C44 10 34 0 22 0z" fill="#E63946" />
          <circle cx="22" cy="21" r="9" fill="white" />
        </g>
      </svg>

      {/* urgent request card */}
      <div className="absolute left-1/2 -translate-x-1/2 bottom-0 bg-white border border-line rounded-xl shadow-lg p-4 w-64">
        <div className="flex items-center justify-between mb-2">
          <span className="inline-flex items-center gap-1 text-alert font-mono text-sm font-bold">
            <DropIcon small /> A+ &middot; 2 Units
          </span>
          <span className="bg-alert text-white text-[10px] font-bold px-2 py-0.5 rounded">URGENT</span>
        </div>
        <div className="text-sm font-semibold text-ink mb-1">Govt. Hospital, Kovilpatti</div>
        <div className="text-xs text-mute flex items-center gap-1 mb-1">📍 5.6 km away</div>
        <div className="text-[11px] text-mute">Request just now</div>
      </div>
    </div>
  );
}

// ---- small inline icons (no external assets / stock photos needed) ----
function PulseIcon() { return <span>❤️‍🩹</span>; }
function DropIcon({ small, light }) {
  const size = small ? 14 : 18;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={light ? '#fff' : 'currentColor'}>
      <path d="M12 2C12 2 4 12 4 17a8 8 0 0016 0c0-5-8-15-8-15z" />
    </svg>
  );
}
function HeartOutlineIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="#E63946">
      <path d="M12 21s-7.5-4.6-10-9.3C.6 8.4 2.4 5 6 5c2 0 3.5 1 4.5 2.5C11.5 6 13 5 15 5c3.6 0 5.4 3.4 4 6.7C19.5 16.4 12 21 12 21z" />
    </svg>
  );
}
function BoltIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L3 14h7l-1 8 11-14h-7l1-6z" /></svg>;
}
function ShieldIcon({ small }) {
  const s = small ? 16 : 18;
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2l8 3v6c0 5-3.4 8.7-8 11-4.6-2.3-8-6-8-11V5l8-3z" />
    </svg>
  );
}
function UsersIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <circle cx="9" cy="8" r="3.2" /><circle cx="17" cy="9" r="2.5" opacity="0.6" />
      <path d="M2 20c0-3.5 3-6 7-6s7 2.5 7 6z" /><path d="M15 14.3c2.8.4 4.8 2.5 5 5.7h-3.3" opacity="0.6" />
    </svg>
  );
}
function HospitalIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <path d="M4 21V6a1 1 0 011-1h5V3h4v2h5a1 1 0 011 1v15h-6v-5h-4v5H4z" />
      <path fill="#fff" d="M11 8h2v2h2v2h-2v2h-2v-2H9V10h2z" />
    </svg>
  );
}
function FormIcon() { return <svg width="20" height="20" viewBox="0 0 24 24" fill="white"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6z" opacity="0.9" /><path d="M14 2v6h6" fill="none" stroke="#E63946" strokeWidth="2" /><path d="M8 13h8M8 17h5" stroke="#E63946" strokeWidth="1.5" /></svg>; }
function TargetIcon() { return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2"><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.2" fill="white" /></svg>; }
function BellIcon() { return <svg width="20" height="20" viewBox="0 0 24 24" fill="white"><path d="M12 2a5 5 0 00-5 5v3c0 2-1 3-1 4h12c0-1-1-2-1-4V7a5 5 0 00-5-5z" /><circle cx="12" cy="20" r="1.8" /></svg>; }
function PersonIcon() { return <svg width="20" height="20" viewBox="0 0 24 24" fill="white"><circle cx="12" cy="8" r="4" /><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7z" /></svg>; }
function HeartIcon() { return <svg width="20" height="20" viewBox="0 0 24 24" fill="white"><path d="M12 21s-7.5-4.6-10-9.3C.6 8.4 2.4 5 6 5c2 0 3.5 1 4.5 2.5C11.5 6 13 5 15 5c3.6 0 5.4 3.4 4 6.7C19.5 16.4 12 21 12 21z" /></svg>; }
function PersonSilhouette() {
  return (
    <g fill="#E63946" opacity="0.55">
      <circle cx="26" cy="20" r="7" />
      <path d="M12 42c0-8 6-13 14-13s14 5 14 13z" />
    </g>
  );
}