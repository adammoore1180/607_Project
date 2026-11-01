import { useEffect, useState } from 'react';
import { getWarnings, publishDemoWeather } from '../api.js';
import { saveSimulatedWeather } from '../utils/weatherPreview.js';

export default function Warnings() {
  const [hazards, setHazards] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [location, setLocation] = useState('Calgary');
  const [temperature, setTemperature] = useState('38');
  const [wind, setWind] = useState('80');

  async function refresh() {
    setLoading(true);
    setError('');
    try {
      const result = await getWarnings();
      setHazards(result.data);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }
  useEffect(() => { refresh(); }, []);

  async function simulate(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const observation = {
        location: location.trim(),
        temperatureC: Number(temperature),
        windSpeedKmh: Number(wind),
        observedAt: new Date().toISOString(),
        source: 'simulated'
      };
      await publishDemoWeather(observation);
      saveSimulatedWeather(observation);
      setNotice('Simulated weather queued in Kafka. Return to Dashboard to view it; manual or automatic dashboard refresh will restore live weather. Hazard detection runs asynchronously.');
    } catch (err) { setError(err.message); }
    finally { setSubmitting(false); }
  }

  return <>
    <h1>Detected hazards</h1>
    <p>This is a development demo, not a source of official emergency warnings.</p>
    <section className="card">
      <h2>Send a sample observation through Kafka</h2>
      <form onSubmit={simulate} className="demo-form">
        <label>Location <input required value={location} onChange={e => setLocation(e.target.value)} /></label>
        <label>Temperature (°C) <input required type="number" step="any" value={temperature} onChange={e => setTemperature(e.target.value)} /></label>
        <label>Wind speed (km/h) <input required type="number" min="0" step="any" value={wind} onChange={e => setWind(e.target.value)} /></label>
        <button disabled={submitting}>{submitting ? 'Sending…' : 'Send demo weather'}</button>
      </form>
      {notice && <p role="status">{notice}</p>}
    </section>
    <h2>Stored detections <button onClick={refresh} disabled={loading}>{loading ? 'Loading…' : 'Refresh'}</button></h2>
    {error && <p role="alert" className="error">{error}</p>}
    {!loading && hazards.length === 0 && <p>No detected hazards have been saved yet.</p>}
    <ul className="list">
      {hazards.map(h => <li className="card" key={h.id}>
        <strong>{h.hazardType}</strong> — {h.location}
        <div>Observed: {new Date(h.observedAt).toLocaleString()}</div>
        <div>
          Source: {
          h.source === 'live'
              ? 'Open-Meteo (live)'
              : 'Synthetic'
        }
        </div>
      </li>)}
    </ul>
  </>;
}
