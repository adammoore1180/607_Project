import { useEffect, useState } from 'react';
import { getHistory } from '../api.js';

export default function AlertHistory() {
  const [hazards, setHazards] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getHistory()
        .then(({ data }) => setHazards(data))
        .catch(e => setError(e.message))
        .finally(() => setLoading(false));
  }, []);

  return (
      <>
      <h1>Hazard history (demo)</h1>

      <p>
        Latest 100 hazard state transitions,
        including detected, updated and cleared.
      </p>

      {loading && <p>Loading…</p>}

      {error && (
          <p role="alert" className="error">
            {error}
          </p>
      )}

      {!loading &&
      !error &&
      hazards.length === 0 && (
          <p>No history yet.</p>
      )}

      {hazards.length > 0 && (
          <table className="history-table">
            <thead>
            <tr>
              <th>Hazard</th>
              <th>Location</th>
              <th>Change</th>
              <th>Severity</th>
              <th>Observed</th>
            </tr>
            </thead>

            <tbody>
            {hazards.map(h => (
                <tr key={h.id}>
                  <td>{h.hazardType}</td>
                  <td>{h.location}</td>
                  <td>{h.status}</td>
                  <td>{h.severity || '—'}</td>

                  <td>
                    {new Date(
                        h.observedAt
                    ).toLocaleString()}
                  </td>
                </tr>
            ))}
            </tbody>
          </table>
      )}
      </>
  );
}