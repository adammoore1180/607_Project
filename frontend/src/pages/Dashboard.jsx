import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { getShelters, getWarnings } from '../api.js';
import DashboardMap from '../components/DashboardMap.jsx';
import Icon from '../components/Icons.jsx';
import { belongsToCity, formatReading, latestDetectedObservation } from '../utils/dashboardData.js';

const CITIES = ['Calgary', 'Edmonton','Lethbridge','Airdrie'];

function formatDate(date) {
  if (!date || !Number.isFinite(Date.parse(date))) return 'Unknown time';
  return new Date(date).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' });
}

function severityClass(type = '') {
  if (/heat|cold|flood|storm/i.test(type)) return 'danger';
  return 'amber';
}

function StatCard({ icon, label, value, note, tone = 'blue' }) {
  return <div className="stat-card">
    <div className={`stat-icon ${tone}`}><Icon name={icon} size={22}/></div>
    <div className="stat-label">{label}</div>
    <div className="stat-value">{value}</div>
    <div className="stat-note">{note}</div>
  </div>;
}

export default function Dashboard() {
  const [city, setCity] = useState('Calgary');
  const [warnings, setWarnings] = useState([]);
  const [shelters, setShelters] = useState([]);
  const [errors, setErrors] = useState({ warnings: '', shelters: '' });
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState(null);

  const refresh = useCallback(async (signal) => {
    setLoading(true);
    const [warningResult, shelterResult] = await Promise.allSettled([
      getWarnings({ signal }), getShelters({ signal })
    ]);
    if (signal?.aborted) return;
    const nextErrors = { warnings: '', shelters: '' };
    if (warningResult.status === 'fulfilled') setWarnings(Array.isArray(warningResult.value.data) ? warningResult.value.data : []);
    else nextErrors.warnings = 'Unable to load detections from the API.';
    if (shelterResult.status === 'fulfilled') setShelters(Array.isArray(shelterResult.value.data) ? shelterResult.value.data : []);
    else nextErrors.shelters = 'Unable to load the sample shelter list.';
    setErrors(nextErrors);
    setUpdatedAt(new Date());
    setLoading(false);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    refresh(controller.signal);
    const interval = setInterval(() => refresh(controller.signal), 45_000);
    return () => { controller.abort(); clearInterval(interval); };
  }, [refresh]);

  const cityWarnings = useMemo(() => warnings.filter(item => belongsToCity(item.location, city)), [warnings, city]);
  const cityShelters = useMemo(() => shelters.filter(item => belongsToCity(item.city, city)), [shelters, city]);
  const latestObservation = useMemo(() => latestDetectedObservation(cityWarnings), [cityWarnings]);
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
      <label className="city-picker"><span>Viewing location</span><span className="city-select-wrap"><Icon name="pin" size={17}/>
        <select value={city} onChange={event => setCity(event.target.value)} aria-label="Select city">
          {CITIES.map(name => <option key={name} value={name}>{name}, Alberta</option>)}
        </select><Icon name="chevronDown" size={16}/></span>
      </label>
    </div>

    <div className="demo-notice" role="note"><Icon name="info" size={18}/>
      <span><strong>Development dashboard.</strong> Weather values come from past synthetic hazard detections, not a live forecast. Shelters are fictional. Do not rely on this page for emergencies.</span>
    </div>

    {(errors.warnings || errors.shelters) && <div className="dashboard-error" role="alert"><Icon name="warning" size={19}/><span>{[errors.warnings, errors.shelters].filter(Boolean).join(' ')}</span><button type="button" onClick={() => refresh()}>Retry</button></div>}

    <div className="stats-grid">
      <StatCard icon="thermometer" label="Recorded temperature" value={formatReading(latestObservation?.temperatureC, '°C')} note={latestObservation ? 'At last stored hazard detection' : 'No hazard observation available'} tone="orange" />
      <StatCard icon="wind" label="Recorded wind speed" value={formatReading(latestObservation?.windSpeedKmh, ' km/h')} note={latestObservation ? `Observed ${formatDate(latestObservation.observedAt)}` : 'No hazard observation available'} tone="blue" />
      <StatCard icon="warning" label="Stored detections" value={errors.warnings ? '—' : cityWarnings.length} note="In latest 30 records across Alberta" tone="red" />
      <StatCard icon="shelter" label="Sample shelters" value={errors.shelters ? '—' : cityShelters.length} note="Fictional, not verified facilities" tone="green" />
    </div>

    <div className="dashboard-content-grid">
      <DashboardMap city={city} warnings={cityWarnings} shelters={cityShelters}/>
      <section className="dashboard-panel detections-panel">
        <div className="panel-header"><div><div className="eyebrow">LATEST ACTIVITY</div><h2>Detected hazards</h2></div><span className="count-pill">{cityWarnings.length}</span></div>
        {loading && !updatedAt ? <div className="panel-empty"><div className="skeleton-line"/><div className="skeleton-line"/>Loading detections…</div>
          : errors.warnings ? <div className="panel-empty"><Icon name="warning" size={26}/><p>Detections are unavailable. Check that the API is running.</p></div>
          : sortedWarnings.length === 0 ? <div className="panel-empty"><span className="empty-symbol"><Icon name="cloud" size={27}/></span><strong>No stored detections</strong><p>No recent hazard detections are saved for {city}. This does not mean conditions are safe.</p></div>
          : <ul className="detection-list">{sortedWarnings.slice(0, 4).map(item => <li key={item.id} className="detection-item">
              <span className={`detection-icon ${severityClass(item.hazardType)}`}><Icon name="warning" size={18}/></span>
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
            <div className="shelter-description"><strong>{item.name}</strong><small><Icon name="pin" size={13}/>{item.city} · Fictional demo facility</small></div>
            <div className="shelter-facts"><span className={`status-chip ${item.isOpen ? 'open' : 'closed'}`}><span/>{item.isOpen ? 'Demo open' : 'Demo closed'}</span><small>{Number.isFinite(item.capacity) ? `${item.capacity} sample spaces` : 'Capacity unknown'}</small></div>
          </div>)}
      </div>
      <div className="shelter-footnote"><Icon name="route" size={16}/>Route calculation and verified shelter locations are not yet connected.</div>
    </section>
    <p className="dashboard-timestamp" role="status">{updatedAt ? `Dashboard last checked ${formatDate(updatedAt)}` : 'Connecting to dashboard services…'}</p>
  </div>;
}
