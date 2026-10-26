import { NavLink, Outlet } from 'react-router-dom';

const links = [
  { to: '/', label: 'Map' },
  { to: '/warnings', label: 'Warnings' },
  { to: '/shelters', label: 'Shelters' },
  { to: '/locations', label: 'Locations' },
  { to: '/history', label: 'History' },
  { to: '/profile', label: 'Profile' },
];

export default function Layout() {
  return (
    <>
      <header className="topbar">
        <strong>Weather Sentry</strong>
        <nav aria-label="Main">
          {/* .map() turns an array into a list of elements. Each needs a unique key. */}
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.to === '/'}>{l.label}</NavLink>
          ))}
        </nav>
      </header>
      <main className="page">
        <Outlet />
      </main>
    </>
  );
}
