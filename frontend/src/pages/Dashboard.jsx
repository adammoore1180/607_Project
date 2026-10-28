import { MapContainer, TileLayer, CircleMarker, Popup } from 'react-leaflet';
import { useWeather, time, sourceLabel } from '../WeatherContext.jsx';

export function EventFeed({ expanded = false }) {
  const { data } = useWeather();
  const events = data?.events || [];
  return <div className="event-feed">{!events.length ? <div className="empty">No events received this session. Fetch live weather or run a scenario.</div> : events.slice(0, expanded ? 120 : 7).map(event => <div className="event-row" key={event.eventId}>
    <span className={`event-dot ${event.eventType === 'HazardDetected' ? 'hazard-dot' : ''}`} />
    <div><strong>{event.eventType === 'HazardDetected' ? event.data.hazardType : event.eventType === 'WeatherDataReceived' ? 'Weather observation received' : `Detection complete · ${event.data.hazardCount} hazard(s)`}</strong>
    <small>{event.topic} · {sourceLabel(event.source)}<br />ID {event.eventId.slice(0, 8)}{event.sourceEventId ? ` ← ${event.sourceEventId.slice(0, 8)}` : ''}</small></div><time>{time(event.receivedAt)}</time>
  </div>)}</div>;
}
export function HazardList({ history = false }) {
  const { data } = useWeather();
  const latest = data?.latest;
  const hazards = history ? (data?.events || []).filter(event => event.eventType === 'HazardDetected') : latest?.hazards || [];
  const complete = latest?.processed && latest.hazards.length >= latest.hazardCount;
  return <>{!hazards.length ? <div className="empty">{!latest ? 'Waiting for a weather observation.' : !complete && !history ? 'Waiting for detection results. Make sure the hazard-detection service is running.' : 'No threshold hazards detected in the available observations. This is not a general safety assessment.'}</div> : <div className="hazard-list">{hazards.map(event => <article className="hazard-card" key={event.eventId}>
    <span className="hazard-symbol">!</span><div><strong>{event.data.hazardType}</strong><p>{event.data.location} · {event.data.temperatureC !== undefined ? `${event.data.temperatureC}°C` : `${event.data.windSpeedKmh} km/h wind`}</p><small>{sourceLabel(event.source)} · Observed {time(event.data.observedAt)}</small></div>
  </article>)}</div>}</>;
}
export default function Dashboard() {
  const { data, busy, notice, publish, autoRefresh, setAutoRefresh } = useWeather();
  const latest = data?.latest;
  const weather = latest?.event?.data;
  const complete = latest?.processed && latest.hazards.length >= latest.hazardCount;
  const hazards = latest?.hazards || [];
  const available = data?.kafka.connected;
  const thresholds = data?.thresholds;
  return <>
    <div className="page-heading"><div><p className="eyebrow">WEATHER OPERATIONS / CALGARY</p><h1>Conditions into action.</h1><p className="subtitle">Follow each observation from weather feed to hazard detection.</p></div><span className="pill">DEMONSTRATION BUILD</span></div>
    <div className="metrics">
      <article className="metric"><span>Temperature</span><strong>{weather ? weather.temperatureC : '—'}<em>°C</em></strong><small>Extreme heat / cold monitoring</small></article>
      <article className="metric"><span>Wind speed</span><strong>{weather ? weather.windSpeedKmh : '—'}<em>km/h</em></strong><small>10 m above ground · Calgary</small></article>
      <article className={`metric ${hazards.length ? 'metric-alert' : ''}`}><span>Latest observation</span><strong className="status-value">{!latest ? 'Waiting' : !complete ? 'Processing…' : `${hazards.length} hazard${hazards.length !== 1 ? 's' : ''}`}</strong><small>{latest ? `${sourceLabel(latest.event?.source)} · observed ${time(weather?.observedAt)}` : 'Fetch live weather or select a scenario'}</small></article>
    </div>
    <section className="pipeline" aria-label="Event processing stages">
      <div className={latest ? 'stage done' : 'stage'}><b>01</b><span>Observation<small>Open-Meteo / simulation</small></span></div>
      <div className={latest ? 'stage done' : 'stage'}><b>02</b><span>Kafka<small>weather.data.received</small></span></div>
      <div className={complete ? 'stage done' : 'stage'}><b>03</b><span>Hazard detection<small>{complete ? 'Processing confirmed' : 'Awaiting result'}</small></span></div>
      <div className={complete ? 'stage done' : 'stage'}><b>04</b><span>Dashboard<small>Kafka events → API → UI</small></span></div>
    </section>
    <div className="dashboard-grid"><div className="main-column">
      <section className="panel map-panel"><div className="panel-heading"><h2>Calgary monitoring point</h2><span className={`badge ${latest?.event?.source === 'simulation' ? 'simulated' : ''}`}>{latest ? sourceLabel(latest.event?.source) : 'NO OBSERVATION'}</span></div>
        <MapContainer center={[51.05, -114.07]} zoom={10} className="map" scrollWheelZoom={false}>
          <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <CircleMarker center={[51.05, -114.07]} radius={13} pathOptions={{ color: hazards.length ? '#cb4933' : '#127568', fillOpacity: 0.75 }}><Popup>Calgary monitoring point<br />{weather ? `${weather.temperatureC}°C · ${weather.windSpeedKmh} km/h` : 'Waiting for data'}<br />{sourceLabel(latest?.event?.source)}</Popup></CircleMarker>
        </MapContainer><p className="map-caption">One city-level observation point; no hazard boundaries or affected areas are calculated. Map tiles require internet.</p>
      </section>
      <section className="panel"><div className="panel-heading"><h2>Latest detection results</h2><span className="section-note">{complete ? 'Detector confirmed' : 'Awaiting detector'}</span></div><HazardList /></section>
    </div><aside className="side-column">
      <section className="panel"><p className="eyebrow">LIVE CONDITIONS</p><h2>Weather feed</h2><p className="description">Fetch current Calgary conditions from Open-Meteo and send them through Kafka.</p>
        <button className="primary full" disabled={!!busy || !available} onClick={() => publish()}>{busy === 'live' ? 'Fetching weather…' : 'Fetch live weather ↗'}</button>
        <label className="check"><input type="checkbox" checked={autoRefresh} disabled={!available} onChange={event => setAutoRefresh(event.target.checked)} />Refresh live weather every 60 seconds</label>
        <small className="muted">Readings can share the same observation timestamp between weather-model updates.</small>
      </section>
      <section className="panel scenario-panel"><div className="panel-heading"><h2>Run a scenario</h2><span className="badge simulated">SIMULATED</span></div><p className="description">Repeatable inputs, processed by the same Kafka detector as live weather.</p>
        <div className="scenario-buttons">{Object.entries(data?.scenarios || {}).map(([id, scenario]) => <button key={id} disabled={!!busy || !available} onClick={() => { setAutoRefresh(false); publish(id); }}><span>{busy === id ? 'Publishing…' : scenario.label}</span><small>{scenario.temperatureC}°C · {scenario.windSpeedKmh} km/h</small></button>)}</div>
        {notice && <p role="status" className="notice">{notice}</p>}
        {autoRefresh && <small className="muted">Selecting a scenario pauses this page's automatic live refresh.</small>}
      </section>
      <section className="panel thresholds"><h2>Detection rules</h2><p className="description">Hardcoded project thresholds</p><div><span>Extreme heat</span><b>≥ {thresholds?.extremeHeatC ?? '—'}°C</b></div><div><span>Extreme cold</span><b>≤ {thresholds?.extremeColdC ?? '—'}°C</b></div><div><span>High wind</span><b>≥ {thresholds?.highWindKmh ?? '—'} km/h</b></div></section>
    </aside></div>
    <section className="panel feed-panel"><div className="panel-heading"><h2>Event activity</h2><span className="section-note">Updates every 1.5 s · This API session</span></div><EventFeed /></section>
  </>;
}
