import React from 'react';

/**
 * Shows a "GPS Verified" location card with an embedded map preview.
 * Uses OpenStreetMap's embeddable iframe, which needs no API key -
 * a drop-in replacement for a Google Maps embed if you'd rather use that
 * (just swap the iframe src and add your Maps API key).
 */
export default function LocationCard({ latitude, longitude, place, title = 'Current Location Verified' }) {
  if (!latitude || !longitude) return null;

  const bbox = [longitude - 0.006, latitude - 0.006, longitude + 0.006, latitude + 0.006].join(',');
  const osmEmbedSrc = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${latitude},${longitude}`;
  const googleMapsLink = `https://www.google.com/maps?q=${latitude},${longitude}`;

  return (
    <div className="border border-line rounded-lg overflow-hidden bg-white">
      <div className="p-3 flex items-center justify-between border-b border-line">
        <span className="text-xs font-medium text-ink">📍 {title}</span>
        <span className="text-[10px] font-mono bg-signal/10 text-signal px-2 py-0.5 rounded-full">🟢 GPS Verified</span>
      </div>
      <iframe
        title="Location map preview"
        src={osmEmbedSrc}
        className="w-full h-40 border-0"
        loading="lazy"
      />
      <div className="p-3 text-xs text-mute space-y-0.5">
        {place?.area && <div>🏠 {place.area}</div>}
        {place?.city && <div>🏙️ {place.city}{place.district ? `, ${place.district}` : ''}</div>}
        {place?.state && <div>🗺️ {place.state} {place.pincode ? `- ${place.pincode}` : ''}</div>}
        <div className="font-mono text-[10px] text-mute/70 pt-1">
          Lat {latitude.toFixed(4)}, Lng {longitude.toFixed(4)}
        </div>
        <a href={googleMapsLink} target="_blank" rel="noreferrer" className="inline-block text-alert font-medium pt-1">
          View on Google Maps →
        </a>
      </div>
    </div>
  );
}
