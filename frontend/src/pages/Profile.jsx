import { useEffect, useState } from 'react';
import { getMe, getMonitoredCities, updateMe } from '../api.js';

export default function Profile() {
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
      const { phone, city, notificationCities } = profile;
      // Display the server's normalized values after saving.
      setProfile(await updateMe({ phone, city, notificationCities }));
      setSaved(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  // Keep a saved home city selectable even if live weather no longer covers it.
  const legacyCity = profile?.city && !cities.includes(profile.city);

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
            <legend>Home and contact details</legend>
            <div className="profile-contact">
              <label>
                Home city
                <select
                  required
                  value={profile.city ?? ''}
                  onChange={event => editProfile({ city: event.target.value })}
                >
                  <option value="" disabled>Choose a city</option>
                  {legacyCity && <option value={profile.city}>{profile.city} (saved)</option>}
                  {cities.map(city => <option key={city} value={city}>{city}</option>)}
                </select>
              </label>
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
            <p className="profile-hint">
              {legacyCity
                ? 'Live weather monitoring is unavailable for your saved home city.'
                : 'Your home city is included in your alert preferences.'}
            </p>
          </fieldset>

          <fieldset disabled={saving} className="profile-fields">
            <legend>Additional alert locations</legend>
            <div className="profile-options">
              {/* The home city is stored separately from additional alert cities. */}
              {cities.filter(city => city !== profile.city).map(city => (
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
