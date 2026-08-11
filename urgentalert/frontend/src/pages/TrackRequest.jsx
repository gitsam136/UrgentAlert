import React, { useEffect, useState, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api';
import { socket } from '../socket';
import RadarSweep from '../components/RadarSweep.jsx';
import EmergencyTimeline from '../components/EmergencyTimeline.jsx';
import NearbyDonorsMap from '../components/NearbyDonorsMap.jsx';

export default function TrackRequest() {
  const { id } = useParams();
  const [request, setRequest] = useState(null);
  const [banks, setBanks] = useState(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(() => {
    api.getRequest(id).then(setRequest).catch(console.error).finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    refresh();
    socket.emit('join_request_room', id);

    const onStatus = () => refresh();
    const onDonorFound = () => refresh();
    const onTracking = () => refresh();
    const onFallback = (payload) => { if (payload.requestId === id) setBanks(payload.banks); };

    socket.on('status_update', onStatus);
    socket.on('donor_found', onDonorFound);
    socket.on('tracking_update', onTracking);
    socket.on('blood_bank_fallback', onFallback);

    return () => {
      socket.off('status_update', onStatus);
      socket.off('donor_found', onDonorFound);
      socket.off('tracking_update', onTracking);
      socket.off('blood_bank_fallback', onFallback);
    };
  }, [id, refresh]);

  if (loading) return <div className="text-center py-20 text-mute">Loading...</div>;
  if (!request) return <div className="text-center py-20 text-mute">Request not found.</div>;

  const isSearching = ['Urgent Need', 'Donor Found'].includes(request.status) && request.units_secured < request.units_needed;
  const isSecured = ['Blood Secured', 'Donor Secured'].includes(request.status);
  const isTracking = request.accepted_donor_id && request.volunteer_lat != null && request.status !== 'Donor Secured';
  const isCompleted = request.status === 'Donor Secured';

  return (
    <div className="max-w-lg mx-auto px-5 py-10 space-y-6">
      <div className="text-center">
        <div className="font-mono text-xs text-mute">{request.request_code}</div>
        <h1 className="font-display font-bold text-xl text-ink mt-1">{request.patient_name}</h1>
        <div className="text-sm text-mute">{request.blood_group} &middot; {request.units_needed} unit(s) &middot; {request.hospital_name}</div>
      </div>

      {isSearching && (
        <div className="bg-white border border-line rounded-xl p-8">
          <RadarSweep radiusKm={request.search_radius_km} label="Searching" />
          <p className="text-center text-sm text-mute mt-12">
            {request.units_secured > 0
              ? `${request.units_secured}/${request.units_needed} unit(s) secured. Still searching for the rest...`
              : 'Notifying nearby compatible donors...'}
          </p>
        </div>
      )}

      {request.nearby_donors?.length > 0 && !isCompleted && (
        <div className="bg-white border border-line rounded-xl p-5 space-y-4">
          <div>
            <div className="font-display font-semibold text-sm text-ink mb-1">Nearby Compatible Donors</div>
            <p className="text-xs text-mute mb-3">{request.nearby_donors.filter(d=>d.notification_status!=='Cancelled').length} donor(s) notified, sorted by distance.</p>
          </div>

          <NearbyDonorsMap
            hospital={{ latitude: request.latitude, longitude: request.longitude, name: request.hospital_name }}
            donors={request.nearby_donors.filter((d) => d.notification_status !== 'Cancelled')}
          />

          <ul className="divide-y divide-line">
            {request.nearby_donors.filter(d => d.notification_status !== 'Cancelled').map((d, i) => (
              <li key={i} className="py-2 flex items-center justify-between text-sm">
                <div>
                  <span className="font-medium text-ink">{d.name}</span>
                  <span className="text-mute"> &middot; {d.blood_group} &middot; {d.area || d.city || 'nearby'}</span>
                  <div className="text-xs text-mute">📞 <a href={`tel:${d.phone}`} className="text-alert font-medium">{d.phone}</a></div>
                </div>
                <div className="text-right">
                  <div className="font-mono text-xs text-ink">{d.distance_km < 1 ? `${Math.round(d.distance_km*1000)}m` : `${d.distance_km}km`}</div>
                  <StatusPill status={d.notification_status} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {request.accepted_donors?.length > 0 && (
        <div className="space-y-3">
          {request.status === 'Donor Found' && (
            <div className="bg-signal/10 border border-signal/30 rounded-xl p-4 text-center text-signal font-medium text-sm">
              Good news! A donor accepted your request.
            </div>
          )}
          {request.accepted_donors.map((d) => (
            <div key={d.id} className="bg-white border border-line rounded-xl p-5">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <div className="font-display font-semibold text-ink">{d.name}</div>
                  <div className="text-xs text-mute">{d.blood_group} &middot; {d.distance_km < 1 ? `${Math.round(d.distance_km*1000)}m away` : `${d.distance_km}km away`}</div>
                </div>
                {request.eta_minutes != null && (
                  <div className="text-right">
                    <div className="font-mono text-lg font-semibold text-alert">{request.eta_minutes} min</div>
                    <div className="text-[10px] text-mute uppercase tracking-wide">ETA</div>
                  </div>
                )}
              </div>
              <div className="flex gap-2">
                <a href={`tel:${d.phone}`} className="flex-1 text-center bg-ink text-white text-sm font-medium py-2.5 rounded-lg">📞 Call {d.phone}</a>
                <a href={`https://www.google.com/maps/dir/?api=1&destination=${request.latitude},${request.longitude}`} target="_blank" rel="noreferrer"
                  className="flex-1 text-center border border-line text-ink text-sm font-medium py-2.5 rounded-lg">🧭 Navigate</a>
              </div>
            </div>
          ))}

          {isTracking && (
            <div className="bg-white border border-line rounded-xl p-5">
              <div className="font-display font-semibold text-sm text-ink mb-2">Live Tracking</div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-mute">Distance to hospital</span>
                <span className="font-mono font-semibold text-ink">
                  {request.live_distance_km < 1 ? `${Math.round(request.live_distance_km*1000)}m` : `${request.live_distance_km}km`}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {banks && (
        <div className="bg-white border border-alert/30 rounded-xl p-5">
          <div className="font-display font-semibold text-sm text-alert mb-1">No donors nearby - Blood Bank Options</div>
          <ul className="divide-y divide-line mt-2">
            {banks.map((b) => (
              <li key={b.id} className="py-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-ink">{b.name}</span>
                  <span className="font-mono text-xs text-mute">{b.distance_km}km</span>
                </div>
                <div className="text-xs text-mute mb-2">{b.blood_group || request.blood_group}: {b.units_available} units available</div>
                <div className="flex gap-2">
                  {b.phone && <a href={`tel:${b.phone}`} className="flex-1 text-center bg-ink text-white text-xs font-medium py-2 rounded-lg">📞 Call</a>}
                  <a href={`https://www.google.com/maps/dir/?api=1&destination=${b.latitude},${b.longitude}`} target="_blank" rel="noreferrer"
                    className="flex-1 text-center border border-line text-xs font-medium py-2 rounded-lg">🧭 Directions</a>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {isCompleted && (
        <div className="bg-signal/10 border border-signal/30 rounded-xl p-6 text-center">
          <div className="text-2xl mb-2">✅</div>
          <div className="font-display font-semibold text-signal">Emergency Successfully Completed</div>
          <div className="text-xs text-mute mt-1">Blood donated. Notifications stopped.</div>
          {request.total_time_minutes != null && (
            <div className="mt-3 inline-flex items-center gap-2 bg-white border border-signal/30 rounded-full px-4 py-1.5">
              <span className="text-xs text-mute">Total Time</span>
              <span className="font-mono font-semibold text-signal">{request.total_time_minutes} min</span>
            </div>
          )}
        </div>
      )}

      <EmergencyTimeline request={request} />
    </div>
  );
}

function StatusPill({ status }) {
  const styles = {
    Sent: 'bg-alert/10 text-alert',
    Accepted: 'bg-signal/10 text-signal',
    Declined: 'bg-mute/10 text-mute',
    Expired: 'bg-mute/10 text-mute',
  };
  return <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${styles[status] || 'bg-mute/10 text-mute'}`}>{status}</span>;
}
