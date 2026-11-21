import { readFileSync } from 'node:fs';

const SNAPSHOT_URL = new URL('../data/alberta-shelters.json', import.meta.url);
const ALBERTA_SNAPSHOT = JSON.parse(readFileSync(SNAPSHOT_URL, 'utf8'));
const CALGARY_API = 'https://data.calgary.ca/resource/7u2t-3wxf.json';
const CACHE_MS = 30 * 60 * 1000;
const SUPPORTED_CITIES = new Set(['Calgary', 'Edmonton', 'Lethbridge', 'Airdrie']);

let calgaryCache = null;
let pendingCalgary = null;


// Load shelter coordinates from one central file
const LOCATIONS_URL = new URL(
    '../data/shelter-locations.json',
import.meta.url
);

const SHELTER_LOCATIONS = JSON.parse(
    readFileSync(LOCATIONS_URL, 'utf8')
);

// Normalize city and shelter names for matching
function normalizeName(value) {
  return String(value ?? '')
      .trim()
      .replace(/\s+/g, ' ')
      .toLowerCase();
}

// Create a unique lookup key
function shelterKey(city, name) {
  return `${normalizeName(city)}::${normalizeName(name)}`;
}

// Build a lookup of available coordinates
const LOCATION_MAP = new Map(
    SHELTER_LOCATIONS.map(location => [
      shelterKey(location.city, location.name),
      location
    ])
);

// Attach coordinates to a shelter record
function attachCoordinates(shelter) {
  const location = LOCATION_MAP.get(
      shelterKey(shelter.city, shelter.name)
  );

  if (
      !location ||
      !Number.isFinite(location.latitude) ||
      !Number.isFinite(location.longitude) ||
      Math.abs(location.latitude) > 90 ||
      Math.abs(location.longitude) > 180
  ) {
    return shelter;
  }

  return {
      ...shelter,
      latitude: location.latitude,
      longitude: location.longitude
};
}

export function getRoutableShelterLocations(city = "") {
    return SHELTER_LOCATIONS
          .filter(l => (!city || l.city === city) &&
        Number.isFinite(l.latitude) && Number.isFinite(l.longitude))
      .map(l => ({
       id: shelterKey(l.city, l.name),
            name: l.name,
            city: l.city,
            latitude: l.latitude,
            longitude: l.longitude,
          }));
}

function nonNegativeNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

export function recordedUnoccupied(capacity, overnight) {
  const total = nonNegativeNumber(capacity);
  const used = nonNegativeNumber(overnight);
  // This is arithmetic on old reports, NOT a confirmed real-time vacancy count.
  return total === null || used === null ? null : Math.max(0, total - used);
}

async function socrataQuery(parameters) {
  const url = new URL(CALGARY_API);
  for (const [key, value] of Object.entries(parameters)) url.searchParams.set(key, value);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`Calgary Open Data returned HTTP ${response.status}`);
    const rows = await response.json();
    if (!Array.isArray(rows)) throw new Error('Unexpected Calgary Open Data response');
    return rows;
  } finally {
    clearTimeout(timeout);
  }
}

async function loadCalgarySnapshot() {
  const latest = await socrataQuery({
    '$select': 'date',
    '$where': "city = 'Calgary'",
    '$order': 'date DESC',
    '$limit': '1'
  });
  const latestDay = latest[0]?.date?.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(latestDay || '')) {
    return { data: [], asOf: null };
  }
  const nextDay = new Date(`${latestDay}T00:00:00Z`);
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);
  const nextDayString = nextDay.toISOString().slice(0, 10);

  // One date-scoped request, not the first 1,000 rows of the historical dataset.
  const rows = await socrataQuery({
    '$select': 'date,sheltername,sheltertype,shelter,organization,capacity,overnight',
    '$where': `city = 'Calgary' AND date >= '${latestDay}T00:00:00' AND date < '${nextDayString}T00:00:00'`,
    '$order': 'sheltername ASC',
    '$limit': '1000'
  });

  const data = rows.map((record, index) => {
    const capacity = nonNegativeNumber(record.capacity);
    const overnight = nonNegativeNumber(record.overnight);
    const name = record.sheltername || record.shelter || record.organization || 'Unnamed shelter';
    return {
      id: `calgary-${index + 1}`,
      name,
      city: 'Calgary',
      shelterType: record.sheltertype || null,
      capacity,
      overnight,
      recordedUnoccupied: recordedUnoccupied(capacity, overnight),
      asOf: latestDay,
      source: 'calgary-open-data',
      latitude: null,
      longitude: null,
      operationalStatus: 'unknown'
    };
  });
  return { data, asOf: latestDay };
}

async function getCalgarySnapshot() {
  if (calgaryCache && Date.now() < calgaryCache.expiresAt) return calgaryCache.result;
  if (!pendingCalgary) {
    pendingCalgary = loadCalgarySnapshot()
      .then(result => {
        calgaryCache = { result, expiresAt: Date.now() + CACHE_MS };
        return result;
      })
      .finally(() => { pendingCalgary = null; });
  }
  return pendingCalgary;
}

export async function getShelterDirectoryRaw(city = '') {
  if (city && !SUPPORTED_CITIES.has(city)) {
    const error = new Error('Unsupported city. Select Calgary, Edmonton, Lethbridge, or Airdrie.');
    error.status = 400;
    throw error;
  }

  if (city === 'Airdrie') {
    return { data: [], count: 0, source: 'alberta-excel', asOf: ALBERTA_SNAPSHOT.latestPeriod,
      note: 'The uploaded Excel workbook contains no Airdrie shelter entries.' };
  }

  const albertaRows = ALBERTA_SNAPSHOT.data.filter(row => !city || row.city === city);
  if (city && city !== 'Calgary') {
    return { data: albertaRows, count: albertaRows.length, source: 'alberta-excel',
      asOf: ALBERTA_SNAPSHOT.latestPeriod,
      note: 'Historical occupancy snapshot; these figures do not confirm current vacancies.' };
  }

  const calgary = await getCalgarySnapshot();
  const data = city === 'Calgary' ? calgary.data : [...calgary.data, ...albertaRows];
  return { data, count: data.length, source: city === 'Calgary' ? 'calgary-open-data' : 'mixed',
    asOf: city === 'Calgary' ? calgary.asOf : null,
    note: 'Published occupancy is historical, not an indication that a shelter is open or has a bed now.' };
}


// Public shelter directory with mapped coordinates
export async function getShelterDirectory(city = '') {

  // Get shelter data from Calgary API or Excel
  const result = await getShelterDirectoryRaw(city);

  // Automatically attach known coordinates
  const sheltersWithCoordinates =
      result.data.map(attachCoordinates);

  return {
      ...result,
      data: sheltersWithCoordinates
};
}
