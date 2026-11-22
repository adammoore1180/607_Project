async function request(path, options = {}) {
  const token = localStorage.getItem(TOKEN_KEY);
  const response = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    // A delayed response must not clear a newer sign-in.
    if (response.status === 401 && token && localStorage.getItem(TOKEN_KEY) === token) {
      clearSession();
    }
    throw new Error(body.error || `API error ${response.status}`);
  }
  return body;
}

export const TOKEN_KEY = 'ws_token';
export const SESSION_ENDED_EVENT = 'weather-sentry:session-ended';

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  window.dispatchEvent(new Event(SESSION_ENDED_EVENT));
}

export const getWarnings = (options) => request('/api/warnings', options);
export const getHistory = (options) => request('/api/history', options);
/*export const getShelters = (options) => request('/api/shelters', options);*/
export const getShelters = (city = '', options = {}) =>
request(
    `/api/shelters${
        city ? `?city=${encodeURIComponent(city)}` : ''
        }`,
    options
);
export const publishDemoWeather = (weather) => request('/api/weather/demo', {
  method: 'POST', body: JSON.stringify(weather)
});
// Sends Google's signed credential to our API, which verifies it and returns our own token.
export const loginWithGoogle = (credential) =>
  request('/api/auth/google', { method: 'POST', body: JSON.stringify({ credential }) });

// Forward request options so Profile can cancel its initial reads on unmount.
export const getMe = (options) => request('/api/me', options);
export const updateMe = (profile) =>
  request('/api/me', { method: 'PUT', body: JSON.stringify(profile) });
export const getMonitoredCities = (options) => request('/api/monitored-cities', options);

export const getLiveWeather = (city, options = {}) =>
request('/api/weather/live', {
        ...options,
    method: 'POST',
    body: JSON.stringify({ city })
});
