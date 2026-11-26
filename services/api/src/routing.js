// HeiGIT/openrouteservice routing: address -> geocoded [lon,lat] -> matrix -> route geometry.
// The user address stays ephemeral; the API does not save it to users/profile.
import { getRoutableShelterLocations } from './shelters.js';

const BASE = 'https://api.heigit.org';
export const ROUTE_MODES = ['driving-car', 'foot-walking'];
export const ROUTE_CITIES = ['Calgary', 'Edmonton', 'Lethbridge', 'Airdrie'];

function badRequest(message) {
  return Object.assign(new Error(message), { status: 400 });
}

function validateCityAndMode(city, mode) {
  if (!ROUTE_CITIES.includes(city)) throw badRequest('Select a supported Alberta city.');
  if (!ROUTE_MODES.includes(mode)) throw badRequest('Select driving or walking.');
}

// Basic Alberta boundary; not a substitute for checking the geocoder's match on the map.
export function isAlbertaCoordinate(lon, lat) {
  return Number.isFinite(lat) && Number.isFinite(lon) &&
    lat >= 48.99 && lat <= 60.01 && lon >= -120.01 && lon <= -109.99;
}

function routeError(message, status) {
  return Object.assign(new Error(message), { status });
}

function operationName(url) {
  const path = new URL(url).pathname;

  if (path.includes('/directions/')) {
    return 'directions';
  }

  if (path.includes('/matrix/')) {
    return 'matrix';
  }

  return 'geocoding';
}

async function getProviderJson(
    url,
    { method = 'GET', body, fetchImpl = fetch } = {}
) {
  const key = process.env.ORS_API_KEY?.trim();

  if (!key) {
    throw routeError(
        'Routing is not configured. Set ORS_API_KEY on the server.',
        503
    );
  }

  const operation = operationName(url);

  let response;

  try {
    response = await fetchImpl(url, {
      method,

      headers: {
        Authorization: key,

        Accept: operation === 'directions'
            ? 'application/geo+json, application/json'
            : 'application/json',

          ...(body
              ? { 'Content-Type': 'application/json' }
              : {}),
    },

        ...(body
            ? { body: JSON.stringify(body) }
            : {}),

        signal: AbortSignal.timeout(12000),
  });

  } catch (error) {
    console.error(
        `[routing] ${operation}: network/timeout failure`,
        error?.name
  );

    throw routeError(
        'The routing provider is temporarily unreachable.',
        502
    );
  }

  if (!response.ok) {
    const details = await response.json().catch(() => ({}));

    const rawCode =
        details?.error?.code ?? details?.code ?? null;

    const code =
        rawCode == null ? NaN : Number(rawCode);

    console.error(
        `[routing] ${operation}: HTTP ${response.status}, ` +
        `provider code=${Number.isFinite(code) ? code : 'n/a'}`
    );

    if (response.status === 401 || response.status === 403) {
      throw routeError(
          'The routing provider rejected the API key or access.',
          502
      );
    }

    if (response.status === 429) {
      throw routeError(
          'Routing quota reached. Try again later.',
          503
      );
    }

    if (
        operation === 'directions' &&
        [2009, 2010, 2013, 2014, 2015, 2016].includes(code)
    ) {
      throw routeError(
          'No route was found to this shelter. Try another shelter or travel mode.',
          422
      );
    }

    throw routeError(
        `The routing provider could not complete ${operation}. ` +
        'Check the API logs for its HTTP status.',
        502
    );
  }

  try {
    return await response.json();

  } catch {
      throw routeError(
      'Routing provider returned an invalid response.',
          502
  );
}
}
function sheltersWithCoordinates(directory) {
  return directory.data.filter(s => Number.isFinite(s.latitude) && Number.isFinite(s.longitude) &&
    isAlbertaCoordinate(s.longitude, s.latitude));
}

