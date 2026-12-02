let memoryToken = null;

export function setAuthToken(token) {
  memoryToken = token || null;
}

export function getAuthToken() {
  return memoryToken;
}

async function request(path, options = {}) {
  const headers = {
    'X-Requested-With': 'XMLHttpRequest',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(memoryToken ? { Authorization: `Bearer ${memoryToken}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text || 'Unexpected server response' };
  }

  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export const api = {
  health: () => request('/api/health'),

  // Auth
  register: (body) => request('/api/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  login: (body) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  me: () => request('/api/auth/me'),
  forgotPassword: (email) =>
    request('/api/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),
  resetPassword: (body) =>
    request('/api/auth/reset-password', { method: 'POST', body: JSON.stringify(body) }),
  updateProfile: (body) =>
    request('/api/auth/profile', { method: 'PUT', body: JSON.stringify(body) }),
  changePassword: (body) =>
    request('/api/auth/change-password', { method: 'POST', body: JSON.stringify(body) }),
  deleteAccount: () => request('/api/auth/account', { method: 'DELETE' }),

  // Trips & Itinerary
  listTrips: () => request('/api/trips'),
  getTrip: (id) => request(`/api/trips/${encodeURIComponent(id)}`),
  getSharedTrip: (shareId) => request(`/api/trips/shared/${encodeURIComponent(shareId)}`),
  saveTrip: (trip) => request('/api/trips', { method: 'POST', body: JSON.stringify(trip) }),
  updateTrip: (id, body) =>
    request(`/api/trips/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteTrip: (id) => request(`/api/trips/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  submitFeedback: (body) =>
    request('/api/trips/feedback', { method: 'POST', body: JSON.stringify(body) }),
  generateItinerary: (body) =>
    request('/api/itinerary/generate', { method: 'POST', body: JSON.stringify(body) }),
  async streamItinerary(body, { onProgress, onDay, onComplete, onError }) {
    const res = await fetch('/api/itinerary/stream', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        ...(memoryToken ? { Authorization: `Bearer ${memoryToken}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Itinerary stream failed');
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() || '';
      for (const block of blocks) {
        if (!block.startsWith('data: ')) continue;
        try {
          const payload = JSON.parse(block.slice(6));
          if (payload.stage === 'error') {
            onError?.(payload.error || 'Stream error');
            return;
          }
          if (payload.progress != null || payload.message) {
            onProgress?.(payload);
          }
          if (payload.stage === 'day' && payload.day) {
            onDay?.(payload.day, payload.dayIndex, payload.totalDays);
          }
          if (payload.stage === 'complete' && payload.itinerary) {
            onComplete?.(payload.itinerary);
          }
        } catch {
          // ignore partial JSON chunk
        }
      }
    }
  },
  refineItinerary: (body) =>
    request('/api/itinerary/refine', { method: 'POST', body: JSON.stringify(body) }),
  generatePackingList: (body) =>
    request('/api/itinerary/packing-list', { method: 'POST', body: JSON.stringify(body) }),
  replaceActivity: (body) =>
    request('/api/itinerary/replace-activity', { method: 'POST', body: JSON.stringify(body) }),

  // Budget
  listBudgets: () => request('/api/budget'),
  getBudget: (tripId) => request(`/api/budget/${encodeURIComponent(tripId)}`),
  updateBudget: (tripId, body) =>
    request(`/api/budget/${encodeURIComponent(tripId)}`, { method: 'PUT', body: JSON.stringify(body) }),
  addExpense: (tripId, body) =>
    request(`/api/budget/${encodeURIComponent(tripId)}/expenses`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateExpense: (tripId, expenseId, body) =>
    request(`/api/budget/${encodeURIComponent(tripId)}/expenses/${encodeURIComponent(expenseId)}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  deleteExpense: (tripId, expenseId) =>
    request(`/api/budget/${encodeURIComponent(tripId)}/expenses/${encodeURIComponent(expenseId)}`, {
      method: 'DELETE',
    }),
  optimizeBudget: (tripId) =>
    request(`/api/budget/${encodeURIComponent(tripId)}/optimize`, { method: 'POST' }),

  // Hotels
  searchHotels: (params) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/hotels/search?${qs}`);
  },
  getSavedHotels: () => request('/api/hotels/saved'),
  toggleSaveHotel: (hotel) =>
    request('/api/hotels/save', { method: 'POST', body: JSON.stringify({ hotel }) }),

  // Places, Destination Detail, FX & Weather
  getCatalogDestinations: () => request('/api/places/catalog-destinations'),
  getDestinationDetail: (destination) =>
    request(`/api/places/destination-detail?destination=${encodeURIComponent(destination)}`),
  convertCurrency: (from, to, amount) =>
    request(
      `/api/places/currency?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&amount=${encodeURIComponent(amount)}`
    ),
  getWeather: (destination) =>
    request(`/api/places/weather?destination=${encodeURIComponent(destination)}`),
  getSightseeing: (destination) =>
    request(`/api/places/sightseeing?destination=${encodeURIComponent(destination)}`),
  getLocalPlaces: (destination, type, wheelchair = false) =>
    request(
      `/api/places/local?destination=${encodeURIComponent(destination)}&type=${encodeURIComponent(type)}&wheelchair=${wheelchair ? 'true' : 'false'}`
    ),
  getRoute: (waypoints) =>
    request('/api/places/route', { method: 'POST', body: JSON.stringify({ waypoints }) }),
  getSavedPlaces: () => request('/api/places/saved'),
  toggleSavePlace: (place) =>
    request('/api/places/save', { method: 'POST', body: JSON.stringify({ place }) }),
  addPlaceToTrip: (body) =>
    request('/api/places/add-to-trip', { method: 'POST', body: JSON.stringify(body) }),

  // Translator
  getTranslatorMeta: (lang) =>
    request(`/api/translate/meta?lang=${encodeURIComponent(lang || 'hi')}`),
  translateText: (body) =>
    request('/api/translate', { method: 'POST', body: JSON.stringify(body) }),
  toggleFavoritePhrase: (phrase) =>
    request('/api/translate/favorites', { method: 'POST', body: JSON.stringify({ phrase }) }),

  // Emergency
  getEmergencyGuide: (params) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/emergency?${qs}`);
  },

  // Chat
  getChatHistory: () => request('/api/chat/history'),
  clearChatHistory: () => request('/api/chat/history', { method: 'DELETE' }),
  async streamChat({ message, activeTripId, onChunk, onAction, onDone, onError }) {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        ...(memoryToken ? { Authorization: `Bearer ${memoryToken}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify({ message, activeTripId }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Chat request failed');
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        try {
          const payload = JSON.parse(line.slice(6));
          if (payload.text && onChunk) onChunk(payload.text);
          if (payload.action && onAction) onAction(payload.action);
          if (payload.error && onError) onError(payload.error);
          if (payload.done && onDone) onDone(payload);
        } catch {
          // ignore partial JSON
        }
      }
    }
  },

  // Admin
  adminOverview: () => request('/api/admin/overview'),
  adminUpdateUser: (id, body) =>
    request(`/api/admin/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(body) }),
  adminDeleteUser: (id) =>
    request(`/api/admin/users/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  adminSaveCatalogItem: (kind, body) =>
    request(`/api/admin/catalog/${encodeURIComponent(kind)}`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  adminDeleteCatalogItem: (kind, id) =>
    request(`/api/admin/catalog/${encodeURIComponent(kind)}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  adminReplyFeedback: (id, body) =>
    request(`/api/admin/feedback/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  adminSaveSettings: (body) =>
    request('/api/admin/settings', { method: 'PUT', body: JSON.stringify(body) }),
  async adminDownloadCsv(type) {
    const res = await fetch(`/api/admin/export/${encodeURIComponent(type)}`, {
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
        ...(memoryToken ? { Authorization: `Bearer ${memoryToken}` } : {}),
      },
      credentials: 'include',
    });
    if (!res.ok) throw new Error('CSV export failed');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `travelgenie-${type}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
