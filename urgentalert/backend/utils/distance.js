// ============================================================
// Distance utilities (Haversine formula)
// ============================================================

const EARTH_RADIUS_KM = 6371;

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

/** Great-circle distance in km between two lat/lng points */
function distanceKm(lat1, lon1, lat2, lon2) {
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

/**
 * Rough ETA in minutes assuming an average travel speed
 * (bike/auto in a town like Kovilpatti ~ 25 km/h, plus 1 min buffer)
 */
function estimateEtaMinutes(km, avgSpeedKmh = 25) {
  const minutes = (km / avgSpeedKmh) * 60;
  return Math.max(1, Math.round(minutes + 1));
}

module.exports = { distanceKm, estimateEtaMinutes };
