import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getShelters, getWarnings, getLiveWeather } from '../api.js';
import DashboardMap from '../components/DashboardMap.jsx';
import Icon from '../components/Icons.jsx';
import { belongsToCity, formatReading } from '../utils/dashboardData.js';
import { clearSimulatedWeather, readSimulatedWeather } from '../utils/weatherPreview.js';

const CITIES = ['Calgary', 'Edmonton','Lethbridge','Airdrie'];

const RISK_TYPES = [
  {
    type: 'Heavy snowfall forecast',
    label: 'Heavy snow',
    available: w =>
        Number.isFinite(w?.snowNext24hCm)
},
{
  type: 'Blizzard-like conditions forecast',
      label: 'Blizzard-like',
    available: w =>
    Number.isFinite(w?.blizzardHoursNext24h)
},
{
  type: 'Elevated fire-weather conditions',
      label: 'Fire weather',
    available: w =>
    Number.isFinite(w?.humidityPercent) &&
  Number.isFinite(w?.rainLast24hMm)
},
{
  type: 'Rainfall-related flood potential',
      label: 'Flood potential',
    available: w =>
    Number.isFinite(w?.rainNext24hMm)
},
{
  type: 'Hail indicated',
      label: 'Hail',
    available: w =>
    w?.hailCodeSupported === true
},
{
  type: 'Freezing rain indicated',
      label: 'Freezing rain',
    available: w =>
    Number.isInteger(w?.weatherCode)
},
{
  type: 'Thunderstorm indicated',
      label: 'Thunderstorms',
    available: w =>
    Number.isInteger(w?.weatherCode)
}
];

function formatDate(date) {
  if (!date || !Number.isFinite(Date.parse(date))) return 'Unknown time';
  return new Date(date).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' });
}

function severityClass(type = '') {
  if (/heat|cold|flood|storm/i.test(type)) return 'danger';
  return 'amber';
}

function StatCard({ icon, label, value, note, tone = 'blue', weatherSource }) {
  return <div className="stat-card">
    <div className={`stat-icon ${tone}`}><Icon name={icon} size={22}/></div>
    <div className="stat-label">{label}</div>
    {weatherSource && <span className={`weather-source-label ${weatherSource}`}>
      {weatherSource === 'simulated' ? 'Simulated weather' : 'Live weather'}
    </span>}
    <div className="stat-value">{value}</div>
    <div className="stat-note">{note}</div>
  </div>;
}

function displayShelterDay(day) {
  return day
      ? new Date(
      `${day.slice(0, 10)}T12:00:00Z`
  ).toLocaleDateString('en-CA', {
    dateStyle: 'medium',
    timeZone: 'UTC'
  })
      : 'Unknown date';
}

function capacityText(value) {
  return typeof value === 'number' &&
  Number.isFinite(value)
      ? value.toLocaleString('en-CA')
      : 'Not reported';
}

