import React from 'react';

// Small dependency-free outline icons used throughout the dashboard.
const paths = {
  cloud: <><path d="M20 16.6A4.8 4.8 0 0 0 18 7.5a7 7 0 0 0-13.6 2.1A4.4 4.4 0 0 0 6.5 18H18a4 4 0 0 0 2-1.4Z" /></>,
  cloudSun: <><path d="M12 3V2M4.3 4.3l-.7-.7M2 12H1m3.3 7.7-.7.7M19 3l.7-.7M7.5 6.3a5.5 5.5 0 0 1 9.9 1.4"/><path d="M19 18a4 4 0 0 0-.8-7.9A6 6 0 0 0 7 12.1 3.5 3.5 0 0 0 7.5 19H19Z"/></>,
  dashboard: <><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="5" rx="1.5"/><rect x="13" y="10" width="8" height="11" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/></>,
  warning: <><path d="M10.3 3.6a2 2 0 0 1 3.4 0l8.1 14.2a2 2 0 0 1-1.7 3H3.9a2 2 0 0 1-1.7-3l8.1-14.2Z"/><path d="M12 9v4m0 4h.01"/></>,
  shelter: <><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V10Z"/><path d="M9 21v-7h6v7"/></>,
  pin: <><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></>,
  user: <><circle cx="12" cy="8" r="4"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/></>,
  thermometer: <><path d="M9 14V5a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0Z"/><path d="M12 10v8"/></>,
  wind: <><path d="M3 8h12a3 3 0 1 0-3-3M2 12h18a2 2 0 1 1-2 2M3 16h9a3 3 0 1 1-3 3"/></>,
  refresh: <><path d="M20 11a8 8 0 0 0-14-5L4 8M4 3v5h5"/><path d="M4 13a8 8 0 0 0 14 5l2-2m0 5v-5h-5"/></>,
  arrowRight: <><path d="M5 12h14m-6-6 6 6-6 6"/></>,
  chevronDown: <><path d="m6 9 6 6 6-6"/></>,
  info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/></>,
  layers: <><path d="m12 2 9 5-9 5-9-5 9-5Zm-9 10 9 5 9-5M3 17l9 5 9-5"/></>,
  route: <><circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7"/></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></>,
  check: <><path d="m5 12 5 5L20 7"/></>,
};

export default function Icon({ name, size = 20, className = '', ...props }) {
  return <svg aria-hidden="true" className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...props}>{paths[name] || paths.info}</svg>;
}
