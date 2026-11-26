import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { GoogleLogin } from '@react-oauth/google';
import { clearSession, loginWithGoogle } from '../api.js';
import Icon from '../components/Icons.jsx';

const FEATURES = [
  { icon: 'warning', title: 'Hazard detection', text: 'Heat, storm and flood conditions flagged as they develop.' },
  { icon: 'shelter', title: 'Nearest open shelter', text: 'Capacity and accessibility needs taken into account.' },
  { icon: 'route', title: 'A route to safety', text: 'Directions included with every alert.' },
];

export default function Login({ session, onSignIn }) {
  const { status, user } = session;
  const location = useLocation();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Where the user was heading before ProtectedRoute sent them here.
  const from = location.state?.from?.pathname || '/';
  const missingClientId = !import.meta.env.VITE_GOOGLE_CLIENT_ID;

  // Incomplete accounts finish setup before returning to the app.
  if (status === 'signed-in') {
    return <Navigate to={user.profileComplete ? from : '/complete-profile'} replace />;
  }

  async function handleGoogleSuccess(response) {
    setError('');
    setBusy(true);
    try {
      const { token, user } = await loginWithGoogle(response.credential);
      onSignIn(token, user);
    } catch (err) {
      setError(err.message || 'Sign-in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-shell">
      <aside className="login-side">
        <div className="brand">
          <span className="brand-mark"><Icon name="cloudSun" size={26} /></span>
          <span><strong>Weather Sentry</strong><small>ALBERTA MONITORING</small></span>
        </div>

        <div className="login-pitch">
          <div className="heading-kicker"><span className="heading-kicker-dot" />CLIMATE ACTION · SDG 13</div>
          <h1>Know what is coming<span className="heading-period">.</span><br />Know where to go<span className="heading-period">.</span></h1>
          <p>Extreme weather alerts, open shelters and routes for people across Alberta.</p>

          <ul className="login-features">
            {FEATURES.map((f) => (
              <li key={f.title}>
                <span className="login-feature-icon"><Icon name={f.icon} size={19} /></span>
                <span><strong>{f.title}</strong><small>{f.text}</small></span>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      <main className="login-main">
        <section className="login-card" aria-labelledby="login-title">
          <div className="heading-kicker"><span className="heading-kicker-dot" />WELCOME</div>
          <h2 id="login-title">Log in or create an account</h2>
          <p className="login-lead">
            Continue with your Google account. If you are new, we will create your account
            and ask for a few more details, like your phone number and notification preferences.
          </p>

          {status === 'checking' ? (
            <p className="login-status" role="status">Checking sign-in…</p>
          ) : missingClientId ? (
            <div className="dashboard-error" role="alert">
              <Icon name="warning" size={17} />
              Google sign-in is not set up. Add VITE_GOOGLE_CLIENT_ID and restart the frontend.
            </div>
          ) : (
            <div className="login-google" aria-busy={busy}>
              <GoogleLogin
                onSuccess={handleGoogleSuccess}
                onError={() => setError('Google sign-in failed. Please try again.')}
                text="continue_with"
                shape="rectangular"
                size="large"
                width="320"
              />
            </div>
          )}

          {busy && <p className="login-status" role="status">Signing you in…</p>}
          {error && (
            <div className="dashboard-error" role="alert">
              <Icon name="warning" size={17} />
              {error}
            </div>
          )}

          {/* Guest mode clears any saved token so it cannot restore the session on reload. */}
          {!busy && (
            <Link className="login-guest-link" to="/" replace onClick={clearSession}>Continue as guest</Link>
          )}

          <div className="demo-notice">
            <Icon name="info" size={16} />
            <span><strong>Development demonstration.</strong> Detections and shelter details are sample data, not emergency guidance.</span>
          </div>
        </section>
      </main>
    </div>
  );
}