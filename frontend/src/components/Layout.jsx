import { NavLink, Outlet } from 'react-router-dom';
import { useWeather } from '../WeatherContext.jsx';
export default function Layout() {
  const { data, error } = useWeather();
  const connected = !error && data?.kafka.connected;
  return <>
    <header className="topbar">
      <a className="brand" href="/">◈ <span>Weather Sentry<small>ALBERTA · WEATHER INTELLIGENCE</small></span></a>
      <nav aria-label="Main"><NavLink to="/" end>Overview</NavLink><NavLink to="/warnings">Hazards</NavLink><NavLink to="/history">Event history</NavLink><NavLink to="/shelters">Shelters</NavLink></nav>
      <span className={`connection ${connected ? 'online' : ''}`}><i />{connected ? 'Kafka connected' : 'Connecting / unavailable'}</span>
    </header>
    <div className="demo-banner">CLASSROOM PROTOTYPE <span>Threshold detections are not official weather alerts. Simulations are labeled throughout.</span></div>
    <main className="page">
      {error && <div role="alert" className="error">{error} Displayed readings may be outdated.</div>}
      {!error && data && !data.kafka.connected && <div role="alert" className="error">Kafka unavailable: {data.kafka.error || 'Reconnecting'}. Check Docker; publishing is disabled.</div>}
      <Outlet />
    </main>
    <footer>ENSF 607 · Group 5 <span>Session data held in memory · No shelter routing or notifications yet</span></footer>
  </>;
}
