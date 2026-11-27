import { useEffect, useState } from 'react';

import {
    getWarnings,
    publishDemoWeather
} from '../api.js';

import {
    saveSimulatedWeather
} from '../utils/weatherPreview.js';

const CITIES = [
  'Calgary',
  'Edmonton',
  'Lethbridge',
  'Airdrie'
];

const FIELD_LIMITS = {
  temperatureC: { min: -90, max: 60 },
  windSpeedKmh: { min: 0, max: 500 },
  humidityPercent: { min: 0, max: 100 },
  rainLast24hMm: { min: 0, max: 2000 },
  rainNext24hMm: { min: 0, max: 2000 },
  snowNext24hCm: { min: 0, max: 300 },
  blizzardHoursNext24h: { min: 0, max: 24 },
  weatherCode: { min: 0, max: 99 }
};

const VALID_WEATHER_CODES = [
  0, 1, 2, 3, 45, 48,
  51, 53, 55, 56, 57,
  61, 63, 65, 66, 67,
  71, 73, 75, 77,
  80, 81, 82, 85, 86,
  95, 96, 99
];

export default function Warnings() {
  const [hazards, setHazards] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [location, setLocation] = useState('Calgary');
  const [temperature, setTemperature] = useState('38');
  const [wind, setWind] = useState('80');

  const [optional, setOptional] = useState({
    humidityPercent: '',
    rainLast24hMm: '',
    rainNext24hMm: '',
    snowNext24hCm: '',
    blizzardHoursNext24h: '',
    weatherCode: ''
  });

  async function refresh() {
    setLoading(true);
    setError('');

    try {
      const result = await getWarnings();
      setHazards(result.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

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
        source: 'simulated',

        ...Object.fromEntries(
            Object.entries(optional)
                .filter(([, value]) => value.trim() !== '')
                .map(([name, value]) => [
                  name,
                  Number(value)
                ])
        ),

        ...(optional.weatherCode !== ''
            ? { hailCodeSupported: true }
            : {})
      };

      await publishDemoWeather(observation);

      saveSimulatedWeather(observation);

      setNotice(
          'Simulated weather queued in Kafka. ' +
          'Only changes in hazard state produce new warnings.'
      );

    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
      <>
      <h1>Detected hazards</h1>

      <p>
        Development demonstration only,
        not official emergency warnings.
      </p>

      <section className="card">
        <h2>Send sample weather through Kafka</h2>

        <form onSubmit={simulate} className="demo-form">
          <label>
            Location
            <select
                required
                value={location}
                onChange={e => setLocation(e.target.value)}
            >
              {CITIES.map(city => (
                  <option key={city} value={city}>
                    {city}
                  </option>
              ))}
            </select>
          </label>

          <label>
            Temperature (°C)
            <input
                required
                type="number"
                min="-90"
                max="60"
                step="any"
                value={temperature}
                onChange={e =>
                    setTemperature(e.target.value)
                }
            />
          </label>

          <label>
            Wind speed (km/h)
            <input
                required
                type="number"
                min="0"
                max="500"
                step="any"
                value={wind}
                onChange={e =>
                    setWind(e.target.value)
                }
            />
          </label>

          <details className="weather-demo-extra">
            <summary>
              Additional hazard test inputs (optional)
            </summary>

            <div className="weather-demo-extra-grid">
              {[
                [
                  'humidityPercent',
                  'Relative humidity (%)'
                ],
                [
                  'rainLast24hMm',
                  'Rain in previous 24h (mm)'
                ],
                [
                  'rainNext24hMm',
                  'Rain next 24h (mm)'
                ],
                [
                  'snowNext24hCm',
                  'Snow next 24h (cm)'
                ],
                [
                  'blizzardHoursNext24h',
                  'Consecutive blizzard-like hours'
                ],
                [
                  'weatherCode',
                  'WMO weather code'
                ]
              ].map(([name, label]) => (
                  <label key={name}>
                    {label}

                    <input
                        type="number"
                        min={FIELD_LIMITS[name].min}
                        max={FIELD_LIMITS[name].max}
                        step={
                          [
                            'weatherCode',
                            'blizzardHoursNext24h'
                          ].includes(name)
                              ? '1'
                              : 'any'
                        }
                        value={optional[name]}
                        onChange={e =>
                            setOptional(prev => ({
                              ...prev,
                              [name]: e.target.value
                            }))
                        }
                    />

                    {optional[name] !== '' &&
                    (
                        !Number.isFinite(Number(optional[name])) ||
                        Number(optional[name]) < FIELD_LIMITS[name].min ||
                        Number(optional[name]) > FIELD_LIMITS[name].max ||
                        (
                            name === 'weatherCode' &&
                            !VALID_WEATHER_CODES.includes(
                                Number(optional[name])
                            )
                        ) ||
                        (
                            name === 'blizzardHoursNext24h' &&
                            !Number.isInteger(Number(optional[name]))
                        )
                    ) && (
                        <small style={{ color: 'red' }}>
                          {name === 'weatherCode'
                              ? 'Enter a valid WMO weather code.'
                              : `Enter a valid number between
                   ${FIELD_LIMITS[name].min} and
                   ${FIELD_LIMITS[name].max}.`}
                        </small>
                    )
                    }
                  </label>
              ))}
            </div>

            <p>
              In this simulation, codes 96 and 99 can
              test hail detection. Live Alberta
              hail detection is not supported by
              these weather codes.
            </p>
          </details>

          <button disabled={submitting}>
            {submitting
                ? 'Sending…'
                : 'Send demo weather'}
          </button>
        </form>

        {notice && <p role="status">{notice}</p>}
      </section>

      <h2>
        Active detections{' '}
        <button onClick={refresh} disabled={loading}>
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </h2>

      {error && (
          <p role="alert" className="error">
            {error}
          </p>
      )}

      {!loading && hazards.length === 0 && (
          <p>
            No currently active detections recorded.
            This does not mean conditions are safe.
          </p>
      )}

      <ul className="list">
        {hazards.map(h => (
            <li className="card" key={h.id}>
              <strong>{h.hazardType}</strong>
              {' — '}
              {h.location}

              <div>
                Observed:{' '}
                {new Date(h.observedAt).toLocaleString()}
              </div>

              <div>
                Severity: {h.severity || 'watch'}
                {h.isStale && ' · Last observation is stale'}
              </div>

              {h.reason && <div>{h.reason}</div>}

              <div>
                Source:{' '}
                {h.source === 'live'
                    ? 'Open-Meteo (live)'
                    : 'Synthetic'}
              </div>
            </li>
        ))}
      </ul>
      </>
  );
}