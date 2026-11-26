import { startTransition } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import Icon from './Icons.jsx';
import { clearSession } from '../api.js';


export default function Layout({ session }) {
  const navigate = useNavigate();
  const { status, user } = session;
  const loggedIn = status === 'signed-in';
  const sessionLabel = {
    checking: 'Checking sign-in…',
    guest: 'Browsing as a guest',
    unavailable: 'Couldn’t verify your sign-in',
  };

  function logOut() {
    // Batch logout and dashboard navigation so the profile guard cannot send the user to login.
    startTransition(() => {
      clearSession();
      navigate('/', { replace: true });
    });
  }

  const links = [
    { to: '/', label: 'Overview', icon: 'dashboard' },
    { to: '/warnings', label: 'Warnings', icon: 'warning' },
    { to: '/shelters', label: 'Shelters', icon: 'shelter' },
    { to: '/locations', label: 'Locations', icon: 'pin' },
    { to: '/history', label: 'History', icon: 'clock' },
    // Offer a direct path to sign in again when session verification fails.
    { to: status === 'unavailable' ? '/login' : '/profile', label: loggedIn ? 'Profile' : 'Login', icon: 'user' },
  ];


  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-mark"><Icon name="cloudSun" size={26}/></span>
        <span><strong>Weather Sentry</strong><small>ALBERTA MONITORING</small></span>
      </div>
      <div className="sidebar-caption">WORKSPACE</div>
      <nav className="sidebar-nav" aria-label="Main navigation">
        {links.map(link => <NavLink key={link.to} to={link.to} end={link.to === '/'} className={({isActive}) => `side-link${isActive ? ' active' : ''}`}>
          <Icon name={link.icon} size={19}/><span>{link.label}</span>
        </NavLink>)}
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-demo-indicator"><span className="indicator-dot"/>DEVELOPMENT MODE</div>
        <p>Weather detections and shelter details are demonstration data, not emergency guidance.</p>
      </div>
    </aside>
    <div className="main-column">
      <header className="mobile-topbar">
        <span className="brand-mark"><Icon name="cloudSun" size={22}/></span><strong>Weather Sentry</strong>
      </header>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {links.map(link => <NavLink key={link.to} to={link.to} end={link.to === '/'} className={({isActive}) => `mobile-nav-link${isActive ? ' active' : ''}`}><Icon name={link.icon} size={17}/>{link.label}</NavLink>)}
      </nav>
      <div className="session-bar">
        <span role="status">{loggedIn ? `Signed in as ${user.name || user.email}` : sessionLabel[status]}</span>
        {(loggedIn || status === 'unavailable') && (
          <button type="button" onClick={logOut}>Log out</button>
        )}
      </div>
      <main className="page"><Outlet/></main>
      <footer className="app-footer">Weather Sentry · ENSF 607 · Development demonstration. Not an official emergency alert service.</footer>
    </div>
  </div>;
}
