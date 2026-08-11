const BASE = '/api';

async function handle(res) {
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return res.json();
}

export const api = {
  createRequest: (payload) =>
    fetch(`${BASE}/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).then(handle),

  getRequest: (id) => fetch(`${BASE}/requests/${id}`).then(handle),

  getRequestHistory: (phone) => fetch(`${BASE}/requests/history/${phone}`).then(handle),

  acceptRequest: (id, donorId) =>
    fetch(`${BASE}/requests/${id}/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ donorId }),
    }).then(handle),

  declineRequest: (id, donorId) =>
    fetch(`${BASE}/requests/${id}/decline`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ donorId }),
    }).then(handle),

  withdrawRequest: (id, donorId) =>
    fetch(`${BASE}/requests/${id}/withdraw`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ donorId }),
    }).then(handle),

  updateVolunteerLocation: (id, latitude, longitude) =>
    fetch(`${BASE}/requests/${id}/location`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ latitude, longitude }),
    }).then(handle),

  registerDonor: (payload) =>
    fetch(`${BASE}/donors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).then(handle),

  getDonorNotifications: (donorId) =>
    fetch(`${BASE}/donors/${donorId}/notifications`).then(handle),

  getDonor: (donorId) => fetch(`${BASE}/donors/${donorId}`).then(handle),

  getDonorByPhone: (phone) => fetch(`${BASE}/donors/by-phone/${phone}`).then(handle),

  setAvailability: (donorId, isAvailable) =>
    fetch(`${BASE}/donors/${donorId}/availability`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isAvailable }),
    }).then(handle),

  setTravelRadius: (donorId, travelRadiusKm) =>
    fetch(`${BASE}/donors/${donorId}/travel-radius`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ travelRadiusKm }),
    }).then(handle),

  saveFcmToken: (donorId, fcmToken) =>
    fetch(`${BASE}/donors/${donorId}/fcm-token`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fcmToken }),
    }).then(handle),

  getBloodBanks: () => fetch(`${BASE}/blood-banks`).then(handle),

  getStats: () => fetch(`${BASE}/stats`).then(handle),
};