import { useEffect, useState } from 'react';
import { getMe, sendEmailMessage, getAlertSubscription, saveAlertSubscription } from '../api.js';

const ALERT_CITIES = ['Calgary', 'Edmonton', 'Lethbridge', 'Airdrie'];

export default function Messages() {
  const [user, setUser] = useState(null);
  const [subject, setSubject] = useState('Weather Sentry test email');
  const [message, setMessage] = useState('Hello! This message confirms email notifications can reach my Google account.');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [alertCity, setAlertCity] = useState('Calgary');
  const [alertsOn, setAlertsOn] = useState(false);
  const [savingAlerts, setSavingAlerts] = useState(false);
  const [alertStatus, setAlertStatus] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    getMe({ signal: controller.signal })
      .then(setUser)
      .catch(err => { if (!controller.signal.aborted) setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });

    getAlertSubscription({ signal: controller.signal })
        .then(sub => {
           if (ALERT_CITIES.includes(sub.city)) setAlertCity(sub.city);
             setAlertsOn(Boolean(sub.enabled));
            })
         .catch(() => {});
    return () => controller.abort();
  }, []);

  async function handleSaveAlerts(event) {
        event.preventDefault();
        setSavingAlerts(true);
        setAlertStatus('');
        try {
            const saved = await saveAlertSubscription({ city: alertCity, enabled: alertsOn });
            setAlertStatus(saved.enabled
              ? `Hazard emails are on for ${saved.city}.`
              : 'Hazard emails are off.');
          } catch (err) {
            setAlertStatus(err.message);
          } finally {
            setSavingAlerts(false);
          }
   }

  async function handleSend(event) {
    event.preventDefault();
    setSending(true);
    setSuccess('');
    setError('');
    try {
      const response = await sendEmailMessage({ subject, message });
      setSuccess(`Email accepted for delivery to ${response.to}. Check the inbox (and spam folder).`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  return <section className="message-page">
    <h1>Email messages</h1>
    <p>Send a simple message to the verified email address used for your Google sign-in.</p>
    <p className="shelter-data-note">This is a test of application email delivery, not a Gmail inbox or an emergency alert service.
      The sender is Weather Sentry, not your personal Google account.</p>
    {loading && <p role="status">Loading your account…</p>}
    {error && <p role="alert" className="error">{error}</p>}
    {user && <form className="card message-form" onSubmit={handleSaveAlerts}>
            <h2>Automatic hazard alerts</h2>
            <p>Email me when a new hazard is detected in the city I choose.</p>
            <label htmlFor="alert-city">City
             <select id="alert-city" value={alertCity} onChange={e => setAlertCity(e.target.value)}>
                  {ALERT_CITIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
            </label>
            <label className="checkbox-row">
              <input type="checkbox" checked={alertsOn} onChange={e => setAlertsOn(e.target.checked)} />
              Send hazard alerts to {user.email}
            </label>
            <button className="action-button" type="submit" disabled={savingAlerts}>
              {savingAlerts ? 'Saving…' : 'Save alert settings'}
            </button>
            {alertStatus && <p role="status">{alertStatus}</p>}
         </form>}
    {user && <form className="card message-form" onSubmit={handleSend}>
      <label>Recipient (from Google sign-in)
        <input type="email" value={user.email} readOnly aria-readonly="true" />
      </label>
      <label htmlFor="message-subject">Subject
        <input id="message-subject" value={subject} maxLength={120} required
          onChange={e => setSubject(e.target.value)} />
      </label>
      <label htmlFor="message-body">Message
        <textarea id="message-body" value={message} maxLength={2000} rows={7} required
          onChange={e => setMessage(e.target.value)} />
      </label>
      <button className="action-button" type="submit" disabled={sending}>
        {sending ? 'Sending…' : 'Send email to myself'}
      </button>
      {success && <p className="success" role="status">{success}</p>}
    </form>}
  </section>;
}
