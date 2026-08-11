import React from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup } from 'react-leaflet';

/**
 * Shows the hospital (blue marker) and every notified nearby donor
 * (red markers) on an OpenStreetMap/Leaflet map — no Google Maps API
 * key required. Click a red marker to see the donor's name, distance
 * and phone number.
 */
export default function NearbyDonorsMap({ hospital, donors }) {
  if (!hospital?.latitude || !hospital?.longitude) return null;
  const center = [hospital.latitude, hospital.longitude];

  return (
    <div className="rounded-xl overflow-hidden border border-line h-64">
      <MapContainer center={center} zoom={13} style={{ height: '100%', width: '100%' }} scrollWheelZoom={false}>
        <TileLayer
          attribution='&copy; OpenStreetMap contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {/* Hospital - blue marker */}
        <CircleMarker center={center} radius={9} pathOptions={{ color: '#14213D', fillColor: '#14213D', fillOpacity: 1 }}>
          <Popup>🏥 {hospital.name}</Popup>
        </CircleMarker>

        {/* Donors - red markers */}
        {donors?.filter((d) => d.latitude && d.longitude).map((d) => (
          <CircleMarker
            key={d.donor_id}
            center={[d.latitude, d.longitude]}
            radius={8}
            pathOptions={{ color: '#E63946', fillColor: '#E63946', fillOpacity: 0.9 }}
          >
            <Popup>
              <div className="text-sm">
                <div className="font-semibold">{d.name} ({d.blood_group})</div>
                <div>{d.distance_km < 1 ? `${Math.round(d.distance_km * 1000)}m away` : `${d.distance_km}km away`}</div>
                <div>📞 <a href={`tel:${d.phone}`}>{d.phone}</a></div>
              </div>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}