export default function Dashboard() {
  const [initialSimulation] = useState(readSimulatedWeather);
  const [city, setCity] = useState(() =>
    CITIES.find(name => belongsToCity(initialSimulation?.location, name)) || 'Calgary'
  );
  const [warnings, setWarnings] = useState([]);
  const [shelters, setShelters] = useState([]);
  const [shelterInfo, setShelterInfo] = useState(null);
  const [errors, setErrors] = useState({ warnings: '', shelters: '', weather: '' });
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState(null);

  const [weatherObservation, setWeatherObservation] = useState(initialSimulation);
  const [weatherSource, setWeatherSource] = useState(initialSimulation ? 'simulated' : 'live');
  const showSimulationOnEntry = useRef(Boolean(initialSimulation));

  const inFlightController = useRef(null);


  const refresh = useCallback(async ({ publishLive = true } = {}) => {
    if (publishLive) showSimulationOnEntry.current = false;
    // Cancel the previous dashboard request
    inFlightController.current?.abort();

    const controller = new AbortController();
    inFlightController.current = controller;

    const { signal } = controller;

    setLoading(true);

    const [warningResult, shelterResult, weatherResult] =
        await Promise.allSettled([
          getWarnings({ signal }),
          getShelters(city,{ signal }),
          // Load live data only on entry without a simulation, or on refresh.
          publishLive ? getLiveWeather(city, { signal }) : Promise.resolve(null)
        ]);

    if (signal.aborted) return;

    const nextErrors = {
      warnings: '',
      shelters: '',
      weather: ''
    };

    // Retrieve stored hazards
    if (warningResult.status === 'fulfilled') {
      setWarnings(
          Array.isArray(warningResult.value.data)
              ? warningResult.value.data
              : []
      );
    } else {
      nextErrors.warnings = 'Unable to load detections.';
    }

    // Retrieve shelters
    if (shelterResult.status === 'fulfilled') {
      setShelters(
          Array.isArray(shelterResult.value.data)
              ? shelterResult.value.data
              : []
      );
      setShelterInfo(shelterResult.value);
    } else {
      nextErrors.shelters = 'Unable to load shelters.';
    }

    if (publishLive) {
      if (weatherResult.status === 'fulfilled') {
        setWeatherObservation(weatherResult.value.data);
        setWeatherSource('live');
        clearSimulatedWeather();
      } else {
        // Retain the last displayed observation and its truthful label.
        nextErrors.weather = 'Unable to load live weather.';
      }
    }

    setErrors(nextErrors);
    setUpdatedAt(new Date());
    setLoading(false);

  }, [city]);


  // AUTOMATIC REFRESH EVERY 45 SECONDS

  useEffect(() => {
    // After a manual Warnings submission, show its values on the first view;
    // do not immediately overwrite them with the live request.
    refresh({ publishLive: !showSimulationOnEntry.current });

    const interval = setInterval(() => {
      refresh();
    }, 45_000);

    return () => {
      clearInterval(interval);
      inFlightController.current?.abort();
    };

  }, [refresh]);

  const cityWarnings = useMemo(() => warnings.filter(item => belongsToCity(item.location, city)), [warnings, city]);
  const cityShelters = useMemo(() => shelters.filter(item => belongsToCity(item.city, city)), [shelters, city]);
  const currentWeather = weatherObservation && belongsToCity(weatherObservation.location, city)
    ? weatherObservation
    : null;
  const displayedRiskWarnings = cityWarnings.filter(
      item => item.source === weatherSource
  );
  const sortedWarnings = useMemo(() => [...cityWarnings].sort((a, b) => Date.parse(b.observedAt || 0) - Date.parse(a.observedAt || 0)), [cityWarnings]);

  return <div className="dashboard">
    <div className="dashboard-toolbar">
      <div className="breadcrumb">Workspace <span>/</span> Overview</div>
      <div className="dashboard-actions">
        <span className="auto-refresh-label"><span className="pulse-dot"/>Refreshes every 45s</span>
        <button className="refresh-button" type="button" disabled={loading} onClick={() => refresh()} aria-label="Refresh dashboard data">
          <Icon name="refresh" size={16}/>{loading ? 'Refreshing…' : 'Refresh data'}
        </button>
      </div>
    </div>

    <div className="dashboard-heading">
      <div>
        <div className="heading-kicker"><span className="heading-kicker-dot"/> ALBERTA WEATHER MONITORING</div>
        <h1>Weather overview<span className="heading-period">.</span></h1>
        <p>Monitor stored weather detections and explore demonstration emergency resources.</p>
      </div>
      <div className="dashboard-filters">

      <label className="city-picker"><span>Viewing location</span><span className="city-select-wrap"><Icon name="pin" size={17}/>
        <select value={city} onChange={event => {
          showSimulationOnEntry.current = false;
          setCity(event.target.value);
        }} aria-label="Select city">
          {CITIES.map(name => <option key={name} value={name}>{name}, Alberta</option>)}
        </select><Icon name="chevronDown" size={16}/></span>
      </label>
    </div>
      </div>

    <div className="demo-notice" role="note">
      <Icon name="info" size={18}/>

      {weatherSource === 'simulated' ? (
        <span>
          <strong>Weather monitoring dashboard.</strong>{' '}
          Temperature and wind speed currently show the manually submitted
          simulated observation, not a live forecast. Stored hazards and
          shelters are demonstration data. Do not use this page for emergencies.
        </span>
      ) : (
        <span>
          <strong>Weather monitoring dashboard.</strong>{' '}
          Current temperature and wind speed are retrieved from Open-Meteo.
          Stored hazard detections and fictional shelters remain demonstration
          data. This dashboard is not an official emergency warning service.
        </span>
      )}
    </div>

    {(errors.warnings || errors.shelters || errors.weather) && <div className="dashboard-error" role="alert"><Icon name="warning" size={15}/><span>{[errors.warnings, errors.shelters, errors.weather].filter(Boolean).join(' ')}</span><button type="button" onClick={() => refresh()}>Retry</button></div>}

    <div className="stats-grid">
      <StatCard
          icon="thermometer"
          label={weatherSource === 'simulated' ? 'Recorded temperature' : 'Current temperature'}
          weatherSource={weatherSource}
          value={formatReading(currentWeather?.temperatureC, '°C')}
          note={currentWeather
              ? `${weatherSource === 'simulated' ? 'Submitted' : 'Open-Meteo'} · ${formatDate(currentWeather.observedAt)}`
              : 'Weather unavailable'}
          tone="orange"
      />

      <StatCard
          icon="wind"
          label={weatherSource === 'simulated' ? 'Recorded wind speed' : 'Current wind speed'}
          weatherSource={weatherSource}
          value={formatReading(currentWeather?.windSpeedKmh, ' km/h')}
          note={currentWeather
              ? `Observed ${formatDate(currentWeather.observedAt)}`
              : 'Weather unavailable'}
          tone="blue"
      />
      <StatCard icon="warning" label="Stored detections" value={errors.warnings ? '—' : cityWarnings.length} note="In latest 30 records across Alberta" tone="red" />
      <StatCard
          icon="shelter"
          label="Reported shelters"
          value={
            errors.shelters
                ? '—'
                : cityShelters.length
          }
          note={
            shelterInfo?.asOf
            ? `Occupancy data: ${displayShelterDay(
            shelterInfo.asOf
            )}`
            : 'Historical reports only'
          }
          tone="green"
      />
    </div>


    <details
        className="dashboard-panel weather-detail-panel collapsible-panel"
        open
    >
      <summary className="panel-header collapsible-heading">
        <div>
          <div className="eyebrow">
            WEATHER CONDITIONS
          </div>
          <h2>Additional weather measurements</h2>
        </div>

        <span className="map-city-label">
      {weatherSource === 'simulated'
          ? 'Simulation'
          : 'Open-Meteo'}
    </span>
      </summary>

      <div className="weather-details-grid">
        {[
          [
            'Feels like',
            currentWeather?.apparentTemperatureC,
          '°C'
        ],
          [
          'Relative humidity',
          currentWeather?.humidityPercent,
          '%'
          ],
          [
          'Wind gusts',
          currentWeather?.windGustKmh,
          ' km/h'
          ],
          [
          'Visibility',
          currentWeather?.visibilityM,
          ' m'
          ],
          [
          'Cloud cover',
          currentWeather?.cloudCoverPercent,
          '%'
          ],
          [
          'Sea-level pressure',
          currentWeather?.pressureHpa,
          ' hPa'
          ],
          [
          'Rain forecast · 24h',
          currentWeather?.rainNext24hMm,
          ' mm'
          ],
          [
          'Snow forecast · 24h',
          currentWeather?.snowNext24hCm,
          ' cm'
          ]
          ].map(([label, value, unit]) => (
          <div className="weather-detail" key={label}>
          <span>{label}</span>

          <strong>
          {formatReading(value, unit)}
          </strong>
          </div>
          ))}
      </div>
    </details>

    <details
        className="dashboard-panel risk-overview-panel collapsible-panel"
        open
    >
      <summary className="panel-header collapsible-heading">
        <div>
          <div className="eyebrow">
            EXPERIMENTAL RISK SCREENING
          </div>
          <h2>Hazard overview</h2>
        </div>
      </summary>

      <div className="risk-overview-grid">
        {RISK_TYPES.map(risk => {
          const detected = displayedRiskWarnings.find(
              item => item.hazardType === risk.type
          );

          const assessed = risk.available(currentWeather);

          const label = detected
              ? detected.severity === 'warning'
              ? 'Warning threshold'
              : 'Watch threshold'
              : assessed
              ? 'No active detection recorded'
              : 'Not assessed';

          return (
              <div
                  className="risk-overview-item"
                  key={risk.type}
              >
                <strong>{risk.label}</strong>

                <span
                    className={`risk-overview-state ${
                        detected
                            ? 'risk-active'
                            : assessed
                            ? 'risk-normal'
                            : 'risk-unknown'
                        }`}
                >
            {label}
          </span>
              </div>
          );
        })}
      </div>

      <p className="risk-disclaimer">
        Risk thresholds are illustrative, not official alerts.
        Missing observations are not treated as safe.
        Hail is not assessed from Alberta Open-Meteo
        weather codes.
      </p>
    </details>



    <div className="dashboard-content-grid">
      <DashboardMap city={city} warnings={cityWarnings} shelters={cityShelters}  shelterInfo={shelterInfo}/>
      <section className="dashboard-panel detections-panel">
        <div className="panel-header"><div><div className="eyebrow">LATEST ACTIVITY</div><h2>Detected hazards</h2></div><span className="count-pill">{cityWarnings.length}</span></div>
        {loading && !updatedAt ? <div className="panel-empty"><div className="skeleton-line"/><div className="skeleton-line"/>Loading detections…</div>
          : errors.warnings ? <div className="panel-empty"><Icon name="warning" size={26}/><p>Detections are unavailable. Check that the API is running.</p></div>
          : sortedWarnings.length === 0 ? <div className="panel-empty"><span className="empty-symbol"><Icon name="cloud" size={27}/></span><strong>No stored detections</strong><p>No recent hazard detections are saved for {city}. This does not mean conditions are safe.</p></div>
          : <ul className="detection-list">{sortedWarnings.slice(0, 4).map(item => <li key={item.id} className="detection-item">
              <span className={`detection-icon ${severityClass(item.hazardType)}`}><Icon name="warning" size={10}/></span>
              <div className="detection-detail"><strong>{item.hazardType}</strong><small><Icon name="pin" size={12}/>{item.location}</small><time dateTime={item.observedAt}>{formatDate(item.observedAt)}</time></div>
              <span className={`risk-tag ${severityClass(item.hazardType)}`}>Demo</span>
            </li>)}</ul>}
        <Link className="panel-link" to="/warnings">View all detections <Icon name="arrowRight" size={17}/></Link>
      </section>
    </div>

    <section className="dashboard-panel shelters-panel">
      <div className="panel-header"><div><div className="eyebrow">EMERGENCY RESOURCE DEMO</div><h2>Shelter directory</h2></div><Link className="text-link" to="/shelters">All shelters <Icon name="arrowRight" size={16}/></Link></div>
      <div className="shelters-content">
        {errors.shelters ? <p className="empty-inline">Sample shelters unavailable. Check the Express API.</p>
          : cityShelters.length === 0 ? <p className="empty-inline">No sample shelters listed for {city}.</p>
          : cityShelters.map(item => <div className="shelter-item" key={item.id}>
            <div className="shelter-tile"><Icon name="shelter" size={22}/></div>
            <div className="shelter-description"><strong>{item.name}</strong><small><Icon name="pin" size={13}/>
              {item.city} · Recorded {
                displayShelterDay(item.asOf)
              }</small></div>
          <div className="shelter-facts">
      <span className="status-chip neutral">
        <span/>
        {capacityText(item.recordedUnoccupied)}
        {' '}calculated unused
      </span>
            <small>
              Overnight: {capacityText(item.overnight)}
              {' / '}
              Capacity: {capacityText(item.capacity)}
            </small>
          </div>
        </div>)}
      </div>
      <div className="shelter-footnote">
        <Icon name="info" size={16}/>
        Calculated unused capacity is NOT confirmed bed
        availability. Verify with the shelter operator.
      </div>
    </section>
    <p className="dashboard-timestamp" role="status">{updatedAt ? `Dashboard last checked ${formatDate(updatedAt)}` : 'Connecting to dashboard services…'}</p>
  </div>;
}
