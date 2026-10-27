import { useEffect, useState } from 'react';
import { getShelters } from '../api.js';

export default function Shelters() {
  const [shelters, setShelters] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => {
    getShelters().then(({ data }) => setShelters(data)).catch(e => setError(e.message));
  }, []);
  return <>
    <h1>Shelters</h1>
    <p>Fictional demo shelter data returned by the Express API. Do not use for emergencies.</p>
    {error && <p role="alert" className="error">{error}</p>}
    <ul className="list">{shelters.map(s => <li key={s.id} className="card">
      <h2>{s.name}</h2><p>{s.city} · Capacity: {s.capacity} · {s.isOpen ? 'Demo open' : 'Demo closed'}</p>
    </li>)}</ul>
  </>;
}
