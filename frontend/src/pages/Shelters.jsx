import { useEffect, useState } from 'react';
import { getShelters } from '../api.js';

const CITIES = ['Calgary', 'Edmonton', 'Lethbridge', 'Airdrie'];

function displayDay(day) {
  if (!day) return 'Date not reported';
  return new Date(`${day.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-CA', {
    dateStyle: 'medium', timeZone: 'UTC'
  });
}

function countText(value) {
  return typeof value === 'number' && Number.isFinite(value)
      ? value.toLocaleString('en-CA')
      : 'Not reported';
}

export default function Shelters() {
  const [city, setCity] = useState('Calgary');
  const [shelters, setShelters] = useState([]);
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    setShelters([]);
    setInfo(null);
    getShelters(city, { signal: controller.signal })
        .then(result => {
          setShelters(result.data || []);
          setInfo(result);
        })
        .catch(err => { if (!controller.signal.aborted) setError(err.message); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [city]);

  return <section>
    <h1>Shelter occupancy records</h1>
    <p>Published historical occupancy, not live vacancy or opening status.
      Please contact shelter operators directly before travelling.</p>

    <label className="shelter-city-picker" htmlFor="shelter-city">
      <span>Select a city</span>
      <select id="shelter-city" value={city} onChange={e => setCity(e.target.value)}>
        {CITIES.map(name => <option key={name} value={name}>{name}</option>)}
      </select>
    </label>

    <p className="shelter-data-note">
      {info?.source === 'calgary-open-data' ? 'Source: Calgary Open Data' : 'Source: Alberta Excel dataset'}
      {' · '}Recorded as of {displayDay(info?.asOf)}.
      {' '}Capacity minus overnight usage is not a verified vacant-bed count.
    </p>
    {loading && <p role="status">Loading shelter records…</p>}
    {error && <p role="alert" className="error">{error}</p>}
    {!loading && !error && shelters.length === 0 &&
    <p>{info?.note || `No shelter data found for ${city}.`}</p>}

    <ul className="list">
      {shelters.map(s => <li key={s.id} className="card">
        <h2>{s.name}</h2>
        <p>{s.city}{s.shelterType ? ` · ${s.shelterType}` : ''} · Recorded {displayDay(s.asOf)}</p>
        <p>Reported capacity: <strong>{countText(s.capacity)}</strong>
          {' · '}Overnight use: <strong>{countText(s.overnight)}</strong></p>
        <p>Capacity minus overnight use: <strong>{countText(s.recordedUnoccupied)}</strong>
          {' '}<small>(historical calculation, not confirmed availability)</small></p>
      </li>)}
    </ul>
  </section>;
}

