import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getShelters, compareShelterRoutes, getShelterDirections, TOKEN_KEY } from '../api.js';
import ShelterRouteMap from '../components/ShelterRouteMap.jsx';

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

  // Route finder state
    const loggedIn = Boolean(localStorage.getItem(TOKEN_KEY));
    const [address, setAddress] = useState('');
    const [mode, setMode] = useState('driving-car');
    const [finding, setFinding] = useState(false);
    const [routeError, setRouteError] = useState('');
    const [comparison, setComparison] = useState(null);
    const [directions, setDirections] = useState(null);
    const [loadingRouteId, setLoadingRouteId] = useState('');

        // A new city makes earlier route results meaningless.
            useEffect(() => {
                setComparison(null);
                setDirections(null);
                setRouteError('');
              }, [city]);

       async function handleFindRoutes(event) {
            event.preventDefault();
            setFinding(true);
            setRouteError('');
            setDirections(null);
           try {
                setComparison(await compareShelterRoutes({ address, city, mode }));
              } catch (err) {
                setComparison(null);
                setRouteError(err.message);
              } finally {
                setFinding(false);
              }
          }

   async function handleShowRoute(shelterId) {
        setLoadingRouteId(shelterId);
        setRouteError('');
        try {
            setDirections(await getShelterDirections({
                  origin: comparison.origin, shelterId, city, mode: comparison.mode,
                }));
          } catch (err) {
            setRouteError(err.message);
          } finally {
            setLoadingRouteId('');
          }
      }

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
    <section className="card route-finder">
            <h2>Find the nearest mapped shelter</h2>
            <p>Enter a starting address in {city}. Your address is used for this search only and is not saved.</p>
           {!loggedIn ? <p>Please <Link to="/login">log in</Link> to calculate routes.</p> :
             <form className="route-form" onSubmit={handleFindRoutes}>
                  <label htmlFor="route-address">Starting address
                    <input id="route-address" value={address} minLength={5} maxLength={200} required
                           placeholder="e.g. 800 Macleod Trail SE" onChange={e => setAddress(e.target.value)} />
                  </label>
              <label htmlFor="route-mode">Travel mode
                <select id="route-mode" value={mode} onChange={e => setMode(e.target.value)}>
                  <option value="driving-car">Driving</option>
                  <option value="foot-walking">Walking</option>
                </select>
              </label>
              <button className="action-button" type="submit" disabled={finding}>
                {finding ? 'Calculating…' : 'Find nearest shelters'}
              </button>
            </form>}
            {routeError && <p role="alert" className="error">{routeError}</p>}
            {comparison && <>
            <p><small>{comparison.note}</small></p>
           <ol className="route-results">
                {comparison.routes.map(r => <li key={r.shelterId}>
                  <span><strong>{r.name}</strong> · {r.durationMinutes} min · {r.distanceKm} km</span>
                  <button type="button" className="action-button" disabled={loadingRouteId === r.shelterId}
                          onClick={() => handleShowRoute(r.shelterId)}>
                    {loadingRouteId === r.shelterId ? 'Loading…' : 'Show route'}
                  </button>
                  <a
                      className="google-maps-link"
                      href={`https://www.google.com/maps/dir/?${
                          new URLSearchParams({
                            api: '1',

                            origin:
                            `${comparison.origin.latitude},` +
                            `${comparison.origin.longitude}`,

                            destination:
                                `${r.latitude},${r.longitude}`,

                            travelmode:
                                comparison.mode === 'foot-walking'
                                    ? 'walking'
                                    : 'driving'
                          }).toString()
                          }`}

                      target="_blank"
                      rel="noopener noreferrer"
                  >
                    Open in Google Maps
                  </a>
                </li>)}
              </ol>
         </>}
            {directions && <>
            <h3>{directions.name}: {directions.durationMinutes} min, {directions.distanceKm} km</h3>
            <ShelterRouteMap route={directions} />
            {directions.steps.length > 0 && <ol className="route-steps">
                {directions.steps.map((step, i) => <li key={i}>{step.instruction} <small>({step.distanceM} m)</small></li>)}
              </ol>}
         </>}
          </section>

    {loading && <p role="status">Loading shelter records…</p>}
    {error && <p role="alert" className="error">{error}</p>}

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

