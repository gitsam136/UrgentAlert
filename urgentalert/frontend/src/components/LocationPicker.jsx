import React, { useState } from 'react';
import { reverseGeocode } from '../geocode';
import LocationCard from './LocationCard.jsx';

// Real-ish coordinates spread across the Kovilpatti - Thoothukudi corridor,
// handy for testing the matching engine without everyone needing to be
// physically in different places.
export const PRESET_LOCATIONS = [
  { label: 'Kovilpatti Bus Stand', lat: 9.1745, lng: 77.8770 },
  { label: 'Kovilpatti - VOC Nagar', lat: 9.1750, lng: 77.8800 },
  { label: 'Ettayapuram (~10km)', lat: 9.1167, lng: 77.9500 },
  { label: 'Kayathar (~18km)', lat: 8.9700, lng: 77.8100 },
  { label: 'Thoothukudi Town (~60km)', lat: 8.7642, lng: 78.1348 },
];

export default function LocationPicker({ latitude, longitude, place, onLocate, accent = 'alert' }) {
  const [manualOpen, setManualOpen] = useState(false);
  const [manualLat, setManualLat] = useState(latitude || '');
  const [manualLng, setManualLng] = useState(longitude || '');
  const [locating, setLocating] = useState(false);
  const [busy, setBusy] = useState(false);

  const applyCoords = async (lat, lng) => {
    setBusy(true);
    const geo = await reverseGeocode(lat, lng);
    onLocate(lat, lng, geo);
    setBusy(false);
  };

  const useGps = () => {
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        await applyCoords(pos.coords.latitude, pos.coords.longitude);
        setLocating(false);
      },
      () => setLocating(false)
    );
  };

  const useManual = async (e) => {
    e.preventDefault();
    if (!manualLat || !manualLng) return;
    await applyCoords(parseFloat(manualLat), parseFloat(manualLng));
  };

  const usePreset = async (p) => {
    setManualLat(p.lat);
    setManualLng(p.lng);
    await applyCoords(p.lat, p.lng);
  };

  const accentClass = accent === 'signal' ? 'hover:border-signal' : 'hover:border-alert';

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <button type="button" onClick={useGps}
          className={`flex-1 border border-line rounded-lg py-3 text-sm font-medium text-ink ${accentClass} transition-colors`}>
          📍 {locating ? 'Detecting...' : latitude ? 'Update GPS Location' : 'Use My Current Location'}
        </button>
        <button type="button" onClick={() => setManualOpen((v) => !v)}
          className="border border-line rounded-lg px-4 text-sm font-medium text-mute hover:border-ink transition-colors">
          ✏️ Manual
        </button>
      </div>

      {manualOpen && (
        <div className="border border-line rounded-lg p-3 space-y-3 bg-clinical">
          <div className="text-xs text-mute">Testing from the same room? Pick a different spot for each donor:</div>
          <div className="flex flex-wrap gap-2">
            {PRESET_LOCATIONS.map((p) => (
              <button type="button" key={p.label} onClick={() => usePreset(p)}
                className="text-xs border border-line bg-white rounded-full px-3 py-1.5 hover:border-alert transition-colors">
                {p.label}
              </button>
            ))}
          </div>
          <form onSubmit={useManual} className="flex gap-2 items-end">
            <label className="flex-1">
              <span className="text-[10px] text-mute uppercase">Latitude</span>
              <input value={manualLat} onChange={(e) => setManualLat(e.target.value)} className="input" placeholder="9.1745" />
            </label>
            <label className="flex-1">
              <span className="text-[10px] text-mute uppercase">Longitude</span>
              <input value={manualLng} onChange={(e) => setManualLng(e.target.value)} className="input" placeholder="77.8770" />
            </label>
            <button type="submit" disabled={busy} className="bg-ink text-white text-sm font-medium px-4 py-2.5 rounded-lg">
              {busy ? '...' : 'Set'}
            </button>
          </form>
        </div>
      )}

      {latitude && <LocationCard latitude={latitude} longitude={longitude} place={place} />}
    </div>
  );
}
