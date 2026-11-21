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
  if (!response.ok) throw new Error(body.error || `API error ${response.status}`);
  return body;
}

export const TOKEN_KEY = 'ws_token';
export const getWarnings = (options) => request('/api/warnings', options);
export const getHistory = (options) => request('/api/history', options);
export const getMe = (options = {}) => request('/api/me', options);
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

export const getLiveWeather = (city, options = {}) =>
request('/api/weather/live', {
        ...options,
    method: 'POST',
    body: JSON.stringify({ city })
});


export const sendEmailMessage = ({ subject, message }) =>
request('/api/messages/email', {
    method: 'POST',
    body: JSON.stringify({ subject, message }),
});

export const getAlertSubscription = (options = {}) =>
request('/api/alert-subscription', options);

export const saveAlertSubscription = ({ city, enabled }) =>
request('/api/alert-subscription', {
       method: 'PUT',
        body: JSON.stringify({ city, enabled }),
});

export const compareShelterRoutes = ({ address, city, mode }) =>
request('/api/routes/compare', {
        method: 'POST',
        body: JSON.stringify({ address, city, mode }),
});

export const getShelterDirections = ({ origin, shelterId, city, mode }) =>
request('/api/routes/directions', {
        method: 'POST',
        body: JSON.stringify({ origin, shelterId, city, mode }),
});