export async function compareShelterRoutes({ address, city, mode = 'driving-car', fetchImpl = fetch,
  getDirectory = (selectedCity) => ({ data: getRoutableShelterLocations(selectedCity) }) } = {}) {
  validateCityAndMode(city, mode);
  if (typeof address !== 'string' || address.trim().length < 5 || address.trim().length > 200) {
    throw badRequest('Enter a valid street address (5–200 characters).');
  }

  const directory = await getDirectory(city);
  const shelters = sheltersWithCoordinates(directory);
  if (shelters.length === 0) {
    throw routeError('There are no mapped shelters for this city yet.', 404);
  }

  const url = new URL(`${BASE}/pelias/v1/search`);
  url.searchParams.set('text', `${address.trim()}, ${city}, Alberta, Canada`);
  url.searchParams.set('boundary.country', 'CAN');
  url.searchParams.set('size', '1');
  const geocode = await getProviderJson(url, { fetchImpl });
  const feature = geocode.features?.[0];
  const [longitude, latitude] = feature?.geometry?.coordinates ?? [];
  if (!isAlbertaCoordinate(longitude, latitude)) {
    throw routeError('Could not locate that address in Alberta. Include the street, city and postal code.', 422);
  }

  function operationName(url) {
    const path = new URL(url).pathname;

    if (path.includes('/directions/')) {
      return 'directions';
    }

    if (path.includes('/matrix/')) {
      return 'matrix';
    }

    return 'geocoding';
  }

  const locations = [[longitude, latitude], ...shelters.map(s => [s.longitude, s.latitude])];


  const matrix = await getProviderJson(`${BASE}/openrouteservice/v2/matrix/${mode}`, {
    method: 'POST',
    body: { locations, sources: ['0'], destinations: shelters.map((_, i) => String(i + 1)),
      metrics: ['distance', 'duration'], units: 'm' },
    fetchImpl,
  });
  const distances = matrix.distances?.[0];
  const durations = matrix.durations?.[0];
  if (!Array.isArray(distances) || !Array.isArray(durations) ||
      distances.length !== shelters.length || durations.length !== shelters.length) {
    throw routeError('The routing provider returned incomplete travel estimates.', 502);
  }
  const routes = shelters.map((s, i) => ({
    shelterId: s.id,
    name: s.name,
    city: s.city,
    latitude: s.latitude,
    longitude: s.longitude,
    distanceKm: Number.isFinite(distances[i]) ? Math.round(distances[i] / 100) / 10 : null,
    durationMinutes: Number.isFinite(durations[i]) ? Math.round(durations[i] / 60) : null,
  })).filter(route => route.distanceKm !== null && route.durationMinutes !== null)
    .sort((a, b) => a.durationMinutes - b.durationMinutes);

  return {
    origin: { label: feature.properties?.label || address.trim(), longitude, latitude },
    mode,
    routes,
    note: 'Estimated road travel times, not live traffic or evidence of shelter availability.',
  };
}

export async function directionsToShelter({ origin, shelterId, city, mode = 'driving-car',
  fetchImpl = fetch, getDirectory = (selectedCity) => ({ data: getRoutableShelterLocations(selectedCity) }) } = {}) {
  validateCityAndMode(city, mode);
  if (typeof shelterId !== 'string' || !shelterId || shelterId.length > 100) {
    throw badRequest('Choose a valid shelter.');
  }
  const { longitude, latitude } = origin || {};
  if (!isAlbertaCoordinate(longitude, latitude)) throw badRequest('Origin coordinates are not valid.');

  const directory = await getDirectory(city);
  const shelter = sheltersWithCoordinates(directory).find(s => s.id === shelterId);
  if (!shelter) throw routeError('This mapped shelter was not found.', 404);
  const payload = await getProviderJson(`${BASE}/openrouteservice/v2/directions/${mode}/geojson`, {
    method: 'POST',
    body: { coordinates: [[longitude, latitude], [shelter.longitude, shelter.latitude]], instructions: true },
    fetchImpl,
  });
  const feature = payload.features?.[0];
  const coords = feature?.geometry?.coordinates;
  const summary = feature?.properties?.summary;
  if (!Array.isArray(coords) || coords.length < 2 || !Number.isFinite(summary?.distance) ||
      !Number.isFinite(summary?.duration)) {
    throw routeError('The routing provider returned an invalid route.', 502);
  }

  return {
    shelterId,
    name: shelter.name,
    destination: { latitude: shelter.latitude, longitude: shelter.longitude },
    origin: { latitude, longitude },
    distanceKm: Math.round(summary.distance / 100) / 10,
    durationMinutes: Math.round(summary.duration / 60),
    coordinates: coords.map(([lon, lat]) => [lat, lon]), // Leaflet needs [lat,lon]
    steps: (feature.properties?.segments?.[0]?.steps ?? []).map(step => ({
      instruction: step.instruction,
      distanceM: Math.round(step.distance),
    })),
    mode,
  };
}
