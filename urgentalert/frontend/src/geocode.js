/**
 * Reverse geocode lat/lng into a human address using OpenStreetMap's
 * free Nominatim API (no API key needed - unlike Google Maps Geocoding).
 */
export async function reverseGeocode(latitude, longitude) {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=16&addressdetails=1`,
      { headers: { Accept: 'application/json' } }
    );
    if (!res.ok) throw new Error('Reverse geocoding failed');
    const data = await res.json();
    const a = data.address || {};
    return {
      label: data.display_name || '',
      area: a.suburb || a.neighbourhood || a.village || a.town || '',
      city: a.city || a.town || a.municipality || '',
      district: a.state_district || a.county || '',
      state: a.state || '',
      pincode: a.postcode || '',
    };
  } catch (err) {
    // Non-fatal: the request can still proceed with just lat/lng
    return { label: '', area: '', city: '', district: '', state: '', pincode: '' };
  }
}
