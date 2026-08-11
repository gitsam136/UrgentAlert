import React from 'react';

const MILESTONES = [
  { key: 'created', label: 'Request Created' },
  { key: 'gps', label: 'GPS Location Verified' },
  { key: 'compatible', label: 'Compatible Donors Found' },
  { key: 'notified', label: 'Notifications Sent' },
  { key: 'accepted', label: 'Donor Accepted' },
  { key: 'secured', label: 'Blood Secured' },
  { key: 'onway', label: 'Donor On The Way' },
  { key: 'reached', label: 'Donor Reached Hospital' },
  { key: 'completed', label: 'Emergency Completed' },
];

function computeReachedIndex(request) {
  if (!request) return 0;
  if (request.status === 'Donor Secured') return 8;
  if (request.volunteer_lat != null) return 6;
  if (request.status === 'Blood Secured') return 5;
  if (request.units_secured > 0) return 4;
  if (request.activity_log?.some((l) => l.note?.includes('Notified'))) return 3;
  return 2; // created + GPS verified happen synchronously on submit
}

export default function EmergencyTimeline({ request }) {
  const reachedIndex = computeReachedIndex(request);

  return (
    <div className="bg-white border border-line rounded-xl p-5">
      <div className="font-display font-semibold text-sm text-ink mb-4">Emergency Timeline</div>
      <ol className="space-y-3">
        {MILESTONES.map((m, i) => {
          const done = i <= reachedIndex;
          return (
            <li key={m.key} className="flex items-center gap-3">
              <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] flex-shrink-0 ${done ? 'bg-signal text-white' : 'bg-line text-mute'}`}>
                {done ? '✓' : i + 1}
              </span>
              <span className={`text-sm ${done ? 'text-ink font-medium' : 'text-mute'}`}>{m.label}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
