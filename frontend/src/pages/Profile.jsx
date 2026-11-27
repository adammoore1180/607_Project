import { useEffect, useState } from 'react';
import { getMe, getMonitoredCities, updateMe } from '../api.js';

export default function Profile({ onProfileSaved }) {
  const [profile, setProfile] = useState(null);
  const [cities, setCities] = useState([]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };

    Promise.all([getMe(options), getMonitoredCities(options)])
      .then(([account, monitoredCities]) => {
        setProfile(account);
        setCities(monitoredCities);
      })
      .catch(err => {
        if (!controller.signal.aborted) setError(err.message);
      });

    // Cancel both reads if the user leaves Profile before they finish.
    return () => controller.abort();
  }, []);

  // Keep edits local until the user submits the form.
  function editProfile(changes) {
    setSaved(false);
    setProfile(current => ({ ...current, ...changes }));
  }

  function toggleCity(city, checked) {
    const notificationCities = checked
      ? [...profile.notificationCities, city]
      : profile.notificationCities.filter(selected => selected !== city);
    editProfile({ notificationCities });
  }

  async function saveProfile(event) {
    event.preventDefault();
    setError('');
    setSaved(false);
    setSaving(true);

    try {
      const { phone, notificationCities } = profile;
      // Display the server's normalized values after saving.
      const updated = await updateMe({ phone, notificationCities });
      setProfile(updated);
      onProfileSaved?.(updated);
      setSaved(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="profile-page">
      <header className="dashboard-heading">
        <div>
          <h1>Profile</h1>
          {profile && <p>{profile.name} · {profile.email}</p>}
        </div>
      </header>

      {error && <p className="dashboard-error" role="alert">{error}</p>}
      {!profile && !error && <p role="status">Loading your profile…</p>}

      {profile && (
        <form className="card profile-form" onSubmit={saveProfile}>
          <fieldset disabled={saving} className="profile-fields">
            <legend>Contact details</legend>
            <div className="profile-contact">
              <label>
                Phone number
                <input
                  type="tel"
                  autoComplete="tel"
                  required
                  value={profile.phone ?? ''}
                  onChange={event => editProfile({ phone: event.target.value })}
                />
              </label>
            </div>
          </fieldset>

          <fieldset disabled={saving} className="profile-fields">
            <legend>Notification cities</legend>
            <p className="profile-hint">Select the monitored cities you want alerts for. No selections means no city alerts.</p>
            <div className="profile-options">
              {cities.map(city => (
                <label key={city}>
                  <input
                    type="checkbox"
                    checked={profile.notificationCities.includes(city)}
                    onChange={event => toggleCity(city, event.target.checked)}
                  />
                  {city}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="profile-actions">
            <button className="refresh-button" type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save profile'}
            </button>
            <span role="status">{saved ? 'Profile saved.' : ''}</span>
          </div>
        </form>
      )}
    </div>
  );
}
